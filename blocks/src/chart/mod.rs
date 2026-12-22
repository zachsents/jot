//! ` ```vega-lite ` under `chart`: a Vega-Lite spec and its rows, read into a chart a host's own parts draw:
//! bars, lines, areas, points, a donut, a histogram, days, a sparkline. A spec that says something those
//! can't (two scales, a map, a color for each figure) comes back whole, with why, to be drawn by Vega
//! itself somewhere that can.
//!
//! ```
//! use jot_blocks::chart::{self, Chart, Read};
//! use jiff::tz::TimeZone;
//!
//! let rows = serde_json::json!([{ "month": "Jan", "total": 4 }, { "month": "Feb", "total": 7 }]);
//! let spec = r#"{ "mark": "bar", "encoding": { "x": { "field": "month", "sort": null }, "y": { "field": "total", "type": "quantitative" } } }"#;
//! let Read::Chart(got) = chart::read(spec, rows.as_array().map(Vec::as_slice), &TimeZone::UTC).unwrap() else { panic!() };
//! let Chart::Bars { labels, series, .. } = got.chart else { panic!() };
//! assert_eq!(labels, ["Jan", "Feb"]);
//! assert_eq!(series[0].values, [Some(4.), Some(7.)]);
//! ```

mod expr;
mod map;
mod rows;
mod words;

use jiff::tz::TimeZone;
use jot_runtime::value::Obj;
use serde::Serialize;
use serde_json::Value;

use crate::Fault;

fn no(b: &bool) -> bool {
    !*b
}

/// A chart, its data ready to draw.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "chart", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Chart {
    /// Bars for each label: a series each, side by side or stacked; columns, or rows when horizontal.
    Bars { labels: Vec<String>, series: Vec<Series>, #[serde(skip_serializing_if = "no")] stacked: bool, #[serde(skip_serializing_if = "no")] horizontal: bool, #[serde(flatten)] shown: Shown },
    /// A line per series over labels evenly spaced, or over `at` (a number for each label) to scale.
    /// `filled` washes under each line, `stacked` sets them on one another.
    Lines { labels: Vec<String>, #[serde(skip_serializing_if = "Vec::is_empty")] at: Vec<f64>, #[serde(skip_serializing_if = "Option::is_none")] ticks: Option<Vec<String>>, series: Vec<Series>, #[serde(skip_serializing_if = "no")] filled: bool, #[serde(skip_serializing_if = "no")] stacked: bool, #[serde(flatten)] shown: Shown },
    /// One small line, its latest point marked.
    Spark { values: Vec<Option<f64>>, #[serde(skip_serializing_if = "Option::is_none")] ink: Option<String>, #[serde(skip_serializing_if = "no")] filled: bool },
    /// Parts of a whole round a ring, the total in it.
    Donut { slices: Vec<Slice>, #[serde(flatten)] shown: Shown },
    /// Points by two measures.
    Points { series: Vec<Points>, #[serde(skip_serializing_if = "String::is_empty")] x_label: String, #[serde(skip_serializing_if = "String::is_empty")] y_label: String, #[serde(flatten)] shown: Shown },
    /// How raw values spread, counted into bars.
    Histogram { values: Vec<f64>, #[serde(skip_serializing_if = "Option::is_none")] bins: Option<u32>, #[serde(flatten)] shown: Shown },
    /// A value per day, as weeks of squares, darker for more: in `steps`, least first, or the host's own colors.
    Days { days: Vec<Day>, #[serde(skip_serializing_if = "Vec::is_empty")] steps: Vec<String>, #[serde(flatten)] shown: Shown },
    /// What the chart parts can't draw, drawn already: an SVG at its own size. `read` never answers this.
    Svg { svg: String, w: f32, h: f32 },
}

/// What every chart may take: how its figures read, how high its scale goes and where it's marked, a red line
/// across, the label its highlighted mark is at, and whether each mark says its value.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Shown {
    #[serde(skip_serializing_if = "String::is_empty")]
    pub prefix: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub suffix: String,
    /// Jot's `fmt:` for its figures ("usd", "pct", "mmss", "2"…).
    #[serde(skip_serializing_if = "String::is_empty")]
    pub fmt: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub limit: Option<f64>,
    /// The figures its scale is marked at, which it reaches to show; none, the host's own round steps.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub marks: Vec<f64>,
    /// The index of the label (or the point of the first series) that's lit.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lit: Option<usize>,
    /// Its figures are written on it.
    #[serde(skip_serializing_if = "no")]
    pub figures: bool,
    /// Its height, axes in it; none, its own (`read` leaves it to the host).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<f32>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Series {
    pub name: String,
    /// A value for each label, or none.
    pub values: Vec<Option<f64>>,
    /// Its own color, when it's given one; none, by its place.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ink: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Slice {
    pub label: String,
    pub value: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Points {
    pub name: String,
    /// `x`, `y` and a size (1: the standard dot; its area's share of it).
    pub points: Vec<(f64, f64, f32)>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Day {
    /// `YYYY-MM-DD`.
    pub date: String,
    pub value: f64,
}

/// A chart, and the words its spec has that the parts have no place for: a host may say them beside it.
#[derive(Clone, Debug, PartialEq)]
pub struct Mapped {
    pub chart: Chart,
    pub title: String,
    pub subtitle: String,
    /// The axes' titles, when the spec gives them (a chart of points has them already).
    pub x: String,
    pub y: String,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Read {
    Chart(Box<Mapped>),
    /// The parts can't draw it: the spec to have drawn, its rows in it, and why.
    Picture { spec: Value, why: String },
}

/// What a chart bound to a collection says when it has no rows. Logic may still be filling it: the web waits
/// 2.5 s before it says so.
pub const NO_ROWS: &str = "the chart drew nothing: its collection has no rows (fill it in a data fence, or push rows from logic)";

/// Why a spec isn't a chart of the host's parts: it says something they can't, or it's wrong.
#[derive(Debug)]
enum No {
    Fit(String),
    Wrong(String),
}

type Got<T> = Result<T, No>;

fn why<T>(what: impl Into<String>) -> Got<T> {
    Err(No::Fit(what.into()))
}

fn wrong<T>(what: impl Into<String>) -> Got<T> {
    Err(No::Wrong(what.into()))
}

/// Reads a spec. `rows` are the bound collection's (`chart @rows`), which replace its own `data`; days and
/// hours are read in `zone`.
pub fn read(source: &str, rows: Option<&[Value]>, zone: &TimeZone) -> Result<Read, Fault> {
    let mut spec: Value = serde_json::from_str(source).map_err(|e| {
        let said = e.to_string();
        let said = said.split(" at line ").next().unwrap_or(&said);
        Fault::new(format!("not valid JSON: {said}"), Some(e.line().max(1) as u32))
    })?;
    let Some(o) = spec.as_object_mut() else { return Err(Fault::new("the fence must be one Vega-Lite spec object", None)) };
    match rows {
        Some(rows) => {
            o.insert("data".into(), serde_json::json!({ "values": rows }));
        }
        None if !o.contains_key("data") => return Err(Fault::new("the chart has no data: bind a collection (`chart @rows` after a `data @rows` fence) or put \"data\": {\"values\": [...]} in the spec", None)),
        None => {}
    }
    if rows.is_some_and(<[Value]>::is_empty) {
        return Err(Fault::new(NO_ROWS, None));
    }
    match map::chart(o, zone) {
        Ok(m) => Ok(Read::Chart(Box::new(m))),
        Err(No::Fit(why)) => Ok(Read::Picture { spec, why }),
        Err(No::Wrong(m)) => Err(Fault::new(m, None)),
    }
}

/// The rows of a spec's `data`.
fn values(data: &Value, spec: &Obj) -> Got<Vec<Obj>> {
    let named = data.get("name").and_then(Value::as_str).and_then(|n| spec.get("datasets")?.get(n));
    if let Some(f) = data.get("format").and_then(Value::as_object)
        && f.keys().any(|k| k != "type" && k != "parse")
    {
        return why("data in a format of its own");
    }
    let Some(all) = data.get("values").or(named) else {
        return why(if data.get("url").is_some() { "data from a URL" } else { "data that's made, not given" });
    };
    match all {
        Value::Array(a) => Ok(a
            .iter()
            .map(|r| match r {
                Value::Object(o) => o.clone(),
                v => Obj::from_iter([("data".to_string(), v.clone())]),
            })
            .collect()),
        Value::Object(o) => Ok(vec![o.clone()]),
        _ => why("data written as CSV"),
    }
}
