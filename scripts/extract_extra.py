"""
Import the twelve workbooks that are NOT part of the monthly archive:

  <year>/OtherYears.xlsx  (2014-2023)      tab names are ISO dates: 2011-03-07, 2012-01-14 (2)
  Ganesh Songs - Date not known.xlsx       tab names are 01, 02, 04, 09, 10, Sheet11, Sheet12
  Govinda Namalu.xlsx                      one tab, V01

Rules:
  * A tab named YYYY-MM-DD[(n)]  -> that exact date; (n) becomes the label Pn.
  * A tab named YYYY-MM[(n)]     -> the month is known, the day is not: stored on the 1st with
                                    datePrecision "unknown" and a note.
  * Any other tab name           -> no date at all. Stored under the undated collection year 9999
                                    with datePrecision "unknown" and a note naming the workbook
                                    and tab. No date is invented.
  * Ids never collide with what is already in data/lyrics: a free label (A, B, …) is chosen per
    date, then a numeric suffix as a last resort.
  * Rows/text are extracted exactly like scripts/extract_lyrics.py (same helpers, kept in sync).

Usage: python scripts/extract_extra.py [--out DIR]
"""
import calendar
import datetime
import hashlib
import json
import os
import re
import sys

import openpyxl

ROOT = r"D:\Lyrics"
PROJECT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(PROJECT, "data", "lyrics")

FILES = [
    (r"D:\Lyrics\2014\OtherYears.xlsx", "2014", "OtherYears.xlsx"),
    (r"D:\Lyrics\2015\OtherYears.xlsx", "2015", "OtherYears.xlsx"),
    (r"D:\Lyrics\2016\OtherYears.xlsx", "2016", "OtherYears.xlsx"),
    (r"D:\Lyrics\2017\OtherYears.xlsx", "2017", "OtherYears.xlsx"),
    (r"D:\Lyrics\2018\OtherYears.xlsx", "2018", "OtherYears.xlsx"),
    (r"D:\Lyrics\2019\OtherYears.xlsx", "2019", "OtherYears.xlsx"),
    (r"D:\Lyrics\2020\OtherYears.xlsx", "2020", "OtherYears.xlsx"),
    (r"D:\Lyrics\2021\OtherYears.xlsx", "2021", "OtherYears.xlsx"),
    (r"D:\Lyrics\2022\OtherYears.xlsx", "2022", "OtherYears.xlsx"),
    (r"D:\Lyrics\2023\OtherYears.xlsx", "2023", "OtherYears.xlsx"),
    (r"D:\Lyrics\Ganesh Songs - Date not known.xlsx", "", "Ganesh Songs - Date not known.xlsx"),
    (r"D:\Lyrics\Govinda Namalu.xlsx", "", "Govinda Namalu.xlsx"),
]

UNDATED_YEAR = 9999
NOW = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")

OUT = os.path.join(PROJECT, ".import-bundle-extra")
argv = sys.argv[1:]
if "--out" in argv and argv.index("--out") + 1 < len(argv):
    OUT = argv[argv.index("--out") + 1]

ISO_FULL = re.compile(r"^(\d{4})-(\d{1,2})-(\d{1,2})\s*(?:[\(\[]\s*(\d+)\s*[\)\]])?$")
ISO_MONTH = re.compile(r"^(\d{4})-(\d{1,2})\s*(?:[\(\[]\s*(\d+)\s*[\)\]])?$")

# ------------------------------------------------------------------ helpers
# These are the same rules as scripts/extract_lyrics.py; keep them in sync.
HEADER_TOKENS = {
    "original", "telugu", "eng (translation)", "eng (transliteration)",
    "english", "translation", "transliteration",
}
TITLE_RE = re.compile("^\\s*(?:\u0c2a\u0c3e\u0c1f|Pata|Paata|Song)\\s*[:.\\-\u2013\u2014]?\\s*", re.I)
MARKER_TOKENS = (
    "\u0c2a\u0c32\u0c4d\u0c32\u0c35\u0c3f",
    "\u0c05\u0c28\u0c41\u0c2a\u0c32\u0c4d\u0c32\u0c35\u0c3f",
    "\u0c1a\u0c30\u0c23\u0c02",
    "\u0c1a\u0c30\u0c23\u0c2e\u0c41",
    "\u0c1a\u0c30\u0c23\u0c3e\u0c32\u0c41",
    "\u0c2a\u0c26\u0c4d\u0c2f\u0c02",
    "\u0c2a\u0c4d\u0c30\u0c3e\u0c30\u0c4d\u0c27\u0c28",
    "\u0c30\u0c3e\u0c17\u0c02",
    "\u0c38\u0c02\u0c17\u0c40\u0c24\u0c02",
    "\u0c17\u0c3e\u0c28\u0c02",
    "\u0c24\u0c47\u0c26\u0c3f",
    "\u0c17\u0c40\u0c24 \u0c30\u0c1a\u0c28",
    "pallavi", "anupallavi", "charanam", "charana", "charanams", "charanamu",
    "repeat pallavi", "prayer", "ragam", "raga", "music", "vocals", "song",
    "pata", "paata", "geetha rachana", "geeta rachana", "lyrics", "date",
    "original", "telugu", "english", "translation", "transliteration",
    "chorus", "verse", "refrain", "saranam", "meaning",
    "invocation", "opening", "closing", "conclusion", "prelude", "interlude",
)
BRACKET_RE = re.compile("[\\[\\]{}()<>|.,;:!\\-\u2013\u2014\"'\u201c\u201d\u2018\u2019*#]+")
LEADING_NUMBER_RE = re.compile(r"^\d+\s*[).]?\s*")


def cell_to_text(value):
    if value is None:
        return ""
    if isinstance(value, str):
        return value.replace("\r\n", "\n").replace("\r", "\n").rstrip()
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, datetime.datetime):
        return value.strftime("%Y-%m-%d")
    if isinstance(value, datetime.date):
        return value.strftime("%Y-%m-%d")
    if isinstance(value, datetime.time):
        return value.strftime("%H:%M:%S")
    if isinstance(value, float):
        return str(int(value)) if value.is_integer() else repr(value)
    return str(value)


def normalise_rows(ws):
    raw = []
    for row in ws.iter_rows(values_only=True):
        cells = [cell_to_text(c) for c in row]
        while cells and cells[-1].strip() == "":
            cells.pop()
        raw.append(cells)
    while raw and not any(c.strip() for c in raw[0]):
        raw.pop(0)
    while raw and not any(c.strip() for c in raw[-1]):
        raw.pop()
    out = []
    blank_run = 0
    for cells in raw:
        if not any(c.strip() for c in cells):
            blank_run += 1
            continue
        if blank_run:
            out.append([])
            blank_run = 0
        out.append(cells)
    return out


def is_header_row(cells):
    values = [c.strip().lower() for c in cells if c.strip()]
    return len(values) >= 2 and all(v in HEADER_TOKENS for v in values)


def is_marker_line(text):
    t = BRACKET_RE.sub(" ", text).strip().lower()
    t = LEADING_NUMBER_RE.sub("", t).strip()
    if not t or t.isdigit():
        return True
    compact = re.sub(r"\s+", " ", t)
    return any(compact == token or compact.startswith(token) for token in MARKER_TOKENS)


def derive_title(rows, sheet_name):
    for cells in rows:
        if not cells or is_header_row(cells):
            continue
        first = cells[0].strip()
        if not first or is_marker_line(first):
            continue
        match = TITLE_RE.match(first)
        if match and first[match.end():].strip():
            return first[match.end():].strip().strip(",.").strip()
    for cells in rows:
        if is_header_row(cells):
            continue
        first = next((c.strip() for c in cells if c.strip()), "")
        if first and not is_marker_line(first):
            return first[:160]
    for cells in rows:
        for cell in cells:
            if cell.strip():
                return cell.strip()[:160]
    return "(untitled - " + sheet_name + ")"


def derive_title_en(rows):
    for cells in rows:
        for cell in cells:
            text = cell.strip()
            if re.match(r"^\s*(?:Song|Pata|Paata)\s*:", text, re.I):
                value = re.sub(r"^\s*(?:Song|Pata|Paata)\s*:\s*", "", text, flags=re.I).strip()
                if value:
                    return value
    return ""


def content_hash(rows):
    digest = hashlib.sha256()
    for cells in rows:
        digest.update(("\x1f".join(cells) + "\x1e").encode("utf-8"))
    return digest.hexdigest()


def slug(text, fallback="A"):
    cleaned = re.sub(r"[^A-Za-z0-9]+", "", text or "")
    return cleaned.upper() or fallback


# --------------------------------------------------------------- existing ids
def load_existing():
    ids = set()
    variants = {}
    by_hash = {}
    if not os.path.isdir(DATA):
        return ids, variants, by_hash
    for name in os.listdir(DATA):
        if not re.match(r"^\d{4}\.json$", name):
            continue
        with open(os.path.join(DATA, name), encoding="utf-8") as handle:
            payload = json.load(handle)
        for entry in payload.get("entries", []):
            ids.add(entry["id"])
            date = entry["date"]
            variant = entry["id"].split("--")[1] if "--" in entry["id"] else "A"
            variants.setdefault(date, set()).add(variant.split("--")[0])
            digest = content_hash(entry.get("rows", []))
            by_hash.setdefault(digest, []).append(
                (date, entry["id"], entry.get("source") or {})
            )
    return ids, variants, by_hash


def next_label(used, wanted=None):
    if wanted:
        return wanted
    for index in range(26):
        candidate = chr(65 + index)
        if candidate not in used:
            return candidate
    for index in range(1, 100):
        candidate = "X%d" % index
        if candidate not in used:
            return candidate
    raise RuntimeError("no free label left")


# ---------------------------------------------------------------- tab -> date
def parse_tab(name):
    raw = (name or "").strip()

    match = ISO_FULL.match(raw)
    if match:
        year, month, day = int(match.group(1)), int(match.group(2)), int(match.group(3))
        label = "P" + match.group(4) if match.group(4) else ""
        if 1 <= month <= 12 and 1 <= day <= calendar.monthrange(year, month)[1]:
            return dict(year=year, month=month, day=day, precision="day", note="", wanted=label)
        if 1 <= month <= 12:
            last = calendar.monthrange(year, month)[1]
            if day == 0:
                note = ("tab is named %s, which is not a real day of the month; "
                        "stored on the last day of the month and flagged as uncertain" % raw)
            else:
                note = ("tab is named %s but that month has only %d days; "
                        "stored on the last day and flagged as uncertain" % (raw, last))
            return dict(year=year, month=month, day=None, precision="unknown",
                        wanted=label, note=note)

    match = ISO_MONTH.match(raw)
    if match:
        year, month = int(match.group(1)), int(match.group(2))
        label = "P" + match.group(3) if match.group(3) else ""
        if 1 <= month <= 12:
            return dict(year=year, month=month, day=None, precision="unknown", wanted=label,
                        note="tab name %s gives the month but not the day; stored on the 1st" % raw)

    return dict(year=UNDATED_YEAR, month=1, day=None, precision="unknown", wanted="",
                note="no date in the source workbook; filed in the undated collection (tab %r)" % raw)


# ---------------------------------------------------------------------- main
taken_ids, used_variants, existing_by_hash = load_existing()
report = []
entries_by_year = {}
sheet_total = 0
added = 0

for path, folder, filename in FILES:
    if not os.path.isfile(path):
        report.append("MISSING FILE: " + path)
        continue
    workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
    try:
        for index, sheet in enumerate(workbook.sheetnames):
            sheet_total += 1
            rows = normalise_rows(workbook[sheet])
            if not any(c.strip() for cells in rows for c in cells):
                report.append("EMPTY TAB skipped: %s :: %r" % (filename, sheet))
                continue

            info = parse_tab(sheet)
            if info["day"] is None and info["precision"] != "day":
                pass
            day = info["day"]
            if day is None:
                if info["year"] == UNDATED_YEAR:
                    day = 1
                elif "last day" in info["note"]:
                    day = calendar.monthrange(info["year"], info["month"])[1]
                else:
                    day = 1
            date = "%04d-%02d-%02d" % (info["year"], info["month"], day)

            used = used_variants.setdefault(date, set())
            label = next_label(used, info["wanted"] or None)
            candidate = "%s--%s" % (date, slug(label))
            suffix = 2
            while candidate in taken_ids:
                candidate = "%s--%s--%d" % (date, slug(label), suffix)
                suffix += 1
            used.add(slug(label))
            taken_ids.add(candidate)

            digest = content_hash(rows)
            also_in = []
            for other_date, other_id, other_source in existing_by_hash.get(digest, []):
                if other_date != date:
                    where = "%s/%s :: %s" % (other_source.get("folder", ""),
                                             other_source.get("file", ""),
                                             other_source.get("sheet", ""))
                    also_in.append("identical text is also filed at %s (%s)" % (other_date, where))

            entry = {
                "id": candidate,
                "date": date,
                "year": info["year"],
                "month": info["month"],
                "day": info["day"],
                "datePrecision": info["precision"],
                "dateNote": info["note"],
                "variant": slug(label),
                "title": derive_title(rows, sheet),
                "titleEn": derive_title_en(rows),
                "columns": max(1, max(len(c) for c in rows) if rows else 1),
                "rows": rows,
                "order": index,
                "origin": "import",
                "source": {
                    "folder": folder or "root",
                    "file": filename,
                    "sheet": sheet,
                    "sheetIndex": index,
                },
                "attachments": {"images": 0},
                "createdAt": NOW,
                "updatedAt": NOW,
                "rev": 1,
            }
            if also_in:
                entry["alsoIn"] = also_in
            entries_by_year.setdefault(info["year"], []).append(entry)
            added += 1
    finally:
        workbook.close()

os.makedirs(OUT, exist_ok=True)
for year, entries in sorted(entries_by_year.items()):
    entries.sort(key=lambda e: (e["date"], e["order"], e["id"]))
    payload = {"version": 1, "year": year, "entries": entries}
    target = os.path.join(OUT, "%d.json" % year)
    temporary = target + ".tmp"
    with open(temporary, "w", encoding="utf-8", newline="\n") as handle:
        json.dump(payload, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")
    os.replace(temporary, target)

exact = sum(1 for y in entries_by_year.values() for e in y if e["datePrecision"] == "day")
month_only = sum(1 for y in entries_by_year.values() for e in y
                 if e["datePrecision"] != "day" and e["year"] != UNDATED_YEAR)
undated = sum(1 for y in entries_by_year.values() for e in y if e["year"] == UNDATED_YEAR)
duplicated = sum(1 for y in entries_by_year.values() for e in y if e.get("alsoIn"))

head = [
    "=" * 72,
    "workbooks read     : %d" % len(FILES),
    "tabs read          : %d" % sheet_total,
    "lyrics extracted   : %d" % added,
    "  exact date       : %d" % exact,
    "  month, no day    : %d" % month_only,
    "  no date at all   : %d" % undated,
    "also filed at another date: %d" % duplicated,
    "years touched      : %s" % ", ".join(str(y) for y in sorted(entries_by_year)),
    "=" * 72,
]
with open(os.path.join(OUT, "_import-report-extra.txt"), "w", encoding="utf-8") as handle:
    handle.write("\n".join(head + report) + "\n")
print("\n".join(head))
