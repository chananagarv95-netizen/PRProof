/**
 * Canonical serialization and hashing, in the browser.
 *
 * This is a deliberate re-implementation of backend/app/services/canonical.py.
 * The tamper demo is only meaningful if the browser can compute the evidence
 * hash *without* asking the server -- otherwise "verification" would just be
 * the server marking its own homework.
 *
 * The two implementations must agree byte for byte. They can, because the
 * canonical form is narrow:
 *
 *   - keys sorted by Unicode code point, no insignificant whitespace, UTF-8,
 *     not ASCII-escaped;
 *   - JSON.stringify and Python's json.dumps escape exactly the same
 *     characters (control range, quote, backslash) when ensure_ascii=False;
 *   - floats are rejected on both sides, so no float-formatting differences;
 *   - integers outside the safe range are rejected, because Python prints
 *     10**21 in full and JavaScript prints "1e+21".
 *
 * backend/tests/test_cross_language.py checks a shared fixture against the
 * output of this file, so a divergence fails CI rather than a demo.
 */

export class CanonicalizationError extends Error {}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

function assertNoFloats(value: unknown, path = "$"): void {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new CanonicalizationError(`non-finite number at ${path}`);
    }
    if (!Number.isInteger(value)) {
      throw new CanonicalizationError(
        `float at ${path}: canonical documents must not contain floats ` +
          `(carry fractions as integers, e.g. basis points)`
      );
    }
    // Mirrors the Python guard. Above 2^53 the two runtimes disagree about the
    // text -- "1e+21" here, twenty-two digits there -- so such a document could
    // never hash the same on both sides.
    if (!Number.isSafeInteger(value)) {
      throw new CanonicalizationError(
        `integer at ${path} is outside the range that serializes identically ` +
          `in every runtime (|n| <= 2^53 - 1)`
      );
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertNoFloats(v, `${path}[${i}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as object)) {
      assertNoFloats(v, `${path}.${k}`);
    }
  }
}

function compareCodePoints(a: string, b: string): number {
  const ca = Array.from(a);
  const cb = Array.from(b);
  const n = Math.min(ca.length, cb.length);
  for (let i = 0; i < n; i++) {
    const pa = ca[i].codePointAt(0)!;
    const pb = cb[i].codePointAt(0)!;
    if (pa !== pb) return pa - pb;
  }
  return ca.length - cb.length;
}

function serialize(value: Json): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return String(value);
  // JSON.stringify handles string escaping identically to Python's
  // json.dumps(ensure_ascii=False).
  if (typeof value === "string") return JSON.stringify(value);

  if (Array.isArray(value)) {
    return "[" + value.map(serialize).join(",") + "]";
  }

  // Sorted by Unicode code point, which is what Python's sort_keys does.
  // Array.prototype.sort's default compares UTF-16 code units instead, and the
  // two orders differ for any key outside the BMP: an emoji sorts before U+FFFF
  // by code unit and after it by code point. Comparing code point arrays keeps
  // the two implementations byte-identical for every key, not just ASCII ones.
  const keys = Object.keys(value).sort(compareCodePoints);
  return (
    "{" +
    keys
      .map((k) => `${JSON.stringify(k)}:${serialize(value[k] as Json)}`)
      .join(",") +
    "}"
  );
}

export function canonicalJson(document: unknown): string {
  assertNoFloats(document);
  return serialize(document as Json);
}

export async function sha256Hex(data: string): Promise<string> {
  const bytes = new TextEncoder().encode(data);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return "0x" + hex;
}

/** Canonicalize, then hash. The only hashing entry point the UI uses. */
export async function canonicalHash(document: unknown): Promise<string> {
  return sha256Hex(canonicalJson(document));
}

/** A SHA-256 digest is already 32 bytes; nothing is truncated or re-hashed. */
export function toBytes32(hexHash: string): `0x${string}` {
  const h = hexHash.startsWith("0x") ? hexHash.slice(2) : hexHash;
  if (!/^[0-9a-fA-F]{64}$/.test(h)) {
    throw new CanonicalizationError(
      `expected a 32-byte hex digest, got ${h.length} hex chars`
    );
  }
  return `0x${h.toLowerCase()}` as `0x${string}`;
}
