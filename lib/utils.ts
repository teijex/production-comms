export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function formatDuration(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

/** Only allow same-site relative redirects. */
export function safeNext(next: string | null | undefined, fallback = "/dashboard") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}

export const ORG_ROLE_LABELS: Record<string, string> = {
  owner: "Owner", admin: "Admin", manager: "Manager", member: "Member",
};

export const ORG_TYPES = [
  { value: "production_company", label: "Production company" },
  { value: "church", label: "Church media department" },
  { value: "tv_station", label: "Television station" },
  { value: "independent", label: "Independent team" },
  { value: "other", label: "Other" },
];

export const PRODUCTION_ROLES = [
  { value: "director", label: "Director" },
  { value: "technical_director", label: "Technical Director" },
  { value: "camera", label: "Camera Operator" },
  { value: "switcher", label: "Video Switcher" },
  { value: "audio", label: "Audio Engineer" },
  { value: "streaming", label: "Streaming Operator" },
  { value: "stage_manager", label: "Stage Manager" },
  { value: "coordinator", label: "Production Coordinator" },
  { value: "guest", label: "Guest" },
  { value: "other", label: "Other" },
];

export const PROFESSIONAL_ROLES = [
  "Production Director", "Technical Director", "Camera Operator",
  "Video Switcher Operator", "Audio Engineer", "Streaming Operator",
  "Stage Manager", "Production Coordinator", "Other",
];

export function statusStyle(status: string) {
  switch (status) {
    case "live": return "bg-signal/15 text-signal";
    case "scheduled": return "bg-sky-500/15 text-sky-300";
    case "paused": return "bg-amber-500/15 text-amber-300";
    case "ended": return "bg-slate-500/20 text-slate-300";
    case "cancelled": return "bg-red-500/15 text-red-300";
    default: return "bg-white/10 text-slate-300";
  }
}

export const EVENT_LABELS: Record<string, string> = {
  joined: "joined the production",
  left: "left the production",
  disconnected: "lost connection",
  reconnecting: "is reconnecting",
  reconnected: "reconnected",
  channel_switched: "switched channel",
  muted_by_director: "was muted by the director",
  unmuted_by_director: "was unmuted by the director",
  removed: "was removed",
  all_call_started: "all-call started",
  all_call_ended: "all-call ended",
  production_started: "production started",
  production_paused: "production paused",
  production_resumed: "production resumed",
  production_ended: "production ended",
};
