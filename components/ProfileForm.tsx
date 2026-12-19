"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PROFESSIONAL_ROLES } from "@/lib/utils";
import Notice from "@/components/Notice";

type P = {
  id: string; email: string; full_name: string; organization_name: string;
  professional_role: string; avatar_url: string | null;
};

export default function ProfileForm({ profile }: { profile: P }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    full_name: profile.full_name,
    organization_name: profile.organization_name,
    professional_role: profile.professional_role,
  });
  const [avatar, setAvatar] = useState(profile.avatar_url);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const roles = PROFESSIONAL_ROLES.includes(form.professional_role) || !form.professional_role
    ? PROFESSIONAL_ROLES
    : [form.professional_role, ...PROFESSIONAL_ROLES];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setMsg(null);
    const { error } = await createClient()
      .from("profiles")
      .update({
        full_name: form.full_name.trim(),
        organization_name: form.organization_name.trim() || null,
        professional_role: form.professional_role || null,
      })
      .eq("id", profile.id);
    setLoading(false);
    if (error) return setMsg({ tone: "error", text: "Could not save your profile." });
    setMsg({ tone: "success", text: "Profile saved." });
    router.refresh();
  }

  async function upload(file: File) {
    setMsg(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return setMsg({ tone: "error", text: "Use a JPG, PNG or WebP image." });
    }
    if (file.size > 2 * 1024 * 1024) {
      return setMsg({ tone: "error", text: "Image must be smaller than 2 MB." });
    }
    setUploading(true);
    const supabase = createClient();
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${profile.id}/avatar.${ext}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, {
      upsert: true, contentType: file.type, cacheControl: "3600",
    });
    if (error) {
      setUploading(false);
      return setMsg({ tone: "error", text: "Upload failed. Please try again." });
    }
    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    const url = `${data.publicUrl}?v=${Date.now()}`;
    await supabase.from("profiles").update({ avatar_url: url }).eq("id", profile.id);
    setAvatar(url);
    setUploading(false);
    setMsg({ tone: "success", text: "Photo updated." });
    router.refresh();
  }

  return (
    <form onSubmit={save} className="card space-y-4">
      <h2 className="font-semibold text-white">Profile</h2>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <div className="flex items-center gap-4">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="Profile photo" className="h-20 w-20 rounded-full object-cover" />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-navy-700 text-2xl font-bold text-white">
            {(form.full_name || profile.email).charAt(0).toUpperCase()}
          </div>
        )}
        <div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <button type="button" className="btn-secondary" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} Change photo
          </button>
          <p className="mt-1 text-xs text-slate-500">JPG, PNG or WebP, up to 2 MB.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="pn">Full name</label>
          <input id="pn" required minLength={2} className="input" value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="pe">Email</label>
          <input id="pe" className="input opacity-60" value={profile.email} disabled />
        </div>
        <div>
          <label className="label" htmlFor="po">Organization</label>
          <input id="po" className="input" value={form.organization_name}
            onChange={(e) => setForm({ ...form, organization_name: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="pr">Professional role</label>
          <select id="pr" className="input" value={form.professional_role}
            onChange={(e) => setForm({ ...form, professional_role: e.target.value })}>
            {roles.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
      </div>

      <button className="btn-primary" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save profile
      </button>
    </form>
  );
}
