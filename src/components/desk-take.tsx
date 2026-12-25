import { useMemo } from "react";

/**
 * "Desk take" — a short editorial annotation that interprets the story's
 * market context, rendered as a newsroom pull-quote (azure rule, serif body).
 * Derived from the legacy BriefOfHour card, rebuilt to sit inside the story
 * page without competing with the wire's lead card.
 */
function deskTake(headline: string, dek: string): string {
  const text = `${headline} ${dek}`.toLowerCase();
  if (/\b(fomc|fed|rate cut|rate hike|powell)\b/.test(text)) {
    return "Policy tape in focus — rate-path surprises reprice yields, the dollar, and crypto risk in the same window.";
  }
  if (/\b(cpi|inflation|pce|ppi)\b/.test(text)) {
    return "Inflation print territory — hotter data tends to firm yields; cooler data usually supports risk assets including Bitcoin.";
  }
  if (/\b(etf|inflow|outflow|blackrock|grayscale)\b/.test(text)) {
    return "Flow story — ETF and institutional lines often set the tone for BTC and the broader complex into the close.";
  }
  if (/\b(sec|cftc|lawsuit|regulation|ban)\b/.test(text)) {
    return "Regulatory headline — policy risk cuts both ways; clarity usually helps, surprises usually hurt risk appetite.";
  }
  if (/\b(bitcoin|btc)\b/.test(text)) {
    return "Bitcoin on the lead — majors still set beta for alts when the tape is binary.";
  }
  if (/\b(ethereum|ether|eth|solana|xrp)\b/.test(text)) {
    return "Alt and L1 tape — watch whether majors confirm or fade the move.";
  }
  if (/\b(ai|openai|nvidia|model)\b/.test(text)) {
    return "AI / tech crossover — equity narratives can spill into crypto risk when liquidity is thin.";
  }
  return "Watch whether the follow-through holds into the next session and how majors price the headline.";
}

export function DeskTake({ headline, dek }: { headline: string; dek?: string | null }) {
  const take = useMemo(() => deskTake(headline, dek || headline), [headline, dek]);

  return (
    <aside className="mt-6 border-l-2 border-azure/70 bg-surface/60 py-3 pl-4 pr-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">Desk take</p>
      <p className="mt-1.5 font-news text-[15px] leading-[1.6] text-foreground">{take}</p>
    </aside>
  );
}
