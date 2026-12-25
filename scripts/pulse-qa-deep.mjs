#!/usr/bin/env node
/**
 * Deep QA: populated macro card (mocked calendar), gauge needle geometry,
 * light theme, alignment, and sticky-bar/header overlap assertions.
 *
 * Usage: node scripts/pulse-qa-deep.mjs <url>
 */
import { chromium } from "playwright";

const url = process.argv[2] || "http://127.0.0.1:8080/";
const browser = await chromium.launch();
const verdict = {};

// ── Desktop with a mocked future calendar event ──────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const soon = new Date(Date.now() + 2 * 86400_000 + 4 * 3600_000).toISOString();
  const later = new Date(Date.now() + 4 * 86400_000).toISOString();
  await page.route("**/api/market-calendar", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        data: [
          { title: "FOMC Rate Decision", country: "USD", at: soon, impact: "High", forecast: "4.25%", previous: "4.50%" },
          { title: "Consumer Price Index (CPI)", country: "USD", at: later, impact: "High", forecast: "2.7%", previous: "2.9%" },
        ],
      }),
    }),
  );
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page
    .waitForSelector('section[aria-labelledby="macro-print-heading"] .text-3xl', { timeout: 20000 })
    .catch(() => {});
  await page.waitForTimeout(800);

  const deep = await page.evaluate(() => {
    const out = {};
    const macro = document.querySelector('section[aria-labelledby="macro-print-heading"]');
    out.macroTitle = macro?.querySelector(".text-sm.font-medium")?.textContent?.trim() ?? null;
    out.macroCountdown = macro?.querySelector(".text-3xl")?.textContent?.trim() ?? null;
    out.macroBadge = macro?.querySelector(".rounded-sm.border")?.textContent?.trim() ?? null;
    out.macroThen = macro?.querySelector(".border-t")?.textContent?.trim() ?? null;
    out.macroMeta = macro?.querySelector(".font-mono.text-\\[11px\\]")?.textContent?.trim() ?? null;

    // Gauge needle: last <line> in the F&G svg should sit left of centre (value 15 = fear side).
    const lines = Array.from(
      document.querySelectorAll('section[aria-labelledby="fear-greed-heading"] svg[role="img"] line'),
    );
    const needle = lines[lines.length - 1];
    out.needleX2 = needle ? Number(needle.getAttribute("x2")) : null; // viewBox 160 wide, centre x=80
    out.fgDelta = document
      .querySelector('section[aria-labelledby="fear-greed-heading"] .font-mono.text-\\[10px\\]')
      ?.textContent?.trim() ?? null;

    // Alignment: F&G card and macro card share the right column — same width.
    const fg = document.querySelector('section[aria-labelledby="fear-greed-heading"]');
    if (fg && macro) {
      const a = fg.getBoundingClientRect();
      const b = macro.getBoundingClientRect();
      out.rightColumnWidthMatch = Math.abs(a.width - b.width) < 2;
      out.stackedGap = b.top - a.bottom; // should be the grid gap (20px)
      // Cards must not extend past the viewport.
      out.withinViewport = b.right <= window.innerWidth + 1 && a.left >= 0;
    }

    // Truncation/overflow audit: any element clipping its own text?
    let clipped = 0;
    for (const el of document.querySelectorAll("main p, main h1, main h2, main span")) {
      if (el.scrollWidth > el.clientWidth + 2 && !el.className.includes("truncate")) clipped++;
    }
    out.clippedTexts = clipped;

    // Sticky header height sanity (bar sits under it).
    const header = document.querySelector("header.glass-header");
    out.headerHeight = header ? Math.round(header.getBoundingClientRect().height) : null;
    return out;
  }).catch((err) => ({ evalError: String(err) }));

  await page.screenshot({ path: "/home/z/my-project/blaze-sapphire-yarrow-opal/screenshots/pulse-qa-macro-desktop.png" });
  verdict.deepDesktop = deep;
  await page.close();
}

// ── Light theme ──────────────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.evaluate(() => localStorage.setItem("asp-theme", "light"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page
    .waitForSelector('section[aria-labelledby="fear-greed-heading"] .font-mono.text-3xl', { timeout: 20000 })
    .catch(() => {});
  await page.waitForTimeout(800);
  const light = await page
    .evaluate(() => ({
      theme: document.documentElement.getAttribute("data-theme"),
      fgValue: document
        .querySelector('section[aria-labelledby="fear-greed-heading"] .font-mono.text-3xl')
        ?.textContent?.trim() ?? null,
      overflow:
        document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    }))
    .catch((err) => ({ evalError: String(err) }));
  await page.screenshot({ path: "/home/z/my-project/blaze-sapphire-yarrow-opal/screenshots/pulse-qa-light-desktop.png" });
  verdict.lightTheme = light;
  await page.close();
}

// ── Story sticky bar vs header overlap ───────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForSelector("a[href^='/n/']", { timeout: 30000 }).catch(() => {});
  const href = await page.evaluate(() => document.querySelector("a[href^='/n/']")?.getAttribute("href") ?? null);
  if (href) {
    await page.goto(new URL(href, url).toString(), { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(700);
    const stickyCheck = await page
      .evaluate(() => {
        const header = document.querySelector("header.glass-header");
        const sticky = document.querySelector(".fixed.inset-x-0.z-30");
        if (!header || !sticky) return { found: false };
        const h = header.getBoundingClientRect();
        const s = sticky.getBoundingClientRect();
        return {
          found: true,
          overlapsHeader: s.top < h.bottom - 1,
          topGap: Math.round(s.top - h.bottom),
          visible: sticky.className.includes("opacity-100"),
          leftRailAligned: sticky.style.left !== "" ? Number(sticky.style.left.replace("px", "")) : null,
        };
      })
      .catch((err) => ({ evalError: String(err) }));
    verdict.stickyBar = stickyCheck;
    await page.screenshot({ path: "/home/z/my-project/blaze-sapphire-yarrow-opal/screenshots/pulse-qa-sticky-desktop.png" });
  }
  await page.close();
}

await browser.close();
console.log(JSON.stringify(verdict, null, 2));
