/**
 * The tamper demonstration, checked without a browser.
 *
 * The claim the verify page makes is that a single edited field changes the
 * evidence hash and is named precisely in the diff. That is the moment the
 * whole product turns on, so it is asserted here rather than left to a manual
 * click: the same canonicalization the backend uses, the same diff the UI
 * renders, run over a real bundle fixture.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const { canonicalHash } = await import(join(here, "..", ".canonical-build", "canonical.js"));
const { deriveFromBundle } = await import(join(here, "..", ".canonical-build", "commitments.js"));
const { diffDocuments, affectedCommitments } = await import(
  join(here, "..", ".canonical-build", "evidenceDiff.js")
);

const fixturePath = join(
  here, "..", "..", "contracts", "test", "fixtures", "e2e_attestation.json"
);
const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
const original = fixture.evidence;

let failures = 0;
const ok = (name) => console.log(`ok   ${name}`);
const fail = (name, detail) => {
  failures++;
  console.error(`FAIL ${name}: ${detail}`);
};

const clone = (v) => JSON.parse(JSON.stringify(v));

// The fixture must hash to the value the backend recorded, or nothing below
// means anything.
const baseHash = await canonicalHash(original);
if (baseHash !== fixture.evidence_hash) {
  fail("baseline", `fixture hash ${fixture.evidence_hash} != ${baseHash}`);
} else {
  ok("baseline hash matches the fixture");
}

/**
 * Each case is one of the edits the tamper panel offers, described the way the
 * UI describes it. `commitments` lists what the UI must say the edit breaks.
 */
const CASES = [
  {
    name: "downgrade the headline risk",
    path: "final_risk",
    apply: (b) => { b.final_risk = "LOW"; },
    commitments: ["evidence hash"],
  },
  {
    name: "lower a reviewer's score",
    path: "reviews[0].risk_score",
    apply: (b) => { b.reviews[0].risk_score = 5; },
    commitments: ["evidence hash", "on-chain risk score"],
  },
  {
    name: "claim the reviewers agreed",
    path: "consensus.verdict",
    apply: (b) => { b.consensus.verdict = "STRONG"; },
    commitments: ["evidence hash", "on-chain consensus enum"],
  },
  {
    name: "point at a different commit",
    path: "source.head_commit",
    apply: (b) => { b.source.head_commit = "0".repeat(40); },
    commitments: ["evidence hash", "source commit commitment"],
  },
];

for (const testCase of CASES) {
  const tampered = clone(original);
  testCase.apply(tampered);

  const hash = await canonicalHash(tampered);
  if (hash === baseHash) {
    fail(testCase.name, "the evidence hash did not change");
    continue;
  }

  const changes = diffDocuments(original, tampered);
  if (changes.length !== 1) {
    fail(testCase.name, `expected exactly 1 changed field, got ${changes.length}`);
    continue;
  }
  if (changes[0].path !== testCase.path) {
    fail(testCase.name, `expected path ${testCase.path}, got ${changes[0].path}`);
    continue;
  }

  const named = affectedCommitments(changes[0]);
  const missing = testCase.commitments.filter((c) => !named.includes(c));
  if (missing.length) {
    fail(testCase.name, `the UI would not mention: ${missing.join(", ")}`);
    continue;
  }

  // The commitments an attestation stores must move with the document, or a
  // verifier comparing fields would see a match on tampered evidence.
  const before = await deriveFromBundle(original, baseHash);
  const after = await deriveFromBundle(tampered, hash);
  const differing = Object.keys(before).filter((k) => before[k] !== after[k]);
  if (!differing.includes("evidence_hash")) {
    fail(testCase.name, "derived commitments did not include a changed evidence hash");
    continue;
  }

  ok(`${testCase.name} → ${changes[0].path} · ${differing.length} commitment(s) change`);
}

// An unmodified document must produce no diff at all: a false positive here
// would accuse a genuine bundle.
const untouched = diffDocuments(original, clone(original));
if (untouched.length !== 0) {
  fail("no false positives", `an identical document reported ${untouched.length} changes`);
} else {
  ok("an identical document reports no changes");
}

// Key order is not a change: the canonical form sorts, and so must the diff.
const reordered = Object.fromEntries(Object.entries(clone(original)).reverse());
if (diffDocuments(original, reordered).length !== 0) {
  fail("key order", "reordering keys was reported as a change");
} else if ((await canonicalHash(reordered)) !== baseHash) {
  fail("key order", "reordering keys changed the hash");
} else {
  ok("reordering keys changes neither the hash nor the diff");
}

if (failures) {
  console.error(`\n${failures} tamper check(s) failed.`);
  process.exit(1);
}
console.log(`\nall ${CASES.length + 3} tamper checks passed`);
