import { NextResponse } from "next/server";
import { z } from "zod";
import { AccessToken } from "livekit-server-sdk";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProductionAccess } from "@/lib/access";
import { channelRoomName, livekitConfig } from "@/lib/livekit";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({ production_id: z.string().uuid(), channel_id: z.string().uuid() });

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  if (!rateLimit(`lk:${user.id}`, 60, 60_000)) {
    return NextResponse.json({ error: "Too many requests. Wait a moment." }, { status: 429 });
  }

  const lk = livekitConfig();
  if (!lk.ok) {
    return NextResponse.json({ error: "Audio service is not configured yet (LiveKit keys missing)." }, { status: 503 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { production_id, channel_id } = parsed.data;

  const admin = createAdminClient();
  const access = await getProductionAccess(supabase, admin, user.id, production_id);
  if (!access) return NextResponse.json({ error: "You do not have access to this production." }, { status: 403 });
  const { prod, pm, canManage, isDirector, profile } = access;

  const open = prod.status === "live" || prod.status === "paused" || (prod.status === "scheduled" && canManage);
  if (!open) {
    return NextResponse.json({ error: "This production is not open for communication." }, { status: 403 });
  }

  const { data: ch } = await admin
    .from("channels").select("id,production_id,kind,name").eq("id", channel_id).maybeSingle();
  if (!ch || ch.production_id !== prod.id) {
    return NextResponse.json({ error: "Channel not found." }, { status: 404 });
  }

  const { data: cm } = await admin
    .from("channel_members").select("can_talk,can_listen")
    .eq("channel_id", ch.id).eq("user_id", user.id).maybeSingle();

  let allowed = false;
  let canPublish = false;
  let canSubscribe = true;

  if (ch.kind === "all_call") {
    allowed = prod.all_call_active || canManage;
    canPublish = canManage;
  } else if (ch.kind === "private") {
    allowed = !!cm || isDirector;
    canPublish = cm ? cm.can_talk : isDirector;
    canSubscribe = cm ? cm.can_listen : true;
  } else {
    allowed = !!cm || canManage;
    canPublish = cm ? cm.can_talk : canManage;
    canSubscribe = cm ? cm.can_listen : true;
  }

  if (!allowed) {
    return NextResponse.json({ error: "You are not authorized for this channel." }, { status: 403 });
  }
  if (prod.status === "paused" || pm?.is_muted_by_director) canPublish = false;

  const at = new AccessToken(lk.key, lk.secret, {
    identity: user.id,
    name: profile.full_name ?? "Crew",
    ttl: "10m",
    metadata: JSON.stringify({
      role: isDirector ? "director" : pm?.production_role ?? "manager",
      guest: !!pm?.is_guest,
    }),
  });
  at.addGrant({
    roomJoin: true,
    room: channelRoomName(prod.livekit_room, ch.id),
    canPublish,
    canSubscribe,
    canPublishData: false,
  });

  return NextResponse.json({ token: await at.toJwt(), url: lk.url, canPublish });
}
