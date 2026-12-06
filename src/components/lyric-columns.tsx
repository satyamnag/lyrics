"use client";

import { useState } from "react";

import { LyricTable } from "@/components/lyric-table";
import { columnLabel } from "@/lib/text";

interface LyricColumnsProps {
  rows: string[][];
  columns: number;
}

/**
 * Shows the lyric table with an optional single-column focus. On a phone a
 * three or four column sheet is unreadable side by side, so this lets the reader
 * see just the Telugu, just the transliteration, or just the English.
 */
export function LyricColumns({ rows, columns }: LyricColumnsProps) {
  const [focus, setFocus] = useState<number | null>(null);

  if (columns <= 1) {
    return <LyricTable rows={rows} columns={columns} />;
  }

  const focusedRows =
    focus === null
      ? rows
      : rows.map((row) => {
          if (row.length === 0) return [];
          const cell = row[focus] ?? "";
          return cell.trim() === "" ? [] : [cell];
        });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Show which column">
        <span className="text-xs text-ink-faint">Show</span>
        <button
          type="button"
          className={
            focus === null
              ? "rounded-full border border-maroon bg-maroon px-2.5 py-0.5 text-xs font-semibold text-[#fff8f0]"
              : "rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium text-ink-soft hover:border-gold"
          }
          aria-pressed={focus === null}
          onClick={() => setFocus(null)}
        >
          All columns
        </button>
        {Array.from({ length: columns }).map((_, index) => (
          <button
            key={index}
            type="button"
            className={
              focus === index
                ? "rounded-full border border-maroon bg-maroon px-2.5 py-0.5 text-xs font-semibold text-[#fff8f0]"
                : "rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium text-ink-soft hover:border-gold"
            }
            aria-pressed={focus === index}
            onClick={() => setFocus(index)}
          >
            {columnLabel(columns, index)}
          </button>
        ))}
      </div>

      <LyricTable rows={focusedRows} columns={focus === null ? columns : 1} />
    </div>
  );
}
