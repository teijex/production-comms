import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({ token: z.string().regex(/^[A-Za-z0-9]{16,100}$/) });

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  if (!rateLimit(`accept:${user.id}`, 15, 60_000)) {
    return NextResponse.json({ error: "Too many attempts. Wait a minute." }, { status: 429 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid invitation link." }, { status: 400 });

  const { data: profile } = await supabase
    .from("profiles").select("account_status,email").eq("id", user.id).maybeSingle();
  if (!profile || profile.account_status !== "active") {
    return NextResponse.json({ error: "Your account cannot accept invitations." }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data: inv } = await admin
    .from("invitations").select("*").eq("token", parsed.data.token).maybeSingle();

  if (!inv) return NextResponse.json({ error: "Invitation not found." }, { status: 404 });
  if (inv.revoked_at) return NextResponse.json({ error: "This invitation was revoked." }, { status: 410 });
  if (new Date(inv.expires_at) < new Date()) return NextResponse.json({ error: "This invitation has expired." }, { status: 410 });
  if (inv.use_count >= inv.max_uses) return NextResponse.json({ error: "This invitation has already been used." }, { status: 410 });
  if (inv.email && inv.email.toLowerCase() !== (user.email ?? "").toLowerCase()) {
    return NextResponse.json({ error: "This invitation was sent to a different email address." }, { status: 403 });
  }

  // Existing org membership (if any)
  const { data: orgMember } = await admin
    .from("organization_members").select("id,status")
    .eq("organization_id", inv.organization_id).eq("user_id", user.id).maybeSingle();
  if (orgMember?.status === "suspended") {
    return NextResponse.json({ error: "Your membership in this organization is suspended." }, { status: 403 });
  }

  let redirect = `/organizations/${inv.organization_id}`;
  let alreadyIn = false;

  if (inv.kind === "organization") {
    alreadyIn = !!orgMember;
  } else {
    const { data: prod } = await admin
      .from("productions").select("id,status,organization_id").eq("id", inv.production_id).maybeSingle();
    if (!prod || prod.organization_id !== inv.organization_id) {
      return NextResponse.json({ error: "Production not found." }, { status: 404 });
    }
    if (prod.status === "ended" || prod.status === "cancelled") {
      return NextResponse.json({ error: "This production has ended." }, { status: 410 });
    }
    redirect = `/productions/${prod.id}`;
    const { data: pm } = await admin
      .from("production_members").select("id")
      .eq("production_id", prod.id).eq("user_id", user.id).maybeSingle();
    alreadyIn = !!pm;
  }

  if (alreadyIn) return NextResponse.json({ ok: true, redirect, already: true });

  // Claim one use (optimistic lock so two people cannot exceed max_uses)
  const { data: claimed } = await admin
    .from("invitations")
    .update({ use_count: inv.use_count + 1 })
    .eq("id", inv.id).eq("use_count", inv.use_count)
    .select("id");
  if (!claimed?.length) {
    return NextResponse.json({ error: "Please try again." }, { status: 409 });
  }

  if (inv.kind === "organization") {
    const { error } = await admin.from("organization_members").insert({
      organization_id: inv.organization_id, user_id: user.id, role: inv.org_role,
    });
    if (error) return NextResponse.json({ error: "Could not join the organization." }, { status: 500 });
  } else if (inv.is_guest) {
    // Guests join only the production, never the organization.
    const expires = new Date(Date.now() + (inv.guest_hours ?? 24) * 3_600_000).toISOString();
    const { error } = await admin.from("production_members").insert({
      production_id: inv.production_id, user_id: user.id,
      production_role: "guest", is_guest: true, expires_at: expires,
    });
    if (error) return NextResponse.json({ error: "Could not join the production." }, { status: 500 });
  } else {
    if (!orgMember) {
      await admin.from("organization_members").insert({
        organization_id: inv.organization_id, user_id: user.id, role: "member",
      });
    }
    const { error } = await admin.from("production_members").insert({
      production_id: inv.production_id, user_id: user.id,
      production_role: inv.production_role ?? "other", is_guest: false,
    });
    if (error) return NextResponse.json({ error: "Could not join the production." }, { status: 500 });
  }

  await admin.from("audit_logs").insert({
    actor_id: user.id,
    organization_id: inv.organization_id,
    action: "invitation.accepted",
    entity_type: "invitation",
    entity_id: inv.id,
    metadata: { kind: inv.kind, guest: inv.is_guest },
  });

  return NextResponse.json({ ok: true, redirect });
}
