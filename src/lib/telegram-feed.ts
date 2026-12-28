import { getSql } from "@/lib/db";
import type { NewsTag } from "@/lib/news";

export const TELEGRAM_CHANNEL = "AlphaSignalsPro";
export const TELEGRAM_URL = "https://t.me/AlphaSignalsPro";
const CHANNEL_KEY = "alphasignalspro";

export type TelegramPost = {
  id: number;
  text: string;
  publishedAt: string;
  hasPhoto: boolean;
  hasPhoto2: boolean;
  hasVideo: boolean;
  videoMimeType: string | null;
  videoUrl: string | null;
  messageUrl: string | null;
};

type PostRow = {
  message_id: number | string;
  text: string;
  published_at: string;
  message_url: string | null;
  has_photo: number | boolean;
  has_photo_2: number | boolean;
  has_video?: number | boolean;
  video_mime_type?: string | null;
  video_url?: string | null;
};

function mapRow(row: PostRow): TelegramPost {
  return {
    id: Number(row.message_id),
    text: row.text,
    publishedAt: new Date(row.published_at).toISOString(),
    hasPhoto: Boolean(row.has_photo),
    hasPhoto2: Boolean(row.has_photo_2),
    hasVideo: Boolean(row.has_video),
    videoMimeType: row.video_mime_type ?? null,
    videoUrl: row.video_url ?? null,
    messageUrl: row.message_url,
  };
}

export function parsePublicId(slug: string): number | null {
  const raw = slug.replace(/^telegram-/i, "").trim();
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return id;
}

/**
 * Urgency tag for a post.
 *
 * The legacy wire relied on literal prefixes ("BREAKING ..."), which the
 * current core-news rewrite never sends — so every story fell back to NEW.
 * The tag is now read from what the story actually says (headline + summary
 * together), strictest meaning first:
 *
 *   BREAKING — hard shocks: crashes, record moves, big % prints, hacks,
 *              lawsuits, bankruptcies, halts, rate decisions, war events.
 *   ALERT    — risk and warnings: threats, vulnerabilities, scams, fears,
 *              delistings, whale anomalies, recession / contagion talk.
 *   JUST IN  — fresh first-time news: launches, plans, deals, funding,
 *              listings, upgrades, appointments, approvals.
 *   NEW      — steady reporting: routine data, analysis, explainers.
 *
 * The old prefixes still win if they ever appear again (defensive only).
 */
export function tagFromText(text: string): NewsTag {
  const raw = text.trim().toUpperCase();
  if (raw.startsWith("JUST IN")) return "JUST IN";
  if (raw.startsWith("BREAKING")) return "BREAKING";
  if (raw.startsWith("ALERT")) return "ALERT";

  const lower = text.toLowerCase();
  const has = (pattern: RegExp) => {
    pattern.lastIndex = 0;
    return pattern.test(lower);
  };

  // BREAKING — shocks the market cannot ignore.
  if (
    has(
      /\b(?:crash(?:es|ed|ing)?|plunge(?:s|d)?|plummet\w*|tumble\w*|crater\w*|nosedive\w*|collapse[ds]?|bursts?|flash crash|free ?falls?|capitulat\w*|liquidation\w*|selloffs?|sell[- ]offs?|wiped out|dumps?)\b/,
    ) ||
    has(/\b(?:drops?|falls?|sinks?|slides?|slips?|loses?)\s+(?:to|below|under|past)\b/) ||
    has(/\b(?:soars?|skyrocket\w*|rockets?|moon(?:s|ed|shot|ing)?|parabolic)\b/) ||
    // "surge" / "spike" as a verb only: drop "a surge", "the spike" first.
    // No regex lookbehind here: iOS Safari below 16.4 cannot even parse it.
    /\b(?:surges?|spikes?)(?!\s+(?:in|of)\b)/.test(
      lower.replace(/\b(?:a|an|the)\s(?:surge|spike)/g, "_"),
    ) ||
    has(/\b(?:breaks?|smash\w*|shatter\w*|breach(?:es|ed)?)\s+(?:above|below|through|past)\b/) ||
    has(/\b(?:breaks?|crosses?|tops?|clears?|breaches?)\s+\$[\d.]+/) ||
    has(/\b(?:all[- ]time (?:high|low)s?|record (?:high|low)s?|new (?:high|low)s?|ath|new record)\b/) ||
    has(
      /\b(?:up|down|gains?|loses?|jumps?|drops?|rallies|surges?|slumps?|tumbles?|spikes?|soars?|plunges?|falls?|climbs?|sinks?)\s+(?:by\s+)?\d{2,3}(?:\.\d+)?\s?(?:%|percent)/,
    ) ||
    has(/\b(?:hack(?:s|ed|ers?)?|exploit(?:s|ed|ing)?|drain(?:s|ed|ing)?|stolen|steals?|heist|siphon\w*|outages?)\b/) ||
    has(
      /\b(?:sues?|sued|lawsuits?|charged|charges?|arrest\w*|indict\w*|convicted|pleads?|guilty|sentenced|subpoena\w*|seizes?|raided|crackdowns?|cracks? down|bans?|banned|banning)\b/,
    ) ||
    has(
      /\b(?:bankrupt\w*|insolven\w*|halts?\s+(?:all\s+)?(?:trading|withdrawals?|deposits?|operations)|suspends?\s+withdrawals?|defaults?|receivership|ceases? operations|shuts? down|bail(?:ed|s)? out|bailout)\b/,
    ) ||
    has(
      /\b(?:rate cut|rate hike|cuts?\s+(?:rates?|(?:by\s+)?\d+\s+basis points)|hikes?\s+(?:rates?|(?:by\s+)?\d+\s+basis points)|emergency (?:rate|meeting|action|measure|shutdown|cut))\b/,
    ) ||
    has(
      /\b(?:declares? war|war (?:breaks|erupts)|missile\w*|airstrike\w*|invad\w*|invasion|terror\w*|explosions?|killed|massacr\w*)\b/,
    ) ||
    has(/\b(?:dies|dead|death of|passed away)\b/) ||
    has(
      /\b(?:earnings|payrolls?|cpi|gdp|jobs report|retail sales?)\s+(?:miss(?:es)?|beat(?:s)?|blowout)|(?:miss(?:es)?|beat(?:s)?|tops?)\s+(?:estimates|expectations|forecasts|consensus)|(?:above|below|versus)\s+(?:estimates|expectations|forecasts|consensus)\b/,
    )
  ) {
    return "BREAKING";
  }

  // ALERT — risks and warnings worth flagging.
  if (
    has(
      /\b(?:warns?|warning\w*|red flags?|caution\w*|careful|vigilan\w*|at risk|risks? of|danger\w*|threat(?:s|ening|ened)?|threaten\w*|menace)\b/,
    ) ||
    has(
      /\b(?:vulnerab\w*|zero[- ]day|malware|ransomware|keylogger\w*|backdoor\w*|security flaws?|(?:critical|severe|major) bugs?|expos\w*|leak\w*|doxx\w*)\b/,
    ) ||
    has(
      /\b(?:scam\w*|phishing\w*|fraud(?:ulent)?|fake (?:wallets?|sites?|apps?|exchanges?|tokens?|airdrops?)|impersonat\w*|pig[- ]butchering|drainers?|rug ?pull\w*|suspicious)\b/,
    ) ||
    has(
      /\b(?:delist\w*|downgrad\w*|recession|bank run|contagion|sparks?\s+(?:fears|concerns)|fears?\s+(?:of|grow|mount)|raises?\s+(?:fears|concerns)|loom\w*|overheating|bubbles?)\b/,
    ) ||
    has(/\bwhale\s+(?:dumps|sold|sells|moves|transfer\w*|alerts?)\b/)
  ) {
    return "ALERT";
  }

  // JUST IN — fresh, first-time developments.
  if (
    has(
      /\b(?:launch(?:es|ed|ing)?|unveil\w*|announc\w*|reveal\w*|introduc\w*|debut\w*|rolls? out|rollout|ships?|shipped|releas\w*|go(?:es)? live|go(?:es)? public|opens?\s+(?:applications|registrations?|trading))\b/,
    ) ||
    has(
      /\b(?:plans?|planning|prepares?|poised to|set to|aims? to|hopes? to|eyes|mulls?|consider\w*|in talks|talks?\s+(?:with|over|resume\w*)|weighs?|reportedly|slated|propos\w*|approv\w*|reject\w*)\b/,
    ) ||
    has(
      /\b(?:raises?|raised|investments?|invests?|secures?\s+\$|backed by|valuations?|ipo|files?\s+(?:for|to|paperwork))\b|\b(?:funding (?:round|event|deal)s?|new funding|in funding)\b|\bbacks?\s+(?!in\b|on\b|up\b|down\b|out\b|at\b|from\b|to\b|with\b|for\b|away\b)/,
    ) ||
    has(
      /\b(?:partners?(?:hip|ed|ing|s)?|teams?\s+(?:up|with)|signs?\s+(?:a|an|the|multi|new|\$)|signing|deals?|agreements?|pacts?|alliances?|collaborat\w*|acquir\w*|mergers?|takeovers?|buys?\s+out|to acquire|to buy|purchases?|leases?|books?\s+\$)\b/,
    ) ||
    has(
      /\b(?:upgrad\w*|testnets?|mainnets?|hard forks?|integrat\w*|adds?\s+(?:support|bitcoin|crypto|stablecoins?|trading|tokens?)|adopts?|adoption|list(?:s|ed|ing)?|relist\w*|enables?|enabled|support for)\b/,
    ) ||
    has(/\b(?:appoints?|nominat\w*|hires?|named|joins?|steps? down|resign\w*|elected|sworn in)\b/)
  ) {
    return "JUST IN";
  }

  // NEW — the calm default: routine data, analysis, explainers.
  return "NEW";
}

export function categoryFromText(text: string): string {
  const lower = text.toLowerCase();
  const head = (text.split("\n").map((l) => l.trim()).find(Boolean) ?? text).toLowerCase();

  const has = (pattern: RegExp, source = lower) => {
    pattern.lastIndex = 0;
    return pattern.test(source);
  };
  const inHeadline = (pattern: RegExp) => has(pattern, head);

  // Geopolitics first when the headline is clearly conflict / nation-state
  if (
    inHeadline(
      /\b(war|warfare|invasion|ceasefire|airstrike|missile|troops?|nato|sanctions?|geopolitics|geopolitical)\b/,
    ) ||
    has(
      /\b(iran|iranian|tehran|israel|israeli|gaza|hamas|hezbollah|lebanon|houthis?|yemen|syria|ukraine|ukrainian|kyiv|zelensky|putin|kremlin|moscow|taiwan|strait|north korea|pyongyang)\b/,
    )
  ) {
    return "Geopolitics";
  }

  if (
    has(/\b(data[- ]cent(?:er|re)s?|hyperscale|gigawatt|\bgw\b|power grid|interconnect(?:ion)?)\b/) ||
    has(/\b(tsmc|asml|foundry|hbm|nvlink|supercluster|ai campus|ai factory)\b/)
  ) {
    return "AI Infrastructure";
  }

  // Prefer explicit AI labs / models over bare "ai" buried in body
  if (
    has(/\b(openai|anthropic|chatgpt|claude|gemini|grok|xai|deepseek|llm|superintelligence)\b/) ||
    has(/\b(nvidia|gpu|gpus|semiconductor|ai model|language model|generative ai)\b/) ||
    inHeadline(/\bai\b/)
  ) {
    return "AI";
  }

  if (
    has(/\b(federal reserve|the fed|fomc|powell|warsh|jackson hole)\b/) ||
    has(/\b(cpi|pce|nfp|nonfarm|inflation|rate[- ]hike|rate[- ]cut|basis points?|bps)\b/) ||
    has(/\b(ecb|boj|gdp|unemployment|jobs report|treasury yield|dxy|dollar index)\b/)
  ) {
    return "Macro";
  }

  if (
    has(/\b(earnings|ipo|share price|stock price|equit(?:y|ies)|listed shares)\b/) ||
    has(/\b(tesla|apple|microsoft|amazon|alphabet|google|meta platforms|microstrategy)\b/) ||
    has(/\b(tslab|aaplb|mstrb|nvdab|spcxb)\b/)
  ) {
    return "Equities";
  }

  if (
    has(/\b(s&p|nasdaq|dow jones|kospi|hang seng|nikkei|stoxx)\b/) ||
    has(/\b(crude|brent|wti|oil price|gold|silver|copper|commodit(?:y|ies)|yield curve)\b/) ||
    has(/\b(risk[- ]on|risk[- ]off|selloff|sell-off|rally)\b/)
  ) {
    return "Markets";
  }

  if (
    has(
      /\b(bitcoin|btc|ethereum|ether|\beth\b|solana|\bsol\b|xrp|ripple|crypto|defi|stablecoin|altcoin)\b/,
    )
  ) {
    return "Crypto";
  }

  return "Crypto";
}

export function splitHeadline(text: string) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const headline = lines[0] || text.slice(0, 140);
  const dek = lines.slice(1).join(" ");
  return { headline, dek, body: lines.slice(1) };
}

/**
 * Wire feed for the homepage and the archive. `limit` is clamped per request so a
 * single response stays light; `offset` pages back through the full history so
 * no story ever falls off the site once it has been published.
 */
export async function listTelegramPosts(limit = 10, offset = 0): Promise<TelegramPost[]> {
  const sql = await getSql();
  const rows = await sql.query<PostRow>(
    `select message_id, text, published_at, message_url,
            case when photo_file_id is not null or photo_data is not null then 1 else 0 end as has_photo,
            case when photo_data_2 is not null then 1 else 0 end as has_photo_2,
            case when video_data is not null or video_url is not null then 1 else 0 end as has_video,
            video_mime_type,
            video_url
       from telegram_posts
      where lower(replace(coalesce(chat_username, ''), '@', '')) = $1
      order by published_at desc
      limit $2
      offset $3`,
    [CHANNEL_KEY, Math.min(Math.max(limit, 1), 200), Math.max(offset, 0)],
  );
  return rows.map(mapRow);
}

export type ArchiveStats = {
  total: number;
  oldest: string | null;
  newest: string | null;
};

/**
 * Total stories on file plus the first and last publish dates. One round trip
 * so the archive header can state its coverage without a second query.
 * `count/min/max` behave identically on SQLite (Turso) and Postgres (PGLite);
 * the returned value may be a Date object (PGLite timestamptz) or a string.
 */
export async function getArchiveStats(): Promise<ArchiveStats> {
  const sql = await getSql();
  const rows = await sql.query<{
    total: number | string;
    oldest: string | Date | null;
    newest: string | Date | null;
  }>(
    `select count(*) as total,
            min(published_at) as oldest,
            max(published_at) as newest
       from telegram_posts
      where lower(replace(coalesce(chat_username, ''), '@', '')) = $1`,
    [CHANNEL_KEY],
  );
  const row = rows[0];
  if (!row) return { total: 0, oldest: null, newest: null };
  const toIso = (value: string | Date | null): string | null => {
    if (value === null || value === undefined) return null;
    const parsed = new Date(value as string | number);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  };
  return {
    total: Number(row.total ?? 0),
    oldest: toIso(row.oldest),
    newest: toIso(row.newest),
  };
}

export async function getTelegramPost(id: number): Promise<TelegramPost | null> {
  const sql = await getSql();
  const rows = await sql.query<PostRow>(
    `select message_id, text, published_at, message_url,
            case when photo_file_id is not null or photo_data is not null then 1 else 0 end as has_photo,
            case when photo_data_2 is not null then 1 else 0 end as has_photo_2,
            case when video_data is not null or video_url is not null then 1 else 0 end as has_video,
            video_mime_type,
            video_url
       from telegram_posts
      where lower(replace(coalesce(chat_username, ''), '@', '')) = $1
        and (message_id = $2 or id = $2)
      order by published_at desc
      limit 1`,
    [CHANNEL_KEY, id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function getTelegramPhoto(id: number, photoNumber = 1) {
  const sql = await getSql();
  const column = photoNumber === 2 ? "photo_data_2" : "photo_data";
  const mimeColumn = photoNumber === 2 ? "photo_mime_type_2" : "photo_mime_type";
  const rows = await sql.query<{ photo_data: Uint8Array | ArrayBuffer | null; photo_mime_type: string | null }>(
    `select ${column} as photo_data, ${mimeColumn} as photo_mime_type
       from telegram_posts
      where (message_id = $1 or id = $1)
        and lower(replace(coalesce(chat_username, ''), '@', '')) = $2
      order by published_at desc
      limit 1`,
    [id, CHANNEL_KEY],
  );
  return rows[0] ?? null;
}

export async function getTelegramVideo(id: number) {
  const sql = await getSql();
  const rows = await sql.query<{ video_data: Uint8Array | ArrayBuffer | null; video_mime_type: string | null; video_url: string | null }>(
    `select video_data, video_mime_type, video_url
       from telegram_posts
      where (message_id = $1 or id = $1)
        and lower(replace(coalesce(chat_username, ''), '@', '')) = $2
      order by published_at desc
      limit 1`,
    [id, CHANNEL_KEY],
  );
  return rows[0] ?? null;
}
