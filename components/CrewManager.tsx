"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PRODUCTION_ROLES } from "@/lib/utils";
import LocalTime from "@/components/LocalTime";
import Notice from "@/components/Notice";

type Member = {
  id: string; user_id: string; production_role: string; is_guest: boolean;
  expires_at: string | null; name: string; email: string;
};

const CREW_ROLES = PRODUCTION_ROLES.filter((r) => r.value !== "director" && r.value !== "guest");

export default function CrewManager({
  productionId, directorId, canManage, members, candidates,
}: {
  productionId: string; directorId: string | null; canManage: boolean;
  members: Member[]; candidates: { user_id: string; name: string }[];
}) {
  const router = useRouter();
  const [pick, setPick] = useState(candidates[0]?.user_id ?? "");
  const [role, setRole] = useState("camera");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    if (!pick) return;
    setBusy("add"); setError(null);
    const { error: err } = await createClient().from("production_members")
      .insert({ production_id: productionId, user_id: pick, production_role: role });
    setBusy(null);
    if (err) return setError("Could not add this person.");
    router.refresh();
  }

  async function changeRole(id: string, value: string) {
    setBusy(id); setError(null);
    const { error: err } = await createClient().from("production_members").update({ production_role: value }).eq("id", id);
    setBusy(null);
    if (err) return setError("Could not change the role.");
    router.refresh();
  }

  async function remove(m: Member) {
    if (!window.confirm(`Remove ${m.name} from this production?`)) return;
    setBusy(m.id); setError(null);
    const res = await fetch("/api/studio/control", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ production_id: productionId, action: "remove", target_user_id: m.user_id }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setError(json.error ?? "Could not remove.");
    router.refresh();
  }

  return (
    <section className="card space-y-4">
      <h2 className="font-semibold text-white">Crew ({members.length})</h2>
      {error && <Notice>{error}</Notice>}
      <ul className="divide-y divide-white/5">
        {members.map((m) => {
          const isDir = m.user_id === directorId;
          return (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{m.name}</p>
                <p className="truncate text-xs text-slate-500">
                  {m.email}
                  {m.is_guest && m.expires_at && <> · guest until <LocalTime iso={m.expires_at} /></>}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isDir ? (
                  <span className="badge bg-signal/15 text-signal">Director</span>
                ) : canManage && !m.is_guest ? (
                  <select aria-label={`Role for ${m.name}`} className="input !w-auto !py-1.5" value={m.production_role}
                    disabled={busy === m.id} onChange={(e) => changeRole(m.id, e.target.value)}>
                    {CREW_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                ) : (
                  <span className="badge bg-white/10 text-slate-300">
                    {PRODUCTION_ROLES.find((r) => r.value === m.production_role)?.label}
                  </span>
                )}
                {canManage && !isDir && (
                  <button aria-label={`Remove ${m.name}`} className="btn-danger !px-2.5 !py-1.5" disabled={busy === m.id} onClick={() => remove(m)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {canManage && (
        <div className="flex flex-wrap items-end gap-2 border-t border-white/10 pt-4">
          <div className="min-w-[10rem] flex-1">
            <label className="label" htmlFor="addm">Add organization member</label>
            <select id="addm" className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
              {candidates.length === 0 && <option value="">Everyone is already added</option>}
              {candidates.map((c) => <option key={c.user_id} value={c.user_id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="addr">Role</label>
            <select id="addr" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
              {CREW_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <button className="btn-primary" disabled={!pick || busy === "add"} onClick={add}>
            {busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} Add
          </button>
        </div>
      )}
    </section>
  );
}
