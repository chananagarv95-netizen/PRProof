import Link from "next/link";

/**
 * The footer restates the one claim the product makes, because it is the last
 * thing on every page and a vague sign-off there would undo the care taken
 * everywhere else.
 */
export default function Footer() {
  return (
    <footer className="border-t border-slate-800/80 bg-slate-950 mt-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
          PRProof anchors a commitment to a review artifact. That proves what was
          reviewed, by which wallet, and when — never that the review is correct.
          Static analysis only; no repository code is executed.
        </p>
        <Link
          href="/verify"
          className="text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap"
        >
          Verify a bundle →
        </Link>
      </div>
    </footer>
  );
}
