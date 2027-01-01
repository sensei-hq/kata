//! `katad` — the Kata daemon.
//!
//! Binds loopback-only (no auth) and serves the CLI and UI over HTTP + SSE.
//! Heavy work (scan, import, analyze) runs as background jobs; the UI only
//! renders state pushed over SSE. The daemon owns the local SQLite database.

use axum::Router;
use clap::Parser;
use kata_server::{AppState, default_db_path, router};
use tracing_subscriber::EnvFilter;

#[derive(Parser, Debug)]
#[command(name = "katad", about = "Kata daemon")]
struct Cli {
    /// Loopback port to bind.
    #[arg(long, default_value_t = kata_core::DEFAULT_PORT)]
    port: u16,

    /// Local database path (default: the device data directory).
    #[arg(long, env = "KATA_DB", value_name = "FILE")]
    db: Option<std::path::PathBuf>,
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("info".parse()?))
        .init();

    let cli = Cli::parse();
    let addr = std::net::SocketAddr::from(([127, 0, 0, 1], cli.port));

    let db_path = cli.db.unwrap_or_else(default_db_path);
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let url = format!("sqlite://{}?mode=rwc", db_path.display());
    let db = kata_db::open(&url).await?;
    tracing::info!("local database at {}", db_path.display());

    let app: Router = router(AppState::with_db(db));

    tracing::info!("katad listening on http://127.0.0.1:{}", cli.port);
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}
