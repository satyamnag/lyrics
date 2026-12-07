"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";

import { createLyric, updateLyric } from "@/app/actions";
import { LyricTable } from "@/components/lyric-table";
import { formatDateLong } from "@/lib/dates";
import { padRow } from "@/lib/text";
import type { LyricDraft } from "@/lib/types";

interface LyricEditorProps {
  mode: "create" | "edit";
  initial: LyricDraft;
  lyricId?: string;
  rev?: number;
  backHref: string;
  note?: React.ReactNode;
}

const PAGE_SIZE = 100;
const PAGINATE_ABOVE = 150;

export function LyricEditor({ mode, initial, lyricId, rev, backHref, note }: LyricEditorProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const field = (name: string) => `lyric-${uid}-${name}`;

  const startColumns = useMemo(() => {
    const widest = initial.rows.reduce((max, row) => Math.max(max, row.length), 0);
    return Math.max(1, widest);
  }, [initial.rows]);

  const [date, setDate] = useState(initial.date);
  const [title, setTitle] = useState(initial.title);
  const [titleEn, setTitleEn] = useState(initial.titleEn);
  const [variant, setVariant] = useState(initial.variant);
  const [columnCount, setColumnCount] = useState(startColumns);
  const [rows, setRows] = useState<string[][]>(() =>
    initial.rows.map((row) => (row.length === 0 ? [] : padRow(row, startColumns))),
  );
  const [page, setPage] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const paginated = rows.length > PAGINATE_ABOVE;
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const firstVisible = paginated ? safePage * PAGE_SIZE : 0;
  const visibleRows = paginated ? rows.slice(firstVisible, firstVisible + PAGE_SIZE) : rows;

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function setCell(rowIndex: number, cellIndex: number, value: string) {
    setRows((current) => {
      const next = current.map((row, index) => (index === rowIndex ? [...row] : row));
      while (next[rowIndex].length < columnCount) next[rowIndex].push("");
      next[rowIndex][cellIndex] = value;
      return next;
    });
    setDirty(true);
  }

  function insertRow(afterAbsolute: number, kind: "row" | "spacer") {
    setRows((current) => {
      const next = [...current];
      next.splice(afterAbsolute + 1, 0, kind === "row" ? Array<string>(columnCount).fill("") : []);
      return next;
    });
    setDirty(true);
    setPage((current) => {
      const target = afterAbsolute + 1;
      return paginated ? Math.min(Math.floor(target / PAGE_SIZE), Math.ceil((rows.length + 1) / PAGE_SIZE) - 1) : current;
    });
  }

  function removeRow(absoluteIndex: number) {
    setRows((current) => current.filter((_, index) => index !== absoluteIndex));
    setDirty(true);
  }

  function moveRow(absoluteIndex: number, direction: -1 | 1) {
    setRows((current) => {
      const target = absoluteIndex + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(absoluteIndex, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setDirty(true);
  }

  function addRowAtEnd() {
    setRows((current) => [...current, Array<string>(columnCount).fill("")]);
    setDirty(true);
    setPage(Math.ceil((rows.length + 1) / PAGE_SIZE) - 1);
  }

  function addSpacerAtEnd() {
    setRows((current) => [...current, []]);
    setDirty(true);
    setPage(Math.ceil((rows.length + 1) / PAGE_SIZE) - 1);
  }

  function addColumn() {
    if (columnCount >= 12) return;
    setColumnCount((current) => current + 1);
    setRows((current) => current.map((row) => (row.length === 0 ? row : [...padRow(row, columnCount), ""])));
    setDirty(true);
  }

  function removeColumn() {
    if (columnCount <= 1) return;
    setColumnCount((current) => current - 1);
    setRows((current) =>
      current.map((row) => {
        if (row.length === 0) return row;
        const trimmed = row.slice(0, columnCount - 1);
        while (trimmed.length > 0 && trimmed[trimmed.length - 1] === "") trimmed.pop();
        return trimmed;
      }),
    );
    setDirty(true);
  }

  function reset() {
    setDate(initial.date);
    setTitle(initial.title);
    setTitleEn(initial.titleEn);
    setVariant(initial.variant);
    setColumnCount(startColumns);
    setRows(initial.rows.map((row) => (row.length === 0 ? [] : padRow(row, startColumns))));
    setFieldErrors({});
    setMessage(null);
    setDirty(false);
  }

  function save() {
    setMessage(null);
    const draft: LyricDraft = { date, title, titleEn, variant, rows };
    startTransition(async () => {
      const result =
        mode === "create"
          ? await createLyric(draft)
          : await updateLyric(lyricId ?? "", draft, rev);
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setMessage({ kind: "error", text: result.error ?? "Could not save this lyric." });
        return;
      }
      setFieldErrors({});
      setDirty(false);
      setMessage({ kind: "ok", text: mode === "create" ? "Lyric added." : "Changes saved." });
      router.push(result.id ? `/lyrics/${result.id}` : backHref);
    });
  }

  function cancel() {
    if (dirty && !window.confirm("Discard your unsaved changes?")) return;
    router.push(backHref);
  }

  const previewRows = useMemo(
    () => rows.map((row) => (row.length === 0 ? [] : padRow(row, columnCount))),
    [rows, columnCount],
  );

  return (
    <div className="space-y-5">
      <section className="surface p-4 sm:p-5" aria-labelledby={field("details-heading")}>
        <h2 id={field("details-heading")} className="eyebrow mb-3">
          Details
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,11rem)_minmax(0,7rem)_minmax(0,1fr)]">
          <div>
            <label className="field-label" htmlFor={field("date")}>
              Date
            </label>
            <input
              id={field("date")}
              type="date"
              className="input"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setDirty(true);
              }}
              aria-invalid={fieldErrors.date ? true : undefined}
              aria-describedby={fieldErrors.date ? field("error-date") : undefined}
            />
            {fieldErrors.date ? (
              <p id={field("error-date")} className="mt-1 text-xs font-medium text-maroon">
                {fieldErrors.date}
              </p>
            ) : (
              <p className="mt-1 text-xs text-ink-faint">{date ? formatDateLong(date) : "Pick a date"}</p>
            )}
          </div>

          <div>
            <label className="field-label" htmlFor={field("variant")}>
              Label
            </label>
            <input
              id={field("variant")}
              className="input uppercase"
              value={variant}
              maxLength={6}
              placeholder="A"
              onChange={(event) => {
                setVariant(event.target.value.toUpperCase());
                setDirty(true);
              }}
              aria-invalid={fieldErrors.variant ? true : undefined}
              aria-describedby={field("hint-variant")}
            />
            <p id={field("hint-variant")} className="mt-1 text-xs text-ink-faint">
              A, B, C… when a day holds more than one.
            </p>
            {fieldErrors.variant ? (
              <p className="mt-1 text-xs font-medium text-maroon">{fieldErrors.variant}</p>
            ) : null}
          </div>

          <div className="grid gap-3">
            <div>
              <label className="field-label" htmlFor={field("title")}>
                Title (Telugu)
              </label>
              <input
                id={field("title")}
                className="input telugu"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setDirty(true);
                }}
                aria-invalid={fieldErrors.title ? true : undefined}
              />
              {fieldErrors.title ? (
                <p className="mt-1 text-xs font-medium text-maroon">{fieldErrors.title}</p>
              ) : null}
            </div>
            <div>
              <label className="field-label" htmlFor={field("title-en")}>
                Title (English or transliteration)
              </label>
              <input
                id={field("title-en")}
                className="input"
                value={titleEn}
                onChange={(event) => {
                  setTitleEn(event.target.value);
                  setDirty(true);
                }}
                aria-invalid={fieldErrors.titleEn ? true : undefined}
              />
            </div>
          </div>
        </div>
        {note ? <div className="mt-3 text-xs text-ink-faint">{note}</div> : null}
      </section>

      <section className="surface p-4 sm:p-5" aria-labelledby={field("body-heading")}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 id={field("body-heading")} className="eyebrow">
            Lyrics · {rows.length} {rows.length === 1 ? "row" : "rows"} × {columnCount}{" "}
            {columnCount === 1 ? "column" : "columns"}
          </h2>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button type="button" className="btn btn-sm" onClick={addColumn} disabled={columnCount >= 12}>
              + Column
            </button>
            <button type="button" className="btn btn-sm" onClick={removeColumn} disabled={columnCount <= 1}>
              − Column
            </button>
          </div>
        </div>

        {fieldErrors.rows ? (
          <p role="alert" className="mb-3 rounded-lg border border-maroon/30 bg-[#fbeeed] px-3 py-2 text-sm font-medium text-maroon">
            {fieldErrors.rows}
          </p>
        ) : null}

        {paginated ? (
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-ink-faint">
            <span>
              Showing rows {firstVisible + 1}–{Math.min(firstVisible + PAGE_SIZE, rows.length)} of {rows.length}
            </span>
            <div className="ml-auto flex gap-1.5">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPage(Math.max(0, safePage - 1))}
                disabled={safePage === 0}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPage(Math.min(pageCount - 1, safePage + 1))}
                disabled={safePage >= pageCount - 1}
              >
                Next
              </button>
            </div>
          </div>
        ) : null}

        <div className="overflow-x-auto pb-1">
          <div style={{ minWidth: `${Math.max(22, columnCount * 13 + 8)}rem` }} className="space-y-1">
            {visibleRows.map((row, localIndex) => {
              const absoluteIndex = firstVisible + localIndex;
              if (row.length === 0) {
                return (
                  <div
                    key={`space-${absoluteIndex}`}
                    className="flex items-center gap-2 rounded-lg border border-dashed border-line-strong/70 bg-parchment-deep/30 px-2 py-1.5"
                  >
                    <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-faint">
                      Paragraph break
                    </span>
                    <div className="ml-auto">
                      <IconButton label="Remove paragraph break" onClick={() => removeRow(absoluteIndex)}>
                        ✕
                      </IconButton>
                    </div>
                  </div>
                );
              }

              const padded = padRow(row, columnCount);
              return (
                <div
                  key={`row-${absoluteIndex}`}
                  style={{ display: "grid", gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr)) 9rem` }}
                  className="items-start gap-1"
                >
                  {padded.map((cell, cellIndex) => (
                    <AutoTextarea
                      key={cellIndex}
                      value={cell}
                      onChange={(value) => setCell(absoluteIndex, cellIndex, value)}
                      label={`Row ${absoluteIndex + 1}, column ${cellIndex + 1}`}
                    />
                  ))}
                  <div className="flex flex-nowrap items-center justify-end gap-0.5 pl-1">
                    <IconButton label={`Move row ${absoluteIndex + 1} up`} onClick={() => moveRow(absoluteIndex, -1)}>
                      ↑
                    </IconButton>
                    <IconButton label={`Move row ${absoluteIndex + 1} down`} onClick={() => moveRow(absoluteIndex, 1)}>
                      ↓
                    </IconButton>
                    <IconButton
                      label={`Insert a row under row ${absoluteIndex + 1}`}
                      onClick={() => insertRow(absoluteIndex, "row")}
                    >
                      +
                    </IconButton>
                    <IconButton
                      label={`Insert a paragraph break under row ${absoluteIndex + 1}`}
                      onClick={() => insertRow(absoluteIndex, "spacer")}
                    >
                      ¶
                    </IconButton>
                    <IconButton
                      label={`Delete row ${absoluteIndex + 1}`}
                      onClick={() => removeRow(absoluteIndex)}
                      danger
                    >
                      ✕
                    </IconButton>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn btn-sm" onClick={addRowAtEnd}>
            + Add row
          </button>
          <button type="button" className="btn btn-sm" onClick={addSpacerAtEnd}>
            + Paragraph break
          </button>
        </div>
      </section>

      <section className="surface p-4 sm:p-5" aria-labelledby={field("preview-heading")}>
        <h2 id={field("preview-heading")} className="eyebrow mb-3">
          Preview
        </h2>
        <LyricTable rows={previewRows} columns={columnCount} />
      </section>

      <div className="sticky bottom-3 z-10">
        <div className="surface flex flex-wrap items-center gap-2 p-3">
          <button type="button" className="btn btn-primary" onClick={save} disabled={pending}>
            {pending ? "Saving…" : mode === "create" ? "Add lyric" : "Save changes"}
          </button>
          <button type="button" className="btn" onClick={cancel} disabled={pending}>
            Cancel
          </button>
          {mode === "edit" ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={reset} disabled={pending || !dirty}>
              Reset changes
            </button>
          ) : null}
          <span className="ml-auto text-xs text-ink-faint">
            {dirty ? "Unsaved changes" : mode === "edit" ? `Saved version ${rev ?? 1}` : "New lyric"}
          </span>
        </div>
        {message ? (
          <p
            role={message.kind === "error" ? "alert" : "status"}
            className={
              message.kind === "error"
                ? "mt-2 rounded-lg border border-maroon/30 bg-[#fbeeed] px-3 py-2 text-sm font-medium text-maroon"
                : "mt-2 rounded-lg border border-[#bcd9c6] bg-[#eef7f1] px-3 py-2 text-sm font-medium text-[#1f6b46]"
            }
          >
            {message.text}
            {message.kind === "error" && message.text.toLowerCase().includes("locked") ? (
              <>
                {" "}
                <Link className="underline underline-offset-2" href="/unlock">
                  Unlock editing →
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function IconButton({
  children,
  label,
  onClick,
  danger = false,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={
        danger
          ? "flex h-6 w-6 items-center justify-center rounded-md border border-line text-[0.75rem] leading-none text-ink-faint transition-colors hover:border-[#c8908b] hover:bg-[#fbeeed] hover:text-maroon"
          : "flex h-6 w-6 items-center justify-center rounded-md border border-line text-[0.75rem] leading-none text-ink-faint transition-colors hover:border-gold hover:bg-parchment-deep hover:text-ink"
      }
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

function AutoTextarea({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 420)}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      className="textarea"
      rows={1}
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
