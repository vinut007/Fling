/**
 * fix-encoding.mjs — repair double-encoded (mojibake) UTF-8 in source files.
 *
 * Some files were written by re-encoding UTF-8 bytes as CP1252: the em-dash
 * "—" (E2 80 94) became the three characters "â€"", "·" (C2 B7) became
 * "·", and the browser renders that garbage verbatim.
 *
 * Recovery: take each run of non-ASCII characters, map every char back to
 * the byte(s) it would have come from (Latin-1 for 0x80-0xFF, CP1252 for the
 * typographic specials like € ' " – — …), and accept the run only if those
 * bytes decode as *valid* UTF-8. Legit single characters ("—", "·", "→",
 * emoji) decode to invalid UTF-8 on their own and are left untouched.
 *
 * Run: node scripts/fix-encoding.mjs [--dry]
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const DRY = process.argv.includes("--dry");

// CP1252 0x80-0x9F -> Unicode (the only non-Latin1 bytes in play)
const CP1252 = new Map([
  [0x80, 0x20ac], [0x82, 0x201a], [0x84, 0x201e], [0x85, 0x2026],
  [0x86, 0x2020], [0x87, 0x2021], [0x88, 0x02c6], [0x89, 0x2030],
  [0x8a, 0x0160], [0x8b, 0x2039], [0x8c, 0x0152], [0x8e, 0x017d],
  [0x91, 0x2018], [0x92, 0x2019], [0x93, 0x201c], [0x94, 0x201d],
  [0x95, 0x2022], [0x96, 0x2013], [0x97, 0x2014], [0x98, 0x02dc],
  [0x99, 0x2122], [0x9a, 0x0161], [0x9b, 0x203a], [0x9c, 0x0153],
  [0x9e, 0x017e], [0x9f, 0x0178],
]);
const REV = new Map([...CP1252].map(([b, u]) => [u, b]));

function decodeRun(chars) {
  const bytes = [];
  for (const ch of chars) {
    const cp = ch.codePointAt(0);
    const b = cp <= 0xff ? cp : (REV.get(cp) ?? -1);
    if (b < 0) return null; // char can't come from a CP1252/Latin-1 byte
    bytes.push(b);
  }
  const buf = Buffer.from(bytes);
  const s = buf.toString("utf8");
  // reject invalid UTF-8 and anything that doesn't round-trip
  if (s.includes("\uFFFD") || Buffer.from(s, "utf8").compare(buf) !== 0) return null;
  return s;
}

function repair(text) {
  const chars = [...text];
  let out = "";
  let i = 0;
  let fixed = 0;
  while (i < chars.length) {
    const cp = chars[i].codePointAt(0);
    if (cp < 0x80) {
      out += chars[i];
      i++;
      continue;
    }
    let j = i;
    while (j < chars.length && chars[j].codePointAt(0) >= 0x80) j++;
    const run = chars.slice(i, j);
    const decoded = decodeRun(run);
    if (decoded !== null) {
      out += decoded;
      fixed++;
    } else {
      out += run.join("");
    }
    i = j;
  }
  return { out, fixed };
}

const SKIP = new Set(["node_modules", "dist", ".git", ".wrangler"]);
const EXT = new Set([".ts", ".tsx", ".js", ".mjs", ".jsx", ".css", ".html", ".md", ".json", ".sql", ".toml"]);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (EXT.has(extname(name)) && name !== "package-lock.json") yield p;
  }
}

let changedFiles = 0;
let totalRuns = 0;
for (const file of walk(".")) {
  const original = readFileSync(file, "utf8");
  const { out, fixed } = repair(original);
  if (fixed > 0 && out !== original) {
    changedFiles++;
    totalRuns += fixed;
    console.log(`fixed ${fixed} run(s): ${file}`);
    if (DRY) {
      // show a sample difference for review
      const idx = [...original].findIndex((c, k) => out[k] !== c);
      if (idx >= 0) {
        console.log(`   before: ${JSON.stringify(original.slice(Math.max(0, idx - 15), idx + 25))}`);
        console.log(`   after:  ${JSON.stringify(out.slice(Math.max(0, idx - 15), idx + 25))}`);
      }
    } else {
      writeFileSync(file, out, "utf8");
    }
  }
}

console.log(
  DRY
    ? `DRY RUN — ${totalRuns} mangled run(s) in ${changedFiles} file(s) would be fixed.`
    : `Repaired ${totalRuns} mangled run(s) across ${changedFiles} file(s).`,
);
