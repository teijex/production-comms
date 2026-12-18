"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import AuthShell from "@/components/AuthShell";
import Notice from "@/components/Notice";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => setReady(!!data.user));
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setLoading(true);
    const { error: err } = await createClient().auth.updateUser({ password });
    if (err) {
      setLoading(false);
      return setError(err.message);
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <AuthShell title="Choose a new password">
      {ready === null && <p className="text-sm text-slate-400">Checking your link…</p>}
      {ready === false && (
        <div className="space-y-4">
          <Notice>This reset link is invalid or has expired.</Notice>
          <Link href="/forgot-password" className="btn-primary w-full">Request a new link</Link>
        </div>
      )}
      {ready && (
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <Notice>{error}</Notice>}
          <div>
            <label className="label" htmlFor="pw">New password</label>
            <input id="pw" type="password" required autoComplete="new-password" className="input"
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="pw2">Confirm password</label>
            <input id="pw2" type="password" required autoComplete="new-password" className="input"
              value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          <button className="btn-primary w-full" disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />} Update password
          </button>
        </form>
      )}
    </AuthShell>
  );
}
