//! `kata` — thin HTTP client for the `katad` daemon.
//!
//! The CLI is the **first implementation** of every action: it proves the wire
//! contract (`kata-core` types) before any UI exists, and is how tasks get
//! registered before the desktop app is built.

use anyhow::Context;
use clap::{Parser, Subcommand};
use kata_core::tabular::TabularSource;
use kata_core::{TaskEvent, TaskStage};
use std::path::PathBuf;
use std::time::Duration;
use tokio_stream::StreamExt;

/// How long `--wait` keeps reading the task stream before giving up.
const WAIT_TIMEOUT: Duration = Duration::from_secs(600);

#[derive(Parser, Debug)]
#[command(name = "kata", about = "Kata CLI — thin client of the katad daemon")]
struct Cli {
    /// Daemon loopback port.
    #[arg(long, global = true, env = "KATA_PORT", default_value_t = kata_core::DEFAULT_PORT)]
    port: u16,

    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand, Debug)]
enum Command {
    /// Check daemon liveness + version.
    Health,
    /// Scan a directory for media (background job on the daemon).
    Scan {
        /// Directory to scan.
        path: PathBuf,
        /// Follow the job over the task stream until it completes.
        #[arg(long)]
        wait: bool,
    },
    /// Import content: preflight → review → commit (R-3-1).
    Import {
        #[command(subcommand)]
        source: ImportSource,
    },
    /// List import batches (history + reports, R-3-13).
    Batches,
}

/// Import sources. One variant per adapter; folder ships first (R-3-2).
#[derive(Subcommand, Debug)]
enum ImportSource {
    /// Inspect a tabular file and propose a mapping (R-3-14) — writes nothing.
    Inspect {
        /// CSV or spreadsheet to inspect.
        path: PathBuf,
    },
    /// Import a program folder: program + workouts + media + supporting docs.
    Folder {
        /// Folder to import.
        path: PathBuf,
        /// Skip the confirmation prompt (scripts, `--dry-run` review).
        #[arg(long)]
        yes: bool,
        /// Print the review and stop — create nothing.
        #[arg(long)]
        dry_run: bool,
        /// Deselect a staged item by name (repeatable). Workouts and
        /// supporting titles match; calendars match by name.
        #[arg(long, value_name = "NAME")]
        skip: Vec<String>,
        /// Do not create the suggested sequential calendar.
        #[arg(long)]
        no_calendar: bool,
    },
    /// Import tracking history from a CSV (R-3-12): logs + per-exercise sets.
    Csv {
        /// CSV file to import.
        path: PathBuf,
        /// Skip the confirmation prompt.
        #[arg(long)]
        yes: bool,
        /// Print the review and stop — create nothing.
        #[arg(long)]
        dry_run: bool,
        /// Drop a mapped table from the import (repeatable, by table name).
        #[arg(long, value_name = "TABLE")]
        drop_table: Vec<String>,
    },
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let cli = Cli::parse();
    let base = kata_core::daemon_url(cli.port);
    let client = reqwest::Client::new();

    match cli.command {
        Command::Health => {
            let res = client
                .get(format!("{base}/health"))
                .send()
                .await
                .with_context(|| format!("daemon not reachable at {base}"))?;
            let body: serde_json::Value = res.json().await?;
            println!("{}", serde_json::to_string_pretty(&body)?);
        }
        Command::Scan { path, wait } => {
            // Subscribe to the task stream *before* enqueueing the job, so a
            // fast job cannot complete between the POST and the subscription.
            let events = if wait {
                Some(subscribe_tasks(&client, &base).await?)
            } else {
                None
            };

            let res = client
                .post(format!("{base}/api/scan"))
                .json(&serde_json::json!({ "path": path }))
                .send()
                .await
                .with_context(|| format!("daemon not reachable at {base}"))?;
            let body: serde_json::Value = decode(res, "scan").await?;
            let job_id: uuid::Uuid = body["job_id"]
                .as_str()
                .and_then(|s| s.parse().ok())
                .context("daemon response is missing a job_id")?;
            println!("job {job_id}");

            if let Some(events) = events {
                let ok = wait_for_job(events, job_id).await?;
                if !ok {
                    anyhow::bail!("job {job_id} failed");
                }
            } else {
                println!("{}", serde_json::to_string_pretty(&body)?);
            }
        }
        Command::Import {
            source:
                ImportSource::Folder {
                    path,
                    yes,
                    dry_run,
                    skip,
                    no_calendar,
                },
        } => {
            import_folder(&client, &base, &path, yes, dry_run, &skip, no_calendar).await?;
        }
        Command::Import {
            source: ImportSource::Inspect { path },
        } => {
            inspect_tabular(&client, &base, &path).await?;
        }
        Command::Import {
            source:
                ImportSource::Csv {
                    path,
                    yes,
                    dry_run,
                    drop_table,
                },
        } => {
            import_csv(&client, &base, &path, yes, dry_run, &drop_table).await?;
        }
        Command::Batches => {
            let batches = fetch_batches(&client, &base).await?;
            print_batches(&batches);
        }
    }

    Ok(())
}

/// Preflight → review → confirm → commit (R-3-1), for a program folder.
async fn import_folder(
    client: &reqwest::Client,
    base: &str,
    path: &std::path::Path,
    yes: bool,
    dry_run: bool,
    skip: &[String],
    no_calendar: bool,
) -> anyhow::Result<()> {
    let body = preflight(
        client,
        base,
        &serde_json::json!({ "kind": "folder", "path": path }),
    )
    .await?;
    let mut plan: kata_core::import::StagedPlan =
        serde_json::from_value(body["plan"].clone()).context("daemon returned an invalid plan")?;

    // The review step edits the plan in place; the toggles then travel back.
    let skipped = apply_review_toggles(&mut plan, skip, no_calendar);
    review_and_commit(client, base, plan, &skipped, yes, dry_run).await
}

/// `kata import csv <file>` — inspect → map → preflight → review → commit
/// (R-3-14, R-3-12).
///
/// The survey is fetched first and its proposal becomes the map, so the plan
/// the user reviews is one they have implicitly confirmed; `--drop-table`
/// removes a mapped table before preflight.
async fn import_csv(
    client: &reqwest::Client,
    base: &str,
    path: &std::path::Path,
    yes: bool,
    dry_run: bool,
    drop_table: &[String],
) -> anyhow::Result<()> {
    let mut map = survey_tabular(client, base, path)
        .await?
        .to_map(TabularSource::Csv);
    for name in drop_table {
        map.tables.retain(|t| !t.name.eq_ignore_ascii_case(name));
    }

    let body = preflight(
        client,
        base,
        &serde_json::json!({ "kind": "csv", "path": path, "map": map }),
    )
    .await?;
    let mut plan: kata_core::import::StagedPlan =
        serde_json::from_value(body["plan"].clone()).context("daemon returned an invalid plan")?;

    let mut skipped = Vec::new();
    for log in &mut plan.logs {
        if dropped(&log.activity, drop_table) {
            log.selected = false;
            skipped.push(log.activity.clone());
        }
    }
    review_and_commit(client, base, plan, &skipped, yes, dry_run).await
}

/// `kata import inspect <file>` — print the mapper's proposal (R-3-14).
async fn inspect_tabular(
    client: &reqwest::Client,
    base: &str,
    path: &std::path::Path,
) -> anyhow::Result<()> {
    let survey = survey_tabular(client, base, path).await?;
    print_survey(&survey);
    Ok(())
}

/// Fetch the survey for a tabular file (the inspect endpoint).
async fn survey_tabular(
    client: &reqwest::Client,
    base: &str,
    path: &std::path::Path,
) -> anyhow::Result<kata_core::tabular::TabularSurvey> {
    let res = client
        .post(format!("{base}/api/import/inspect"))
        .json(&serde_json::json!({ "path": path }))
        .send()
        .await
        .with_context(|| format!("daemon not reachable at {base}"))?;
    let body = decode(res, "inspect").await?;
    serde_json::from_value(body["survey"].clone()).context("daemon returned an invalid survey")
}

/// POST a preflight request and return the raw response body.
async fn preflight(
    client: &reqwest::Client,
    base: &str,
    request: &serde_json::Value,
) -> anyhow::Result<serde_json::Value> {
    let res = client
        .post(format!("{base}/api/import/preflight"))
        .json(request)
        .send()
        .await
        .with_context(|| format!("daemon not reachable at {base}"))?;
    decode(res, "preflight").await
}

/// The shared review → confirm → commit tail (R-3-1).
async fn review_and_commit(
    client: &reqwest::Client,
    base: &str,
    plan: kata_core::import::StagedPlan,
    skipped: &[String],
    yes: bool,
    dry_run: bool,
) -> anyhow::Result<()> {
    print_review(&plan, skipped);

    if dry_run {
        println!("\ndry run — the review only; nothing was created");
        return Ok(());
    }
    if plan.counts().total() == 0 {
        println!("\nnothing selected — nothing to import");
        return Ok(());
    }
    if !yes && !confirm()? {
        println!("cancelled — nothing was created");
        return Ok(());
    }

    let res = client
        .post(format!("{base}/api/import/commit"))
        .json(&plan)
        .send()
        .await
        .with_context(|| format!("daemon not reachable at {base}"))?;
    let report: serde_json::Value = decode(res, "commit").await?;
    print_commit(&report);
    Ok(())
}

/// True when `name` is in the drop list (case-insensitive).
fn dropped(name: &str, list: &[String]) -> bool {
    list.iter().any(|s| s.eq_ignore_ascii_case(name))
}

/// Decode a JSON response, surfacing the daemon's `{"error": "…"}` body.
///
/// Without this, `error_for_status` collapses a `422` into an opaque
/// "HTTP status client error" and the actionable message is lost.
async fn decode(res: reqwest::Response, what: &str) -> anyhow::Result<serde_json::Value> {
    let status = res.status();
    let bytes = res.bytes().await?;
    let body: serde_json::Value = serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null);
    if status.is_success() {
        return Ok(body);
    }
    let detail = body["error"].as_str().map_or_else(
        || String::from_utf8_lossy(&bytes).trim().to_owned(),
        str::to_owned,
    );
    anyhow::bail!("{what} failed ({status}): {detail}");
}

/// Print the mapper's proposal — what `kata import inspect` shows (R-3-14).
fn print_survey(survey: &kata_core::tabular::TabularSurvey) {
    println!("Survey — what the mapper proposes (nothing created yet)");
    println!("  file        {}", survey.path);
    println!(
        "  checksum    {}",
        &survey.file_checksum[..12.min(survey.file_checksum.len())]
    );
    println!(
        "  tables      {} ({} mapped)",
        survey.tables.len(),
        survey.mapped_tables()
    );

    for table in &survey.tables {
        let confidence = (table.confidence * 100.0).round();
        println!();
        println!(
            "  table       {} → {} ({}% — {})",
            table.name,
            table.segment.as_str(),
            confidence,
            table.rationale
        );
        println!(
            "              {} data row{} (header: {})",
            table.data_rows,
            plural(table.data_rows),
            table
                .header_row
                .map_or_else(|| "none".into(), |r| format!("row {}", r + 1)),
        );
        for column in &table.columns {
            let samples = if column.samples.is_empty() {
                String::new()
            } else {
                format!("  e.g. {}", column.samples.join(", "))
            };
            println!(
                "                {:>2}  {:<14} {:<12}{}",
                column.index,
                truncate(&column.header, 14),
                column.role.as_str(),
                samples,
            );
        }
    }

    for warning in &survey.warnings {
        println!("  warning     {warning}");
    }
    println!(
        "\nconfirm the mapping by importing: `kata import csv <file>` \
         (the proposal is used as-is; unrecognised tables import nothing)"
    );
}

/// Shorten a header to `width` chars for the aligned survey table.
fn truncate(text: &str, width: usize) -> String {
    if text.chars().count() <= width {
        text.to_owned()
    } else {
        text.chars()
            .take(width.saturating_sub(1))
            .collect::<String>()
            + "…"
    }
}

/// Apply `--skip`/`--no-calendar` to the staged plan; returns the skipped names.
fn apply_review_toggles(
    plan: &mut kata_core::import::StagedPlan,
    skip: &[String],
    no_calendar: bool,
) -> Vec<String> {
    let matches = |name: &str| skip.iter().any(|s| s.eq_ignore_ascii_case(name));
    let mut applied = Vec::new();

    for workout in &mut plan.workouts {
        if matches(&workout.name) {
            workout.selected = false;
            applied.push(workout.name.clone());
        }
    }
    for item in &mut plan.supporting {
        if matches(&item.title) {
            item.selected = false;
            applied.push(item.title.clone());
        }
    }
    for calendar in &mut plan.calendars {
        if no_calendar || matches(&calendar.name) {
            calendar.selected = false;
            applied.push(calendar.name.clone());
        }
    }
    applied
}

/// Print counts + samples — the R-3-1 AC: "preview lists entity counts and
/// samples".
fn print_review(plan: &kata_core::import::StagedPlan, skipped: &[String]) {
    use kata_core::import::PlanCounts;

    let counts: PlanCounts = plan.counts();
    println!("Review — import preview (nothing created yet)");
    println!("  source      {}", plan.source_detail);
    println!(
        "  checksum    {}",
        &plan.input_checksum[..12.min(plan.input_checksum.len())]
    );

    if let Some(program) = plan.program.as_ref().filter(|p| p.selected) {
        println!(
            "  program     {} ({} workout{}, {} document{}, {} calendar{})",
            program.name,
            counts.workouts,
            plural(counts.workouts),
            counts.supporting,
            plural(counts.supporting),
            counts.calendars,
            plural(counts.calendars),
        );
    } else if counts.is_history_only() {
        println!("  program     (none — history import)");
    } else {
        println!("  program     (none selected)");
    }
    if counts.media > 0 || counts.workouts > 0 {
        println!(
            "  media       {} file{}",
            counts.media,
            plural(counts.media)
        );
    }
    if counts.entries > 0 {
        println!(
            "  calendar    {} entr{} (weeks: {})",
            counts.entries,
            if counts.entries == 1 { "y" } else { "ies" },
            plan.calendars
                .iter()
                .filter(|c| c.selected)
                .filter_map(|c| c.duration_weeks)
                .map(|w| w.to_string())
                .collect::<Vec<_>>()
                .join(", ")
        );
    }
    if let Some(device) = plan.device.as_ref().filter(|d| d.selected) {
        println!(
            "  device      {} ({}, {})",
            device.name,
            device_type_str(device.device_type),
            device.mount_path
        );
    }
    if counts.logs > 0 {
        print_history_review(plan, counts.logs, counts.log_sets);
    }

    let selected: Vec<&str> = plan
        .workouts
        .iter()
        .filter(|w| w.selected)
        .map(|w| w.name.as_str())
        .take(5)
        .collect();
    if !selected.is_empty() {
        println!("  workouts    {}", selected.join(", "));
        if counts.workouts > selected.len() {
            println!(
                "              … and {} more",
                counts.workouts - selected.len()
            );
        }
    }

    if !skipped.is_empty() {
        println!("  skipped     {}", skipped.join(", "));
    }
    if !plan.calendar_sources.is_empty() {
        println!(
            "  note        {} calendar file(s) detected — extraction lands with R-3-5 \
             (a sequential calendar is offered instead)",
            plan.calendar_sources.len()
        );
    }
    for warning in &plan.warnings {
        println!("  warning     {warning}");
    }
    println!(
        "  totals      {} entit{} to create",
        counts.total(),
        if counts.total() == 1 { "y" } else { "ies" }
    );
}

/// The history block of the review: how many logs, how they link, and a sample
/// (R-3-12 — showing linked vs ad-hoc is the matching proposal's whole point).
fn print_history_review(plan: &kata_core::import::StagedPlan, logs: usize, sets: usize) {
    use kata_core::import::MatchMethod;

    let selected: Vec<&kata_core::import::StagedLog> =
        plan.logs.iter().filter(|l| l.selected).collect();
    let counts = plan.link_counts();

    // How the accepted links were made — the reviewer can tell an exact name
    // from a guess at a glance.
    let mut exact = 0;
    let mut alias = 0;
    let mut fuzzy = 0;
    for link in selected
        .iter()
        .filter_map(|l| l.link.as_ref())
        .filter(|l| l.accepted)
    {
        match link.method {
            MatchMethod::Exact => exact += 1,
            MatchMethod::Alias => alias += 1,
            MatchMethod::Fuzzy => fuzzy += 1,
        }
    }
    let mut breakdown = Vec::new();
    for (count, label) in [(exact, "exact"), (alias, "alias"), (fuzzy, "fuzzy")] {
        if count > 0 {
            breakdown.push(format!("{count} {label}"));
        }
    }
    let detail = if breakdown.is_empty() {
        String::new()
    } else {
        format!(" — {}", breakdown.join(", "))
    };
    println!(
        "  history     {logs} log{} ({} linked, {} ad-hoc, {sets} set{}){detail}",
        plural(logs),
        counts.linked,
        counts.ad_hoc,
        plural(sets),
    );

    // Rows the matcher was unsure about: the review is where that decision is
    // taken, so show the proposal and what happens if it is left alone.
    if counts.needs_review > 0 {
        let uncertain: Vec<&kata_core::import::StagedLog> = selected
            .iter()
            .copied()
            .filter(|l| l.link.as_ref().is_some_and(|link| !link.accepted))
            .collect();
        for log in uncertain.iter().take(2) {
            if let Some(link) = &log.link {
                println!(
                    "  link?       {} {} → {} ({:.0}%)",
                    log.logged_on,
                    log.activity,
                    link.workout_name,
                    link.confidence * 100.0
                );
            }
        }
        if uncertain.len() > 2 {
            println!("              … and {} more", uncertain.len() - 2);
        }
        println!(
            "  note        {} uncertain link{} {} as ad-hoc — accept in the review to attach \
             the workout",
            counts.needs_review,
            plural(counts.needs_review),
            if counts.needs_review == 1 {
                "imports"
            } else {
                "import"
            }
        );
    }

    let sample: Vec<String> = selected
        .iter()
        .take(3)
        .map(|l| match l.link.as_ref().filter(|link| link.accepted) {
            Some(link) => format!("{} {} → {}", l.logged_on, l.activity, link.workout_name),
            None => format!("{} {}", l.logged_on, l.activity),
        })
        .collect();
    if !sample.is_empty() {
        println!("  sample      {}", sample.join(", "));
    }
}

/// Ask for the review confirm. EOF (a pipe that ended) counts as cancel.
fn confirm() -> anyhow::Result<bool> {
    use std::io::Write;

    print!("\nCommit this import? [y/N] ");
    std::io::stdout().flush()?;
    let mut line = String::new();
    if std::io::stdin().read_line(&mut line)? == 0 {
        return Ok(false);
    }
    let answer = line.trim().to_ascii_lowercase();
    Ok(answer == "y" || answer == "yes")
}

/// The completion screen: counts for this run (R-3-13).
fn print_commit(report: &serde_json::Value) {
    let created = &report["counts"]["created"];
    let skipped = &report["counts"]["skipped"];
    let duplicate = report["duplicate"].as_bool().unwrap_or(false);

    println!();
    if duplicate {
        println!("Already imported — same input, nothing created");
    } else {
        println!("Import complete");
    }
    println!("  created     {}", summary(created));
    if let Some(skipped_summary) = summary_nonzero(skipped) {
        println!("  skipped     {skipped_summary} (already present)");
    }
    match report["batch_id"].as_str() {
        Some(id) => println!("  batch       {id}"),
        None => println!("  batch       (none — nothing was created)"),
    }
}

/// `kata batches` — the import history table.
async fn fetch_batches(
    client: &reqwest::Client,
    base: &str,
) -> anyhow::Result<Vec<serde_json::Value>> {
    let res = client
        .get(format!("{base}/api/batches"))
        .send()
        .await
        .with_context(|| format!("daemon not reachable at {base}"))?;
    let body: serde_json::Value = decode(res, "batches").await?;
    Ok(body["batches"].as_array().cloned().unwrap_or_default())
}

/// Print the batch list (most recent first).
fn print_batches(batches: &[serde_json::Value]) {
    if batches.is_empty() {
        println!("no imports yet");
        return;
    }
    for batch in batches {
        let when = batch["started_at"].as_str().unwrap_or("");
        let kind = batch["source_kind"].as_str().unwrap_or("?");
        let name = batch["file_name"].as_str().unwrap_or("");
        let status = batch["status"].as_str().unwrap_or("?");
        println!("{when}  {kind:<14} {name:<24} {status}");
        println!("        {}", summary(&batch["counts"]["created"]));
    }
}

/// `"1 program, 2 workouts"` for a non-zero counts object.
fn summary_nonzero(counts: &serde_json::Value) -> Option<String> {
    let text = summary(counts);
    (!text.is_empty()).then_some(text)
}

/// `"1 program, 2 workouts"` from a `PlanCounts` JSON object.
fn summary(counts: &serde_json::Value) -> String {
    let pairs = [
        ("programs", "program", "programs"),
        ("workouts", "workout", "workouts"),
        ("media", "media file", "media files"),
        ("supporting", "document", "documents"),
        ("calendars", "calendar", "calendars"),
        ("entries", "entry", "entries"),
        ("storage_devices", "device", "devices"),
        ("logs", "log", "logs"),
        ("log_sets", "set", "sets"),
    ];
    pairs
        .iter()
        .filter_map(|(key, one, many)| {
            let n = counts[key].as_u64().unwrap_or(0);
            (n > 0).then(|| format!("{n} {}", if n == 1 { one } else { many }))
        })
        .collect::<Vec<_>>()
        .join(", ")
}

/// `""` or `"s"` — tiny plural helper for the review printout.
fn plural(n: usize) -> &'static str {
    if n == 1 { "" } else { "s" }
}

fn device_type_str(kind: kata_core::import::DeviceType) -> &'static str {
    match kind {
        kata_core::import::DeviceType::Local => "local",
        kata_core::import::DeviceType::Usb => "usb",
        kata_core::import::DeviceType::Network => "network",
    }
}

/// Open the daemon's task stream (SSE `GET /api/tasks`).
///
/// The response body is not consumed yet — events sent after this call are
/// buffered by the connection, so the caller can enqueue a job right after.
async fn subscribe_tasks(
    client: &reqwest::Client,
    base: &str,
) -> anyhow::Result<reqwest::Response> {
    let res = client
        .get(format!("{base}/api/tasks"))
        .header("accept", "text/event-stream")
        .send()
        .await
        .with_context(|| format!("cannot open the task stream at {base}/api/tasks"))?;
    Ok(res.error_for_status()?)
}

/// Read the task stream until `job_id` reaches a terminal stage.
///
/// Returns `true` for `Completed`, `false` for `Failed`.
async fn wait_for_job(events: reqwest::Response, job_id: uuid::Uuid) -> anyhow::Result<bool> {
    let mut stream = events.bytes_stream();
    let mut buf = String::new();

    loop {
        let chunk = tokio::time::timeout(WAIT_TIMEOUT, stream.next())
            .await
            .context("timed out waiting for the task stream")?
            .context("task stream ended before the job finished")?;
        buf.push_str(&String::from_utf8_lossy(&chunk?));

        // SSE events are separated by blank lines; each carries `data:` lines.
        while let Some(idx) = buf.find("\n\n") {
            let block: String = buf.drain(..idx + 2).collect();
            for line in block.lines() {
                let Some(data) = line.strip_prefix("data:") else {
                    continue;
                };
                let Ok(ev) = serde_json::from_str::<TaskEvent>(data.trim()) else {
                    continue; // not ours — keep the reader tolerant
                };
                if ev.id != job_id {
                    continue;
                }
                print_stage(&ev);
                match ev.stage {
                    TaskStage::Completed => return Ok(true),
                    TaskStage::Failed => return Ok(false),
                    _ => {}
                }
            }
        }
    }
}

/// One lifecycle line per event, in the CLI's quiet style.
fn print_stage(ev: &TaskEvent) {
    let pct = ev
        .progress
        .map(|p| format!(" ({})", (p * 100.0).round() / 100.0))
        .unwrap_or_default();
    let msg = ev
        .message
        .as_deref()
        .map_or(String::new(), |m| format!(" — {m}"));
    println!("{:?}{}{}", ev.stage, pct, msg);
}
