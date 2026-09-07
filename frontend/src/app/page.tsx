import Link from "next/link";
import { ArrowRight, Check, Minus } from "lucide-react";
import { PipelinePreview } from "@/components/landing/PipelinePreview";

/**
 * The landing page states the claim the product actually makes.
 *
 * The temptation here is the usual one -- "immutable", "tamper-proof",
 * "trustless" -- and every one of those would be a lie this codebase spends
 * considerable effort not telling. A hash does not prevent tampering, it makes
 * tampering detectable. A chain does not know whether a review was any good.
 * So the page leads with the product itself, and states plainly what each
 * layer does and does not establish.
 */

const PROVEN = [
  "This exact evidence document is the one that was committed — not a similar one, not an edited one.",
  "It was committed by that wallet, at that block time, and has not changed since.",
  "It describes that repository, that pull request, and that base and head commit.",
  "The reviewers were shown that diff, and reported those findings at those severities.",
];

const NOT_PROVEN = [
  "That the review is correct. A model can be confidently wrong, and a chain cannot tell.",
  "That the code is safe. No findings is an opinion about a diff, not a guarantee.",
  "That any test passed. PRProof performs static review only and never executes repository code.",
  "That the submitter is trustworthy. Anyone can attest to anything; the value is the binding, not the identity.",
];

const LAYERS = [
  {
    name: "AI",
    role: "Intelligence",
    body: "Two reviewers read the same diff independently. Reviewer B never sees reviewer A's conclusions, and runs on a different provider when one is configured.",
  },
  {
    name: "Cryptography",
    role: "Integrity",
    body: "Repository, PR, both commit SHAs, the normalized diff and each reviewer's opinion are canonicalized and hashed. One changed character changes the hash.",
  },
  {
    name: "Blockchain",
    role: "Public timestamp",
    body: "Your wallet commits the 32-byte hash to Sepolia. No code, no review text, no credentials go on chain — anchoring a private repository publishes nothing about it.",
  },
];

export default function Home() {
  return (
    <div className="flex-1">
      <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-14 pb-12">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-10 lg:gap-14 items-center">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-sky-400/90 mb-4">
              Verifiable AI code review
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-tight text-slate-50 leading-[1.12] mb-5">
              AI reviews the code.
              <br />
              <span className="text-slate-400">
                You can verify exactly what was reviewed.
              </span>
            </h1>
            <p className="text-[15px] text-slate-400 leading-relaxed mb-7 max-w-xl">
              Two independent reviewers read a pull request. Their findings, the
              exact diff they were shown, and the commits it came from are
              compressed into one hash and committed on Ethereum — so anyone can
              check the review artifact for themselves, without asking this
              server anything.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/review"
                className="inline-flex items-center justify-center gap-2 bg-sky-500 hover:bg-sky-400 text-slate-950 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors"
              >
                Review a pull request
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/verify"
                className="inline-flex items-center justify-center gap-2 border border-slate-700 hover:border-slate-600 hover:bg-slate-900 text-slate-200 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors"
              >
                Verify evidence
              </Link>
            </div>
          </div>

          <div className="min-w-0">
            <PipelinePreview />
          </div>
        </div>
      </section>

      <section className="border-y border-slate-800/80 bg-slate-900/20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500 mb-6">
            Three layers, three different jobs
          </h2>
          <div className="grid md:grid-cols-3 gap-px bg-slate-800/70 rounded-xl overflow-hidden border border-slate-800">
            {LAYERS.map((layer) => (
              <div key={layer.name} className="bg-slate-950/60 p-5">
                <div className="flex items-baseline gap-2 mb-2">
                  <span className="text-sm font-semibold text-slate-100">
                    {layer.name}
                  </span>
                  <span className="text-[11px] uppercase tracking-[0.12em] text-slate-500">
                    {layer.role}
                  </span>
                </div>
                <p className="text-[13px] text-slate-400 leading-relaxed">
                  {layer.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500 mb-6">
          What is actually proven
        </h2>
        <div className="grid md:grid-cols-2 gap-5">
          <div className="border border-emerald-500/20 bg-emerald-500/[0.03] rounded-xl p-5">
            <h3 className="text-sm font-semibold text-emerald-400 mb-4 tracking-tight">
              A passing verification proves
            </h3>
            <ul className="space-y-2.5 text-[13px] text-slate-300">
              {PROVEN.map((claim) => (
                <li key={claim} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400" />
                  <span className="leading-relaxed">{claim}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="border border-slate-800 bg-slate-900/40 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4 tracking-tight">
              It does not prove
            </h3>
            <ul className="space-y-2.5 text-[13px] text-slate-400">
              {NOT_PROVEN.map((claim) => (
                <li key={claim} className="flex items-start gap-2.5">
                  <Minus className="w-4 h-4 mt-0.5 shrink-0 text-slate-600" />
                  <span className="leading-relaxed">{claim}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/40 px-5 py-4">
          <p className="text-[13px] text-slate-400 leading-relaxed max-w-2xl">
            The reproduction procedure is written out in{" "}
            <code className="font-mono text-xs text-slate-300">
              docs/VERIFICATION.md
            </code>
            , and the browser implementation is checked against the server&apos;s
            on every build.
          </p>
          <Link
            href="/review"
            className="inline-flex items-center justify-center gap-2 bg-slate-100 hover:bg-white text-slate-950 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Try it on a pull request
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
