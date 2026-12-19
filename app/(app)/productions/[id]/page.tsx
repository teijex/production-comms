import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ProductionControls from "@/components/ProductionControls";
import ProductionForm from "@/components/ProductionForm";
import CrewManager from "@/components/CrewManager";
import ChannelManager from "@/components/ChannelManager";
import ProductionInvite from "@/components/ProductionInvite";
import { statusStyle } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ProductionDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: prod } = await supabase
    .from("productions")
    .select("*, organizations(id,name)")
    .eq("id", params.id).maybeSingle();
  if (!prod) notFound();

  const { data: canManageRaw } = await supabase.rpc("can_manage_production", { p_prod: prod.id });
  const canManage = canManageRaw === true;
  const closed = prod.status === "ended" || prod.status === "cancelled";

  const [membersR, channelsR] = await Promise.all([
    supabase.from("production_members")
      .select("id,user_id,production_role,is_guest,expires_at,profiles(full_name,email)")
      .eq("production_id", prod.id),
    supabase.from("channels").select("id,name,kind,sort_order")
      .eq("production_id", prod.id).order("sort_order"),
  ]);
  const members: any[] = membersR.data ?? [];
  const channels: any[] = channelsR.data ?? [];

  let membership: Record<string, string[]> = {};
  let orgMembers: { user_id: string; name: string }[] = [];
  if (canManage) {
    const [cmR, omR] = await Promise.all([
      channels.length
        ? supabase.from("channel_members").select("channel_id,user_id").in("channel_id", channels.map((c) => c.id))
        : Promise.resolve({ data: [] as any[] }),
      supabase.from("organization_members").select("user_id,profiles(full_name)")
        .eq("organization_id", prod.organization_id).eq("status", "active"),
    ]);
    for (const r of (cmR.data ?? []) as any[]) (membership[r.channel_id] ??= []).push(r.user_id);
    orgMembers = ((omR.data ?? []) as any[]).map((m) => ({ user_id: m.user_id, name: m.profiles?.full_name ?? "Member" }));
  }

  const crewList = members.map((m) => ({
    id: m.id as string, user_id: m.user_id as string, production_role: m.production_role as string,
    is_guest: !!m.is_guest, expires_at: m.expires_at as string | null,
    name: (m.profiles?.full_name ?? "Crew") as string, email: (m.profiles?.email ?? "") as string,
  }));
  const memberIds = new Set(crewList.map((m) => m.user_id));
  const candidates = orgMembers.filter((o) => !memberIds.has(o.user_id));
  const org = (prod as any).organizations;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link href="/productions" className="text-xs text-slate-500 hover:text-signal">← Productions</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-white">{prod.name}</h1>
          <span className={`badge ${statusStyle(prod.status)}`}>{prod.status}</span>
        </div>
        <p className="text-sm text-slate-400">
          {org?.name}
          {prod.production_date ? ` · ${prod.production_date}` : ""}
          {prod.start_time ? ` · ${String(prod.start_time).slice(0, 5)}` : ""}
          {prod.expected_end_time ? ` – ${String(prod.expected_end_time).slice(0, 5)}` : ""}
        </p>
        {prod.description && <p className="max-w-2xl text-sm text-slate-300">{prod.description}</p>}
        <p className="font-mono text-[11px] text-slate-600">Production ID: {prod.id}</p>
        {!closed && <ProductionControls productionId={prod.id} status={prod.status} canManage={canManage} />}
        {closed && (
          <Link href={`/history/${prod.id}`} className="btn-secondary">View production history</Link>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <CrewManager productionId={prod.id} directorId={prod.director_id} canManage={canManage && !closed}
            members={crewList} candidates={candidates} />
          {canManage && !closed && <ProductionInvite orgId={prod.organization_id} productionId={prod.id} />}
        </div>
        <div className="space-y-6">
          <ChannelManager productionId={prod.id} canManage={canManage && !closed}
            channels={channels} crew={crewList.map((c) => ({ user_id: c.user_id, name: c.name }))}
            membership={membership} />
          {canManage && !closed && (
            <ProductionForm
              orgs={[{ id: prod.organization_id, name: org?.name ?? "", members: orgMembers }]}
              production={{
                id: prod.id, organization_id: prod.organization_id, name: prod.name,
                description: prod.description, production_date: prod.production_date,
                start_time: prod.start_time, expected_end_time: prod.expected_end_time,
                director_id: prod.director_id,
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
