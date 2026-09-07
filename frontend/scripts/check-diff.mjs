/**
 * Cross-language diff-normalization check.
 *
 * frontend/src/lib/github.ts re-derives `source.diff_hash` from the raw GitHub
 * files endpoint so a reader can check, in their own browser, that the diff the
 * models were shown is the diff in the pull request.
 *
 * That check is only worth running if its normalization is byte-identical to
 * backend/app/services/source_fingerprint.py. If it were not, a perfectly
 * genuine bundle would be reported as not matching its repository -- a false
 * accusation of tampering, which is a worse failure than having no check.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const vectorsPath = join(
  here, "..", "..", "backend", "tests", "fixtures", "diff_vectors.json"
);
const { normalizeDiff } = await import(join(here, "..", ".canonical-build", "github.js"));
const { canonicalHash } = await import(join(here, "..", ".canonical-build", "canonical.js"));

const vectors = JSON.parse(readFileSync(vectorsPath, "utf8"));
let failures = 0;

for (const v of vectors) {
  const normalized = normalizeDiff(v.files);
  const hash = await canonicalHash(normalized);

  if (JSON.stringify(normalized) !== JSON.stringify(v.normalized)) {
    failures++;
    console.error(`FAIL ${v.name}: normalized form differs`);
    console.error(`  python: ${JSON.stringify(v.normalized)}`);
    console.error(`  ts    : ${JSON.stringify(normalized)}`);
  } else if (hash !== v.diff_hash) {
    failures++;
    console.error(`FAIL ${v.name}: diff hash differs`);
    console.error(`  python: ${v.diff_hash}`);
    console.error(`  ts    : ${hash}`);
  } else {
    console.log(`ok   ${v.name}`);
  }
}

if (failures) {
  console.error(`\n${failures} diff-normalization check(s) failed.`);
  process.exit(1);
}
console.log(`\nall ${vectors.length} diff-normalization checks passed`);
