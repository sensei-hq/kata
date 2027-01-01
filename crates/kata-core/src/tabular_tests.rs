//! Tests for the tabular mapping contract (R-3-14) — the parts that are pure
//! values and must round-trip through JSON unchanged.

use super::*;

fn survey() -> TabularSurvey {
    TabularSurvey {
        path: "/tmp/x.xlsx".into(),
        file_checksum: "abc".into(),
        tables: vec![
            TableSurvey {
                name: "History".into(),
                segment: Segment::History,
                confidence: 0.9,
                header_row: Some(0),
                data_rows: 1832,
                columns: vec![
                    ColumnGuess {
                        index: 0,
                        header: "Date".into(),
                        role: ColumnRole::Date,
                        samples: vec!["43447".into()],
                    },
                    ColumnGuess {
                        index: 1,
                        header: "Activity".into(),
                        role: ColumnRole::Name,
                        samples: vec!["Combat 30".into()],
                    },
                ],
                rationale: "dated activity rows".into(),
                sample_rows: vec![vec!["43447".into(), "Combat 30".into()]],
            },
            TableSurvey {
                name: "Sheet15".into(),
                segment: Segment::Unrecognized,
                confidence: 0.0,
                header_row: None,
                data_rows: 3,
                columns: vec![],
                rationale: "no header match".into(),
                sample_rows: vec![],
            },
        ],
        warnings: vec!["sheet Sheet15 was not recognised".into()],
    }
}

#[test]
fn survey_round_trips_through_json() {
    let value = serde_json::to_value(survey()).unwrap();
    let back: TabularSurvey = serde_json::from_value(value).unwrap();
    assert_eq!(back, survey());
}

#[test]
fn unrecognized_tables_are_kept_and_counted() {
    let s = survey();
    assert_eq!(
        s.tables.len(),
        2,
        "unrecognised tables are reported, not dropped"
    );
    assert_eq!(s.mapped_tables(), 1);
    assert_eq!(s.tables[1].segment, Segment::Unrecognized);
}

#[test]
fn to_map_preserves_every_decision() {
    let s = survey();
    let map = s.to_map(TabularSource::Workbook);
    assert_eq!(map.source_kind, TabularSource::Workbook);
    assert_eq!(map.tables.len(), 2);
    assert_eq!(map.tables[0].segment, Segment::History);
    assert_eq!(map.tables[0].role(0), Some(ColumnRole::Date));
    assert_eq!(map.tables[0].role(1), Some(ColumnRole::Name));
    assert_eq!(map.tables[0].header_row, Some(0));
    // The unrecognised table survives the round trip too — dropping it is the
    // user's explicit choice, not the mapper's silent one.
    assert_eq!(map.tables[1].segment, Segment::Unrecognized);
}

#[test]
fn fingerprint_changes_with_decisions_not_values() {
    let mut map = survey().to_map(TabularSource::Workbook);
    let before = map.fingerprint();

    // Same map, rebuilt from a survey whose *values* differ: same fingerprint.
    let mut other_values = survey();
    other_values.tables[0].data_rows = 99;
    other_values.tables[0].sample_rows.clear();
    other_values.tables[0].confidence = 0.1;
    assert_eq!(
        other_values.to_map(TabularSource::Workbook).fingerprint(),
        before
    );

    // A changed role is a different import.
    map.tables[0].columns[1].role = ColumnRole::Detail;
    assert_ne!(map.fingerprint(), before);
}

#[test]
fn fingerprint_is_order_independent_across_tables() {
    let map = survey().to_map(TabularSource::Workbook);
    let mut reordered = map.clone();
    reordered.tables.reverse();
    assert_eq!(reordered.fingerprint(), map.fingerprint());
}

#[test]
fn column_for_finds_the_assigned_role() {
    let map = survey().to_map(TabularSource::Csv);
    assert_eq!(map.tables[0].column_for(ColumnRole::Date), Some(0));
    assert_eq!(map.tables[0].column_for(ColumnRole::Duration), None);
}

#[test]
fn every_segment_and_role_has_a_stable_name() {
    let names: Vec<&str> = Segment::all().iter().map(|s| s.as_str()).collect();
    assert_eq!(
        names,
        vec![
            "history",
            "programs",
            "sessions",
            "nutrition",
            "measurements",
            "menu",
            "unrecognized"
        ],
        "the segment vocabulary is the wire contract"
    );

    let roles = [
        ColumnRole::Date,
        ColumnRole::Name,
        ColumnRole::Detail,
        ColumnRole::Program,
        ColumnRole::Duration,
        ColumnRole::Start,
        ColumnRole::Stop,
        ColumnRole::Sets,
        ColumnRole::Reps,
        ColumnRole::Weight,
        ColumnRole::Calories,
        ColumnRole::Energy,
        ColumnRole::Protein,
        ColumnRole::Carbs,
        ColumnRole::Fats,
        ColumnRole::Tags,
        ColumnRole::Notes,
        ColumnRole::Url,
        ColumnRole::Week,
        ColumnRole::Day,
        ColumnRole::Sequence,
        ColumnRole::Quantity,
        ColumnRole::Ignored,
        ColumnRole::Unknown,
    ];
    let mut role_names: Vec<&str> = roles.iter().map(|r| r.as_str()).collect();
    role_names.sort_unstable();
    role_names.dedup();
    assert_eq!(role_names.len(), roles.len(), "role names must be unique");
}

#[test]
fn segments_are_listed_in_order() {
    let map = survey().to_map(TabularSource::Workbook);
    assert_eq!(
        map.segments(),
        vec![Segment::History, Segment::Unrecognized],
        "segments follow table order, de-duplicated"
    );
}
