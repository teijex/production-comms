"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MailCheck, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import AuthShell from "@/components/AuthShell";
import Notice from "@/components/Notice";

export default function VerifyEmailPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    setEmail(new URLSearchParams(window.location.search).get("email") ?? "");
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function resend() {
    if (!email) return setMsg({ tone: "error", text: "Enter your email address first." });
    setLoading(true);
    setMsg(null);
    const { error } = await createClient().auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
    });
    setLoading(false);
    if (error) return setMsg({ tone: "error", text: error.message });
    setMsg({ tone: "success", text: "Verification email sent." });
    setCooldown(60);
  }

  return (
    <AuthShell
      title="Check your email"
      subtitle="We sent a verification link. Open it to activate your account."
      footer={<Link href="/login" className="font-semibold text-signal hover:underline">Back to sign in</Link>}
    >
      <div className="space-y-4">
        <div className="flex justify-center"><MailCheck className="h-12 w-12 text-signal" /></div>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <button onClick={resend} disabled={loading || cooldown > 0} className="btn-secondary w-full">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend verification email"}
        </button>
        <p className="text-xs text-slate-500">Check your spam folder if it does not arrive within a minute.</p>
      </div>
    </AuthShell>
  );
}
