/**
 * A field-level comparison between two evidence documents.
 *
 * "The hash changed" is true but useless on its own. When verification fails,
 * the question a reader actually has is *what* changed, and a hash cannot
 * answer that -- by design, since it is one-way. The answer has to come from
 * comparing the two documents directly, which is only possible when the reader
 * holds both: the one they were given and the one that was issued.
 *
 * That is exactly the situation on the verify page after loading a review by
 * id, and it is what makes the tamper demonstration explain itself rather than
 * just fail. Nothing here is cryptographic; it is a diff, and it is presented
 * as one.
 */

export type ChangeKind = "changed" | "added" | "removed";

export interface Change {
  /** Dotted path into the document, e.g. `reviews[0].risk_score`. */
  path: string;
  kind: ChangeKind;
  before: unknown;
  after: unknown;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function join(base: string, key: string | number): string {
  if (typeof key === "number") return `${base}[${key}]`;
  return base ? `${base}.${key}` : key;
}

/**
 * Walk both documents in parallel and collect every leaf that differs.
 *
 * Keys are visited in sorted order so the result is deterministic -- the same
 * pair of documents always produces the same list, in the same order, which
 * matters because this is rendered next to a claim about reproducibility.
 */
export function diffDocuments(
  before: unknown,
  after: unknown,
  path = "",
  out: Change[] = []
): Change[] {
  if (Object.is(before, after)) return out;

  if (isObject(before) && isObject(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
    for (const key of keys) {
      const hasBefore = key in before;
      const hasAfter = key in after;
      if (hasBefore && !hasAfter) {
        out.push({ path: join(path, key), kind: "removed", before: before[key], after: undefined });
      } else if (!hasBefore && hasAfter) {
        out.push({ path: join(path, key), kind: "added", before: undefined, after: after[key] });
      } else {
        diffDocuments(before[key], after[key], join(path, key), out);
      }
    }
    return out;
  }

  if (Array.isArray(before) && Array.isArray(after)) {
    const length = Math.max(before.length, after.length);
    for (let i = 0; i < length; i++) {
      if (i >= before.length) {
        out.push({ path: join(path, i), kind: "added", before: undefined, after: after[i] });
      } else if (i >= after.length) {
        out.push({ path: join(path, i), kind: "removed", before: before[i], after: undefined });
      } else {
        diffDocuments(before[i], after[i], join(path, i), out);
      }
    }
    return out;
  }

  if (JSON.stringify(before) !== JSON.stringify(after)) {
    out.push({ path: path || "$", kind: "changed", before, after });
  }
  return out;
}

/** Render a value for display without letting a long string wreck the layout. */
export function formatValue(value: unknown, max = 64): string {
  if (value === undefined) return "—";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (text === undefined) return "—";
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/**
 * Which committed values a change affects.
 *
 * Every edit changes the evidence hash -- that is what a hash is for. Some
 * edits also change a *separate* commitment the attestation stores, and those
 * are worth naming, because they are the ones a verifier catches even if the
 * evidence hash were somehow reproduced.
 */
export function affectedCommitments(change: Change): string[] {
  const p = change.path;
  const hit: string[] = ["evidence hash"];
  if (p.startsWith("source.repository")) hit.push("repository commitment", "pull request commitment");
  if (p.startsWith("source.pull_request")) hit.push("pull request commitment");
  if (p.startsWith("source.base_commit") || p.startsWith("source.head_commit")) {
    hit.push("source commit commitment");
  }
  if (p.startsWith("source.diff_hash")) hit.push("source fingerprint");
  if (/^reviews\[\d+\]\.risk_score$/.test(p)) hit.push("on-chain risk score");
  if (p.startsWith("reviews[") && p.endsWith("].review_hash")) hit.push("review hash");
  if (p.startsWith("consensus.verdict")) hit.push("on-chain consensus enum");
  if (p.startsWith("consensus.agreement_bps")) hit.push("on-chain agreement score");
  if (p.startsWith("schema_version")) hit.push("evidence schema version");
  return hit;
}
