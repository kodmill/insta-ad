// Usage: node scripts/ig-reel-script.mjs <post-dir-name> <port> <out.js>  -> script for `aside repl`
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";

const [name, port, out] = process.argv.slice(2);
const known = readdirSync("posts")
  .map((d) => `posts/${d}/post.json`)
  .filter((f) => existsSync(f))
  .map((f) => JSON.parse(readFileSync(f, "utf8")).published?.permalink)
  .filter(Boolean)
  .map((u) => new URL(u).pathname);
const p = JSON.parse(readFileSync(`posts/${name}/post.json`, "utf8"));
const lines = (p.caption + "\n\n" + p.hashtags.map((h) => "#" + h).join(" ")).split("\n");

const js = `
const wd = String(pwd);
for (const nm of ["reel.mp4", "cover.jpg"]) {
  const r = await fetch("http://127.0.0.1:${port}/" + nm);
  if (!r.ok) throw new Error("fetch " + nm + " " + r.status);
  await fs.writeFile(wd + "/" + nm, Buffer.from(await r.arrayBuffer()));
}
const LINES = ${JSON.stringify(lines)};
await openTab("https://www.instagram.com/");
await sleep(3000);
const who = await page.evaluate(() => [...document.querySelectorAll("a img[alt$='님의 프로필 사진']")].map((i) => i.alt)[0] || "");
if (!who.startsWith("codemill.dev")) throw new Error("wrong account: " + who);
// "알림 설정" 안내 창이 남아 있으면 이후 dialog 확인이 그 창을 읽습니다
const later = page.getByRole("button", { name: "나중에 하기" });
if (await later.count()) await later.first().click();
await page.getByRole("group", { name: "새로 만들기" }).getByRole("link").first().click();
await page.locator("input[type=file]").setInputFiles(wd + "/reel.mp4");
await sleep(6000);
const ok = page.getByRole("button", { name: "확인", exact: true });
if (await ok.count()) await ok.first().click();
const dlg = page.getByRole("dialog");
await page.locator("svg[aria-label=\\"자르기 선택\\"]").click();
await page.getByText("원본", { exact: true }).click();
await page.locator("svg[aria-label=\\"자르기 선택\\"]").click();
await dlg.getByRole("button", { name: "다음" }).click();
await sleep(2500);
// 편집 단계: 커버 사진을 파일로 올립니다
await dlg.getByText("커버 사진").waitFor();
await dlg.locator("input[type=file]").last().setInputFiles(wd + "/cover.jpg");
await sleep(2500);
const editShot = await page.screenshot({ type: "jpeg", quality: 55 });
console.log("EDITSHOT " + editShot.toString("base64"));
await dlg.getByRole("button", { name: "다음" }).click();
await sleep(2500);
const box = dlg.getByRole("textbox", { name: "캡션 추가..." });
await box.click();
await sleep(400);
for (let i = 0; i < LINES.length; i++) {
  if (LINES[i]) await page.keyboard.insertText(LINES[i]);
  if (i < LINES.length - 1) await page.keyboard.press("Shift+Enter");
}
await sleep(800);
if (await later.count()) await later.first().click();
const sw = dlg.getByRole("switch");
const n = await sw.count();
const st = [];
for (let i = 0; i < n; i++) st.push(await sw.nth(i).getAttribute("aria-checked"));
// 0: AI 레이블, 1: Facebook 공유
if (st[0] !== "true") await sw.nth(0).click();
if (st[1] === "true") await sw.nth(1).click();
await sleep(500);
const after = [];
for (let i = 0; i < n; i++) after.push(await sw.nth(i).getAttribute("aria-checked"));
const norm = (s) => s.replace(/\\s+/g, " ").trim();
const capOk = norm(await box.innerText()) === norm(LINES.join("\\n"));
const title = (await dlg.allInnerTexts()).map((t) => t.split("\\n")[0]).join("|");
console.log("CHECK title=" + title + " caption=" + capOk + " switches=" + JSON.stringify(after));
if (!capOk || after[0] !== "true" || after[1] === "true" || !title.includes("릴스")) throw new Error("pre-share check failed");
if (globalThis.DO_SHARE) {
  await dlg.getByRole("button", { name: "공유하기" }).click();
  await page.getByText(/공유되었습니다/).waitFor({ timeout: 300000 });
  console.log("SHARED");
  await openTab("https://www.instagram.com/codemill.dev/");
  await sleep(5000);
  const hrefs = await page.evaluate(() => [...document.querySelectorAll("a[href*='/reel/'], a[href*='/p/']")].map((a) => a.getAttribute("href")));
  const KNOWN = ${JSON.stringify(known)};
  const fresh = hrefs.map((h) => h.replace("/codemill.dev", "")).find((h) => !KNOWN.includes(h)) || "";
  console.log("PERMALINK https://www.instagram.com" + fresh);
}
`;
writeFileSync(out, js);
console.log("wrote", lines.length, "lines");
