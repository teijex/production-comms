import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import ProductionForm from "@/components/ProductionForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "New production" };

export default async function NewProductionPage({ searchParams }: { searchParams: { org?: string } }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: mem } = await supabase
    .from("organization_members")
    .select("role, organizations(id,name)")
    .eq("user_id", user!.id).eq("status", "active")
    .in("role", ["owner", "admin", "manager"]);
  const allowed: any[] = mem ?? [];

  if (allowed.length === 0) {
    return (
      <div className="card mx-auto max-w-lg space-y-3 text-sm text-slate-400">
        <p>You need to be an owner, admin or manager of an organization to create productions.</p>
        <Link href="/organizations" className="btn-primary">Create an organization</Link>
      </div>
    );
  }

  const orgIds = allowed.map((m) => m.organizations.id);
  const { data: members } = await supabase
    .from("organization_members")
    .select("organization_id,user_id,profiles(full_name)")
    .in("organization_id", orgIds).eq("status", "active");

  const orgs = allowed.map((m) => ({
    id: m.organizations.id as string,
    name: m.organizations.name as string,
    members: ((members ?? []) as any[])
      .filter((x) => x.organization_id === m.organizations.id)
      .map((x) => ({ user_id: x.user_id as string, name: (x.profiles?.full_name ?? "Member") as string })),
  }));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/productions" className="text-xs text-slate-500 hover:text-signal">← Productions</Link>
      <ProductionForm orgs={orgs} defaultOrgId={searchParams.org} />
    </div>
  );
}
