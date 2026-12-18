import Link from "next/link";
import { Building2, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import CreateOrgForm from "@/components/CreateOrgForm";
import { ORG_ROLE_LABELS, ORG_TYPES } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Organizations" };

export default async function OrganizationsPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data } = await supabase
    .from("organization_members")
    .select("role, organizations(id,name,org_type,description)")
    .eq("user_id", user!.id)
    .eq("status", "active");
  const rows: any[] = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Organizations</h1>
        <p className="text-sm text-slate-400">Production companies, church media teams and stations you belong to.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {rows.length === 0 && (
            <div className="card text-sm text-slate-400">
              You are not in an organization yet. Create one to start building productions.
            </div>
          )}
          {rows.map((r) => (
            <Link key={r.organizations.id} href={`/organizations/${r.organizations.id}`}
              className="card flex items-center gap-4 transition hover:border-signal/40">
              <div className="rounded-lg bg-signal/10 p-3 text-signal"><Building2 className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-white">{r.organizations.name}</p>
                <p className="truncate text-xs text-slate-500">
                  {ORG_TYPES.find((t) => t.value === r.organizations.org_type)?.label}
                </p>
              </div>
              <span className="badge bg-white/10 text-slate-300">{ORG_ROLE_LABELS[r.role]}</span>
              <ChevronRight className="h-4 w-4 text-slate-500" />
            </Link>
          ))}
        </div>
        <CreateOrgForm />
      </div>
    </div>
  );
}
