import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { statusStyle } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Productions" };

function Group({ title, rows }: { title: string; rows: any[] }) {
  if (!rows.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">{title}</h2>
      {rows.map((p) => (
        <Link key={p.id} href={`/productions/${p.id}`} className="card flex items-center justify-between gap-3 !p-4 transition hover:border-signal/40">
          <div className="min-w-0">
            <p className="truncate font-semibold text-white">{p.name}</p>
            <p className="truncate text-xs text-slate-500">
              {p.organizations?.name}{p.production_date ? ` · ${p.production_date}` : ""}{p.start_time ? ` · ${String(p.start_time).slice(0, 5)}` : ""}
            </p>
          </div>
          <span className={`badge ${statusStyle(p.status)}`}>{p.status}</span>
        </Link>
      ))}
    </section>
  );
}

export default async function ProductionsPage() {
  const supabase = createClient();
  const { data } = await supabase
    .from("productions")
    .select("id,name,status,production_date,start_time,organizations(name)")
    .order("created_at", { ascending: false })
    .limit(200);
  const rows: any[] = data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Productions</h1>
          <p className="text-sm text-slate-400">Every production you can access.</p>
        </div>
        <Link href="/productions/new" className="btn-primary"><Plus className="h-4 w-4" /> New production</Link>
      </div>
      {rows.length === 0 && <div className="card text-sm text-slate-400">No productions yet. Create one to get started.</div>}
      <Group title="Live now" rows={rows.filter((p) => p.status === "live" || p.status === "paused")} />
      <Group title="Scheduled" rows={rows.filter((p) => p.status === "scheduled")} />
      <Group title="Ended" rows={rows.filter((p) => p.status === "ended" || p.status === "cancelled")} />
    </div>
  );
}
