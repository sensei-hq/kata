#!/usr/bin/env python3
"""Generate staging catalog CSVs from a sample XLSX workbook (DR-29 dev dataset).

Source sheet (Programs.xlsx 'Sheet1' by default) is the flat catalog shape:
Program, Level, Calendar, Tags, Workout, Duration, Week, Day, Sequence.
Output CSVs match database/import/dev/staging/*.csv exactly (natural keys,
no surrogate ids — DR-27). The fixture user id is synthetic and must exist
in auth.users locally (see database/README.md seeding notes).

Personal sheets (Gravity Workout/Nutrition, One Punch Biometrics) are NOT
handled here: with --personal-gravity/--personal-biometrics this script
additionally writes sync-doc JSON payloads to --personal-outdir for local
export/import verification only. Never commit those outputs.
"""
import argparse, csv, json, pathlib, uuid
from datetime import datetime, timezone

FIXTURE_USER = "11111111-1111-4111-8111-111111111111"
TS = "2026-10-15T00:00:00+00:00"
LEVEL_MAP = {"beginner": "beginner", "intermediate": "intermediate",
             "advanced": "advanced", "extreme": "expert"}


def rows_from(path, sheet):
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb[sheet]
    it = ws.iter_rows(values_only=True)
    header = [str(c).strip() if c is not None else "" for c in next(it)]
    out = []
    for r in it:
        if r is None or all(c is None for c in r):
            continue
        out.append({h: ("" if v is None else str(v).strip()) for h, v in zip(header, r) if h})
    wb.close()
    return out


def ival(v, default=0):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return default


def generate_catalog(xlsx, sheet, outdir):
    src = rows_from(xlsx, sheet)
    programs, workouts, calendars, entries = {}, {}, {}, []
    prog_level, prog_maxweek, cal_maxweek, cal_days = {}, {}, {}, {}
    canon = {}  # (program, casefold(workout)) -> first-seen casing
    for r in src:
        pname = r.get("Program", "")
        wname = r.get("Workout", "")
        calname = r.get("Calendar") or "Schedule"
        week, day = ival(r.get("Week"), 1), ival(r.get("Day"), 1)
        if day > 7:  # absolute day-of-program (e.g. 21-day Ultimate calendar)
            week, day = (day - 1) // 7 + 1, (day - 1) % 7 + 1
        seq = max(1, ival(r.get("Sequence"), 1))
        if not pname:
            continue
        if wname:
            wname = canon.setdefault((pname, wname.casefold()), wname)
        prog_level.setdefault(pname, r.get("Level", ""))
        prog_maxweek[pname] = max(prog_maxweek.get(pname, 0), week)
        ckey = (pname, calname)
        cal_maxweek[ckey] = max(cal_maxweek.get(ckey, 0), week)
        cal_days.setdefault(ckey, set()).add(day)
        if wname and (pname, wname) not in workouts:
            dur = ival(r.get("Duration"))
            workouts[(pname, wname)] = {
                "user_id": FIXTURE_USER, "program_name": pname, "name": wname,
                "description": "", "duration": f"{dur} minutes" if dur else "",
                "workout_type": "", "muscle_groups": "[]", "intensity": "",
                "equipment_needed": "[]", "kind": "video", "calories_estimate": "",
                "cooldown": "", "tags": "[]", "catalog_workout_id": "",
                "sort_order": 0, "created_at": TS, "updated_at": TS,
            }
        entries.append({
            "user_id": FIXTURE_USER, "program_name": pname, "calendar_name": calname,
            "week_number": week, "day_of_week": day, "session_number": seq,
            "workout_name": wname, "notes": "",
        })
    # Dedupe entries on their natural key: the source sheet repeats slots
    # (same workout listed 2-3x, sometimes a REST row in the same slot).
    # Winner per slot: most frequent named workout; REST/empty only when
    # the slot has nothing else.
    from collections import Counter
    grouped = {}
    for e in entries:
        k = (e["program_name"], e["calendar_name"], e["week_number"], e["day_of_week"], e["session_number"])
        grouped.setdefault(k, []).append(e)
    deduped = []
    for k, group in grouped.items():
        named = [e["workout_name"] for e in group if e["workout_name"] and e["workout_name"].casefold() != "rest"]
        winner = Counter(named).most_common(1)[0][0] if named else group[0]["workout_name"]
        win = next(e for e in group if e["workout_name"] == winner)
        deduped.append(win)
    if len(deduped) != len(entries):
        print(f"entries deduped: {len(entries)} -> {len(deduped)}")
    entries = deduped
    counters = {}
    for w in workouts.values():
        counters[w["program_name"]] = counters.get(w["program_name"], 0) + 1
        w["sort_order"] = counters[w["program_name"]]
    for pname in prog_level:
        programs[pname] = {
            "user_id": FIXTURE_USER, "name": pname, "description": "",
            "duration_days": prog_maxweek[pname] * 7,
            "difficulty": LEVEL_MAP.get(prog_level[pname].lower(), ""),
            "program_type": "", "source": "commercial", "origin": "",
            "cover_image_url": "", "tags": "[]", "coach": "", "equipment_needed": "[]",
            "catalog_program_id": "", "created_at": TS, "updated_at": TS,
        }
    for (pname, calname), weeks in cal_maxweek.items():
        calendars[(pname, calname)] = {
            "user_id": FIXTURE_USER, "program_name": pname, "name": calname,
            "duration_weeks": weeks, "days_per_week": len(cal_days[(pname, calname)]),
            "origin": "builtin", "created_at": TS, "updated_at": TS,
        }
    out = pathlib.Path(outdir)
    out.mkdir(parents=True, exist_ok=True)
    def save(name, rows, fields):
        rows = sorted(rows, key=lambda r: tuple(str(r[f]) for f in fields))
        with open(out / f"{name}.csv", "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
            w.writeheader(); w.writerows(rows)
        print(name, len(rows))
    save("programs", programs.values(),
         ["user_id", "name", "description", "duration_days", "difficulty", "program_type",
          "source", "origin", "cover_image_url", "tags", "coach", "equipment_needed",
          "catalog_program_id", "created_at", "updated_at"])
    save("workouts", workouts.values(),
         ["user_id", "program_name", "name", "description", "duration", "workout_type",
          "muscle_groups", "intensity", "equipment_needed", "kind", "calories_estimate",
          "cooldown", "tags", "catalog_workout_id", "sort_order", "created_at", "updated_at"])
    save("calendars", calendars.values(),
         ["user_id", "program_name", "name", "duration_weeks", "days_per_week",
          "origin", "created_at", "updated_at"])
    save("calendar_entries", entries,
         ["user_id", "program_name", "calendar_name", "week_number", "day_of_week",
          "session_number", "workout_name", "notes"])
    print("levels:", sorted(set(prog_level.values())))
    print("programs:", len(programs), "workouts:", len(workouts),
          "calendars:", len(calendars), "entries:", len(entries))


def slug(title):
    return "".join(c if c.isalnum() else "-" for c in title.lower()).strip("-")


def epoch_ms(datestr):
    dt = datetime.fromisoformat(datestr.replace(" ", "T")).replace(tzinfo=timezone.utc)
    return int(dt.timestamp() * 1000)


def generate_personal(gravity_xlsx, biometrics_xlsx, outdir):
    """Local-only: sync-doc JSON payloads from personal sheets (synthetic user)."""
    out = pathlib.Path(outdir); out.mkdir(parents=True, exist_ok=True)
    sessions = []
    for r in rows_from(gravity_xlsx, "Workout"):
        if not r.get("Date") or not r.get("Exercise"):
            continue
        ts = epoch_ms(r["Date"][:10])
        sid = str(uuid.uuid5(uuid.NAMESPACE_URL, f"kata-dev-session-{r['Date']}-{r['Exercise']}"))
        sets, reps = ival(r.get("Rounds")), ival(r.get("Reps"))
        sessions.append({
            "id": sid, "userId": FIXTURE_USER, "createdAt": ts, "updatedAt": ts,
            "kind": "activity", "day": r["Date"][:10], "startTs": ts, "endTs": ts,
            "pauses": [], "timezone": "UTC", "elapsedSec": 0,
            "title": r["Exercise"], "status": "completed",
            "exerciseId": slug(r["Exercise"]), "actualSets": sets, "actualReps": reps,
            "plannedSets": sets, "plannedReps": reps,
        })
    weights = []
    if biometrics_xlsx:
        for r in rows_from(biometrics_xlsx, "Biometrics"):
            if not r.get("Date") or not r.get("weight"):
                continue
            ts = epoch_ms(r["Date"][:10])
            wid = str(uuid.uuid5(uuid.NAMESPACE_URL, f"kata-dev-weight-{r['Date']}"))
            weights.append({
                "id": wid, "userId": FIXTURE_USER, "createdAt": ts, "updatedAt": ts,
                "day": r["Date"][:10], "kg": float(r["weight"]),
            })
    now = int(datetime.now(timezone.utc).timestamp() * 1000)
    (out / "sessions.json").write_text(json.dumps(
        {"v": 1, "updatedAt": now, "data": sessions}, indent=1), encoding="utf-8")
    (out / "weights.json").write_text(json.dumps(
        {"v": 1, "updatedAt": now, "data": weights}, indent=1), encoding="utf-8")
    print("personal sessions:", len(sessions), "weights:", len(weights), "->", out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--xlsx", default=str(pathlib.Path("~/Downloads/Programs.xlsx").expanduser()))
    ap.add_argument("--sheet", default="Sheet1")
    ap.add_argument("--outdir", default="database/import/dev/staging")
    ap.add_argument("--personal-gravity", default="")
    ap.add_argument("--personal-biometrics", default="")
    ap.add_argument("--personal-outdir", default="/tmp/kata-dev-personal")
    a = ap.parse_args()
    generate_catalog(a.xlsx, a.sheet, a.outdir)
    if a.personal_gravity:
        generate_personal(a.personal_gravity, a.personal_biometrics or None, a.personal_outdir)


if __name__ == "__main__":
    main()
