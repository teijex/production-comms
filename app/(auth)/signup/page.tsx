"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { safeNext, PROFESSIONAL_ROLES } from "@/lib/utils";
import AuthShell from "@/components/AuthShell";
import Notice from "@/components/Notice";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    full_name: "", organization_name: "", professional_role: PROFESSIONAL_ROLES[0],
    email: "", password: "", confirm: "",
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (form.password.length < 8) return setMessage("Password must be at least 8 characters.");
    if (form.password !== form.confirm) return setMessage("Passwords do not match.");

    setLoading(true);
    const supabase = createClient();
    const next = safeNext(new URLSearchParams(window.location.search).get("next"));
    const { data, error } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        data: {
          full_name: form.full_name.trim(),
          organization_name: form.organization_name.trim(),
          professional_role: form.professional_role,
        },
      },
    });
    if (error) {
      setLoading(false);
      return setMessage(error.message);
    }
    if (data.session) {
      router.push(next);
      router.refresh();
    } else {
      router.push(`/verify-email?email=${encodeURIComponent(form.email.trim())}`);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Set up your production profile."
      footer={<>Already registered? <Link href="/login" className="font-semibold text-signal hover:underline">Sign in</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {message && <Notice>{message}</Notice>}
        <div>
          <label className="label" htmlFor="full_name">Full name</label>
          <input id="full_name" required minLength={2} className="input" value={form.full_name}
            onChange={(e) => set("full_name", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="org">Organization (optional)</label>
          <input id="org" className="input" value={form.organization_name}
            onChange={(e) => set("organization_name", e.target.value)} placeholder="Church, studio, station…" />
        </div>
        <div>
          <label className="label" htmlFor="role">Professional role</label>
          <select id="role" className="input" value={form.professional_role}
            onChange={(e) => set("professional_role", e.target.value)}>
            {PROFESSIONAL_ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" required autoComplete="email" className="input"
            value={form.email} onChange={(e) => set("email", e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pw">Password</label>
            <input id="pw" type="password" required autoComplete="new-password" className="input"
              value={form.password} onChange={(e) => set("password", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="pw2">Confirm</label>
            <input id="pw2" type="password" required autoComplete="new-password" className="input"
              value={form.confirm} onChange={(e) => set("confirm", e.target.value)} />
          </div>
        </div>
        <button className="btn-primary w-full" disabled={loading}>
          {loading && <Loader2 className="h-4 w-4 animate-spin" />} Create account
        </button>
      </form>
    </AuthShell>
  );
}
