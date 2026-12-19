"use client";
import { useState } from "react";
import { Loader2, KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Notice from "@/components/Notice";

export default function PasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (password.length < 8) return setMsg({ tone: "error", text: "Password must be at least 8 characters." });
    if (password !== confirm) return setMsg({ tone: "error", text: "Passwords do not match." });
    setLoading(true);
    const { error } = await createClient().auth.updateUser({ password });
    setLoading(false);
    if (error) return setMsg({ tone: "error", text: error.message });
    setPassword(""); setConfirm("");
    setMsg({ tone: "success", text: "Password updated." });
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <h2 className="font-semibold text-white">Change password</h2>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="np">New password</label>
          <input id="np" type="password" autoComplete="new-password" className="input" value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="cp">Confirm</label>
          <input id="cp" type="password" autoComplete="new-password" className="input" value={confirm}
            onChange={(e) => setConfirm(e.target.value)} />
        </div>
      </div>
      <button className="btn-secondary" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Update password
      </button>
    </form>
  );
}
