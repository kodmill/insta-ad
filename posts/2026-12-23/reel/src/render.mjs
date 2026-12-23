// node render.mjs still <out-dir> s0:6 s1:11 ...   (장면별 마지막 프레임 PNG)
// node render.mjs video <out.mp4> s0:6 s1:11 ...   (장면을 이어 붙인 mp4)
import { chromium } from "/Users/ldy/Projects/insta-ad/node_modules/playwright/index.mjs";
import { spawn } from "node:child_process";
const D = new URL(".", import.meta.url).pathname;
const [mode, out, ...specs] = process.argv.slice(2);
import { readFileSync } from "node:fs";
// "timeline" 을 주면 voice.py 가 만든 timeline.json 의 길이와 멈춤을 따릅니다. 뒤에 장면 이름을 적으면 그 장면만 렌더링합니다
const scenes = specs[0] === "timeline"
  ? JSON.parse(readFileSync(D + "timeline.json", "utf8")).filter((s) => specs.length === 1 || specs.includes(s.name)).map((s) => ({ n: s.name, t: s.len, anchors: s.anchors }))
  : specs.map((s) => { const [n, t] = s.split(":"); return { n, t: +t, anchors: [] }; });
// 영상 시각 v 를 애니메이션 시각으로 바꿉니다. 다음 기준점에 먼저 닿으면 그 문장이 시작될 때까지 멈춥니다
const animAt = (v, anchors) => {
  let a0 = 0, v0 = 0, next = Infinity;
  for (let k = 0; k < anchors.length; k++) {
    const [a, av] = anchors[k];
    if (v >= av) { a0 = a; v0 = av; next = k + 1 < anchors.length ? anchors[k + 1][0] : Infinity; }
    else if (k === 0) { next = a; }
  }
  return Math.min(a0 + (v - v0), next);
};
const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
const open = async (n) => { await pg.goto(`file://${D}${n}.html`); await pg.evaluate(() => document.fonts.ready); };
if (mode === "still") {
  for (const { n, t } of scenes) { await open(n); await pg.evaluate((ms) => window.seek(ms), (t - 0.2) * 1000); await pg.screenshot({ path: `${out}/${n}.png` }); }
} else {
  const ff = spawn("ffmpeg", ["-y","-loglevel","error","-f","image2pipe","-framerate","30","-c:v","mjpeg","-i","-",...(process.env.AUDIO ? ["-i", process.env.AUDIO] : ["-f","lavfi","-i","anullsrc=r=44100:cl=stereo"]),"-shortest","-c:v","libx264","-pix_fmt","yuv420p","-crf","18","-c:a","aac","-movflags","+faststart",out], { stdio: ["pipe","inherit","inherit"] });
  const done = new Promise((r) => ff.on("close", r));
  for (const { n, t, anchors } of scenes) {
    await open(n);
    for (let f = 0; f < t * 30; f++) {
      await pg.evaluate((ms) => window.seek(ms), animAt(f / 30, anchors) * 1000);
      const buf = await pg.screenshot({ type: "jpeg", quality: 92 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    }
  }
  ff.stdin.end(); await done;
}
await b.close(); console.log("ok");
