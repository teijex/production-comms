"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PRODUCTION_ROLES } from "@/lib/utils";
import Notice from "@/components/Notice";

type OrgOpt = { id: string; name: string; members: { user_id: string; name: string }[] };
type Prod = {
  id: string; organization_id: string; name: string; description: string | null;
  production_date: string | null; start_time: string | null; expected_end_time: string | null;
  director_id: string | null;
};

const CREW_ROLES = PRODUCTION_ROLES.filter((r) => r.value !== "director" && r.value !== "guest");

export default function ProductionForm({
  orgs, defaultOrgId, production,
}: { orgs: OrgOpt[]; defaultOrgId?: string; production?: Prod }) {
  const router = useRouter();
  const editing = !!production;
  const [orgId, setOrgId] = useState(production?.organization_id ?? defaultOrgId ?? orgs[0]?.id ?? "");
  const [name, setName] = useState(production?.name ?? "");
  const [description, setDescription] = useState(production?.description ?? "");
  const [date, setDate] = useState(production?.production_date ?? "");
  const [start, setStart] = useState(production?.start_time?.slice(0, 5) ?? "");
  const [end, setEnd] = useState(production?.expected_end_time?.slice(0, 5) ?? "");
  const [director, setDirector] = useState(production?.director_id ?? "");
  const [crew, setCrew] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const org = orgs.find((o) => o.id === orgId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setMsg(null);
    const supabase = createClient();
    const fields = {
      name: name.trim(),
      description: description.trim() || null,
      production_date: date || null,
      start_time: start || null,
      expected_end_time: end || null,
    };

    if (editing) {
      const { data, error } = await supabase.from("productions")
        .update({ ...fields, director_id: director || null }).eq("id", production!.id).select("id");
      setLoading(false);
      if (error || !data?.length) return setMsg({ tone: "error", text: "Could not save. Check the details and your permissions." });
      setMsg({ tone: "success", text: "Production updated." });
      return router.refresh();
    }

    const { data, error } = await supabase.from("productions")
      .insert({ ...fields, organization_id: orgId, director_id: director || null }).select("id").single();
    if (error || !data) {
      setLoading(false);
      return setMsg({ tone: "error", text: "Could not create the production. You need to be an owner, admin or manager." });
    }
    const rows = Object.entries(crew)
      .filter(([uid, role]) => role && uid !== director)
      .map(([user_id, production_role]) => ({ production_id: data.id, user_id, production_role }));
    if (rows.length) await supabase.from("production_members").insert(rows);
    router.push(`/productions/${data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <h2 className="font-semibold text-white">{editing ? "Production details" : "New production"}</h2>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      {!editing && (
        <div>
          <label className="label" htmlFor="org">Organization</label>
          <select id="org" className="input" value={orgId} onChange={(e) => { setOrgId(e.target.value); setDirector(""); setCrew({}); }}>
            {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className="label" htmlFor="pname">Production name</label>
        <input id="pname" required minLength={2} maxLength={160} className="input" value={name}
          onChange={(e) => setName(e.target.value)} placeholder="e.g. BMU Annual Conference" />
      </div>
      <div>
        <label className="label" htmlFor="pdesc">Description</label>
        <textarea id="pdesc" rows={3} className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="pdate">Date</label>
          <input id="pdate" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="pstart">Start time</label>
          <input id="pstart" type="time" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="pend">Expected end</label>
          <input id="pend" type="time" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="pdir">Director</label>
        <select id="pdir" className="input" value={director} onChange={(e) => setDirector(e.target.value)}>
          <option value="">{editing ? "No director" : "Me (default)"}</option>
          {org?.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}
        </select>
      </div>

      {!editing && org && org.members.length > 0 && (
        <div>
          <p className="label">Assign crew (optional)</p>
          <ul className="space-y-2">
            {org.members.filter((m) => m.user_id !== director).map((m) => (
              <li key={m.user_id} className="flex items-center justify-between gap-3">
                <span className="truncate text-sm text-white">{m.name}</span>
                <select aria-label={`Role for ${m.name}`} className="input !w-auto !py-1.5" value={crew[m.user_id] ?? ""}
                  onChange={(e) => setCrew((c) => ({ ...c, [m.user_id]: e.target.value }))}>
                  <option value="">Not assigned</option>
                  {CREW_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button className="btn-primary" disabled={loading || !orgId}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        {editing ? "Save changes" : "Create production"}
      </button>
    </form>
  );
}
