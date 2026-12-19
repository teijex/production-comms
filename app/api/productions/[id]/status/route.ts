import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProductionAccess } from "@/lib/access";
import { channelRoomName, livekitConfig, roomService } from "@/lib/livekit";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({ action: z.enum(["start", "pause", "resume", "end", "cancel"]) });

const TRANSITIONS: Record<string, { from: string[]; to: string; event?: string }> = {
  start: { from: ["scheduled"], to: "live", event: "production_started" },
  pause: { from: ["live"], to: "paused", event: "production_paused" },
  resume: { from: ["paused"], to: "live", event: "production_resumed" },
  end: { from: ["live", "paused", "scheduled"], to: "ended", event: "production_ended" },
  cancel: { from: ["scheduled"], to: "cancelled" },
};

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  if (!rateLimit(`pst:${user.id}`, 30, 60_000)) return NextResponse.json({ error: "Too many requests." }, { status: 429 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !/^[0-9a-f-]{36}$/i.test(params.id)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const admin = createAdminClient();
  const access = await getProductionAccess(supabase, admin, user.id, params.id);
  if (!access || !access.canManage) {
    return NextResponse.json({ error: "Only the director or production managers can do this." }, { status: 403 });
  }

  const t = TRANSITIONS[parsed.data.action];
  const prod = access.prod;
  if (!t.from.includes(prod.status)) {
    return NextResponse.json({ error: `Cannot ${parsed.data.action} a production that is ${prod.status}.` }, { status: 400 });
  }

  const { error } = await admin.from("productions").update({ status: t.to }).eq("id", prod.id);
  if (error) return NextResponse.json({ error: "Could not update the production." }, { status: 500 });

  if (t.event) {
    await admin.from("connection_logs").insert({
      production_id: prod.id, user_id: user.id, event_type: t.event,
    });
  }

  if (t.to === "ended") {
    await admin.from("session_logs").update({ left_at: new Date().toISOString() })
      .eq("production_id", prod.id).is("left_at", null);
    if (livekitConfig().ok) {
      const rs = roomService();
      const { data: chans } = await admin.from("channels").select("id").eq("production_id", prod.id);
      for (const c of chans ?? []) {
        try { await rs.deleteRoom(channelRoomName(prod.livekit_room, c.id)); } catch { /* none */ }
      }
    }
  }

  await admin.from("audit_logs").insert({
    actor_id: user.id, organization_id: prod.organization_id,
    action: `production.${parsed.data.action}`, entity_type: "production", entity_id: prod.id,
  });

  return NextResponse.json({ ok: true, status: t.to });
}
