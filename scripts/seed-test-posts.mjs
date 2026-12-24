#!/usr/bin/env node
/**
 * Seed the local PGLite database with realistic test posts (photos of every
 * aspect-ratio shape) via the app's own /api/news-ingest-v2 endpoint, so the
 * photo display can be visually QA'd without Telegram credentials.
 *
 * Usage:  node scripts/seed-test-posts.mjs
 * Requires the dev server running on http://127.0.0.1:8080 and
 * WEBSITE_INGEST_SECRET=dev-test-secret in the server env.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const BASE = process.env.QA_BASE_URL || "http://127.0.0.1:8080";
const SECRET = process.env.WEBSITE_INGEST_SECRET || "dev-test-secret";
const PHOTOS = new URL("./test-photos/", import.meta.url).pathname;

const channelUsername = "AlphaSignalsPro";

const posts = [
  {
    messageId: 101,
    text: "JUST IN: Bitcoin reclaims $100K as spot ETF inflows hit a six-week high\nInstitutional desks report the strongest single-day creation activity since November, with IBIT leading at $240M net. Funding rates flipped positive across major venues as spot demand outpaced sell-side liquidity.",
    publishedAt: "2026-12-24T10:15:00.000Z",
    messageUrl: "https://t.me/AlphaSignalsPro/101",
    photo: "portrait.jpg",
  },
  {
    messageId: 102,
    text: "BREAKING: Solana flips XRP in market cap after 22% weekly rally\nSOL solidified its position as the fourth-largest crypto asset, with DEX volumes topping $4B over the trailing week and validator revenue at an all-time high.",
    publishedAt: "2026-12-24T09:40:00.000Z",
    messageUrl: "https://t.me/AlphaSignalsPro/102",
    photo: "landscape.jpg",
  },
  {
    messageId: 103,
    text: "NEW: Ethereum Foundation announces $30M ecosystem grant for layer-2 security audits\nThe grant program will fund independent audits of the ten largest rollups over the next two quarters, prioritizing bridge and sequencer infrastructure.",
    publishedAt: "2026-12-24T08:55:00.000Z",
    messageUrl: "https://t.me/AlphaSignalsPro/103",
    photo: "square.jpg",
  },
  {
    messageId: 104,
    text: "ALERT: Treasury yields spike as the 10-year auctions weak at 4.62%\nIndirect bid came in below the six-auction average, sparking a broad risk-off move in futures. Equities sold off while the dollar index rallied to session highs.",
    publishedAt: "2026-12-24T08:10:00.000Z",
    messageUrl: "https://t.me/AlphaSignalsPro/104",
    photo: "panorama.jpg",
  },
  {
    messageId: 105,
    text: "JUST IN: BlackRock files for spot XRP ETF with in-kind creation and redemption\nThe filing follows similar submissions from Bitwise and Grayscale, with the SEC now juggling eleven active crypto ETF applications for the January decision window.",
    publishedAt: "2026-12-24T07:25:00.000Z",
    messageUrl: "https://t.me/AlphaSignalsPro/105",
    photo: "skyscraper.jpg",
  },
  {
    messageId: 106,
    text: "NEW: Two chart setups traders are watching into year-end\nBTC printed a bullish divergence on the daily while ETH/BTC tests a macro support trendline that has held since 2020. A weekly close above 0.045 would confirm the rotation thesis.",
    publishedAt: "2026-12-24T06:45:00.000Z",
    messageUrl: "https://t.me/AlphaSignalsPro/106",
    photo: "portrait.jpg",
    photo2: "square.jpg",
  },
  {
    messageId: 107,
    text: "JUST IN: TON ecosystem TVL doubles quarter-over-quarter as Telegram wallet adoption climbs\nOn-chain activity metrics show new active wallets up 84%, with mini-app transactions accounting for the majority of network fee revenue.",
    publishedAt: "2026-12-24T06:05:00.000Z",
    messageUrl: "https://t.me/AlphaSignalsPro/107",
    photo: "small.jpg",
  },
  {
    messageId: 108,
    text: "NEW: Fed officials signal extended pause as core inflation cools to 2.4%\nMinutes from the December meeting show a majority favoring holding rates steady through Q1, with two members dissolving in favor of an earlier cut cycle.",
    publishedAt: "2026-12-24T05:20:00.000Z",
    messageUrl: "https://t.me/AlphaSignalsPro/108",
    // No photo — tests the text-only card layout.
  },
  {
    messageId: 109,
    text: "BREAKING: Binance lists four new perpetual pairs with 50x leverage\nThe expansion includes AI-token and DePIN futures, effective immediately. Initial margin tiers were set conservatively pending the first week of volume data.",
    publishedAt: "2026-12-24T04:35:00.000Z",
    messageUrl: "https://t.me/AlphaSignalsPro/109",
    photo: "landscape.jpg",
    photo2: "panorama.jpg",
  },
  {
    messageId: 110,
    text: "JUST IN: USDC circulating supply tops $60B for the first time\nThe milestone follows three consecutive months of net inflows, with treasury collateral shifting toward overnight reverse repos as money-market yields decline.",
    publishedAt: "2026-12-24T03:50:00.000Z",
    messageUrl: "https://t.me/AlphaSignalsPro/110",
    photo: "square.jpg",
  },
];

async function main() {
  let ok = 0;
  for (const post of posts) {
    const body = {
      messageId: post.messageId,
      text: post.text,
      publishedAt: post.publishedAt,
      messageUrl: post.messageUrl,
      channelUsername,
    };
    if (post.photo) {
      const buf = await readFile(join(PHOTOS, post.photo));
      body.photoBase64 = buf.toString("base64");
      body.photoMimeType = "image/jpeg";
    }
    if (post.photo2) {
      const buf = await readFile(join(PHOTOS, post.photo2));
      body.photoBase64_2 = buf.toString("base64");
      body.photoMimeType_2 = "image/jpeg";
    }
    const res = await fetch(`${BASE}/api/news-ingest-v2`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-website-ingest-secret": SECRET,
      },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.ok !== false) {
      ok += 1;
      console.log(`✓ post ${post.messageId} ingested (${post.photo ?? "no photo"}${post.photo2 ? " + photo2" : ""})`);
    } else {
      console.error(`✗ post ${post.messageId} failed: ${res.status}`, json);
      process.exitCode = 1;
    }
  }
  console.log(`\n${ok}/${posts.length} posts ingested.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
