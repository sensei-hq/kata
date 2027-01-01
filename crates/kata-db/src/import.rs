//! Import persistence: the folder commit (preflight → review → commit).
//!
//! [`CommitPlan::commit`] is the **only** writer in the import path: it takes
//! a reviewed [`StagedPlan`] (R-3-1 — nothing is committed before the review
//! confirm) and inserts the selected entities under
//! [`LOCAL_USER_ID`] (local mode, OQ-19) in one transaction, honoring natural
//! keys (re-import = skip, R-3-13) and recording the `import_batches` row.
//!
//! Returning `sqlx::Result` keeps the failure mode explicit at the daemon
//! boundary; the daemon maps it to `500` (a commit failure is a server-side
//! fault, not bad input).

use kata_core::import::{
    CommitCounts, CommitOutcome, PlanCounts, StagedPlan, StagedProgram, StagedWorkout,
};
use sqlx::{Row, SqlitePool};

/// Counts plus the ids a single insert created.
#[derive(Default)]
struct Inserted {
    counts: PlanCounts,
    program_id: Option<String>,
    workout_ids: Vec<Option<String>>,
}

/// A plan that can be committed to the local database.
pub trait CommitPlan {
    /// Commit `plan` (honoring its review toggles).
    ///
    /// # Errors
    ///
    /// Any database error. The commit runs in one transaction — nothing is
    /// written when it fails.
    fn commit(
        &self,
        pool: &SqlitePool,
        user_id: &str,
        plan: &StagedPlan,
    ) -> impl std::future::Future<Output = sqlx::Result<CommitOutcome>> + Send;
}

impl CommitPlan for SqlitePool {
    async fn commit(
        &self,
        pool: &SqlitePool,
        user_id: &str,
        plan: &StagedPlan,
    ) -> sqlx::Result<CommitOutcome> {
        let mut tx = pool.begin().await?;
        let existing = existing_batch(&mut tx, user_id, plan).await?;
        if let Some(batch_id) = existing {
            // Identical input, already imported: nothing to do — "0 created,
            // N skipped (already imported)" (R-3-13 AC). No new batch row.
            drop(tx);
            let expected = plan.counts();
            return Ok(CommitOutcome {
                batch_id: Some(batch_id),
                duplicate: true,
                counts: CommitCounts {
                    created: PlanCounts::default(),
                    skipped: expected,
                },
                warnings: plan.warnings.clone(),
            });
        }

        let batch_id = uuid::Uuid::new_v4().to_string();
        insert_batch(&mut tx, &batch_id, user_id, plan, "running").await?;

        // Two legal shapes (see `StagedPlan::counts`):
        //  - structural: a program is the payload; deselecting it cancels the
        //    import (R-3-1 — the review confirm is what separates preview from
        //    commit);
        //  - history: there is no program, the logs are the payload.
        let structural = plan.program.as_ref().is_some_and(|p| p.selected);
        if plan.program.is_some() && !structural {
            drop(tx);
            return Ok(CommitOutcome {
                batch_id: None,
                duplicate: false,
                counts: CommitCounts::default(),
                warnings: plan.warnings.clone(),
            });
        }

        let mut inserted = if structural {
            insert_selected(&mut tx, user_id, plan).await?
        } else {
            Inserted::default()
        };
        let (calendars, entries) = insert_calendars(&mut tx, user_id, plan, &inserted).await?;
        let devices = insert_device(&mut tx, plan, &inserted).await?;

        inserted.counts.calendars = calendars;
        inserted.counts.entries = entries;
        inserted.counts.storage_devices = devices;
        // History rows are independent of the program (R-3-12).
        let (logs, log_sets) = insert_logs(&mut tx, user_id, plan, &batch_id).await?;
        inserted.counts.logs = logs;
        inserted.counts.log_sets = log_sets;
        let created = inserted.counts;
        let expected = plan.counts();
        let skipped = PlanCounts {
            programs: expected.programs.saturating_sub(created.programs),
            workouts: expected.workouts.saturating_sub(created.workouts),
            media: expected.media.saturating_sub(created.media),
            supporting: expected.supporting.saturating_sub(created.supporting),
            calendars: expected.calendars.saturating_sub(created.calendars),
            entries: expected.entries.saturating_sub(created.entries),
            storage_devices: expected
                .storage_devices
                .saturating_sub(created.storage_devices),
            logs: expected.logs.saturating_sub(created.logs),
            log_sets: expected.log_sets.saturating_sub(created.log_sets),
        };
        let counts = CommitCounts { created, skipped };

        complete_batch(&mut tx, &batch_id, &counts, &plan.warnings).await?;
        tx.commit().await?;

        Ok(CommitOutcome {
            batch_id: batch_id.parse().ok(),
            duplicate: false,
            counts,
            warnings: plan.warnings.clone(),
        })
    }
}

/// `import_batches` id for an identical, already-completed import (R-3-13).
async fn existing_batch(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    plan: &StagedPlan,
) -> sqlx::Result<Option<sqlx::types::Uuid>> {
    let id: Option<String> = sqlx::query_scalar(
        "select id from tracking_import_batches \
         where user_id = ? and source_kind = ? and file_checksum = ? and status = 'completed' \
         and is_deleted = 0 limit 1",
    )
    .bind(user_id)
    .bind(plan.source_kind.as_str())
    .bind(&plan.input_checksum)
    .fetch_optional(&mut *tx)
    .await?;
    Ok(id.and_then(|s| s.parse().ok()))
}

/// Insert every selected entity; workbook/CSV adapters extend the slots.
async fn insert_selected(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    plan: &StagedPlan,
) -> sqlx::Result<Inserted> {
    let mut inserted = Inserted {
        counts: PlanCounts::default(),
        program_id: None,
        workout_ids: vec![None; plan.workouts.len()],
    };

    // Program: deselecting it cancels the whole import (R-3-1).
    let Some(program) = plan.program.as_ref().filter(|p| p.selected) else {
        return Ok(inserted);
    };
    let (program_id, created) = resolve_program(tx, user_id, program).await?;
    inserted.program_id = Some(program_id);
    inserted.counts.programs = usize::from(created);

    let program_id = inserted.program_id.as_deref();
    for (index, workout) in plan.workouts.iter().enumerate() {
        if !workout.selected {
            continue;
        }
        // Natural key `(user_id, program_id, name)`: a re-scan of an edited
        // folder reuses the existing workout (only the new file is created).
        let (id, created) = resolve_workout(tx, user_id, program_id, workout).await?;
        inserted.workout_ids[index] = Some(id);
        inserted.counts.workouts += usize::from(created);
    }

    inserted.counts.media = insert_media(tx, user_id, plan, &inserted).await?;
    inserted.counts.supporting = insert_supporting(tx, user_id, plan, &inserted).await?;
    Ok(inserted)
}

/// The existing program id (natural key `(user_id, name)`) or this call's
/// insert: `(id, created)`.
async fn resolve_program(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    program: &StagedProgram,
) -> sqlx::Result<(String, bool)> {
    let name = clean(&program.name);
    let existing: Option<String> = sqlx::query_scalar(
        "select id from content_programs \
         where user_id = ? and is_deleted = 0 and lower(name) = lower(?) limit 1",
    )
    .bind(user_id)
    .bind(&name)
    .fetch_optional(&mut *tx)
    .await?;
    if let Some(id) = existing {
        return Ok((id, false));
    }

    let id = program.id.to_string();
    let tags = serde_json::to_string(&program.tags).unwrap_or_else(|_| "[]".into());
    sqlx::query(
        "insert into content_programs \
         (id, user_id, name, description, source, origin, tags, is_deleted) \
         values (?, ?, ?, ?, 'user_created', ?, ?, 0)",
    )
    .bind(&id)
    .bind(user_id)
    .bind(&name)
    .bind(program.description.as_deref())
    .bind(origin_json("imported"))
    .bind(tags)
    .execute(&mut *tx)
    .await?;
    Ok((id, true))
}

/// The existing workout id (natural key `(user_id, program_id, name)`) or this
/// call's insert: `(id, created)`.
async fn resolve_workout(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    program_id: Option<&str>,
    workout: &StagedWorkout,
) -> sqlx::Result<(String, bool)> {
    let name = clean(&workout.name);
    let existing: Option<String> = match program_id {
        Some(pid) => {
            sqlx::query_scalar(
                "select id from content_workouts \
                 where user_id = ? and program_id = ? and is_deleted = 0 \
                 and lower(name) = lower(?) limit 1",
            )
            .bind(user_id)
            .bind(pid)
            .bind(&name)
            .fetch_optional(&mut *tx)
            .await?
        }
        None => {
            sqlx::query_scalar(
                "select id from content_workouts \
                 where user_id = ? and program_id is null and is_deleted = 0 \
                 and lower(name) = lower(?) limit 1",
            )
            .bind(user_id)
            .bind(&name)
            .fetch_optional(&mut *tx)
            .await?
        }
    };
    if let Some(id) = existing {
        return Ok((id, false));
    }

    let id = workout.id.to_string();
    let tags = serde_json::to_string(&workout.tags).unwrap_or_else(|_| "[]".into());
    sqlx::query(
        "insert into content_workouts \
         (id, user_id, program_id, name, duration, kind, tags, sort_order, is_deleted) \
         values (?, ?, ?, ?, ?, 'video', ?, ?, 0)",
    )
    .bind(&id)
    .bind(user_id)
    .bind(program_id)
    .bind(&name)
    .bind(workout.duration_minutes.map(|m| format!("{m} minutes")))
    .bind(tags)
    .bind(workout.sort_order)
    .execute(&mut *tx)
    .await?;
    Ok((id, true))
}

/// Media refs for selected workouts/supporting items (one insert per first
/// use), plus `workout_media` links for video workouts.
async fn insert_media(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    plan: &StagedPlan,
    inserted: &Inserted,
) -> sqlx::Result<usize> {
    let mut linked: std::collections::HashSet<usize> = std::collections::HashSet::new();
    let mut count = 0;

    // The file behind each selected workout: ensure the ref, then link it.
    for (index, workout) in plan.workouts.iter().enumerate() {
        let Some(media_index) = workout.media_index else {
            continue;
        };
        let Some(workout_id) = inserted.workout_ids.get(index).and_then(Option::as_deref) else {
            continue;
        };
        let Some(media) = plan.media.get(media_index).filter(|m| m.selected) else {
            continue;
        };
        if !linked.insert(media_index) {
            continue;
        }
        let media_id = ensure_media_ref(tx, user_id, media, &mut count).await?;
        let link_id =
            kata_core::import::staged_id(&plan.input_checksum, "workout_media", &media.file_path);
        sqlx::query(
            "insert or ignore into content_workout_media (id, workout_id, media_ref_id) \
             values (?, ?, ?)",
        )
        .bind(link_id.to_string())
        .bind(workout_id)
        .bind(&media_id)
        .execute(&mut *tx)
        .await?;
    }

    for item in plan.supporting.iter().filter(|s| s.selected) {
        let Some(media_index) = item.media_index else {
            continue;
        };
        let Some(media) = plan.media.get(media_index).filter(|m| m.selected) else {
            continue;
        };
        if linked.insert(media_index) {
            ensure_media_ref(tx, user_id, media, &mut count).await?;
        }
    }

    Ok(count)
}

/// The media ref's stored id, inserting it when `(user_id, file_path)` is new.
///
/// Bumps `created` when the row was inserted by this call — every path
/// resolves through here, so a file shared by a workout and a supporting item
/// is counted once.
async fn ensure_media_ref(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    media: &kata_core::import::StagedMedia,
    created: &mut usize,
) -> sqlx::Result<String> {
    if let Some(existing) = media_ref(tx, user_id, media).await? {
        return Ok(existing);
    }
    *created += 1;
    Ok(media.id.to_string())
}

/// Ensure a `media_references` row for `media` (natural key
/// `(user_id, file_path)`).
///
/// Returns the **existing** id when the file is already referenced (so links
/// to it are still valid), `None` when this call inserted it.
async fn media_ref(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    media: &kata_core::import::StagedMedia,
) -> sqlx::Result<Option<String>> {
    let existing: Option<String> = sqlx::query_scalar(
        "select id from content_media_references \
         where user_id = ? and file_path = ? and is_deleted = 0 limit 1",
    )
    .bind(user_id)
    .bind(&media.file_path)
    .fetch_optional(&mut *tx)
    .await?;
    if existing.is_some() {
        return Ok(existing);
    }

    sqlx::query(
        "insert into content_media_references \
         (id, user_id, media_type, file_path, file_size_bytes, file_format, duration, is_deleted) \
         values (?, ?, 'local_file', ?, ?, ?, ?, 0)",
    )
    .bind(media.id.to_string())
    .bind(user_id)
    .bind(&media.file_path)
    .bind(media.file_size_bytes)
    .bind(&media.file_format)
    .bind(media.duration_sec.map(|s| format!("{s} seconds")))
    .execute(&mut *tx)
    .await?;
    Ok(None)
}

/// Supporting-content rows for selected items (R-2-5).
async fn insert_supporting(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    plan: &StagedPlan,
    inserted: &Inserted,
) -> sqlx::Result<usize> {
    let mut count = 0;
    for item in plan.supporting.iter().filter(|s| s.selected) {
        if inserted.program_id.is_none() {
            continue;
        }
        let existing: Option<String> = sqlx::query_scalar(
            "select id from content_supporting_content \
             where user_id = ? and program_id = ? and is_deleted = 0 and lower(title) = lower(?) \
             limit 1",
        )
        .bind(user_id)
        .bind(inserted.program_id.as_deref())
        .bind(&item.title)
        .fetch_optional(&mut *tx)
        .await?;
        if existing.is_some() {
            continue;
        }

        let media_ref_id = item
            .media_index
            .and_then(|i| plan.media.get(i))
            .filter(|m| m.selected)
            .map(|m| m.id.to_string());
        sqlx::query(
            "insert into content_supporting_content \
             (id, user_id, program_id, title, kind, source, media_ref_id, is_deleted) \
             values (?, ?, ?, ?, ?, 'imported', ?, 0)",
        )
        .bind(item.id.to_string())
        .bind(user_id)
        .bind(inserted.program_id.as_deref())
        .bind(clean(&item.title))
        .bind(supporting_kind_str(item.kind))
        .bind(media_ref_id)
        .execute(&mut *tx)
        .await?;
        count += 1;
    }
    Ok(count)
}

/// Calendars + entries (natural key `(calendar_id, week, day, session)`).
///
/// Returns the `(calendars, entries)` actually created.
async fn insert_calendars(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    plan: &StagedPlan,
    inserted: &Inserted,
) -> sqlx::Result<(usize, usize)> {
    let mut calendars_created = 0;
    let mut entries_created = 0;

    for calendar in plan.calendars.iter().filter(|c| c.selected) {
        if inserted.program_id.is_none() {
            continue;
        }
        let existing: Option<String> = sqlx::query_scalar(
            "select id from content_calendars \
             where user_id = ? and program_id = ? and is_deleted = 0 and lower(name) = lower(?) \
             limit 1",
        )
        .bind(user_id)
        .bind(inserted.program_id.as_deref())
        .bind(clean(&calendar.name))
        .fetch_optional(&mut *tx)
        .await?;

        let calendar_id = if let Some(existing) = existing {
            existing
        } else {
            let id = calendar.id.to_string();
            sqlx::query(
                "insert into content_calendars \
                 (id, user_id, program_id, name, duration_weeks, days_per_week, origin, is_deleted) \
                 values (?, ?, ?, ?, ?, ?, ?, 0)",
            )
            .bind(&id)
            .bind(user_id)
            .bind(inserted.program_id.as_deref())
            .bind(clean(&calendar.name))
            .bind(calendar.duration_weeks)
            .bind(calendar.days_per_week)
            .bind(calendar_origin_str(calendar.origin))
            .execute(&mut *tx)
            .await?;
            calendars_created += 1;
            id
        };

        let mut inserted_entries = 0;
        for entry in &calendar.entries {
            let workout_id = match entry.workout_index {
                Some(index) => inserted.workout_ids.get(index).and_then(Option::as_deref),
                None => None,
            };
            // An entry whose workout was deselected is skipped with it.
            if entry.workout_index.is_some() && workout_id.is_none() {
                continue;
            }
            let exists: Option<String> = sqlx::query_scalar(
                "select id from content_calendar_entries \
                 where calendar_id = ? and week_number = ? and day_of_week = ? \
                 and session_number = ? limit 1",
            )
            .bind(&calendar_id)
            .bind(entry.week_number)
            .bind(entry.day_of_week)
            .bind(entry.session_number)
            .fetch_optional(&mut *tx)
            .await?;
            if exists.is_some() {
                continue;
            }
            sqlx::query(
                "insert into content_calendar_entries \
                 (id, calendar_id, week_number, day_of_week, session_number, workout_id) \
                 values (?, ?, ?, ?, ?, ?)",
            )
            .bind(entry.id.to_string())
            .bind(&calendar_id)
            .bind(entry.week_number)
            .bind(entry.day_of_week)
            .bind(entry.session_number)
            .bind(workout_id)
            .execute(&mut *tx)
            .await?;
            inserted_entries += 1;
        }
        entries_created += inserted_entries;
    }

    Ok((calendars_created, entries_created))
}

/// Register the input's storage device (R-2-4), unless its mount is known.
///
/// Returns how many device rows were created (`0` or `1`).
async fn insert_device(
    tx: &mut sqlx::SqliteConnection,
    plan: &StagedPlan,
    inserted: &Inserted,
) -> sqlx::Result<usize> {
    let Some(device) = plan.device.as_ref().filter(|d| d.selected) else {
        return Ok(0);
    };
    // No content created ⇒ nothing to mount-track.
    if inserted.counts.total() == 0 {
        return Ok(0);
    }

    let existing: Option<String> =
        sqlx::query_scalar("select id from content_storage_devices where mount_path = ? limit 1")
            .bind(&device.mount_path)
            .fetch_optional(&mut *tx)
            .await?;
    if existing.is_some() {
        return Ok(0);
    }

    let id = kata_core::import::staged_id(&plan.input_checksum, "device", &device.mount_path);
    sqlx::query(
        "insert into content_storage_devices (id, name, device_type, mount_path, last_seen_at) \
         values (?, ?, ?, ?, current_timestamp)",
    )
    .bind(id.to_string())
    .bind(clean(&device.name))
    .bind(device_type_str(device.device_type))
    .bind(&device.mount_path)
    .execute(&mut *tx)
    .await?;
    Ok(1)
}

/// Insert history rows and their sets (R-3-12).
///
/// Natural key within a commit is the row's deterministic staged id; across
/// runs, idempotency comes from the `(user_id, source_kind, file_checksum,
/// status='completed')` short-circuit — a re-import of the same file never
/// reaches here.
///
/// A link is honoured only when the review accepted it *and* the target still
/// exists for this owner; otherwise the row lands as an ad-hoc log with its
/// legacy name preserved. Each accepted non-exact link also teaches the alias
/// table, so the next import links the same legacy spelling exactly.
///
/// Returns the `(logs, sets)` actually created.
async fn insert_logs(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    plan: &StagedPlan,
    batch_id: &str,
) -> sqlx::Result<(usize, usize)> {
    let mut logs = 0;
    let mut sets = 0;

    for log in plan.logs.iter().filter(|l| l.selected) {
        // `logged_at` is a local date; the column is a timestamptz. Store the
        // date at local midnight — the day is what legacy data carries.
        let logged_at = format!("{}T00:00:00", log.logged_on);
        let accepted = log.link.as_ref().filter(|link| link.accepted);
        // A link to an existing library workout, when review kept it and the
        // target is still there (a deleted workout falls back to ad-hoc).
        let (workout_id, program_id) = if let Some(link) = accepted {
            match linked_workout(tx, user_id, &link.workout_id.to_string()).await? {
                Some(program_id) => (Some(link.workout_id.to_string()), program_id),
                None => (None, None),
            }
        } else {
            // A same-import link (program sheets) stays honoured.
            let workout_id = log
                .workout_index
                .and_then(|i| plan.workouts.get(i))
                .filter(|w| w.selected)
                .map(|w| w.id.to_string());
            let program_id = log
                .program_index
                .zip(plan.program.as_ref())
                .filter(|(_, p)| p.selected)
                .map(|(_, p)| p.id.to_string());
            (workout_id, program_id)
        };
        // Unlinked rows keep the legacy name so history is not lost.
        let ad_hoc_name = if workout_id.is_some() {
            None
        } else {
            Some(log.activity.clone())
        };

        let id = log.id.to_string();
        sqlx::query(
            "insert or ignore into tracking_workout_logs \
             (id, user_id, workout_id, program_id, logged_at, completion_status, \
              duration, energy_level, notes, ad_hoc_name, tracking_source, \
              import_batch_id, is_deleted) \
             values (?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?, 0)",
        )
        .bind(&id)
        .bind(user_id)
        .bind(&workout_id)
        .bind(&program_id)
        .bind(&logged_at)
        .bind(log.duration_minutes.map(|m| format!("{m} minutes")))
        .bind(log.energy_level)
        .bind(&log.notes)
        .bind(&ad_hoc_name)
        .bind(import_source_kind(plan.source_kind))
        .bind(batch_id)
        .execute(&mut *tx)
        .await?;
        logs += 1;

        if let Some(link) =
            accepted.filter(|link| link.method != kata_core::import::MatchMethod::Exact)
        {
            learn_alias(tx, user_id, plan, link, &log.activity).await?;
        }

        for set in &log.sets {
            sqlx::query(
                "insert or ignore into tracking_workout_log_sets \
                 (id, workout_log_id, set_number, reps, weight, duration, notes) \
                 values (?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(set.id.to_string())
            .bind(&id)
            .bind(set.set_number)
            .bind(&set.reps)
            .bind(&set.weight)
            .bind(set.duration_sec.map(|s| format!("{s} seconds")))
            .bind(&set.notes)
            .execute(&mut *tx)
            .await?;
            sets += 1;
        }
    }
    Ok((logs, sets))
}

/// The workout's stored `program_id`, when it exists for `user_id`.
///
/// `Some(None)` = exists without a program; `None` = gone (or another owner's).
async fn linked_workout(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    workout_id: &str,
) -> sqlx::Result<Option<Option<String>>> {
    let program_id: Option<Option<String>> = sqlx::query_scalar(
        "select program_id from content_workouts \
         where id = ? and user_id = ? and is_deleted = 0 limit 1",
    )
    .bind(workout_id)
    .bind(user_id)
    .fetch_optional(&mut *tx)
    .await?;
    Ok(program_id)
}

/// Record the legacy spelling as an alias of the linked workout.
///
/// This is what turns a fuzzy match into an exact one on the next import. The
/// alias is stored once per user (matched case-insensitively), and the row id
/// is deterministic so a re-run cannot invent a second copy.
async fn learn_alias(
    tx: &mut sqlx::SqliteConnection,
    user_id: &str,
    plan: &StagedPlan,
    link: &kata_core::import::StagedLogLink,
    activity: &str,
) -> sqlx::Result<()> {
    let alias = clean(activity);
    if alias.is_empty() {
        return Ok(());
    }
    let existing: Option<String> = sqlx::query_scalar(
        "select id from content_workout_aliases \
         where user_id = ? and is_deleted = 0 and lower(alias) = lower(?) limit 1",
    )
    .bind(user_id)
    .bind(&alias)
    .fetch_optional(&mut *tx)
    .await?;
    if existing.is_some() {
        return Ok(());
    }

    let id = kata_core::import::staged_id(
        &plan.input_checksum,
        "alias",
        &format!("{}|{alias}", link.workout_id),
    );
    sqlx::query(
        "insert or ignore into content_workout_aliases \
         (id, user_id, workout_id, alias, source, is_deleted) \
         values (?, ?, ?, ?, 'import', 0)",
    )
    .bind(id.to_string())
    .bind(user_id)
    .bind(link.workout_id.to_string())
    .bind(&alias)
    .execute(&mut *tx)
    .await?;
    Ok(())
}

/// `workout_logs.tracking_source` for an imported row (CHECK-constrained).
const fn import_source_kind(kind: kata_core::import::SourceKind) -> Option<&'static str> {
    use kata_core::import::SourceKind;
    match kind {
        // Legacy trackers are the user's own manual history.
        SourceKind::Csv | SourceKind::Spreadsheet | SourceKind::LegacyTracker => Some("manual"),
        SourceKind::HealthExport => Some("apple_health"),
        _ => None,
    }
}

/// Create the `import_batches` row (status `running`, then `completed`).
async fn insert_batch(
    tx: &mut sqlx::SqliteConnection,
    batch_id: &str,
    user_id: &str,
    plan: &StagedPlan,
    status: &str,
) -> sqlx::Result<()> {
    sqlx::query(
        "insert into tracking_import_batches \
         (id, user_id, source_kind, source_detail, file_name, file_checksum, status, counts, is_deleted) \
         values (?, ?, ?, ?, ?, ?, ?, '{}', 0)",
    )
    .bind(batch_id)
    .bind(user_id)
    .bind(plan.source_kind.as_str())
    .bind(origin_detail(plan))
    .bind(file_name(plan))
    .bind(&plan.input_checksum)
    .bind(status)
    .execute(&mut *tx)
    .await?;
    Ok(())
}

/// Finish the batch row with counts, report, and `finished_at` (R-3-13).
async fn complete_batch(
    tx: &mut sqlx::SqliteConnection,
    batch_id: &str,
    counts: &CommitCounts,
    warnings: &[String],
) -> sqlx::Result<()> {
    let report = serde_json::json!({ "warnings": warnings });
    sqlx::query(
        "update tracking_import_batches \
         set status = 'completed', finished_at = current_timestamp, counts = ?, report = ?, \
             updated_at = current_timestamp \
         where id = ?",
    )
    .bind(serde_json::to_string(counts).unwrap_or_else(|_| "{}".into()))
    .bind(report.to_string())
    .bind(batch_id)
    .execute(&mut *tx)
    .await?;
    Ok(())
}

/// `programs.origin` provenance JSON — import kind + detail (PRD §2.2).
fn origin_json(kind: &str) -> String {
    serde_json::json!({ "kind": kind }).to_string()
}

/// `import_batches.source_detail`: the input location + kind as JSON.
fn origin_detail(plan: &StagedPlan) -> String {
    serde_json::json!({
        "kind": plan.source_kind.as_str(),
        "detail": plan.source_detail,
    })
    .to_string()
}

/// `import_batches.file_name` (folder imports: the folder name).
fn file_name(plan: &StagedPlan) -> Option<String> {
    plan.source_detail
        .rsplit('/')
        .next()
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
}

/// Trim + collapse whitespace (the schema holds already-clean names).
pub(crate) fn clean(value: &str) -> String {
    value.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn supporting_kind_str(kind: kata_core::import::SupportingKind) -> &'static str {
    match kind {
        kata_core::import::SupportingKind::Nutrition => "nutrition",
        kata_core::import::SupportingKind::Guidelines => "guidelines",
        kata_core::import::SupportingKind::Equipment => "equipment",
        kata_core::import::SupportingKind::Technique => "technique",
        kata_core::import::SupportingKind::Other => "other",
    }
}

fn calendar_origin_str(origin: kata_core::import::CalendarOrigin) -> &'static str {
    match origin {
        kata_core::import::CalendarOrigin::builtin => "builtin",
        kata_core::import::CalendarOrigin::extracted => "extracted",
        kata_core::import::CalendarOrigin::searched => "searched",
        kata_core::import::CalendarOrigin::hand => "hand",
        kata_core::import::CalendarOrigin::catalog => "catalog",
    }
}

fn device_type_str(kind: kata_core::import::DeviceType) -> &'static str {
    match kind {
        kata_core::import::DeviceType::Local => "local",
        kata_core::import::DeviceType::Usb => "usb",
        kata_core::import::DeviceType::Network => "network",
    }
}

/// The owner's workouts (with their programs and aliases) for history linking
/// (R-3-12).
///
/// Ordered by name then id, so the matcher's input (and therefore the proposal
/// it produces) never depends on insertion order.
///
/// # Errors
///
/// Any database error.
pub async fn library(
    pool: &SqlitePool,
    user_id: &str,
) -> sqlx::Result<Vec<kata_core::import::LibraryWorkout>> {
    let rows = sqlx::query(
        "select w.id, w.name, w.program_id, p.name as program_name \
         from content_workouts w \
         left join content_programs p on p.id = w.program_id \
         where w.user_id = ? and w.is_deleted = 0 \
         order by w.name, w.id",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await?;

    let mut aliases: std::collections::HashMap<String, Vec<String>> =
        std::collections::HashMap::new();
    let alias_rows = sqlx::query(
        "select workout_id, alias from content_workout_aliases \
         where user_id = ? and is_deleted = 0 \
         order by alias",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await?;
    for row in &alias_rows {
        let workout_id: String = row.try_get("workout_id")?;
        let alias: String = row.try_get("alias")?;
        aliases.entry(workout_id).or_default().push(alias);
    }

    let mut library = Vec::with_capacity(rows.len());
    for row in &rows {
        let id: String = row.try_get("id")?;
        let Ok(id) = id.parse() else {
            continue; // a row without an addressable id cannot be linked
        };
        let program_id = row
            .try_get::<Option<String>, _>("program_id")?
            .and_then(|p| p.parse().ok());
        library.push(kata_core::import::LibraryWorkout {
            id,
            name: row.try_get("name")?,
            program_id,
            program_name: row.try_get("program_name")?,
            aliases: aliases.remove(&id.to_string()).unwrap_or_default(),
        });
    }
    Ok(library)
}

/// Import-batch history for the batch list (R-3-13), newest first.
///
/// # Errors
///
/// Any database error.
pub async fn list_batches(
    pool: &SqlitePool,
    user_id: &str,
    limit: i64,
) -> sqlx::Result<Vec<kata_core::import::BatchSummary>> {
    let rows = sqlx::query(
        "select id, source_kind, source_detail, file_name, status, started_at, finished_at, \
                counts, report \
         from tracking_import_batches \
         where user_id = ? and is_deleted = 0 \
         order by started_at desc, created_at desc \
         limit ?",
    )
    .bind(user_id)
    .bind(limit)
    .fetch_all(pool)
    .await?;

    let mut batches = Vec::with_capacity(rows.len());
    for row in &rows {
        let id: String = row.try_get("id")?;
        let Ok(id) = id.parse() else {
            continue; // a row that cannot be addressed is not listable
        };
        let source_kind: String = row.try_get("source_kind")?;
        let counts: String = row.try_get("counts")?;
        batches.push(kata_core::import::BatchSummary {
            id,
            source_kind: source_kind_from_str(&source_kind),
            source_detail: parse_json(
                row.try_get::<Option<String>, _>("source_detail")?
                    .as_deref(),
            ),
            file_name: row.try_get("file_name")?,
            status: row.try_get("status")?,
            started_at: row.try_get("started_at")?,
            finished_at: row.try_get("finished_at")?,
            counts: serde_json::from_str(&counts).unwrap_or_default(),
            report: parse_json(row.try_get::<Option<String>, _>("report")?.as_deref()),
        });
    }
    Ok(batches)
}

/// `import_batches.source_kind` → the wire enum (unknown kinds fall back to
/// `manual`; the DDL check makes that unreachable in practice).
fn source_kind_from_str(value: &str) -> kata_core::import::SourceKind {
    use kata_core::import::SourceKind;
    match value {
        "folder" => SourceKind::Folder,
        "cloud_url" => SourceKind::CloudUrl,
        "youtube" => SourceKind::Youtube,
        "site" => SourceKind::Site,
        "document" => SourceKind::Document,
        "spreadsheet" => SourceKind::Spreadsheet,
        "csv" => SourceKind::Csv,
        "legacy_tracker" => SourceKind::LegacyTracker,
        "health_export" => SourceKind::HealthExport,
        "catalog" => SourceKind::Catalog,
        _ => SourceKind::Manual,
    }
}

/// Parse a stored JSON column, tolerating `NULL` and malformed text.
fn parse_json(value: Option<&str>) -> Option<serde_json::Value> {
    serde_json::from_str(value?).ok()
}

#[cfg(test)]
#[path = "import_tests.rs"]
mod import_tests;
