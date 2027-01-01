//! Tabular import mapping (R-3-14): inspect an opaque sheet/CSV, propose what
//! each table holds, let the user correct it, and only then build a plan.
//!
//! A spreadsheet is **not** a format — it is a container whose meaning has to be
//! inferred. `Fitness_2021.xlsx` is one example the mapper must handle, never a
//! schema the code hardcodes. So a tabular import has one extra, pure step
//! before preflight:
//!
//! ```text
//! inspect(path)               → TabularSurvey  (what the mapper thinks, per table)
//! (user corrects the proposal) → TabularMap     (the confirmed mapping)
//! preflight(path, TabularMap)  → StagedPlan     (the usual review payload)
//! ```
//!
//! Everything here is a plain serializable value: the daemon holds no import
//! state, so the survey and the map travel back and forth as JSON exactly like
//! the staged plan does.

use serde::{Deserialize, Serialize};

/// What one table (a sheet, or the whole CSV) is believed to hold.
///
/// The mapper proposes; the user confirms. `Unrecognized` is a first-class
/// outcome — an unmappable sheet is reported, never silently dropped (R-3-14).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Segment {
    /// Tracking history: dated rows of activity — `workout_logs`
    /// (+ `workout_log_sets` when the table carries sets/reps).
    History,
    /// Program + calendar definitions: workouts, weeks, days, sequence.
    Programs,
    /// Session metadata: per-workout duration / calories / media URL.
    Sessions,
    /// Nutrition entries (dated food rows).
    Nutrition,
    /// Measurements (dated weight/body rows).
    Measurements,
    /// A menu/catalog of menu items and their macros.
    Menu,
    /// Nothing the importer recognises.
    Unrecognized,
}

impl Segment {
    /// `import_batches.report` / JSON friendly name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::History => "history",
            Self::Programs => "programs",
            Self::Sessions => "sessions",
            Self::Nutrition => "nutrition",
            Self::Measurements => "measurements",
            Self::Menu => "menu",
            Self::Unrecognized => "unrecognized",
        }
    }

    /// Segments the user can pick in review (everything a mapper can emit).
    #[must_use]
    pub const fn all() -> &'static [Segment] {
        &[
            Segment::History,
            Segment::Programs,
            Segment::Sessions,
            Segment::Nutrition,
            Segment::Measurements,
            Segment::Menu,
            Segment::Unrecognized,
        ]
    }
}

/// One column's inferred job inside its table.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ColumnRole {
    /// A date (Excel serial, ISO, or a parseable timestamp).
    Date,
    /// A name/title — the primary label of the row.
    Name,
    /// A second-level label (workout within program, item within meal).
    Detail,
    /// The program/plan a row belongs to.
    Program,
    /// Duration (day-fraction, `mm:ss`, or plain minutes).
    Duration,
    /// A start time-of-day.
    Start,
    /// An end/stop time-of-day.
    Stop,
    /// Sets.
    Sets,
    /// Reps (may be fuzzy: `6-8`, `Max-2`).
    Reps,
    /// Weight/load.
    Weight,
    /// Calories (energy burned, or a menu item's energy).
    Calories,
    /// A self-assessed energy level (1–5) for an activity.
    Energy,
    /// Protein (menu/nutrition macros).
    Protein,
    /// Carbohydrates.
    Carbs,
    /// Fats.
    Fats,
    /// One or more tags/categories (`MMA, Circuit Training`).
    Tags,
    /// Free-text notes.
    Notes,
    /// A media URL for the activity.
    Url,
    /// Week number (calendar definitions).
    Week,
    /// Day number within the week (calendar definitions).
    Day,
    /// Session/sequence number within a day (calendar definitions).
    Sequence,
    /// A quantity/portion (menu rows).
    Quantity,
    /// Recognised header but not a field the importer uses.
    Ignored,
    /// Nothing useful — no header match, no shape match.
    Unknown,
}

impl ColumnRole {
    /// `import_batches.report` / JSON friendly name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Date => "date",
            Self::Name => "name",
            Self::Detail => "detail",
            Self::Program => "program",
            Self::Duration => "duration",
            Self::Start => "start",
            Self::Stop => "stop",
            Self::Sets => "sets",
            Self::Reps => "reps",
            Self::Weight => "weight",
            Self::Calories => "calories",
            Self::Energy => "energy",
            Self::Protein => "protein",
            Self::Carbs => "carbs",
            Self::Fats => "fats",
            Self::Tags => "tags",
            Self::Notes => "notes",
            Self::Url => "url",
            Self::Week => "week",
            Self::Day => "day",
            Self::Sequence => "sequence",
            Self::Quantity => "quantity",
            Self::Ignored => "ignored",
            Self::Unknown => "unknown",
        }
    }
}

/// One column of a table: its header text and the role the mapper proposes.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ColumnGuess {
    /// 0-based position in the table.
    pub index: usize,
    /// The header cell as found (trimmed; `""` when the column is unlabelled).
    pub header: String,
    /// What the mapper thinks this column holds (the user may change it).
    pub role: ColumnRole,
    /// A couple of representative values, so review can sanity-check the role.
    pub samples: Vec<String>,
}

/// The mapper's judgement about one table (sheet or CSV file).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TableSurvey {
    /// Where the table lives — a sheet name, or `"<file>"` for a bare CSV.
    pub name: String,
    /// The best-guess segment for this table.
    pub segment: Segment,
    /// 0.0–1.0, how strongly the header + value shapes support `segment`.
    /// Low-confidence proposals are what review exists to correct.
    pub confidence: f32,
    /// The header row index within the table (`None` when none was found).
    pub header_row: Option<usize>,
    /// Data rows the mapper saw (excludes the header).
    pub data_rows: usize,
    /// Per-column roles.
    pub columns: Vec<ColumnGuess>,
    /// Why this segment was proposed (short, human-readable — the provenance
    /// R-3-6 asks for, applied to structure).
    pub rationale: String,
    /// A few raw rows (rendered as strings) for the review grid.
    pub sample_rows: Vec<Vec<String>>,
}

/// The result of inspecting a tabular file — the R-3-14 proposal.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TabularSurvey {
    /// The file that was inspected.
    pub path: String,
    /// sha256 over the file bytes — the identity the mapping and the plan
    /// checksum are tied to.
    pub file_checksum: String,
    /// Per-table proposals, in file order.
    pub tables: Vec<TableSurvey>,
    /// Everything the mapper could not use, surfaced rather than dropped.
    pub warnings: Vec<String>,
}

impl TabularSurvey {
    /// Tables that were recognised (everything but `Unrecognized`).
    #[must_use]
    pub fn mapped_tables(&self) -> usize {
        self.tables
            .iter()
            .filter(|t| t.segment != Segment::Unrecognized)
            .count()
    }

    /// Serialize the mapper's proposal back into a `TabularMap` (identity
    /// mapping) — the starting point the user corrects.
    #[must_use]
    pub fn to_map(&self, source_kind: TabularSource) -> TabularMap {
        TabularMap {
            source_kind,
            tables: self
                .tables
                .iter()
                .map(|table| TableMap {
                    name: table.name.clone(),
                    segment: table.segment,
                    header_row: table.header_row,
                    columns: table
                        .columns
                        .iter()
                        .map(|c| ColumnMap {
                            index: c.index,
                            role: c.role,
                        })
                        .collect(),
                })
                .collect(),
        }
    }
}

/// Which reader produced a `TabularSurvey` — decides the checksum basis and
/// the `import_batches.source_kind`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TabularSource {
    /// A comma/tab-separated value file.
    Csv,
    /// A spreadsheet workbook (`.xlsx`/`.xlsm`).
    Workbook,
}

/// A confirmed mapping: the user's corrections to the survey, and the sole
/// structural input to preflight (R-3-14).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TabularMap {
    /// Which reader to use.
    pub source_kind: TabularSource,
    /// One entry per table the user kept (tables dropped here are not imported).
    pub tables: Vec<TableMap>,
}

impl TabularMap {
    /// Segments present in this map (in order, de-duplicated).
    #[must_use]
    pub fn segments(&self) -> Vec<Segment> {
        let mut seen = Vec::new();
        for table in &self.tables {
            if !seen.contains(&table.segment) {
                seen.push(table.segment);
            }
        }
        seen
    }

    /// A stable, order-independent fingerprint of the *decisions* in this map
    /// (not the values) — mixed into the plan checksum so the same file with a
    /// different mapping is a different import.
    #[must_use]
    pub fn fingerprint(&self) -> String {
        let mut parts: Vec<String> = self
            .tables
            .iter()
            .map(|table| {
                let columns: Vec<String> = table
                    .columns
                    .iter()
                    .map(|c| format!("{}:{}", c.index, c.role.as_str()))
                    .collect();
                format!(
                    "{}\u{1f}{}\u{1f}{}\u{1f}{}",
                    table.name,
                    table.segment.as_str(),
                    table
                        .header_row
                        .map_or_else(|| "-".into(), |r| r.to_string()),
                    columns.join(","),
                )
            })
            .collect();
        parts.sort();
        parts.join("\u{1e}")
    }
}

/// The user's map for one table.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TableMap {
    /// The table's name (matches `TableSurvey::name`).
    pub name: String,
    /// What this table holds (the user's choice).
    pub segment: Segment,
    /// The header row index within the table (`None` when headerless).
    pub header_row: Option<usize>,
    /// Column index → role.
    pub columns: Vec<ColumnMap>,
}

/// One confirmed column mapping.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ColumnMap {
    /// 0-based column position in the table.
    pub index: usize,
    /// The role the user confirmed.
    pub role: ColumnRole,
}

impl TableMap {
    /// The column role at `index`, if the user assigned one.
    #[must_use]
    pub fn role(&self, index: usize) -> Option<ColumnRole> {
        self.columns
            .iter()
            .find(|c| c.index == index)
            .map(|c| c.role)
    }

    /// The column index the user assigned to `role`, if any.
    #[must_use]
    pub fn column_for(&self, role: ColumnRole) -> Option<usize> {
        self.columns
            .iter()
            .find(|c| c.role == role)
            .map(|c| c.index)
    }
}

/// The inspect request: just a path — the mapper figures out the rest.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InspectRequest {
    /// The tabular file to inspect.
    pub path: std::path::PathBuf,
}

/// The inspect response (R-3-14).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InspectResponse {
    /// What the mapper proposes for the file.
    pub survey: TabularSurvey,
}

#[cfg(test)]
#[path = "tabular_tests.rs"]
mod tabular_tests;
