"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ORG_TYPES } from "@/lib/utils";
import Notice from "@/components/Notice";

export default function CreateOrgForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [orgType, setOrgType] = useState("production_company");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { data, error: err } = await createClient()
      .from("organizations")
      .insert({ name: name.trim(), description: description.trim() || null, org_type: orgType })
      .select("id")
      .single();
    if (err || !data) {
      setLoading(false);
      return setError("Could not create the organization. Please check the name and try again.");
    }
    router.push(`/organizations/${data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-4">
      <h2 className="font-semibold text-white">Create an organization</h2>
      {error && <Notice>{error}</Notice>}
      <div>
        <label className="label" htmlFor="oname">Name</label>
        <input id="oname" required minLength={2} maxLength={120} className="input" value={name}
          onChange={(e) => setName(e.target.value)} placeholder="e.g. BMU Media Team" />
      </div>
      <div>
        <label className="label" htmlFor="otype">Type</label>
        <select id="otype" className="input" value={orgType} onChange={(e) => setOrgType(e.target.value)}>
          {ORG_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="odesc">Description (optional)</label>
        <textarea id="odesc" rows={3} className="input" value={description}
          onChange={(e) => setDescription(e.target.value)} />
      </div>
      <button className="btn-primary" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create organization
      </button>
    </form>
  );
}
