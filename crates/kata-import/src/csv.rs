//! The `csv` tabular adapter (R-3-14, R-3-12): read a CSV, survey it, and —
//! once the mapping is confirmed — stage a tracking-history plan.
//!
//! There is no "Fast-Training.csv format" in this code: the reader does not
//! know what a column means. [`survey_csv`] proposes roles and a segment;
//! [`discover_csv`] builds the plan strictly from the *confirmed* map.

use std::path::Path;

use kata_core::import::{SourceKind, StagedLog, StagedLogSet, StagedPlan, staged_id};
use kata_core::tabular::{ColumnRole, Segment, TableMap, TabularMap, TabularSurvey};

use crate::tabular::{RawTable, survey_table};
use crate::{
    ImportError, fingerprint_bytes, normalize_date, normalize_duration_minutes,
    normalize_time_of_day, read_file, split_tags,
};

/// Inspect a CSV and propose a mapping (pure — R-3-14).
///
/// # Errors
///
/// [`ImportError::NotAFile`] when the path is not a readable file.
pub fn survey_csv(path: &Path) -> Result<TabularSurvey, ImportError> {
    let bytes = read_file(path)?;
    let text = String::from_utf8_lossy(&bytes).into_owned();
    let rows = parse_csv(&text);
    let name = path
        .file_name()
        .map_or_else(|| "input.csv".into(), |n| n.to_string_lossy().into_owned());
    let survey = survey_table(&RawTable { name, rows });

    Ok(TabularSurvey {
        path: path.to_string_lossy().into_owned(),
        file_checksum: fingerprint_bytes(&bytes),
        tables: vec![survey],
        warnings: Vec::new(),
    })
}

/// Build the history plan for a CSV under a confirmed map (pure preflight).
///
/// # Errors
///
/// [`ImportError::NotAFile`] when the path is not readable.
pub fn discover_csv(path: &Path, map: &TabularMap) -> Result<StagedPlan, ImportError> {
    let bytes = read_file(path)?;
    let text = String::from_utf8_lossy(&bytes).into_owned();
    let rows = parse_csv(&text);
    let file_checksum = fingerprint_bytes(&bytes);
    // The mapping is part of the input's identity: the same file under a
    // different mapping is a different import.
    let checksum = format!("{file_checksum}:{}", map.fingerprint());

    let name = path
        .file_name()
        .map_or_else(|| "input.csv".into(), |n| n.to_string_lossy().into_owned());

    let mut logs = Vec::new();
    let mut warnings = Vec::new();

    for table in &map.tables {
        if table.segment != Segment::History && table.segment != Segment::Nutrition {
            warnings.push(format!(
                "table '{}' maps to '{}' which the CSV adapter does not import yet",
                table.name,
                table.segment.as_str()
            ));
            continue;
        }
        let (staged, mut warns) = stage_history(&checksum, &name, table, &rows);
        logs.extend(staged);
        warnings.append(&mut warns);
    }

    if logs.is_empty() && warnings.is_empty() {
        warnings.push("the mapping produced no importable history rows".into());
    }

    Ok(StagedPlan {
        plan_id: staged_id(&checksum, "plan", &path.to_string_lossy()),
        source_kind: SourceKind::Csv,
        input_checksum: checksum,
        source_detail: path.to_string_lossy().into_owned(),
        device: None,
        program: None,
        workouts: Vec::new(),
        media: Vec::new(),
        supporting: Vec::new(),
        calendars: Vec::new(),
        logs,
        calendar_sources: Vec::new(),
        warnings,
    })
}

/// Turn mapped rows into staged logs. Returns the logs and any warnings.
fn stage_history(
    checksum: &str,
    table_name: &str,
    table: &TableMap,
    rows: &[Vec<String>],
) -> (Vec<StagedLog>, Vec<String>) {
    let mut logs = Vec::new();
    let mut warnings = Vec::new();
    let data = rows.iter().skip(table.header_row.map_or(0, |r| r + 1));

    let cell = |row: &[String], role: ColumnRole| -> Option<String> {
        table
            .column_for(role)
            .and_then(|i| row.get(i))
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
    };

    for (offset, row) in data.enumerate() {
        let Some(raw_date) = cell(row, ColumnRole::Date) else {
            // A row with no date cannot be a log; note it rather than drop it
            // silently (the review should see it).
            if row.iter().any(|c| !c.trim().is_empty()) {
                warnings.push(format!(
                    "{table_name}: row {} has no date and was skipped",
                    offset + 1
                ));
            }
            continue;
        };
        let Some(logged_on) = normalize_date(&raw_date) else {
            warnings.push(format!("{table_name}: unrecognised date {raw_date:?}"));
            continue;
        };

        // The row's label: an explicit Name role, or the Detail role.
        let activity = cell(row, ColumnRole::Name)
            .or_else(|| cell(row, ColumnRole::Detail))
            .unwrap_or_else(|| "Activity".into());

        let program_name = cell(row, ColumnRole::Program);
        let duration_minutes =
            cell(row, ColumnRole::Duration).and_then(|v| normalize_duration_minutes(&v));
        let started_at = cell(row, ColumnRole::Start).and_then(|v| normalize_time_of_day(&v));
        let stopped_at = cell(row, ColumnRole::Stop).and_then(|v| normalize_time_of_day(&v));
        let energy_level = cell(row, ColumnRole::Energy)
            .or_else(|| cell(row, ColumnRole::Calories))
            .and_then(|v| v.parse::<i32>().ok())
            .filter(|v| (1..=5).contains(v));
        let notes = cell(row, ColumnRole::Notes);
        let tags = cell(row, ColumnRole::Tags).map_or_else(Vec::new, |v| split_tags(&v));

        // Sets/reps → workout_log_sets. Reps stay text (fuzzy values survive).
        let reps = cell(row, ColumnRole::Reps);
        let sets_count = cell(row, ColumnRole::Sets).and_then(|v| v.parse::<i32>().ok());
        let weight = cell(row, ColumnRole::Weight);
        let sets = build_sets(
            checksum,
            &logged_on,
            &activity,
            sets_count,
            reps.as_deref(),
            weight.as_deref(),
        );

        logs.push(StagedLog {
            id: staged_id(
                checksum,
                "log",
                &format!("{logged_on}|{activity}|{}", logs.len()),
            ),
            selected: true,
            logged_on,
            activity,
            program_name,
            workout_index: None,
            program_index: None,
            link: None,
            duration_minutes,
            started_at,
            stopped_at,
            energy_level,
            notes,
            tags,
            sets,
        });
    }
    (logs, warnings)
}

/// One set per repetition count, or a single set when only weight is given.
fn build_sets(
    checksum: &str,
    logged_on: &str,
    activity: &str,
    sets: Option<i32>,
    reps: Option<&str>,
    weight: Option<&str>,
) -> Vec<StagedLogSet> {
    let count = sets.unwrap_or_else(|| i32::from(reps.is_some() || weight.is_some()));
    if count <= 0 {
        return Vec::new();
    }
    (1..=count.min(50))
        .map(|set_number| StagedLogSet {
            id: staged_id(
                checksum,
                "logset",
                &format!("{logged_on}|{activity}|{set_number}"),
            ),
            set_number,
            exercise: activity.to_owned(),
            reps: reps.map(str::to_owned),
            weight: weight.map(str::to_owned),
            duration_sec: None,
            notes: None,
        })
        .collect()
}

/// A minimal RFC-4180 reader: quoted fields, embedded commas/newlines, `""`
/// escapes, and `\r\n`/`\n` row separators. No dependency needed for what
/// these files actually contain.
#[must_use]
pub fn parse_csv(text: &str) -> Vec<Vec<String>> {
    let mut rows = Vec::new();
    let mut row = Vec::new();
    let mut field = String::new();
    let mut chars = text.chars().peekable();
    let mut quoted = false;

    while let Some(c) = chars.next() {
        match (quoted, c) {
            (true, '"') => {
                if chars.peek() == Some(&'"') {
                    field.push('"');
                    chars.next();
                } else {
                    quoted = false;
                }
            }
            (false, '"') => quoted = true,
            (false, ',') => row.push(std::mem::take(&mut field)),
            (false, '\r') => {
                if chars.peek() == Some(&'\n') {
                    chars.next();
                }
                row.push(std::mem::take(&mut field));
                rows.push(std::mem::take(&mut row));
            }
            (false, '\n') => {
                row.push(std::mem::take(&mut field));
                rows.push(std::mem::take(&mut row));
            }
            (_, other) => field.push(other),
        }
    }
    // A trailing field/row with no final newline.
    if !field.is_empty() || !row.is_empty() {
        row.push(field);
        rows.push(row);
    }
    rows.retain(|r| r.iter().any(|c| !c.trim().is_empty()));
    rows
}

#[cfg(test)]
mod tests {
    use super::*;
    use kata_core::tabular::TabularSource;

    #[test]
    fn parses_plain_rows() {
        let rows = parse_csv("a,b,c\n1,2,3\n");
        assert_eq!(rows, vec![vec!["a", "b", "c"], vec!["1", "2", "3"]]);
    }

    #[test]
    fn parses_quoted_fields_with_commas_and_newlines() {
        let rows = parse_csv("name,note\n\"Squat, deep\",\"line1\nline2\"\n");
        assert_eq!(rows[1][0], "Squat, deep");
        assert_eq!(rows[1][1], "line1\nline2");
    }

    #[test]
    fn parses_escaped_quotes() {
        let rows = parse_csv("a\n\"say \"\"hi\"\"\"\n");
        assert_eq!(rows[1][0], "say \"hi\"");
    }

    #[test]
    fn handles_crlf_and_a_missing_final_newline() {
        let rows = parse_csv("a,b\r\n1,2");
        assert_eq!(rows, vec![vec!["a", "b"], vec!["1", "2"]]);
    }

    #[test]
    fn drops_blank_lines() {
        let rows = parse_csv("a,b\n\n1,2\n\n");
        assert_eq!(rows.len(), 2);
    }

    const CSV: &str = "Date,Program Name,Exercise,Sets,Reps,Weight,Time,Duration,Energy Level (1-5)\n\
2026-02-18,Lower Body Strength,Smith/Barbell Squat,4,5,,,,\n\
2026-02-18,Lower Body Strength,Romanian Deadlift,3,6-8,,,,\n\
2026-02-20,Cardio,Run,1,,,,30,4\n";

    fn write_temp(name: &str, contents: &str) -> tempfile::TempPath {
        let mut file = tempfile::NamedTempFile::new().unwrap();
        std::io::Write::write_all(&mut file, contents.as_bytes()).unwrap();
        let _ = name;
        file.into_temp_path()
    }

    fn history_map(survey: &TabularSurvey) -> TabularMap {
        survey.to_map(TabularSource::Csv)
    }

    #[test]
    fn survey_recognises_the_history_shape() {
        let path = write_temp("x.csv", CSV);
        let survey = survey_csv(&path).unwrap();
        assert_eq!(survey.tables.len(), 1);
        assert_eq!(survey.tables[0].segment, Segment::History);
        assert_eq!(survey.tables[0].columns[0].role, ColumnRole::Date);
        assert_eq!(survey.tables[0].columns[1].role, ColumnRole::Program);
        assert_eq!(survey.tables[0].columns[2].role, ColumnRole::Name);
        assert_eq!(survey.tables[0].data_rows, 3);
        assert_eq!(survey.file_checksum.len(), 64);
    }

    #[test]
    fn preflight_stages_one_log_per_row_with_sets() {
        let path = write_temp("x.csv", CSV);
        let survey = survey_csv(&path).unwrap();
        let plan = discover_csv(&path, &history_map(&survey)).unwrap();

        assert_eq!(plan.source_kind, SourceKind::Csv);
        assert_eq!(plan.logs.len(), 3);
        let first = &plan.logs[0];
        assert_eq!(first.logged_on, "2026-02-18");
        assert_eq!(first.activity, "Smith/Barbell Squat");
        assert_eq!(first.program_name.as_deref(), Some("Lower Body Strength"));
        assert_eq!(first.sets.len(), 4, "4 sets");
        assert_eq!(first.sets[0].reps.as_deref(), Some("5"));
        // Fuzzy reps survive as text (R-2-6).
        assert_eq!(plan.logs[1].sets[0].reps.as_deref(), Some("6-8"));
    }

    #[test]
    fn preflight_normalizes_duration_and_energy() {
        let path = write_temp("x.csv", CSV);
        let survey = survey_csv(&path).unwrap();
        let plan = discover_csv(&path, &history_map(&survey)).unwrap();
        let run = &plan.logs[2];
        assert_eq!(run.activity, "Run");
        assert_eq!(run.duration_minutes, Some(30), "plain minutes");
        assert_eq!(run.energy_level, Some(4));
    }

    #[test]
    fn preflight_is_pure_and_deterministic() {
        let path = write_temp("x.csv", CSV);
        let map = history_map(&survey_csv(&path).unwrap());
        let a = discover_csv(&path, &map).unwrap();
        let b = discover_csv(&path, &map).unwrap();
        assert_eq!(a, b, "same file + same map ⇒ identical plan");
    }

    #[test]
    fn a_different_map_is_a_different_import() {
        let path = write_temp("x.csv", CSV);
        let survey = survey_csv(&path).unwrap();
        let map = history_map(&survey);
        let mut edited = map.clone();
        edited.tables[0].segment = Segment::Nutrition;
        let a = discover_csv(&path, &map).unwrap();
        let b = discover_csv(&path, &edited).unwrap();
        assert_ne!(
            a.input_checksum, b.input_checksum,
            "the mapping participates in the checksum"
        );
    }

    #[test]
    fn dropping_the_table_imports_nothing() {
        let path = write_temp("x.csv", CSV);
        let survey = survey_csv(&path).unwrap();
        let mut map = history_map(&survey);
        map.tables.clear();
        let plan = discover_csv(&path, &map).unwrap();
        assert_eq!(plan.logs.len(), 0);
        assert_ne!(plan.warnings.len(), 0, "an empty result is explained");
        assert_eq!(plan.counts().total(), 0);
    }

    #[test]
    fn rows_without_a_date_are_warned_not_dropped_silently() {
        let path = write_temp("x.csv", "Date,Exercise\n2026-02-18,Squat\n,Oops\n");
        let survey = survey_csv(&path).unwrap();
        let plan = discover_csv(&path, &history_map(&survey)).unwrap();
        assert_eq!(plan.logs.len(), 1);
        assert!(plan.warnings.iter().any(|w| w.contains("no date")));
    }

    #[test]
    fn an_unmappable_segment_is_reported() {
        let path = write_temp("x.csv", CSV);
        let survey = survey_csv(&path).unwrap();
        let mut map = history_map(&survey);
        map.tables[0].segment = Segment::Programs;
        let plan = discover_csv(&path, &map).unwrap();
        assert_eq!(plan.logs.len(), 0);
        assert!(
            plan.warnings
                .iter()
                .any(|w| w.contains("does not import yet"))
        );
    }

    #[test]
    fn history_only_counts() {
        let path = write_temp("x.csv", CSV);
        let survey = survey_csv(&path).unwrap();
        let plan = discover_csv(&path, &history_map(&survey)).unwrap();
        let counts = plan.counts();
        assert_eq!(counts.logs, 3);
        assert_eq!(counts.log_sets, 8, "4 + 3 + 1");
        assert!(counts.is_history_only());
    }
}
