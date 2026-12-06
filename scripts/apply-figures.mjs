#!/usr/bin/env node
/**
 * Merge the classifier cache (.figures-cache/raw.jsonl) into data/lyrics/*.json.
 *
 * Only additive fields are written — id, date, rows, titles, source and rev are
 * never touched, so nothing the app already relies on changes:
 *
 *   figures            string[]  canonical ids, primary first
 *   figuresPrimary     string
 *   figuresConfidence  number
 *   figuresEvidence    string    short quote from the lyric
 *   figuresModel       string
 *   figuresAt          string    ISO timestamp
 *   figuresNote        string    only for oversized tabs / low confidence
 *
 *   node scripts/apply-figures.mjs --dry     # report what would change
 *   node scripts/apply-figures.mjs           # write it
 */

import { readFile, readdir, rename, writeFile, open } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const DATA_DIR = process.env.LYRICS_DATA_DIR ? path.resolve(process.env.LYRICS_DATA_DIR) : path.join(ROOT, "data");
const LYRICS_DIR = path.join(DATA_DIR, "lyrics");
const CACHE = path.join(ROOT, ".figures-cache", "raw.jsonl");
const TAXONOMY = path.join(ROOT, "src", "lib", "figures.json");

const DRY = process.argv.includes("--dry");

const taxonomy = JSON.parse(await readFile(TAXONOMY, "utf8"));
const valid = new Set(taxonomy.figures.map((figure) => figure.id));

/* ------------------------------------------------------------------- cache */
const cache = new Map();
const raw = await readFile(CACHE, "utf8");
for (const line of raw.split("\n")) {
  if (!line.trim()) continue;
  try {
    const record = JSON.parse(line);
    if (!record?.id) continue;
    const previous = cache.get(record.id);
    // keep the newest answer per lyric
    if (!previous || String(record.at) >= String(previous.at)) cache.set(record.id, record);
  } catch {
    // ignore a torn line
  }
}

/* ------------------------------------------------------------------- merge */
function normalise(record) {
  const primary = valid.has(record.primary) ? record.primary : "other";
  const figures = Array.from(new Set([primary, ...(record.figures ?? []).filter((id) => valid.has(id))])).slice(0, 4);
  const confidence = Number(record.confidence);
  const notes = [];
  if (record.truncated) notes.push(`tab is a large collection (${record.chars} characters); classified from its beginning`);
  if (Number.isFinite(confidence) && confidence < 0.6) notes.push("classifier was unsure");
  return {
    figures,
    figuresPrimary: primary,
    figuresConfidence: Number.isFinite(confidence) ? Math.round(confidence * 100) / 100 : 0.5,
    figuresEvidence: String(record.evidence ?? "").replace(/\s+/g, " ").trim().slice(0, 180),
    figuresModel: String(record.model ?? ""),
    figuresAt: String(record.at ?? ""),
    figuresNote: notes.join("; "),
  };
}

let filesChanged = 0;
let entriesUpdated = 0;
const perFigure = new Map();
const perFigurePrimary = new Map();
const missing = [];

const names = (await readdir(LYRICS_DIR)).filter((name) => /^\d{4}\.json$/.test(name)).sort();
for (const name of names) {
  const target = path.join(LYRICS_DIR, name);
  const payload = JSON.parse(await readFile(target, "utf8"));
  let touched = 0;

  for (const entry of payload.entries) {
    const record = cache.get(entry.id);
    if (!record) {
      if (!entry.figures) missing.push(entry.id);
      continue;
    }
    const merged = normalise(record);
    const before = JSON.stringify({
      figures: entry.figures,
      figuresPrimary: entry.figuresPrimary,
      figuresConfidence: entry.figuresConfidence,
    });
    const after = JSON.stringify({
      figures: merged.figures,
      figuresPrimary: merged.figuresPrimary,
      figuresConfidence: merged.figuresConfidence,
    });
    if (before !== after) touched += 1;
    Object.assign(entry, merged);
    for (const id of merged.figures) perFigure.set(id, (perFigure.get(id) ?? 0) + 1);
    perFigurePrimary.set(merged.figuresPrimary, (perFigurePrimary.get(merged.figuresPrimary) ?? 0) + 1);
    entriesUpdated += 1;
  }

  if (touched > 0 && !DRY) {
    const temporary = `${target}.tmp`;
    const handle = await open(temporary, "w");
    try {
      await handle.writeFile(`${JSON.stringify(payload)}\n`, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temporary, target);
    filesChanged += 1;
  } else if (touched > 0) {
    filesChanged += 1;
  }
}

/* ------------------------------------------------------------------ report */
const sorted = Array.from(perFigure.entries()).sort((a, b) => b[1] - a[1]);
console.log(`${DRY ? "WOULD APPLY" : "APPLIED"} from ${cache.size} cached classifications`);
console.log(`  year files changed : ${filesChanged}`);
console.log(`  lyrics stamped     : ${entriesUpdated}`);
console.log(`  lyrics without one : ${missing.length}`);
if (missing.length) console.log(`    e.g. ${missing.slice(0, 5).join(", ")}`);
console.log("");
console.log("figure            primary  mentioned");
for (const [id, count] of sorted) {
  const primary = perFigurePrimary.get(id) ?? 0;
  console.log(`  ${id.padEnd(20)} ${String(primary).padStart(7)}  ${String(count - primary).padStart(9)}`);
}

const unused = taxonomy.figures.map((figure) => figure.id).filter((id) => !perFigure.has(id));
if (unused.length) console.log(`\nnever assigned: ${unused.join(", ")}`);

if (!DRY) {
  const summary = {
    at: new Date().toISOString(),
    model: cache.values().next().value?.model ?? "",
    classified: cache.size,
    entriesStamped: entriesUpdated,
    perFigure: Object.fromEntries(sorted),
    perFigurePrimary: Object.fromEntries(Array.from(perFigurePrimary.entries()).sort((a, b) => b[1] - a[1])),
  };
  await writeFile(path.join(DATA_DIR, "figure-counts.json"), `${JSON.stringify(summary, null, 1)}\n`, "utf8");
  console.log(`\nwrote ${path.join(DATA_DIR, "figure-counts.json")}`);
}
