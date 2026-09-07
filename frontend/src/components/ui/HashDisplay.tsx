"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A hash, shown in full on demand.
 *
 * Truncation is presentation only -- the copy button always yields the whole
 * digest, because a partially-copied hash silently fails verification.
 */
export function HashDisplay({
  value,
  label,
  truncate = true,
  className,
  tone = "default",
}: {
  value: string;
  label?: string;
  truncate?: boolean;
  className?: string;
  tone?: "default" | "good" | "bad";
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can be denied; the full value is selectable anyway.
    }
  };

  const shown =
    truncate && value.length > 24
      ? `${value.slice(0, 10)}…${value.slice(-8)}`
      : value;

  return (
    <div
      className={cn(
        "flex items-center gap-3 min-w-0 rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2",
        className
      )}
    >
      {label && (
        <span className="text-[10px] uppercase tracking-[0.12em] text-slate-500 shrink-0 w-[104px] truncate">
          {label}
        </span>
      )}
      <code
        title={value}
        className={cn(
          "font-mono text-xs truncate flex-1 min-w-0",
          tone === "default" && "text-slate-300",
          tone === "good" && "text-emerald-300",
          tone === "bad" && "text-red-300"
        )}
      >
        {shown}
      </code>
      <button
        onClick={copy}
        aria-label={`Copy ${label ?? "value"}`}
        className="shrink-0 text-slate-600 hover:text-slate-200 transition-colors"
      >
        {copied ? (
          <Check className="w-3.5 h-3.5 text-emerald-400" />
        ) : (
          <Copy className="w-3.5 h-3.5" />
        )}
      </button>
    </div>
  );
}
