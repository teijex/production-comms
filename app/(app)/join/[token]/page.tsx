import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import AcceptInvite from "@/components/AcceptInvite";
import LocalTime from "@/components/LocalTime";
import Notice from "@/components/Notice";
import { PRODUCTION_ROLES, ORG_ROLE_LABELS } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Join" };

export default async function JoinPage({ params }: { params: { token: string } }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let problem: string | null = null;
  let inv: any = null;

  if (!/^[A-Za-z0-9]{16,100}$/.test(params.token)) {
    problem = "This invitation link is not valid.";
  } else {
    const admin = createAdminClient();
    const { data } = await admin
      .from("invitations")
      .select("id,kind,email,org_role,production_role,is_guest,guest_hours,max_uses,use_count,expires_at,revoked_at,organizations(name),productions(name,status)")
      .eq("token", params.token)
      .maybeSingle();
    inv = data;
    if (!inv) problem = "This invitation could not be found.";
    else if (inv.revoked_at) problem = "This invitation was revoked.";
    else if (new Date(inv.expires_at) < new Date()) problem = "This invitation has expired.";
    else if (inv.use_count >= inv.max_uses) problem = "This invitation has already been used.";
    else if (inv.email && inv.email.toLowerCase() !== (user?.email ?? "").toLowerCase()) {
      problem = `This invitation was sent to ${inv.email}. You are signed in as ${user?.email}.`;
    } else if (inv.kind === "production" && ["ended", "cancelled"].includes(inv.productions?.status)) {
      problem = "This production has ended.";
    }
  }

  const roleLabel =
    inv?.kind === "production"
      ? PRODUCTION_ROLES.find((r) => r.value === inv.production_role)?.label
      : inv ? ORG_ROLE_LABELS[inv.org_role] : "";

  return (
    <div className="mx-auto max-w-md">
      <div className="card space-y-4">
        <h1 className="text-xl font-bold text-white">Invitation</h1>
        {problem ? (
          <>
            <Notice>{problem}</Notice>
            <Link href="/dashboard" className="btn-secondary w-full">Go to dashboard</Link>
          </>
        ) : (
          <>
            <div className="space-y-1 text-sm text-slate-300">
              <p>
                You have been invited to{" "}
                <span className="font-semibold text-white">
                  {inv.kind === "production" ? inv.productions?.name : inv.organizations?.name}
                </span>
                {inv.kind === "production" && <> ({inv.organizations?.name})</>}.
              </p>
              <p>Role: <span className="font-semibold text-white">{roleLabel}</span></p>
              {inv.is_guest && (
                <p className="text-amber-300">
                  Guest access: limited to this production and expires {inv.guest_hours} hours after you accept.
                </p>
              )}
              <p className="text-xs text-slate-500">
                Invitation expires <LocalTime iso={inv.expires_at} />
              </p>
            </div>
            <AcceptInvite token={params.token} />
          </>
        )}
      </div>
    </div>
  );
}
