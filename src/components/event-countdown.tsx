import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import type { CalendarEvent } from "@/lib/market-calendar";
import { cn } from "@/lib/utils";

function formatCountdown(ms: number) {
  if (ms <= 0) return "now";
  const totalMin = Math.floor(ms / 60_000);
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function formatNy(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "America/New_York",
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/**
 * "Macro print" card — the next high-impact US macro event on the diary with a
 * live countdown. Replaces the legacy full-width countdown strip with the same
 * card chrome as the live chart / spot tape, so the two sit side by side.
 */
export function EventCountdownCard({ className }: { className?: string }) {
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/market-calendar", { cache: "no-store" });
        if (!response.ok) return;
        const payload = (await response.json()) as { data?: CalendarEvent[] };
        if (active) setEvents(payload.data ?? []);
      } catch {
        if (active) setEvents(null);
      }
    };
    void load();
    const refresh = window.setInterval(load, 15 * 60_000);
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      active = false;
      window.clearInterval(refresh);
      window.clearInterval(tick);
    };
  }, []);

  const { next, following } = useMemo(() => {
    if (!events) return { next: null, following: null };
    const cutoff = now - 5 * 60_000;
    const upcoming = events
      .filter((e) => Date.parse(e.at) > cutoff)
      .sort((a, b) => a.at.localeCompare(b.at));
    return { next: upcoming[0] ?? null, following: upcoming[1] ?? null };
  }, [events, now]);

  if (!next) {
    return (
      <section
        aria-labelledby="macro-print-heading"
        className={cn("overflow-hidden rounded-md border border-border bg-surface", className)}
      >
        <div className="border-b border-border px-4 py-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-subtle">Macro print</p>
        </div>
        <div className="flex min-h-[172px] items-center justify-center px-4">
          <p className="text-sm text-muted">
            {events === null ? "Loading the diary…" : "No high-impact US prints on the near diary."}
          </p>
        </div>
      </section>
    );
  }

  const remaining = Date.parse(next.at) - now;

  return (
    <section
      aria-labelledby="macro-print-heading"
      className={cn("overflow-hidden rounded-md border border-border bg-surface", className)}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-subtle">Macro print</p>
          <p className="mt-0.5 text-xs text-muted">US · New York time</p>
        </div>
        <span
          className={cn(
            "rounded-sm border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide",
            next.impact === "High"
              ? "border-signal/40 text-signal"
              : "border-border text-subtle",
          )}
        >
          {next.impact}
        </span>
      </div>

      <div className="px-4 py-4">
        <p className="text-sm font-medium leading-snug text-foreground">{next.title}</p>
        <p className="mt-1 font-mono text-[11px] tabular-nums text-muted">
          {formatNy(next.at)} NY
          {next.forecast ? ` · fcst ${next.forecast}` : ""}
          {next.previous ? ` · prev ${next.previous}` : ""}
        </p>

        <div className="mt-4 flex items-baseline gap-2">
          <span className="font-mono text-3xl font-semibold tabular-nums leading-none text-foreground">
            {formatCountdown(remaining)}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wide text-subtle">to release</span>
        </div>

        {following ? (
          <p className="mt-3 border-t border-border pt-3 font-mono text-[10px] uppercase tracking-wide text-subtle">
            Then · {following.title.split("(")[0].trim()} in {formatCountdown(Date.parse(following.at) - now)}
          </p>
        ) : null}
      </div>

      <div className="border-t border-border px-4 py-2">
        <Link
          to="/calendar"
          className="text-[11px] font-medium text-azure transition-colors hover:underline"
        >
          Full calendar →
        </Link>
      </div>
    </section>
  );
}
