"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ORG_TYPES } from "@/lib/utils";
import Notice from "@/components/Notice";

type Org = { id: string; name: string; description: string | null; org_type: string };

export default function OrgEditForm({
  org, canEdit, isOwner,
}: { org: Org; canEdit: boolean; isOwner: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(org.name);
  const [description, setDescription] = useState(org.description ?? "");
  const [orgType, setOrgType] = useState(org.org_type);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMsg(null);
    const { data, error } = await createClient()
      .from("organizations")
      .update({ name: name.trim(), description: description.trim() || null, org_type: orgType })
      .eq("id", org.id)
      .select("id");
    setLoading(false);
    if (error || !data?.length) return setMsg({ tone: "error", text: "You do not have permission, or the details are invalid." });
    setMsg({ tone: "success", text: "Organization updated." });
    router.refresh();
  }

  async function remove() {
    if (!window.confirm(`Delete "${org.name}" and ALL of its productions? This cannot be undone.`)) return;
    setLoading(true);
    const { data, error } = await createClient().from("organizations").delete().eq("id", org.id).select("id");
    if (error || !data?.length) {
      setLoading(false);
      return setMsg({ tone: "error", text: "Only the owner can delete an organization." });
    }
    router.push("/organizations");
    router.refresh();
  }

  return (
    <form onSubmit={save} className="card space-y-4">
      <h2 className="font-semibold text-white">Organization settings</h2>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <div>
        <label className="label" htmlFor="n">Name</label>
        <input id="n" className="input" required minLength={2} maxLength={120} value={name}
          disabled={!canEdit} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="t">Type</label>
        <select id="t" className="input" value={orgType} disabled={!canEdit}
          onChange={(e) => setOrgType(e.target.value)}>
          {ORG_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="d">Description</label>
        <textarea id="d" rows={3} className="input" value={description} disabled={!canEdit}
          onChange={(e) => setDescription(e.target.value)} />
      </div>
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save changes
          </button>
          {isOwner && (
            <button type="button" onClick={remove} className="btn-danger" disabled={loading}>
              <Trash2 className="h-4 w-4" /> Delete organization
            </button>
          )}
        </div>
      )}
    </form>
  );
}
