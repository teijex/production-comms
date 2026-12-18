import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function AuthShell({
  title, subtitle, children, footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(34,197,94,0.08),transparent_60%)]" />
      <Link href="/" className="relative mb-8"><Logo /></Link>
      <div className="card relative w-full max-w-md animate-fadeUp">
        <h1 className="text-xl font-bold text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
      {footer && <div className="relative mt-6 text-sm text-slate-400">{footer}</div>}
      <p className="relative mt-8 text-[11px] font-semibold tracking-[0.3em] text-slate-600">
        EVERY CREW. ONE CONNECTION.
      </p>
    </div>
  );
}
