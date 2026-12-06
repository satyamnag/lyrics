# Lyrics Calendar

A date-wise web archive of the Telugu lyrics written by **Dr. Ramakanta Rao Chakalakonda**.
It was built from the original monthly spreadsheets (one workbook per month, one tab per date)
and lets anyone browse a calendar, read a lyric, copy it, edit it, and add new lyrics date by date.

- **Calendar** — every month of every archived year, with a badge on each day that holds lyrics
- **Day view** — everything written on one date
- **Lyric view** — the full sheet exactly as it was laid out, plus copy / download / edit / delete
- **Editor** — add or change a lyric row by row, with a live preview and a paragraph-break row
- **Search** — case-insensitive search across Telugu, transliteration and English
- **Archive** — year and month index with counts
- **Figures** — every lyric classified by the deity, saint, person or theme it is about, filterable
- **JSON API** — read (and write) the whole archive programmatically

Stack: Next.js 16 (App Router, Cache Components, partial prerendering), React 19, TypeScript,
Tailwind CSS v4. No database — the archive is plain JSON files in `data/`, so it can be read,
diffed and backed up by hand.

## Live

| | |
| --- | --- |
| **http://13.204.171.148/** | The archive itself — AWS EC2, writable, backed up daily. **This is the address to use and share.** Adding, editing and deleting lyrics works here (an edit key is required). |
| Vercel deployment | A read-only mirror built from this repository, kept for an always-available copy of the last publish. |

Editing on the EC2 copy needs its edit key; see [`docs/deploy-ec2.md`](docs/deploy-ec2.md) for
access, the update procedure, backups and teardown.

## Screens

| Calendar | Lyric |
| --- | --- |
| ![Calendar](docs/screenshots/calendar.png) | ![Lyric](docs/screenshots/lyric.png) |

| Editor | Calendar on a phone |
| --- | --- |
| ![Editor](docs/screenshots/editor.png) | ![Mobile](docs/screenshots/calendar-mobile.png) |

---

## Quick start

```bash
npm install
npm run dev            # http://localhost:3000
```

Production:

```bash
npm run build
npm start
```

The repository already contains the imported archive (`data/lyrics/*.json`, 3,168 lyrics across
26 years plus an undated collection), so it works as soon as it is installed.

---

## Where the data lives

```
data/
  lyrics/
    1953.json … 2026.json     one JSON document per year
  import-report.txt           what the import did, including anything it flagged
  history/                    created on the first edit: a snapshot per change
```

A year file looks like this:

```jsonc
{
  "version": 1,
  "year": 2026,
  "entries": [
    {
      "id": "2026-01-05--A",       // also the URL segment: /lyrics/2026-01-05--A
      "date": "2026-01-05",
      "day": 5,
      "datePrecision": "day",      // or "unknown" when the tab had no date
      "variant": "A",              // A, B, C… when a day holds several lyrics
      "title": "నమో సప్త గిరి శ్రీకర శ్రీధర",
      "titleEn": "namo sapta giri Sriikara shriidhara",
      "columns": 3,
      "rows": [["పాట: …", "Pata: …", "Song: …"], [], ["రాగం:", "Ragam:", "Raga:"]],
      "origin": "import",           // or "user" for lyrics written in the app
      "source": { "folder": "2026", "file": "Jan.xlsx", "sheet": "05A-01-2026", "sheetIndex": 3 },
      "rev": 1,
      "createdAt": "…",
      "updatedAt": "…"
    }
  ]
}
```

`rows` is the single source of truth: one array per spreadsheet row, one string per cell.
A row of `[]` is a paragraph break. Nothing is normalised away, so a lyric always looks the way
it did in its sheet, including the transliteration and English columns.

`id` is `date--label`, and it changes when the date or the label changes, so ids stay readable.
`rev` is bumped on every save and is used to stop one tab silently overwriting another.

---

## Importing from the spreadsheets

The monthly archive is read from the year folders (`1953, 2002, 2006 … 2026`), only from
`Jan.xlsx` … `Dec.xlsx` and `Jan (1).xlsx` … `Dec (1).xlsx`. Twelve more workbooks are imported
separately by `scripts/extract_extra.py`: the ten `<year>/OtherYears.xlsx`, `Ganesh Songs - Date not
known.xlsx` and `Govinda Namalu.xlsx`.

```bash
# 1. read the workbooks into an intermediate bundle (needs Python + openpyxl)
npm run extract -- --root "D:\Lyrics" --out .import-bundle

# 2. merge the bundle into data/lyrics
npm run import -- --from .import-bundle

# optional: replace entries that already exist (the default keeps them)
npm run import -- --from .import-bundle --force
npm run import -- --from .import-bundle --dry-run
```

`--root` defaults to the folder above this project (or `LYRICS_SOURCE_DIR`).
Re-importing never touches lyrics written in the app unless you pass `--force`.

**The source workbooks are only ever opened read-only.** Nothing in the importer writes to the
original `.xlsx` files.

### How the dates were derived

| Tab name | Result |
| --- | --- |
| `05A-01-2026`, `29-10-2025b`, `08A-01-2024A` | exact date + label (`A`, `B`; `(1)` becomes `P1`) |
| `5`, `05`, `07A` | day of the workbook's month, label from the letter |
| `3(1)`, `15(1)` | day of the month, label `(1)` → `P1` |
| `Sheet1`, `Sheet10` | no day: kept, marked `date?`, filed on the 1st of the workbook's month |
| `2011-03-07`, `2012-01-14 (2)` | ISO dates used by the `OtherYears.xlsx` tabs; `(n)` becomes `Pn` |
| `2008-09`, `2013-04` | year and month only: kept on the 1st, marked `date?` |
| `01`, `V01`, `Sheet11` | no date at all: kept in the **undated collection**, never given a date |
| `31` inside a 30-day month | stored on the last day of the month, with a note on the lyric |

46 tabs were exact duplicates of another tab on the same date and were merged; each merged copy is
listed under “Also in” on the lyric page. Eight tabs carried no date whatsoever — they live in the
undated collection (`data/lyrics/9999.json`) and no date is invented for them. One 2026 workbook embeds 36 decorative images — they are
not lyrics, but the lyric pages still mention them so nothing is silently dropped.

Run `npm run extract` after adding new spreadsheets, then `npm run import`.

---

## Editing

Editing is **open by default**: anyone who can reach the site can add a lyric, edit one, or delete
one. That matches the brief; if you would rather lock it down, set an edit key:

```bash
# .env.local
LYRICS_EDIT_TOKEN=some-long-random-string
```

With the variable set, every write (server action *and* HTTP API) requires the key. The
“About the data” page shows a form to unlock the current browser; the key is stored in an
http-only cookie for 30 days.

### What protects the data

- Every write goes through one in-process queue and is written to a temp file, flushed, then
  renamed over the year file — a crash cannot leave a half-written file.
- Before any change, the previous version of the lyric is snapshotted into `data/history/`
  (last 25 per lyric). The lyric page has a **Version history** section with a restore button.
- Deleting a lyric snapshots it first, so it can be brought back from its history.
- `rev` guards against two people saving the same lyric at once: the second save is refused with
  `409` instead of overwriting.
- Reads are validated against each file's `mtime` + size, so editing a JSON file by hand (or by
  another process) is picked up immediately.

To back up, copy `data/` — that is the whole archive.

---

## HTTP API

All responses are JSON with `cache-control: no-store`.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/years` | totals per year and per month |
| GET | `/api/lyrics?year=2026&month=1&day=5` | list; add `full=1` for `rows`, `text=1` for plain text |
| GET | `/api/lyrics/{id}` | one lyric, including `rows` and `text` |
| GET | `/api/export` | the whole archive in one document (`?text=1` adds plain text) |
| POST | `/api/lyrics` | add a lyric |
| PATCH | `/api/lyrics/{id}` | replace the editable fields (`rev` optional but recommended) |
| DELETE | `/api/lyrics/{id}` | delete (snapshotted first) |

```bash
curl "http://localhost:3000/api/lyrics?year=2026&month=1&full=1"

curl -X POST http://localhost:3000/api/lyrics \
  -H "content-type: application/json" \
  -d '{"date":"2026-01-05","title":"నమో","rows":[["పల్లవి"],["నమో సప్త గిరి"]]}'

curl -X PATCH http://localhost:3000/api/lyrics/2026-01-05--C \
  -H "content-type: application/json" \
  -d '{"date":"2026-01-05","title":"నమో","rows":[["…"]]}'
```

Validation limits: 800 rows, 12 columns, 20,000 characters per cell, 400,000 per lyric.
Cells must be strings or numbers. A blank title is filled in from the first real line.

---

## Deities & figures

Every lyric is classified by the deity, saint, person or theme it is really about. The model reads the
whole lyric — Telugu, transliteration and English — and may only answer with an id from
src/lib/figures.json, so the filter never fills up with invented spellings.

- **/figures** lists every subject with how many lyrics have it as their *main subject* and, as
  +N, how many further lyrics merely mention it.
- **/figures/<id>** shows those lyrics; mentions are kept in a separate collapsed list, so a
  Vaishnava song that names Rama in a refrain does not pollute the Rama page.
- The lyric page shows the subject as a chip, plus the confidence and the exact line the answer was
  based on.
- The API accepts ?figure=<id> and ?mode=any (/api/lyrics), and /api/figures returns the
  index.

Re-running it (needs OPENAI_API_KEY):

`ash
npm run figures:classify -- --concurrency 8        # classify new lyrics only (resumable)
npm run figures:classify -- --verify-below 0.9 --model gpt-5.4-mini   # second opinion on unsure ones
npm run figures:apply                              # merge the cache into data/lyrics
`

The cache in .figures-cache/raw.jsonl is append-only and resumable; igures:apply is idempotent
and only ever adds the igures* fields, so dates, rows, ids and history are untouched. It is a
best-effort reading, not a verdict: confidence 0.9+ covers 95% of the archive and the quoted
evidence makes a wrong answer obvious at a glance.


## Deployment notes

The app needs a **long-running Node server with a writable disk** (a VPS, a Raspberry Pi, Docker,
Fly.io, Railway, a home server…), because edits are written to `data/`. Run one process per data
directory.

```bash
npm run build
PORT=3000 npm start
```

Useful knobs:

| Variable | Meaning |
| --- | --- |
| `LYRICS_DATA_DIR` | read/write the archive from another folder (default `./data`) |
| `LYRICS_EDIT_TOKEN` | require this key before any write (default: open editing) |
| `LYRICS_READ_ONLY` | `1` disables every write; `0` forces writes on; unset = auto (see below) |
| `LYRICS_CANONICAL_URL` | address of the writable copy; a read-only deployment links to it |
| `PORT` | port for `next start` |

If you outgrow flat files, the only file to replace is `src/lib/store.ts`: it exposes
`readYear`, `listAllEntries`, `getEntry`, `createEntry`, `updateEntry`, `deleteEntry`,
`listHistory` and `restoreHistory`, and everything else goes through it.

### On Vercel (read-only)

Vercel Functions have a read-only filesystem apart from `/tmp`, and `/tmp` belongs to a single
instance and disappears when it stops — so an archive stored as files cannot be persisted there
([Filesystem support](https://vercel.com/docs/functions/runtimes#file-system-support)). Instead of
letting a save fail with `EROFS`, the app detects Vercel's documented `VERCEL=1` system variable and
switches itself to **read-only**:

- calendar, day view, lyric view, copy, download, search, archive and the read API all work;
- `POST`/`PATCH`/`DELETE` answer `403` with an explanation, and the UI hides Add/Edit/Delete.

`outputFileTracingIncludes` in `next.config.ts` ships `data/**/*.json` with the functions, so the
reads are reliable on a serverless host as well.

Set **`LYRICS_CANONICAL_URL`** on a read-only deployment and every page tells visitors where the
writable copy lives — that is how the Vercel mirror points people at the host that can edit.

If you need editing on Vercel, the storage layer has to move to durable storage (for example
[Vercel Blob](https://vercel.com/docs/vercel-blob) or Postgres) — `src/lib/store.ts` is the single
seam for that change. The alternative, with no code change at all, is to host the app where a disk
exists and keep Vercel for a read-only mirror.

Deploying from the CLI:

```bash
npx vercel deploy --prod --yes --token "$VERCEL_TOKEN"   # needs an access token
npx vercel deploy --temporary                            # no credentials; claim the URL to keep it
```

#### Deployment status

The read-only mode was verified on a production build (`LYRICS_READ_ONLY=1` and `VERCEL=1`):
every page and every read works, all writes answer `403`, and the archive files are untouched.

A **writable** copy runs on AWS EC2 (Ubuntu 24.04, `lyrics.service` + nginx + daily backups) at
<http://13.204.171.148/> — that is where lyrics are added and edited; see
[`docs/deploy-ec2.md`](docs/deploy-ec2.md) for access, updates, backups and teardown.

The Vercel CLI route was **not** completed from this machine. `vercel deploy --temporary`
(CLI 68.6.0, Next.js 16.5.0) failed three times, always in Vercel's packaging step:

```
Error: ENOENT: no such file or directory, stat
'/vercel/path0/.vercel/output/functions/_global-error.segments/__PAGE__.segment.rsc.func'
```

That file *is* produced by `vercel build` locally, so the failure is in the upload/packaging path,
not in the application. A subsequent attempt was refused with *"Temporary deployments aren't
available for this attempt"*. A normal deployment from the Vercel dashboard (Git integration,
remote build) takes a different path and has not been tested here — if it reproduces, it is a
Next 16.5 / Vercel packaging issue to report upstream. Until it is resolved, host the app where a
disk exists; that setup is fully verified.

---

## Project layout

```
src/
  app/
    page.tsx                    calendar (month grid)
    day/[date]/page.tsx         everything written on a date
    lyrics/[id]/page.tsx        one lyric: table, copy, details, history
    lyrics/[id]/edit/page.tsx   editor
    new/page.tsx                add a lyric
    search/page.tsx             search
    archive/page.tsx            year / month index
    about/page.tsx              where the data comes from
    actions.ts                  server actions (create, update, delete, restore, unlock)
    api/…                       JSON API
  components/                   calendar, tables, copy panel, editor, history, nav
  lib/
    store.ts                    the JSON file store (atomic writes, history, cache)
    data.ts                     read helpers used by pages (kept out of the shell)
    validate.ts                 input validation for every write path
    text.ts                     text/copy/table helpers
    dates.ts                    timezone-independent date helpers
    auth.ts                     optional edit key
scripts/
  extract_lyrics.py             read the .xlsx workbooks (read-only) → .import-bundle/
  import-lyrics.mjs             merge a bundle into data/lyrics
data/                           the archive itself
```

Pages read through `src/lib/data.ts`, which starts with `await io()`. With Cache Components enabled
that keeps the archive out of the prerendered HTML shell, so a lyric shows the current state of
`data/` immediately after an edit, without any cache invalidation to get wrong.

---

## Checks

```bash
npm run typecheck     # tsc --noEmit
npm run lint          # eslint
npm run build         # production build
```

The archive was verified end to end against a running production build: 52 HTTP checks (pages, API,
create → read → update → conflict → move → delete, validation) and 28 browser checks in Edge
(add a lyric, copy to the clipboard, edit, restore a version, search, delete, no console errors).

### Known behaviours

- Dynamic routes stream, so an unknown lyric or a malformed date returns HTTP `200` with the
  not-found page and a `noindex` tag (that is how Next.js streams partial prerenders). Unknown
  top-level paths still return a real `404`.
- 14 tabs carried no date. They are kept and marked `date?` rather than guessed at.
- Two tabs were labelled “31” in a 30-day month; they sit on the last day with a note.
- The original spreadsheets are never modified by this project.
