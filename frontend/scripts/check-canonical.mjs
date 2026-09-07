/**
 * Cross-language canonicalization check.
 *
 * Compiles src/lib/canonical.ts and runs it against the same golden vectors
 * the backend asserts on. If the browser and the server ever disagree about
 * the canonical form, verification in the UI would silently contradict the
 * backend -- so this runs in CI.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const vectorsPath = join(here, "..", "..", "backend", "tests", "fixtures", "canonical_vectors.json");
const { canonicalJson, sha256Hex } = await import(
  join(here, "..", ".canonical-build", "canonical.js")
);

const vectors = JSON.parse(readFileSync(vectorsPath, "utf8"));

let failures = 0;
for (const v of vectors) {
  const canonical = canonicalJson(v.document);
  const hash = await sha256Hex(canonical);

  if (canonical !== v.canonical) {
    failures++;
    console.error(`FAIL ${v.name}: canonical form differs`);
    console.error(`  python: ${JSON.stringify(v.canonical)}`);
    console.error(`  ts    : ${JSON.stringify(canonical)}`);
  } else if (hash !== v.hash) {
    failures++;
    console.error(`FAIL ${v.name}: hash differs`);
    console.error(`  python: ${v.hash}`);
    console.error(`  ts    : ${hash}`);
  } else {
    console.log(`ok   ${v.name}`);
  }
}

// The guards must reject the same documents on both sides. A value one side
// hashes and the other refuses is worse than a mismatch: the browser would
// report an error on evidence the server considers perfectly valid.
const mustReject = [
  ["float-rejection", { score: 0.68 }],
  // Python prints this as 22 digits, JavaScript as "1e+21".
  ["unsafe-integer-rejection", { n: 1e21 }],
  ["unsafe-integer-nested", { a: [1, { b: Number.MAX_SAFE_INTEGER + 2 }] }],
  ["nan-rejection", { n: NaN }],
];
for (const [name, doc] of mustReject) {
  try {
    canonicalJson(doc);
    failures++;
    console.error(`FAIL ${name}: the document was accepted`);
  } catch {
    console.log(`ok   ${name}`);
  }
}

// ...and must accept the exact boundary, which the backend also hashes.
try {
  canonicalJson({ n: Number.MAX_SAFE_INTEGER });
  console.log("ok   safe-integer-boundary");
} catch (e) {
  failures++;
  console.error(`FAIL safe-integer-boundary: rejected 2^53-1 (${e.message})`);
}

if (failures) {
  console.error(`\n${failures} canonicalization check(s) failed.`);
  process.exit(1);
}
console.log(`\nall ${vectors.length + mustReject.length + 1} canonicalization checks passed`);
