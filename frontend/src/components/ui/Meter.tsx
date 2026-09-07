import { cn } from "@/lib/utils";

/**
 * A proportion, drawn in CSS.
 *
 * Deliberately not a chart library: there are exactly two quantities in this
 * product that benefit from a bar -- a risk score out of 100 and an agreement
 * score in basis points -- and both are single values. A dependency for that
 * would be weight without meaning.
 *
 * `value` and `max` are integers, matching the evidence bundle, which carries
 * no floats anywhere.
 */
export function Meter({
  value,
  max = 100,
  tone = "accent",
  className,
  label,
}: {
  value: number;
  max?: number;
  tone?: "accent" | "good" | "warn" | "bad";
  className?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(value, max));
  const pct = max === 0 ? 0 : (clamped / max) * 100;

  const fills = {
    accent: "bg-sky-500",
    good: "bg-emerald-500",
    warn: "bg-amber-500",
    bad: "bg-red-500",
  };

  return (
    <div
      className={cn("h-1.5 w-full rounded-full bg-slate-800 overflow-hidden", className)}
      role="meter"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-500", fills[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/**
 * Two counts shown as one proportional bar: how much of the whole each side
 * accounts for. Used for shared findings versus each reviewer's own.
 */
export function SegmentBar({
  segments,
  className,
}: {
  segments: { value: number; tone: "accent" | "good" | "warn" | "bad" | "muted"; label: string }[];
  className?: string;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const fills = {
    accent: "bg-sky-500",
    good: "bg-emerald-500",
    warn: "bg-amber-500",
    bad: "bg-red-500",
    muted: "bg-slate-700",
  };

  if (total === 0) {
    return <div className={cn("h-1.5 w-full rounded-full bg-slate-800", className)} />;
  }

  return (
    <div className={cn("h-1.5 w-full rounded-full bg-slate-800 overflow-hidden flex", className)}>
      {segments.map((s) =>
        s.value === 0 ? null : (
          <div
            key={s.label}
            className={fills[s.tone]}
            style={{ width: `${(s.value / total) * 100}%` }}
            title={`${s.label}: ${s.value}`}
          />
        )
      )}
    </div>
  );
}
