import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import OrgEditForm from "@/components/OrgEditForm";
import { ORG_ROLE_LABELS, statusStyle } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function OrganizationDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: org } = await supabase
    .from("organizations").select("*").eq("id", params.id).maybeSingle();
  if (!org) notFound();

  const [meR, prodsR, subR, countR] = await Promise.all([
    supabase.from("organization_members").select("role")
      .eq("organization_id", org.id).eq("user_id", user!.id).maybeSingle(),
    supabase.from("productions").select("id,name,status,production_date,start_time")
      .eq("organization_id", org.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("subscriptions").select("plan,status,seats")
      .eq("organization_id", org.id).maybeSingle(),
    supabase.from("organization_members").select("id", { count: "exact", head: true })
      .eq("organization_id", org.id).eq("status", "active"),
  ]);

  const role: string | undefined = (meR.data as any)?.role;
  const canEdit = role === "owner" || role === "admin";
  const canCreate = canEdit || role === "manager";
  const productions: any[] = prodsR.data ?? [];
  const sub: any = subR.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/organizations" className="text-xs text-slate-500 hover:text-signal">← Organizations</Link>
          <h1 className="text-2xl font-bold text-white">{org.name}</h1>
          <p className="text-sm text-slate-400">
            Your role: {role ? ORG_ROLE_LABELS[role] : "Platform administrator"} · {countR.count ?? 0} members
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/team?org=${org.id}`} className="btn-secondary"><Users className="h-4 w-4" /> Team</Link>
          {canCreate && (
            <Link href={`/productions/new?org=${org.id}`} className="btn-primary">
              <Plus className="h-4 w-4" /> New production
            </Link>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <OrgEditForm
            org={{ id: org.id, name: org.name, description: org.description, org_type: org.org_type }}
            canEdit={canEdit}
            isOwner={role === "owner"}
          />
        </div>

        <div className="space-y-6">
          {sub && (
            <div className="card">
              <h2 className="mb-2 font-semibold text-white">Subscription</h2>
              <p className="text-sm capitalize text-slate-300">{sub.plan} plan · {sub.status}</p>
              <p className="text-xs text-slate-500">{sub.seats} seats included</p>
            </div>
          )}
          <div className="card">
            <h2 className="mb-3 font-semibold text-white">Productions</h2>
            {productions.length ? (
              <ul className="space-y-2">
                {productions.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <Link href={`/productions/${p.id}`} className="truncate text-sm text-white hover:text-signal">
                      {p.name}
                    </Link>
                    <span className={`badge ${statusStyle(p.status)}`}>{p.status}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No productions yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
