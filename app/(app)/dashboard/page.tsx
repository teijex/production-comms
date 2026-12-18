import Link from "next/link";
import { Plus, Radio, CalendarClock, Users, Activity, Building2, Settings } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import JoinForm from "@/components/JoinForm";
import LocalTime from "@/components/LocalTime";
import { EVENT_LABELS, ORG_ROLE_LABELS, statusStyle } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

function ProductionRow({ p }: { p: any }) {
  const live = p.status === "live" || p.status === "paused";
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/5 bg-white/[0.03] px-3 py-3">
      <div className="min-w-0">
        <Link href={`/productions/${p.id}`} className="block truncate font-semibold text-white hover:text-signal">
          {p.name}
        </Link>
        <p className="truncate text-xs text-slate-500">
          {p.organizations?.name}
          {p.production_date ? ` · ${p.production_date}` : ""}
          {p.start_time ? ` · ${String(p.start_time).slice(0, 5)}` : ""}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className={`badge ${statusStyle(p.status)}`}>{p.status}</span>
        {live && <Link href={`/studio/${p.id}`} className="btn-primary px-3 py-1.5 text-xs">Open studio</Link>}
      </div>
    </div>
  );
}

export default async function DashboardPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const uid = user!.id;

  const [profileR, orgsR, prodsR, activityR] = await Promise.all([
    supabase.from("profiles").select("full_name,professional_role").eq("id", uid).single(),
    supabase
      .from("organization_members")
      .select("role, organizations(id,name,org_type)")
      .eq("user_id", uid)
      .eq("status", "active"),
    supabase
      .from("productions")
      .select("id,name,status,production_date,start_time,ended_at,organizations(name)")
      .order("production_date", { ascending: true, nullsFirst: false })
      .limit(100),
    supabase
      .from("connection_logs")
      .select("id,event_type,created_at,productions(name),profiles(full_name)")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const profile: any = profileR.data;
  const memberships: any[] = orgsR.data ?? [];
  const productions: any[] = prodsR.data ?? [];
  const activity: any[] = activityR.data ?? [];
  const orgIds = memberships.map((m) => m.organizations?.id).filter(Boolean);

  let team: any[] = [];
  if (orgIds.length) {
    const { data } = await supabase
      .from("organization_members")
      .select("user_id, role, profiles(full_name,professional_role)")
      .in("organization_id", orgIds)
      .eq("status", "active")
      .limit(8);
    team = data ?? [];
  }

  const active = productions.filter((p) => p.status === "live" || p.status === "paused");
  const upcoming = productions.filter((p) => p.status === "scheduled");
  const recent = productions.filter((p) => p.status === "ended").reverse().slice(0, 5);
  const firstName = (profile?.full_name || "there").split(" ")[0];

  const stats = [
    { label: "Organizations", value: memberships.length, icon: Building2 },
    { label: "Live now", value: active.length, icon: Radio },
    { label: "Upcoming", value: upcoming.length, icon: CalendarClock },
    { label: "Team members", value: team.length, icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Welcome, {firstName}</h1>
          <p className="text-sm text-slate-400">{profile?.professional_role || "Production crew"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {memberships.length > 0 ? (
            <Link href="/productions/new" className="btn-primary"><Plus className="h-4 w-4" /> Create production</Link>
          ) : (
            <Link href="/organizations" className="btn-primary"><Plus className="h-4 w-4" /> Create organization</Link>
          )}
          <Link href="/settings" className="btn-secondary"><Settings className="h-4 w-4" /> Account</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <div key={label} className="card flex items-center gap-4 !p-4">
            <div className="rounded-lg bg-signal/10 p-2.5 text-signal"><Icon className="h-5 w-5" /></div>
            <div>
              <p className="text-2xl font-bold text-white">{value}</p>
              <p className="text-xs uppercase tracking-wider text-slate-500">{label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card">
            <h2 className="mb-4 flex items-center gap-2 font-semibold text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-signal" /> Active productions
            </h2>
            {active.length ? (
              <div className="space-y-2">{active.map((p) => <ProductionRow key={p.id} p={p} />)}</div>
            ) : (
              <p className="text-sm text-slate-500">No productions are live right now.</p>
            )}
          </section>

          <section className="card">
            <h2 className="mb-4 font-semibold text-white">Upcoming productions</h2>
            {upcoming.length ? (
              <div className="space-y-2">{upcoming.slice(0, 6).map((p) => <ProductionRow key={p.id} p={p} />)}</div>
            ) : (
              <p className="text-sm text-slate-500">Nothing scheduled yet.</p>
            )}
          </section>

          <section className="card">
            <h2 className="mb-4 font-semibold text-white">Recent sessions</h2>
            {recent.length ? (
              <div className="space-y-2">{recent.map((p) => <ProductionRow key={p.id} p={p} />)}</div>
            ) : (
              <p className="text-sm text-slate-500">Completed productions will appear here.</p>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="card">
            <h2 className="mb-3 font-semibold text-white">Join a production</h2>
            <JoinForm />
            <p className="mt-2 text-xs text-slate-500">Paste the invitation link your director sent you.</p>
          </section>

          <section className="card">
            <h2 className="mb-3 font-semibold text-white">Your organizations</h2>
            {memberships.length ? (
              <ul className="space-y-2">
                {memberships.map((m) => (
                  <li key={m.organizations?.id}>
                    <Link href={`/organizations/${m.organizations?.id}`}
                      className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-white/5">
                      <span className="truncate text-sm text-white">{m.organizations?.name}</span>
                      <span className="badge bg-white/10 text-slate-300">{ORG_ROLE_LABELS[m.role]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">You are not part of an organization yet.</p>
            )}
          </section>

          <section className="card">
            <h2 className="mb-3 flex items-center justify-between font-semibold text-white">
              Team <Link href="/team" className="text-xs font-normal text-signal hover:underline">Manage</Link>
            </h2>
            {team.length ? (
              <ul className="space-y-2">
                {team.map((t, i) => (
                  <li key={t.user_id + i} className="flex items-center justify-between text-sm">
                    <span className="truncate text-white">{t.profiles?.full_name}</span>
                    <span className="truncate pl-2 text-xs text-slate-500">{t.profiles?.professional_role}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No team members yet.</p>
            )}
          </section>

          <section className="card">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-white">
              <Activity className="h-4 w-4 text-signal" /> Recent activity
            </h2>
            {activity.length ? (
              <ul className="space-y-3">
                {activity.map((a) => (
                  <li key={a.id} className="text-sm">
                    <p className="text-slate-200">
                      <span className="font-semibold text-white">{a.profiles?.full_name || "System"}</span>{" "}
                      {EVENT_LABELS[a.event_type] ?? a.event_type}
                    </p>
                    <p className="text-xs text-slate-500">
                      {a.productions?.name} · <LocalTime iso={a.created_at} />
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Activity from your productions will show here.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
