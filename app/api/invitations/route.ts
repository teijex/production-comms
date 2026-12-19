import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  organization_id: z.string().uuid(),
  kind: z.enum(["organization", "production"]),
  production_id: z.string().uuid().nullable().optional(),
  email: z.string().trim().email().max(254).nullable().optional(),
  org_role: z.enum(["admin", "manager", "member"]).default("member"),
  production_role: z
    .enum(["technical_director", "camera", "switcher", "audio", "streaming",
           "stage_manager", "coordinator", "guest", "other"])
    .default("other"),
  is_guest: z.boolean().default(false),
  guest_hours: z.number().int().min(1).max(720).nullable().optional(),
  max_uses: z.number().int().min(1).max(500).default(1),
  expires_days: z.number().int().min(1).max(30).default(7),
});

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  if (!rateLimit(`invite:${user.id}`, 30, 60_000)) {
    return NextResponse.json({ error: "Too many requests. Wait a minute." }, { status: 429 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid invitation details." }, { status: 400 });
  }
  const b = parsed.data;

  const { data: me } = await supabase
    .from("organization_members")
    .select("role,status")
    .eq("organization_id", b.organization_id)
    .eq("user_id", user.id)
    .maybeSingle();
  const role = me?.status === "active" ? me.role : null;
  if (!role) return NextResponse.json({ error: "Not allowed." }, { status: 403 });

  if (b.kind === "organization") {
    if (role !== "owner" && role !== "admin") {
      return NextResponse.json({ error: "Only owners and admins can invite organization members." }, { status: 403 });
    }
    if (b.org_role === "admin" && role !== "owner") {
      return NextResponse.json({ error: "Only the owner can invite admins." }, { status: 403 });
    }
    if (b.is_guest) {
      return NextResponse.json({ error: "Guests can only be invited to a production." }, { status: 400 });
    }
  } else {
    if (role === "member") {
      return NextResponse.json({ error: "You cannot invite people to productions." }, { status: 403 });
    }
    if (!b.production_id) {
      return NextResponse.json({ error: "Choose a production." }, { status: 400 });
    }
    const { data: prod } = await supabase
      .from("productions")
      .select("id,organization_id,status")
      .eq("id", b.production_id)
      .maybeSingle();
    if (!prod || prod.organization_id !== b.organization_id) {
      return NextResponse.json({ error: "Production not found in this organization." }, { status: 404 });
    }
    if (prod.status === "ended" || prod.status === "cancelled") {
      return NextResponse.json({ error: "That production has ended." }, { status: 400 });
    }
    if (b.is_guest && !b.guest_hours) {
      return NextResponse.json({ error: "Guest access needs an expiry in hours." }, { status: 400 });
    }
  }

  const email = b.email ? b.email.toLowerCase() : null;
  const expiresAt = new Date(Date.now() + b.expires_days * 86_400_000).toISOString();

  const { data, error } = await supabase
    .from("invitations")
    .insert({
      organization_id: b.organization_id,
      production_id: b.kind === "production" ? b.production_id : null,
      kind: b.kind,
      email,
      org_role: b.kind === "organization" ? b.org_role : "member",
      production_role: b.kind === "production" ? (b.is_guest ? "guest" : b.production_role) : null,
      is_guest: b.kind === "production" && b.is_guest,
      guest_hours: b.is_guest ? b.guest_hours : null,
      max_uses: email ? 1 : b.max_uses,
      expires_at: expiresAt,
    })
    .select("id,token")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Could not create the invitation." }, { status: 400 });
  }

  const origin = new URL(request.url).origin;
  return NextResponse.json({ id: data.id, link: `${origin}/join/${data.token}` });
}
