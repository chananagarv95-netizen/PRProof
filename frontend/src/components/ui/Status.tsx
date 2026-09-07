import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Loader2,
  XCircle,
} from "lucide-react";

/**
 * One vocabulary of states, used everywhere a claim has an outcome.
 *
 * The product's whole value is being precise about what is known, so the four
 * outcomes are kept distinct and never collapsed: something passed, something
 * failed, something could not be attempted, and something has not run yet.
 * "Could not be attempted" is not a failure, and the UI must never render it
 * as one.
 */
export type Tone = "good" | "bad" | "warn" | "idle" | "pending";

export const TONE_TEXT: Record<Tone, string> = {
  good: "text-emerald-400",
  bad: "text-red-400",
  warn: "text-amber-400",
  idle: "text-slate-500",
  pending: "text-sky-400",
};

export const TONE_SURFACE: Record<Tone, string> = {
  good: "border-emerald-500/25 bg-emerald-500/[0.06]",
  bad: "border-red-500/25 bg-red-500/[0.06]",
  warn: "border-amber-500/25 bg-amber-500/[0.06]",
  idle: "border-slate-800 bg-slate-900/40",
  pending: "border-sky-500/25 bg-sky-500/[0.06]",
};

const ICONS: Record<Tone, React.ComponentType<{ className?: string }>> = {
  good: CheckCircle2,
  bad: XCircle,
  warn: AlertTriangle,
  idle: CircleDashed,
  pending: Loader2,
};

export function StatusIcon({
  tone,
  className,
}: {
  tone: Tone;
  className?: string;
}) {
  const Icon = ICONS[tone];
  return (
    <Icon
      className={cn(
        "shrink-0",
        TONE_TEXT[tone],
        tone === "pending" && "animate-spin",
        className ?? "w-4 h-4"
      )}
    />
  );
}

/** A compact state chip: icon plus a short, upper-case verdict. */
export function StatusPill({
  tone,
  label,
  className,
}: {
  tone: Tone;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium uppercase tracking-[0.1em] whitespace-nowrap",
        TONE_SURFACE[tone],
        TONE_TEXT[tone],
        className
      )}
    >
      <StatusIcon tone={tone} className="w-3.5 h-3.5" />
      {label}
    </span>
  );
}

/**
 * A full-width outcome block: the headline result of a step, plus the sentence
 * that says exactly what it does and does not mean.
 */
export function Verdict({
  tone,
  title,
  detail,
  size = "md",
  children,
}: {
  tone: Tone;
  title: string;
  detail?: React.ReactNode;
  size?: "md" | "lg";
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "border rounded-lg",
        TONE_SURFACE[tone],
        size === "lg" ? "px-5 py-4" : "px-4 py-3"
      )}
    >
      <div className="flex items-start gap-3">
        <StatusIcon tone={tone} className={size === "lg" ? "w-5 h-5 mt-0.5" : "w-4 h-4 mt-0.5"} />
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "font-semibold tracking-tight",
              TONE_TEXT[tone],
              size === "lg" ? "text-base" : "text-sm"
            )}
          >
            {title}
          </div>
          {detail && (
            <p className="text-slate-400 text-sm mt-1 leading-relaxed">{detail}</p>
          )}
          {children && <div className="mt-3">{children}</div>}
        </div>
      </div>
    </div>
  );
}
