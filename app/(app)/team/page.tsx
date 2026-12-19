import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import TeamManager from "@/components/TeamManager";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team" };

export default async function TeamPage({ searchParams }: { searchParams: { org?: string } }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: memberships } = await supabase
    .from("organization_members")
    .select("role, organizations(id,name)")
    .eq("user_id", user!.id)
    .eq("status", "active");
  const orgs: any[] = memberships ?? [];

  if (orgs.length === 0) {
    return (
      <div className="card text-sm text-slate-400">
        You are not in an organization yet.{" "}
        <Link href="/organizations" className="font-semibold text-signal hover:underline">Create one</Link> to manage a team.
      </div>
    );
  }

  const selected = orgs.find((o) => o.organizations.id === searchParams.org) ?? orgs[0];
  const orgId: string = selected.organizations.id;
  const role: string = selected.role;
  const canInvite = role === "owner" || role === "admin" || role === "manager";

  const [membersR, invitesR, prodsR, assignR] = await Promise.all([
    supabase
      .from("organization_members")
      .select("id,user_id,role,status,profiles(full_name,email,professional_role)")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: true }),
    canInvite
      ? supabase
          .from("invitations")
          .select("id,kind,email,token,is_guest,max_uses,use_count,expires_at,revoked_at,production_role,org_role")
          .eq("organization_id", orgId)
          .order("created_at", { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] as any[] }),
    supabase
      .from("productions")
      .select("id,name")
      .eq("organization_id", orgId)
      .in("status", ["scheduled", "live", "paused"])
      .order("created_at", { ascending: false }),
    supabase
      .from("production_members")
      .select("user_id,production_role,productions!inner(name,organization_id,status)")
      .eq("productions.organization_id", orgId)
      .neq("productions.status", "ended"),
  ]);

  const assignments: Record<string, { name: string; role: string }[]> = {};
  for (const a of (assignR.data ?? []) as any[]) {
    (assignments[a.user_id] ??= []).push({ name: a.productions?.name, role: a.production_role });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Team</h1>
        <p className="text-sm text-slate-400">Members, roles, invitations and production assignments.</p>
      </div>

      {orgs.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {orgs.map((o) => (
            <Link
              key={o.organizations.id}
              href={`/team?org=${o.organizations.id}`}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm",
                o.organizations.id === orgId
                  ? "border-signal bg-signal/15 text-signal"
                  : "border-white/10 text-slate-300 hover:bg-white/5"
              )}
            >
              {o.organizations.name}
            </Link>
          ))}
        </div>
      )}

      <TeamManager
        orgId={orgId}
        callerId={user!.id}
        callerRole={role}
        members={(membersR.data ?? []) as any}
        invitations={(invitesR.data ?? []) as any}
        productions={(prodsR.data ?? []) as any}
        assignments={assignments}
      />
    </div>
  );
}
