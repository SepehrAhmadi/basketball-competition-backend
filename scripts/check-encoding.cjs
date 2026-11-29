// Fails when double-encoded (mojibake) text sneaks into src/ or docs/.
// Markers: Latin-1 lead bytes used by UTF-8 read as cp1252/windows-1252, and
// the cp1252 artifacts of multi-byte sequences (â€”, â†’, â‰¥, ...).
const fs = require("fs");
const path = require("path");

const ROOTS = ["src", "docs"];
const BAD = /Ã|Ù|Ø|Â|â€|â†|â‰/;

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

const hits = [];
for (const root of ROOTS) {
  for (const file of walk(root)) {
    if (!/\.(ts|md)$/.test(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    if (BAD.test(text)) hits.push(file);
  }
}

if (hits.length) {
  console.error("Double-encoded (mojibake) text found in:");
  for (const f of hits) console.error("  " + f);
  process.exit(1);
}
console.log("Encoding OK");
