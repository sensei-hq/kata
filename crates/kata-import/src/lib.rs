//! Import source adapters.
//!
//! One adapter per source (R-3-4): `discover(input) → StagedPlan` — a **pure**
//! preflight that writes nothing. The daemon runs it, the user reviews the
//! plan (R-3-1), and only the review confirm commits it (via `kata-db`).
//! New sources (`YouTube`, site, health exports) are new adapters here, never
//! orchestrator changes.
//!
//! Adapters are DB-agnostic and filesystem-light on purpose: they depend only
//! on `kata-core` (wire types) and `media-scan` (discovery), so they are
//! unit-testable against synthetic trees.

#![forbid(unsafe_code)]

mod csv;
mod folder;
mod linking;
mod tabular;

pub use csv::{discover_csv, parse_csv, survey_csv};
pub use folder::discover_folder;
pub use linking::{LinkReport, link_plan, normalize_name};
pub use tabular::{RawTable, survey_table};

use std::path::{Path, PathBuf};

/// Adapter errors — mapped to HTTP responses by the daemon (422 for bad
/// input, 500 otherwise).
#[derive(Debug, thiserror::Error)]
pub enum ImportError {
    /// The input path is not an existing directory.
    #[error("{0} is not a directory")]
    NotADirectory(PathBuf),
    /// The input path is not a readable file.
    #[error("{0} is not a readable file")]
    NotAFile(PathBuf),
    /// The scan failed (permission, vanished path, …).
    #[error(transparent)]
    Scan(#[from] media_scan::ScanError),
    /// The path could not be resolved to an absolute path.
    #[error("cannot resolve {0}: {1}")]
    Canonicalize(PathBuf, #[source] std::io::Error),
    /// The file could not be read.
    #[error("cannot read {0}: {1}")]
    Read(PathBuf, #[source] std::io::Error),
}

/// True when `err` is a "your input was wrong" error (→ 422, not 500).
#[must_use]
pub const fn is_user_error(err: &ImportError) -> bool {
    matches!(
        err,
        ImportError::NotADirectory(_)
            | ImportError::NotAFile(_)
            | ImportError::Scan(media_scan::ScanError::NotADirectory(_))
    )
}

/// Read a file, mapping IO failures to a user-facing error.
pub(crate) fn read_file(path: &Path) -> Result<Vec<u8>, ImportError> {
    if !path.is_file() {
        return Err(ImportError::NotAFile(path.to_path_buf()));
    }
    std::fs::read(path).map_err(|e| ImportError::Read(path.to_path_buf(), e))
}

/// sha256 of raw bytes, hex-encoded — the identity a tabular import commits
/// under (`import_batches.file_checksum`).
pub(crate) fn fingerprint_bytes(bytes: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

/// Title-cleanup shared by adapters: file stem → readable name.
pub(crate) fn clean_stem(stem: &str) -> String {
    let spaced = stem.replace('_', " ");
    spaced.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Relative display path of `path` under `root` (forward-slash style, for
/// stable tags/warnings regardless of platform separators).
pub(crate) fn rel_path(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .unwrap_or(path)
        .components()
        .map(|c| c.as_os_str().to_string_lossy().into_owned())
        .collect::<Vec<_>>()
        .join("/")
}

// ---------------------------------------------------------------------------
// Legacy value normalization (R-2-6). The legacy trackers encode dates and
// durations in Excel's own conventions; these are the shared decoders.
// ---------------------------------------------------------------------------

/// Decode a date cell to `YYYY-MM-DD`.
///
/// Accepts ISO (`2026-02-18`), day-first slashed (`18/02/2026`), and Excel's
/// 1900 date serial (`44197`, optionally with a time fraction, which is
/// dropped). Returns `None` for anything else — the caller warns.
#[must_use]
pub(crate) fn normalize_date(raw: &str) -> Option<String> {
    let text = raw.trim();
    if let Some(date) = parse_calendar_date(text) {
        return Some(date);
    }
    // Excel serial (with or without a time fraction).
    text.parse::<f64>()
        .ok()
        .map(f64::trunc)
        .filter(|serial| (1.0..60_000.0).contains(serial))
        .and_then(excel_serial_to_date)
}

/// `YYYY-MM-DD`, `DD/MM/YYYY`, or `DD-MM-YYYY` → `YYYY-MM-DD`.
///
/// The separator alone doesn't disambiguate (`18-02-2026` vs `2026-02-18`), so
/// the four-digit field decides which end is the year.
fn parse_calendar_date(text: &str) -> Option<String> {
    let sep = if text.contains('/') {
        '/'
    } else if text.contains('-') {
        '-'
    } else {
        return None;
    };
    let parts: Vec<&str> = text.split(sep).collect();
    if parts.len() != 3 {
        return None;
    }
    // Year-first only when the first field is a four-digit year.
    let (y, m, d) = if parts[0].len() == 4 {
        (parts[0], parts[1], parts[2])
    } else {
        (parts[2], parts[1], parts[0])
    };
    let (year, month, day) = (
        y.parse::<i32>().ok()?,
        m.parse::<u32>().ok()?,
        d.parse::<u32>().ok()?,
    );
    // Two-digit years are ambiguous; require four.
    if y.len() != 4 || !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    Some(format!("{year:04}-{month:02}-{day:02}"))
}

/// Excel 1900-system serial → `YYYY-MM-DD`.
///
/// The serial counts days from 1899-12-31, with the historical (buggy) leap
/// day: serials ≥ 60 are one ahead, so the epoch is shifted for those.
/// Callers filter the serial to a sane range first, so the conversion below
/// cannot overflow.
fn excel_serial_to_date(serial: f64) -> Option<String> {
    // Days between the Excel epoch (1899-12-30 here, absorbing the leap bug)
    // and 1970-01-01, for the *civil* conversion below.
    const UNIX_EPOCH_SERIAL: i64 = 25_569;
    let whole = serial.trunc();
    if !(1.0..60_000.0).contains(&whole) {
        return None;
    }
    // The range check above guarantees an exact, in-range i64.
    #[allow(clippy::cast_possible_truncation)]
    let mut days = whole as i64 - UNIX_EPOCH_SERIAL;
    // Serials 1–59 predate the phantom Feb 29 1900 and are one behind.
    if whole < 60.0 {
        days -= 1;
    }
    let (year, month, day) = civil_from_days(days)?;
    Some(format!("{year:04}-{month:02}-{day:02}"))
}

/// Days since 1970-01-01 → (year, month, day), Howard Hinnant's civil
/// algorithm (proleptic Gregorian).
fn civil_from_days(days: i64) -> Option<(i64, u32, u32)> {
    let z = days.checked_add(719_468)?;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097; // [0, 146096]
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365; // [0, 399]
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100); // [0, 365]
    let mp = (5 * doy + 2) / 153; // [0, 11]
    let d = doy - (153 * mp + 2) / 5 + 1; // [1, 31]
    let m = if mp < 10 { mp + 3 } else { mp - 9 }; // [1, 12]
    let year = if m <= 2 { y + 1 } else { y };
    // `m` and `d` are in-range by construction; the conversions still check.
    Some((year, (m).try_into().ok()?, (d).try_into().ok()?))
}

/// Decode Excel time-of-day or a duration to `HH:MM` (start/stop times).
#[must_use]
pub(crate) fn normalize_time_of_day(raw: &str) -> Option<String> {
    let text = raw.trim();
    // Already `HH:MM` or `HH:MM:SS`.
    if let Some((h, rest)) = text.split_once(':') {
        let minutes = rest.split(':').next()?;
        let (h, m): (u32, u32) = (h.parse().ok()?, minutes.parse().ok()?);
        if h < 24 && m < 60 {
            return Some(format!("{h:02}:{m:02}"));
        }
        return None;
    }
    // Excel day-fraction: 0.31111… = 07:28.
    let fraction = text.parse::<f64>().ok()?;
    if !(0.0..1.0).contains(&fraction) || fraction == 0.0 {
        return None;
    }
    // `fraction` ∈ (0, 1) from the guard above ⇒ total ∈ [1, 1439].
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    let total_minutes = (fraction * 24.0 * 60.0).round() as u32;
    Some(format!(
        "{:02}:{:02}",
        total_minutes / 60,
        total_minutes % 60
    ))
}

/// Decode a duration cell to whole minutes.
///
/// Accepts Excel day-fractions (`0.02083…` = 30 min), `mm:ss`/`h:mm:ss`
/// clock text, and plain minutes (`30`, `45 min`).
#[must_use]
pub(crate) fn normalize_duration_minutes(raw: &str) -> Option<i32> {
    let text = raw.trim().to_ascii_lowercase();
    if text.is_empty() {
        return None;
    }
    // `30 min`, `45 mins`, `90 sec`.
    let (number_part, unit) = match text.rsplit_once(' ') {
        Some((n, u)) => (n.trim(), Some(u.trim())),
        None => (text.as_str(), None),
    };
    if let (Some(unit), Ok(value)) = (unit, number_part.parse::<f64>()) {
        match unit {
            "min" | "mins" | "minute" | "minutes" => {
                return Some(rounded_minutes_from(value));
            }
            "sec" | "secs" | "second" | "seconds" => {
                return Some(rounded_minutes_from(value / 60.0));
            }
            "h" | "hr" | "hrs" | "hour" | "hours" => {
                return Some(rounded_minutes_from(value * 60.0));
            }
            _ => {}
        }
    }
    // `mm:ss` / `h:mm:ss`.
    if text.contains(':') {
        let parts: Vec<&str> = text.split(':').collect();
        let seconds: f64 = match parts.as_slice() {
            [m, s] => m.parse::<f64>().ok()? * 60.0 + s.parse::<f64>().ok()?,
            [h, m, s] => {
                h.parse::<f64>().ok()? * 3600.0
                    + m.parse::<f64>().ok()? * 60.0
                    + s.parse::<f64>().ok()?
            }
            _ => return None,
        };
        return Some(rounded_minutes_from(seconds / 60.0));
    }
    // Excel day-fraction (0 < v < 1) or plain minutes.
    let value = text.parse::<f64>().ok()?;
    if value <= 0.0 {
        return None;
    }
    if value < 1.0 {
        return Some(rounded_minutes_from(value * 24.0 * 60.0));
    }
    Some(rounded_minutes_from(value))
}

/// Round a minute count to the nearest non-negative `i32`.
fn rounded_minutes_from(minutes: f64) -> i32 {
    let rounded = minutes.round();
    // Out-of-range, negative, and non-finite values clamp to 0.
    #[allow(clippy::cast_possible_truncation)]
    if rounded.is_finite() && (0.0..=f64::from(i32::MAX)).contains(&rounded) {
        rounded as i32
    } else {
        0
    }
}

/// Split a multi-value tag cell (`MMA, Circuit Training`) into trimmed tags.
#[must_use]
pub(crate) fn split_tags(raw: &str) -> Vec<String> {
    raw.split(',')
        .map(str::trim)
        .filter(|t| !t.is_empty())
        .map(str::to_owned)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_stem_normalizes_separators_and_whitespace() {
        assert_eq!(clean_stem("W2D3_Upper_Fix "), "W2D3 Upper Fix");
        assert_eq!(clean_stem("  a   b  "), "a b");
        assert_eq!(clean_stem("plain"), "plain");
    }

    #[test]
    fn rel_path_is_stable_across_components() {
        let root = Path::new("/p");
        assert_eq!(rel_path(root, Path::new("/p/a/b.mp4")), "a/b.mp4");
        assert_eq!(rel_path(root, Path::new("/p/x.mp4")), "x.mp4");
    }
}

#[cfg(test)]
mod normalization_tests {
    use super::*;

    #[test]
    fn excel_serials_match_the_1900_system() {
        // Cross-checked against Python's 1899-12-30 epoch.
        assert_eq!(normalize_date("44197").as_deref(), Some("2021-01-01"));
        assert_eq!(normalize_date("43447").as_deref(), Some("2018-12-13"));
        assert_eq!(normalize_date("44018").as_deref(), Some("2020-07-06"));
        assert_eq!(normalize_date("43831").as_deref(), Some("2020-01-01"));
        // A serial with a time fraction keeps only the date.
        assert_eq!(normalize_date("44197.5").as_deref(), Some("2021-01-01"));
    }

    #[test]
    fn calendar_dates_round_trip() {
        assert_eq!(normalize_date("2026-02-18").as_deref(), Some("2026-02-18"));
        assert_eq!(normalize_date("18/02/2026").as_deref(), Some("2026-02-18"));
        assert_eq!(normalize_date("18-02-2026").as_deref(), Some("2026-02-18"));
        assert_eq!(normalize_date("not a date"), None);
    }

    #[test]
    fn durations_decode_legacy_encodings() {
        assert_eq!(normalize_duration_minutes("0.0208333333"), Some(30));
        assert_eq!(normalize_duration_minutes("0.0138888888"), Some(20));
        assert_eq!(normalize_duration_minutes("30"), Some(30));
        assert_eq!(normalize_duration_minutes("45 min"), Some(45));
        assert_eq!(normalize_duration_minutes("30:00"), Some(30));
        assert_eq!(normalize_duration_minutes("1:30:00"), Some(90));
        assert_eq!(normalize_duration_minutes(""), None);
    }

    #[test]
    fn times_of_day_decode_to_hh_mm() {
        assert_eq!(
            normalize_time_of_day("0.3111111111").as_deref(),
            Some("07:28")
        );
        assert_eq!(normalize_time_of_day("0.5").as_deref(), Some("12:00"));
        assert_eq!(normalize_time_of_day("07:28:00").as_deref(), Some("07:28"));
        assert_eq!(normalize_time_of_day(""), None);
    }

    #[test]
    fn tags_split_and_trim() {
        assert_eq!(
            split_tags("MMA, Circuit Training, Strength Training"),
            vec!["MMA", "Circuit Training", "Strength Training"]
        );
        assert_eq!(split_tags(" , ").len(), 0);
    }
}
