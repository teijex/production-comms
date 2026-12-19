"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Link2, Loader2, Trash2, Ban, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ORG_ROLE_LABELS, PRODUCTION_ROLES } from "@/lib/utils";
import LocalTime from "@/components/LocalTime";
import Notice from "@/components/Notice";

type Member = {
  id: string; user_id: string; role: string; status: string;
  profiles: { full_name: string | null; email: string | null; professional_role: string | null } | null;
};
type Invite = {
  id: string; kind: string; email: string | null; token: string; is_guest: boolean;
  max_uses: number; use_count: number; expires_at: string; revoked_at: string | null;
  production_role: string | null; org_role: string;
};

type Props = {
  orgId: string;
  callerId: string;
  callerRole: string;
  members: Member[];
  invitations: Invite[];
  productions: { id: string; name: string }[];
  assignments: Record<string, { name: string; role: string }[]>;
};

const INVITE_ROLES = PRODUCTION_ROLES.filter((r) => r.value !== "director" && r.value !== "guest");

export default function TeamManager(p: Props) {
  const router = useRouter();
  const isOwner = p.callerRole === "owner";
  const canManage = isOwner || p.callerRole === "admin";
  const canInvite = canManage || p.callerRole === "manager";

  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const [mode, setMode] = useState<"org" | "production" | "guest">(canManage ? "org" : "production");
  const [email, setEmail] = useState("");
  const [orgRole, setOrgRole] = useState("member");
  const [prodRole, setProdRole] = useState("camera");
  const [productionId, setProductionId] = useState(p.productions[0]?.id ?? "");
  const [guestHours, setGuestHours] = useState(24);
  const [maxUses, setMaxUses] = useState(1);
  const [expiresDays, setExpiresDays] = useState(7);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      window.prompt("Copy this link:", text);
    }
  }

  async function createInvite(e: React.FormEvent) {
    e.preventDefault();
    setBusy("invite"); setMsg(null); setLink(null);
    const trimmed = email.trim();
    const res = await fetch("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organization_id: p.orgId,
        kind: mode === "org" ? "organization" : "production",
        production_id: mode === "org" ? null : productionId,
        email: trimmed || null,
        org_role: mode === "org" ? orgRole : "member",
        production_role: mode === "guest" ? "guest" : prodRole,
        is_guest: mode === "guest",
        guest_hours: mode === "guest" ? guestHours : null,
        max_uses: trimmed ? 1 : maxUses,
        expires_days: expiresDays,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setMsg({ tone: "error", text: json.error ?? "Could not create the invitation." });
    setLink(json.link);
    router.refresh();
  }

  async function memberAction(method: "PATCH" | "DELETE", userId: string, extra: object = {}) {
    setBusy(userId); setMsg(null);
    const res = await fetch("/api/team/members", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organization_id: p.orgId, user_id: userId, ...extra }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setMsg({ tone: "error", text: json.error ?? "Action failed." });
    setMsg({ tone: "success", text: "Done." });
    router.refresh();
  }

  async function revoke(id: string) {
    setBusy(id);
    await createClient().from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", id);
    setBusy(null);
    router.refresh();
  }

  function inviteState(i: Invite) {
    if (i.revoked_at) return "Revoked";
    if (new Date(i.expires_at) < new Date()) return "Expired";
    if (i.use_count >= i.max_uses) return "Used";
    return "Active";
  }

  return (
    <div className="space-y-6">
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <section className="card">
        <h2 className="mb-4 font-semibold text-white">Members ({p.members.length})</h2>
        <ul className="divide-y divide-white/5">
          {p.members.map((m) => {
            const mine = m.user_id === p.callerId;
            const locked = m.role === "owner" || mine || !canManage || (m.role === "admin" && !isOwner);
            const assigns = p.assignments[m.user_id] ?? [];
            return (
              <li key={m.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">
                    {m.profiles?.full_name || "Unnamed"} {mine && <span className="text-xs text-slate-500">(you)</span>}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {m.profiles?.email} · {m.profiles?.professional_role || "No role set"}
                  </p>
                  {assigns.length > 0 && (
                    <p className="mt-1 text-xs text-slate-400">
                      Assigned: {assigns.map((a) => `${a.name} (${PRODUCTION_ROLES.find((r) => r.value === a.role)?.label ?? a.role})`).join(", ")}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`badge ${m.status === "active" ? "bg-signal/15 text-signal" : "bg-amber-500/15 text-amber-300"}`}>
                    {m.status}
                  </span>
                  {locked ? (
                    <span className="badge bg-white/10 text-slate-300">{ORG_ROLE_LABELS[m.role]}</span>
                  ) : (
                    <select
                      className="input !w-auto !py-1.5"
                      value={m.role}
                      disabled={busy === m.user_id}
                      onChange={(e) => memberAction("PATCH", m.user_id, { role: e.target.value })}
                      aria-label="Organization role"
                    >
                      {isOwner && <option value="admin">Admin</option>}
                      <option value="manager">Manager</option>
                      <option value="member">Member</option>
                    </select>
                  )}
                  {!locked && (
                    <>
                      <button
                        className="btn-secondary !px-3 !py-1.5 text-xs"
                        disabled={busy === m.user_id}
                        onClick={() => memberAction("PATCH", m.user_id, { status: m.status === "active" ? "suspended" : "active" })}
                      >
                        {m.status === "active" ? <Ban className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                        {m.status === "active" ? "Suspend" : "Restore"}
                      </button>
                      <button
                        className="btn-danger !px-3 !py-1.5 text-xs"
                        disabled={busy === m.user_id}
                        onClick={() => {
                          if (window.confirm(`Remove ${m.profiles?.full_name || "this member"} from the organization and all its productions?`))
                            memberAction("DELETE", m.user_id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {canInvite && (
        <section className="card">
          <h2 className="mb-1 font-semibold text-white">Invite people</h2>
          <p className="mb-4 text-xs text-slate-500">
            Creates a secure link. If you enter an email, the link only works for that email address.
            Send the link by email, WhatsApp or any messenger. The platform does not send emails itself.
          </p>
          <form onSubmit={createInvite} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="mode">Invite as</label>
              <select id="mode" className="input" value={mode} onChange={(e) => setMode(e.target.value as any)}>
                {canManage && <option value="org">Organization member</option>}
                <option value="production">Production crew member</option>
                <option value="guest">Temporary guest (one production)</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="iemail">Email (optional)</label>
              <input id="iemail" type="email" className="input" value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="Locks the link to this email" />
            </div>

            {mode === "org" ? (
              <div>
                <label className="label" htmlFor="orole">Organization role</label>
                <select id="orole" className="input" value={orgRole} onChange={(e) => setOrgRole(e.target.value)}>
                  {isOwner && <option value="admin">Admin</option>}
                  <option value="manager">Manager</option>
                  <option value="member">Member</option>
                </select>
              </div>
            ) : (
              <>
                <div>
                  <label className="label" htmlFor="iprod">Production</label>
                  <select id="iprod" className="input" value={productionId} onChange={(e) => setProductionId(e.target.value)}>
                    {p.productions.length === 0 && <option value="">No open productions</option>}
                    {p.productions.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
                  </select>
                </div>
                {mode === "production" && (
                  <div>
                    <label className="label" htmlFor="prole">Production role</label>
                    <select id="prole" className="input" value={prodRole} onChange={(e) => setProdRole(e.target.value)}>
                      {INVITE_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </div>
                )}
                {mode === "guest" && (
                  <div>
                    <label className="label" htmlFor="ghours">Guest access lasts (hours)</label>
                    <input id="ghours" type="number" min={1} max={720} className="input" value={guestHours}
                      onChange={(e) => setGuestHours(Number(e.target.value))} />
                  </div>
                )}
              </>
            )}

            {!email.trim() && (
              <div>
                <label className="label" htmlFor="uses">Max people who can use it</label>
                <input id="uses" type="number" min={1} max={500} className="input" value={maxUses}
                  onChange={(e) => setMaxUses(Number(e.target.value))} />
              </div>
            )}
            <div>
              <label className="label" htmlFor="days">Link expires in (days)</label>
              <input id="days" type="number" min={1} max={30} className="input" value={expiresDays}
                onChange={(e) => setExpiresDays(Number(e.target.value))} />
            </div>

            <div className="sm:col-span-2">
              <button className="btn-primary" disabled={busy === "invite" || (mode !== "org" && !productionId)}>
                {busy === "invite" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                Create invitation link
              </button>
            </div>
          </form>

          {link && (
            <div className="mt-4 rounded-lg border border-signal/30 bg-signal/10 p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-signal">Invitation link ready</p>
              <div className="flex gap-2">
                <input readOnly className="input" value={link} onFocus={(e) => e.currentTarget.select()} />
                <button type="button" className="btn-secondary shrink-0" onClick={() => copy(link, "new")}>
                  {copied === "new" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} Copy
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {canInvite && (
        <section className="card">
          <h2 className="mb-4 font-semibold text-white">Invitations</h2>
          {p.invitations.length === 0 ? (
            <p className="text-sm text-slate-500">No invitations yet.</p>
          ) : (
            <ul className="divide-y divide-white/5">
              {p.invitations.map((i) => {
                const state = inviteState(i);
                const url = typeof window !== "undefined" ? `${window.location.origin}/join/${i.token}` : "";
                return (
                  <li key={i.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 text-sm">
                      <p className="truncate text-white">
                        {i.email || "Anyone with the link"}{" "}
                        <span className="text-xs text-slate-500">
                          · {i.is_guest ? "Guest" : i.kind === "organization" ? `Org ${i.org_role}` : "Production crew"}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        Used {i.use_count}/{i.max_uses} · expires <LocalTime iso={i.expires_at} />
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`badge ${state === "Active" ? "bg-signal/15 text-signal" : "bg-white/10 text-slate-400"}`}>{state}</span>
                      {state === "Active" && (
                        <>
                          <button className="btn-secondary !px-3 !py-1.5 text-xs" onClick={() => copy(url, i.id)}>
                            {copied === i.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} Copy
                          </button>
                          <button className="btn-danger !px-3 !py-1.5 text-xs" disabled={busy === i.id} onClick={() => revoke(i.id)}>
                            Revoke
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
