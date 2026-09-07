/**
 * Fails if src/lib/contract.ts has drifted from contracts/abi.json.
 *
 * The frontend keeps its own copy of the ABI so it can build without a
 * contracts toolchain. That copy is only safe if something notices when the
 * contract changes and the copy does not -- a silently stale ABI would encode
 * calls the deployed contract cannot decode.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, "../src/lib/contract.ts"), "utf8");
const canonicalAbi = JSON.parse(
  readFileSync(resolve(here, "../../contracts/abi.json"), "utf8")
);

const start = source.indexOf("export const PRPROOF_REGISTRY_ABI = ");
if (start === -1) {
  console.error("could not find PRPROOF_REGISTRY_ABI in src/lib/contract.ts");
  process.exit(1);
}
const open = source.indexOf("[", start);
const close = source.indexOf("] as const;", open);
if (open === -1 || close === -1) {
  console.error("could not delimit the ABI literal in src/lib/contract.ts");
  process.exit(1);
}

let embedded;
try {
  embedded = JSON.parse(source.slice(open, close + 1));
} catch (e) {
  console.error("embedded ABI is not valid JSON:", e.message);
  process.exit(1);
}

// Order-insensitive: Hardhat does not promise a stable entry order.
const key = (e) => JSON.stringify(e);
const a = embedded.map(key).sort();
const b = canonicalAbi.map(key).sort();

const missing = b.filter((x) => !a.includes(x));
const extra = a.filter((x) => !b.includes(x));

if (missing.length || extra.length) {
  console.error("ABI drift between src/lib/contract.ts and contracts/abi.json\n");
  for (const m of missing) console.error("  missing from frontend: " + m);
  for (const e of extra) console.error("  not in contracts/abi.json: " + e);
  console.error(
    "\nRegenerate the frontend ABI from contracts/abi.json before shipping."
  );
  process.exit(1);
}

console.log(`ABI in sync (${canonicalAbi.length} entries)`);

/**
 * The anchoring call site is positional, so argument ORDER is load-bearing.
 *
 * `submitAttestation` takes three consecutive uint8s (riskScore, reviewerCount,
 * consensus) and two consecutive uint16s (agreementBps, evidenceVersion).
 * Transposing any adjacent same-type pair produces calldata that encodes
 * without complaint, that the contract accepts, and that permanently anchors a
 * reviewer count as a risk score. No type checker sees it and the ABI
 * comparison above does not either, because the ABI itself is still correct --
 * it is the call that is wrong. Hence this check.
 */
const hooks = readFileSync(resolve(here, "../src/hooks/useContract.ts"), "utf8");

const callIndex = hooks.indexOf('functionName: "submitAttestation"');
if (callIndex === -1) {
  console.error("could not find the submitAttestation call in useContract.ts");
  process.exit(1);
}
const argsOpen = hooks.indexOf("args: [", callIndex);
const argsClose = hooks.indexOf("]", argsOpen);
if (argsOpen === -1 || argsClose === -1) {
  console.error("could not delimit the submitAttestation args array");
  process.exit(1);
}

// Each entry looks like `onchain.risk_score,` or `onchain.attestation_id as ...`.
const passed = [...hooks.slice(argsOpen, argsClose).matchAll(/onchain\.([a-z0-9_]+)/g)]
  .map((m) => m[1]);

const camel = (snake) =>
  snake.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

const submit = canonicalAbi.find(
  (e) => e.type === "function" && e.name === "submitAttestation"
);
if (!submit) {
  console.error("contracts/abi.json has no submitAttestation function");
  process.exit(1);
}
const expected = submit.inputs.map((i) => i.name);
const actual = passed.map(camel);

if (actual.length !== expected.length) {
  console.error(
    `submitAttestation arity mismatch: contract takes ${expected.length} ` +
      `arguments, useContract.ts passes ${actual.length}`
  );
  process.exit(1);
}

const wrong = expected
  .map((name, i) => (name === actual[i] ? null : `  position ${i}: contract expects ${name}, hook passes ${actual[i]}`))
  .filter(Boolean);

if (wrong.length) {
  console.error("submitAttestation arguments are in the wrong order\n");
  for (const line of wrong) console.error(line);
  console.error(
    "\nThese encode without error and would anchor incorrect values permanently."
  );
  process.exit(1);
}

console.log(`submitAttestation call site in order (${expected.length} arguments)`);
