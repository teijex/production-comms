"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn } from "lucide-react";

function extractToken(value: string) {
  const t = value.trim();
  const m = t.match(/\/join\/([A-Za-z0-9]+)/);
  return m ? m[1] : t.replace(/[^A-Za-z0-9]/g, "");
}

export default function JoinForm() {
  const router = useRouter();
  const [value, setValue] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const token = extractToken(value);
    if (token.length >= 16) router.push(`/join/${token}`);
  }

  return (
    <form onSubmit={onSubmit} className="flex gap-2">
      <input
        className="input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Paste an invitation link"
        aria-label="Invitation link"
      />
      <button className="btn-secondary shrink-0" disabled={extractToken(value).length < 16}>
        <LogIn className="h-4 w-4" /> Join
      </button>
    </form>
  );
}
