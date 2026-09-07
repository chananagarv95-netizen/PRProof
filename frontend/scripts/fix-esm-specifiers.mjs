/**
 * Add the file extensions Node's ESM resolver requires to the compiled checks.
 *
 * tsc emits relative imports exactly as written, and the source writes them
 * extensionless because Turbopack rejects the explicit `.js` form for a `.ts`
 * file. Node's ESM resolver rejects the extensionless form. Rather than bend
 * either the app build or the source to suit a test harness, the rewrite
 * happens here, on the compiled output only.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", ".canonical-build");

for (const file of readdirSync(outDir).filter((f) => f.endsWith(".js"))) {
  const path = join(outDir, file);
  const before = readFileSync(path, "utf8");
  const after = before.replace(
    /(\bfrom\s+")(\.\.?\/[^"]*?)(")/g,
    (m, a, spec, b) => (spec.endsWith(".js") ? m : `${a}${spec}.js${b}`)
  );
  if (after !== before) writeFileSync(path, after);
}
