import { cn } from "@/lib/utils";

/**
 * What a panel shows when it has nothing to show.
 *
 * An empty region with a sentence of grey text reads as broken. An empty state
 * has to say three things: what would be here, why it is not, and the one
 * action that would change that.
 */
export function EmptyState({
  icon,
  title,
  detail,
  action,
  className,
  compact,
}: {
  icon?: React.ReactNode;
  title: string;
  detail?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center rounded-lg border border-dashed border-slate-800 bg-slate-950/30",
        compact ? "px-5 py-7" : "px-6 py-12",
        className
      )}
    >
      {icon && (
        <div className="w-10 h-10 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600 mb-3">
          {icon}
        </div>
      )}
      <p className="text-sm font-medium text-slate-300">{title}</p>
      {detail && (
        <p className="text-sm text-slate-500 mt-1.5 max-w-md leading-relaxed">{detail}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
