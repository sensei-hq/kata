//! Commit tests: a reviewed [`StagedPlan`] against in-memory SQLite.
//!
//! These are the **commit-path acceptance tests** for `docs/specs/import.md`:
//! R-3-13 (idempotency + batch), R-3-1 (review toggles), R-2-4 (device), and
//! the folder AC (R-3-2: followable program with durations + calendar).

#![allow(clippy::unwrap_used, reason = "tests assert on the happy path")]

use std::path::Path;

use kata_core::import::{CommitOutcome, LOCAL_USER_ID, PlanCounts, StagedPlan};
use kata_import::discover_folder;
use sqlx::SqlitePool;

use crate::import::CommitPlan;

/// A realistic folder tree: 3 videos with day hints, a subfolder group,
/// 2 documents (one named like a calendar), a README, and an unsupported file.
fn program_tree(prefix: &str) -> tempfile::TempDir {
    let dir = tempfile::tempdir().unwrap();
    let program = dir.path().join(format!("{prefix}P90X3 Deluxe"));
    std::fs::create_dir_all(program.join("Del Combat 25")).unwrap();
    std::fs::create_dir_all(program.join("Documentation")).unwrap();
    std::fs::write(program.join("D1 Total Synergistics.mp4"), b"v").unwrap();
    std::fs::write(program.join("D2 Cardio.mp4"), b"v").unwrap();
    std::fs::write(program.join("Del Combat 25/Combat 30 Kick Start.mp4"), b"v").unwrap();
    std::fs::write(program.join("Documentation/Nutrition Guide.pdf"), b"p").unwrap();
    std::fs::write(program.join("Documentation/Program Calendar.pdf"), b"p").unwrap();
    std::fs::write(program.join("README.md"), b"r").unwrap();
    std::fs::write(program.join("notes.xyz"), b"n").unwrap();
    dir
}

/// The local-mode database (schema installed, sentinel user).
async fn local_db() -> SqlitePool {
    crate::open("sqlite::memory:").await.unwrap()
}

async fn count(pool: &SqlitePool, table: &str) -> i64 {
    sqlx::query_scalar(&format!("select count(*) from {table}"))
        .fetch_one(pool)
        .await
        .unwrap()
}

/// A full commit of the folder plan; returns the outcome and the plan.
///
/// Each prefix gets its own temporary directory so two imports never share a
/// mount-invariance-sensitive path.
async fn commit_tree(
    pool: &SqlitePool,
    prefix: &str,
) -> (CommitOutcome, StagedPlan, tempfile::TempDir) {
    let dir = program_tree(prefix);
    let plan = discover_folder(&dir.path().join(format!("{prefix}P90X3 Deluxe"))).unwrap();
    let outcome = pool.commit(pool, LOCAL_USER_ID, &plan).await.unwrap();
    (outcome, plan, dir)
}

#[tokio::test]
async fn commits_the_folder_plan_end_to_end() {
    let pool = local_db().await;
    let (outcome, plan, _dir) = commit_tree(&pool, "A ").await;

    assert!(!outcome.duplicate);
    assert!(outcome.batch_id.is_some(), "import_batches row recorded");

    // Counts agree with the plan's review counts (R-3-1 ↔ R-3-13).
    let expected = plan.counts();
    assert_eq!(outcome.counts.created, expected);
    assert_eq!(outcome.counts.skipped, PlanCounts::default());

    assert_eq!(count(&pool, "metadata_programs").await, 1);
    assert_eq!(count(&pool, "metadata_workouts").await, 3);
    assert_eq!(count(&pool, "content_media_references").await, 6);
    assert_eq!(count(&pool, "metadata_supporting_content").await, 3);
    assert_eq!(count(&pool, "metadata_calendars").await, 1);
    assert_eq!(count(&pool, "metadata_calendar_entries").await, 3);
    assert_eq!(count(&pool, "content_storage_devices").await, 1);
    assert_eq!(count(&pool, "content_workout_media").await, 3);
    assert_eq!(count(&pool, "tracking_import_batches").await, 1);
}

#[tokio::test]
async fn committed_program_is_followable_and_linked() {
    let pool = local_db().await;
    let (outcome, _plan, _dir) = commit_tree(&pool, "B ").await;
    let batch = outcome.batch_id.unwrap().to_string();

    let program: (String, String) =
        sqlx::query_as("select name, source from metadata_programs where is_deleted = 0")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(program.0, "B P90X3 Deluxe");
    assert_eq!(program.1, "user_created");

    // Every workout belongs to the program and has a linked video.
    let linked: Vec<(String, Option<String>, String)> = sqlx::query_as(
        "select w.name, w.duration, m.file_format \
         from metadata_workouts w \
         join content_workout_media wm on wm.workout_id = w.id \
         join content_media_references m on m.id = wm.media_ref_id \
         order by w.sort_order",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(linked.len(), 3);
    assert!(linked.iter().all(|(_, _, f)| f == "mp4"));

    // The calendar is program-scoped and points at the three workouts.
    let entries: Vec<(i64, i64, i64)> = sqlx::query_as(
        "select e.week_number, e.day_of_week, e.session_number \
         from metadata_calendar_entries e \
         join metadata_calendars c on c.id = e.calendar_id \
         where c.program_id = (select id from metadata_programs limit 1) \
         order by e.week_number, e.day_of_week",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(entries, vec![(1, 1, 1), (1, 2, 1), (1, 3, 1)]);

    let raw: Vec<(String, String)> =
        sqlx::query_as("select id, typeof(id) from tracking_import_batches")
            .fetch_all(&pool)
            .await
            .unwrap();
    eprintln!("RAW BATCH ROWS: {raw:?} (queried {batch})");

    // The batch row carries the checksum (idempotency key) and counts.
    let (status, checksum, counts): (String, String, String) = sqlx::query_as(
        "select status, file_checksum, counts from tracking_import_batches where id = ?",
    )
    .bind(&batch)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(status, "completed");
    assert_eq!(checksum.len(), 64, "sha256 hex digest");
    assert!(counts.contains("\"created\""));
}

#[tokio::test]
async fn re_import_of_identical_input_is_a_noop() {
    let pool = local_db().await;
    let dir = program_tree("C ");
    let path = dir.path().join("C P90X3 Deluxe");

    let plan = discover_folder(&path).unwrap();
    let first = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    assert!(!first.duplicate);

    // Same bytes, same checksum ⇒ identical input (R-3-13).
    let plan_again = discover_folder(&path).unwrap();
    assert_eq!(plan.input_checksum, plan_again.input_checksum);
    let second = pool
        .commit(&pool, LOCAL_USER_ID, &plan_again)
        .await
        .unwrap();

    assert!(second.duplicate, "identical re-import short-circuits");
    assert_eq!(second.batch_id, first.batch_id, "same batch, no new row");
    assert_eq!(second.counts.created, PlanCounts::default());
    assert_eq!(second.counts.skipped, plan_again.counts());
    assert_eq!(count(&pool, "tracking_import_batches").await, 1);
    assert_eq!(count(&pool, "metadata_programs").await, 1);
    assert_eq!(count(&pool, "metadata_workouts").await, 3);
}

#[tokio::test]
async fn deselecting_items_is_honored_and_reported() {
    let pool = local_db().await;
    let dir = program_tree("D ");
    let mut plan = discover_folder(&dir.path().join("D P90X3 Deluxe")).unwrap();

    plan.workouts[0].selected = false;
    plan.supporting.retain(|s| s.title != "Nutrition Guide");
    let expected = plan.counts();

    let outcome = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    assert_eq!(outcome.counts.created, expected);
    assert_eq!(outcome.counts.created.workouts, 2);
    assert_eq!(
        outcome.counts.created.entries, 2,
        "deselected workout dropped"
    );
    assert_eq!(count(&pool, "metadata_workouts").await, 2);
    assert_eq!(count(&pool, "metadata_calendar_entries").await, 2);
}

#[tokio::test]
async fn deselecting_the_program_creates_nothing() {
    let pool = local_db().await;
    let dir = program_tree("E ");
    let mut plan = discover_folder(&dir.path().join("E P90X3 Deluxe")).unwrap();
    plan.program.as_mut().unwrap().selected = false;

    let outcome = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    assert_eq!(outcome.counts.created, PlanCounts::default());
    assert_eq!(outcome.counts.skipped, PlanCounts::default());
    assert!(outcome.batch_id.is_none(), "nothing created ⇒ no batch row");
    assert_eq!(count(&pool, "metadata_programs").await, 0);
    assert_eq!(count(&pool, "content_media_references").await, 0);
    assert_eq!(count(&pool, "content_storage_devices").await, 0);
}

#[tokio::test]
async fn a_second_distinct_folder_shares_the_local_device_row() {
    let pool = local_db().await;
    let (_first, first_plan, _dir1) = commit_tree(&pool, "F1 ").await;
    let (_second, second_plan, _dir2) = commit_tree(&pool, "F2 ").await;
    assert_ne!(
        first_plan.input_checksum, second_plan.input_checksum,
        "different folders are different inputs, even with identical trees"
    );
    assert_eq!(count(&pool, "metadata_programs").await, 2);
    assert_eq!(
        count(&pool, "content_storage_devices").await,
        1,
        "the local disk is one device, however many folders live on it"
    );
    assert_eq!(count(&pool, "tracking_import_batches").await, 2);
}

#[tokio::test]
async fn editing_the_folder_creates_only_the_new_entities() {
    let pool = local_db().await;
    let dir = program_tree("G ");
    let path = dir.path().join("G P90X3 Deluxe");

    let plan = discover_folder(&path).unwrap();
    pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();

    // New content ⇒ new checksum ⇒ not a duplicate import…
    std::fs::write(path.join("D3 Yoga.mp4"), b"v").unwrap();
    let edited = discover_folder(&path).unwrap();
    assert_ne!(edited.input_checksum, plan.input_checksum);

    let outcome = pool.commit(&pool, LOCAL_USER_ID, &edited).await.unwrap();
    assert!(!outcome.duplicate);
    eprintln!(
        "EDITED created={:?} skipped={:?}",
        outcome.counts.created, outcome.counts.skipped
    );
    assert_eq!(outcome.counts.created.workouts, 1, "the new video only");
    assert!(
        outcome.counts.skipped.workouts >= 3,
        "existing workouts skip on their natural key"
    );
    assert_eq!(
        outcome.counts.created.workouts + outcome.counts.skipped.workouts,
        edited.counts().workouts,
        "created + skipped accounts for every selected workout"
    );
    assert_eq!(count(&pool, "metadata_workouts").await, 4);
    assert_eq!(
        count(&pool, "metadata_calendars").await,
        1,
        "calendar reused"
    );
}

#[tokio::test]
async fn commit_is_scoped_to_the_imported_tree() {
    let pool = local_db().await;
    let dir = program_tree("H ");
    let plan = discover_folder(&dir.path().join("H P90X3 Deluxe")).unwrap();

    // A failing commit (bad user id type is not possible; force a constraint
    // violation by committing into a table-less pool) must not write anything.
    let empty = crate::connect("sqlite::memory:").await.unwrap();
    assert!(empty.commit(&empty, LOCAL_USER_ID, &plan).await.is_err());

    // The good pool still commits the same plan cleanly.
    let outcome = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    assert_eq!(outcome.counts.created.workouts, 3);
    assert_eq!(count(&pool, "metadata_workouts").await, 3);
}

#[tokio::test]
async fn local_user_id_is_stable_and_valid() {
    assert_eq!(LOCAL_USER_ID.len(), 36);
    let uuid: uuid::Uuid = LOCAL_USER_ID.parse().unwrap();
    assert_eq!(uuid.to_string(), LOCAL_USER_ID);
    // The sentinel must never collide with a real (v4) account id.
    assert_eq!(uuid.get_version_num(), 4);
}

#[test]
fn discover_is_pure_shaped_for_commit() {
    // Both sides of the pipeline agree on the plan's shape.
    let dir = program_tree("I ");
    let path = dir.path().join("I P90X3 Deluxe");
    let plan = discover_folder(&path).unwrap();
    assert!(Path::new(&plan.source_detail).is_absolute());
    assert_eq!(plan.source_kind.as_str(), "folder");
}

// ---------------------------------------------------------------------------
// History imports (R-3-12, R-3-14): a tabular plan with logs, no program.
// ---------------------------------------------------------------------------

const HISTORY_CSV: &str = "Date,Program Name,Exercise,Sets,Reps,Weight,Duration,Energy Level (1-5)\n\
2026-02-18,Lower Body Strength,Smith/Barbell Squat,4,5,,,3\n\
2026-02-18,Lower Body Strength,Romanian Deadlift,3,6-8,,,\n\
2026-02-20,Cardio,Run,1,,,30,4\n";

fn history_csv(contents: &str) -> tempfile::TempPath {
    let mut file = tempfile::NamedTempFile::new().unwrap();
    std::io::Write::write_all(&mut file, contents.as_bytes()).unwrap();
    file.into_temp_path()
}

fn history_plan(path: &Path) -> StagedPlan {
    let survey = kata_import::survey_csv(path).unwrap();
    let map = survey.to_map(kata_core::tabular::TabularSource::Csv);
    kata_import::discover_csv(path, &map).unwrap()
}

#[tokio::test]
async fn history_commit_writes_logs_and_sets() {
    let pool = local_db().await;
    let path = history_csv(HISTORY_CSV);
    let plan = history_plan(&path);

    let outcome = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    assert!(!outcome.duplicate);
    assert!(outcome.batch_id.is_some());
    assert_eq!(outcome.counts.created.logs, 3);
    assert_eq!(outcome.counts.created.log_sets, 8, "4 + 3 + 1");
    assert_eq!(count(&pool, "tracking_workout_logs").await, 3);
    assert_eq!(count(&pool, "tracking_workout_log_sets").await, 8);
    // No program was invented for a history-only import.
    assert_eq!(count(&pool, "metadata_programs").await, 0);
}

#[tokio::test]
async fn history_commit_preserves_fuzzy_reps_and_energy() {
    let pool = local_db().await;
    let path = history_csv(HISTORY_CSV);
    let plan = history_plan(&path);
    pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();

    let fuzzy: String =
        sqlx::query_scalar("select reps from tracking_workout_log_sets where reps = '6-8' limit 1")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(fuzzy, "6-8", "fuzzy reps are preserved as text (R-2-6)");

    let energy: i64 = sqlx::query_scalar(
        "select energy_level from tracking_workout_logs where ad_hoc_name = 'Smith/Barbell Squat'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(energy, 3);

    // Unlinked rows carry the legacy activity name (R-3-12).
    let ad_hoc: i64 = sqlx::query_scalar(
        "select count(*) from tracking_workout_logs where ad_hoc_name is not null",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(ad_hoc, 3, "no library to link against ⇒ all ad-hoc");
}

#[tokio::test]
async fn identical_history_reimport_is_a_noop() {
    let pool = local_db().await;
    let path = history_csv(HISTORY_CSV);
    let plan = history_plan(&path);
    let first = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    assert_eq!(first.counts.created.logs, 3);

    let second = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    assert!(second.duplicate, "identical file + mapping (R-3-13)");
    assert_eq!(second.counts.created.logs, 0);
    assert_eq!(second.counts.skipped.logs, 3);
    assert_eq!(
        count(&pool, "tracking_workout_logs").await,
        3,
        "no duplicates"
    );
    assert_eq!(count(&pool, "tracking_import_batches").await, 1);
}

#[tokio::test]
async fn deselecting_a_log_excludes_it_and_its_sets() {
    let pool = local_db().await;
    let path = history_csv(HISTORY_CSV);
    let mut plan = history_plan(&path);
    plan.logs[1].selected = false; // the 3-set deadlift row

    let outcome = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    assert_eq!(outcome.counts.created.logs, 2);
    assert_eq!(outcome.counts.created.log_sets, 5, "4 + 1");
    assert_eq!(count(&pool, "tracking_workout_logs").await, 2);
}

#[tokio::test]
async fn logs_record_the_import_batch_as_provenance() {
    let pool = local_db().await;
    let path = history_csv(HISTORY_CSV);
    let plan = history_plan(&path);
    let outcome = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    let batch_id = outcome.batch_id.unwrap().to_string();

    let linked: i64 =
        sqlx::query_scalar("select count(*) from tracking_workout_logs where import_batch_id = ?")
            .bind(&batch_id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(linked, 3, "every row points back at its batch (R-3-12)");

    let source: String =
        sqlx::query_scalar("select tracking_source from tracking_workout_logs limit 1")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(
        source, "manual",
        "a legacy tracker is the user's own history"
    );
}

#[tokio::test]
async fn history_rows_land_under_the_acting_user() {
    let pool = local_db().await;
    let path = history_csv(HISTORY_CSV);
    let plan = history_plan(&path);
    let other = "22222222-2222-4222-8222-222222222222";

    pool.commit(&pool, other, &plan).await.unwrap();
    let mine: i64 =
        sqlx::query_scalar("select count(*) from tracking_workout_logs where user_id = ?")
            .bind(other)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(mine, 3, "history lands in whoever is using the app (OQ-21)");
    let local: i64 =
        sqlx::query_scalar("select count(*) from tracking_workout_logs where user_id = ?")
            .bind(LOCAL_USER_ID)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(local, 0);

    // The same file still commits for a different user — the short-circuit is
    // per (user, checksum), not global.
    let outcome = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    assert!(!outcome.duplicate);
    assert_eq!(outcome.counts.created.logs, 3);
}

// ---------------------------------------------------------------------------
// History linking (R-3-12): the daemon enriches the plan, commit honours it.
// ---------------------------------------------------------------------------

/// Seed an owned program + its workouts, the way a folder import would.
async fn seed_library(pool: &SqlitePool, program: &str, workouts: &[&str]) -> Vec<String> {
    let program_id = uuid::Uuid::new_v5(&uuid::Uuid::NAMESPACE_DNS, program.as_bytes()).to_string();
    sqlx::query(
        "insert into metadata_programs (id, user_id, name, source, is_deleted) \
         values (?, ?, ?, 'user_created', 0)",
    )
    .bind(&program_id)
    .bind(LOCAL_USER_ID)
    .bind(program)
    .execute(pool)
    .await
    .unwrap();

    let mut ids = Vec::new();
    for name in workouts {
        let id = uuid::Uuid::new_v5(
            &uuid::Uuid::NAMESPACE_DNS,
            format!("{program}|{name}").as_bytes(),
        )
        .to_string();
        sqlx::query(
            "insert into metadata_workouts (id, user_id, program_id, name, is_deleted) \
             values (?, ?, ?, ?, 0)",
        )
        .bind(&id)
        .bind(LOCAL_USER_ID)
        .bind(&program_id)
        .bind(name)
        .execute(pool)
        .await
        .unwrap();
        ids.push(id);
    }
    ids
}

/// Preflight a CSV and link it against the pool's library (the daemon's step).
async fn linked_history_plan(pool: &SqlitePool, contents: &str) -> StagedPlan {
    let path = history_csv(contents);
    let mut plan = history_plan(&path);
    let library = crate::import::library(pool, LOCAL_USER_ID).await.unwrap();
    kata_import::link_plan(&mut plan, &library);
    plan
}

const LINKED_CSV: &str = "Date,Program Name,Exercise,Sets,Reps\n\
2026-02-18,P90X3,Accelerator,3,10\n\
2026-02-19,P90X3,Agility X,1,,\n\
2026-02-20,Lower Body Strength,Smith/Barbell Squat,4,5\n";

#[tokio::test]
async fn library_lists_workouts_with_programs_and_aliases() {
    let pool = local_db().await;
    seed_library(&pool, "P90X3", &["Accelerator"]).await;
    sqlx::query(
        "insert into metadata_workout_aliases (id, user_id, workout_id, alias, source, is_deleted) \
         values (?, ?, (select id from metadata_workouts limit 1), 'The Accelerator', 'user', 0)",
    )
    .bind(uuid::Uuid::new_v4().to_string())
    .bind(LOCAL_USER_ID)
    .execute(&pool)
    .await
    .unwrap();

    let library = crate::import::library(&pool, LOCAL_USER_ID).await.unwrap();
    assert_eq!(library.len(), 1);
    assert_eq!(library[0].name, "Accelerator");
    assert_eq!(library[0].program_name.as_deref(), Some("P90X3"));
    assert_eq!(library[0].aliases, vec!["The Accelerator"]);
    assert!(library[0].program_id.is_some());

    // Another owner sees nothing of it.
    let other = crate::import::library(&pool, "22222222-2222-4222-8222-222222222222")
        .await
        .unwrap();
    assert_eq!(other.len(), 0);
}

#[tokio::test]
async fn commit_attaches_linked_logs_and_keeps_unmatched_ones_ad_hoc() {
    let pool = local_db().await;
    let workout_ids = seed_library(&pool, "P90X3", &["Accelerator", "Agility X"]).await;
    let plan = linked_history_plan(&pool, LINKED_CSV).await;

    let counts = plan.link_counts();
    assert_eq!(counts.linked, 2);
    assert_eq!(counts.ad_hoc, 1);
    assert_eq!(counts.needs_review, 0);

    let outcome = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    assert_eq!(outcome.counts.created.logs, 3);

    let linked: Vec<(String, Option<String>, Option<String>)> = sqlx::query_as(
        "select workout_id, program_id, ad_hoc_name from tracking_workout_logs \
         where workout_id is not null order by logged_at",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(linked.len(), 2, "two rows found their workout");
    assert!(workout_ids.contains(&linked[0].0));
    assert_eq!(linked[0].1, linked[1].1, "both point at P90X3");
    assert!(linked.iter().all(|(_, _, ad_hoc)| ad_hoc.is_none()));

    let ad_hoc: Option<String> = sqlx::query_scalar(
        "select ad_hoc_name from tracking_workout_logs where ad_hoc_name is not null",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(ad_hoc.as_deref(), Some("Smith/Barbell Squat"));
    assert_eq!(
        count(&pool, "metadata_workout_aliases").await,
        0,
        "exact links need no alias"
    );
}

#[tokio::test]
async fn a_declined_link_imports_as_ad_hoc() {
    let pool = local_db().await;
    seed_library(&pool, "P90X3", &["Accelerator", "Agility X"]).await;
    let mut plan = linked_history_plan(&pool, LINKED_CSV).await;
    plan.logs[0].link.as_mut().unwrap().accepted = false;

    assert_eq!(plan.link_counts().linked, 1);
    assert_eq!(plan.link_counts().needs_review, 1);

    pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    let names: Vec<String> = sqlx::query_scalar(
        "select ad_hoc_name from tracking_workout_logs where ad_hoc_name is not null order by 1",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(names, vec!["Accelerator", "Smith/Barbell Squat"]);
}

#[tokio::test]
async fn a_fuzzy_link_teaches_an_alias_for_the_next_import() {
    let pool = local_db().await;
    seed_library(&pool, "Les Mills Combat", &["Combat 30 Kick Start"]).await;

    let csv = "Date,Exercise\n2026-02-18,Combat 30 Kickstart\n";
    let plan = linked_history_plan(&pool, csv).await;
    let link = plan.logs[0].link.as_ref().unwrap().clone();
    assert_eq!(link.method, kata_core::import::MatchMethod::Fuzzy);
    assert!(link.accepted, "one typo, nothing else close");
    pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();

    let alias: (String, String) =
        sqlx::query_as("select alias, source from metadata_workout_aliases limit 1")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(alias.0, "Combat 30 Kickstart");
    assert_eq!(alias.1, "import");

    // The next import of the same spelling matches the alias, not a guess.
    let again = linked_history_plan(&pool, "Date,Exercise\n2026-03-01,Combat 30 Kickstart\n").await;
    let link = again.logs[0].link.as_ref().unwrap();
    assert_eq!(link.method, kata_core::import::MatchMethod::Alias);
    assert!(link.accepted);
}

#[tokio::test]
async fn a_link_to_a_missing_workout_falls_back_to_ad_hoc() {
    let pool = local_db().await;
    let mut plan = linked_history_plan(&pool, "Date,Exercise\n2026-02-18,Accelerator\n").await;
    // Simulate a workout deleted between preflight and commit.
    plan.logs[0].link = Some(kata_core::import::StagedLogLink {
        workout_id: uuid::Uuid::new_v4(),
        workout_name: "Accelerator".into(),
        program_id: None,
        program_name: None,
        confidence: 1.0,
        method: kata_core::import::MatchMethod::Exact,
        accepted: true,
        alternatives: vec![],
    });

    let outcome = pool.commit(&pool, LOCAL_USER_ID, &plan).await.unwrap();
    assert_eq!(outcome.counts.created.logs, 1);
    let row: (Option<String>, Option<String>) =
        sqlx::query_as("select workout_id, ad_hoc_name from tracking_workout_logs limit 1")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert!(row.0.is_none());
    assert_eq!(row.1.as_deref(), Some("Accelerator"), "history is not lost");
}
