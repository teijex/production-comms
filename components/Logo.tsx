export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="46" height="46" rx="12" fill="#0d1624" stroke="#22c55e" strokeOpacity="0.55" />
      <rect x="20" y="10" width="8" height="17" rx="4" fill="#22c55e" />
      <path d="M14 23a10 10 0 0 0 20 0" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M24 33v5M18 38h12" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M8 19.5a17 17 0 0 0 0 9M40 19.5a17 17 0 0 1 0 9" stroke="#4ade80" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <div className="flex items-center gap-3">
      <LogoMark size={size} />
      <div className="leading-none">
        <div className="text-sm font-extrabold tracking-[0.18em] text-white">PRODUCTION</div>
        <div className="mt-1 text-[11px] font-bold tracking-[0.5em] text-signal">COMMS</div>
      </div>
    </div>
  );
}
