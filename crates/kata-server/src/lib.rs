//! Kata daemon library.
//!
//! `katad` owns all state — the database, the job queue, workers, and the SSE
//! firehose. The CLI (`kata`) and the desktop UI are thin HTTP clients over the
//! loopback port. See `docs/specs/architecture.md`.

#![forbid(unsafe_code)]

use axum::{
    Json, Router,
    extract::{Query, State},
    response::sse::{Event, KeepAlive, Sse},
    routing::{get, post},
};
use kata_core::{Action, StateEvent, TaskEvent, TaskStage};
use media_scan::MediaKind;
use tokio::sync::broadcast;
use tokio_stream::StreamExt;
use tokio_stream::wrappers::BroadcastStream;

use axum::http::StatusCode;
use kata_core::import::{CommitOutcome, PreflightRequest, PreflightResponse, StagedPlan};
use kata_db::import::CommitPlan;
use sqlx::SqlitePool;

/// In-memory database URL (tests and the fallback state).
const IN_MEMORY: &str = "sqlite::memory:";

/// How many recent import batches `GET /api/batches` returns.
const BATCH_LIST_LIMIT: i64 = 50;

/// Default on-disk database path: the per-user device data directory
/// (`~/.local/share/kata/kata.db` on Linux, `~/Library/Application Support/
/// kata/kata.db` on macOS).
///
/// The device owns this file — nothing here is ever committed or synced
/// without the user's account (R-10-4, PRD §10.1).
#[must_use]
pub fn default_db_path() -> std::path::PathBuf {
    let base = std::env::var_os("XDG_DATA_HOME")
        .map(std::path::PathBuf::from)
        .or_else(|| {
            std::env::var_os("HOME").map(|home| {
                let home = std::path::PathBuf::from(home);
                if cfg!(target_os = "macos") {
                    home.join("Library/Application Support")
                } else {
                    home.join(".local/share")
                }
            })
        })
        .unwrap_or_else(|| std::path::PathBuf::from("."));
    base.join("kata").join("kata.db")
}

/// Shared application state: two broadcast channels feeding the SSE streams.
#[derive(Clone)]
pub struct AppState {
    state_tx: broadcast::Sender<StateEvent>,
    task_tx: broadcast::Sender<TaskEvent>,
    /// The local SQLite database. In-memory until the daemon resolves the
    /// device data directory (`main.rs`).
    db: SqlitePool,
}

impl Default for AppState {
    fn default() -> Self {
        // In-memory, freshly-initialized database (`kata-db` pins this pool to
        // one connection, so the schema survives for the state's lifetime).
        let db = tokio::runtime::Runtime::new()
            .expect("tokio runtime")
            .block_on(kata_db::open(IN_MEMORY))
            .expect("in-memory local database initializes");
        Self::with_db(db)
    }
}

impl AppState {
    /// Create the state with an **in-memory** local database (schema
    /// installed) — used by tests, which prefer the ambient runtime.
    ///
    /// # Errors
    ///
    /// Fails when the bundled schema cannot be installed.
    pub async fn in_memory() -> kata_db::Result<Self> {
        let db = kata_db::open(IN_MEMORY).await?;
        Ok(Self::with_db(db))
    }

    /// Create the state with an **in-memory** local database (schema
    /// installed) — tests and the CLI's own dry paths. The daemon uses
    /// [`with_db`](Self::with_db) around the on-disk database instead.
    ///
    /// # Panics
    ///
    /// Never in practice — the in-memory schema install is exercised by
    /// `kata-db`'s tests; a failure here means a broken `sqlite.sql`.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Create the state around an already-open database.
    #[must_use]
    pub fn with_db(db: SqlitePool) -> Self {
        let (state_tx, _) = broadcast::channel(256);
        let (task_tx, _) = broadcast::channel(256);
        Self {
            state_tx,
            task_tx,
            db,
        }
    }

    /// The local database handle.
    #[must_use]
    pub fn db(&self) -> &SqlitePool {
        &self.db
    }

    /// Publish a new-state event to every connected UI.
    pub fn publish_state(&self, entity: &str, data: serde_json::Value) {
        let _ = self.state_tx.send(StateEvent {
            action: Action::Add,
            entity: entity.to_owned(),
            data,
        });
    }

    /// Publish a task lifecycle event to every connected UI.
    pub fn publish_task(&self, event: TaskEvent) {
        let _ = self.task_tx.send(event);
    }

    /// Subscribe to the state stream.
    pub fn subscribe_state(&self) -> broadcast::Receiver<StateEvent> {
        self.state_tx.subscribe()
    }

    /// Subscribe to the task stream.
    pub fn subscribe_tasks(&self) -> broadcast::Receiver<TaskEvent> {
        self.task_tx.subscribe()
    }
}

/// Build the daemon router bound to `state`.
#[must_use = "returns the daemon's HTTP router"]
pub fn router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/api/events", get(state_events))
        .route("/api/tasks", get(task_events))
        .route("/api/scan", post(scan))
        .route("/api/import/preflight", post(preflight))
        .route("/api/import/inspect", post(inspect))
        .route("/api/import/commit", post(commit))
        .route("/api/batches", get(batches))
        .with_state(state)
}

/// The owner an import acts as: `?user=<uuid>` in cloud mode, the local
/// sentinel otherwise (OQ-19/OQ-21 — history lands in whoever is using the
/// app, never in a seed).
fn owner(query: &OwnerQuery) -> String {
    query
        .user
        .clone()
        .unwrap_or_else(|| kata_core::import::LOCAL_USER_ID.to_owned())
}

/// `?user=<uuid>` — optional owner override on the import/batch endpoints.
#[derive(Debug, Default, serde::Deserialize)]
struct OwnerQuery {
    /// The acting user's id (`LOCAL_USER_ID` when omitted).
    user: Option<String>,
}

/// `POST /api/import/inspect` — survey a tabular file, write nothing (R-3-14).
async fn inspect(
    Json(request): Json<kata_core::tabular::InspectRequest>,
) -> Result<Json<kata_core::tabular::InspectResponse>, (StatusCode, Json<serde_json::Value>)> {
    let survey = kata_import::survey_csv(&request.path).map_err(|e| user_error(&e))?;
    Ok(Json(kata_core::tabular::InspectResponse { survey }))
}

/// `GET /api/batches` — import history for the batch list (R-3-13).
async fn batches(
    State(state): State<AppState>,
    Query(query): Query<OwnerQuery>,
) -> Result<Json<serde_json::Value>, StatusCode> {
    let rows = kata_db::import::list_batches(state.db(), &owner(&query), BATCH_LIST_LIMIT)
        .await
        .map_err(|err| {
            tracing::error!("batch list failed: {err}");
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    Ok(Json(serde_json::json!({ "batches": rows })))
}

/// `GET /health` — liveness + version gate for the CLI.
async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "ok": true, "version": env!("CARGO_PKG_VERSION") }))
}

/// `GET /api/events` — the UI state stream (SSE).
async fn state_events(
    State(state): State<AppState>,
) -> Sse<impl tokio_stream::Stream<Item = Result<Event, std::convert::Infallible>>> {
    let rx = state.subscribe_state();
    let stream = BroadcastStream::new(rx).filter_map(|res| match res {
        Ok(ev) => Some(Ok(Event::default()
            .event("state")
            .data(serde_json::to_string(&ev).unwrap_or_default()))),
        Err(_) => None, // lagged receiver — skip
    });
    Sse::new(stream).keep_alive(KeepAlive::default())
}

/// `GET /api/tasks` — job lifecycle stream (SSE).
async fn task_events(
    State(state): State<AppState>,
) -> Sse<impl tokio_stream::Stream<Item = Result<Event, std::convert::Infallible>>> {
    let rx = state.subscribe_tasks();
    let stream = BroadcastStream::new(rx).filter_map(|res| match res {
        Ok(ev) => Some(Ok(Event::default()
            .event("task")
            .data(serde_json::to_string(&ev).unwrap_or_default()))),
        Err(_) => None,
    });
    Sse::new(stream).keep_alive(KeepAlive::default())
}

/// A scan request body: the directory to index.
#[derive(Debug, serde::Deserialize)]
struct ScanRequest {
    /// Directory to scan.
    path: std::path::PathBuf,
}

/// `POST /api/import/preflight` — build the staged plan, write nothing (R-3-1).
///
/// The plan is the review payload *and* the commit input: the client shows it,
/// toggles items, and posts it back to `/api/import/commit`.
///
/// Adapters stay pure and DB-free; after one produces history rows, the daemon
/// links them against the owner's library (`?user=`, OQ-21) so review shows
/// "linked vs ad-hoc" instead of discovering it after commit (R-3-12).
async fn preflight(
    State(state): State<AppState>,
    Query(query): Query<OwnerQuery>,
    Json(request): Json<PreflightRequest>,
) -> Result<Json<PreflightResponse>, (StatusCode, Json<serde_json::Value>)> {
    let mut plan = match request {
        PreflightRequest::Folder { path } => {
            kata_import::discover_folder(&path).map_err(|e| user_error(&e))?
        }
        PreflightRequest::Csv { path, map } => {
            // No map ⇒ use the mapper's own proposal (the CLI always sends the
            // survey's proposal, but a script may omit it).
            let map = match map {
                Some(map) => map,
                None => kata_import::survey_csv(&path)
                    .map_err(|e| user_error(&e))?
                    .to_map(kata_core::tabular::TabularSource::Csv),
            };
            kata_import::discover_csv(&path, &map).map_err(|e| user_error(&e))?
        }
        other => {
            return Err((
                StatusCode::NOT_IMPLEMENTED,
                Json(serde_json::json!({
                    "error": "adapter not implemented yet",
                    "request": other,
                })),
            ));
        }
    };

    if !plan.logs.is_empty() {
        let library = kata_db::import::library(state.db(), &owner(&query))
            .await
            .map_err(|err| {
                tracing::error!("library load failed: {err}");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(serde_json::json!({ "error": err.to_string() })),
                )
            })?;
        kata_import::link_plan(&mut plan, &library);
    }

    Ok(Json(PreflightResponse { plan }))
}

/// `POST /api/import/commit` — commit a reviewed plan (R-3-1, R-3-13).
///
/// The body is the (possibly edited) plan from preflight. Deselecting the
/// program cancels the import; identical input is a no-op.
async fn commit(
    State(state): State<AppState>,
    Query(query): Query<OwnerQuery>,
    Json(plan): Json<StagedPlan>,
) -> Result<Json<CommitOutcome>, (StatusCode, Json<serde_json::Value>)> {
    let outcome = state
        .db
        .commit(&state.db, &owner(&query), &plan)
        .await
        .map_err(|err| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": err.to_string() })),
            )
        })?;

    // The review completion screen (and every other client) sees the import.
    state.publish_state("import", serde_json::to_value(&outcome).unwrap_or_default());
    Ok(Json(outcome))
}

/// Map an adapter error to a response: bad input → 422, otherwise 500.
fn user_error(err: &kata_import::ImportError) -> (StatusCode, Json<serde_json::Value>) {
    let status = if kata_import::is_user_error(err) {
        StatusCode::UNPROCESSABLE_ENTITY
    } else {
        StatusCode::INTERNAL_SERVER_ERROR
    };
    (
        status,
        Json(serde_json::json!({ "error": err.to_string() })),
    )
}

/// `POST /api/scan` — enqueue a scan job for a directory.
///
/// Validates the path, returns `202` with the `job_id`, and runs
/// `media-scan::scan` (+ best-effort ffprobe durations) as a background job:
/// lifecycle over the task stream, summary over the state stream.
async fn scan(
    State(state): State<AppState>,
    Json(req): Json<ScanRequest>,
) -> Result<(StatusCode, Json<serde_json::Value>), (StatusCode, Json<serde_json::Value>)> {
    if !req.path.is_dir() {
        return Err((
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(serde_json::json!({
                "error": "not a directory",
                "path": req.path,
            })),
        ));
    }

    let job_id = uuid::Uuid::new_v4();
    state.publish_task(TaskEvent {
        id: job_id,
        kind: "scan".into(),
        stage: TaskStage::Queued,
        progress: None,
        message: Some("scan queued".into()),
    });

    let job_state = state.clone();
    tokio::spawn(async move {
        run_scan_job(job_state, job_id, req.path).await;
    });

    Ok((
        StatusCode::ACCEPTED,
        Json(serde_json::json!({ "job_id": job_id })),
    ))
}

/// Run one scan job: walk + classify (`media-scan`), probe video durations
/// (ffprobe, best-effort), then publish task lifecycle and a state summary.
async fn run_scan_job(state: AppState, job_id: uuid::Uuid, root: std::path::PathBuf) {
    let emit = |stage: TaskStage, progress: Option<f32>, message: String| {
        state.publish_task(TaskEvent {
            id: job_id,
            kind: "scan".into(),
            stage,
            progress,
            message: Some(message),
        });
    };

    emit(TaskStage::Started, Some(0.0), "walking directory".into());

    let walk_root = root.clone();
    let walk = tokio::task::spawn_blocking(move || media_scan::scan(&walk_root));
    let files = match walk.await {
        Ok(Ok(files)) => files,
        Ok(Err(err)) => {
            emit(TaskStage::Failed, None, format!("scan failed: {err}"));
            return;
        }
        Err(err) => {
            emit(
                TaskStage::Failed,
                None,
                format!("scan worker panicked: {err}"),
            );
            return;
        }
    };

    emit(
        TaskStage::Progress,
        Some(0.8),
        "probing video durations".into(),
    );

    let probe_files = files.clone();
    let durations = tokio::task::spawn_blocking(move || {
        probe_files
            .iter()
            .filter(|f| f.kind == MediaKind::Video)
            .map(|f| {
                (
                    f.path
                        .file_name()
                        .map_or_else(String::new, |n| n.to_string_lossy().into_owned()),
                    media_scan::ffprobe_duration_sec(&f.path),
                )
            })
            .filter(|(_, d)| d.is_some())
            .collect::<Vec<(String, Option<f64>)>>()
    });

    let by_kind = |kind: MediaKind| files.iter().filter(|f| f.kind == kind).count();
    let total_bytes: u64 = files.iter().map(|f| f.size_bytes).sum();

    let summary = match durations.await {
        Ok(durations) => {
            let known: Vec<_> = durations
                .into_iter()
                .filter_map(|(name, d)| d.map(|d| (name, d)))
                .collect();
            serde_json::json!({
                "job_id": job_id,
                "root": root,
                "files": files.len(),
                "videos": by_kind(MediaKind::Video),
                "audio": by_kind(MediaKind::Audio),
                "images": by_kind(MediaKind::Image),
                "documents": by_kind(MediaKind::Document),
                "other": by_kind(MediaKind::Other),
                "total_bytes": total_bytes,
                "videos_with_duration": known.len(),
                "durations_sec": known,
            })
        }
        Err(err) => {
            emit(
                TaskStage::Failed,
                None,
                format!("duration probe panicked: {err}"),
            );
            return;
        }
    };

    state.publish_state("scan", summary.clone());
    emit(
        TaskStage::Completed,
        Some(1.0),
        format!(
            "scanned {} files ({} videos)",
            summary["files"], summary["videos"]
        ),
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use tower::ServiceExt; // brings `oneshot`

    #[tokio::test]
    async fn health_is_ok() {
        let app = router(AppState::in_memory().await.unwrap());
        let res = app
            .oneshot(
                Request::builder()
                    .uri("/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn scan_rejects_a_non_directory() {
        let app = router(AppState::in_memory().await.unwrap());
        let file = tempfile::NamedTempFile::new().unwrap();

        let res = app
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/scan")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        serde_json::json!({ "path": file.path() }).to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::UNPROCESSABLE_ENTITY);
    }

    #[tokio::test]
    async fn scan_runs_to_completion_and_publishes_summary() {
        let state = AppState::in_memory().await.unwrap();
        let mut tasks = state.subscribe_tasks();
        let mut events = state.subscribe_state();
        let app = router(state.clone());
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("clip.mp4"), b"v").unwrap();
        std::fs::write(dir.path().join("guide.pdf"), b"p").unwrap();

        let res = app
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/scan")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        serde_json::json!({ "path": dir.path() }).to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::ACCEPTED);

        // Task lifecycle reaches Completed (scan job runs on a spawned task).
        let deadline = std::time::Duration::from_secs(10);
        let mut completed = false;
        while let Ok(ev) = tokio::time::timeout(deadline, tasks.recv())
            .await
            .expect("event")
        {
            if ev.kind == "scan" && ev.stage == TaskStage::Completed {
                completed = true;
                break;
            }
        }
        assert!(completed, "scan job should reach Completed");

        // State stream carries the scan summary with classified counts.
        let ev = tokio::time::timeout(deadline, events.recv())
            .await
            .expect("state event")
            .expect("state channel open");
        assert_eq!(ev.entity, "scan");
        assert_eq!(ev.data["files"].as_i64(), Some(2));
        assert_eq!(ev.data["videos"].as_i64(), Some(1));
        assert_eq!(ev.data["documents"].as_i64(), Some(1));
    }

    /// A small program folder: two videos (one hinted), a doc, a README.
    fn program_tree() -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        let program = dir.path().join("P90X3 Deluxe");
        std::fs::create_dir_all(program.join("Documentation")).unwrap();
        std::fs::write(program.join("D1 Total Synergistics.mp4"), b"v").unwrap();
        std::fs::write(program.join("D2 Cardio.mp4"), b"v").unwrap();
        std::fs::write(program.join("Documentation/Nutrition Guide.pdf"), b"p").unwrap();
        std::fs::write(program.join("README.md"), b"r").unwrap();
        dir
    }

    /// POST a JSON body and decode the response as JSON.
    async fn post_json(
        app: &Router,
        uri: &str,
        body: serde_json::Value,
    ) -> (StatusCode, serde_json::Value) {
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri(uri)
                    .header("content-type", "application/json")
                    .body(Body::from(body.to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();
        let status = res.status();
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let json = serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null);
        (status, json)
    }

    #[tokio::test]
    async fn preflight_returns_a_staged_plan_without_writing() {
        let state = AppState::in_memory().await.unwrap();
        let app = router(state.clone());
        let dir = program_tree();

        let (status, body) = post_json(
            &app,
            "/api/import/preflight",
            serde_json::json!({
                "kind": "folder",
                "path": dir.path().join("P90X3 Deluxe"),
            }),
        )
        .await;
        assert_eq!(status, StatusCode::OK);

        let plan = &body["plan"];
        assert_eq!(plan["source_kind"], "folder");
        assert_eq!(plan["program"]["name"], "P90X3 Deluxe");
        assert_eq!(plan["workouts"].as_array().unwrap().len(), 2);
        assert_eq!(
            plan["media"].as_array().unwrap().len(),
            4,
            "2 videos + the pdf + the README"
        );
        assert_eq!(plan["calendars"][0]["entries"].as_array().unwrap().len(), 2);
        assert_eq!(plan["device"]["device_type"], "local");

        // Pure preflight: nothing landed in the database.
        let programs: i64 = sqlx::query_scalar("select count(*) from content_programs")
            .fetch_one(state.db())
            .await
            .unwrap();
        assert_eq!(programs, 0, "preflight writes nothing (R-3-1)");
    }

    #[tokio::test]
    async fn preflight_rejects_a_non_directory() {
        let app = router(AppState::in_memory().await.unwrap());
        let file = tempfile::NamedTempFile::new().unwrap();
        let (status, body) = post_json(
            &app,
            "/api/import/preflight",
            serde_json::json!({ "kind": "folder", "path": file.path() }),
        )
        .await;
        assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
        assert!(body["error"].as_str().unwrap().contains("not a directory"));
    }

    #[tokio::test]
    async fn preflight_reports_unimplemented_adapters() {
        let app = router(AppState::in_memory().await.unwrap());
        for kind in ["workbook", "health"] {
            let (status, body) = post_json(
                &app,
                "/api/import/preflight",
                serde_json::json!({ "kind": kind, "path": "/nowhere/input" }),
            )
            .await;
            assert_eq!(status, StatusCode::NOT_IMPLEMENTED, "{kind}");
            assert!(
                body["error"]
                    .as_str()
                    .unwrap()
                    .contains("not implemented yet"),
                "{kind}"
            );
        }
    }

    /// A CSV file with the legacy history shape (R-3-12/R-3-14).
    const HISTORY_CSV: &str = "Date,Program Name,Exercise,Sets,Reps,Weight,Duration,Energy Level (1-5)\n\
2026-02-18,Lower Body Strength,Smith/Barbell Squat,4,5,,,3\n\
2026-02-18,Lower Body Strength,Romanian Deadlift,3,6-8,,,\n\
2026-02-20,Cardio,Run,1,,,30,4\n";

    /// The history CSV's path (kept alive by the returned handle).
    fn history_csv() -> (tempfile::TempPath, String) {
        temp_csv(HISTORY_CSV)
    }

    /// Write `contents` to a temporary `.csv` and return it with its path.
    fn temp_csv(contents: &str) -> (tempfile::TempPath, String) {
        let mut file = tempfile::NamedTempFile::new().unwrap();
        std::io::Write::write_all(&mut file, contents.as_bytes()).unwrap();
        let path = file.into_temp_path();
        let text = path.to_string_lossy().into_owned();
        (path, text)
    }

    /// Seed an owned program + workouts (the state a folder import leaves).
    async fn seed_workouts(state: &AppState, user: &str, program: &str, workouts: &[&str]) {
        let program_id =
            uuid::Uuid::new_v5(&uuid::Uuid::NAMESPACE_DNS, program.as_bytes()).to_string();
        sqlx::query(
            "insert into content_programs (id, user_id, name, source, is_deleted) \
             values (?, ?, ?, 'user_created', 0)",
        )
        .bind(&program_id)
        .bind(user)
        .bind(program)
        .execute(state.db())
        .await
        .unwrap();

        for name in workouts {
            let id = uuid::Uuid::new_v5(
                &uuid::Uuid::NAMESPACE_DNS,
                format!("{program}|{name}").as_bytes(),
            )
            .to_string();
            sqlx::query(
                "insert into content_workouts (id, user_id, program_id, name, is_deleted) \
                 values (?, ?, ?, ?, 0)",
            )
            .bind(&id)
            .bind(user)
            .bind(&program_id)
            .bind(name)
            .execute(state.db())
            .await
            .unwrap();
        }
    }

    /// A CSV whose rows name library workouts, plus one that does not.
    const LINK_CSV: &str = "Date,Program Name,Exercise,Sets,Reps\n\
2026-02-18,P90X3,Accelerator,3,10\n\
2026-02-19,P90X3,Agility X,1,\n\
2026-02-20,Lower Body Strength,Smith/Barbell Squat,4,5\n";

    #[tokio::test]
    async fn csv_preflight_links_history_to_the_library() {
        let state = AppState::in_memory().await.unwrap();
        seed_workouts(
            &state,
            kata_core::import::LOCAL_USER_ID,
            "P90X3",
            &["Accelerator", "Agility X"],
        )
        .await;
        let app = router(state.clone());
        let (_path, path) = temp_csv(LINK_CSV);

        let (status, body) = post_json(
            &app,
            "/api/import/preflight",
            serde_json::json!({ "kind": "csv", "path": path }),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        let plan = &body["plan"];

        let logs = plan["logs"].as_array().unwrap();
        assert_eq!(logs.len(), 3);
        assert_eq!(logs[0]["link"]["workout_name"], "Accelerator");
        assert_eq!(logs[0]["link"]["method"], "exact");
        assert_eq!(logs[0]["link"]["accepted"], true);
        assert_eq!(logs[0]["link"]["program_name"], "P90X3");
        assert_eq!(logs[1]["link"]["method"], "exact");
        assert!(logs[2]["link"].is_null(), "the squat is not in the library");
        assert!(
            plan["warnings"]
                .as_array()
                .unwrap()
                .iter()
                .any(|w| w.as_str().unwrap().contains("did not match")),
            "unmatched rows are reported, not hidden"
        );

        // Still pure: linking reads the library, it does not write logs.
        let logs: i64 = sqlx::query_scalar("select count(*) from tracking_workout_logs")
            .fetch_one(state.db())
            .await
            .unwrap();
        assert_eq!(logs, 0);

        // Committing the reviewed plan attaches the two links.
        let (status, outcome) = post_json(&app, "/api/import/commit", plan.clone()).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(outcome["counts"]["created"]["logs"], 3);
        let attached: i64 = sqlx::query_scalar(
            "select count(*) from tracking_workout_logs where workout_id is not null",
        )
        .fetch_one(state.db())
        .await
        .unwrap();
        assert_eq!(attached, 2);
    }

    #[tokio::test]
    async fn csv_preflight_leaves_ambiguous_names_for_review() {
        let state = AppState::in_memory().await.unwrap();
        let user = kata_core::import::LOCAL_USER_ID;
        // The same workout name in two programs, and a row naming neither.
        seed_workouts(&state, user, "P90X3", &["Cardio"]).await;
        seed_workouts(&state, user, "21 Day Fix", &["Cardio"]).await;
        let app = router(state.clone());
        let (_path, path) = temp_csv("Date,Exercise\n2026-02-18,Cardio\n");

        let (_, body) = post_json(
            &app,
            "/api/import/preflight",
            serde_json::json!({ "kind": "csv", "path": path }),
        )
        .await;
        let link = &body["plan"]["logs"][0]["link"];
        assert_eq!(link["accepted"], false, "a coin flip is not a match");
        assert_eq!(link["alternatives"].as_array().unwrap().len(), 1);
        assert!(
            body["plan"]["warnings"]
                .as_array()
                .unwrap()
                .iter()
                .any(|w| w.as_str().unwrap().contains("tentatively"))
        );

        // Unaccepted ⇒ the row imports ad-hoc with its name preserved.
        post_json(&app, "/api/import/commit", body["plan"].clone()).await;
        let row: (Option<String>, Option<String>) =
            sqlx::query_as("select workout_id, ad_hoc_name from tracking_workout_logs limit 1")
                .fetch_one(state.db())
                .await
                .unwrap();
        assert!(row.0.is_none());
        assert_eq!(row.1.as_deref(), Some("Cardio"));
    }

    #[tokio::test]
    async fn linking_is_scoped_to_the_acting_user() {
        let state = AppState::in_memory().await.unwrap();
        seed_workouts(
            &state,
            kata_core::import::LOCAL_USER_ID,
            "P90X3",
            &["Accelerator"],
        )
        .await;
        let app = router(state.clone());
        let (_path, path) = temp_csv(LINK_CSV);
        let other = "22222222-2222-4222-8222-222222222222";

        let (_, body) = post_json(
            &app,
            &format!("/api/import/preflight?user={other}"),
            serde_json::json!({ "kind": "csv", "path": path }),
        )
        .await;
        let logs = body["plan"]["logs"].as_array().unwrap();
        assert!(
            logs.iter().all(|l| l["link"].is_null()),
            "another user's library must not leak into the proposal"
        );
    }

    #[tokio::test]
    async fn inspect_proposes_a_mapping_and_writes_nothing() {
        let state = AppState::in_memory().await.unwrap();
        let app = router(state.clone());
        let (_path, path) = history_csv();

        let (status, body) = post_json(
            &app,
            "/api/import/inspect",
            serde_json::json!({ "path": path }),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        let survey = &body["survey"];
        assert_eq!(survey["tables"][0]["segment"], "history");
        assert_eq!(survey["tables"][0]["columns"][0]["role"], "date");
        assert_eq!(survey["tables"][0]["columns"][1]["role"], "program");
        assert_eq!(survey["tables"][0]["data_rows"], 3);

        // Inspect is pure — nothing was written.
        let batches: i64 = sqlx::query_scalar("select count(*) from tracking_import_batches")
            .fetch_one(state.db())
            .await
            .unwrap();
        assert_eq!(batches, 0);
    }

    #[tokio::test]
    async fn csv_preflight_and_commit_round_trip() {
        let state = AppState::in_memory().await.unwrap();
        let app = router(state.clone());
        let (_path, path) = history_csv();

        // Preflight without a map uses the mapper's proposal.
        let (status, body) = post_json(
            &app,
            "/api/import/preflight",
            serde_json::json!({ "kind": "csv", "path": path }),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        let plan = body["plan"].clone();
        assert_eq!(plan["logs"].as_array().unwrap().len(), 3);

        let (status, outcome) = post_json(&app, "/api/import/commit", plan.clone()).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(outcome["counts"]["created"]["logs"], 3);
        assert_eq!(outcome["counts"]["created"]["log_sets"], 8);

        let logs: i64 = sqlx::query_scalar("select count(*) from tracking_workout_logs")
            .fetch_one(state.db())
            .await
            .unwrap();
        assert_eq!(logs, 3);

        // Identical re-commit is the R-3-13 no-op.
        let (status, second) = post_json(&app, "/api/import/commit", plan).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(second["duplicate"], true);
        assert_eq!(second["counts"]["created"]["logs"], 0);
        assert_eq!(second["counts"]["skipped"]["logs"], 3);
    }

    #[tokio::test]
    async fn csv_preflight_rejects_a_missing_file() {
        let app = router(AppState::in_memory().await.unwrap());
        let (status, body) = post_json(
            &app,
            "/api/import/preflight",
            serde_json::json!({ "kind": "csv", "path": "/nowhere/x.csv" }),
        )
        .await;
        assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
        assert!(
            body["error"]
                .as_str()
                .unwrap()
                .contains("not a readable file")
        );
    }

    #[tokio::test]
    async fn imports_can_act_as_a_specific_user() {
        let state = AppState::in_memory().await.unwrap();
        let app = router(state.clone());
        let (_path, path) = history_csv();
        let other = "22222222-2222-4222-8222-222222222222";

        let (_, body) = post_json(
            &app,
            "/api/import/preflight",
            serde_json::json!({ "kind": "csv", "path": path }),
        )
        .await;
        let (status, _) = post_json(
            &app,
            &format!("/api/import/commit?user={other}"),
            body["plan"].clone(),
        )
        .await;
        assert_eq!(status, StatusCode::OK);

        let mine: i64 =
            sqlx::query_scalar("select count(*) from tracking_workout_logs where user_id = ?")
                .bind(other)
                .fetch_one(state.db())
                .await
                .unwrap();
        assert_eq!(mine, 3, "history lands in the acting user (OQ-21)");

        // The batch list is per-user too.
        let res = app
            .oneshot(
                Request::builder()
                    .uri(format!("/api/batches?user={other}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let listed: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(listed["batches"].as_array().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn commit_writes_the_plan_and_reports_counts() {
        let state = AppState::in_memory().await.unwrap();
        let app = router(state.clone());
        let dir = program_tree();

        // Preflight → post the plan back (the CLI's exact flow).
        let (status, body) = post_json(
            &app,
            "/api/import/preflight",
            serde_json::json!({
                "kind": "folder",
                "path": dir.path().join("P90X3 Deluxe"),
            }),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        let plan = body["plan"].clone();

        let (status, report) = post_json(&app, "/api/import/commit", plan.clone()).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(report["duplicate"], false);
        assert!(report["batch_id"].as_str().is_some());
        assert_eq!(report["counts"]["created"]["workouts"], 2);
        assert_eq!(report["counts"]["created"]["media"], 4);
        assert_eq!(report["counts"]["skipped"]["programs"], 0);

        let programs: i64 = sqlx::query_scalar("select count(*) from content_programs")
            .fetch_one(state.db())
            .await
            .unwrap();
        assert_eq!(programs, 1);

        // Re-posting the identical plan is the R-3-13 no-op.
        let (status, second) = post_json(&app, "/api/import/commit", plan).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(second["duplicate"], true);
        assert_eq!(second["counts"]["created"]["workouts"], 0);
        assert_eq!(second["counts"]["skipped"]["workouts"], 2);
    }

    #[tokio::test]
    async fn commit_honors_review_toggles() {
        let app = router(AppState::in_memory().await.unwrap());
        let dir = program_tree();
        let (_, body) = post_json(
            &app,
            "/api/import/preflight",
            serde_json::json!({
                "kind": "folder",
                "path": dir.path().join("P90X3 Deluxe"),
            }),
        )
        .await;
        let mut plan = body["plan"].clone();

        // The review user unchecks the whole program → cancel, create nothing.
        plan["program"]["selected"] = serde_json::json!(false);
        let (status, report) = post_json(&app, "/api/import/commit", plan).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(report["batch_id"], serde_json::Value::Null);
        assert_eq!(report["counts"]["created"]["programs"], 0);
    }

    #[tokio::test]
    async fn batches_lists_the_import_history() {
        let app = router(AppState::in_memory().await.unwrap());
        let dir = program_tree();

        // Empty history before anything is imported.
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/batches")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let empty: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(empty["batches"].as_array().unwrap().len(), 0);

        // Import once, then the history lists the batch with its counts.
        let (_, body) = post_json(
            &app,
            "/api/import/preflight",
            serde_json::json!({
                "kind": "folder",
                "path": dir.path().join("P90X3 Deluxe"),
            }),
        )
        .await;
        let (status, _) = post_json(&app, "/api/import/commit", body["plan"].clone()).await;
        assert_eq!(status, StatusCode::OK);

        let res = app
            .oneshot(
                Request::builder()
                    .uri("/api/batches")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let listed: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        let rows = listed["batches"].as_array().unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0]["source_kind"], "folder");
        assert_eq!(rows[0]["status"], "completed");
        assert_eq!(rows[0]["file_name"], "P90X3 Deluxe");
        assert_eq!(rows[0]["counts"]["created"]["workouts"], 2);
    }
}
