import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { createHighlighter } from "shiki";
import { esc, inline, TEMPLATES, theme, type Post, type Slide } from "./render.js";

const W = 1080;
const H = 1920;
const FPS = 30;
// 한글 읽기 속도(초당 글자 수). 장면 길이를 이 속도로 정합니다.
const READ_CPS = 15;
const TYPE_CPS = 40;
const EXIT = 0.35;

type Highlighter = Awaited<ReturnType<typeof createHighlighter>>;

const at = (s: number) => `style="animation-delay:${s.toFixed(2)}s"`;
const textLen = (s: string) => s.replace(/[`\s]/g, "").length;

// 글자마다 나타나는 시각을 붙인 코드 블록을 만들고, 마지막 글자가 나타나는 시각을 돌려줍니다.
function typedCode(hl: Highlighter, code: string, file: string | undefined, start: number): [string, number] {
  const lang = file?.endsWith(".md") ? "markdown" : "bash";
  const { tokens } = hl.codeToTokens(code, { lang, theme: "codemill" });
  let t = start;
  const lines = tokens.map((line, i) => {
    const prompt = i === 0 && !file ? '<span class="prompt">$ </span>' : "";
    const chars = line
      .map((tok) => {
        const inner = Array.from(tok.content)
          .map((c) => `<i style="--d:${(t += 1 / TYPE_CPS).toFixed(3)}s">${esc(c)}</i>`)
          .join("");
        return `<span style="color:${tok.color}">${inner}</span>`;
      })
      .join("");
    t += 0.15;
    return prompt + chars;
  });
  const head = file ? `<span class="file">${esc(file)}</span>` : "";
  return [`<pre class="code typed" ${at(start - 0.3)}>${head}${lines.join("\n")}</pre>`, t];
}

function sceneHtml(s: Slide, i: number, last: number, t0: number, hl: Highlighter): [string, number] {
  if (i === 0) {
    const kick = s.kicker ?? "";
    const typed = Array.from(kick).map((c, k) => `<i style="--d:${(t0 + 0.1 + k * 0.05).toFixed(3)}s">${esc(c)}</i>`).join("");
    const cmd = kick ? `<div class="cmd typed" ${at(t0)}><span class="prompt">$ </span>${typed}</div>` : "";
    const html = `${cmd}<h1 ${at(t0 + 0.4)}>${esc(s.heading)}</h1><div class="body" ${at(t0 + 0.8)}>${inline(s.body)}</div>`;
    const dur = Math.max(3.5, 0.8 + textLen(s.heading + s.body) / READ_CPS) + EXIT;
    return [`<section class="scene cover" style="animation-delay:${(t0 + dur - EXIT).toFixed(2)}s">${html}</section>`, dur];
  }
  if (i === last) {
    const [list, ...rest] = s.body.split("\n\n");
    let t = t0 + 0.5;
    const items = list.split("\n").map((line) => {
      const m = line.match(/^`([^`]+)`:\s*(.*)$/);
      const li = m
        ? `<li ${at(t)}><span class="ic">${esc(m[1])}</span><span>${inline(m[2])}</span></li>`
        : `<li ${at(t)}><span></span><span>${inline(line)}</span></li>`;
      t += 0.3;
      return li;
    });
    const note = rest.length ? `<div class="note" ${at(t + 0.2)}>${inline(rest.join("\n\n"))}</div>` : "";
    const cta = `<div class="cta" ${at(t + 0.8)}>저장해 두고 필요할 때 꺼내 보세요.</div>`;
    const dur = Math.max(t + 0.8 - t0 + 2.0, textLen(s.body) / READ_CPS + 1.5);
    // 마지막 장면은 사라지지 않고 끝까지 남습니다.
    return [`<section class="scene summary" style="animation:none"><h1 ${at(t0 + 0.1)}>${esc(s.heading)}</h1><ul>${items.join("")}</ul>${note}${cta}</section>`, dur];
  }
  let t = t0 + 0.45;
  const paras = s.body.split("\n\n").map((p) => {
    const html = `<div class="body" ${at(t)}>${inline(p)}</div>`;
    t += 0.45;
    return html;
  });
  let code = "";
  let end = t;
  if (s.code) [code, end] = typedCode(hl, s.code, s.file, t + 0.3);
  const read = textLen(s.heading + s.body) / READ_CPS;
  const dur = Math.max(4, end - t0 + 1.5, 0.1 + read + (s.code ? 1 : 0)) + EXIT;
  const html = `<h1 ${at(t0 + 0.1)}>${esc(s.heading)}</h1>${paras.join("")}${code}`;
  return [`<section class="scene" style="animation-delay:${(t0 + dur - EXIT).toFixed(2)}s">${html}</section>`, dur];
}

function reelHtml(post: Post, hl: Highlighter): { html: string; total: number; coverAt: number } {
  const last = post.slides.length - 1;
  let t = 0;
  const scenes: string[] = [];
  const bars: string[] = [];
  let coverAt = 0;
  post.slides.forEach((s, i) => {
    const [html, dur] = sceneHtml(s, i, last, t, hl);
    if (i === 0) coverAt = dur - EXIT - 0.2;
    scenes.push(html);
    bars.push(`<span><i style="animation-delay:${t.toFixed(2)}s;animation-duration:${dur.toFixed(2)}s"></i></span>`);
    t += dur;
  });
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<base href="${pathToFileURL(TEMPLATES + "/").href}">
<link rel="stylesheet" href="reel.css"></head><body>
<div class="reel">
  <div class="bar">${bars.join("")}</div>
  <div class="head"><span class="tag">${esc(post.category)}</span></div>
  ${scenes.join("\n  ")}
</div>
<script>window.seek = (ms) => { for (const a of document.getAnimations()) a.currentTime = ms; };</script>
</body></html>`;
  return { html, total: t, coverAt };
}

export async function renderReel(postDir: string): Promise<{ mp4: string; cover: string; seconds: number }> {
  const post: Post = JSON.parse(await readFile(path.join(postDir, "post.json"), "utf8"));
  const hl = await createHighlighter({ themes: [theme], langs: ["bash", "markdown"] });
  const outDir = path.join(postDir, "reel");
  await mkdir(outDir, { recursive: true });
  const { html, total, coverAt } = reelHtml(post, hl);
  const htmlPath = path.join(outDir, "reel.html");
  await writeFile(htmlPath, html);

  const mp4 = path.join(outDir, "reel.mp4");
  const cover = path.join(outDir, "cover.jpg");
  const browser = await chromium.launch();
  try {
    const pg = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
    await pg.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
    await pg.evaluate(() => document.fonts.ready);
    // 등장 전에는 translateY가 걸려 있어 높이가 부풀므로, 모두 나타난 끝 시점에서 잽니다.
    await pg.evaluate((ms) => (window as any).seek(ms), total * 1000);
    const overflow = await pg.$$eval(".scene", (els) =>
      els.map((el, i) => (el.scrollHeight > el.clientHeight + 1 ? i + 1 : 0)).filter(Boolean),
    );
    if (overflow.length) throw new Error(`텍스트가 화면을 넘칩니다: 장면 ${overflow.join(", ")}`);

    await pg.evaluate((ms) => (window as any).seek(ms), coverAt * 1000);
    await pg.screenshot({ path: cover, type: "jpeg", quality: 92 });

    // 무음 오디오 트랙을 함께 넣습니다. 오디오가 없는 영상은 일부 업로드 경로에서 거부됩니다.
    const ff = spawn("ffmpeg", [
      "-y", "-loglevel", "error",
      "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
      "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
      "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium",
      "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", mp4,
    ], { stdio: ["pipe", "inherit", "inherit"] });
    const done = new Promise<void>((res, rej) => ff.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exit ${c}`)))));
    const frames = Math.ceil(total * FPS);
    for (let f = 0; f < frames; f++) {
      await pg.evaluate((ms) => (window as any).seek(ms), (f / FPS) * 1000);
      const buf = await pg.screenshot({ type: "jpeg", quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    }
    ff.stdin.end();
    await done;
  } finally {
    await browser.close();
  }
  return { mp4, cover, seconds: total };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("usage: tsx src/reel.ts posts/YYYY-MM-DD");
    process.exit(1);
  }
  renderReel(path.resolve(dir)).then((r) => console.log(`rendered ${r.seconds.toFixed(1)}s reel: ${r.mp4}`));
}
