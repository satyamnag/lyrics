"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { MONTH_SHORT, formatMonthLong, parseIsoDate, shiftMonth, yearLabel } from "@/lib/dates";

interface MonthSwitcherProps {
  year: number;
  month: number;
  years: number[];
  monthCounts: number[];
  today: string;
}

export function MonthSwitcher({ year, month, years, monthCounts, today }: MonthSwitcherProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function go(nextYear: number, nextMonth: number) {
    startTransition(() => {
      router.push(`/?y=${nextYear}&m=${nextMonth}`);
    });
  }

  const previous = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const todayParts = parseIsoDate(today);
  const yearOptions = Array.from(new Set([...years, year])).sort((a, b) => b - a);

  return (
    <div className={pending ? "opacity-60 transition-opacity" : "transition-opacity"}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Previous month"
            onClick={() => go(previous.year, previous.month)}
          >
            <span aria-hidden="true">←</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Next month"
            onClick={() => go(next.year, next.month)}
          >
            <span aria-hidden="true">→</span>
          </button>
        </div>

        <h2 className="display text-xl text-ink sm:text-2xl" aria-live="polite">
          {formatMonthLong(year, month)}
        </h2>

        <div className="ml-auto flex items-center gap-2">
          {todayParts ? (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => go(todayParts.year, todayParts.month)}
              disabled={year === todayParts.year && month === todayParts.month}
            >
              Today
            </button>
          ) : null}

          <label className="sr-only" htmlFor="year-select">
            Year
          </label>
          <select
            id="year-select"
            className="select w-auto py-1.5 text-sm"
            value={year}
            onChange={(event) => go(Number(event.target.value), month)}
          >
            {yearOptions.map((option) => (
              <option key={option} value={option}>
                {yearLabel(option)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
        {MONTH_SHORT.map((label, index) => {
          const monthNumber = index + 1;
          const count = monthCounts[index] ?? 0;
          const active = monthNumber === month;
          return (
            <button
              key={label}
              type="button"
              onClick={() => go(year, monthNumber)}
              aria-current={active ? "true" : undefined}
              className={
                active
                  ? "flex flex-col items-center rounded-lg border border-maroon bg-maroon px-2 py-1.5 text-[0.8125rem] font-semibold text-[#fff8f0]"
                  : count > 0
                    ? "flex flex-col items-center rounded-lg border border-line bg-paper px-2 py-1.5 text-[0.8125rem] font-medium text-ink transition-colors hover:border-gold hover:bg-parchment-deep"
                    : "flex flex-col items-center rounded-lg border border-transparent px-2 py-1.5 text-[0.8125rem] font-medium text-ink-faint transition-colors hover:bg-parchment-deep"
              }
            >
              {label}
              <span
                className={
                  active
                    ? "text-[0.625rem] font-normal text-[#fff8f0]/75"
                    : "text-[0.625rem] font-normal text-ink-faint"
                }
              >
                {count > 0 ? count : "—"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
