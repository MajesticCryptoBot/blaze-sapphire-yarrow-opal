#!/usr/bin/env node
/**
 * Visual QA for the photo display work: screenshots + automated verdict for
 * desktop (1280x800) and mobile (390x844), mirroring scripts/browser-smoke.mjs
 * but writing under this sandbox's workspace instead of /workspace.
 *
 * Usage: node scripts/photo-qa.mjs <url> <out-png-base>
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { chromium } from "playwright";

const url = process.argv[2] || "http://127.0.0.1:8080/";
const outBase = process.argv[3] || "/home/z/my-project/blaze-sapphire-yarrow-opal/screenshots/photo-qa";
mkdirSync(dirname(outBase), { recursive: true });

const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

const verdict = {};
const browser = await chromium.launch();

for (const vp of VIEWPORTS) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  // The feed fetches posts client-side after mount — wait for the cards to
  // render before measuring images.
  await page
    .waitForSelector("article", { timeout: 30000 })
    .catch(() => console.error(`[${vp.name}] no <article> rendered within 30s`));
  // Let images load. Lazy images only load when they approach the viewport,
  // so scroll through the page progressively like a real user, then wait.
  await page.evaluate(async () => {
    const step = Math.floor(window.innerHeight * 0.75);
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 300));
    const imgs = Array.from(document.images);
    await Promise.race([
      Promise.all(
        imgs.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((resolve) => {
                img.addEventListener("load", resolve, { once: true });
                img.addEventListener("error", resolve, { once: true });
              }),
        ),
      ),
      new Promise((r) => setTimeout(r, 8000)),
    ]);
  });
  await page.waitForTimeout(800);

  const media = await page.evaluate(() => {
    const imgs = Array.from(document.images);
    return {
      imgCount: imgs.length,
      brokenImgs: imgs.filter((i) => i.complete && i.naturalWidth === 0).length,
      horizontalOverflow:
        document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  });

  await page.screenshot({ path: `${outBase}-${vp.name}.png`, fullPage: false });
  await page.screenshot({ path: `${outBase}-${vp.name}-full.png`, fullPage: true });

  verdict[vp.name] = {
    ...media,
    consoleErrors: consoleErrors.slice(0, 5),
    pageErrors: pageErrors.slice(0, 5),
    ok:
      media.brokenImgs === 0 &&
      !media.horizontalOverflow &&
      consoleErrors.length === 0 &&
      pageErrors.length === 0,
  };
  await page.close();
}

await browser.close();
console.log(JSON.stringify(verdict, null, 2));
process.exit(Object.values(verdict).every((v) => v.ok) ? 0 : 1);
