"use client";

import { useState } from "react";

type Day = { date: string; visitors: number; views: number };

const label = (d: string, long = false) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", long ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });

/**
 * Visitors per day: one series (bars), one axis. Hover or focus a day for its
 * visitors and page views. A table version is below for screen readers.
 */
export function VisitorsChart({ data }: { data: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.visitors));
  const ticks = [max, Math.round(max / 2), 0];
  const every = Math.ceil(data.length / 8);
  const h = hover !== null ? data[hover] : null;

  return (
    <div>
      <div className="relative">
        <div className="grid grid-cols-[auto_1fr] gap-3">
          {/* y axis */}
          <div className="flex h-56 flex-col justify-between text-right text-[11px] tabular-nums text-muted" aria-hidden>
            {ticks.map((t, i) => <span key={i} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">{t}</span>)}
          </div>
          <div className="relative h-56">
            {/* recessive grid */}
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden>
              {ticks.map((_, i) => <span key={i} className="border-t border-line/70" />)}
            </div>
            <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
              {data.map((d, i) => (
                <button
                  key={d.date}
                  type="button"
                  aria-label={`${label(d.date, true)}: ${d.visitors} visitors, ${d.views} page views`}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  className="group flex h-full min-w-0 flex-1 items-end focus:outline-none"
                >
                  <span
                    className={`w-full rounded-t-[4px] transition-colors ${hover === i ? "bg-ink" : "bg-ink/55 group-focus-visible:bg-ink"}`}
                    style={{ height: d.visitors ? `${Math.max(2, (d.visitors / max) * 100)}%` : "0%" }}
                  />
                </button>
              ))}
            </div>
            {h && hover !== null && (
              <div
                role="status"
                className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-line bg-paper px-3 py-2 text-xs shadow-float"
                style={{ left: `${Math.min(88, Math.max(12, ((hover + 0.5) / data.length) * 100))}%` }}
              >
                <p className="font-medium">{label(h.date, true)}</p>
                <p className="tabular-nums text-muted"><span className="font-semibold text-ink">{h.visitors}</span> visitors · <span className="font-semibold text-ink">{h.views}</span> page views</p>
              </div>
            )}
          </div>
        </div>
        {/* x axis */}
        <div className="ml-8 mt-2 flex text-[11px] text-muted" aria-hidden>
          {data.map((d, i) => <span key={d.date} className="min-w-0 flex-1 truncate text-center">{i % every === 0 ? label(d.date) : ""}</span>)}
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted">Show as a table</summary>
        <table className="mt-2 w-full max-w-md text-left">
          <thead><tr className="text-xs uppercase tracking-wider text-muted"><th className="py-1">Day</th><th className="py-1 text-right">Visitors</th><th className="py-1 text-right">Page views</th></tr></thead>
          <tbody>
            {[...data].reverse().map((d) => (
              <tr key={d.date} className="border-t border-line/70"><td className="py-1">{label(d.date, true)}</td><td className="py-1 text-right tabular-nums">{d.visitors}</td><td className="py-1 text-right tabular-nums">{d.views}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
