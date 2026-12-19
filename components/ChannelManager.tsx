"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Plus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Notice from "@/components/Notice";

type Ch = { id: string; name: string; kind: string };

export default function ChannelManager({
  productionId, canManage, channels, crew, membership,
}: {
  productionId: string; canManage: boolean; channels: Ch[];
  crew: { user_id: string; name: string }[]; membership: Record<string, string[]>;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [priv, setPriv] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const nameOf = (uid: string) => crew.find((c) => c.user_id === uid)?.name ?? "Unknown";

  async function control(body: Record<string, unknown>) {
    setError(null);
    const res = await fetch("/api/studio/control", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ production_id: productionId, ...body }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.error ?? "Action failed."); return false; }
    router.refresh();
    return true;
  }

  async function rename(id: string) {
    const value = (edits[id] ?? "").trim();
    if (!value) return;
    const { error: err } = await createClient().from("channels").update({ name: value }).eq("id", id);
    if (err) return setError(err.code === "23505" ? "A channel with that name already exists." : "Could not rename.");
    setEdits((e) => { const n = { ...e }; delete n[id]; return n; });
    router.refresh();
  }

  return (
    <section className="card space-y-4">
      <h2 className="font-semibold text-white">Communication channels</h2>
      {error && <Notice>{error}</Notice>}
      <ul className="space-y-3">
        {channels.map((c) => {
          const ids = membership[c.id] ?? [];
          const addable = crew.filter((u) => !ids.includes(u.user_id));
          return (
            <li key={c.id} className="rounded-xl border border-white/10 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {c.kind === "private" && <Lock className="h-3.5 w-3.5 text-slate-400" />}
                  {canManage && c.kind !== "all_call" ? (
                    <input aria-label="Channel name" className="input !w-48 !py-1.5" value={edits[c.id] ?? c.name}
                      onChange={(e) => setEdits({ ...edits, [c.id]: e.target.value })}
                      onBlur={() => edits[c.id] !== undefined && edits[c.id] !== c.name && rename(c.id)} />
                  ) : (
                    <span className="font-semibold text-white">{c.name}</span>
                  )}
                  <span className="badge bg-white/10 text-slate-300">{c.kind.replace("_", "-")}</span>
                </div>
                {canManage && c.kind !== "all_call" && (
                  <button aria-label={`Delete ${c.name}`} className="btn-danger !px-2.5 !py-1.5"
                    onClick={() => window.confirm(`Delete channel "${c.name}"?`) && control({ action: "delete_channel", channel_id: c.id })}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {c.kind === "all_call" ? (
                <p className="mt-2 text-xs text-slate-500">Everyone can hear this channel when the director starts an all-call. Only directors and managers can speak in it.</p>
              ) : canManage ? (
                <>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {ids.length === 0 && <span className="text-xs text-slate-500">No participants yet.</span>}
                    {ids.map((uid) => (
                      <span key={uid} className="inline-flex items-center gap-1 rounded-full bg-signal/10 px-2.5 py-1 text-xs text-signal">
                        {nameOf(uid)}
                        <button aria-label={`Remove ${nameOf(uid)} from ${c.name}`} onClick={() => control({ action: "unassign", channel_id: c.id, target_user_id: uid })}>
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  {addable.length > 0 && (
                    <select aria-label={`Add participant to ${c.name}`} className="input mt-3 !w-auto !py-1.5" value=""
                      onChange={(e) => e.target.value && control({ action: "assign", channel_id: c.id, target_user_id: e.target.value })}>
                      <option value="">Add participant…</option>
                      {addable.map((u) => <option key={u.user_id} value={u.user_id}>{u.name}</option>)}
                    </select>
                  )}
                </>
              ) : null}
            </li>
          );
        })}
      </ul>

      {canManage && (
        <form className="flex flex-wrap items-end gap-3 border-t border-white/10 pt-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await control({ action: "create_channel", name: name.trim(), kind: priv ? "private" : "standard" })) setName("");
          }}>
          <div className="min-w-[10rem] flex-1">
            <label className="label" htmlFor="chn">New channel</label>
            <input id="chn" className="input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Graphics" />
          </div>
          <label className="flex items-center gap-2 pb-2.5 text-sm text-slate-300">
            <input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} className="accent-green-500" /> Private
          </label>
          <button className="btn-primary" disabled={!name.trim()}><Plus className="h-4 w-4" /> Create</button>
        </form>
      )}
    </section>
  );
}
