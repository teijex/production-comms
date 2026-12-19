"use client";
import { useState } from "react";
import { Check, Copy, Link2, Loader2 } from "lucide-react";
import { PRODUCTION_ROLES } from "@/lib/utils";
import Notice from "@/components/Notice";

const CREW_ROLES = PRODUCTION_ROLES.filter((r) => r.value !== "director" && r.value !== "guest");

export default function ProductionInvite({ orgId, productionId }: { orgId: string; productionId: string }) {
  const [role, setRole] = useState("camera");
  const [guest, setGuest] = useState(false);
  const [hours, setHours] = useState(24);
  const [uses, setUses] = useState(1);
  const [loading, setLoading] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null); setLink(null);
    const res = await fetch("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organization_id: orgId, kind: "production", production_id: productionId,
        production_role: guest ? "guest" : role, is_guest: guest,
        guest_hours: guest ? hours : null, max_uses: uses, expires_days: 7,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) return setError(json.error ?? "Could not create the link.");
    setLink(json.link);
  }

  async function copy() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    catch { window.prompt("Copy this link:", link); }
  }

  return (
    <section className="card space-y-4">
      <h2 className="font-semibold text-white">Invite crew to this production</h2>
      {error && <Notice>{error}</Notice>}
      <form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
        <label className="flex items-center gap-2 text-sm text-slate-300 sm:col-span-2">
          <input type="checkbox" checked={guest} onChange={(e) => setGuest(e.target.checked)} className="accent-green-500" />
          Temporary guest (limited to this production, expires automatically)
        </label>
        {guest ? (
          <div>
            <label className="label" htmlFor="gh">Guest access lasts (hours)</label>
            <input id="gh" type="number" min={1} max={720} className="input" value={hours} onChange={(e) => setHours(Number(e.target.value))} />
          </div>
        ) : (
          <div>
            <label className="label" htmlFor="ir">Role</label>
            <select id="ir" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
              {CREW_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="iu">People who can use the link</label>
          <input id="iu" type="number" min={1} max={500} className="input" value={uses} onChange={(e) => setUses(Number(e.target.value))} />
        </div>
        <div className="sm:col-span-2">
          <button className="btn-primary" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} Create invitation link
          </button>
        </div>
      </form>
      {link && (
        <div className="flex gap-2">
          <input readOnly className="input" value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invitation link" />
          <button type="button" className="btn-secondary shrink-0" onClick={copy}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} Copy
          </button>
        </div>
      )}
    </section>
  );
}
