"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatDay, plural, shiftDay, weekday } from "@/lib/dates";
import type { Activity } from "@/lib/types";

const WEEKS = 50;
/** One column: a 15px cell plus a 4px gap. */
const STEP = 19;

function level(study: number) {
  if (study <= 0) return 0;
  if (study <= 2) return 1;
  if (study <= 4) return 2;
  if (study <= 7) return 3;
  return 4;
}

function describe(day: string, a: { study: number; review: number } | undefined, today: string) {
  const parts: string[] = [];
  if (a?.study) parts.push(`${plural(a.study, "topic")} studied`);
  if (a?.review) parts.push(`${plural(a.review, "quiz answer")}`);
  const label = day === today ? "Today" : formatDay(day);
  return `${label}: ${parts.length ? parts.join(", ") : "nothing logged"}`;
}

export function ActivityGrid({ activity, today }: { activity: Activity; today: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(today);

  const { weeks, months } = useMemo(() => {
    // Weeks run Monday to Sunday; the last column is the current week.
    const mondayOffset = (weekday(today) + 6) % 7;
    const start = shiftDay(today, -mondayOffset - (WEEKS - 1) * 7);
    const weeks: (string | null)[][] = [];
    const months: { index: number; label: string }[] = [];
    let lastMonth = "";
    for (let w = 0; w < WEEKS; w++) {
      const column: (string | null)[] = [];
      for (let d = 0; d < 7; d++) {
        const key = shiftDay(start, w * 7 + d);
        column.push(key <= today ? key : null);
      }
      const month = column[0]!.slice(0, 7);
      if (month !== lastMonth) {
        months.push({ index: w, label: formatDay(column[0]!, { month: "short" }) });
        lastMonth = month;
      }
      weeks.push(column);
    }
    // A month label needs room; drop one that would collide with the next.
    return { weeks, months: months.filter((m, i) => i === months.length - 1 || months[i + 1].index - m.index >= 3) };
  }, [today]);

  useEffect(() => {
    // On narrow screens the grid scrolls; start at the most recent week.
    const toEnd = () => {
      if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
    };
    toEnd();
    // Again once layout has settled (fonts, streamed content).
    const frame = requestAnimationFrame(toEnd);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div>
      <div ref={scroller} className="overflow-x-auto pb-2">
        <div className="inline-grid min-w-full grid-cols-[auto_1fr] gap-x-2">
          <div />
          <div className="relative h-5 text-xs text-muted" style={{ width: WEEKS * STEP - 4 }}>
            {months.map((m) => (
              <span key={m.index} className="absolute top-0" style={{ left: m.index * STEP }}>
                {m.label}
              </span>
            ))}
          </div>
          <div aria-hidden className="grid grid-rows-7 gap-1 text-[11px] leading-[15px] text-muted">
            {["Mon", "", "Wed", "", "Fri", "", ""].map((d, i) => (
              <span key={i} className="h-[15px]">
                {d}
              </span>
            ))}
          </div>
          <div
            role="img"
            aria-label="Study activity over the last year. Select a day for details."
            className="grid grid-flow-col grid-rows-7 gap-1"
            style={{ width: WEEKS * STEP - 4 }}
          >
            {weeks.flatMap((column) =>
              column.map((key, d) => {
                if (!key) return <span key={`${column[0]}-${d}`} className="size-[15px]" />;
                const a = activity[key];
                const isSelected = key === selected;
                return (
                  <span
                    key={key}
                    title={describe(key, a, today)}
                    onMouseEnter={() => setSelected(key)}
                    onClick={() => setSelected(key)}
                    className={`relative grid size-[15px] place-items-center rounded-[4px] transition-transform ${
                      key === today ? "ring-[1.5px] ring-ink ring-offset-1 ring-offset-paper" : ""
                    } ${isSelected ? "scale-125" : ""}`}
                    style={{ background: `var(--color-heat-${level(a?.study ?? 0)})` }}
                  >
                    {a?.review ? <span className="size-[5px] rounded-full bg-marigold" /> : null}
                  </span>
                );
              }),
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
        <p aria-live="polite" className="font-medium">
          {describe(selected, activity[selected], today)}
        </p>
        <div className="flex items-center gap-4 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            Fewer topics
            {[0, 1, 2, 3, 4].map((l) => (
              <span key={l} className="size-3 rounded-[3px]" style={{ background: `var(--color-heat-${l})` }} />
            ))}
            More
          </span>
          <span className="flex items-center gap-1.5">
            <span className="grid size-3 place-items-center rounded-[3px] bg-heat-0">
              <span className="size-1 rounded-full bg-marigold" />
            </span>
            Quiz taken
          </span>
        </div>
      </div>
    </div>
  );
}
