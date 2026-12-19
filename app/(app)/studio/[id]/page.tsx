import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Studio from "@/components/studio/Studio";
import type { Channel, Crew } from "@/lib/studio/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Live studio" };

function Blocked({ title, text, id }: { title: string; text: string; id?: string }) {
  return (
    <div className="card mx-auto max-w-md space-y-3 text-center">
      <h1 className="text-lg font-bold text-white">{title}</h1>
      <p className="text-sm text-slate-400">{text}</p>
      <Link href={id ? `/productions/${id}` : "/dashboard"} className="btn-secondary w-full">Back</Link>
    </div>
  );
}

export default async function StudioPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: prod } = await supabase
    .from("productions")
    .select("id,name,status,all_call_active,director_id,organizations(name)")
    .eq("id", params.id).maybeSingle();
  if (!prod) notFound();

  const { data: canManageRaw } = await supabase.rpc("can_manage_production", { p_prod: prod.id });
  const canManage = canManageRaw === true;

  const [crewR, chR, mineR, meR] = await Promise.all([
    supabase.from("production_members")
      .select("user_id,production_role,is_muted_by_director,expires_at,profiles(full_name,avatar_url)")
      .eq("production_id", prod.id),
    supabase.from("channels").select("id,name,kind,sort_order")
      .eq("production_id", prod.id).order("sort_order"),
    supabase.from("channel_members").select("channel_id").eq("user_id", user!.id),
    supabase.from("profiles").select("full_name").eq("id", user!.id).single(),
  ]);

  const rows: any[] = crewR.data ?? [];
  const mine = rows.find((r) => r.user_id === user!.id);
  const memberValid = !!mine && (!mine.expires_at || new Date(mine.expires_at) > new Date());

  if (!memberValid && !canManage) {
    return <Blocked title="No access" text="You are not assigned to this production, or your guest access has expired." />;
  }
  if (prod.status === "ended" || prod.status === "cancelled") {
    return <Blocked id={prod.id} title="This production has ended" text="The live studio is closed. You can review it in the production history." />;
  }
  if (prod.status === "scheduled" && !canManage) {
    return <Blocked id={prod.id} title="Not live yet" text="The director has not started this production. Come back when it is live." />;
  }

  const channels: Channel[] = (chR.data ?? []) as any;
  const crew: Crew[] = rows.map((r) => ({
    user_id: r.user_id,
    name: r.profiles?.full_name ?? "Crew",
    role: r.production_role,
    avatar_url: r.profiles?.avatar_url ?? null,
    muted: !!r.is_muted_by_director,
  }));

  let channelMembers: Record<string, string[]> = {};
  if (canManage && channels.length) {
    const { data } = await supabase.from("channel_members").select("channel_id,user_id")
      .in("channel_id", channels.map((c) => c.id));
    for (const r of (data ?? []) as any[]) (channelMembers[r.channel_id] ??= []).push(r.user_id);
  }

  const mineIds = new Set((mineR.data ?? []).map((r: any) => r.channel_id));
  const visible = canManage ? channels : channels.filter((c) => c.kind === "all_call" || mineIds.has(c.id));

  return (
    <Studio
      production={{
        id: prod.id, name: prod.name, status: prod.status,
        all_call_active: prod.all_call_active, director_id: prod.director_id,
        org_name: (prod as any).organizations?.name ?? "",
      }}
      me={{
        id: user!.id,
        name: (meR.data as any)?.full_name ?? "You",
        canManage,
        isDirector: prod.director_id === user!.id,
        forcedMute: !!mine?.is_muted_by_director,
      }}
      channels={visible}
      crew={crew}
      channelMembers={channelMembers}
    />
  );
}
