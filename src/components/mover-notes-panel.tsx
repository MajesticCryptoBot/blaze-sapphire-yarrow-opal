import { useEffect, useState } from "react";
import { PRICE_REFRESH_MS, fetchBinanceMarkets, type MarketQuote } from "@/lib/binance-markets";
import { whyItMoved } from "@/lib/mover-notes";
import { cn } from "@/lib/utils";

/**
 * "Why the tape moved" — the strongest moves on the board with the desk's
 * one-line read, powered by the hand-written mover-notes library. Only rows
 * with a meaningful move (|Δ| ≥ 2%) are listed, so the panel never reads as
 * filler. Same card chrome as the live chart.
 */
export function MoverNotesPanel({ className }: { className?: string }) {
  const [markets, setMarkets] = useState<MarketQuote[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "empty">("loading");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/market-prices", { cache: "no-store" });
        if (response.ok) {
          const payload = (await response.json()) as { data?: MarketQuote[] };
          const rows = payload.data ?? [];
          if (rows.length > 0) {
            if (active) {
              setMarkets(rows);
              setStatus("ready");
            }
            return;
          }
        }
      } catch {
        // Fall through to a direct Binance public request.
      }
      try {
        const rows = await fetchBinanceMarkets();
        if (!active) return;
        setMarkets(rows);
        setStatus(rows.length > 0 ? "ready" : "empty");
      } catch {
        if (active) setStatus("empty");
      }
    };
    void load();
    const timer = window.setInterval(load, PRICE_REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const movers = markets
    .filter((m) => Math.abs(m.change24h) >= 2)
    .sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h))
    .slice(0, 4);

  return (
    <section
      aria-labelledby="movers-heading"
      className={cn("overflow-hidden rounded-md border border-border bg-surface", className)}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-subtle">The desk reads</p>
          <p className="mt-0.5 text-xs text-muted">Why the tape moved · 24h</p>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-subtle">Live</span>
      </div>

      {status !== "ready" ? (
        <div className="flex min-h-[120px] items-center justify-center px-4 py-6">
          <p className="text-sm text-muted">
            {status === "loading" ? "Loading the tape…" : "The tape is quiet — nothing is moving more than 2% right now."}
          </p>
        </div>
      ) : movers.length === 0 ? (
        <div className="flex min-h-[120px] items-center justify-center px-4 py-6">
          <p className="text-sm text-muted">The tape is quiet — nothing is moving more than 2% right now.</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {movers.map((m) => {
            const up = m.change24h >= 0;
            return (
              <div key={m.symbol} className="flex items-start gap-3 px-4 py-3">
                <div className="w-[72px] shrink-0">
                  <p className="font-mono text-sm font-semibold leading-5 text-foreground">{m.symbol}</p>
                  <p className={cn("font-mono text-xs tabular-nums leading-5", up ? "text-up" : "text-down")}>
                    {up ? "+" : ""}
                    {m.change24h.toFixed(2)}%
                  </p>
                </div>
                <p className="min-w-0 flex-1 text-[13px] leading-[1.55] text-muted">{whyItMoved(m)}</p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
