//! Kata shared core.
//!
//! Load-bearing crate shared by the daemon (`katad`), the CLI (`kata`), and the
//! desktop UI. The wire contract lives here so daemon ↔ CLI ↔ UI serialization
//! cannot drift (see `docs/specs/architecture.md`).
//!
//! Nothing in this crate talks to the database or the filesystem.

pub mod import;
pub mod tabular;

use serde::{Deserialize, Serialize};

/// Default loopback port the Kata daemon binds to.
///
/// Loopback-only; no auth. The CLI and UI are thin HTTP clients of this port.
pub const DEFAULT_PORT: u16 = 7788;

/// Base URL of the local daemon on `port`.
#[must_use]
pub fn daemon_url(port: u16) -> String {
    format!("http://127.0.0.1:{port}")
}

/// Mutating action carried by a [`StateEvent`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    /// A new entity exists; `data` is the full record.
    Add,
    /// An existing entity changed; `data` is the new state (or a partial).
    Update,
    /// An entity was removed; `data` carries at least the id.
    Remove,
    /// Replace the whole collection state; `data` is the full list.
    Set,
}

/// The UI state stream event (SSE `GET /api/events`).
///
/// `data` is the **new state**, not an "event happened" hint. `entity` is the
/// router on the client: one stream, dispatched by `entity`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StateEvent {
    /// What happened.
    pub action: Action,
    /// Router key, e.g. `"program"`, `"workout"`, `"job"`, `"activity"`.
    pub entity: String,
    /// The new state (or partial for [`Action::Update`]).
    pub data: serde_json::Value,
}

/// Lifecycle stage shared by all background tasks.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TaskStage {
    /// Accepted but not started.
    Queued,
    /// Currently running.
    Started,
    /// Emitting progress.
    Progress,
    /// Finished successfully.
    Completed,
    /// Finished with an error.
    Failed,
}

/// A background task/job event (SSE `GET /api/tasks`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskEvent {
    /// Job id.
    pub id: uuid::Uuid,
    /// Job kind, e.g. `"scan"`, `"import"`, `"analyze"`.
    pub kind: String,
    /// Current stage.
    pub stage: TaskStage,
    /// Fraction complete in `0.0..=1.0`, when known.
    pub progress: Option<f32>,
    /// Human-readable status message.
    pub message: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn daemon_url_is_loopback() {
        assert_eq!(daemon_url(DEFAULT_PORT), "http://127.0.0.1:7788");
    }

    #[test]
    fn state_event_roundtrips_as_json() {
        let event = StateEvent {
            action: Action::Add,
            entity: "program".into(),
            data: serde_json::json!({ "name": "P90X3" }),
        };
        let json = serde_json::to_string(&event).unwrap();
        assert!(json.contains("\"action\":\"add\""));
        let back: StateEvent = serde_json::from_str(&json).unwrap();
        assert_eq!(back.entity, "program");
    }
}
