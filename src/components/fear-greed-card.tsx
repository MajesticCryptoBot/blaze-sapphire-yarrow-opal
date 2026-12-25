import { useEffect, useState } from "react";
import type { FearGreedReading } from "@/lib/fear-greed";
import { cn } from "@/lib/utils";

/**
 * Semicircular gauge, 0 (Extreme Fear) at the left end to 100 (Extreme Greed)
 * at the right end. Angles are measured clockwise in SVG's y-down space:
 * 0 maps to 180° (west), 50 to 270° (north), 100 to 360° (east).
 * Pure SVG so it inherits theme colors and needs no canvas runtime.
 */
function Gauge({ value, tone }: { value: number; tone: Tone }) {
  // Semicircle geometry: radius 64, centre (80, 72), viewBox 160×80.
  const R = 64;
  const CX = 80;
  const CY = 72;
  const sweepTo = (v: number) => 180 + (v / 100) * 180;
  const needleAngle = sweepTo(value);
  const needleX = CX + R * 0.82 * Math.cos((needleAngle * Math.PI) / 180);
  const needleY = CY + R * 0.82 * Math.sin((needleAngle * Math.PI) / 180);

  // Tick marks at 0 / 25 / 50 / 75 / 100.
  const ticks = [0, 25, 50, 75, 100].map((tick) => {
    const a = (sweepTo(tick) * Math.PI) / 180;
    return {
      x1: CX + (R - 6) * Math.cos(a),
      y1: CY + (R - 6) * Math.sin(a),
      x2: CX + R * Math.cos(a),
      y2: CY + R * Math.sin(a),
      label: tick,
      lx: CX + (R - 15) * Math.cos(a),
      ly: CY + (R - 15) * Math.sin(a),
    };
  });

  return (
    <svg
      viewBox="0 0 160 80"
      className="h-[92px] w-full max-w-[190px]"
      role="img"
      aria-label={`Fear & Greed dial at ${value} of 100`}
    >
      {/* Dial arc */}
      <path
        d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
        fill="none"
        stroke="currentColor"
        className="text-border"
        strokeWidth="7"
        strokeLinecap="round"
      />
      {/* Active segment from 0 up to the reading */}
      {value > 0 ? (
        <path
          d={describeArc(CX, CY, R, 180, sweepTo(value))}
          fill="none"
          stroke={tone.color}
          strokeWidth="7"
          strokeLinecap="round"
          opacity="0.9"
        />
      ) : null}
      {ticks.map((tick) => (
        <g key={tick.label}>
          <line x1={tick.x1} y1={tick.y1} x2={tick.x2} y2={tick.y2} stroke="currentColor" className="text-subtle" strokeWidth="1" />
          <text
            x={tick.lx}
            y={tick.ly + 3}
            textAnchor="middle"
            fontSize="8"
            fill="currentColor"
            className="fill-subtle"
            fontFamily="IBM Plex Mono, ui-monospace, monospace"
          >
            {tick.label}
          </text>
        </g>
      ))}
      {/* Needle + pivot */}
      <line x1={CX} y1={CY} x2={needleX} y2={needleY} stroke={tone.color} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx={CX} cy={CY} r="4.5" fill={tone.color} />
    </svg>
  );
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polar(cx, cy, r, startDeg);
  const end = polar(cx, cy, r, endDeg);
  // Sweep flag 1 = clockwise in SVG's y-down space: west → north → east.
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${endDeg - startDeg > 180 ? 1 : 0} 1 ${end.x} ${end.y}`;
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

type Tone = { color: string; cssName: string };

/** Map a reading to a display tone — theme-aware via the site's palette vars. */
function toneFor(reading: FearGreedReading | null): Tone {
  const value = reading?.value ?? 50;
  if (value >= 75) return { color: "var(--color-up)", cssName: "text-up" };
  if (value >= 55) return { color: "#7fbf7f", cssName: "text-up" };
  if (value > 45) return { color: "var(--color-warn)", cssName: "text-warn" };
  if (value > 25) return { color: "#e0a83c", cssName: "text-warn" };
  return { color: "var(--color-down)", cssName: "text-down" };
}

function deltaLabel(yesterday: number | null, value: number): string {
  if (yesterday === null) return "";
  const delta = value - yesterday;
  if (delta === 0) return "flat vs yesterday";
  return `${delta > 0 ? "+" : ""}${delta} vs yesterday`;
}

export function FearGreedCard({ className }: { className?: string }) {
  const [reading, setReading] = useState<FearGreedReading | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/fear-greed", { cache: "no-store" });
        if (!response.ok) throw new Error("fear-greed request failed");
        const payload = (await response.json()) as { data?: FearGreedReading };
        if (!payload.data) throw new Error("no reading in payload");
        if (active) {
          setReading(payload.data);
          setStatus("ready");
        }
      } catch {
        if (active) setStatus("unavailable");
      }
    };
    void load();
    // The reading changes once a day; a slow poll is plenty.
    const timer = window.setInterval(load, 30 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const tone = toneFor(reading);
  const delta = reading ? deltaLabel(reading.yesterday, reading.value) : "";

  return (
    <section
      aria-labelledby="fear-greed-heading"
      className={cn("flex flex-col overflow-hidden rounded-md border border-border bg-surface", className)}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-subtle">Sentiment</p>
          <p className="mt-0.5 text-xs text-muted">Fear &amp; Greed Index</p>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-subtle">Daily</span>
      </div>

      {status === "ready" && reading ? (
        <div className="flex flex-1 flex-col items-center px-4 py-4">
          <Gauge value={reading.value} tone={tone} />
          <div className="mt-1 flex w-full max-w-[190px] items-baseline justify-center gap-2">
            <span className={cn("font-mono text-3xl font-semibold tabular-nums leading-none", tone.cssName)}>
              {reading.value}
            </span>
            <span className="text-sm font-medium text-foreground">{reading.label}</span>
          </div>
          <p className="mt-1.5 font-mono text-[10px] uppercase tracking-wide text-subtle">{delta}</p>
        </div>
      ) : (
        <div className="flex min-h-[172px] flex-1 items-center justify-center px-4">
          <p className="text-sm text-muted">
            {status === "loading" ? "Loading the gauge…" : "Sentiment data is temporarily unavailable."}
          </p>
        </div>
      )}
      <div className="border-t border-border px-4 py-2">
        <p className="text-[10px] leading-4 text-subtle">
          Aggregate crypto sentiment, 0–100. Not investment advice.
        </p>
      </div>
      </section>
  );
}
