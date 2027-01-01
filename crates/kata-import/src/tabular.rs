//! Tabular inference shared by the CSV and workbook adapters (R-3-14).
//!
//! The adapter-specific parts are just *reading* a file into [`RawTable`]s
//! (rows of strings, plus which row is the header). Everything that decides
//! what a table is — segment, column roles, confidence, rationale — lives here
//! so CSV and `.xlsx` behave identically, and so the heuristics are testable
//! without any file at all.

use kata_core::tabular::{ColumnGuess, ColumnRole, Segment, TableSurvey};

/// A table as read from a file, before any interpretation.
#[derive(Debug, Clone, PartialEq)]
pub struct RawTable {
    /// Sheet name, or the file name for a bare CSV.
    pub name: String,
    /// Every row, cells as raw strings (empty cells are `""`).
    pub rows: Vec<Vec<String>>,
}

/// How many sample rows a survey shows the review grid.
const SAMPLE_ROWS: usize = 4;
/// How many sample values a column shows.
const SAMPLE_VALUES: usize = 3;
/// How far into a table to look for a header row.
const HEADER_SEARCH_DEPTH: usize = 5;

/// Turn one raw table into a survey: find its header, guess its segment and
/// each column's role.
#[must_use]
pub fn survey_table(table: &RawTable) -> TableSurvey {
    let header_row = find_header_row(&table.rows);
    let headers: Vec<String> = header_row
        .and_then(|r| table.rows.get(r))
        .cloned()
        .unwrap_or_default();
    let data_start = header_row.map_or(0, |r| r + 1);
    let data_rows: Vec<&Vec<String>> = table.rows.iter().skip(data_start).collect();

    let width = table.rows.iter().map(Vec::len).max().unwrap_or(0);
    let columns: Vec<ColumnGuess> = (0..width)
        .map(|index| {
            let header = headers.get(index).cloned().unwrap_or_default();
            let role = infer_role(&header, index, &data_rows);
            ColumnGuess {
                index,
                header,
                role,
                samples: sample_values(&data_rows, index),
            }
        })
        .collect();

    let (segment, confidence, rationale) = infer_segment(&columns, &data_rows);

    TableSurvey {
        name: table.name.clone(),
        segment,
        confidence,
        header_row,
        data_rows: data_rows.len(),
        columns,
        rationale,
        sample_rows: data_rows
            .iter()
            .take(SAMPLE_ROWS)
            .map(|row| (*row).clone())
            .collect(),
    }
}

/// The best header-row candidate: the earliest row within
/// [`HEADER_SEARCH_DEPTH`] that looks like labels rather than values.
fn find_header_row(rows: &[Vec<String>]) -> Option<usize> {
    let mut best: Option<(usize, usize)> = None;
    for (index, row) in rows.iter().take(HEADER_SEARCH_DEPTH).enumerate() {
        let score = row.iter().filter(|cell| is_label(cell)).count();
        // A header needs at least two labels and must dominate its row.
        let dominates = score * 2 >= row.iter().filter(|c| !c.trim().is_empty()).count();
        if score >= 2 && dominates && best.is_none_or(|(_, best_score)| score > best_score) {
            best = Some((index, score));
        }
    }
    best.map(|(index, _)| index)
}

/// A cell is a label when it is non-empty text that is not a number/date/time.
fn is_label(cell: &str) -> bool {
    let text = cell.trim();
    if text.is_empty() {
        return false;
    }
    !looks_numeric(text) && !looks_time_of_day(text) && !looks_duration(text)
}

/// `44197.0`, `12`, `80 gms` — numeric-ish.
fn looks_numeric(text: &str) -> bool {
    let head = text.split_whitespace().next().unwrap_or("");
    !head.is_empty()
        && head
            .chars()
            .all(|c| c.is_ascii_digit() || matches!(c, '.' | '-' | '+'))
        && head.chars().any(|c| c.is_ascii_digit())
}

/// Excel time-of-day fractions (`0.31111…`), optionally as `HH:MM(:SS)`.
fn looks_time_of_day(text: &str) -> bool {
    let text = text.trim();
    if let Some((h, rest)) = text.split_once(':') {
        return h.chars().all(|c| c.is_ascii_digit())
            && rest
                .split(':')
                .all(|p| p.chars().all(|c| c.is_ascii_digit()));
    }
    text.parse::<f64>()
        .is_ok_and(|v| (0.0..1.0).contains(&v) && v > 0.0)
}

/// `0.02083…` day-fraction, `30 min`, `45:00` — a duration.
fn looks_duration(text: &str) -> bool {
    let text = text.trim().to_ascii_lowercase();
    text.ends_with("min")
        || text.ends_with("mins")
        || text.ends_with("sec")
        || looks_time_of_day(&text)
}

/// Up to [`SAMPLE_VALUES`] non-empty values from a column.
fn sample_values(rows: &[&Vec<String>], index: usize) -> Vec<String> {
    rows.iter()
        .filter_map(|row| row.get(index))
        .map(|v| v.trim())
        .filter(|v| !v.is_empty())
        .take(SAMPLE_VALUES)
        .map(str::to_owned)
        .collect()
}

/// Guess a column's role from its header, falling back to value shapes.
fn infer_role(header: &str, index: usize, rows: &[&Vec<String>]) -> ColumnRole {
    let key = normalize(header);
    let values: Vec<&str> = rows
        .iter()
        .filter_map(|row| row.get(index))
        .map(|v| v.trim())
        .filter(|v| !v.is_empty())
        .take(24)
        .collect();

    // Header text first — it is the strongest signal.
    if let Some(role) = role_from_header(&key) {
        return role;
    }
    // Then value shape, for unlabelled or oddly-labelled columns.
    role_from_values(&values).unwrap_or(ColumnRole::Unknown)
}

/// Header keyword → role. Ordered so more specific names win.
fn role_from_header(key: &str) -> Option<ColumnRole> {
    // `Energy Level (1-5)` is an assessment, not calories, and `Day` in a
    // calendar sheet is a day-of-week number, not a date.
    if key.starts_with("energy level") {
        return Some(ColumnRole::Energy);
    }
    // Multi-word headers whose extra word is noise (`Program Name`,
    // `Workout Name`, `Start Time`).
    let head = key.split_whitespace().next().unwrap_or("");
    let two_word = matches!(
        key.split_whitespace().nth(1),
        Some("name" | "time" | "level" | "number" | "no")
    );
    if two_word {
        if let Some(role) = single_word_role(head) {
            return Some(role);
        }
    } else if head != key {
        // fall through to the whole-key match below
    }
    single_word_role(key)
}

/// The role a single normalized word (or a known exact phrase) maps to.
fn single_word_role(key: &str) -> Option<ColumnRole> {
    let exact = match key {
        "date" | "logged_at" | "when" => ColumnRole::Date,
        "day" => ColumnRole::Day,
        "activity" | "routine" | "workout" | "exercise" | "name" | "item" | "what" => {
            ColumnRole::Name
        }
        "program" | "plan" => ColumnRole::Program,
        "start" | "start time" | "time" => ColumnRole::Start,
        "stop" | "end" | "finish" => ColumnRole::Stop,
        "duration" | "length" => ColumnRole::Duration,
        "sets" | "set" => ColumnRole::Sets,
        "reps" | "repetitions" => ColumnRole::Reps,
        "weight" | "load" | "kg" | "lbs" => ColumnRole::Weight,
        "cal" | "calories" | "energy" | "kcal" => ColumnRole::Calories,
        "protein" | "proteins" => ColumnRole::Protein,
        "carbs" | "carbohydrates" => ColumnRole::Carbs,
        "fat" | "fats" => ColumnRole::Fats,
        "tags" | "categories" | "category" | "type" | "types" => ColumnRole::Tags,
        "notes" | "note" | "comments" | "comment" => ColumnRole::Notes,
        "url" | "link" | "video" => ColumnRole::Url,
        "week" => ColumnRole::Week,
        "sequence" | "seq" | "session" | "order" => ColumnRole::Sequence,
        "quantity" | "qty" | "portion" | "servings" => ColumnRole::Quantity,
        "breaks" | "max out" | "verified" | "steps" | "cool down" | "fiber" | "grams"
        | "weight (gms)" | "level" => ColumnRole::Ignored,
        _ => return None,
    };
    Some(exact)
}

/// Value-shape fallback for columns without a recognisable header.
fn role_from_values(values: &[&str]) -> Option<ColumnRole> {
    if values.is_empty() {
        return None;
    }
    let all = |pred: fn(&str) -> bool| values.iter().all(|v| pred(v));
    if all(is_iso_date) {
        return Some(ColumnRole::Date);
    }
    if all(is_excel_serial_date) {
        return Some(ColumnRole::Date);
    }
    if values.iter().all(|v| !looks_numeric(v)) {
        return Some(ColumnRole::Name);
    }
    None
}

/// `2026-02-18` / `18/02/2026` / `18-02-2026`.
fn is_iso_date(text: &str) -> bool {
    let text = text.trim();
    let (year, month, day) = if let Some(parts) = split3(text, '-') {
        parts
    } else if let Some(parts) = split3(text, '/') {
        // Day-first: `18/02/2026`.
        let (d, m, y) = parts;
        (y, m, d)
    } else {
        return false;
    };
    // A four-digit year distinguishes a date from `1-2-3`.
    let (Ok(month), Ok(day)) = (month.parse::<i32>(), day.parse::<i32>()) else {
        return false;
    };
    year.len() == 4 && (1..=12).contains(&month) && (1..=31).contains(&day)
}

/// Split into three raw string parts, rejecting anything that is not exactly
/// three fields.
fn split3(text: &str, sep: char) -> Option<(&str, &str, &str)> {
    let mut parts = text.split(sep);
    let a = parts.next()?;
    let b = parts.next()?;
    let c = parts.next()?;
    if parts.next().is_some() {
        return None;
    }
    Some((a, b, c))
}

/// Excel's 1900 date system: serials for 2000-01-01 onward, to avoid treating
/// small integers as dates.
fn is_excel_serial_date(text: &str) -> bool {
    text.parse::<f64>()
        .is_ok_and(|v| (36_000.0..50_000.0).contains(&v) && v.fract() == 0.0)
}

/// Lower-cased, punctuation-trimmed header key (`"Cal/Min - Low"` → `"cal/min - low"`).
fn normalize(header: &str) -> String {
    header
        .trim()
        .trim_matches(|c: char| c.is_ascii_punctuation() && c != '/')
        .to_ascii_lowercase()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// Decide what segment a table holds, with a confidence and a one-line reason.
fn infer_segment(columns: &[ColumnGuess], rows: &[&Vec<String>]) -> (Segment, f32, String) {
    let has = |role: ColumnRole| columns.iter().any(|c| c.role == role);
    let count = |role: ColumnRole| columns.iter().filter(|c| c.role == role).count();

    let dated = has(ColumnRole::Date);
    let has_name = has(ColumnRole::Name);
    let program = has(ColumnRole::Program);
    let week_day = has(ColumnRole::Week) && has(ColumnRole::Day);
    let sequence = has(ColumnRole::Sequence);

    // Programs sheet: week/day/sequence structure over named workouts.
    if week_day && has_name && (sequence || program || !dated) {
        return (
            Segment::Programs,
            if sequence { 0.9 } else { 0.75 },
            "week/day structure over named workouts".into(),
        );
    }
    // Sessions sheet: per-workout duration/calories/URL, no dates.
    if has_name
        && !dated
        && (has(ColumnRole::Url)
            || (has(ColumnRole::Duration) && has(ColumnRole::Calories))
            || (program && has(ColumnRole::Duration)))
    {
        return (
            Segment::Sessions,
            0.8,
            "per-workout duration/calories/media, undated".into(),
        );
    }
    // History: dated activity rows — the dominant legacy shape, and it wins
    // over measurements/nutrition whenever an activity column is present.
    if dated && (has_name || has(ColumnRole::Reps) || has(ColumnRole::Tags)) {
        let sets = has(ColumnRole::Sets) || has(ColumnRole::Reps);
        // Nutrition is a dated food list: a quantity/macro column with no
        // sets/reps and no duration.
        let nutrition = (has(ColumnRole::Quantity) || count(ColumnRole::Calories) > 0)
            && !sets
            && !has(ColumnRole::Duration);
        if nutrition && !program {
            return (
                Segment::Nutrition,
                0.72,
                "dated food rows with quantity/macros".into(),
            );
        }
        return (
            Segment::History,
            if sets { 0.9 } else { 0.85 },
            if sets {
                "dated activity rows with sets/reps".into()
            } else {
                "dated activity rows".into()
            },
        );
    }
    // Measurements: dated numeric rows with neither an activity name nor
    // structure — the fallback for a dated table of numbers.
    if dated && !has_name {
        return (Segment::Measurements, 0.7, "dated measurement rows".into());
    }
    // Menu: item + macros, undated.
    if has_name && !dated && (count(ColumnRole::Calories) > 0 || has(ColumnRole::Quantity)) {
        return (Segment::Menu, 0.6, "undated item/macro rows".into());
    }

    let _ = rows;
    (
        Segment::Unrecognized,
        0.0,
        "no date, activity, or structure column found".into(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn table(name: &str, rows: &[&[&str]]) -> RawTable {
        RawTable {
            name: name.into(),
            rows: rows
                .iter()
                .map(|row| row.iter().map(|c| (*c).to_owned()).collect())
                .collect(),
        }
    }

    #[test]
    fn finds_a_header_row_and_roles() {
        let t = table(
            "2021",
            &[
                &["Date", "Routine", "Program", "Duration", "Sets", "Reps"],
                &["44198", "Surya Namaskar", "", "0.0138", "12", "3"],
            ],
        );
        let s = survey_table(&t);
        assert_eq!(s.header_row, Some(0));
        assert_eq!(s.segment, Segment::History);
        assert_eq!(s.columns[0].role, ColumnRole::Date);
        assert_eq!(s.columns[1].role, ColumnRole::Name);
        assert_eq!(s.columns[2].role, ColumnRole::Program);
        assert_eq!(s.columns[3].role, ColumnRole::Duration);
        assert_eq!(s.columns[4].role, ColumnRole::Sets);
        assert!(s.confidence >= 0.85);
        assert_eq!(s.data_rows, 1);
    }

    #[test]
    fn recognises_a_programs_sheet() {
        let t = table(
            "Programs",
            &[
                &[
                    "Program", "Level", "Workout", "Duration", "Week", "Day", "Sequence",
                ],
                &["21 Day Fix", "", "Plyo Fix", "30", "1", "1", "1"],
            ],
        );
        let s = survey_table(&t);
        assert_eq!(s.segment, Segment::Programs);
        assert_eq!(s.columns[0].role, ColumnRole::Program);
        assert_eq!(s.columns[2].role, ColumnRole::Name);
        assert_eq!(s.columns[4].role, ColumnRole::Week);
        assert_eq!(s.columns[5].role, ColumnRole::Day);
        assert_eq!(s.columns[6].role, ColumnRole::Sequence);
    }

    #[test]
    fn recognises_a_sessions_sheet() {
        let t = table(
            "Sessions",
            &[
                &["Program", "Workout", "Duration", "Calories", "Url"],
                &["Insanity Max 30", "Cardio Challenge", "0.0208", "405", ""],
            ],
        );
        let s = survey_table(&t);
        assert_eq!(s.segment, Segment::Sessions);
        assert_eq!(s.columns[4].role, ColumnRole::Url);
        assert_eq!(s.columns[3].role, ColumnRole::Calories);
    }

    #[test]
    fn recognises_nutrition_and_menu() {
        let nutrition = table(
            "Nutrition",
            &[
                &["Date", "Time", "What", "Quantity", "Grams", "Proteins"],
                &["44018", "0.625", "Cheese Cube", "4", "80 gms", "19.3"],
            ],
        );
        let s = survey_table(&nutrition);
        assert_eq!(s.segment, Segment::Nutrition);
        assert_eq!(s.columns[0].role, ColumnRole::Date);
        assert_eq!(s.columns[2].role, ColumnRole::Name);
        assert_eq!(s.columns[3].role, ColumnRole::Quantity);

        let menu = table(
            "Calories",
            &[
                &["Item", "Quantity", "Weight (gms)", "Calories", "Proteins"],
                &["Cheese Cube", "1", "20", "70", "4.8"],
            ],
        );
        let s = survey_table(&menu);
        assert_eq!(s.segment, Segment::Menu);
        assert_eq!(s.columns[0].role, ColumnRole::Name);
    }

    #[test]
    fn energy_level_is_an_assessment_not_calories() {
        let t = table(
            "2021",
            &[
                &["Date", "Routine", "Energy Level (1-5)"],
                &["44198", "Run", "3"],
            ],
        );
        let s = survey_table(&t);
        assert_eq!(s.columns[2].role, ColumnRole::Energy);
    }

    #[test]
    fn unrecognised_tables_are_flagged_not_guessed() {
        let t = table("Sheet15", &[&["a", "b"], &["1", "2"]]);
        let s = survey_table(&t);
        assert_eq!(s.segment, Segment::Unrecognized);
        assert_eq!(s.confidence, 0.0);
        assert_ne!(s.rationale.len(), 0);
    }

    #[test]
    fn header_search_skips_a_title_row() {
        let t = table(
            "Fitness",
            &[
                &["My Fitness Log", "", ""],
                &["Date", "Activity", "Duration"],
                &["44198", "Run", "30"],
            ],
        );
        let s = survey_table(&t);
        assert_eq!(s.header_row, Some(1), "the title row is not the header");
        assert_eq!(s.columns[0].header, "Date");
    }

    #[test]
    fn csv_history_shape_is_recognised() {
        let t = table(
            "Fast-Training.csv",
            &[
                &[
                    "Date",
                    "Program Name",
                    "Exercise",
                    "Sets",
                    "Reps",
                    "Weight",
                    "Time",
                    "Duration",
                    "Energy Level (1-5)",
                ],
                &[
                    "2026-02-18",
                    "Lower Body Strength",
                    "Smith/Barbell Squat",
                    "4",
                    "5",
                    "",
                    "",
                    "",
                    "",
                ],
            ],
        );
        let s = survey_table(&t);
        assert_eq!(s.segment, Segment::History);
        assert_eq!(s.columns[0].role, ColumnRole::Date);
        assert_eq!(s.columns[1].role, ColumnRole::Program);
        assert_eq!(s.columns[2].role, ColumnRole::Name);
        assert_eq!(s.columns[3].role, ColumnRole::Sets);
        assert_eq!(s.columns[4].role, ColumnRole::Reps);
        assert_eq!(s.columns[5].role, ColumnRole::Weight);
    }

    #[test]
    fn value_shape_infers_an_unlabelled_date_column() {
        let t = table(
            "no header",
            &[&["44198", "Run", "30"], &["44199", "Bike", "45"]],
        );
        let s = survey_table(&t);
        assert_eq!(s.columns[0].role, ColumnRole::Date, "excel serials");
        assert_eq!(s.columns[1].role, ColumnRole::Name);
    }
}
