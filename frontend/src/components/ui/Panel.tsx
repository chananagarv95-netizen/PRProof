import { cn } from "@/lib/utils";

/**
 * The single surface every screen is built from.
 *
 * One card shape, one header rhythm, one padding scale. The product shows a
 * lot of dense, unfamiliar material -- hashes, commitments, diffs, verdicts --
 * and the only way that stays readable is if the container never varies.
 */
export function Panel({
  title,
  subtitle,
  right,
  children,
  className,
  bodyClassName,
  flush,
  tone = "default",
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Override the body padding, e.g. for tables and diffs that bleed edge to edge. */
  bodyClassName?: string;
  /** Remove body padding entirely. */
  flush?: boolean;
  tone?: "default" | "good" | "warn" | "bad";
}) {
  const tones = {
    default: "border-slate-800",
    good: "border-emerald-500/25",
    warn: "border-amber-500/25",
    bad: "border-red-500/25",
  };

  return (
    <section
      className={cn(
        "bg-slate-900/40 border rounded-xl overflow-hidden",
        tones[tone],
        className
      )}
    >
      {(title || right) && (
        <header className="flex items-start justify-between gap-4 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/30">
          <div className="min-w-0">
            {title && (
              <h2 className="text-sm font-semibold text-slate-100 tracking-tight">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">{subtitle}</p>
            )}
          </div>
          {right && <div className="shrink-0">{right}</div>}
        </header>
      )}
      <div className={cn(!flush && "p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/**
 * A single number with its label. The summary row is built from these, so the
 * value is always the largest thing in the tile and always tabular.
 */
export function Stat({
  label,
  value,
  hint,
  tone = "default",
  size = "md",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "default" | "good" | "warn" | "bad" | "accent";
  size?: "md" | "lg";
}) {
  return (
    <div className="bg-slate-950/50 border border-slate-800/80 rounded-lg px-4 py-3 min-w-0">
      <div className="text-[11px] uppercase tracking-[0.12em] text-slate-500 truncate">
        {label}
      </div>
      <div
        className={cn(
          "font-semibold mt-1 tabular-nums tracking-tight",
          size === "lg" ? "text-3xl" : "text-2xl",
          tone === "default" && "text-slate-100",
          tone === "accent" && "text-sky-400",
          tone === "good" && "text-emerald-400",
          tone === "warn" && "text-amber-400",
          tone === "bad" && "text-red-400"
        )}
      >
        {value}
      </div>
      {hint && <div className="text-xs text-slate-500 mt-1 truncate">{hint}</div>}
    </div>
  );
}

/** A claim the product deliberately does not make, stated plainly. */
export function Caveat({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs text-slate-500 leading-relaxed border-l-2 border-slate-800 pl-3">
      {children}
    </p>
  );
}

/** A labelled value in a compact key/value grid. */
export function Field({
  label,
  value,
  mono,
  className,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 px-3 py-2 bg-slate-950/50 border border-slate-800/80 rounded-lg min-w-0",
        className
      )}
    >
      <span className="text-xs text-slate-500 shrink-0">{label}</span>
      <span
        className={cn(
          "text-xs text-slate-200 truncate text-right",
          mono && "font-mono"
        )}
      >
        {value}
      </span>
    </div>
  );
}
