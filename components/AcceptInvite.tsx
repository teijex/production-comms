"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import Notice from "@/components/Notice";

export default function AcceptInvite({ token }: { token: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/invitations/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoading(false);
      return setError(json.error ?? "Could not accept the invitation.");
    }
    router.push(json.redirect ?? "/dashboard");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && <Notice>{error}</Notice>}
      <button onClick={accept} disabled={loading} className="btn-primary w-full">
        {loading && <Loader2 className="h-4 w-4 animate-spin" />} Accept invitation
      </button>
    </div>
  );
}
