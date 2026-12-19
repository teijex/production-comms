"use client";
import { useState } from "react";
import { ChevronDown, ChevronUp, Loader2, Megaphone, Mic, MicOff, UserMinus } from "lucide-react";
import type { Channel, Crew } from "@/lib/studio/types";
import { PRODUCTION_ROLES, cn } from "@/lib/utils";

type Props = {
  productionId: string;
  meId: string;
  crew: Crew[];
  channels: Channel[];
  channelMembers: Record<string, string[]>;
  allCall: boolean;
  onDone: () => void;
};

export default function DirectorPanel({ productionId, meId, crew, channels, channelMembers, allCall, onDone }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [mv, setMv] = useState({ from: "", to: "" });
  const [newName, setNewName] = useState("");
  const chans = channels.filter((c) => c.kind !== "all_call");

  async function call(key: string, body: Record<string, unknown>) {
    setBusy(key);
    setMsg(null);
    const res = await fetch("/api/studio/control", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ production_id: productionId, ...body }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setMsg(json.error ?? "Action failed.");
    onDone();
  }

  const isIn = (chId: string, uid: string) => (channelMembers[chId] ?? []).includes(uid);

  return (
    <section className="card space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-white">Director controls</h2>
        <button
          className={allCall ? "btn-danger" : "btn-primary"}
          disabled={busy === "allcall"}
          onClick={() => call("allcall", { action: allCall ? "all_call_stop" : "all_call_start" })}
        >
          {busy === "allcall" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Megaphone className="h-4 w-4" />}
          {allCall ? "End all-call" : "Start all-call"}
        </button>
      </div>
      {msg && <p role="alert" className="rounded-lg border border-alert/40 bg-alert/10 px-3 py-2 text-sm text-red-300">{msg}</p>}

      <ul className="divide-y divide-white/5">
        {crew.filter((u) => u.user_id !== meId).map((u) => {
          const expanded = open === u.user_id;
          const mine = chans.filter((c) => isIn(c.id, u.user_id));
          const others = chans.filter((c) => !isIn(c.id, u.user_id));
          return (
            <li key={u.user_id} className="py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{u.name}</p>
                  <p className="text-xs text-slate-500">{PRODUCTION_ROLES.find((r) => r.value === u.role)?.label ?? u.role}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    className="btn-secondary !px-3 !py-1.5 text-xs"
                    disabled={busy === u.user_id}
                    onClick={() => call(u.user_id, { action: u.muted ? "unmute" : "mute", target_user_id: u.user_id })}
                  >
                    {u.muted ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                    {u.muted ? "Unmute" : "Mute"}
                  </button>
                  <button
                    className="btn-danger !px-3 !py-1.5 text-xs"
                    disabled={busy === u.user_id}
                    onClick={() => window.confirm(`Remove ${u.name} from this production?`) && call(u.user_id, { action: "remove", target_user_id: u.user_id })}
                  >
                    <UserMinus className="h-3.5 w-3.5" /> Remove
                  </button>
                  <button
                    aria-label="Channel access" className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
                    onClick={() => { setOpen(expanded ? null : u.user_id); setMv({ from: "", to: "" }); }}
                  >
                    {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {expanded && (
                <div className="mt-3 space-y-3 rounded-lg bg-white/[0.03] p-3">
                  <div>
                    <p className="mb-2 text-xs uppercase tracking-wider text-slate-500">Channel access (tap to toggle)</p>
                    <div className="flex flex-wrap gap-2">
                      {chans.map((c) => {
                        const on = isIn(c.id, u.user_id);
                        return (
                          <button
                            key={c.id}
                            disabled={busy === u.user_id + c.id}
                            onClick={() => call(u.user_id + c.id, { action: on ? "unassign" : "assign", target_user_id: u.user_id, channel_id: c.id })}
                            className={cn("rounded-full border px-3 py-1 text-xs", on ? "border-signal bg-signal/15 text-signal" : "border-white/15 text-slate-400")}
                          >
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <div>
                      <label className="label">Move from</label>
                      <select className="input !py-1.5" value={mv.from} onChange={(e) => setMv({ ...mv, from: e.target.value })}>
                        <option value="">Select…</option>
                        {mine.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="label">To</label>
                      <select className="input !py-1.5" value={mv.to} onChange={(e) => setMv({ ...mv, to: e.target.value })}>
                        <option value="">Select…</option>
                        {others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <button
                      className="btn-secondary !py-2" disabled={!mv.from || !mv.to}
                      onClick={() => call(u.user_id + "mv", { action: "move", target_user_id: u.user_id, from_channel_id: mv.from, channel_id: mv.to })}
                    >
                      Move
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (newName.trim()) call("newch", { action: "create_channel", name: newName.trim(), kind: "private" }).then(() => setNewName(""));
        }}
      >
        <input className="input" value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} placeholder="New private channel name" aria-label="New private channel name" />
        <button className="btn-secondary shrink-0" disabled={busy === "newch" || !newName.trim()}>Create</button>
      </form>
    </section>
  );
}
