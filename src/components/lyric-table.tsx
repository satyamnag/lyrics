import { isHeaderRow, padRow } from "@/lib/text";

interface LyricTableProps {
  rows: string[][];
  columns: number;
  dense?: boolean;
}

/**
 * Renders one lyric exactly as the table it was in the spreadsheet.
 *
 * A row that does not fill every column gets its last non-empty cell stretched
 * across the remaining columns, which is how a single-column title or a poem
 * line should read.
 */
export function LyricTable({ rows, columns, dense = false }: LyricTableProps) {
  const width = Math.max(1, columns);

  return (
    <div className={dense ? "overflow-x-auto" : "overflow-x-auto"}>
      <table className="lyric-table" style={{ minWidth: width > 3 ? `${width * 12}rem` : undefined }}>
        <colgroup>
          {Array.from({ length: width }).map((_, index) => (
            <col key={index} />
          ))}
        </colgroup>
        <tbody>
          {rows.map((row, rowIndex) => {
            if (row.length === 0) {
              return (
                <tr key={`space-${rowIndex}`} className="spacer" aria-hidden="true">
                  <td colSpan={width} />
                </tr>
              );
            }
            const padded = padRow(row, width);
            let lastFilled = -1;
            for (let index = 0; index < padded.length; index += 1) {
              if (padded[index].trim() !== "") lastFilled = index;
            }
            const visible = Math.max(1, lastFilled + 1);
            const header = isHeaderRow(row);
            return (
              <tr key={rowIndex} className={header ? "header" : undefined}>
                {padded.slice(0, visible).map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    colSpan={cellIndex === visible - 1 ? width - visible + 1 : 1}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
