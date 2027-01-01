//! Kata database layer.
//!
//! Owns the local SQLite database and the Supabase/Postgres sync path.
//!
//! # Schema source of truth
//!
//! The schema is authored with [`dbd`] in [`database/`] as PostgreSQL DDL and
//! emitted to SQLite for the local database:
//!
//! ```text
//! database/ddl/table/<schema>/<name>.ddl   (authored, PostgreSQL dialect)
//!         │
//!         ├─ dbd apply   → Supabase / Postgres (cloud)
//!         └─ dbd emit --dialect sqlite → crates/kata-db/sqlite.sql (embedded here)
//! ```
//!
//! This crate consumes that schema: it opens the local database and exposes
//! typed repositories. See `docs/specs/database-schema.md`.
//!
//! [`dbd`]: https://github.com/sensei-hq/dbd
//! [`database/`]: https://github.com/sensei-hq/kata/tree/main/database

#![forbid(unsafe_code)]

pub mod import;

use std::str::FromStr;

use sqlx::SqlitePool;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};

/// Crate name, used in diagnostics.
pub const CRATE: &str = "kata-db";

/// The SQLite schema, emitted from `database/` by
/// `dbd emit --dialect sqlite` (see the crate docs for the pipeline).
///
/// Table names arrive flattened as `<schema>_<table>` (e.g. `metadata_programs`)
/// — SQLite has no schemas. Regenerate whenever the DDL under `database/`
/// changes; the schema check test below fails loudly when it drifts.
pub const SCHEMA_SQL: &str = include_str!("../sqlite.sql");

/// Errors surfaced by the database layer.
#[derive(Debug, thiserror::Error)]
pub enum DbError {
    /// The requested record does not exist.
    #[error("not found")]
    NotFound,
    /// A record already exists (unique constraint).
    #[error("already exists")]
    AlreadyExists,
    /// Any other backend error.
    #[error("database error: {0}")]
    Backend(String),
}

impl From<sqlx::Error> for DbError {
    fn from(err: sqlx::Error) -> Self {
        Self::Backend(err.to_string())
    }
}

/// Convenience result type for the database layer.
pub type Result<T> = std::result::Result<T, DbError>;

/// Open the local SQLite database at `url` (e.g. `sqlite://kata.db`,
/// `sqlite::memory:` for tests).
///
/// Foreign keys are **on** (SQLite defaults to off — the emitted schema's
/// references only bite with this pragma), the journal is WAL for
/// concurrency, and an in-memory URL pins the pool to a single connection so
/// every query sees the same ephemeral database.
///
/// # Errors
///
/// Returns [`DbError::Backend`] when the URL is invalid or the pool cannot be
/// created.
pub async fn connect(url: &str) -> Result<SqlitePool> {
    // An in-memory URL must pin the pool to one connection, or every new
    // connection would see a fresh empty database.
    let in_memory = url.contains("memory");
    let options = SqliteConnectOptions::from_str(url)?
        .foreign_keys(true)
        .journal_mode(SqliteJournalMode::Wal);
    let pool = SqlitePoolOptions::new()
        .max_connections(if in_memory { 1 } else { 5 })
        .connect_with(options)
        .await?;
    Ok(pool)
}

/// Create every table in [`SCHEMA_SQL`] on `pool`.
///
/// Idempotent **and atomic**:
///
/// - The emitted schema is a fresh-install script (plain `CREATE TABLE`), so
///   `init` first checks `sqlite_master` and does nothing when the schema is
///   already installed.
/// - The install runs inside a transaction — SQLite DDL is transactional, so
///   an interrupted install leaves nothing behind and can simply be retried.
///
/// Call once at startup, before any repository use.
///
/// # Errors
///
/// Returns [`DbError::Backend`] when the schema fails to apply.
pub async fn init(pool: &SqlitePool) -> Result<()> {
    let installed: i64 = sqlx::query_scalar(
        "select count(*) from sqlite_master where type = 'table' and name = 'metadata_programs'",
    )
    .fetch_one(pool)
    .await?;
    if installed > 0 {
        return Ok(());
    }

    let script = format!("BEGIN;\n{SCHEMA_SQL}\nCOMMIT;");
    sqlx::raw_sql(&script).execute(pool).await?;
    Ok(())
}

/// Open **and** initialize in one step: [`connect`] + [`init`].
///
/// # Errors
///
/// See [`connect`] and [`init`].
pub async fn open(url: &str) -> Result<SqlitePool> {
    let pool = connect(url).await?;
    init(&pool).await?;
    Ok(pool)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn error_messages_are_stable() {
        assert_eq!(DbError::NotFound.to_string(), "not found");
        assert_eq!(CRATE, "kata-db");
    }

    #[test]
    fn schema_covers_the_phase1_planes() {
        // Guards against a stale sqlite.sql after DDL changes under database/.
        for table in [
            "metadata_programs",
            "metadata_workouts",
            "metadata_workout_aliases",
            "metadata_calendars",
            "metadata_calendar_entries",
            "content_media_references",
            "tracking_training_plans",
            "tracking_training_plan_blocks",
            "tracking_workout_logs",
            "tracking_import_batches",
            "content_profiles",
            "staging_programs",
        ] {
            assert!(
                SCHEMA_SQL.contains(&format!("CREATE TABLE \"{table}\"")),
                "emitted schema is missing {table} — regenerate sqlite.sql (dbd emit)"
            );
        }
    }

    #[tokio::test]
    async fn open_creates_schema_and_accepts_writes() {
        let pool = open("sqlite::memory:").await.expect("open memory db");

        let id = uuid::Uuid::new_v4().to_string();
        let user = "11111111-1111-4111-8111-111111111111";
        sqlx::query("insert into metadata_programs (id, user_id, name) values (?, ?, ?)")
            .bind(&id)
            .bind(user)
            .bind("P90X3 Deluxe")
            .execute(&pool)
            .await
            .expect("insert program");

        let (count,): (i64,) = sqlx::query_as("select count(*) from metadata_programs")
            .fetch_one(&pool)
            .await
            .expect("count programs");
        assert_eq!(count, 1);
    }

    #[tokio::test]
    async fn init_is_idempotent() {
        let pool = connect("sqlite::memory:").await.unwrap();
        init(&pool).await.expect("first init");
        init(&pool).await.expect("second init");
    }
}
