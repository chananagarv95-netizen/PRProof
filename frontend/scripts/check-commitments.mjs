/**
 * Cross-language commitment check.
 *
 * Compiles src/lib/commitments.ts and runs it against the same golden vectors
 * backend/tests/test_cross_language.py asserts on.
 *
 * This is the check that keeps standalone verification honest. The browser
 * finds an attestation by evidence hash and then compares every field it
 * stores against values recomputed here from the bundle. If this file and
 * backend/app/services/commitments.py ever disagreed by one digit, the browser
 * would derive commitments no attestation matches and would report genuine,
 * correctly anchored evidence as tampered with -- a false alarm that looks
 * exactly like a real one.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const vectorsPath = join(
  here, "..", "..", "backend", "tests", "fixtures", "commitment_vectors.json"
);
const { deriveFromBundle, packEvidenceVersion, CONSENSUS_ENUM } = await import(
  join(here, "..", ".canonical-build", "commitments.js")
);

const vectors = JSON.parse(readFileSync(vectorsPath, "utf8"));
let failures = 0;

for (const v of vectors) {
  let derived;
  try {
    derived = await deriveFromBundle(v.bundle, v.evidence_hash);
  } catch (e) {
    failures++;
    console.error(`FAIL ${v.name}: threw ${e.message}`);
    continue;
  }

  const mismatched = [];
  const fields = new Set([...Object.keys(v.derived), ...Object.keys(derived)]);
  for (const field of fields) {
    if (derived[field] !== v.derived[field]) {
      mismatched.push(`    ${field}: python=${v.derived[field]} ts=${derived[field]}`);
    }
  }

  if (mismatched.length) {
    failures++;
    console.error(`FAIL ${v.name}: derived commitments differ`);
    for (const line of mismatched) console.error(line);
  } else {
    console.log(`ok   ${v.name}`);
  }
}

// The enum ordering is part of the contract ABI. A reordering here would
// anchor DISAGREEMENT as STRONG, so it is asserted rather than assumed.
const expectedEnum = { SINGLE_REVIEWER: 0, STRONG: 1, PARTIAL: 2, DISAGREEMENT: 3 };
if (JSON.stringify(CONSENSUS_ENUM) !== JSON.stringify(expectedEnum)) {
  failures++;
  console.error("FAIL consensus-enum: ordering drifted from PRProofRegistry.Consensus");
} else {
  console.log("ok   consensus-enum");
}

// uint16 packing must reject the same inputs on both sides.
for (const bad of ["700.0", "v1.0", "1.", "", "  1 ", "0x10.0"]) {
  try {
    packEvidenceVersion(bad);
    failures++;
    console.error(`FAIL version-guard: "${bad}" was accepted`);
  } catch {
    console.log(`ok   version-guard "${bad}"`);
  }
}

if (failures) {
  console.error(`\n${failures} commitment check(s) failed.`);
  process.exit(1);
}
console.log(`\nall ${vectors.length + 7} commitment checks passed`);
