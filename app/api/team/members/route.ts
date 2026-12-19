import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";

const patchSchema = z.object({
  organization_id: z.string().uuid(),
  user_id: z.string().uuid(),
  role: z.enum(["admin", "manager", "member"]).optional(),
  status: z.enum(["active", "suspended"]).optional(),
});
const deleteSchema = z.object({
  organization_id: z.string().uuid(),
  user_id: z.string().uuid(),
});

async function authorize(orgId: string, targetId: string) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Not signed in." }, { status: 401 }) };
  if (!rateLimit(`team:${user.id}`, 60, 60_000)) {
    return { error: NextResponse.json({ error: "Too many requests." }, { status: 429 }) };
  }
  if (user.id === targetId) {
    return { error: NextResponse.json({ error: "You cannot change your own membership here." }, { status: 400 }) };
  }

  const { data: canManage } = await supabase.rpc("has_org_permission", {
    p_org: orgId, p_perm: "manage_members",
  });
  if (!canManage) return { error: NextResponse.json({ error: "Not allowed." }, { status: 403 }) };

  const { data: me } = await supabase
    .from("organization_members").select("role")
    .eq("organization_id", orgId).eq("user_id", user.id).maybeSingle();

  const admin = createAdminClient();
  const { data: target } = await admin
    .from("organization_members").select("id,role")
    .eq("organization_id", orgId).eq("user_id", targetId).maybeSingle();
  if (!target) return { error: NextResponse.json({ error: "Member not found." }, { status: 404 }) };
  if (target.role === "owner") {
    return { error: NextResponse.json({ error: "The owner cannot be changed." }, { status: 403 }) };
  }
  if (target.role === "admin" && me?.role !== "owner") {
    return { error: NextResponse.json({ error: "Only the owner can change an admin." }, { status: 403 }) };
  }
  return { user, admin, callerRole: me?.role as string, target };
}

export async function PATCH(request: Request) {
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { organization_id, user_id, role, status } = parsed.data;
  if (!role && !status) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });

  const auth = await authorize(organization_id, user_id);
  if ("error" in auth) return auth.error;

  if (role === "admin" && auth.callerRole !== "owner") {
    return NextResponse.json({ error: "Only the owner can assign admin." }, { status: 403 });
  }

  const update: Record<string, string> = {};
  if (role) update.role = role;
  if (status) update.status = status;

  const { error } = await auth.admin
    .from("organization_members").update(update)
    .eq("organization_id", organization_id).eq("user_id", user_id);
  if (error) return NextResponse.json({ error: "Update failed." }, { status: 500 });

  await auth.admin.from("audit_logs").insert({
    actor_id: auth.user.id, organization_id,
    action: "member.updated", entity_type: "user", entity_id: user_id, metadata: update,
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const parsed = deleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { organization_id, user_id } = parsed.data;

  const auth = await authorize(organization_id, user_id);
  if ("error" in auth) return auth.error;

  const { data: prods } = await auth.admin
    .from("productions").select("id,status").eq("organization_id", organization_id);
  const prodIds = (prods ?? []).map((p: any) => p.id);

  if (prodIds.length) {
    await auth.admin.from("production_members").delete()
      .in("production_id", prodIds).eq("user_id", user_id);
    const open = (prods ?? []).filter((p: any) => p.status !== "ended").map((p: any) => p.id);
    if (open.length) {
      await auth.admin.from("productions").update({ director_id: null })
        .in("id", open).eq("director_id", user_id);
    }
  }

  const { error } = await auth.admin
    .from("organization_members").delete()
    .eq("organization_id", organization_id).eq("user_id", user_id);
  if (error) return NextResponse.json({ error: "Could not remove the member." }, { status: 500 });

  await auth.admin.from("audit_logs").insert({
    actor_id: auth.user.id, organization_id,
    action: "member.removed", entity_type: "user", entity_id: user_id, metadata: {},
  });
  return NextResponse.json({ ok: true });
}
