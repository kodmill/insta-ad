// 녹화한 tmux 프레임을 재생 구간에 맞춰 골라 frames.json 으로 만듭니다
// 구간: [녹화 시작초, 녹화 끝초, 배속]. 구간 사이(승인 대기 등)는 잘라 냅니다
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { convert } from "./ansi2html.mjs";
const R = process.argv[2];
const SEG = JSON.parse(process.argv[3]);
const files = readdirSync(R).filter((f) => f.endsWith(".ansi") && !f.startsWith("zz")).sort()
  .map((f) => ({ f, t: parseFloat(f.split("_")[1]) }));
const at = (t) => [...files].reverse().find((x) => x.t <= t) ?? files[0];
const out = []; let v = 0;
for (const [a, b, speed] of SEG) {
  for (let t = a; t < b; t += speed / 10) { out.push({ v: +v.toFixed(2), f: at(t).f }); v += 0.1; }
}
const uniq = [...new Set(out.map((o) => o.f))];
const lines = Object.fromEntries(uniq.map((f) => [f, convert(readFileSync(`${R}/${f}`, "utf8"))]));
lines.reason = convert(readFileSync(`${R}/zz_reason.ansi`, "utf8"));
const P = process.argv[4];
if (P) lines.prompt = convert(readFileSync(P, "utf8"));
writeFileSync(new URL("./frames.js", import.meta.url), "window.FR = " + JSON.stringify({ seq: out, lines, total: +v.toFixed(2) }) + ";");
console.log("frames", uniq.length, "video sec", v.toFixed(1));
