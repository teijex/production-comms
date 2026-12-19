import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProductionAccess } from "@/lib/access";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  production_id: z.string().uuid(),
  event: z.enum(["joined", "left", "disconnected", "reconnecting", "reconnected", "channel_switched"]),
  channel_id: z.string().uuid().nullable().optional(),
});

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  if (!rateLimit(`ev:${user.id}`, 240, 60_000)) return NextResponse.json({ error: "Slow down." }, { status: 429 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { production_id, event, channel_id } = parsed.data;

  const admin = createAdminClient();
  const access = await getProductionAccess(supabase, admin, user.id, production_id);
  if (!access) return NextResponse.json({ error: "No access." }, { status: 403 });

  const now = new Date().toISOString();

  if (event === "joined") {
    await admin.from("session_logs").update({ left_at: now })
      .eq("production_id", production_id).eq("user_id", user.id).is("left_at", null);
    await admin.from("session_logs").insert({ production_id, user_id: user.id });
  }
  if (event === "left") {
    await admin.from("session_logs").update({ left_at: now })
      .eq("production_id", production_id).eq("user_id", user.id).is("left_at", null);
  }

  let chId: string | null = null;
  if (channel_id) {
    const { data: c } = await admin.from("channels").select("id")
      .eq("id", channel_id).eq("production_id", production_id).maybeSingle();
    chId = c?.id ?? null;
  }

  await admin.from("connection_logs").insert({
    production_id, user_id: user.id, event_type: event, channel_id: chId,
  });
  return NextResponse.json({ ok: true });
}
