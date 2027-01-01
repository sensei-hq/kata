//! `media-scan` — filesystem discovery and classification.
//!
//! DB-agnostic on purpose: it walks a directory, classifies every file by
//! extension, and returns a flat list. The daemon (`katad`) then hands results
//! to `kata-db` to persist as media references / workouts (see
//! `docs/specs/import.md` and PRD §3).
//!
//! This is the first implementation of the "local CLI scanner" story: `kata-cli`
//! calls the daemon, which runs this pipeline.

#![forbid(unsafe_code)]

use std::path::{Path, PathBuf};
use walkdir::WalkDir;

/// Broad content classification of a discovered file.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MediaKind {
    /// Video files — become workouts (PRD §2.3).
    Video,
    /// Audio — guided sessions, meditation, or source for derivation (PRD §3.6).
    Audio,
    /// Images — cover art, calendar screenshots, progress photos.
    Image,
    /// Documents — PDF calendars, nutrition guides, spreadsheets (PRD §2.8).
    Document,
    /// Anything not recognized.
    Other,
}

/// One discovered file.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct ScannedFile {
    /// Absolute (or as-walked) path to the file.
    pub path: PathBuf,
    /// Lowercase extension, without the dot.
    pub extension: String,
    /// Broad classification.
    pub kind: MediaKind,
    /// Size in bytes.
    pub size_bytes: u64,
}

/// Errors produced by [`scan`].
#[derive(Debug, thiserror::Error)]
pub enum ScanError {
    /// The given root is not a directory.
    #[error("not a directory: {0}")]
    NotADirectory(PathBuf),
    /// An I/O error occurred while walking.
    #[error("walk error at {path}: {source}")]
    Walk {
        /// Path that failed.
        path: PathBuf,
        /// Underlying error.
        source: walkdir::Error,
    },
}

const VIDEO: &[&str] = &[
    "mp4", "mkv", "avi", "mov", "webm", "m4v", "wmv", "flv", "mpg", "mpeg", "ts",
];

/// Saturating `u64 → i64` for file sizes (media files never approach
/// `i64::MAX` bytes; saturating keeps the conversion total).
#[must_use]
pub const fn as_i64(value: u64) -> i64 {
    if value > i64::MAX as u64 {
        i64::MAX
    } else {
        value.cast_signed()
    }
}

/// Saturating `usize → i32` for counts/orderings.
#[must_use]
pub fn as_i32(value: usize) -> i32 {
    i32::try_from(value).unwrap_or(i32::MAX)
}

/// Nearest whole second (saturating), for `duration_sec` columns.
#[must_use]
pub fn rounded_secs(seconds: f64) -> i32 {
    if seconds.is_nan() {
        return 0;
    }
    // In-range clamp keeps the (lossy by definition) rounding total.
    #[allow(
        clippy::cast_possible_truncation,
        reason = "clamped to i32 range above"
    )]
    let secs = seconds
        .round()
        .clamp(f64::from(i32::MIN), f64::from(i32::MAX)) as i32;
    secs
}

/// Nearest whole minute (saturating), for `duration_minutes` columns.
#[must_use]
pub fn rounded_minutes(seconds: f64) -> i32 {
    rounded_secs(seconds / 60.0)
}
const AUDIO: &[&str] = &["mp3", "m4a", "flac", "wav", "aac", "ogg", "opus", "wma"];
const IMAGE: &[&str] = &[
    "jpg", "jpeg", "png", "gif", "webp", "bmp", "heic", "avif", "svg",
];
const DOCUMENT: &[&str] = &[
    "pdf", "txt", "md", "epub", "mobi", "doc", "docx", "csv", "tsv", "xlsx", "json", "yaml", "yml",
];

/// Classify a file by its (lowercase, dotless) extension.
///
/// # Examples
///
/// ```
/// use media_scan::{classify_extension, MediaKind};
/// assert_eq!(classify_extension("mp4"), MediaKind::Video);
/// assert_eq!(classify_extension("pdf"), MediaKind::Document);
/// ```
#[must_use]
pub fn classify_extension(ext: &str) -> MediaKind {
    let e = ext.trim_start_matches('.').to_ascii_lowercase();
    if VIDEO.contains(&e.as_str()) {
        MediaKind::Video
    } else if AUDIO.contains(&e.as_str()) {
        MediaKind::Audio
    } else if IMAGE.contains(&e.as_str()) {
        MediaKind::Image
    } else if DOCUMENT.contains(&e.as_str()) {
        MediaKind::Document
    } else {
        MediaKind::Other
    }
}

/// Recursively discover and classify files under `root`.
///
/// Hidden directories (leading `.`) are skipped so `.git`, `.DS_Store`, etc. do
/// not pollute the library.
///
/// # Errors
///
/// Returns [`ScanError::NotADirectory`] if `root` is not a directory, or
/// [`ScanError::Walk`] if the walk fails.
pub fn scan(root: &Path) -> Result<Vec<ScannedFile>, ScanError> {
    if !root.is_dir() {
        return Err(ScanError::NotADirectory(root.to_path_buf()));
    }

    let mut out = Vec::new();
    for entry in WalkDir::new(root)
        .into_iter()
        .filter_entry(|e| e.depth() == 0 || !is_hidden_name(e.file_name()))
    {
        let entry = entry.map_err(|e| ScanError::Walk {
            path: e.path().map_or_else(PathBuf::new, Path::to_path_buf),
            source: e,
        })?;

        if !entry.file_type().is_file() {
            continue;
        }

        let path = entry.path();
        let extension = path
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();

        let size_bytes = entry.metadata().map_or(0, |m| m.len());

        out.push(ScannedFile {
            path: path.to_path_buf(),
            kind: classify_extension(&extension),
            extension,
            size_bytes,
        });
    }

    Ok(out)
}

/// An entry is hidden if its file name starts with `.` (`.git`, `.DS_Store`, …).
fn is_hidden_name(name: &std::ffi::OsStr) -> bool {
    name.to_string_lossy().starts_with('.')
}

/// Best-effort media duration in seconds, via `ffprobe` on `PATH`.
///
/// Duration is an enhancement, never a blocker (PRD §3.2: durations populated
/// automatically *where possible*): returns `None` when ffprobe is missing,
/// the file cannot be read, or the output is not a number.
#[must_use]
pub fn ffprobe_duration_sec(path: &Path) -> Option<f64> {
    let output = std::process::Command::new("ffprobe")
        .args([
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "csv=p=0",
        ])
        .arg(path)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    String::from_utf8_lossy(&output.stdout).trim().parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    /// True when `ffprobe` answers on this machine (skips the probe test).
    fn ffprobe_available() -> bool {
        std::process::Command::new("ffprobe")
            .arg("-version")
            .output()
            .is_ok_and(|o| o.status.success())
    }

    /// Write a minimal valid PCM WAV of `seconds` at 8 kHz mono 16-bit.
    fn write_test_wav(path: &Path, seconds: u32) {
        let rate: u32 = 8000;
        let data_len: u32 = rate * seconds * 2;
        let mut buf = Vec::with_capacity(44 + data_len as usize);
        buf.extend_from_slice(b"RIFF");
        buf.extend_from_slice(&(36 + data_len).to_le_bytes());
        buf.extend_from_slice(b"WAVEfmt ");
        buf.extend_from_slice(&16u32.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes()); // PCM
        buf.extend_from_slice(&1u16.to_le_bytes()); // mono
        buf.extend_from_slice(&rate.to_le_bytes());
        buf.extend_from_slice(&(rate * 2).to_le_bytes()); // byte rate
        buf.extend_from_slice(&2u16.to_le_bytes()); // block align
        buf.extend_from_slice(&16u16.to_le_bytes()); // bits
        buf.extend_from_slice(b"data");
        buf.extend_from_slice(&data_len.to_le_bytes());
        buf.resize(44 + data_len as usize, 0);
        std::fs::write(path, buf).unwrap();
    }
    #[test]
    fn classifies_video_audio_image_document() {
        assert_eq!(classify_extension("mp4"), MediaKind::Video);
        assert_eq!(classify_extension("MKV"), MediaKind::Video);
        assert_eq!(classify_extension("m4a"), MediaKind::Audio);
        assert_eq!(classify_extension("png"), MediaKind::Image);
        assert_eq!(classify_extension("pdf"), MediaKind::Document);
        assert_eq!(classify_extension("md"), MediaKind::Document);
    }

    #[test]
    fn classifies_unknown_as_other() {
        assert_eq!(classify_extension("xyz"), MediaKind::Other);
        assert_eq!(classify_extension(""), MediaKind::Other);
    }

    #[test]
    fn strips_leading_dot_on_extension() {
        assert_eq!(classify_extension(".mp4"), MediaKind::Video);
    }

    #[test]
    fn scan_finds_and_classifies_files() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("workout.mp4"), b"v").unwrap();
        fs::write(dir.path().join("audio.m4a"), b"a").unwrap();
        fs::write(dir.path().join("calendar.pdf"), b"p").unwrap();

        let files = scan(dir.path()).unwrap();
        assert_eq!(files.len(), 3);

        let by_name = |n: &str| files.iter().find(|f| f.path.ends_with(n)).unwrap();
        assert_eq!(by_name("workout.mp4").kind, MediaKind::Video);
        assert_eq!(by_name("audio.m4a").kind, MediaKind::Audio);
        assert_eq!(by_name("calendar.pdf").kind, MediaKind::Document);
    }

    #[test]
    fn scan_skips_hidden_directories() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("keep.mp4"), b"v").unwrap();
        let hidden = dir.path().join(".git");
        fs::create_dir_all(&hidden).unwrap();
        fs::write(hidden.join("object"), b"x").unwrap();

        let files = scan(dir.path()).unwrap();
        assert_eq!(files.len(), 1);
        assert!(files[0].path.ends_with("keep.mp4"));
    }

    #[test]
    fn scan_rejects_non_directory() {
        let dir = tempdir().unwrap();
        let file = dir.path().join("plain.txt");
        fs::write(&file, b"t").unwrap();
        assert!(matches!(scan(&file), Err(ScanError::NotADirectory(_))));
    }

    #[test]
    fn ffprobe_duration_is_none_for_missing_file() {
        assert!(ffprobe_duration_sec(Path::new("/nonexistent/does-not-exist.mp4")).is_none());
    }

    #[test]
    fn ffprobe_duration_reads_a_generated_wav() {
        if !ffprobe_available() {
            // ffprobe is an optional enhancement — skip where absent.
            return;
        }
        let dir = tempdir().unwrap();
        let wav = dir.path().join("clip.wav");
        write_test_wav(&wav, 3);
        let secs = ffprobe_duration_sec(&wav).expect("ffprobe should read the wav");
        assert!((secs - 3.0).abs() < 0.1, "expected ~3s, got {secs}");
    }
}
