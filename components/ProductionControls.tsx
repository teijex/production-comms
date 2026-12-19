"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Pause, Play, Radio, Square, XCircle } from "lucide-react";
import Notice from "@/components/Notice";

export default function ProductionControls({
  productionId, status, canManage,
}: { productionId: string; status: string; canManage: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(action: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(action); setError(null);
    const res = await fetch(`/api/productions/${productionId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setError(json.error ?? "Action failed.");
    router.refresh();
  }

  const spin = (a: string) => busy === a && <Loader2 className="h-4 w-4 animate-spin" />;
  const canEnter = status === "live" || status === "paused" || (status === "scheduled" && canManage);

  return (
    <div className="space-y-3">
      {error && <Notice>{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        {canEnter && (
          <Link href={`/studio/${productionId}`} className="btn-primary">
            <Radio className="h-4 w-4" /> {status === "scheduled" ? "Open studio (prep)" : "Enter studio"}
          </Link>
        )}
        {canManage && status === "scheduled" && (
          <>
            <button className="btn-secondary" disabled={!!busy} onClick={() => act("start")}>{spin("start") || <Play className="h-4 w-4" />} Start production</button>
            <button className="btn-secondary" disabled={!!busy} onClick={() => act("cancel", "Cancel this production?")}>{spin("cancel") || <XCircle className="h-4 w-4" />} Cancel</button>
          </>
        )}
        {canManage && status === "live" && (
          <button className="btn-secondary" disabled={!!busy} onClick={() => act("pause")}>{spin("pause") || <Pause className="h-4 w-4" />} Pause</button>
        )}
        {canManage && status === "paused" && (
          <button className="btn-secondary" disabled={!!busy} onClick={() => act("resume")}>{spin("resume") || <Play className="h-4 w-4" />} Resume</button>
        )}
        {canManage && (status === "live" || status === "paused") && (
          <button className="btn-danger" disabled={!!busy} onClick={() => act("end", "End this production for everyone? This disconnects all audio.")}>
            {spin("end") || <Square className="h-4 w-4" />} End production
          </button>
        )}
      </div>
    </div>
  );
}
