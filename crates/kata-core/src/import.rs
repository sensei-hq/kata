//! Import pipeline wire types: **preflight → review → commit** (R-3-1, R-3-4).
//!
//! An adapter's preflight output and the commit input are the *same* type
//! ([`StagedPlan`]) — the daemon never re-derives what the review showed.
//! Preflight is a pure function of its input: same input ⇒ byte-identical
//! plan (all ids are deterministic `UUIDv5` over the input checksum), so the
//! plan can be built twice with identical output (`docs/specs/import.md`).

use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Namespace for deterministic staged ids (`UUIDv5`).
///
/// Fixed so two daemons preflighting the same folder produce the same plan
/// ids — idempotency never depends on which machine ran first.
pub const ID_NAMESPACE: Uuid = Uuid::from_u128(0x6b61_7461_2d69_6d70_6f72_7400_0000_0001);

/// Device-local user id for local mode (OQ-19, R-10-4): every content and
/// tracking row is `user_id NOT NULL`, and an account is never forced — until
/// one exists, local rows carry this sentinel and account adoption (R-10-5)
/// re-stamps them to the real id (Phase 3).
pub const LOCAL_USER_ID: &str = "00000000-0000-4000-8000-000000000000";

/// Deterministic staged entity id: `UUIDv5` over `input_checksum|role|name`.
///
/// Roles: `program`, `workout`, `media`, `supporting`, `calendar`, `entry`.
#[must_use]
pub fn staged_id(input_checksum: &str, role: &str, name: &str) -> Uuid {
    Uuid::new_v5(
        &ID_NAMESPACE,
        format!("{input_checksum}|{role}|{name}").as_bytes(),
    )
}

/// Import source kind — mirrors `import_batches.source_kind` (DDL check).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SourceKind {
    /// A local folder (internal disk, USB, NAS mount).
    Folder,
    /// A cloud URL (later).
    CloudUrl,
    /// `YouTube` playlist/video/channel (Phase 2).
    Youtube,
    /// A fitness-site download/URL (Phase 2).
    Site,
    /// A document (PDF/image) import (later).
    Document,
    /// A spreadsheet (`.xlsx`/`.csv` tracker) (next slice).
    Spreadsheet,
    /// A CSV export (next slice).
    Csv,
    /// The legacy `Fitness_2021.xlsx` workbook (next slice).
    LegacyTracker,
    /// A health export — Google Takeout / Apple Health (next slice).
    HealthExport,
    /// The shared catalog (Phase 3).
    Catalog,
    /// Manual entry.
    Manual,
}

impl SourceKind {
    /// The value stored in `import_batches.source_kind`.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Folder => "folder",
            Self::CloudUrl => "cloud_url",
            Self::Youtube => "youtube",
            Self::Site => "site",
            Self::Document => "document",
            Self::Spreadsheet => "spreadsheet",
            Self::Csv => "csv",
            Self::LegacyTracker => "legacy_tracker",
            Self::HealthExport => "health_export",
            Self::Catalog => "catalog",
            Self::Manual => "manual",
        }
    }
}

/// A preflight request: which adapter to run and where its input is.
///
/// One variant per source adapter (R-3-4) — new sources are new variants
/// here + a new adapter, never an orchestrator change.
///
/// Tabular variants carry an optional confirmed `map` (R-3-14): absent means
/// "use the mapper's own proposal", present means "use the user's corrections".
/// The map travels in the request because the daemon holds no import state —
/// the survey the user reviewed is the same object the client posts back.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum PreflightRequest {
    /// Folder import: `discover_folder(path)`.
    Folder {
        /// Directory to import.
        path: PathBuf,
    },
    /// Legacy workbook import (not yet implemented).
    Workbook {
        /// `.xlsx` path.
        path: PathBuf,
        /// The confirmed mapping (absent = use the mapper's proposal).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        map: Option<crate::tabular::TabularMap>,
    },
    /// CSV history import (R-3-12).
    Csv {
        /// `.csv` path.
        path: PathBuf,
        /// The confirmed mapping (absent = use the mapper's proposal).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        map: Option<crate::tabular::TabularMap>,
    },
    /// Health export import — Takeout dir or `export.xml` (not yet implemented).
    Health {
        /// Path to the archive/directory/export file.
        path: PathBuf,
    },
}

impl PreflightRequest {
    /// The `import_batches.source_kind` this request will commit under.
    #[must_use]
    pub const fn source_kind(&self) -> SourceKind {
        match self {
            Self::Folder { .. } => SourceKind::Folder,
            Self::Workbook { .. } => SourceKind::Spreadsheet,
            Self::Csv { .. } => SourceKind::Csv,
            Self::Health { .. } => SourceKind::HealthExport,
        }
    }
}

/// Preflight response: the staged plan for the review step (R-3-1).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PreflightResponse {
    /// What the commit will create — shown in review, posted back to commit.
    pub plan: StagedPlan,
}

/// What a commit will create — review payload *and* commit input (R-3-1).
///
/// Every entity carries `selected`: the review step toggles items, and
/// commit honors the toggles (deselecting the program cancels the whole
/// import — nothing is created without a confirm).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StagedPlan {
    /// Correlates preflight → commit → task events.
    pub plan_id: Uuid,
    /// The adapter that produced this plan.
    pub source_kind: SourceKind,
    /// Fingerprint of the input (folder: sha256 over the sorted file
    /// manifest) — becomes `import_batches.file_checksum`; identical input
    /// short-circuits to "0 created, N skipped" (R-3-13).
    pub input_checksum: String,
    /// Human-readable input location (folder path / file name).
    pub source_detail: String,
    /// Storage device to register so availability tracks mounts (R-2-4).
    pub device: Option<StagedDevice>,
    /// The program this input creates.
    pub program: Option<StagedProgram>,
    /// Workouts (folder: one per video/audio file).
    pub workouts: Vec<StagedWorkout>,
    /// Media references — videos/audio, documents, images (one per file that
    /// becomes content; unsupported files are warned about, not staged).
    pub media: Vec<StagedMedia>,
    /// Supporting content — file-backed documents/images (R-2-5).
    pub supporting: Vec<StagedSupporting>,
    /// Calendars to create (folder: sequential suggestion, origin `hand`).
    pub calendars: Vec<StagedCalendar>,
    /// Tracking history rows — one per dated activity (tabular `history`
    /// segment, R-3-12). Empty for structural imports.
    #[serde(default)]
    pub logs: Vec<StagedLog>,
    /// Calendar/README files detected but not yet extracted (R-3-5, later).
    pub calendar_sources: Vec<String>,
    /// Review-visible notes: ignored files, parsing quirks (R-2-6).
    pub warnings: Vec<String>,
}

/// A storage device registration (R-2-4, PRD §2.7) — local-only table.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct StagedDevice {
    /// Review toggle (default true).
    pub selected: bool,
    /// Display name (volume name for removable/network mounts).
    pub name: String,
    /// `local` | `usb` | `network`.
    pub device_type: DeviceType,
    /// Mount point the media lives under (availability is resolved per mount).
    pub mount_path: String,
}

/// `storage_devices.device_type` (DDL check).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DeviceType {
    /// The boot/internal disk.
    Local,
    /// Removable media (USB/HDD/SD).
    Usb,
    /// Network mount (NAS, SMB share).
    Network,
}

/// A staged program (PRD §2.2).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StagedProgram {
    /// Deterministic id (`UUIDv5` over the input checksum).
    pub id: Uuid,
    /// Review toggle (default true); deselecting cancels the whole plan.
    pub selected: bool,
    /// Program name (natural key `(user_id, name)` among non-deleted rows).
    pub name: String,
    /// Optional description.
    pub description: Option<String>,
    /// Tags (subfolder context, parsed hints).
    pub tags: Vec<String>,
}

/// A staged workout (PRD §2.3).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StagedWorkout {
    /// Deterministic id.
    pub id: Uuid,
    /// Review toggle (default true).
    pub selected: bool,
    /// Workout name (from the file name; natural key `(user_id, program_id, name)`).
    pub name: String,
    /// Duration in whole minutes (from the media probe; R-3-2 AC).
    pub duration_minutes: Option<i32>,
    /// Subfolder path segments + parsed day hints (reviewable — R-3-2).
    pub tags: Vec<String>,
    /// Display/calendar order (appearance order for folder imports).
    pub sort_order: i32,
    /// Index into [`StagedPlan::media`] — the file backing this workout.
    pub media_index: Option<usize>,
}

/// A staged media reference (PRD §2.7) — a file the user owns, never the
/// media itself.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StagedMedia {
    /// Deterministic id.
    pub id: Uuid,
    /// Review toggle (default true).
    pub selected: bool,
    /// Absolute path to the file (commit stores it verbatim).
    pub file_path: String,
    /// Size in bytes.
    pub file_size_bytes: i64,
    /// Lowercased extension without the dot (e.g. `"mp4"`).
    pub file_format: String,
    /// Probed duration in seconds, when available (R-3-2).
    pub duration_sec: Option<i32>,
}

/// A staged supporting-content item (R-2-5) — file-backed reading material.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StagedSupporting {
    /// Deterministic id.
    pub id: Uuid,
    /// Review toggle (default true).
    pub selected: bool,
    /// Title (file name stem, cleaned).
    pub title: String,
    /// Detected kind from the file name (R-2-5: kind detected).
    pub kind: SupportingKind,
    /// Index into [`StagedPlan::media`] — the file backing this item.
    pub media_index: Option<usize>,
}

/// `supporting_content.kind` (DDL check).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SupportingKind {
    /// Meal plans, macro guides.
    Nutrition,
    /// Program handbooks, general guides.
    Guidelines,
    /// Equipment lists, "what you need" notes.
    Equipment,
    /// Form/technique notes.
    Technique,
    /// Anything else.
    Other,
}

/// `calendars.origin` (DDL check).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[allow(
    non_camel_case_types,
    reason = "variant names are the DDL check values"
)]
pub enum CalendarOrigin {
    /// Shipped with the program.
    builtin,
    /// OCR/PDF extraction.
    extracted,
    /// Web search.
    searched,
    /// User/import-created (sequential suggestion).
    hand,
    /// Adopted from the catalog.
    catalog,
}

/// A staged calendar (PRD §2.6).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StagedCalendar {
    /// Deterministic id.
    pub id: Uuid,
    /// Review toggle (default true).
    pub selected: bool,
    /// Calendar name.
    pub name: String,
    /// Where it comes from.
    pub origin: CalendarOrigin,
    /// Total weeks.
    pub duration_weeks: Option<i32>,
    /// Days per week.
    pub days_per_week: Option<i32>,
    /// Ordered entries.
    pub entries: Vec<StagedEntry>,
}

/// A staged calendar entry: week/day/session → workout (index into
/// [`StagedPlan::workouts`]; `None` = rest/notes-only).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct StagedEntry {
    /// Deterministic id.
    pub id: Uuid,
    /// Week number (1-based).
    pub week_number: i32,
    /// Day of week 1=Mon … 7=Sun.
    pub day_of_week: i32,
    /// Session order within the day (legacy multi-session days).
    pub session_number: i32,
    /// Which staged workout this day points at.
    pub workout_index: Option<usize>,
}

/// A staged tracking-history row (R-3-12) — one dated activity.
///
/// Legacy logs reference activities *by name*; the link to a workout is
/// proposed at preflight (reviewed name matching) and `workout_index` records
/// it. Unmatched rows keep `workout_index = None` and persist as ad-hoc logs,
/// preserving the legacy name in `ad_hoc_name`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StagedLog {
    /// Deterministic id.
    pub id: Uuid,
    /// Keep this row in the import (review toggle).
    pub selected: bool,
    /// The activity's local date (`YYYY-MM-DD`, device-local per OQ-6).
    pub logged_on: String,
    /// The activity name as written in the source.
    pub activity: String,
    /// The program name as written (used for matching + provenance).
    pub program_name: Option<String>,
    /// Index into [`StagedPlan::workouts`] when name matching found a link.
    pub workout_index: Option<usize>,
    /// Matched program, when the row resolves to a staged program.
    pub program_index: Option<usize>,
    /// Proposed link to an existing library workout (R-3-12).
    ///
    /// The adapter stages the row by name only; the daemon fills this in
    /// afterwards by matching against the user's library. `accepted` is the
    /// review toggle — declining it leaves the row ad-hoc without losing the
    /// proposal. Absent ⇒ nothing similar exists in the library.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub link: Option<StagedLogLink>,
    /// Duration in minutes, when the source encoded one.
    pub duration_minutes: Option<i32>,
    /// Start time of day (`HH:MM`) when known.
    pub started_at: Option<String>,
    /// End time of day (`HH:MM`) when known.
    pub stopped_at: Option<String>,
    /// Energy level 1–5, when assessed.
    pub energy_level: Option<i32>,
    /// Free-text notes.
    pub notes: Option<String>,
    /// Activity tags (split multi-value categories).
    pub tags: Vec<String>,
    /// Per-exercise sets, when the source carried them (`workout_log_sets`).
    pub sets: Vec<StagedLogSet>,
}

/// How a history row's name was matched to a library workout (R-3-12).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MatchMethod {
    /// Normalized name equality (`Accelerator` = `accelerator`).
    Exact,
    /// The name is a stored alias for the workout.
    Alias,
    /// Similarity above the suggestion floor — needs review unless the score is
    /// high enough *and* unambiguous.
    Fuzzy,
}

impl MatchMethod {
    /// The value shown in the review grid / import report.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Exact => "exact",
            Self::Alias => "alias",
            Self::Fuzzy => "fuzzy",
        }
    }
}

/// A workout the owner already has, as the linker sees it.
///
/// Loaded by `kata-db` from `content_workouts` (+ `content_workout_aliases`),
/// consumed by `kata-import`'s matcher — the two crates share the type rather
/// than the database layer importing the adapter crate.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LibraryWorkout {
    /// The `content_workouts` id.
    pub id: Uuid,
    /// The stored name (`Accelerator`).
    pub name: String,
    /// Its program, when it belongs to one.
    pub program_id: Option<Uuid>,
    /// The program's name (`P90X3`).
    pub program_name: Option<String>,
    /// Alternate names the workout is known by (`content_workout_aliases`).
    pub aliases: Vec<String>,
}

/// A workout the library could link a history row to, with its score.
///
/// The top candidate is [`StagedLogLink`]; the runners-up are kept so review
/// can offer a different pick without re-running the matcher.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MatchCandidate {
    /// The library workout's id.
    pub workout_id: Uuid,
    /// Its name, as stored in the library.
    pub workout_name: String,
    /// Its program, when the workout belongs to one.
    pub program_id: Option<Uuid>,
    /// The program's name (for display + scoping).
    pub program_name: Option<String>,
    /// 0.0–1.0 similarity to the row's activity name.
    pub score: f32,
}

/// A proposed link between a staged history row and a library workout.
///
/// Only `accepted` links reach `workout_logs.workout_id`; the rest stay
/// ad-hoc with the legacy name preserved in `ad_hoc_name`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StagedLogLink {
    /// The library workout the row resolves to.
    pub workout_id: Uuid,
    /// Its name (review display).
    pub workout_name: String,
    /// Its program, when it belongs to one (copied onto the log).
    pub program_id: Option<Uuid>,
    /// The program's name.
    pub program_name: Option<String>,
    /// 0.0–1.0 confidence in the match.
    pub confidence: f32,
    /// How the match was made.
    pub method: MatchMethod,
    /// Review toggle: keep the link. `false` ⇒ the row imports as ad-hoc.
    pub accepted: bool,
    /// Other plausible candidates, best first (empty when unambiguous).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub alternatives: Vec<MatchCandidate>,
}

/// How a history plan's rows link to the library — the review's headline
/// (R-3-12: "linked/unmatched counts").
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct LinkCounts {
    /// Selected rows whose link survived review.
    pub linked: usize,
    /// Selected rows imported as free-form activities.
    pub ad_hoc: usize,
    /// Rows with a proposal the review has not accepted yet.
    pub needs_review: usize,
}

impl LinkCounts {
    /// Selected rows in total (every row is either linked or ad-hoc).
    #[must_use]
    pub const fn total(&self) -> usize {
        self.linked + self.ad_hoc
    }
}

/// One exercise set inside a staged log (`workout_log_sets`) — CSV/`Sets`+`Reps`
/// history rows, or a menu item's portion.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StagedLogSet {
    /// Deterministic id.
    pub id: Uuid,
    /// 1-based set number.
    pub set_number: i32,
    /// The exercise/activity as written.
    pub exercise: String,
    /// Reps as text — fuzzy values (`6-8`, `Max-2`) are preserved (R-2-6).
    pub reps: Option<String>,
    /// Weight/load as text (units vary by source).
    pub weight: Option<String>,
    /// Duration of the set, when known.
    pub duration_sec: Option<i32>,
    /// Notes for the set.
    pub notes: Option<String>,
}

/// What the plan would create — the review screen's entity counts (R-3-1 AC:
/// "Import preview lists entity counts and samples").
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlanCounts {
    /// Programs (0 or 1 for folder imports).
    pub programs: usize,
    /// Workouts.
    pub workouts: usize,
    /// Media references.
    pub media: usize,
    /// Supporting content.
    pub supporting: usize,
    /// Calendars.
    pub calendars: usize,
    /// Calendar entries.
    pub entries: usize,
    /// Storage devices.
    pub storage_devices: usize,
    /// Tracking-history rows (`workout_logs`).
    #[serde(default)]
    pub logs: usize,
    /// Log exercise sets (`workout_log_sets`).
    #[serde(default)]
    pub log_sets: usize,
}

impl PlanCounts {
    /// Total entities across all kinds.
    #[must_use]
    pub const fn total(&self) -> usize {
        self.programs
            + self.workouts
            + self.media
            + self.supporting
            + self.calendars
            + self.entries
            + self.storage_devices
            + self.logs
            + self.log_sets
    }

    /// True when nothing but history rows/sets would be created — the shape of
    /// a tabular history import (`kata import csv …`).
    #[must_use]
    pub const fn is_history_only(&self) -> bool {
        self.logs + self.log_sets > 0
            && self.programs + self.workouts + self.media + self.supporting + self.calendars == 0
    }
}

impl StagedPlan {
    /// Counts of what a commit of *this* plan (with its current toggles)
    /// would create — the single source of truth shared by the review print
    /// and the commit outcome's "skipped" semantics.
    ///
    /// Two shapes are legal:
    ///
    /// - **Structural** (`program` present): deselecting the program cancels
    ///   everything (counts all zero) — nothing is created without it.
    /// - **History** (`program` absent, `logs` present): the logs are the
    ///   payload; there is no program to deselect.
    ///
    /// A plan with neither is empty.
    #[must_use]
    pub fn counts(&self) -> PlanCounts {
        let has_program = self.program.is_some();
        let structural = self.program.as_ref().is_some_and(|p| p.selected);
        if has_program && !structural {
            // A structural import is cancelled by deselecting its program.
            return PlanCounts::default();
        }

        let mut counts = PlanCounts {
            programs: usize::from(structural),
            calendars: self.calendars.iter().filter(|c| c.selected).count(),
            logs: self.logs.iter().filter(|l| l.selected).count(),
            log_sets: self
                .logs
                .iter()
                .filter(|l| l.selected)
                .map(|l| l.sets.len())
                .sum(),
            ..PlanCounts::default()
        };

        // A media file counts when it backs a selected workout or a selected
        // supporting item (or stands alone, selected).
        let backs_selected = |idx: usize| {
            self.workouts
                .iter()
                .any(|w| w.media_index == Some(idx) && w.selected)
                || self
                    .supporting
                    .iter()
                    .any(|s| s.media_index == Some(idx) && s.selected)
        };

        counts.workouts = self.workouts.iter().filter(|w| w.selected).count();
        counts.supporting = self.supporting.iter().filter(|s| s.selected).count();
        // Only media that backs selected content is created — a file that
        // becomes neither a workout nor supporting content is not staged.
        counts.media = self
            .media
            .iter()
            .enumerate()
            .filter(|(idx, _)| backs_selected(*idx))
            .count();
        counts.storage_devices =
            usize::from(self.device.as_ref().is_some_and(|d| d.selected) && counts.total() > 0);

        counts.entries = self
            .calendars
            .iter()
            .filter(|c| c.selected)
            .map(|c| {
                c.entries
                    .iter()
                    .filter(|e| {
                        e.workout_index
                            .is_none_or(|i| self.workouts.get(i).is_some_and(|w| w.selected))
                    })
                    .count()
            })
            .sum();
        counts
    }

    /// How the selected history rows link to the library (R-3-12).
    ///
    /// Derived from the rows themselves, so review, CLI output, and the import
    /// report never disagree about "linked vs ad-hoc".
    #[must_use]
    pub fn link_counts(&self) -> LinkCounts {
        let selected = self.logs.iter().filter(|l| l.selected);
        let mut counts = LinkCounts::default();
        for log in selected {
            match &log.link {
                Some(link) if link.accepted => counts.linked += 1,
                Some(_) => {
                    counts.ad_hoc += 1;
                    counts.needs_review += 1;
                }
                None => counts.ad_hoc += 1,
            }
        }
        counts
    }
}

/// Per-entity counts of a commit — `import_batches.counts` (R-3-13).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct CommitCounts {
    /// What this run inserted.
    pub created: PlanCounts,
    /// What already existed (natural keys) or was deselected.
    pub skipped: PlanCounts,
}

/// The outcome of a commit — review completion screen + `kata batches` (R-3-13).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CommitOutcome {
    /// The `import_batches` row; `None` when nothing was selected (nothing
    /// created, no batch recorded).
    pub batch_id: Option<Uuid>,
    /// Input identical to a completed earlier import: everything skipped.
    pub duplicate: bool,
    /// Per-entity created/skipped counts.
    pub counts: CommitCounts,
    /// Review-visible notes carried through (ignored files etc.).
    pub warnings: Vec<String>,
}

/// One `import_batches` row, as shown in the settings/batch list (R-3-13).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BatchSummary {
    /// The batch row's id.
    pub id: Uuid,
    /// The adapter that ran (`folder`, `csv`, `health_export`, …).
    pub source_kind: SourceKind,
    /// Where the input came from (JSON detail, `null` when unknown).
    pub source_detail: Option<serde_json::Value>,
    /// File or folder name imported.
    pub file_name: Option<String>,
    /// `running` | `completed` | `failed`.
    pub status: String,
    /// When the run started (ISO-8601 text, as stored).
    pub started_at: String,
    /// When the run finished, when it did.
    pub finished_at: Option<String>,
    /// Per-entity created/skipped counts.
    pub counts: CommitCounts,
    /// Adapter notes (warnings etc.).
    pub report: Option<serde_json::Value>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn source_kind_strings_match_the_ddl_check() {
        for (kind, text) in [
            (SourceKind::Folder, "folder"),
            (SourceKind::LegacyTracker, "legacy_tracker"),
            (SourceKind::HealthExport, "health_export"),
            (SourceKind::Manual, "manual"),
        ] {
            assert_eq!(kind.as_str(), text);
            let json = serde_json::to_string(&kind).unwrap();
            assert_eq!(json, format!("\"{text}\""));
        }
    }

    #[test]
    fn preflight_request_tagging_matches_the_wire_contract() {
        let req = PreflightRequest::Folder {
            path: PathBuf::from("/tmp/x"),
        };
        let json = serde_json::to_string(&req).unwrap();
        assert!(json.starts_with(r#"{"kind":"folder","#));
        let back: PreflightRequest = serde_json::from_str(&json).unwrap();
        assert_eq!(back, req);
        assert_eq!(back.source_kind(), SourceKind::Folder);
    }

    #[test]
    fn staged_ids_are_deterministic() {
        let a = staged_id("abc", "workout", "Combat 30 Kick Start");
        let b = staged_id("abc", "workout", "Combat 30 Kick Start");
        let c = staged_id("def", "workout", "Combat 30 Kick Start");
        assert_eq!(a, b, "same input ⇒ same id (pure preflight)");
        assert_ne!(a, c, "different input ⇒ different id");
        assert_ne!(
            a,
            staged_id("abc", "media", "Combat 30 Kick Start"),
            "role participates"
        );
    }

    fn two_workout_plan() -> StagedPlan {
        StagedPlan {
            plan_id: staged_id("sum", "plan", "/x"),
            source_kind: SourceKind::Folder,
            input_checksum: "sum".into(),
            source_detail: "/x".into(),
            device: Some(StagedDevice {
                selected: true,
                name: "Local disk".into(),
                device_type: DeviceType::Local,
                mount_path: "/".into(),
            }),
            program: Some(StagedProgram {
                id: staged_id("sum", "program", "P"),
                selected: true,
                name: "P".into(),
                description: None,
                tags: vec![],
            }),
            workouts: vec![
                StagedWorkout {
                    id: staged_id("sum", "workout", "W1"),
                    selected: true,
                    name: "W1".into(),
                    duration_minutes: Some(30),
                    tags: vec![],
                    sort_order: 1,
                    media_index: Some(0),
                },
                StagedWorkout {
                    id: staged_id("sum", "workout", "W2"),
                    selected: true,
                    name: "W2".into(),
                    duration_minutes: Some(30),
                    tags: vec![],
                    sort_order: 2,
                    media_index: Some(1),
                },
            ],
            media: vec![
                StagedMedia {
                    id: staged_id("sum", "media", "w1.mp4"),
                    selected: true,
                    file_path: "/x/w1.mp4".into(),
                    file_size_bytes: 10,
                    file_format: "mp4".into(),
                    duration_sec: Some(1800),
                },
                StagedMedia {
                    id: staged_id("sum", "media", "w2.mp4"),
                    selected: true,
                    file_path: "/x/w2.mp4".into(),
                    file_size_bytes: 10,
                    file_format: "mp4".into(),
                    duration_sec: Some(1800),
                },
                StagedMedia {
                    id: staged_id("sum", "media", "guide.pdf"),
                    selected: true,
                    file_path: "/x/guide.pdf".into(),
                    file_size_bytes: 5,
                    file_format: "pdf".into(),
                    duration_sec: None,
                },
            ],
            supporting: vec![StagedSupporting {
                id: staged_id("sum", "supporting", "Guide"),
                selected: true,
                title: "Guide".into(),
                kind: SupportingKind::Guidelines,
                media_index: Some(2),
            }],
            calendars: vec![StagedCalendar {
                id: staged_id("sum", "calendar", "P"),
                selected: true,
                name: "P".into(),
                origin: CalendarOrigin::hand,
                duration_weeks: Some(1),
                days_per_week: Some(2),
                entries: vec![
                    StagedEntry {
                        id: staged_id("sum", "entry", "1"),
                        week_number: 1,
                        day_of_week: 1,
                        session_number: 1,
                        workout_index: Some(0),
                    },
                    StagedEntry {
                        id: staged_id("sum", "entry", "2"),
                        week_number: 1,
                        day_of_week: 2,
                        session_number: 1,
                        workout_index: Some(1),
                    },
                ],
            }],
            calendar_sources: vec![],
            logs: vec![],
            warnings: vec![],
        }
    }

    #[test]
    fn counts_cover_the_full_plan() {
        let counts = two_workout_plan().counts();
        assert_eq!(counts.programs, 1);
        assert_eq!(counts.workouts, 2);
        assert_eq!(counts.media, 3, "2 videos + 1 file-backed doc");
        assert_eq!(counts.supporting, 1);
        assert_eq!(counts.calendars, 1);
        assert_eq!(counts.entries, 2);
        assert_eq!(counts.storage_devices, 1);
    }

    #[test]
    fn deselecting_the_program_cancels_everything() {
        let mut plan = two_workout_plan();
        plan.program.as_mut().unwrap().selected = false;
        assert_eq!(plan.counts(), PlanCounts::default());
    }

    #[test]
    fn deselecting_a_workout_drops_its_media_and_entries() {
        let mut plan = two_workout_plan();
        plan.workouts[1].selected = false;
        let counts = plan.counts();
        assert_eq!(counts.workouts, 1);
        assert_eq!(counts.media, 2, "W2's video no longer backed");
        assert_eq!(counts.programs, 1, "program itself unaffected");
        assert_eq!(
            counts.entries, 1,
            "the entry pointing at the deselected workout is skipped"
        );
    }

    #[test]
    fn plan_roundtrips_as_json() {
        let plan = two_workout_plan();
        let json = serde_json::to_string(&plan).unwrap();
        let back: StagedPlan = serde_json::from_str(&json).unwrap();
        assert_eq!(back, plan);
        assert!(json.contains(r#""origin":"hand""#));
        assert!(json.contains(r#""kind":"guidelines""#));
    }

    /// A history-only plan (no program): logs are the payload and the
    /// structural "deselecting the program cancels everything" rule does not
    /// apply to it.
    fn history_only_plan() -> StagedPlan {
        let mut plan = two_workout_plan();
        plan.source_kind = SourceKind::Csv;
        plan.program = None;
        plan.workouts = vec![];
        plan.media = vec![];
        plan.supporting = vec![];
        plan.calendars = vec![];
        plan.device = None;
        plan.logs = vec![
            StagedLog {
                id: staged_id("sum", "log", "2026-02-18 Lower Body Strength"),
                selected: true,
                logged_on: "2026-02-18".into(),
                activity: "Lower Body Strength".into(),
                program_name: None,
                workout_index: None,
                program_index: None,
                link: None,
                duration_minutes: Some(45),
                started_at: None,
                stopped_at: None,
                energy_level: Some(3),
                notes: None,
                tags: vec![],
                sets: vec![
                    StagedLogSet {
                        id: staged_id("sum", "logset", "2026-02-18 squat 1"),
                        set_number: 1,
                        exercise: "Squat".into(),
                        reps: Some("5".into()),
                        weight: None,
                        duration_sec: None,
                        notes: None,
                    },
                    StagedLogSet {
                        id: staged_id("sum", "logset", "2026-02-18 squat 2"),
                        set_number: 2,
                        exercise: "Squat".into(),
                        reps: Some("6-8".into()),
                        weight: None,
                        duration_sec: None,
                        notes: None,
                    },
                ],
            },
            StagedLog {
                id: staged_id("sum", "log", "2026-02-18 run"),
                selected: false,
                logged_on: "2026-02-18".into(),
                activity: "Run".into(),
                program_name: None,
                workout_index: None,
                program_index: None,
                link: None,
                duration_minutes: Some(30),
                started_at: None,
                stopped_at: None,
                energy_level: None,
                notes: None,
                tags: vec![],
                sets: vec![],
            },
        ];
        plan
    }

    #[test]
    fn history_only_plan_counts_its_logs() {
        let counts = history_only_plan().counts();
        assert_eq!(counts.programs, 0, "no program to create");
        assert_eq!(counts.logs, 1, "the deselected log is excluded");
        assert_eq!(counts.log_sets, 2);
        assert_eq!(counts.total(), 3);
    }

    #[test]
    fn history_only_plan_has_no_program_to_cancel_it() {
        // Unlike a structural plan, a history plan with no program still
        // counts — there is nothing to deselect.
        let plan = history_only_plan();
        assert!(plan.program.is_none());
        assert!(plan.counts().is_history_only());
    }
}
