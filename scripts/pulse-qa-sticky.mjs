#!/usr/bin/env node
/**
 * Sticky-bar geometry QA: scroll a story until the bar is VISIBLE, wait for
 * the transition to finish, then measure its box against the header's box.
 *
 * Usage: node scripts/pulse-qa-sticky.mjs <url>
 */
import { chromium } from "playwright";

const url = process.argv[2] || "http://127.0.0.1:8080/";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
await page.waitForSelector("a[href^='/n/']", { timeout: 30000 }).catch(() => {});
const href = await page.evaluate(() => document.querySelector("a[href^='/n/']")?.getAttribute("href") ?? null);

if (!href) {
  console.log(JSON.stringify({ skipped: "no story link" }));
  process.exit(0);
}

await page.goto(new URL(href, url).toString(), { waitUntil: "domcontentloaded", timeout: 45000 });
await page.waitForTimeout(1000);

// Scroll far enough that the headline is well above the viewport.
await page.evaluate(() => window.scrollTo(0, 1600));
// Wait for the visible class AND for the 220ms translate transition to end.
await page
  .waitForFunction(() => {
    const bar = document.querySelector(".fixed.inset-x-0.z-30");
    return bar && bar.className.includes("opacity-100") && !bar.className.includes("-translate-y-full");
  }, { timeout: 5000 })
  .catch(() => {});
await page.waitForTimeout(400);

const geo = await page.evaluate(() => {
  const header = document.querySelector("header.glass-header");
  const bar = document.querySelector(".fixed.inset-x-0.z-30");
  if (!header || !bar) return { found: false };
  const h = header.getBoundingClientRect();
  const b = bar.getBoundingClientRect();
  const needle = b.top - h.bottom;
  return {
    found: true,
    visible: bar.className.includes("opacity-100"),
    headerBottom: Math.round(h.bottom),
    barTop: Math.round(b.top),
    gap: Math.round(needle),
    flushUnderHeader: Math.abs(needle) <= 1,
    insideViewportX: b.left >= 0 && b.right <= window.innerWidth + 1,
    progressShown: (bar.querySelector("div")?.style.transform ?? "") !== "",
  };
}).catch((err) => ({ evalError: String(err) }));

await page.screenshot({ path: "/home/z/my-project/blaze-sapphire-yarrow-opal/screenshots/pulse-qa-sticky-desktop.png" });
await browser.close();
console.log(JSON.stringify(geo, null, 2));
