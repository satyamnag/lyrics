"""
Extract lyrics from <root>\\<year>\\<Month>[ (1)].xlsx workbooks into the
per-year JSON files used by the lyrics-web app.

Safety:
  * Source workbooks are opened read-only (`read_only=True`) and never written.
  * Only the 23 year folders and the 24 workbook names listed below are read.
  * "OtherYears.xlsx" and every other file is ignored.

Usage:
  python scripts/extract_lyrics.py [--root DIR] [--out DIR]

Defaults: --root is $LYRICS_SOURCE_DIR or the parent of this project, --out is
.import-bundle inside the project. Then run `npm run import` to load it.

Output: <outdir>/<year>.json with shape
  { "version": 1, "year": <int>, "entries": [ <LyricRecord>, ... ] }
"""
import os
import re
import sys
import json
import hashlib
import calendar
import datetime
import zipfile
import xml.etree.ElementTree as ET
from collections import Counter

import openpyxl


def cli_option(name, fallback):
    argv = sys.argv[1:]
    if name in argv:
        index = argv.index(name)
        if index + 1 < len(argv) and not argv[index + 1].startswith("--"):
            return argv[index + 1]
    return fallback


HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.dirname(HERE)

ROOT = cli_option("--root", os.environ.get("LYRICS_SOURCE_DIR", os.path.dirname(PROJECT)))
YEARS = [1953, 2002, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015,
         2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

OUT = cli_option("--out", os.path.join(PROJECT, ".import-bundle"))
NOW = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")

# ------------------------------------------------------------- sheet name -> date
FULL_DATE_RE = re.compile(
    r"^(\d{1,2})\s*([A-Za-z]{0,2})\s*[-./\u2013\u2014]\s*(\d{1,2})\s*[-./\u2013\u2014]\s*(\d{2,4})\s*([A-Za-z]{0,2})$"
)
DAY_RE = re.compile(r"^(\d{1,2})\s*([A-Za-z]{0,2})$")
DAY_PAREN_RE = re.compile(r"^(\d{1,2})\s*[\(\[]\s*(\d+)\s*[\)\]]\s*$")


def parse_sheet_name(name, folder_year, file_month):
    raw = (name or "").strip()

    m = FULL_DATE_RE.match(raw)
    if m:
        day = int(m.group(1))
        month = int(m.group(3))
        year = int(m.group(4))
        if year < 100:
            year += 2000
        variant = (m.group(2) or m.group(5) or "").upper()
        if 1 <= day <= 31 and 1 <= month <= 12:
            note = ""
            if month != file_month or year != folder_year:
                note = (f"tab name is {day:02d}-{month:02d}-{year}, but this tab lives in "
                        f"{folder_year}/{MONTHS[file_month - 1]}.xlsx")
            return dict(day=day, month=month, year=year, variant=variant,
                        precision="day", note=note)
        return dict(day=None, month=file_month, year=folder_year, variant=variant,
                    precision="unknown", note=f"tab name {raw!r} could not be read as a date")

    m = DAY_PAREN_RE.match(raw)
    if m:
        day = int(m.group(1))
        if 1 <= day <= 31:
            return dict(day=day, month=file_month, year=folder_year,
                        variant="P" + m.group(2), precision="day", note="")
        return dict(day=None, month=file_month, year=folder_year, variant="",
                    precision="unknown", note=f"tab name {raw!r}")

    m = DAY_RE.match(raw)
    if m:
        day = int(m.group(1))
        if 1 <= day <= 31:
            return dict(day=day, month=file_month, year=folder_year,
                        variant=(m.group(2) or "").upper(), precision="day", note="")
        return dict(day=None, month=file_month, year=folder_year, variant="",
                    precision="unknown", note=f"tab name {raw!r} is not a day of the month")

    return dict(day=None, month=file_month, year=folder_year, variant="",
                precision="unknown",
                note=f"tab name {raw!r} has no date; stored under {folder_year}-{file_month:02d}")


# ------------------------------------------------------------------- cell / rows
HEADER_TOKENS = {
    "original", "telugu", "eng (translation)", "eng (transliteration)",
    "english", "translation", "transliteration",
}


def cell_to_text(v):
    if v is None:
        return ""
    if isinstance(v, str):
        return v.replace("\r\n", "\n").replace("\r", "\n").rstrip()
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, datetime.datetime):
        return v.strftime("%Y-%m-%d")
    if isinstance(v, datetime.date):
        return v.strftime("%Y-%m-%d")
    if isinstance(v, datetime.time):
        return v.strftime("%H:%M:%S")
    if isinstance(v, float):
        return str(int(v)) if v.is_integer() else repr(v)
    return str(v)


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
    vals = [c.strip().lower() for c in cells if c.strip()]
    return len(vals) >= 2 and all(v in HEADER_TOKENS for v in vals)


# ---------------------------------------------------------------------- metadata
# "పాట" / "Pata" / "Paata" / "Song" prefix of a title line.
TITLE_RE = re.compile("^\\s*(?:\u0c2a\u0c3e\u0c1f|Pata|Paata|Song)\\s*[:.\\-\u2013\u2014]?\\s*", re.I)

# Section labels that commonly start a sheet but are not titles.
MARKER_TOKENS = (
    "\u0c2a\u0c32\u0c4d\u0c32\u0c35\u0c3f",                        # pallavi
    "\u0c05\u0c28\u0c41\u0c2a\u0c32\u0c4d\u0c32\u0c35\u0c3f",      # anupallavi
    "\u0c1a\u0c30\u0c23\u0c02",                                    # charanam
    "\u0c1a\u0c30\u0c23\u0c2e\u0c41",                              # charanamu
    "\u0c1a\u0c30\u0c23\u0c3e\u0c32\u0c41",                        # charanalu
    "\u0c2a\u0c26\u0c4d\u0c2f\u0c02",                              # padyam
    "\u0c2a\u0c4d\u0c30\u0c3e\u0c30\u0c4d\u0c27\u0c28",            # prardhana
    "\u0c30\u0c3e\u0c17\u0c02",                                    # ragam
    "\u0c38\u0c02\u0c17\u0c40\u0c24\u0c02",                        # sangeetam
    "\u0c17\u0c3e\u0c28\u0c02",                                    # ganam
    "\u0c24\u0c47\u0c26\u0c3f",                                    # thedi (date)
    "\u0c17\u0c40\u0c24 \u0c30\u0c1a\u0c28",                       # geeta rachana
    "pallavi", "anupallavi", "charanam", "charana", "charanams", "charanamu",
    "repeat pallavi", "prayer", "ragam", "raga", "music", "vocals", "song",
    "pata", "paata", "geetha rachana", "geeta rachana", "lyrics", "date",
    "original", "telugu", "english", "translation", "transliteration",
    "chorus", "verse", "refrain", "saranam", "meaning",
)
BRACKET_RE = re.compile("[\\[\\]{}()<>|.,;:!\\-\u2013\u2014\"'\u201c\u201d\u2018\u2019*#]+")
LEADING_NUMBER_RE = re.compile(r"^\d+\s*[).]?\s*")


def is_marker_line(text):
    t = BRACKET_RE.sub(" ", text).strip().lower()
    t = LEADING_NUMBER_RE.sub("", t).strip()
    if not t:
        return True
    if t.isdigit():
        return True
    compact = re.sub(r"\s+", " ", t)
    for token in MARKER_TOKENS:
        if compact == token or compact.startswith(token):
            return True
    return False


def derive_title(rows, sheet_name):
    # 1. a "పాట:" / "Song:" / "Pata:" line
    for cells in rows:
        if not cells or is_header_row(cells):
            continue
        first = cells[0].strip()
        if not first or is_marker_line(first):
            continue
        m = TITLE_RE.match(first)
        if m and first[m.end():].strip():
            return first[m.end():].strip().strip(",.").strip()
    # 2. the leftmost non-empty cell of the first row that is not a section label
    for cells in rows:
        if is_header_row(cells):
            continue
        first = next((c.strip() for c in cells if c.strip()), "")
        if first and not is_marker_line(first):
            return first[:160]
    # 3. anything at all
    for cells in rows:
        for c in cells:
            c = c.strip()
            if c:
                return c[:160]
    return "(untitled - " + sheet_name + ")"


def derive_title_en(rows):
    for cells in rows:
        for c in cells:
            c = c.strip()
            if re.match(r"^\s*(?:Song|Pata|Paata)\s*:", c, re.I):
                val = re.sub(r"^\s*(?:Song|Pata|Paata)\s*:\s*", "", c, flags=re.I).strip()
                if val:
                    return val
    return ""


def content_hash(rows):
    h = hashlib.sha256()
    for cells in rows:
        h.update(("\x1f".join(cells) + "\x1e").encode("utf-8"))
    return h.hexdigest()


def slug(text, fallback="A"):
    cleaned = re.sub(r"[^A-Za-z0-9]+", "", text or "")
    return cleaned.upper() or fallback


# ------------------------------------------------- per-sheet embedded image count
REL_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
PKG_REL_NS = "{http://schemas.openxmlformats.org/package/2006/relationships}"


def image_counts_by_sheet(path):
    """Map sheet name -> number of embedded images (sheet -> drawing -> image)."""
    counts = {}
    try:
        with zipfile.ZipFile(path) as z:
            names = set(z.namelist())
            if "xl/workbook.xml" not in names or "xl/_rels/workbook.xml.rels" not in names:
                return counts
            wb_root = ET.fromstring(z.read("xl/workbook.xml"))
            rels_root = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
            rel_target = {}
            for rel in rels_root.findall(PKG_REL_NS + "Relationship"):
                rel_target[rel.get("Id")] = rel.get("Target")
            for sheet in wb_root.iter():
                if not sheet.tag.endswith("}sheet"):
                    continue
                name = sheet.get("name")
                rid = sheet.get(REL_NS + "id")
                target = rel_target.get(rid)
                if not target:
                    continue
                target = target.lstrip("/")
                if not target.startswith("xl/"):
                    target = "xl/" + target
                sheet_rels = os.path.dirname(target) + "/_rels/" + os.path.basename(target) + ".rels"
                if sheet_rels not in names:
                    counts[name] = 0
                    continue
                rr = ET.fromstring(z.read(sheet_rels))
                n = 0
                for rel in rr.findall(PKG_REL_NS + "Relationship"):
                    rel_type = rel.get("Type") or ""
                    if rel_type.endswith("/image"):
                        n += 1
                    elif rel_type.endswith("/drawing"):
                        drawing = (rel.get("Target") or "").lstrip("/")
                        if not drawing.startswith("xl/"):
                            drawing = os.path.normpath("xl/drawings/" + drawing).replace("\\", "/")
                        drawing_rels = (os.path.dirname(drawing) + "/_rels/"
                                        + os.path.basename(drawing) + ".rels")
                        if drawing_rels in names:
                            dr = ET.fromstring(z.read(drawing_rels))
                            n += sum(1 for d in dr.findall(PKG_REL_NS + "Relationship")
                                     if (d.get("Type") or "").endswith("/image"))
                counts[name] = n
    except Exception as exc:                                   # pragma: no cover
        print("  ! could not read images for %s: %s" % (path, exc))
    return counts


# -------------------------------------------------------------------------- main
report = []
by_year = {}
seen_ids = {}
wb_count = sheet_count = dup_count = 0


def open_workbooks():
    for year in YEARS:
        folder = os.path.join(ROOT, str(year))
        if not os.path.isdir(folder):
            report.append("MISSING YEAR FOLDER: " + folder)
            continue
        for month_idx, month in enumerate(MONTHS, start=1):
            for fname in (month + ".xlsx", month + " (1).xlsx"):
                fpath = os.path.join(folder, fname)
                if os.path.isfile(fpath):
                    yield year, month_idx, month, fname, fpath


os.makedirs(OUT, exist_ok=True)

for year, month_idx, month, fname, fpath in open_workbooks():
    wb_count += 1
    try:
        wb = openpyxl.load_workbook(fpath, read_only=True, data_only=True)
    except Exception as exc:
        report.append("FAILED TO OPEN %s: %s" % (fpath, exc))
        continue
    images = image_counts_by_sheet(fpath)
    try:
        for sheet_index, sheet_name in enumerate(wb.sheetnames):
            sheet_count += 1
            try:
                rows = normalise_rows(wb[sheet_name])
            except Exception as exc:
                report.append("FAILED SHEET %s :: %r: %s" % (fpath, sheet_name, exc))
                continue

            if not any(c.strip() for cells in rows for c in cells):
                report.append("EMPTY SHEET skipped: %s :: %r" % (fpath, sheet_name))
                continue

            info = parse_sheet_name(sheet_name, year, month_idx)
            if info["note"]:
                report.append("NOTE %s/%s :: %r -> %s" % (year, fname, sheet_name, info["note"]))

            day = info["day"]
            if day:
                last = calendar.monthrange(info["year"], info["month"])[1]
                if day > last:
                    report.append(
                        "CLAMPED %s/%s :: %r -> tab says day %d but %02d/%d has %d days; stored on day %d"
                        % (year, fname, sheet_name, day, info["month"], info["year"], last, last)
                    )
                    note = ("tab is named %d but that month has only %d days, "
                            "so it is stored on the last day of the month" % (day, last))
                    if info["note"]:
                        note = note + "; " + info["note"]
                    info["note"] = note
                    day = last

            date = "%04d-%02d-%02d" % (info["year"], info["month"], day or 1)
            variant = info["variant"] or "A"

            base = date + "--" + slug(variant)
            n = seen_ids.get(base, 0) + 1
            seen_ids[base] = n
            ident = base if n == 1 else base + "--" + str(n)

            columns = max(len(c) for c in rows) if rows else 1
            entry = {
                "id": ident,
                "date": date,
                "year": info["year"],
                "month": info["month"],
                "day": info["day"],
                "datePrecision": info["precision"],
                "dateNote": info["note"],
                "variant": variant,
                "title": derive_title(rows, sheet_name),
                "titleEn": derive_title_en(rows),
                "columns": max(1, columns),
                "rows": rows,
                "order": sheet_index,
                "origin": "import",
                "source": {
                    "folder": str(year),
                    "file": fname,
                    "sheet": sheet_name,
                    "sheetIndex": sheet_index,
                },
                "attachments": {"images": int(images.get(sheet_name, 0))},
                "contentHash": content_hash(rows),
                "createdAt": NOW,
                "updatedAt": NOW,
                "rev": 1,
            }
            by_year.setdefault(info["year"], []).append(entry)
    finally:
        wb.close()

# --------------------------------------------------- drop duplicate sheet copies
deduped_by_year = {}
for year in by_year:
    entries = by_year[year]
    seen = {}
    kept = []
    for e in entries:
        key = (e["date"], e["contentHash"])
        if key in seen:
            first = seen[key]
            first.setdefault("alsoIn", []).append(
                e["source"]["folder"] + "/" + e["source"]["file"] + " :: " + e["source"]["sheet"]
            )
            dup_count += 1
            continue
        seen[key] = e
        kept.append(e)
    kept.sort(key=lambda e: (e["date"], e["order"], e["id"]))
    deduped_by_year[year] = kept

# ---------------------------------------------------------------------- persist
written = 0
widths = Counter()
for year in sorted(deduped_by_year):
    entries = deduped_by_year[year]
    for e in entries:
        e.pop("contentHash", None)
        widths[min(e["columns"], 6)] += 1
    payload = {"version": 1, "year": year, "entries": entries}
    dst = os.path.join(OUT, str(year) + ".json")
    tmp = dst + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write("\n")
    os.replace(tmp, dst)
    written += len(entries)

total_rows = sum(len(e["rows"]) for y in deduped_by_year.values() for e in y)
total_images = sum(e["attachments"]["images"] for y in deduped_by_year.values() for e in y)
unknown_dates = sum(1 for y in deduped_by_year.values() for e in y if e["datePrecision"] != "day")

head = [
    "=" * 72,
    "workbooks read         : %d" % wb_count,
    "sheets read            : %d" % sheet_count,
    "duplicate sheets       : %d" % dup_count,
    "lyrics written         : %d" % written,
    "lyrics with no tab date: %d" % unknown_dates,
    "total rows             : %d" % total_rows,
    "embedded images        : %d (decorative artwork, not lyrics)" % total_images,
    "column widths (capped) : %s" % dict(sorted(widths.items())),
    "=" * 72,
]
with open(os.path.join(OUT, "_import-report.txt"), "w", encoding="utf-8") as fh:
    fh.write("\n".join(head + report) + "\n")

print("\n".join(head))
