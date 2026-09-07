import { RiskLevel, Severity } from "@/types";
import { cn } from "@/lib/utils";
import { AlertTriangle, Info, AlertCircle, ShieldAlert, Bug } from "lucide-react";

/**
 * Severity, at a glance.
 *
 * Five levels with five distinct hues, because the whole point of a findings
 * list is that a reader can pick the two that matter out of eight without
 * reading any of them. CRITICAL and HIGH are the only ones given a filled
 * background; everything below is quieter by design.
 */
const STYLES: Record<string, { className: string; Icon: typeof Info }> = {
  CRITICAL: {
    className: "bg-red-500/15 text-red-300 border-red-500/40",
    Icon: ShieldAlert,
  },
  HIGH: {
    className: "bg-orange-500/15 text-orange-300 border-orange-500/40",
    Icon: AlertCircle,
  },
  MEDIUM: {
    className: "bg-amber-500/10 text-amber-400 border-amber-500/25",
    Icon: AlertTriangle,
  },
  LOW: {
    className: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
    Icon: Bug,
  },
  INFO: {
    className: "bg-slate-800/60 text-slate-400 border-slate-700",
    Icon: Info,
  },
};

export function RiskBadge({
  level,
  size = "md",
}: {
  level: RiskLevel | Severity;
  size?: "sm" | "md";
}) {
  const style = STYLES[level] ?? STYLES.INFO;
  const Icon = style.Icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md font-medium uppercase tracking-[0.08em] border whitespace-nowrap",
        size === "sm" ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-[11px]",
        style.className
      )}
    >
      <Icon className={size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5"} />
      {level}
    </span>
  );
}
