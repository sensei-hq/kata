//! Folder adapter: a directory → program + workouts + media + supporting
//! content + storage device + sequential-calendar suggestion (PRD §3.2,
//! R-3-2).
//!
//! Pure function of the directory: the same tree produces a byte-identical
//! plan (sorted manifest, deterministic `UUIDv5` ids), so a preflight can be
//! rebuilt twice with identical output (`docs/specs/import.md`).

use std::path::Path;

use kata_core::import::{
    CalendarOrigin, DeviceType, StagedCalendar, StagedDevice, StagedEntry, StagedMedia, StagedPlan,
    StagedProgram, StagedSupporting, StagedWorkout, SupportingKind, staged_id,
};
use media_scan::MediaKind;
use sha2::Digest;

use crate::{ImportError, clean_stem, rel_path};

/// Discover a folder's staged plan (pure — no writes).
///
/// # Errors
///
/// Returns [`ImportError::NotADirectory`] when `path` is not an existing
/// directory, and scan/canonicalize errors otherwise.
pub fn discover_folder(path: &Path) -> Result<StagedPlan, ImportError> {
    if !path.is_dir() {
        return Err(ImportError::NotADirectory(path.to_path_buf()));
    }
    let root = path
        .canonicalize()
        .map_err(|e| ImportError::Canonicalize(path.to_path_buf(), e))?;
    let files = media_scan::scan(&root)?;
    let checksum = fingerprint(&root, &files);
    let program_name = program_name(&root);

    // Appearance order = sorted relative path — deterministic calendar order.
    let mut sorted: Vec<&media_scan::ScannedFile> = files.iter().collect();
    sorted.sort_by_key(|f| rel_path(&root, &f.path));

    let mut staged = StagedFiles::default();
    for file in sorted {
        staged.push(&root, &checksum, file);
    }

    // Nothing importable ⇒ no program (an empty folder stages nothing).
    let importable = !staged.workouts.is_empty() || !staged.supporting.is_empty();
    if !importable {
        staged
            .warnings
            .push("no importable files found in the folder".into());
    }
    let program = importable.then(|| StagedProgram {
        id: staged_id(&checksum, "program", &program_name),
        selected: true,
        name: program_name.clone(),
        description: None,
        tags: vec![],
    });
    let calendars = staged
        .workouts
        .is_empty()
        .then(Vec::new)
        .unwrap_or_else(|| {
            vec![sequential_calendar(
                &checksum,
                &program_name,
                staged.workouts.len(),
            )]
        });

    Ok(StagedPlan {
        plan_id: staged_id(&checksum, "plan", &root.to_string_lossy()),
        source_kind: kata_core::import::SourceKind::Folder,
        input_checksum: checksum,
        source_detail: root.to_string_lossy().into_owned(),
        device: Some(staged_device(&root)),
        program,
        workouts: staged.workouts,
        media: staged.media,
        supporting: staged.supporting,
        calendars,
        logs: Vec::new(),
        calendar_sources: staged.calendar_sources,
        warnings: staged.warnings,
    })
}

/// What a folder walk accumulates, one pass over the sorted manifest.
#[derive(Default)]
struct StagedFiles {
    workouts: Vec<StagedWorkout>,
    media: Vec<StagedMedia>,
    supporting: Vec<StagedSupporting>,
    calendar_sources: Vec<String>,
    warnings: Vec<String>,
}

impl StagedFiles {
    /// Stage one discovered file: media always; workouts for video/audio,
    /// supporting content for documents/images, a warning for the rest.
    fn push(&mut self, root: &Path, checksum: &str, file: &media_scan::ScannedFile) {
        let rel = rel_path(root, &file.path);
        let path = file.path.to_string_lossy().into_owned();
        let stem = file
            .path
            .file_stem()
            .map_or_else(|| rel.clone(), |s| clean_stem(&s.to_string_lossy()));
        let format = file.extension.to_ascii_lowercase();

        // Unsupported files never become content — warn, don't stage media.
        if file.kind == MediaKind::Other {
            self.warnings
                .push(format!("ignored (unsupported file type): {rel}"));
            return;
        }

        let duration = matches!(file.kind, MediaKind::Video | MediaKind::Audio)
            .then(|| media_scan::ffprobe_duration_sec(&file.path))
            .flatten();
        let media_index = self.media.len();
        self.media.push(StagedMedia {
            id: staged_id(checksum, "media", &rel),
            selected: true,
            file_path: path.clone(),
            file_size_bytes: media_scan::as_i64(file.size_bytes),
            file_format: format.clone(),
            duration_sec: duration.map(media_scan::rounded_secs),
        });

        match file.kind {
            MediaKind::Video | MediaKind::Audio => {
                let mut tags = parent_segments(root, &file.path);
                if let Some(hint) = parse_day_hint(&stem).filter(|h| !tags.contains(h)) {
                    tags.push(hint);
                }
                self.workouts.push(StagedWorkout {
                    id: staged_id(checksum, "workout", &rel),
                    selected: true,
                    name: stem,
                    duration_minutes: duration.map(media_scan::rounded_minutes),
                    tags,
                    sort_order: media_scan::as_i32(self.workouts.len() + 1),
                    media_index: Some(media_index),
                });
            }
            MediaKind::Document | MediaKind::Image => {
                if is_calendar_candidate(&stem, &format) {
                    self.calendar_sources.push(path);
                }
                self.supporting.push(StagedSupporting {
                    id: staged_id(checksum, "supporting", &rel),
                    selected: true,
                    title: stem.clone(),
                    kind: detect_supporting_kind(&stem),
                    media_index: Some(media_index),
                });
            }
            MediaKind::Other => unreachable!("unsupported files return early"),
        }
    }
}

/// Fingerprint of the input: the absolute root plus sorted
/// `rel-path\0size\n` lines.
///
/// The root participates so two different folders with identical trees are
/// *not* the same input (importing `~/Fitness/A` must never be a no-op
/// because `~/Fitness/B` happens to hold the same names). mtime is excluded —
/// touching a file is not new content.
fn fingerprint(root: &Path, files: &[media_scan::ScannedFile]) -> String {
    let mut manifest: Vec<(String, u64)> = files
        .iter()
        .map(|f| (rel_path(root, &f.path), f.size_bytes))
        .collect();
    manifest.sort();
    let mut hasher = sha2::Sha256::new();
    hasher.update(root.to_string_lossy().as_bytes());
    hasher.update([0]);
    for (rel, size) in &manifest {
        hasher.update(rel.as_bytes());
        hasher.update([0]);
        hasher.update(size.to_string().as_bytes());
        hasher.update(*b"\n");
    }
    hex::encode(hasher.finalize())
}

/// Program name from the folder name.
fn program_name(root: &Path) -> String {
    root.file_name().map_or_else(
        || "Imported folder".to_string(),
        |n| {
            let s = n.to_string_lossy();
            if s.trim().is_empty() {
                "Imported folder".to_string()
            } else {
                s.into_owned()
            }
        },
    )
}

/// A document/image that looks like a shipped calendar (offered for
/// extraction later — R-3-5/R-3-2).
fn is_calendar_candidate(stem: &str, format: &str) -> bool {
    stem.to_ascii_lowercase().contains("calendar") || format.eq_ignore_ascii_case("ics")
}

/// Parent directory segments of `path` under `root` → tags (PRD §3.2:
/// subfolders group workouts).
fn parent_segments(root: &Path, path: &Path) -> Vec<String> {
    let Ok(rel) = path.strip_prefix(root) else {
        return Vec::new();
    };
    let parent = rel.parent().unwrap_or(Path::new(""));
    parent
        .components()
        .map(|c| clean_stem(&c.as_os_str().to_string_lossy()))
        .filter(|s| !s.is_empty())
        .collect()
}

/// Filename day-hint parsing (PRD §3.2 naming intelligence): `D1 …`,
/// `W2D3 …`, `Day 1 …` → reviewable tags. `None` when no pattern matches.
fn parse_day_hint(stem: &str) -> Option<String> {
    let lower = stem.to_ascii_lowercase();
    let t = lower.trim();

    // "w2d3 upper fix" → w2d3
    if let Some((week, day)) = t.strip_prefix('w').and_then(|r| r.split_once('d')) {
        let (week_num, day_num) = (digits(week), digits(day));
        if !week_num.is_empty() && !day_num.is_empty() {
            return Some(format!("w{week_num}d{day_num}"));
        }
    }
    // "day 1 total synergistics" → day1
    if let Some(num) = t.strip_prefix("day ").map(digits).filter(|n| !n.is_empty()) {
        return Some(format!("day{num}"));
    }
    // "d1 total synergistics" → d1 (boundary: digits then space/end)
    if let Some(rest) = t.strip_prefix('d') {
        let num = digits(rest);
        if !num.is_empty() && rest[num.len()..].starts_with([' ', '-']) {
            return Some(format!("d{num}"));
        }
    }
    None
}

/// Leading decimal digits of `text`.
fn digits(text: &str) -> String {
    text.chars().take_while(char::is_ascii_digit).collect()
}

/// Supporting-content kind from the file name (R-2-5: kind detected).
fn detect_supporting_kind(stem_lower: &str) -> SupportingKind {
    let s = stem_lower.to_ascii_lowercase();
    if ["nutrition", "meal", "macro", "diet"]
        .iter()
        .any(|k| s.contains(k))
    {
        SupportingKind::Nutrition
    } else if ["equipment", "what you need", "needed"]
        .iter()
        .any(|k| s.contains(k))
    {
        SupportingKind::Equipment
    } else if ["technique", "form ", "form-", "how to"]
        .iter()
        .any(|k| s.contains(k))
    {
        SupportingKind::Technique
    } else if [
        "guide",
        "handbook",
        "manual",
        "calendar",
        "readme",
        "start here",
        "instructions",
    ]
    .iter()
    .any(|k| s.contains(k))
    {
        SupportingKind::Guidelines
    } else {
        SupportingKind::Other
    }
}

/// The storage device a path lives on, for availability tracking (R-2-4).
fn staged_device(root: &Path) -> StagedDevice {
    let s = root.to_string_lossy();
    if let Some(rest) = s.strip_prefix("/Volumes/") {
        let volume = rest.split('/').next().unwrap_or("");
        if !volume.is_empty() {
            return StagedDevice {
                selected: true,
                name: volume.to_string(),
                device_type: DeviceType::Usb,
                mount_path: format!("/Volumes/{volume}"),
            };
        }
    }
    for net_prefix in ["/net/", "/Network/", "/auto/", "/mnt/"] {
        if s.starts_with(net_prefix) {
            let host = s.strip_prefix(net_prefix).unwrap_or("");
            let host = host.split('/').next().unwrap_or("");
            return StagedDevice {
                selected: true,
                name: if host.is_empty() {
                    "Network share".to_string()
                } else {
                    host.to_string()
                },
                device_type: DeviceType::Network,
                mount_path: s.split('/').take(3).collect::<Vec<_>>().join("/"),
            };
        }
    }
    StagedDevice {
        selected: true,
        name: "Local disk".to_string(),
        device_type: DeviceType::Local,
        mount_path: "/".to_string(),
    }
}

/// The explicit sequential-calendar offer (R-3-2 AC): workouts in order,
/// 7 days/week, week = block of 7 — reviewable, deselectable.
fn sequential_calendar(checksum: &str, program: &str, workout_count: usize) -> StagedCalendar {
    let cal_id = staged_id(checksum, "calendar", program);
    let entries = (0..workout_count)
        .map(|i| {
            let week = i / 7 + 1;
            let day = i % 7 + 1;
            StagedEntry {
                id: staged_id(checksum, "entry", &format!("{cal_id}|{week}|{day}|1")),
                week_number: media_scan::as_i32(week),
                day_of_week: media_scan::as_i32(day),
                session_number: 1,
                workout_index: Some(i),
            }
        })
        .collect();
    StagedCalendar {
        id: cal_id,
        selected: true,
        name: program.to_string(),
        origin: CalendarOrigin::hand,
        duration_weeks: Some(media_scan::as_i32(workout_count.div_ceil(7))),
        days_per_week: Some(media_scan::as_i32(workout_count.min(7))),
        entries,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    /// A realistic program tree: root videos with day hints, a subfolder
    /// group, docs (incl. a calendar), and an unknown file type.
    fn make_program_tree() -> tempfile::TempDir {
        let dir = tempdir().unwrap();
        let program = dir.path().join("P90X3 Deluxe");
        fs::create_dir_all(program.join("Del Combat 25")).unwrap();
        fs::create_dir_all(program.join("Documentation")).unwrap();
        fs::write(program.join("D1 Total Synergistics.mp4"), b"v").unwrap();
        fs::write(program.join("D2 Cardio.mp4"), b"v").unwrap();
        fs::write(program.join("Del Combat 25/Combat 30 Kick Start.mp4"), b"v").unwrap();
        fs::write(program.join("Documentation/Nutrition Guide.pdf"), b"p").unwrap();
        fs::write(program.join("Documentation/Program Calendar.pdf"), b"p").unwrap();
        fs::write(program.join("README.md"), b"r").unwrap();
        fs::write(program.join("notes.xyz"), b"n").unwrap();
        dir
    }

    #[test]
    fn discovers_program_workouts_media_and_supporting() {
        let dir = make_program_tree();
        let plan = discover_folder(&dir.path().join("P90X3 Deluxe")).unwrap();

        let program = plan.program.as_ref().unwrap();
        assert_eq!(program.name, "P90X3 Deluxe");

        // Appearance order: sorted relative paths.
        let names: Vec<&str> = plan.workouts.iter().map(|w| w.name.as_str()).collect();
        assert_eq!(
            names,
            vec!["D1 Total Synergistics", "D2 Cardio", "Combat 30 Kick Start"]
        );

        // Naming intelligence: day hints + subfolder tags (reviewable).
        assert_eq!(plan.workouts[0].tags, vec!["d1"]);
        assert_eq!(plan.workouts[1].tags, vec!["d2"]);
        assert_eq!(plan.workouts[2].tags, vec!["Del Combat 25"]);

        // Media references exist for content-backed files only (3 videos +
        // 2 pdfs + README); `notes.xyz` is warned about, never staged.
        assert_eq!(plan.media.len(), 6);
        assert!(plan.media.iter().all(|m| m.file_path.starts_with('/')));
        assert!(
            plan.media.iter().all(|m| m.duration_sec.is_none()),
            "fake fixture files never probe, so no durations"
        );
        assert!(
            plan.workouts
                .iter()
                .all(|w| plan.media[w.media_index.unwrap()].file_format == "mp4")
        );

        let kinds: Vec<SupportingKind> = plan.supporting.iter().map(|s| s.kind).collect();
        assert!(kinds.contains(&SupportingKind::Nutrition));
        assert!(kinds.contains(&SupportingKind::Guidelines));
        assert_eq!(plan.calendar_sources.len(), 1, "calendar pdf detected");
        assert_eq!(
            plan.calendar_sources[0],
            dir.path()
                .join("P90X3 Deluxe/Documentation/Program Calendar.pdf")
                .canonicalize()
                .unwrap()
                .to_string_lossy()
        );

        assert_eq!(
            plan.warnings,
            vec!["ignored (unsupported file type): notes.xyz"]
        );
    }

    #[test]
    fn offers_a_sequential_calendar_with_entries_per_workout() {
        let dir = make_program_tree();
        let plan = discover_folder(&dir.path().join("P90X3 Deluxe")).unwrap();
        let cal = &plan.calendars[0];
        assert_eq!(cal.name, "P90X3 Deluxe");
        assert_eq!(cal.origin, CalendarOrigin::hand);
        assert_eq!(cal.duration_weeks, Some(1));
        assert_eq!(cal.days_per_week, Some(3));
        assert_eq!(cal.entries.len(), 3);
        assert_eq!(
            cal.entries
                .iter()
                .map(|e| (e.week_number, e.day_of_week))
                .collect::<Vec<_>>(),
            vec![(1, 1), (1, 2), (1, 3)]
        );
    }

    #[test]
    fn registers_the_storage_device() {
        let dir = make_program_tree();
        let plan = discover_folder(&dir.path().join("P90X3 Deluxe")).unwrap();
        let device = plan.device.as_ref().unwrap();
        assert_eq!(device.device_type, DeviceType::Local);
        assert_eq!(device.mount_path, "/");
    }

    #[test]
    fn preflight_is_pure_same_tree_twice_is_identical() {
        let dir = make_program_tree();
        let a = discover_folder(&dir.path().join("P90X3 Deluxe")).unwrap();
        let b = discover_folder(&dir.path().join("P90X3 Deluxe")).unwrap();
        assert_eq!(a, b, "preflight is a pure function of the input");
        assert_eq!(a.counts().workouts, 3);
        assert_eq!(a.counts().media, 6);
        assert_eq!(a.counts().entries, 3);
    }

    #[test]
    fn adding_a_file_changes_the_fingerprint() {
        let dir = make_program_tree();
        let program = dir.path().join("P90X3 Deluxe");
        let before = discover_folder(&program).unwrap();
        fs::write(program.join("D3 NEW.mp4"), b"v").unwrap();
        let after = discover_folder(&program).unwrap();
        assert_ne!(before.input_checksum, after.input_checksum);
        assert_ne!(before.plan_id, after.plan_id);
        assert_eq!(after.counts().workouts, 4);
    }

    #[test]
    fn rejects_a_non_directory() {
        let dir = tempdir().unwrap();
        let file = dir.path().join("file.mp4");
        fs::write(&file, b"v").unwrap();
        let err = discover_folder(&file).unwrap_err();
        assert!(crate::is_user_error(&err));
        assert!(err.to_string().contains("is not a directory"));
    }

    #[test]
    fn empty_folder_warns_and_creates_no_calendar() {
        let dir = tempdir().unwrap();
        let empty = dir.path().join("Empty");
        fs::create_dir(&empty).unwrap();
        let plan = discover_folder(&empty).unwrap();
        assert_eq!(plan.calendars, Vec::new());
        assert!(plan.warnings.iter().any(|w| w.contains("no importable")));
        assert!(plan.program.is_none(), "nothing importable ⇒ no program");
        assert_eq!(plan.counts(), kata_core::import::PlanCounts::default());
    }

    #[test]
    fn day_hint_parsing() {
        for (stem, hint) in [
            ("D1 Total Synergistics", Some("d1")),
            ("D10 Shoulders", Some("d10")),
            ("W2D3 Upper Fix", Some("w2d3")),
            ("Day 1 Total Synergistics", Some("day1")),
            ("Combat 30 Kick Start", None),
            ("deadlift day", None),
            ("Dance 30", None),
        ] {
            assert_eq!(parse_day_hint(stem).as_deref(), hint, "hint for {stem}");
        }
    }

    #[test]
    fn usb_mount_is_detected() {
        // Synthetic: stage_device over a /Volumes-shaped path (no fs needed).
        let device = staged_device(Path::new("/Volumes/ExtHDD/Fitness/P90X3"));
        assert_eq!(device.device_type, DeviceType::Usb);
        assert_eq!(device.name, "ExtHDD");
        assert_eq!(device.mount_path, "/Volumes/ExtHDD");
        let net = staged_device(Path::new("/net/nas/Fitness/X"));
        assert_eq!(net.device_type, DeviceType::Network);
    }
}
