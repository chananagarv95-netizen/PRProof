import { AlertCircle } from "lucide-react";

/**
 * A failure the reader has to act on.
 *
 * Deliberately quieter than a verification verdict: a request that did not
 * reach the API is a problem with the setup, not a statement about any
 * evidence, and the two must not look alike.
 */
export function ErrorMessage({
  title = "Error",
  message,
}: {
  title?: string;
  message: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-red-500/25 bg-red-500/[0.06] px-4 py-3">
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-400" />
      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-red-400 tracking-tight">
          {title}
        </h4>
        <p className="text-[13px] text-slate-400 mt-1 leading-relaxed break-words">
          {message}
        </p>
      </div>
    </div>
  );
}
