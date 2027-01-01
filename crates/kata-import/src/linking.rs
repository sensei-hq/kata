//! History name linking (R-3-12): match a legacy row's activity name to a
//! workout the user already has.
//!
//! Adapters stage history rows by name only — they never see the database, so
//! they cannot link. The daemon calls [`link_plan`] with the owner's library
//! snapshot right after the adapter's pure preflight, and the proposal travels
//! with the plan into review. This module is pure and deterministic: the same
//! rows against the same library always produce the same proposal.
//!
//! Matching runs cheapest-first: normalized name equality, then stored aliases,
//! then similarity (token overlap, edit distance, word containment). A fuzzy
//! match only auto-accepts when it is both close enough and clearly ahead of
//! its nearest rival — anything less is a *suggestion* the review must accept.
//! Wrong links are worse than no links: an unaccepted row imports as an ad-hoc
//! log with its legacy name preserved.

use kata_core::import::{
    LibraryWorkout, LinkCounts, MatchCandidate, MatchMethod, StagedLogLink, StagedPlan,
};

/// Below this, a row is simply ad-hoc — no proposal is worth showing.
const SUGGEST_FLOOR: f32 = 0.62;
/// A fuzzy match at or above this is accepted without review…
const AUTO_ACCEPT: f32 = 0.92;
/// …unless its nearest rival is within this margin (a coin flip is not a match).
const AMBIGUITY_MARGIN: f32 = 0.04;
/// Ranking bonus for a candidate inside the program the row names.
///
/// Larger than [`AMBIGUITY_MARGIN`] on purpose: a program is a strong signal,
/// so `Day 3: Cardio` in `P90X3` should pick `P90X3`'s `Cardio` over the same
/// name in another program rather than asking the review.
const PROGRAM_BONUS: f32 = 0.06;
/// Confidence for a normalized name equality.
const EXACT: f32 = 1.0;
/// Confidence for a stored alias.
const ALIAS: f32 = 0.97;
/// Confidence for a whole-word containment match.
const CONTAINMENT: f32 = 0.90;
/// How many runners-up travel with a proposal (review can pick another).
const MAX_ALTERNATIVES: usize = 3;

/// What linking did to a plan — the review headline + report notes.
#[derive(Debug, Clone, PartialEq)]
pub struct LinkReport {
    /// Linked / ad-hoc / pending counts (also derivable from the plan).
    pub counts: LinkCounts,
    /// Notes worth showing in review (unmatched counts, uncertain links).
    pub warnings: Vec<String>,
}

/// Link every staged history row that has no same-import link yet.
///
/// Rows already pointing at a staged workout (`workout_index`, e.g. a program
/// sheet's own history) are left alone; everything else gets a proposal, or
/// stays ad-hoc when nothing in the library is close enough.
pub fn link_plan(plan: &mut StagedPlan, library: &[LibraryWorkout]) -> LinkReport {
    let mut unmatched = 0;

    for log in &mut plan.logs {
        if log.workout_index.is_some() {
            continue;
        }
        match propose(&log.activity, log.program_name.as_deref(), library) {
            Some(link) => log.link = Some(link),
            // An empty library, a blank name, and "nothing close" are the same
            // outcome for the row: it is ad-hoc.
            None => unmatched += 1,
        }
    }

    let counts = plan.link_counts();
    let mut warnings = Vec::new();
    if counts.needs_review > 0 {
        warnings.push(format!(
            "{} history row{} matched only tentatively — kept ad-hoc until the review confirms the link",
            counts.needs_review,
            plural(counts.needs_review)
        ));
    }
    if unmatched > 0 {
        warnings.push(format!(
            "{unmatched} history row{} did not match a library workout (imported as ad-hoc)",
            plural(unmatched)
        ));
    }
    // The notes are part of the plan, so a re-link of the same rows replaces
    // stale counts instead of stacking them.
    plan.warnings.retain(|w| {
        !w.contains("did not match a library workout") && !w.contains("matched only tentatively")
    });
    plan.warnings.append(&mut warnings.clone());

    LinkReport { counts, warnings }
}

fn plural(n: usize) -> &'static str {
    if n == 1 { "" } else { "s" }
}

/// The best proposal for one activity name, if anything is close enough.
fn propose(
    activity: &str,
    program: Option<&str>,
    library: &[LibraryWorkout],
) -> Option<StagedLogLink> {
    let needle = normalize_name(activity);
    if needle.is_empty() {
        return None;
    }
    let program_key = program.map(normalize_name).filter(|p| !p.is_empty());
    // `P90X3 Accelerator` in program `P90X3` also matches the workout by its
    // own name.
    let without_program = program_key
        .as_deref()
        .and_then(|p| strip_prefix(&needle, p))
        .filter(|s| !s.is_empty());

    let mut scored: Vec<Scored> = library
        .iter()
        .filter_map(|workout| {
            let name = normalize_name(&workout.name);
            if name.is_empty() {
                return None;
            }
            let (score, method) = score(workout, &needle, without_program.as_deref(), &name);
            if score < SUGGEST_FLOOR {
                return None;
            }
            let scoped = program_key.as_deref().is_some_and(|p| {
                workout
                    .program_name
                    .as_deref()
                    .map(normalize_name)
                    .as_deref()
                    == Some(p)
            });
            Some(Scored {
                rank: score + if scoped { PROGRAM_BONUS } else { 0.0 },
                candidate: MatchCandidate {
                    workout_id: workout.id,
                    workout_name: workout.name.clone(),
                    program_id: workout.program_id,
                    program_name: workout.program_name.clone(),
                    score,
                },
                method,
            })
        })
        .collect();

    // Deterministic: best rank first, then name, then id — a tie never depends
    // on library order.
    scored.sort_by(|a, b| {
        b.rank
            .total_cmp(&a.rank)
            .then_with(|| a.candidate.workout_name.cmp(&b.candidate.workout_name))
            .then_with(|| a.candidate.workout_id.cmp(&b.candidate.workout_id))
    });

    let best = scored.first()?;
    let runner_up = scored.get(1);
    let contested = runner_up.is_some_and(|other| best.rank - other.rank < AMBIGUITY_MARGIN);
    let accepted = !contested
        && match best.method {
            MatchMethod::Exact | MatchMethod::Alias => true,
            MatchMethod::Fuzzy => best.candidate.score >= AUTO_ACCEPT,
        };

    // Runners-up are review material: always when the match is uncertain, and
    // for fuzzy picks so review can see what else was close.
    let show_alternatives = !accepted || best.method == MatchMethod::Fuzzy;
    let alternatives = if show_alternatives {
        scored
            .iter()
            .skip(1)
            .take(MAX_ALTERNATIVES)
            .map(|s| s.candidate.clone())
            .collect()
    } else {
        Vec::new()
    };

    Some(StagedLogLink {
        workout_id: best.candidate.workout_id,
        workout_name: best.candidate.workout_name.clone(),
        program_id: best.candidate.program_id,
        program_name: best.candidate.program_name.clone(),
        confidence: best.candidate.score,
        method: best.method,
        accepted,
        alternatives,
    })
}

/// A candidate with its ranking key.
struct Scored {
    candidate: MatchCandidate,
    method: MatchMethod,
    /// Score plus any program bonus — ranking only, never reported.
    rank: f32,
}

/// Score one library workout against the row's name.
fn score(
    workout: &LibraryWorkout,
    needle: &str,
    without_program: Option<&str>,
    name: &str,
) -> (f32, MatchMethod) {
    if name == needle || without_program == Some(name) {
        return (EXACT, MatchMethod::Exact);
    }
    if workout.aliases.iter().any(|alias| {
        let alias = normalize_name(alias);
        !alias.is_empty() && (alias == needle || without_program == Some(alias.as_str()))
    }) {
        return (ALIAS, MatchMethod::Alias);
    }
    let similarity = similarity(needle, name)
        .max(without_program.map_or(0.0, |stripped| similarity(stripped, name)));
    (similarity, MatchMethod::Fuzzy)
}

/// How alike two normalized names are: token overlap, edit distance, or one
/// name appearing whole inside the other.
fn similarity(a: &str, b: &str) -> f32 {
    token_overlap(a, b)
        .max(edit_ratio(a, b))
        .max(if contains_words(a, b) {
            CONTAINMENT
        } else {
            0.0
        })
}

/// Sørensen–Dice over token sets (`lower body strength` vs `lower body`).
fn token_overlap(a: &str, b: &str) -> f32 {
    let left: Vec<&str> = a.split_whitespace().collect();
    let right: Vec<&str> = b.split_whitespace().collect();
    if left.is_empty() || right.is_empty() {
        return 0.0;
    }
    let shared = left.iter().filter(|t| right.contains(t)).count();
    // `shared` ≤ both lengths, so the ratio is in [0, 1].
    #[allow(clippy::cast_precision_loss)]
    let score = (2.0 * shared as f32) / (left.len() + right.len()) as f32;
    score.min(1.0)
}

/// `1 - levenshtein / longer length` — typo tolerance.
fn edit_ratio(a: &str, b: &str) -> f32 {
    let left: Vec<char> = a.chars().collect();
    let right: Vec<char> = b.chars().collect();
    let longest = left.len().max(right.len());
    if longest == 0 {
        return 1.0;
    }
    #[allow(clippy::cast_precision_loss)]
    let ratio = 1.0 - (levenshtein(&left, &right) as f32) / (longest as f32);
    ratio.max(0.0)
}

/// Levenshtein distance over chars, two-row dynamic programming.
fn levenshtein(a: &[char], b: &[char]) -> usize {
    if a.is_empty() {
        return b.len();
    }
    let mut previous: Vec<usize> = (0..=b.len()).collect();
    let mut current = vec![0; b.len() + 1];
    for (i, left) in a.iter().enumerate() {
        current[0] = i + 1;
        for (j, right) in b.iter().enumerate() {
            let substitution = previous[j] + usize::from(left != right);
            current[j + 1] = substitution.min(previous[j + 1] + 1).min(current[j] + 1);
        }
        std::mem::swap(&mut previous, &mut current);
    }
    previous[b.len()]
}

/// True when every word of the shorter name appears as a word of the longer one.
fn contains_words(longer: &str, shorter: &str) -> bool {
    let (longer, shorter) =
        if longer.split_whitespace().count() >= shorter.split_whitespace().count() {
            (longer, shorter)
        } else {
            (shorter, longer)
        };
    if shorter.split_whitespace().count() == 0 || longer == shorter {
        return false;
    }
    // Word-boundary containment: padding stops `cardio` matching `cardioxyz`.
    format!(" {longer} ").contains(&format!(" {shorter} "))
}

/// Match-ready form of a name: lowercase alphanumerics, single spaces, and no
/// schedule prefix (`Day 1`, `D1`, `W2D3`, `Week 2 Day 3`).
#[must_use]
pub fn normalize_name(raw: &str) -> String {
    let lowered: String = raw
        .chars()
        .map(|c| {
            if c.is_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                ' '
            }
        })
        .collect();
    let words: Vec<&str> = lowered.split_whitespace().collect();
    strip_schedule_prefix(&words).join(" ")
}

/// Drop leading day/week markers from a name's words.
fn strip_schedule_prefix<'a>(words: &'a [&'a str]) -> &'a [&'a str] {
    let mut rest = words;
    loop {
        let advanced = match rest {
            // `day 1`, `week 2`
            [first, second, ..]
                if matches!(*first, "day" | "week" | "wk")
                    && !second.is_empty()
                    && second.chars().all(|c| c.is_ascii_digit()) =>
            {
                rest = &rest[2..];
                true
            }
            // `d1`, `w2`, `w2d3`
            [first, ..] if is_numbered_marker(first) => {
                rest = &rest[1..];
                true
            }
            _ => false,
        };
        if !advanced {
            return rest;
        }
    }
}

/// `d1`, `d01`, `w2`, `w2d3` — a day/week marker fused with its number.
fn is_numbered_marker(word: &str) -> bool {
    let rest = word
        .strip_prefix('d')
        .or_else(|| word.strip_prefix('w'))
        .or_else(|| word.strip_prefix("week"))
        .or_else(|| word.strip_prefix("wk"));
    rest.is_some_and(|r| {
        !r.is_empty()
            && r.chars().all(|c| c.is_ascii_digit() || c == 'd')
            && r.chars().any(|c| c.is_ascii_digit())
    })
}

/// `needle` without a leading program name (`p90x3 accelerator` → `accelerator`).
fn strip_prefix(needle: &str, program: &str) -> Option<String> {
    let stripped = needle.strip_prefix(program)?.trim();
    let stripped = stripped.strip_prefix(' ').unwrap_or(stripped);
    if stripped.is_empty() {
        None
    } else {
        Some(stripped.to_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use kata_core::import::{SourceKind, StagedLog, staged_id};
    use uuid::Uuid;

    fn library() -> Vec<LibraryWorkout> {
        vec![
            workout("Accelerator", "P90X3", Some("p90x3")),
            workout("Agility X", "P90X3", None),
            workout("Cardio", "P90X3", None),
            workout("Total Synergistics", "P90X3", None),
            workout("Cardio", "21 Day Fix", None),
            workout("Combat 30 Kick Start", "Les Mills Combat", None),
        ]
    }

    fn workout(name: &str, program: &str, alias: Option<&str>) -> LibraryWorkout {
        LibraryWorkout {
            id: Uuid::new_v5(&Uuid::NAMESPACE_DNS, format!("{program}|{name}").as_bytes()),
            name: name.into(),
            program_id: Some(Uuid::new_v5(&Uuid::NAMESPACE_DNS, program.as_bytes())),
            program_name: Some(program.into()),
            aliases: alias.into_iter().map(str::to_owned).collect(),
        }
    }

    fn log(activity: &str, program: Option<&str>) -> StagedLog {
        StagedLog {
            id: staged_id("sum", "log", activity),
            selected: true,
            logged_on: "2026-02-18".into(),
            activity: activity.into(),
            program_name: program.map(str::to_owned),
            workout_index: None,
            program_index: None,
            link: None,
            duration_minutes: None,
            started_at: None,
            stopped_at: None,
            energy_level: None,
            notes: None,
            tags: vec![],
            sets: vec![],
        }
    }

    fn plan(logs: Vec<StagedLog>) -> StagedPlan {
        StagedPlan {
            plan_id: staged_id("sum", "plan", "x"),
            source_kind: SourceKind::Csv,
            input_checksum: "sum".into(),
            source_detail: "x.csv".into(),
            device: None,
            program: None,
            workouts: vec![],
            media: vec![],
            supporting: vec![],
            calendars: vec![],
            logs,
            calendar_sources: vec![],
            warnings: vec![],
        }
    }

    #[test]
    fn names_normalize_to_a_match_ready_form() {
        assert_eq!(normalize_name("  Accelerator  "), "accelerator");
        assert_eq!(normalize_name("Agility X"), "agility x");
        assert_eq!(normalize_name("Smith/Barbell Squat"), "smith barbell squat");
        assert_eq!(
            normalize_name("Day 1: Total Synergistics"),
            "total synergistics"
        );
        assert_eq!(
            normalize_name("D1 Total Synergistics"),
            "total synergistics"
        );
        assert_eq!(normalize_name("W2D3 Upper Fix"), "upper fix");
        assert_eq!(normalize_name("Week 2 Day 3 Upper Fix"), "upper fix");
        assert_eq!(
            normalize_name("Day One"),
            "day one",
            "not a numbered marker"
        );
    }

    #[test]
    fn exact_match_links_and_accepts() {
        let link = propose("accelerator", Some("P90X3"), &library()).unwrap();
        assert_eq!(link.workout_name, "Accelerator");
        assert_eq!(link.method, MatchMethod::Exact);
        assert!(link.accepted);
        assert_eq!(link.confidence, EXACT);
        assert!(link.alternatives.is_empty(), "unambiguous exact match");
    }

    #[test]
    fn matching_is_case_and_punctuation_insensitive() {
        let link = propose("AGILITY-X", Some("P90X3"), &library()).unwrap();
        assert_eq!(link.workout_name, "Agility X");
        assert!(link.accepted);
    }

    #[test]
    fn the_named_program_breaks_a_name_tie() {
        let link = propose("Cardio", Some("21 Day Fix"), &library()).unwrap();
        assert_eq!(link.program_name.as_deref(), Some("21 Day Fix"));
        assert_eq!(link.method, MatchMethod::Exact);
        assert!(
            link.accepted,
            "the program decides, so review is not needed"
        );

        let link = propose("Cardio", Some("P90X3"), &library()).unwrap();
        assert_eq!(link.program_name.as_deref(), Some("P90X3"));
    }

    #[test]
    fn a_named_program_prefix_is_stripped_from_the_activity() {
        let link = propose("P90X3 Accelerator", Some("P90X3"), &library()).unwrap();
        assert_eq!(link.workout_name, "Accelerator");
        assert_eq!(link.method, MatchMethod::Exact);
        assert!(link.accepted);
    }

    #[test]
    fn a_stored_alias_links() {
        let mut library = library();
        library[0].aliases.push("The Accelerator".into());
        let link = propose("the accelerator", None, &library).unwrap();
        assert_eq!(link.workout_name, "Accelerator");
        assert_eq!(link.method, MatchMethod::Alias);
        assert!(link.accepted);
    }

    #[test]
    fn a_close_name_is_suggested_but_not_auto_accepted() {
        let link = propose("Accelerator Workout", None, &library()).unwrap();
        assert_eq!(link.workout_name, "Accelerator");
        assert_eq!(link.method, MatchMethod::Fuzzy);
        assert!(!link.accepted, "a fuzzy guess waits for the review");
    }

    #[test]
    fn a_contested_match_lists_the_runners_up() {
        // The same name in two programs, and the row names neither: review has
        // to pick (or leave it ad-hoc).
        let link = propose("Cardio", None, &library()).unwrap();
        assert!(!link.accepted, "two equally good candidates is not a match");
        assert_eq!(link.alternatives.len(), 1);
        assert_eq!(link.alternatives[0].workout_name, "Cardio");
        assert_ne!(link.alternatives[0].program_id, link.program_id);
    }

    #[test]
    fn a_typo_still_matches() {
        let link = propose("Acceleratr", None, &library()).unwrap();
        assert_eq!(link.workout_name, "Accelerator");
        assert_eq!(link.method, MatchMethod::Fuzzy);
    }

    #[test]
    fn a_clear_fuzzy_favourite_auto_accepts() {
        let link = propose("Combat 30 Kickstart", None, &library()).unwrap();
        assert_eq!(link.workout_name, "Combat 30 Kick Start");
        assert!(link.accepted, "one word apart, nothing else close");
    }

    #[test]
    fn nothing_close_stays_ad_hoc() {
        assert!(propose("Smith/Barbell Squat", None, &library()).is_none());
    }

    #[test]
    fn an_empty_library_links_nothing() {
        let mut plan = plan(vec![log("Accelerator", Some("P90X3"))]);
        let report = link_plan(&mut plan, &[]);
        assert!(plan.logs[0].link.is_none());
        assert_eq!(report.counts.linked, 0);
        assert_eq!(report.counts.ad_hoc, 1);
        assert!(report.warnings.iter().any(|w| w.contains("did not match")));
    }

    #[test]
    fn link_plan_counts_linked_and_ad_hoc() {
        let mut plan = plan(vec![
            log("Accelerator", Some("P90X3")),
            log("Agility X", Some("P90X3")),
            log("Smith/Barbell Squat", Some("Lower Body Strength")),
            log("Accelerator Workout", None),
        ]);
        let report = link_plan(&mut plan, &library());

        assert_eq!(report.counts.linked, 2);
        assert_eq!(report.counts.ad_hoc, 2);
        assert_eq!(report.counts.needs_review, 1, "the fuzzy one");
        assert_eq!(report.counts.total(), 4);
        assert_eq!(plan.link_counts(), report.counts);

        let uncertain = &plan.logs[3].link.as_ref().unwrap();
        assert!(!uncertain.accepted);
        assert!(plan.warnings.iter().any(|w| w.contains("tentatively")));
        assert!(plan.warnings.iter().any(|w| w.contains("did not match")));
    }

    #[test]
    fn relinking_replaces_counts_instead_of_stacking_notes() {
        let mut plan = plan(vec![log("Accelerator", Some("P90X3"))]);
        link_plan(&mut plan, &library());
        let report = link_plan(&mut plan, &library());
        assert_eq!(report.counts.linked, 1);
        let notes = plan
            .warnings
            .iter()
            .filter(|w| w.contains("did not match"))
            .count();
        assert_eq!(notes, 0, "this row linked, so no unmatched note");
    }

    #[test]
    fn already_linked_rows_are_left_alone() {
        let mut plan = plan(vec![log("Anything", None)]);
        let staged = Uuid::new_v4();
        plan.logs[0].workout_index = Some(0);
        plan.logs[0].link = Some(StagedLogLink {
            workout_id: staged,
            workout_name: "Anything".into(),
            program_id: None,
            program_name: None,
            confidence: 1.0,
            method: MatchMethod::Exact,
            accepted: true,
            alternatives: vec![],
        });
        link_plan(&mut plan, &library());
        assert_eq!(
            plan.logs[0].link.as_ref().unwrap().workout_id,
            staged,
            "a same-import link wins over a library link"
        );
    }

    #[test]
    fn linking_is_deterministic() {
        let mut a = plan(vec![log("Cardio", None)]);
        let mut b = plan(vec![log("Cardio", None)]);
        link_plan(&mut a, &library());
        link_plan(&mut b, &library());
        assert_eq!(a, b);
    }
}
