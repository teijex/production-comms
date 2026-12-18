import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AppNav from "@/components/AppNav";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name,email,avatar_url,account_status,is_super_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.account_status === "suspended") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <Logo />
        <h1 className="mt-8 text-xl font-bold text-white">Account suspended</h1>
        <p className="mt-2 max-w-sm text-sm text-slate-400">
          Your account has been suspended. Please contact your organization administrator or platform support.
        </p>
        <form action="/auth/signout" method="post" className="mt-6">
          <button className="btn-secondary">Sign out</button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen md:flex">
      <AppNav
        name={profile?.full_name || user.email || "User"}
        email={profile?.email || user.email || ""}
        avatarUrl={profile?.avatar_url ?? null}
        isSuperAdmin={!!profile?.is_super_admin}
      />
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
