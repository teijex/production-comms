import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProductionAccess } from "@/lib/access";
import { channelRoomName, livekitConfig, roomService } from "@/lib/livekit";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  production_id: z.string().uuid(),
  action: z.enum([
    "mute", "unmute", "remove", "all_call_start", "all_call_stop",
    "move", "assign", "unassign", "create_channel", "delete_channel",
  ]),
  target_user_id: z.string().uuid().optional(),
  channel_id: z.string().uuid().optional(),
  from_channel_id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(60).optional(),
  kind: z.enum(["standard", "private"]).optional(),
});

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Not signed in.", 401);
  if (!rateLimit(`ctl:${user.id}`, 120, 60_000)) return fail("Too many requests.", 429);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Invalid request.");
  const b = parsed.data;

  const admin = createAdminClient();
  const access = await getProductionAccess(supabase, admin, user.id, b.production_id);
  if (!access || !access.canManage) return fail("Only the director or production managers can do this.", 403);
  const prod = access.prod;

  const lk = livekitConfig();
  const rs = lk.ok ? roomService() : null;

  const { data: chans } = await admin.from("channels").select("id,kind,name").eq("production_id", prod.id);
  const channels: any[] = chans ?? [];
  const roomOf = (id: string) => channelRoomName(prod.livekit_room, id);

  const kick = async (identity: string, only?: string[]) => {
    if (!rs) return;
    for (const c of channels) {
      if (only && !only.includes(c.id)) continue;
      try { await rs.removeParticipant(roomOf(c.id), identity); } catch { /* not in room */ }
    }
  };

  const setPublishPermission = async (identity: string, perChannel: (c: any) => boolean) => {
    if (!rs) return;
    for (const c of channels) {
      try {
        await (rs as any).updateParticipant(roomOf(c.id), identity, {
          permission: { canPublish: perChannel(c), canSubscribe: true, canPublishData: false },
        });
      } catch { /* not in room */ }
    }
  };

  const muteTracks = async (identity: string) => {
    if (!rs) return;
    for (const c of channels) {
      try {
        const p: any = await rs.getParticipant(roomOf(c.id), identity);
        for (const t of p.tracks ?? []) {
          try { await rs.mutePublishedTrack(roomOf(c.id), identity, t.sid, true); } catch { /* ignore */ }
        }
      } catch { /* not in room */ }
    }
  };

  const log = (event_type: string, userId: string, channel_id: string | null, details: object = {}) =>
    admin.from("connection_logs").insert({
      production_id: prod.id, user_id: userId, event_type, channel_id, details: { by: user.id, ...details },
    });

  async function requireTarget() {
    if (!b.target_user_id) return { error: fail("Choose a participant.") };
    const { data: pm } = await admin.from("production_members").select("user_id")
      .eq("production_id", prod.id).eq("user_id", b.target_user_id).maybeSingle();
    if (!pm) return { error: fail("Participant not found in this production.", 404) };
    if (b.target_user_id === prod.director_id && user!.id !== prod.director_id) {
      return { error: fail("The director cannot be changed by others.", 403) };
    }
    return { target: b.target_user_id };
  }

  const chanOk = (id?: string) => channels.find((c) => c.id === id);

  switch (b.action) {
    case "mute": {
      const t = await requireTarget(); if (t.error) return t.error;
      if (t.target === user.id) return fail("You cannot mute yourself here.");
      await admin.from("production_members").update({ is_muted_by_director: true })
        .eq("production_id", prod.id).eq("user_id", t.target);
      await setPublishPermission(t.target!, () => false);
      await muteTracks(t.target!);
      await log("muted_by_director", t.target!, null);
      return NextResponse.json({ ok: true });
    }

    case "unmute": {
      const t = await requireTarget(); if (t.error) return t.error;
      await admin.from("production_members").update({ is_muted_by_director: false })
        .eq("production_id", prod.id).eq("user_id", t.target);
      const { data: cms } = await admin.from("channel_members").select("channel_id,can_talk").eq("user_id", t.target);
      const talk = new Set((cms ?? []).filter((x: any) => x.can_talk).map((x: any) => x.channel_id));
      await setPublishPermission(t.target!, (c) => c.kind !== "all_call" && talk.has(c.id));
      await log("unmuted_by_director", t.target!, null);
      return NextResponse.json({ ok: true });
    }

    case "remove": {
      const t = await requireTarget(); if (t.error) return t.error;
      if (t.target === user.id) return fail("You cannot remove yourself.");
      await admin.from("production_members").delete().eq("production_id", prod.id).eq("user_id", t.target);
      await admin.from("session_logs").update({ left_at: new Date().toISOString() })
        .eq("production_id", prod.id).eq("user_id", t.target).is("left_at", null);
      await kick(t.target!);
      await log("removed", t.target!, null);
      return NextResponse.json({ ok: true });
    }

    case "all_call_start": {
      if (prod.status !== "live") return fail("The production must be live to start an all-call.");
      await admin.from("productions").update({ all_call_active: true }).eq("id", prod.id);
      await log("all_call_started", user.id, null);
      return NextResponse.json({ ok: true });
    }

    case "all_call_stop": {
      await admin.from("productions").update({ all_call_active: false }).eq("id", prod.id);
      const ac = channels.find((c) => c.kind === "all_call");
      if (ac && rs) { try { await rs.deleteRoom(roomOf(ac.id)); } catch { /* none */ } }
      await log("all_call_ended", user.id, null);
      return NextResponse.json({ ok: true });
    }

    case "move": {
      const t = await requireTarget(); if (t.error) return t.error;
      const to = chanOk(b.channel_id); const from = chanOk(b.from_channel_id);
      if (!to || !from || to.kind === "all_call" || from.kind === "all_call") return fail("Choose two valid channels.");
      await admin.from("channel_members").upsert(
        { channel_id: to.id, user_id: t.target }, { onConflict: "channel_id,user_id", ignoreDuplicates: true });
      await admin.from("channel_members").delete().eq("channel_id", from.id).eq("user_id", t.target);
      await kick(t.target!, [from.id]);
      await log("channel_switched", t.target!, to.id, { from: from.id, to: to.id, moved: true });
      return NextResponse.json({ ok: true });
    }

    case "assign": {
      const t = await requireTarget(); if (t.error) return t.error;
      const c = chanOk(b.channel_id);
      if (!c || c.kind === "all_call") return fail("Choose a valid channel.");
      await admin.from("channel_members").upsert(
        { channel_id: c.id, user_id: t.target }, { onConflict: "channel_id,user_id", ignoreDuplicates: true });
      return NextResponse.json({ ok: true });
    }

    case "unassign": {
      const t = await requireTarget(); if (t.error) return t.error;
      const c = chanOk(b.channel_id);
      if (!c || c.kind === "all_call") return fail("Choose a valid channel.");
      await admin.from("channel_members").delete().eq("channel_id", c.id).eq("user_id", t.target);
      await kick(t.target!, [c.id]);
      return NextResponse.json({ ok: true });
    }

    case "create_channel": {
      if (!b.name) return fail("Enter a channel name.");
      const { data: created, error } = await admin.from("channels")
        .insert({ production_id: prod.id, name: b.name, kind: b.kind ?? "standard", sort_order: 50, created_by: user.id })
        .select("id").single();
      if (error || !created) {
        return fail(error?.code === "23505" ? "A channel with that name already exists." : "Could not create the channel.");
      }
      const ids = Array.from(new Set([prod.director_id, user.id].filter(Boolean) as string[]));
      const { data: pms } = await admin.from("production_members").select("user_id")
        .eq("production_id", prod.id).in("user_id", ids);
      if (pms?.length) {
        await admin.from("channel_members").insert(pms.map((p: any) => ({ channel_id: created.id, user_id: p.user_id })));
      }
      return NextResponse.json({ ok: true, id: created.id });
    }

    case "delete_channel": {
      const c = chanOk(b.channel_id);
      if (!c || c.kind === "all_call") return fail("This channel cannot be deleted.");
      if (rs) { try { await rs.deleteRoom(roomOf(c.id)); } catch { /* none */ } }
      await admin.from("channels").delete().eq("id", c.id);
      return NextResponse.json({ ok: true });
    }
  }
}
