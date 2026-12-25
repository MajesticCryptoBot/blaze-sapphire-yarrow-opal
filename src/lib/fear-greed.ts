export type FearGreedReading = {
  /** 0–100, clamped. 0 = Extreme Fear, 100 = Extreme Greed. */
  value: number;
  /** Classification label as published (e.g. "Extreme Fear"). */
  label: string;
  /** Yesterday's value when the API returns history, else null. */
  yesterday: number | null;
  /** ISO timestamp of the reading (the API publishes daily). */
  updatedAt: string;
};

type FngEntry = {
  value?: string | number;
  value_classification?: string;
  timestamp?: string | number;
};

function asInt(value: unknown): number | null {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : null;
  return n !== null && Number.isFinite(n) ? Math.round(n) : null;
}

function clampReading(value: number): number {
  return Math.min(100, Math.max(0, value));
}

/**
 * Parse the alternative.me Fear & Greed payload:
 * { data: [{ value: "15", value_classification: "Extreme Fear", timestamp: "1798156800" }, …] }
 * Returns null for anything malformed so callers can degrade gracefully.
 */
export function parseFearGreed(payload: unknown): FearGreedReading | null {
  const data = (payload as { data?: unknown } | null)?.data;
  if (!Array.isArray(data) || data.length === 0) return null;

  const first = data[0] as FngEntry;
  const value = asInt(first?.value);
  if (value === null) return null;

  const label = String(first?.value_classification ?? "").trim() || "Neutral";

  let yesterday: number | null = null;
  if (data.length > 1) {
    const y = asInt((data[1] as FngEntry | undefined)?.value);
    if (y !== null) yesterday = clampReading(y);
  }

  const ts = asInt(first?.timestamp);
  const updatedAt =
    ts !== null ? new Date(ts * 1000).toISOString() : new Date().toISOString();

  return { value: clampReading(value), label, yesterday, updatedAt };
}

/** Fetch the current reading from alternative.me (updates daily). Throws on failure. */
export async function fetchFearGreed(): Promise<FearGreedReading> {
  const response = await fetch("https://api.alternative.me/fng/?limit=2", {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Fear & Greed request failed with ${response.status}`);
  }
  const reading = parseFearGreed(await response.json());
  if (!reading) throw new Error("Unrecognized Fear & Greed payload");
  return reading;
}
