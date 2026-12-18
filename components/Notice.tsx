import { cn } from "@/lib/utils";

export default function Notice({
  tone = "error",
  children,
}: {
  tone?: "error" | "success" | "info";
  children: React.ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-3 py-2 text-sm",
        tone === "error" && "border-alert/40 bg-alert/10 text-red-300",
        tone === "success" && "border-signal/40 bg-signal/10 text-green-300",
        tone === "info" && "border-sky-500/30 bg-sky-500/10 text-sky-200"
      )}
    >
      {children}
    </p>
  );
}
