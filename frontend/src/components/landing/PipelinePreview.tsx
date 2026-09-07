import { Check, Link2, ShieldCheck } from "lucide-react";
import { Meter, SegmentBar } from "@/components/ui/Meter";

/**
 * A miniature of the actual review workspace, not a diagram of it.
 *
 * The landing page has to show what PRProof produces without pretending a
 * particular review happened, so the repository is a placeholder and the panel
 * is labelled as an example. Every value shown is the real shape of a real
 * bundle: two reviewers with their own risk levels, a deterministic agreement
 * score in basis points, an evidence hash, and the chain the commitment goes
 * to. Nothing here is fetched or computed -- it is an illustration.
 */
export function PipelinePreview() {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/40 overflow-hidden shadow-2xl shadow-slate-950/50">
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-slate-800/80 bg-slate-950/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex gap-1.5 shrink-0" aria-hidden>
            <span className="w-2 h-2 rounded-full bg-slate-700" />
            <span className="w-2 h-2 rounded-full bg-slate-700" />
            <span className="w-2 h-2 rounded-full bg-slate-700" />
          </span>
          <span className="font-mono text-[11px] text-slate-500 truncate">
            acme/payments-api · pull/412
          </span>
        </div>
        <span className="text-[10px] uppercase tracking-[0.14em] text-slate-600 shrink-0">
          Example
        </span>
      </div>

      <div className="px-4 py-3.5 border-b border-slate-800/70">
        <p className="text-sm font-medium text-slate-100 truncate">
          Refactor payment retry handling
        </p>
        <p className="font-mono text-[11px] text-slate-500 mt-1 truncate">
          a1b2c3d → d4e5f6a · 6 files · +184 −52
        </p>
      </div>

      <div className="grid grid-cols-2 gap-px bg-slate-800/60 border-b border-slate-800/70">
        <Reviewer
          name="Reviewer A"
          model="anthropic · sonnet"
          level="HIGH"
          score={74}
          tone="text-orange-400"
          meterTone="bad"
          findings={5}
        />
        <Reviewer
          name="Reviewer B"
          model="gemini · flash"
          level="MEDIUM"
          score={52}
          tone="text-amber-400"
          meterTone="warn"
          findings={3}
        />
      </div>

      <div className="px-4 py-3.5 border-b border-slate-800/70">
        <div className="flex items-end justify-between gap-4 mb-2">
          <div>
            <div className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
              Consensus
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-semibold text-slate-50 tabular-nums tracking-tight">
                73.3%
              </span>
              <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-amber-400">
                Partial
              </span>
            </div>
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums text-right leading-relaxed">
            <div>
              <span className="text-sky-400">3</span> shared
            </div>
            <div>
              <span className="text-slate-400">2</span> A only ·{" "}
              <span className="text-slate-400">1</span> B only
            </div>
          </div>
        </div>
        <SegmentBar
          segments={[
            { value: 3, tone: "accent", label: "Shared" },
            { value: 2, tone: "muted", label: "Reviewer A only" },
            { value: 1, tone: "muted", label: "Reviewer B only" },
          ]}
        />
      </div>

      <div className="divide-y divide-slate-800/70">
        <ProofRow
          icon={<ShieldCheck className="w-3.5 h-3.5 text-slate-500" />}
          label="Evidence"
          value="0x8f3c…a91d"
          state="Hash reproduced in browser"
        />
        <ProofRow
          icon={<Link2 className="w-3.5 h-3.5 text-slate-500" />}
          label="Sepolia"
          value="block 6,912,443"
          state="Anchored"
        />
      </div>
    </div>
  );
}

function Reviewer({
  name,
  model,
  level,
  score,
  tone,
  meterTone,
  findings,
}: {
  name: string;
  model: string;
  level: string;
  score: number;
  tone: string;
  meterTone: "bad" | "warn";
  findings: number;
}) {
  return (
    <div className="bg-slate-950/40 px-4 py-3.5 min-w-0">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[10px] uppercase tracking-[0.12em] text-slate-500 truncate">
          {name}
        </span>
        <span className={`text-[11px] font-medium tracking-wide ${tone}`}>
          {level}
        </span>
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-xl font-semibold text-slate-100 tabular-nums">
          {score}
        </span>
        <span className="text-[11px] text-slate-600">/100</span>
      </div>
      <Meter value={score} tone={meterTone} className="mt-2 mb-2" />
      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 font-mono">
        <span className="truncate">{model}</span>
        <span className="shrink-0">{findings} findings</span>
      </div>
    </div>
  );
}

function ProofRow({
  icon,
  label,
  value,
  state,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  state: string;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 min-w-0">
      {icon}
      <span className="text-[10px] uppercase tracking-[0.12em] text-slate-500 w-16 shrink-0">
        {label}
      </span>
      <span className="font-mono text-[11px] text-slate-300 truncate">
        {value}
      </span>
      <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-emerald-400 shrink-0">
        <Check className="w-3 h-3" />
        <span className="hidden sm:inline">{state}</span>
      </span>
    </div>
  );
}
