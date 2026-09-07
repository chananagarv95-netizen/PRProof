import { cn } from "@/lib/utils";

/**
 * The page frame.
 *
 * One max-width and one vertical rhythm across every screen. The previous
 * layout used a 4xl column on a workspace that has to hold a split diff and a
 * nine-row comparison table, which left the content squeezed into the middle
 * third of a wide display.
 */
export function PageShell({
  title,
  description,
  actions,
  children,
  width = "wide",
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  width?: "wide" | "narrow";
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-4 sm:px-6 py-8 sm:py-10",
        width === "wide" ? "max-w-6xl" : "max-w-4xl"
      )}
    >
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-7">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-50 tracking-tight">
            {title}
          </h1>
          {description && (
            <p className="text-sm text-slate-400 mt-1.5 max-w-2xl leading-relaxed">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

/** A titled band within a page: micro-label, optional aside, then content. */
export function Section({
  label,
  aside,
  children,
  className,
}: {
  label?: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      {(label || aside) && (
        <div className="flex items-center justify-between gap-4">
          {label && (
            <h2 className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500">
              {label}
            </h2>
          )}
          {aside && <div className="shrink-0">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
