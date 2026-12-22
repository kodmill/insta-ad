import { readFileSync, writeFileSync } from "node:fs";
const D = new URL(".", import.meta.url).pathname;
const head = readFileSync(D + "_head.html", "utf8"), foot = readFileSync(D + "_foot.html", "utf8");
for (const s of process.argv.slice(2)) {
  let b = readFileSync(`${D}${s}.body.html`, "utf8"), extra = "";
  b = b.replace(/<!--EXTRA([\s\S]*?)EXTRA-->/, (_, c) => { extra = c; return ""; });
  writeFileSync(`${D}${s}.html`, head.replace(/2026-12-18/g, "2026-12-18").replace("/*EXTRA*/", extra) + b + foot);
}
