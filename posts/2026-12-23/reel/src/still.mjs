import { chromium } from "/Users/ldy/Projects/insta-ad/node_modules/playwright/index.mjs";
const D = new URL(".", import.meta.url).pathname, [out, ...specs] = process.argv.slice(2);
const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
for (const s of specs) { const [n, t] = s.split(":"); await pg.goto(`file://${D}${n}.html`); await pg.evaluate(() => document.fonts.ready);
  await pg.evaluate((ms) => window.seek(ms), +t * 1000); await pg.screenshot({ path: `${out}/${n}_${t}.png` }); }
await b.close();
