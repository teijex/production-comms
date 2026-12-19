import { createClient } from "@/lib/supabase/server";
import ProfileForm from "@/components/ProfileForm";
import PasswordForm from "@/components/PasswordForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: p } = await supabase
    .from("profiles")
    .select("id,email,full_name,organization_name,professional_role,avatar_url,account_status")
    .eq("id", user!.id)
    .single();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Account settings</h1>
        <p className="text-sm text-slate-400">
          Account status: <span className="font-semibold capitalize text-signal">{p?.account_status}</span>
        </p>
      </div>
      <ProfileForm
        profile={{
          id: user!.id,
          email: p?.email ?? user!.email ?? "",
          full_name: p?.full_name ?? "",
          organization_name: p?.organization_name ?? "",
          professional_role: p?.professional_role ?? "",
          avatar_url: p?.avatar_url ?? null,
        }}
      />
      <PasswordForm />
    </div>
  );
}
