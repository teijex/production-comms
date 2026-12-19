import "server-only";

/** Returns null unless the user may access this production right now. */
export async function getProductionAccess(
  supabase: any,
  admin: any,
  userId: string,
  productionId: string
) {
  const { data: profile } = await admin
    .from("profiles").select("full_name,avatar_url,account_status").eq("id", userId).maybeSingle();
  if (!profile || profile.account_status !== "active") return null;

  const { data: prod } = await admin.from("productions").select("*").eq("id", productionId).maybeSingle();
  if (!prod) return null;

  const { data: canManageRaw } = await supabase.rpc("can_manage_production", { p_prod: prod.id });
  const canManage = canManageRaw === true;

  const { data: pm } = await admin
    .from("production_members").select("*")
    .eq("production_id", prod.id).eq("user_id", userId).maybeSingle();
  const pmValid = !!pm && (!pm.expires_at || new Date(pm.expires_at) > new Date());

  if (!canManage) {
    if (!pmValid) return null;
    if (!pm.is_guest) {
      const { data: om } = await admin
        .from("organization_members").select("status")
        .eq("organization_id", prod.organization_id).eq("user_id", userId).maybeSingle();
      if (om?.status !== "active") return null;
    }
  }

  return { profile, prod, pm: pmValid ? pm : null, canManage, isDirector: prod.director_id === userId };
}
