"use client";

import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { cn } from "@/lib/utils";

const EXAMPLES = [
  "https://github.com/vercel/next.js/pull/59000",
  "https://github.com/psf/requests/pull/6667",
];

/**
 * The one input the product has.
 *
 * It carries an example, because the accepted shape is narrower than "a GitHub
 * URL" -- it must be a pull request -- and a rejected paste is a worse first
 * experience than a filled-in field.
 */
export function PRInput({
  onFetch,
  isFetching,
  disabled,
}: {
  onFetch: (url: string) => void;
  isFetching: boolean;
  disabled?: boolean;
}) {
  const [url, setUrl] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (url.trim()) onFetch(url.trim());
  };

  return (
    <form onSubmit={submit} className="w-full">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600 pointer-events-none" />
          <input
            type="url"
            required
            placeholder="https://github.com/owner/repo/pull/123"
            className={cn(
              "w-full bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-600",
              "pl-10 pr-3 py-2.5 rounded-lg text-sm font-mono",
              "focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-slate-700 transition-shadow"
            )}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={isFetching || disabled}
            spellCheck={false}
          />
        </div>
        <button
          type="submit"
          disabled={isFetching || disabled || !url.trim()}
          className="inline-flex items-center justify-center gap-2 bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shrink-0"
        >
          {isFetching && <Loader2 className="w-4 h-4 animate-spin" />}
          {isFetching ? "Fetching…" : "Fetch pull request"}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2.5 text-[11px] text-slate-600">
        <span>Try</span>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => setUrl(example)}
            disabled={isFetching || disabled}
            className="font-mono text-slate-500 hover:text-sky-400 transition-colors disabled:hover:text-slate-500"
          >
            {example.replace("https://github.com/", "")}
          </button>
        ))}
      </div>
    </form>
  );
}
