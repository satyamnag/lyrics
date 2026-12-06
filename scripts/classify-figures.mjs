#!/usr/bin/env node
/**
 * Classify every lyric by the deity / figure / theme it belongs to, using the
 * OpenAI API, and cache the answers so the job is resumable.
 *
 *   node scripts/classify-figures.mjs --dry                 # show the prompt for one lyric, no API call
 *   node scripts/classify-figures.mjs --limit 1             # one real call, to sanity-check
 *   node scripts/classify-figures.mjs --concurrency 6       # the whole archive
 *
 * Results are appended to .figures-cache/raw.jsonl (one line per lyric) and are
 * merged into data/lyrics by scripts/apply-figures.mjs.
 *
 * The model may only answer with ids from src/lib/figures.json, so the filter
 * built on top stays clean and no invented names reach the data.
 */

import { appendFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const DATA_DIR = process.env.LYRICS_DATA_DIR ? path.resolve(process.env.LYRICS_DATA_DIR) : path.join(ROOT, "data");
const LYRICS_DIR = path.join(DATA_DIR, "lyrics");
const TAXONOMY = path.join(ROOT, "src", "lib", "figures.json");
const CACHE_DIR = path.join(ROOT, ".figures-cache");
const OUT = path.join(CACHE_DIR, "raw.jsonl");

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const option = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  const value = index >= 0 ? argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : fallback;
};

const MODEL = option("model", "gpt-4.1-mini");
const CONCURRENCY = Number(option("concurrency", "6"));
const LIMIT = Number(option("limit", "0"));
const ONLY_ID = option("id", "");
const VERIFY_BELOW = Number(option("verify-below", "0"));
const RECHECK_ALIASES = flag("recheck-aliases");
const DRY = flag("dry");
const RETRIES = 5;

// A handful of tabs hold a whole collection (the largest is 170k characters of
// Sri Sri's Mahaprasthanam). Sending that in one shot gives a blurry answer, so
// large tabs are classified from a head slice and marked as truncated.
const FULL_TEXT_LIMIT = 30000;
const HEAD_CHARS = 12000;

const apiKey = (process.env.OPENAI_API_KEY ?? "").trim();
if (!apiKey && !DRY) {
  console.error("OPENAI_API_KEY is not set");
  process.exit(1);
}

/* ------------------------------------------------------------------ taxonomy */
const taxonomy = JSON.parse(await readFile(TAXONOMY, "utf8"));
const figures = taxonomy.figures;
const ids = figures.map((figure) => figure.id);
const idSet = new Set(ids);

/* ------------------------------------------------------------------ lyrics */
async function loadEntries() {
  const names = (await readdir(LYRICS_DIR)).filter((name) => /^\d{4}\.json$/.test(name)).sort();
  const entries = [];
  for (const name of names) {
    const payload = JSON.parse(await readFile(path.join(LYRICS_DIR, name), "utf8"));
    for (const entry of payload.entries) entries.push(entry);
  }
  return entries;
}

function renderText(entry) {
  const lines = [];
  for (const row of entry.rows ?? []) {
    if (row.length === 0) {
      lines.push("");
      continue;
    }
    lines.push(row.map((cell) => String(cell).trim()).filter(Boolean).join(" | "));
  }
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  while (lines.length && lines[0] === "") lines.shift();
  return lines.join("\n");
}

/* -------------------------------------------------------------------- prompt */
const SYSTEM = `You identify what a Telugu song is about: which deity or deities, which saint, composer or historical figure, or which theme.

The song text may contain up to four columns separated by " | ": Telugu original, Telugu, English translation, English transliteration. Read all of it, not just the first lines.

Rules:
- Judge from the CONTENT. The title, the workbook name and the tab name are hints only, never proof.
- "primary" is the single main subject of the song.
- "figures" lists everything the song is clearly addressed to or centrally about (1 to 4 items). Do not include passing mentions.
- A song addressed to a deity that also praises a poet or saint should list both, with the deity as primary.
- Patriotic, social and philosophical songs use the person or theme ids; a song to "the motherland" is "bharata-mata" or "nation", a song praising the Telugu language is "telugu-language".
- If the song addresses "you" as God without naming anyone, use "devotion" unless the text identifies the deity.
- If several deities are invoked as a group (for example the Trinity, or a list of gods), use the ids of the ones actually addressed and keep "devotion" only when no single deity dominates.
- "confidence" is 0 to 1 and must be honest: below 0.6 when the text is genuinely ambiguous.
- "evidence" is a short phrase copied from the text (at most 20 words) that decides the answer.
- You may ONLY use ids from the provided list. If nothing fits, use "other".

Answer with JSON only.`;

function buildAliasMessage(entry, text, previous, aliasHit) {
  const base = buildUserMessage(entry, text);
  return [
    `The title contains "${aliasHit.alias}", which is another name of "${aliasHit.id}" in this archive's`,
    `vocabulary. A previous reading concluded "${previous?.primary ?? "(none)"}".`,
    "",
    "Read the whole song and decide the real subject. If the song is indeed about",
    `"${aliasHit.id}", return that id. If the word is used in some other sense (a place, a river, a`,
    "common noun, a different person), say so and return the id that actually fits.",
    "",
    base,
  ].join("\n");
}

function buildVerifyMessage(entry, text, previous) {
  const base = buildUserMessage(entry, text);
  return [
    "A previous reading of this song concluded:",
    `  primary: ${previous.primary}`,
    `  figures: ${(previous.figures ?? []).join(", ")}`,
    `  because: ${previous.evidence ?? ""}`,
    "",
    "Read the whole song again carefully and either confirm that reading or correct it. Be strict",
    "about which deity or figure the song is actually addressed to: a god named only in a refrain,",
    "or a word that merely looks like a name (a river, a place, a common noun), does not make that god",
    "the subject. If the previous reading is right, return it unchanged with a higher confidence.",
    "",
    base,
  ].join("\n");
}

function buildUserMessage(entry, text) {
  const source = entry.source ? `${entry.source.file} :: tab ${entry.source.sheet}` : "added in the app";
  const truncated = text.length > FULL_TEXT_LIMIT;

  if (truncated) {
    const head = text.slice(0, HEAD_CHARS);
    return [
      `TITLE (Telugu): ${entry.title || "(none)"}`,
      `TITLE (English/transliteration): ${entry.titleEn || "(none)"}`,
      `DATE: ${entry.date}${entry.datePrecision === "day" ? "" : " (date uncertain)"}`,
      `SOURCE: ${source}`,
      "",
      `NOTE: this tab is ${text.length.toLocaleString("en-US")} characters long and probably holds several songs.`,
      `There are no blank-line separators, so the text below is the beginning of the tab. Classify the`,
      `song the title refers to; if the title names someone or something, answer for that.`,
      "",
      "CONTENT (beginning of the tab):",
      head,
    ].join("\n");
  }

  return [
    `TITLE (Telugu): ${entry.title || "(none)"}`,
    `TITLE (English/transliteration): ${entry.titleEn || "(none)"}`,
    `DATE: ${entry.date}${entry.datePrecision === "day" ? "" : " (date uncertain)"}`,
    `SOURCE: ${source}`,
    "",
    "CONTENT:",
    text,
  ].join("\n");
}

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["primary", "figures", "confidence", "evidence"],
  properties: {
    primary: { type: "string", enum: ids },
    figures: {
      type: "array",
      minItems: 1,
      maxItems: 4,
      items: { type: "string", enum: ids },
    },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    evidence: { type: "string" },
  },
};

/* --------------------------------------------------------------------- cache */
async function loadCache() {
  const done = new Map();
  try {
    const raw = await readFile(OUT, "utf8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const record = JSON.parse(trimmed);
        if (record?.id) done.set(record.id, record);
      } catch {
        // a torn last line after a crash: ignore it, the lyric is re-run
      }
    }
  } catch {
    // no cache yet
  }
  return done;
}

/* ----------------------------------------------------------------------- api */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function classify(entry, text, previous = null, aliasHit = null) {
  const body = {
    model: MODEL,
    messages: [
      { role: "system", content: SYSTEM },
      {
        role: "user",
        content: aliasHit
          ? buildAliasMessage(entry, text, previous, aliasHit)
          : previous
            ? buildVerifyMessage(entry, text, previous)
            : buildUserMessage(entry, text),
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "figure_classification", strict: true, schema },
    },
  };
  if (/^gpt-4/.test(MODEL)) body.temperature = 0;

  let attempt = 0;
  for (;;) {
    attempt += 1;
    let response;
    try {
      response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
      });
    } catch (error) {
      if (attempt >= RETRIES) throw new Error(`network: ${error.message}`);
      await sleep(1000 * 2 ** attempt + Math.random() * 500);
      continue;
    }

    const status = response.status;
    const raw = await response.text();

    if (status === 200) {
      const payload = JSON.parse(raw);
      const content = payload.choices?.[0]?.message?.content ?? "";
      let parsed;
      try {
        parsed = JSON.parse(content);
      } catch {
        throw new Error(`model returned non-JSON: ${content.slice(0, 200)}`);
      }
      const primary = idSet.has(parsed.primary) ? parsed.primary : "other";
      const list = Array.from(new Set([primary, ...(parsed.figures ?? []).filter((id) => idSet.has(id))]));
      return {
        primary,
        figures: list.slice(0, 4),
        confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
        evidence: String(parsed.evidence ?? "").slice(0, 300),
        usage: payload.usage ?? null,
      };
    }

    if (status === 401) throw new Error("401 unauthorized - check the API key");
    if (status === 429 || status >= 500) {
      if (attempt >= RETRIES) throw new Error(`status ${status}: ${raw.slice(0, 200)}`);
      const retryAfter = Number(response.headers.get("retry-after"));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1500 * 2 ** attempt;
      await sleep(wait + Math.random() * 500);
      continue;
    }
    throw new Error(`status ${status}: ${raw.slice(0, 300)}`);
  }
}

/* ---------------------------------------------------------------------- main */
const entries = await loadEntries();
const cache = await loadCache();
await mkdir(CACHE_DIR, { recursive: true });

function findAlias(entry) {
  const haystack = `${entry.title ?? ""} ${entry.titleEn ?? ""}`.toLowerCase();
  let best = null;
  for (const figure of figures) {
    for (const alias of figure.aliases ?? []) {
      const needle = alias.toLowerCase();
      if (needle.length < 3) continue;
      if (!haystack.includes(needle)) continue;
      if (!best || needle.length > best.alias.length) best = { id: figure.id, alias };
    }
  }
  return best;
}

let queue;
if (RECHECK_ALIASES) {
  queue = entries.filter((entry) => {
    const hit = findAlias(entry);
    if (!hit) return false;
    const record = cache.get(entry.id);
    return !record || record.primary !== hit.id;
  });
} else if (VERIFY_BELOW > 0) {
  queue = entries.filter((entry) => {
    const record = cache.get(entry.id);
    return record && Number(record.confidence) < VERIFY_BELOW;
  });
} else {
  queue = entries.filter((entry) => !cache.has(entry.id));
}
if (ONLY_ID) queue = entries.filter((entry) => entry.id === ONLY_ID);
if (LIMIT > 0) queue = queue.slice(0, LIMIT);

console.log(`model            : ${MODEL}`);
console.log(`lyrics in archive: ${entries.length}`);
console.log(`already classified: ${cache.size}`);
console.log(`mode             : ${RECHECK_ALIASES ? "recheck titles that name a known alias" : VERIFY_BELOW > 0 ? `verify answers below ${VERIFY_BELOW}` : "classify new lyrics"}`);
console.log(`to classify      : ${queue.length}`);
if (queue.length === 0) process.exit(0);

const texts = queue.map((entry) => renderText(entry));
const totalChars = texts.reduce((sum, text) => sum + text.length, 0);
const oversized = texts.filter((text) => text.length > FULL_TEXT_LIMIT).length;
console.log(`characters to send: ${totalChars.toLocaleString("en-US")} (max ${Math.max(...texts.map((t) => t.length)).toLocaleString("en-US")} in one lyric)`);
console.log(`oversized tabs     : ${oversized} (sent as their first ${HEAD_CHARS.toLocaleString("en-US")} characters, marked truncated)`);
console.log("");

if (DRY) {
  const entry = queue[0];
  console.log("--- SYSTEM ---");
  console.log(SYSTEM);
  console.log("");
  console.log("--- USER (first 1500 chars) ---");
  console.log(buildUserMessage(entry, renderText(entry)).slice(0, 1500));
  console.log("");
  console.log(`--- would call ${MODEL} for ${queue.length} lyrics ---`);
  process.exit(0);
}

let finished = 0;
let failures = 0;
const usage = { prompt: 0, completion: 0, total: 0 };
const startedAt = Date.now();

async function worker() {
  while (queue.length > 0) {
    const entry = queue.shift();
    const text = renderText(entry);
    try {
      const previous = VERIFY_BELOW > 0 || RECHECK_ALIASES ? cache.get(entry.id) : null;
      const aliasHit = RECHECK_ALIASES ? findAlias(entry) : null;
      const result = await classify(entry, text, previous, aliasHit);
      const record = {
        id: entry.id,
        date: entry.date,
        model: MODEL,
        at: new Date().toISOString(),
        chars: text.length,
        truncated: text.length > FULL_TEXT_LIMIT,
        verified: Boolean(previous),
        ...result,
      };
      await appendFile(OUT, `${JSON.stringify(record)}\n`, "utf8");
      if (result.usage) {
        usage.prompt += result.usage.prompt_tokens ?? 0;
        usage.completion += result.usage.completion_tokens ?? 0;
        usage.total += result.usage.total_tokens ?? 0;
      }
      finished += 1;
      if (finished % 25 === 0 || finished === 1) {
        const rate = (finished / ((Date.now() - startedAt) / 1000)).toFixed(2);
        console.log(
          `  [${finished}/${finished + queue.length + failures}] ${entry.id} -> ${result.primary} (${result.figures.join(", ")}) ${rate}/s`,
        );
      }
    } catch (error) {
      failures += 1;
      console.error(`  ! ${entry.id}: ${error.message}`);
      if (String(error.message).startsWith("401")) process.exit(2);
    }
  }
}

await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker()));

const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
console.log("");
console.log(`classified : ${finished}`);
console.log(`failures   : ${failures}`);
console.log(`time       : ${seconds}s`);
console.log(`tokens     : prompt ${usage.prompt.toLocaleString("en-US")} | completion ${usage.completion.toLocaleString("en-US")} | total ${usage.total.toLocaleString("en-US")}`);
await writeFile(
  path.join(CACHE_DIR, "last-run.json"),
  `${JSON.stringify({ model: MODEL, finished, failures, seconds: Number(seconds), usage, at: new Date().toISOString() }, null, 1)}\n`,
  "utf8",
);
