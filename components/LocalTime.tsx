"use client";
import { useEffect, useState } from "react";

export default function LocalTime({
  iso, mode = "datetime",
}: { iso: string; mode?: "datetime" | "time" | "date" }) {
  const [text, setText] = useState("");
  useEffect(() => {
    const d = new Date(iso);
    setText(
      mode === "date"
        ? d.toLocaleDateString(undefined, { dateStyle: "medium" })
        : mode === "time"
        ? d.toLocaleTimeString(undefined, { timeStyle: "short" })
        : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    );
  }, [iso, mode]);
  return <span suppressHydrationWarning>{text || "…"}</span>;
}
