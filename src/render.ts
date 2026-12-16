import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { createHighlighter, type ThemeRegistration } from "shiki";

export interface Slide {
  heading: string;
  body: string;
  code?: string;
  // 있으면 코드 블록을 셸 명령이 아니라 이 이름의 파일 내용으로 보여 줍니다.
  file?: string;
  kicker?: string;
}

export interface Post {
  date: string;
  category: string;
  format: "carousel" | "quiz";
  title: string;
  slides: Slide[];
  caption: string;
  hashtags: string[];
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const TEMPLATES = path.join(ROOT, "templates");
const W = 1080;
const H = 1350;

export const theme: ThemeRegistration = {
  name: "codemill",
  type: "dark",
  colors: { "editor.background": "#262A30", "editor.foreground": "#F5F1E8" },
  tokenColors: [
    { settings: { foreground: "#F5F1E8" } },
    { scope: ["string", "string.quoted"], settings: { foreground: "#E0952B" } },
    { scope: ["comment", "punctuation", "keyword.operator"], settings: { foreground: "#A8A39A" } },
  ],
};

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const inline = (s: string) =>
  s.split("`").map((part, i) => (i % 2 ? `<span class="ic">${esc(part)}</span>` : esc(part))).join("");

type Highlighter = Awaited<ReturnType<typeof createHighlighter>>;

function codeBlock(hl: Highlighter, code: string, file?: string): string {
  const lang = file?.endsWith(".md") ? "markdown" : "bash";
  const { tokens } = hl.codeToTokens(code, { lang, theme: "codemill" });
  const lines = tokens.map((line, i) => {
    const prompt = i === 0 && !file ? '<span class="prompt">$ </span>' : "";
    return prompt + line.map((t) => `<span style="color:${t.color}">${esc(t.content)}</span>`).join("");
  });
  const head = file ? `<span class="file">${esc(file)}</span>` : "";
  return `<pre class="code">${head}${lines.join("\n")}</pre>`;
}

function page(post: Post, i: number, inner: string, kind: string, foot: string): string {
  const total = post.slides.length;
  const num = `${String(i + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<base href="${pathToFileURL(TEMPLATES + "/").href}">
<link rel="stylesheet" href="base.css"></head><body>
<div class="slide ${kind}">
  <div class="top"><span class="tag">${esc(post.category)}</span><span class="page">${num}</span></div>
  <div class="content">${inner}</div>
  <div class="foot">${foot}</div>
</div></body></html>`;
}

function slideHtml(post: Post, i: number, hl: Highlighter): string {
  const s = post.slides[i];
  const last = post.slides.length - 1;
  if (i === 0) {
    const kicker = s.kicker ? `<div class="cmd"><span class="prompt">$ </span>${esc(s.kicker)}</div>` : "";
    return page(post, i, `${kicker}<h1>${esc(s.heading)}</h1><div class="body">${inline(s.body)}</div>`, "cover",
      `<img class="wordmark" src="brand/codemill-wordmark-dark.svg" alt="codemill"><span>넘겨서 보기 →</span>`);
  }
  if (i === last) {
    const [list, ...rest] = s.body.split("\n\n");
    const items = list.split("\n").map((line) => {
      const m = line.match(/^`([^`]+)`:\s*(.*)$/);
      return m
        ? `<li><span class="ic">${esc(m[1])}</span><span>${inline(m[2])}</span></li>`
        : `<li><span></span><span>${inline(line)}</span></li>`;
    });
    const note = rest.length ? `<div class="note">${inline(rest.join("\n\n"))}</div>` : "";
    return page(post, i, `<h1>${esc(s.heading)}</h1><ul>${items.join("")}</ul>${note}
      <div class="cta">저장해 두고 필요할 때 꺼내 보세요.</div>`, "summary",
      `<img class="wordmark" src="brand/codemill-wordmark-dark.svg" alt="codemill"><span></span>`);
  }
  const code = s.code ? codeBlock(hl, s.code, s.file) : "";
  return page(post, i, `<h1>${esc(s.heading)}</h1><div class="body">${inline(s.body)}</div>${code}`, "body-slide",
    `<img class="symbol" src="brand/codemill-symbol-dark.svg" alt="codemill"><span></span>`);
}

export async function render(postDir: string): Promise<{ png: string[]; jpg: string[] }> {
  const post: Post = JSON.parse(await readFile(path.join(postDir, "post.json"), "utf8"));
  const hl = await createHighlighter({ themes: [theme], langs: ["bash", "markdown"] });
  for (const d of ["html", "png", "jpg"]) await mkdir(path.join(postDir, d), { recursive: true });

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  const out = { png: [] as string[], jpg: [] as string[] };
  const overflow: string[] = [];
  try {
    for (let i = 0; i < post.slides.length; i++) {
      const name = `slide-${String(i + 1).padStart(2, "0")}`;
      const htmlPath = path.join(postDir, "html", `${name}.html`);
      await writeFile(htmlPath, slideHtml(post, i, hl));
      await pg.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
      await pg.evaluate(() => document.fonts.ready);
      if (await pg.$eval(".content", (el) => el.scrollHeight > el.clientHeight + 1)) overflow.push(name);
      const png = path.join(postDir, "png", `${name}.png`);
      const jpg = path.join(postDir, "jpg", `${name}.jpg`);
      await pg.screenshot({ path: png, type: "png" });
      await pg.screenshot({ path: jpg, type: "jpeg", quality: 92 });
      out.png.push(png);
      out.jpg.push(jpg);
    }
  } finally {
    await browser.close();
  }
  if (overflow.length) throw new Error(`텍스트가 슬라이드를 넘칩니다: ${overflow.join(", ")}`);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("usage: tsx src/render.ts posts/YYYY-MM-DD");
    process.exit(1);
  }
  render(path.resolve(dir)).then((r) => console.log(`rendered ${r.png.length} slides`));
}
