import { Loader2 } from "lucide-react";

/**
 * A wait with an explanation.
 *
 * A review takes the better part of a minute because two models are reading a
 * diff, so the spinner says what is happening rather than leaving the reader to
 * guess whether anything is.
 */
export function LoadingSpinner({
  message = "Loading…",
  detail,
}: {
  message?: string;
  detail?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <Loader2 className="w-6 h-6 text-sky-400 animate-spin mb-4" />
      <p className="text-sm text-slate-200 font-medium">{message}</p>
      {detail && (
        <p className="text-[13px] text-slate-500 mt-1.5 max-w-md leading-relaxed">
          {detail}
        </p>
      )}
    </div>
  );
}
