#!/usr/bin/env node
/**
 * Visual + DOM QA for the Fear & Greed / Market Pulse / DeskTake work.
 * Screenshots and automated verdicts for desktop (1280x800) and mobile
 * (390x844), following the repo's scripts/photo-qa.mjs pattern.
 *
 * Usage: node scripts/pulse-qa.mjs <url> <out-png-base>
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { chromium } from "playwright";

const url = process.argv[2] || "http://127.0.0.1:8080/";
const outBase = process.argv[3] || "/home/z/my-project/blaze-sapphire-yarrow-opal/screenshots/pulse-qa";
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
  // Wait for the F&G reading to render (first hit pays the upstream fetch).
  await page
    .waitForSelector('section[aria-labelledby="fear-greed-heading"] .font-mono.text-3xl', { timeout: 20000 })
    .catch(() => console.error(`[${vp.name}] fear-greed value did not render within 20s`));
  await page.waitForTimeout(1200);

  const checks = await page.evaluate(() => {
    const out = {};
    // Market pulse grid exists with the two new cards
    out.pulseSection = !!document.querySelector('section[aria-label="Market pulse"]');
    out.fgCard = !!document.querySelector('section[aria-labelledby="fear-greed-heading"]');
    out.macroCard = !!document.querySelector('section[aria-labelledby="macro-print-heading"]');
    const fgVal = document.querySelector('section[aria-labelledby="fear-greed-heading"] .font-mono.text-3xl');
    out.fgValue = fgVal ? fgVal.textContent.trim() : null;
    const fgLabel = document.querySelector('section[aria-labelledby="fear-greed-heading"] .text-sm.font-medium');
    out.fgLabel = fgLabel ? fgLabel.textContent.trim() : null;
    const countdown = document.querySelector('section[aria-labelledby="macro-print-heading"] .text-3xl');
    out.countdownText = countdown ? countdown.textContent.trim() : null;
    // gauge svg rendered
    out.gaugeSvg = !!document.querySelector('section[aria-labelledby="fear-greed-heading"] svg[role="img"]');
    // horizontal overflow
    out.horizontalOverflow =
      document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    // cards same height alignment within the right column
    const fg = document.querySelector('section[aria-labelledby="fear-greed-heading"]');
    const macro = document.querySelector('section[aria-labelledby="macro-print-heading"]');
    out.bothCardsRendered = !!(fg && macro);
    return out;
  }).catch((err) => ({ evalError: String(err) }));

  // Overlap check needs viewport context; do it here instead of in browser.
  const overlap = await page.evaluate(() => {
    const fg = document.querySelector('section[aria-labelledby="fear-greed-heading"]');
    const macro = document.querySelector('section[aria-labelledby="macro-print-heading"]');
    if (!fg || !macro) return null;
    const a = fg.getBoundingClientRect();
    const b = macro.getBoundingClientRect();
    return !(a.bottom <= b.top + 1 || b.bottom <= a.top + 1);
  }).catch(() => null);

  const shots = {};
  await page.screenshot({ path: `${outBase}-home-${vp.name}.png`, fullPage: false });
  shots.home = `${outBase}-home-${vp.name}.png`;

  verdict[vp.name] = {
    checks,
    overlap,
    consoleErrors,
    pageErrors,
  };

  await page.close();
}

// ── Story page: sticky bar + DeskTake ────────────────────────────────
// Find a live story link from the home feed.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForSelector("article a, a[href^='/n/']", { timeout: 30000 }).catch(() => {});
  const storyHref = await page
    .evaluate(() => {
      const link = document.querySelector("a[href^='/n/']");
      return link ? link.getAttribute("href") : null;
    })
    .catch(() => null);

  if (storyHref) {
    await page.goto(new URL(storyHref, url).toString(), { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(2000);
    const storyChecks = await page
      .evaluate(() => {
        const out = {};
        out.deskTake = !!document.querySelector("aside.border-l-2");
        out.stickyBarInDom = !!document.querySelector(".fixed.inset-x-0.z-30");
        const sticky = document.querySelector(".fixed.inset-x-0.z-30");
        out.stickyHiddenInitially = sticky ? sticky.className.includes("opacity-0") : null;
        // scroll to middle of the story
        return out;
      })
      .catch((err) => ({ evalError: String(err) }));

    // Scroll down to trigger the sticky bar
    await page.evaluate(() => window.scrollTo(0, 1200));
    await page.waitForTimeout(700);
    const stickyVisible = await page
      .evaluate(() => {
        const sticky = document.querySelector(".fixed.inset-x-0.z-30");
        if (!sticky) return null;
        return sticky.className.includes("opacity-100");
      })
      .catch(() => null);

    const progressLine = await page
      .evaluate(() => {
        const bar = document.querySelector(".fixed.inset-x-0.z-30 > div");
        return bar ? bar.style.transform : null;
      })
      .catch(() => null);

    await page.screenshot({ path: `${outBase}-story-desktop.png` });
    verdict.story = {
      href: storyHref,
      checks: storyChecks,
      stickyVisibleAfterScroll: stickyVisible,
      progressLine,
    };
  } else {
    verdict.story = { skipped: "no story link found on home feed" };
  }
  await page.close();
}

// ── Markets page: MoverNotesPanel ────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(new URL("/markets", url).toString(), { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForTimeout(2500);
  const marketChecks = await page
    .evaluate(() => {
      const out = {};
      out.moversPanel = !!document.querySelector('section[aria-labelledby="movers-heading"]');
      out.rows = Array.from(
        document.querySelectorAll('section[aria-labelledby="movers-heading"] .divide-y > div'),
      ).length;
      out.horizontalOverflow =
        document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      return out;
    })
    .catch((err) => ({ evalError: String(err) }));
  await page.screenshot({ path: `${outBase}-markets-desktop.png` });
  verdict.markets = marketChecks;
  await page.close();
}

await browser.close();
console.log(JSON.stringify(verdict, null, 2));
