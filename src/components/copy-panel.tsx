"use client";

import { useMemo, useState } from "react";

import { copyText, downloadText } from "@/components/clipboard";
import { columnText, entryCharCount, entryText, entryTsv } from "@/lib/text";
import type { LyricRecord } from "@/lib/types";

interface CopyPanelProps {
  entry: Pick<LyricRecord, "rows" | "columns" | "title" | "date" | "variant">;
}

type Status = { kind: "idle" } | { kind: "ok"; message: string } | { kind: "error"; message: string };

export function CopyPanel({ entry }: CopyPanelProps) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const telugu = useMemo(() => columnText(entry, 0), [entry]);
  const fullText = useMemo(() => entryText(entry), [entry]);
  const tsv = useMemo(() => entryTsv(entry), [entry]);
  const characters = useMemo(() => entryCharCount(entry), [entry]);
  const lines = useMemo(() => fullText.split("\n").filter((line) => line.trim() !== "").length, [fullText]);

  async function handleCopy(kind: "telugu" | "all" | "tsv") {
    const payload = kind === "telugu" ? telugu : kind === "tsv" ? tsv : fullText;
    const ok = await copyText(payload);
    setStatus(
      ok
        ? {
            kind: "ok",
            message:
              kind === "telugu"
                ? "Telugu text copied"
                : kind === "tsv"
                  ? "Copied as a spreadsheet table"
                  : "Whole lyric copied",
          }
        : { kind: "error", message: "Copying was blocked by the browser. Select the text and copy it manually." },
    );
    window.setTimeout(() => setStatus({ kind: "idle" }), 3500);
  }

  function handleDownload() {
    const safeTitle = (entry.title || entry.date).replace(/[^\p{L}\p{N}._-]+/gu, "-").slice(0, 80);
    downloadText(`${entry.date}-${safeTitle || "lyric"}.txt`, `${fullText}\n`);
    setStatus({ kind: "ok", message: "Text file downloaded" });
    window.setTimeout(() => setStatus({ kind: "idle" }), 3500);
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => handleCopy("telugu")}>
          <CopyIcon />
          Copy Telugu
        </button>
        <button type="button" className="btn btn-sm" onClick={() => handleCopy("all")}>
          <CopyIcon />
          Copy full lyric
        </button>
        <button type="button" className="btn btn-sm" onClick={() => handleCopy("tsv")}>
          <CopyIcon />
          Copy as table
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={handleDownload}>
          <DownloadIcon />
          Download .txt
        </button>
      </div>

      <p className="text-xs text-ink-faint">
        {lines} lines · {characters.toLocaleString("en-US")} characters · {entry.columns}{" "}
        {entry.columns === 1 ? "column" : "columns"}
      </p>

      <p role="status" aria-live="polite" className="min-h-5 text-xs font-medium">
        {status.kind === "ok" ? <span className="text-[#1f6b46]">{status.message}</span> : null}
        {status.kind === "error" ? <span className="text-maroon">{status.message}</span> : null}
      </p>
    </div>
  );
}

function CopyIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
      <rect x="9" y="9" width="12" height="12" rx="2.5" />
      <path d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
      <path d="M12 3v12" />
      <path d="m7 11 5 5 5-5" />
      <path d="M4 21h16" />
    </svg>
  );
}
