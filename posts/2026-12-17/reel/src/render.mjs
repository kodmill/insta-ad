import { chromium } from "/Users/ldy/Projects/insta-ad/node_modules/playwright/index.mjs";
import { spawn } from "node:child_process";
const P = "/private/tmp/claude-501/s/849619490610/scratchpad/proto";
const [total, ...shots] = process.argv.slice(2).map(Number);
const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
await pg.goto(`file://${P}/${process.env.PAGE || "visual.html"}`); await pg.evaluate(() => document.fonts.ready);
for (const s of shots) { await pg.evaluate((ms) => window.seek(ms), s * 1000); await pg.screenshot({ path: `${P}/s-${s}.png` }); }
const ff = spawn("ffmpeg", ["-y","-loglevel","error","-f","image2pipe","-framerate","30","-c:v","mjpeg","-i","-","-f","lavfi","-i","anullsrc=r=44100:cl=stereo","-shortest","-c:v","libx264","-pix_fmt","yuv420p","-crf","18","-c:a","aac","-movflags","+faststart",`${P}/${process.env.OUT || "visual.mp4"}`], { stdio: ["pipe","inherit","inherit"] });
const done = new Promise((r) => ff.on("close", r));
for (let f = 0; f < total * 30; f++) { await pg.evaluate((ms) => window.seek(ms), (f / 30) * 1000); const buf = await pg.screenshot({ type: "jpeg", quality: 92 }); if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r)); }
ff.stdin.end(); await done; await b.close(); console.log("ok");
