#!/usr/bin/env node
/**
 * Import the extracted spreadsheet bundle into the app's data directory.
 *
 *   node scripts/import-lyrics.mjs --from ../_work/bundle
 *   node scripts/import-lyrics.mjs --from ../_work/bundle --force
 *   node scripts/import-lyrics.mjs --from ../_work/bundle --dry-run
 *
 * The bundle is one JSON document per year, produced by
 * `scripts/extract_lyrics.py`:
 *     { "version": 1, "year": 2026, "entries": [ … ] }
 *
 * Imported lyrics are matched by `id`. Existing entries are left untouched
 * unless --force is given, so lyrics written in the app are never overwritten
 * by a re-import.
 */

import { copyFile, mkdir, readFile, readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const DATA_DIR = process.env.LYRICS_DATA_DIR
  ? path.resolve(process.env.LYRICS_DATA_DIR)
  : path.join(ROOT, "data");
const LYRICS_DIR = path.join(DATA_DIR, "lyrics");

const argv = process.argv.slice(2);
function flag(name) {
  return argv.includes(`--${name}`);
}
function option(name, fallback) {
  const index = argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = argv[index + 1];
  return value && !value.startsWith("--") ? value : fallback;
}

const FROM = path.resolve(ROOT, option("from", path.join(ROOT, "..", "_work", "bundle")));
const FORCE = flag("force");
const DRY_RUN = flag("dry-run");

function sortEntries(entries) {
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const orderA = typeof a.order === "number" ? a.order : 0;
    const orderB = typeof b.order === "number" ? b.order : 0;
    if (orderA !== orderB) return orderA - orderB;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

function invalidReason(entry) {
  if (!entry || typeof entry !== "object") return "not an object";
  if (typeof entry.id !== "string" || !/^\d{4}-\d{2}-\d{2}--/.test(entry.id)) return "bad id";
  if (typeof entry.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) return "bad date";
  if (!Array.isArray(entry.rows)) return "rows is not an array";
  if (!entry.rows.every((row) => Array.isArray(row) && row.every((cell) => typeof cell === "string"))) {
    return "rows contain non-string cells";
  }
  return null;
}

async function writeAtomic(target, payload) {
  await mkdir(path.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  await writeFileSafe(tmp, payload);
  try {
    await rename(tmp, target);
  } catch (error) {
    await rm(tmp, { force: true });
    throw error;
  }
}

async function writeFileSafe(file, payload) {
  const { open } = await import("node:fs/promises");
  const handle = await open(file, "w");
  try {
    await handle.writeFile(payload, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function main() {
  let bundleStat;
  try {
    bundleStat = await stat(FROM);
  } catch {
    console.error(`Bundle directory not found: ${FROM}`);
    console.error("Run scripts/extract_lyrics.py first, or pass --from <dir>.");
    process.exitCode = 1;
    return;
  }
  if (!bundleStat.isDirectory()) {
    console.error(`Not a directory: ${FROM}`);
    process.exitCode = 1;
    return;
  }

  const files = (await readdir(FROM)).filter((name) => /^\d{4}\.json$/.test(name)).sort();
  if (files.length === 0) {
    console.error(`No <year>.json files inside ${FROM}`);
    process.exitCode = 1;
    return;
  }

  console.log(`Importing from ${FROM}`);
  console.log(`Into            ${LYRICS_DIR}${DRY_RUN ? "  (dry run)" : ""}`);
  console.log("");

  let added = 0;
  let replaced = 0;
  let skipped = 0;
  let invalid = 0;

  for (const name of files) {
    const raw = await readFile(path.join(FROM, name), "utf8");
    let bundle;
    try {
      bundle = JSON.parse(raw);
    } catch (error) {
      console.error(`  ! ${name}: not valid JSON (${error.message}) — skipped`);
      continue;
    }
    const year = Number(name.slice(0, 4));
    const incoming = Array.isArray(bundle.entries) ? bundle.entries : [];

    const target = path.join(LYRICS_DIR, `${year}.json`);
    let existing = [];
    try {
      const parsed = JSON.parse(await readFile(target, "utf8"));
      existing = Array.isArray(parsed.entries) ? parsed.entries : [];
    } catch {
      existing = [];
    }

    const byId = new Map(existing.map((entry) => [entry.id, entry]));
    let yearAdded = 0;
    let yearReplaced = 0;
    let yearSkipped = 0;

    for (const entry of incoming) {
      const problem = invalidReason(entry);
      if (problem) {
        invalid += 1;
        console.warn(`  ! ${name}: skipping ${entry?.id ?? "?"} — ${problem}`);
        continue;
      }
      const current = byId.get(entry.id);
      if (!current) {
        byId.set(entry.id, entry);
        yearAdded += 1;
      } else if (FORCE) {
        byId.set(entry.id, entry);
        yearReplaced += 1;
      } else {
        yearSkipped += 1;
      }
    }

    added += yearAdded;
    replaced += yearReplaced;
    skipped += yearSkipped;

    const merged = sortEntries(Array.from(byId.values()));
    console.log(
      `  ${year}: +${yearAdded} added, ${yearReplaced} replaced, ${yearSkipped} kept  → ${merged.length} total`,
    );

    if (!DRY_RUN && (yearAdded > 0 || yearReplaced > 0)) {
      await writeAtomic(target, `${JSON.stringify({ version: 1, year, entries: merged })}\n`);
    }
  }

  // Keep the extraction report next to the data for provenance.
  const report = path.join(FROM, "_import-report.txt");
  if (!DRY_RUN) {
    try {
      await mkdir(DATA_DIR, { recursive: true });
      await copyFile(report, path.join(DATA_DIR, "import-report.txt"));
    } catch {
      // the report is optional
    }
  }

  console.log("");
  console.log(`Done: ${added} added, ${replaced} replaced, ${skipped} kept, ${invalid} invalid.`);
  if (!FORCE) {
    console.log("Existing lyrics were kept. Re-run with --force to overwrite them from the bundle.");
  }
}

await main();
