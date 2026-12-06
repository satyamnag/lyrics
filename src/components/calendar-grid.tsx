import Link from "next/link";

import type { CalendarView } from "@/lib/data";
import { formatDateLong, WEEKDAY_INITIALS } from "@/lib/dates";

export function CalendarGrid({ view }: { view: CalendarView }) {
  return (
    <div>
      <div className="cal-grid mb-1.5" aria-hidden="true">
        {WEEKDAY_INITIALS.map((initial, index) => (
          <div
            key={`${initial}-${index}`}
            className="text-center text-[0.6875rem] font-semibold uppercase tracking-[0.1em] text-ink-faint"
          >
            {initial}
          </div>
        ))}
      </div>

      <div className="cal-grid" role="list">
        {view.days.map((cell) => {
          const isToday = cell.iso === view.today;
          const label = `${formatDateLong(cell.iso)} — ${
            cell.count === 0 ? "no lyrics yet" : `${cell.count} ${cell.count === 1 ? "lyric" : "lyrics"}`
          }`;

          if (!cell.inMonth) {
            return (
              <div
                key={cell.iso}
                className="cal-cell"
                data-outside="true"
                data-empty="true"
                aria-hidden="true"
              >
                <span className="cal-day">{cell.day}</span>
              </div>
            );
          }

          return (
            <Link
              key={cell.iso}
              href={`/day/${cell.iso}`}
              role="listitem"
              className="cal-cell"
              data-outside="false"
              data-empty={cell.count === 0 ? "true" : "false"}
              data-today={isToday ? "true" : "false"}
              aria-label={label}
              title={cell.titles.join(" · ") || undefined}
            >
              <span className="cal-day">{cell.day}</span>
              {cell.count > 0 ? (
                <>
                  <span className="cal-count" aria-hidden="true">
                    {cell.count}
                  </span>
                  <span className="cal-title telugu" aria-hidden="true">
                    {cell.titles[0]}
                  </span>
                </>
              ) : (
                <span
                  aria-hidden="true"
                  className="mt-auto text-[0.6875rem] font-medium text-ink-faint/0 transition-colors group-hover:text-ink-faint"
                />
              )}
              {cell.hasUndated ? (
                <span className="chip chip-warn mt-auto self-start px-1.5 py-0 text-[0.625rem]" aria-hidden="true">
                  date?
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
