//! A chart's rows and what's worked out of them before they're drawn: transforms, bins, calendar units and
//! aggregates, as Vega-Lite does each.

use std::cmp::Ordering;
use std::collections::HashMap;

use jiff::civil::{Date, DateTime};
use jiff::tz::TimeZone;
use jiff::{ToSpan, Zoned};
use jot_runtime::format::moment;
use jot_runtime::value::{Obj, lookup, num, number, text};
use serde_json::Value;

use super::expr::Expr;
use super::{Got, why};

/// How many rows a chart's transforms may make.
const MOST: usize = 200_000;

/// A field of a row, by a name Vega takes: `a`, `a.b`, `a[0]`, `a\.b`.
pub fn field(row: &Obj, name: &str) -> Value {
    if let Some(v) = row.get(name) {
        return v.clone();
    }
    if name.contains('\\') {
        return row.get(&name.replace('\\', "")).cloned().unwrap_or_default();
    }
    lookup(row, &name.replace(['[', '\''], ".").replace([']', '"'], "").replace("..", ".")).into_owned()
}

/// Whether any row has a field at all, whatever's in it.
pub fn has(rows: &[Obj], name: &str) -> bool {
    let head = name.split(['.', '[', '\\']).next().unwrap_or(name);
    rows.iter().any(|r| r.contains_key(name) || r.contains_key(head) || r.contains_key(&name.replace('\\', "")))
}

/// Which comes first: figures by size, then words by their letters, then nothing.
pub fn order(a: &Value, b: &Value) -> Ordering {
    let rank = |v: &Value| match v {
        Value::Number(_) => 0,
        Value::Bool(_) => 1,
        Value::Null => 3,
        _ => 2,
    };
    match (a, b) {
        (Value::Number(a), Value::Number(b)) => a.as_f64().partial_cmp(&b.as_f64()).unwrap_or(Ordering::Equal),
        (Value::String(a), Value::String(b)) => a.cmp(b),
        _ => rank(a).cmp(&rank(b)).then_with(|| text(a).cmp(&text(b))),
    }
}

/// What makes two rows' values the same one.
pub fn key(v: &Value) -> String {
    match v {
        Value::String(s) => format!("s{s}"),
        v => format!("v{}", text(v)),
    }
}

/// Splits rows by some values of each, in the order each first comes.
pub fn grouped<T>(rows: impl IntoIterator<Item = T>, by: impl Fn(&T) -> String) -> Vec<Vec<T>> {
    let mut at: HashMap<String, usize> = HashMap::new();
    let mut out: Vec<Vec<T>> = vec![];
    for r in rows {
        let i = *at.entry(by(&r)).or_insert(out.len());
        if i == out.len() {
            out.push(vec![]);
        }
        out[i].push(r);
    }
    out
}

fn by_fields(names: &[String]) -> impl Fn(&&Obj) -> String {
    move |r| names.iter().map(|n| key(&field(r, n))).collect::<Vec<_>>().join("\u{1f}")
}

const AGGREGATES: &[&str] = &["count", "valid", "missing", "distinct", "sum", "product", "mean", "average", "median", "min", "max", "stdev", "stdevp", "variance", "variancep", "q1", "q3"];

pub fn known(op: &str) -> Got<()> {
    if AGGREGATES.contains(&op) { Ok(()) } else { why(format!("the aggregate {op:?}")) }
}

/// Several values as one.
pub fn aggregate(op: &str, all: &[Value]) -> Value {
    let mut n: Vec<f64> = all.iter().filter_map(number).collect();
    let len = n.len() as f64;
    let sum: f64 = n.iter().sum();
    let mean = sum / len;
    let spread = |over: f64| n.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / over;
    match op {
        "count" => return all.len().into(),
        "valid" => return all.iter().filter(|v| !v.is_null()).count().into(),
        "missing" => return all.iter().filter(|v| v.is_null()).count().into(),
        "distinct" => {
            let mut k: Vec<String> = all.iter().map(key).collect();
            k.sort();
            k.dedup();
            return k.len().into();
        }
        _ if n.is_empty() => return Value::Null,
        _ => {}
    }
    num(match op {
        "sum" => sum,
        "product" => n.iter().product(),
        "mean" | "average" => mean,
        "min" => n.iter().copied().fold(f64::INFINITY, f64::min),
        "max" => n.iter().copied().fold(f64::NEG_INFINITY, f64::max),
        "variance" => spread(len - 1.),
        "variancep" => spread(len),
        "stdev" => spread(len - 1.).sqrt(),
        "stdevp" => spread(len).sqrt(),
        op => {
            n.sort_by(f64::total_cmp);
            let at = match op {
                "q1" => 0.25,
                "q3" => 0.75,
                _ => 0.5,
            } * (len - 1.);
            let (lo, hi) = (n[at.floor() as usize], n[at.ceil() as usize]);
            lo + (hi - lo) * at.fract()
        }
    })
}

/// A calendar unit moments are put together by (`yearmonth`): each is the start of its own.
#[derive(Clone, Debug, PartialEq)]
pub struct Unit {
    pub name: String,
    pub zone: TimeZone,
}

const UNITS: &[&str] = &[
    "year", "yearquarter", "yearmonth", "yearweek", "yearmonthdate", "yearmonthdatehours", "yearmonthdatehoursminutes", "yearmonthdatehoursminutesseconds", "quarter", "month", "monthdate", "week", "date", "day", "hours", "hoursminutes",
    "hoursminutesseconds", "minutes", "minutesseconds", "seconds", "dayhours", "yearweekday", "weekday", "yeardayofyear", "dayofyear",
];

impl Unit {
    pub fn read(v: &Value, zone: &TimeZone) -> Got<Unit> {
        let name = match v {
            Value::String(s) => s.as_str(),
            Value::Object(o) if o.keys().all(|k| k == "unit" || k == "utc") => o.get("unit").and_then(Value::as_str).unwrap_or(""),
            _ => return why("a calendar unit in steps"),
        };
        let utc = name.starts_with("utc") || v.get("utc") == Some(&Value::Bool(true));
        // a week and its day are the day
        let name = match name.trim_start_matches("utc") {
            "yearweekday" | "yeardayofyear" => "yearmonthdate",
            "weekday" => "day",
            "dayofyear" => "monthdate",
            n => n,
        };
        if !UNITS.contains(&name) {
            return why(format!("the calendar unit {name:?}"));
        }
        Ok(Unit { name: name.to_string(), zone: if utc { TimeZone::UTC } else { zone.clone() } })
    }

    /// The start of the unit a moment is in, in ms: what isn't in the unit is 2012's first (a leap year that
    /// starts on a Sunday, which is why Vega took it).
    pub fn start(&self, v: &Value) -> Option<f64> {
        let z = moment(v, &self.zone)?.to_zoned(self.zone.clone());
        let u = self.name.as_str();
        let has = |p: &str| u.contains(p);
        let year = if has("year") { z.year() } else { 2012 };
        let first = Date::new(year, 1, 1).ok()?;
        let date = if u == "day" || u == "dayhours" {
            Date::constant(2012, 1, 1).checked_add(i64::from(z.weekday().to_sunday_zero_offset()).days()).ok()?
        } else if has("week") {
            // weeks start on Sundays; the first is the one with the year's first Sunday
            let sunday = z.date().checked_sub(i64::from(z.weekday().to_sunday_zero_offset()).days()).ok()?;
            if has("year") { sunday } else { first.checked_add((i64::from((sunday.day_of_year() - 1) / 7) * 7).days()).ok()? }
        } else {
            let month = if has("quarter") {
                (z.month() - 1) / 3 * 3 + 1
            } else if has("month") {
                z.month()
            } else {
                1
            };
            let day = if has("date") { z.day() } else { 1 };
            Date::new(year, month, day).ok()?
        };
        let time = DateTime::from_parts(date, jiff::civil::Time::new(if has("hours") { z.hour() } else { 0 }, if has("minutes") { z.minute() } else { 0 }, if has("seconds") { z.second() } else { 0 }, 0).ok()?);
        Some(self.zone.to_ambiguous_timestamp(time).compatible().ok()?.as_millisecond() as f64)
    }

    /// How a moment of it reads.
    pub fn words(&self, z: &Zoned) -> String {
        let f = match self.name.as_str() {
            "year" => "%Y",
            "yearquarter" => "Q%q %Y",
            "quarter" => "Q%q",
            "yearmonth" => "%b %Y",
            "month" => "%b",
            "yearweek" | "yearmonthdate" => "%b %-d, %Y",
            "monthdate" => "%b %-d",
            "week" => "Week %U",
            "date" => "%-d",
            "day" => "%a",
            "dayhours" => "%a %-I %p",
            "hours" => "%-I %p",
            "hoursminutes" => "%-I:%M %p",
            "hoursminutesseconds" => "%-I:%M:%S %p",
            "minutes" => ":%M",
            "minutesseconds" => "%M:%S",
            "seconds" => ":%S",
            "yearmonthdatehours" => "%b %-d, %-I %p",
            _ => "%b %-d, %-I:%M %p",
        };
        super::words::time(z, f).unwrap_or_default()
    }

    /// The next one's start, for the units a chart's axis runs through without a gap.
    pub fn next(&self, ms: f64) -> Option<f64> {
        let step = match self.name.as_str() {
            "year" => 1.year(),
            "yearquarter" => 3.months(),
            "yearmonth" => 1.month(),
            "yearweek" => 1.week(),
            "yearmonthdate" => 1.day(),
            "yearmonthdatehours" => 1.hour(),
            "yearmonthdatehoursminutes" => 1.minute(),
            _ => return None,
        };
        let z = jiff::Timestamp::from_millisecond(ms as i64).ok()?.to_zoned(self.zone.clone());
        Some(z.checked_add(step).ok()?.timestamp().as_millisecond() as f64)
    }
}

/// Figures put in bins of one width, at round edges.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Bins {
    pub start: f64,
    pub step: f64,
    pub count: usize,
    /// It's asked for by its count alone, so another as round will do.
    pub loose: bool,
}

impl Bins {
    /// As Vega picks them (`vega-statistics` bin), over what there is.
    pub fn read(spec: &Value, all: &[f64]) -> Got<Bins> {
        let get = |k: &str| spec.get(k).and_then(Value::as_f64);
        let known = ["maxbins", "step", "extent", "nice", "minstep", "base", "divide"];
        if let Some(k) = spec.as_object().and_then(|o| o.keys().find(|k| !known.contains(&k.as_str()))) {
            return why(format!("bins by their {k:?}"));
        }
        if ["base", "divide"].iter().any(|k| spec.get(k).is_some()) || spec.get("nice") == Some(&Value::Bool(false)) {
            return why("bins at edges that aren't round");
        }
        let given = match spec.get("extent") {
            None => None,
            Some(e) => match (e.get(0).and_then(Value::as_f64), e.get(1).and_then(Value::as_f64)) {
                (Some(a), Some(b)) => Some((a, b)),
                _ => return why("bins over an extent that isn't two numbers"),
            },
        };
        let (lo, hi) = given.unwrap_or_else(|| all.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), v| (a.min(*v), b.max(*v))));
        if !(lo.is_finite() && hi.is_finite()) {
            return Ok(Bins { start: 0., step: 1., count: 1, loose: true });
        }
        let most = get("maxbins").unwrap_or(10.).clamp(1., 1000.);
        let least = get("minstep").unwrap_or(0.);
        let span = [hi - lo, lo.abs(), 1.].into_iter().find(|v| *v > 0.).unwrap_or(1.);
        let step = match get("step") {
            Some(s) if s > 0. => s,
            _ => {
                let mut step = least.max(10f64.powf(span.log10().round() - most.log10().ceil()));
                while (span / step).ceil() > most {
                    step *= 10.;
                }
                for d in [5., 2.] {
                    let v = step / d;
                    if v >= least && span / v <= most {
                        step = v;
                    }
                }
                step
            }
        };
        let digits = if step.ln() >= 0. { 0. } else { (-step.log10()).trunc() + 1. };
        let near = 10f64.powf(-digits - 1.);
        let floor = (lo / step + near).floor() * step;
        let start = if lo < floor { floor - step } else { floor };
        let stop = (hi / step).ceil() * step;
        let count = ((stop - start) / step).round().max(1.);
        if count > 1000. {
            return why("over 1000 bins");
        }
        Ok(Bins { start, step, count: count as usize, loose: get("step").is_none() && given.is_none() })
    }

    /// The bin a figure is in; the last one's end is its own.
    pub fn of(&self, v: f64) -> Option<usize> {
        let k = ((v - self.start) / self.step + 1e-9).floor();
        let k = if k == self.count as f64 && v <= self.edge(self.count) + self.step * 1e-9 { k - 1. } else { k };
        (k >= 0. && k < self.count as f64).then_some(k as usize)
    }

    /// Where the k-th starts, without a float's error.
    pub fn edge(&self, k: usize) -> f64 {
        let v = self.start + self.step * k as f64;
        format!("{v:.11e}").parse().unwrap_or(v)
    }
}

/// A row's own test: an expression, or Vega-Lite's `{field, gt: 3}`, and `and`, `or`, `not` of them.
pub enum Test {
    Expr(Expr),
    All(Vec<Test>),
    Any(Vec<Test>),
    Not(Box<Test>),
    Field { name: String, unit: Option<Unit>, op: String, than: Value },
}

impl Test {
    pub fn read(v: &Value, zone: &TimeZone) -> Got<Test> {
        let list = |v: &Value| v.as_array().map_or(Ok(vec![]), |a| a.iter().map(|t| Test::read(t, zone)).collect::<Got<Vec<_>>>());
        let o = match v {
            Value::String(s) => return Expr::read(s).map(Test::Expr).or_else(why),
            Value::Object(o) => o,
            _ => return why("a filter that isn't a test"),
        };
        if let Some(v) = o.get("and") {
            return Ok(Test::All(list(v)?));
        }
        if let Some(v) = o.get("or") {
            return Ok(Test::Any(list(v)?));
        }
        if let Some(v) = o.get("not") {
            return Ok(Test::Not(Box::new(Test::read(v, zone)?)));
        }
        let Some(name) = o.get("field").and_then(Value::as_str) else { return why(if o.contains_key("param") { "a filter by what's picked" } else { "a filter that isn't a test" }) };
        let unit = o.get("timeUnit").map(|u| Unit::read(u, zone)).transpose()?;
        let Some(op) = ["equal", "lt", "lte", "gt", "gte", "range", "oneOf", "valid"].iter().find(|k| o.contains_key(**k)) else { return why("a filter that isn't a test") };
        let than = o[*op].clone();
        let odd = |v: &Value| v.is_object();
        if odd(&than) || than.as_array().is_some_and(|a| a.iter().any(odd)) {
            return why("a filter by a date in parts");
        }
        Ok(Test::Field { name: name.into(), unit, op: op.to_string(), than })
    }

    pub fn of(&self, row: &Obj, zone: &TimeZone) -> bool {
        match self {
            Test::Expr(e) => e.test(row, zone),
            Test::All(t) => t.iter().all(|t| t.of(row, zone)),
            Test::Any(t) => t.iter().any(|t| t.of(row, zone)),
            Test::Not(t) => !t.of(row, zone),
            Test::Field { name, unit, op, than } => {
                let v = field(row, name);
                let v = unit.as_ref().map_or(v.clone(), |u| u.start(&v).map_or(Value::Null, num));
                // against a day or a time, both are moments
                let than_at = |t: &Value| if unit.is_some() || (t.is_string() && number(&v).is_none() && moment(&v, zone).is_some()) { moment(t, zone).map(|t| t.as_millisecond() as f64) } else { number(t) };
                let own = || if number(&v).is_some() { number(&v) } else { moment(&v, zone).map(|t| t.as_millisecond() as f64) };
                let against = |t: &Value| match (own(), than_at(t)) {
                    (Some(a), Some(b)) => a.partial_cmp(&b),
                    _ if v.is_null() || t.is_null() => None,
                    _ => Some(text(&v).cmp(&text(t))),
                };
                let same = |t: &Value| if v.is_null() || t.is_null() { v == *t } else { against(t) == Some(Ordering::Equal) };
                match op.as_str() {
                    "equal" => same(than),
                    "lt" => against(than).is_some_and(Ordering::is_lt),
                    "lte" => against(than).is_some_and(Ordering::is_le),
                    "gt" => against(than).is_some_and(Ordering::is_gt),
                    "gte" => against(than).is_some_and(Ordering::is_ge),
                    "range" => {
                        let end = |i: usize| than.get(i).filter(|v| !v.is_null());
                        end(0).is_none_or(|t| against(t).is_some_and(Ordering::is_ge)) && end(1).is_none_or(|t| against(t).is_some_and(Ordering::is_le))
                    }
                    "oneOf" => than.as_array().is_some_and(|a| a.iter().any(same)),
                    _ => (!v.is_null()) == (than != &Value::Bool(false)),
                }
            }
        }
    }
}

fn names(v: Option<&Value>) -> Vec<String> {
    v.and_then(Value::as_array).map(|a| a.iter().map(|v| text(v).into_owned()).collect()).unwrap_or_default()
}

fn put(row: &mut Obj, name: &str, v: Value) {
    row.insert(name.to_string(), v);
}

/// What an aggregate or a window works out: how, of what, as what.
struct Work {
    op: String,
    field: String,
    to: String,
    param: Option<f64>,
}

fn work(v: Option<&Value>) -> Got<Vec<Work>> {
    let mut out = vec![];
    for w in v.and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default() {
        let get = |k: &str| w.get(k).and_then(Value::as_str).unwrap_or("").to_string();
        let (op, field) = (get("op"), get("field"));
        let to = if w.get("as").is_some() { get("as") } else { format!("{op}_{field}") };
        out.push(Work { op, field, to, param: w.get("param").and_then(Value::as_f64) });
    }
    Ok(out)
}

fn sorting(v: Option<&Value>) -> Vec<(String, bool)> {
    v.and_then(Value::as_array).map(|a| a.iter().map(|s| (s.get("field").map(|f| text(f).into_owned()).unwrap_or_default(), s.get("order") == Some(&"descending".into()))).collect()).unwrap_or_default()
}

fn compare(a: &Obj, b: &Obj, by: &[(String, bool)]) -> Ordering {
    by.iter().fold(Ordering::Equal, |o, (f, down)| {
        o.then_with(|| {
            let o = order(&field(a, f), &field(b, f));
            if *down { o.reverse() } else { o }
        })
    })
}

/// Rows through one step of a spec's `transform`.
pub fn transform(mut rows: Vec<Obj>, t: &Value, zone: &TimeZone) -> Got<Vec<Obj>> {
    let to = t.get("as").and_then(Value::as_str).map(str::to_string);
    if let Some(f) = t.get("filter") {
        let test = Test::read(f, zone)?;
        rows.retain(|r| test.of(r, zone));
    } else if let Some(c) = t.get("calculate") {
        let e = Expr::read(&text(c)).or_else(why)?;
        let to = to.unwrap_or_default();
        for r in &mut rows {
            let v = e.of(r, zone);
            put(r, &to, v);
        }
    } else if let Some(w) = t.get("aggregate") {
        let (work, by) = (work(Some(w))?, names(t.get("groupby")));
        work.iter().try_for_each(|w| known(&w.op))?;
        rows = grouped(&rows, by_fields(&by))
            .into_iter()
            .map(|g| {
                let mut out = Obj::new();
                for n in &by {
                    put(&mut out, n, field(g[0], n));
                }
                for w in &work {
                    put(&mut out, &w.to, aggregate(&w.op, &g.iter().map(|r| field(r, &w.field)).collect::<Vec<_>>()));
                }
                out
            })
            .collect();
    } else if let Some(w) = t.get("joinaggregate") {
        let (work, by) = (work(Some(w))?, names(t.get("groupby")));
        work.iter().try_for_each(|w| known(&w.op))?;
        let mut told: HashMap<String, Vec<Value>> = HashMap::new();
        for g in grouped(&rows, by_fields(&by)) {
            told.insert(by_fields(&by)(&g[0]), work.iter().map(|w| aggregate(&w.op, &g.iter().map(|r| field(r, &w.field)).collect::<Vec<_>>())).collect());
        }
        for r in &mut rows {
            let k = by_fields(&by)(&&*r);
            for (w, v) in work.iter().zip(&told[&k]) {
                put(r, &w.to, v.clone());
            }
        }
    } else if let Some(w) = t.get("window") {
        rows = window(rows, &work(Some(w))?, t)?;
    } else if let Some(u) = t.get("timeUnit") {
        let (unit, from, to) = (Unit::read(u, zone)?, text(t.get("field").unwrap_or(&Value::Null)).into_owned(), to.unwrap_or_default());
        for r in &mut rows {
            let v = unit.start(&field(r, &from)).map_or(Value::Null, num);
            put(r, &to, v);
        }
    } else if let Some(b) = t.get("bin") {
        let from = text(t.get("field").unwrap_or(&Value::Null)).into_owned();
        let all: Vec<f64> = rows.iter().filter_map(|r| number(&field(r, &from))).collect();
        let bins = Bins::read(b, &all)?;
        let (lo, hi) = match t.get("as") {
            Some(Value::Array(a)) => (a.first().map(|v| text(v).into_owned()).unwrap_or_default(), a.get(1).map(|v| text(v).into_owned()).unwrap_or_default()),
            v => (v.map(|v| text(v).into_owned()).unwrap_or_default(), v.map(|v| format!("{}_end", text(v))).unwrap_or_default()),
        };
        for r in &mut rows {
            let k = number(&field(r, &from)).and_then(|v| bins.of(v));
            put(r, &lo, k.map_or(Value::Null, |k| num(bins.edge(k))));
            put(r, &hi, k.map_or(Value::Null, |k| num(bins.edge(k + 1))));
        }
    } else if let Some(f) = t.get("fold") {
        let (from, to) = (names(Some(f)), names(t.get("as")));
        let (k, v) = (to.first().map_or("key", String::as_str), to.get(1).map_or("value", String::as_str));
        if rows.len() * from.len() > MOST {
            return why(format!("over {MOST} rows"));
        }
        rows = rows
            .iter()
            .flat_map(|r| {
                from.iter().map(move |f| {
                    let mut out = r.clone();
                    put(&mut out, k, f.as_str().into());
                    put(&mut out, v, field(r, f));
                    out
                })
            })
            .collect();
    } else if let Some(f) = t.get("flatten") {
        let from = names(Some(f));
        let to = if t.get("as").is_some_and(Value::is_array) { names(t.get("as")) } else { from.clone() };
        let mut out = vec![];
        for r in &rows {
            let lists: Vec<Vec<Value>> = from.iter().map(|f| if let Value::Array(a) = field(r, f) { a } else { vec![] }).collect();
            for i in 0..lists.iter().map(Vec::len).max().unwrap_or(0) {
                let mut row = r.clone();
                for (l, to) in lists.iter().zip(&to) {
                    put(&mut row, to, l.get(i).cloned().unwrap_or_default());
                }
                out.push(row);
                if out.len() > MOST {
                    return why(format!("over {MOST} rows"));
                }
            }
        }
        rows = out;
    } else if let Some(p) = t.get("pivot") {
        let (p, v, by) = (text(p).into_owned(), text(t.get("value").unwrap_or(&Value::Null)).into_owned(), names(t.get("groupby")));
        let op = t.get("op").and_then(Value::as_str).unwrap_or("sum");
        known(op)?;
        let mut heads: Vec<String> = rows.iter().map(|r| text(&field(r, &p)).into_owned()).collect();
        heads.sort();
        heads.dedup();
        rows = grouped(&rows, by_fields(&by))
            .into_iter()
            .map(|g| {
                let mut out = Obj::new();
                for n in &by {
                    put(&mut out, n, field(g[0], n));
                }
                for h in &heads {
                    let all: Vec<Value> = g.iter().filter(|r| text(&field(r, &p)) == *h).map(|r| field(r, &v)).collect();
                    put(&mut out, h, if all.is_empty() { Value::Null } else { aggregate(op, &all) });
                }
                out
            })
            .collect();
    } else {
        let name = t.as_object().and_then(|o| o.keys().find(|k| !["as", "groupby", "from", "key", "value", "on", "method", "extent"].contains(&k.as_str()))).cloned().unwrap_or_default();
        return why(format!("the transform {name:?}"));
    }
    Ok(rows)
}

fn window(rows: Vec<Obj>, work: &[Work], t: &Value) -> Got<Vec<Obj>> {
    let (by, sort) = (names(t.get("groupby")), sorting(t.get("sort")));
    let end = |i: usize, or: Option<i64>| match t.get("frame").and_then(|f| f.get(i)) {
        None => or,
        Some(v) => v.as_i64(),
    };
    let (from, to) = (end(0, None), end(1, Some(0)));
    for w in work {
        if !["row_number", "rank", "dense_rank", "lag", "lead", "first_value", "last_value"].contains(&w.op.as_str()) {
            known(&w.op)?;
        }
    }
    // rows stay where they are: only what's worked out goes by the sort
    let mut out: Vec<Obj> = rows;
    let place: Vec<usize> = (0..out.len()).collect();
    for g in grouped(place, |i| by_fields(&by)(&&out[*i])) {
        let mut g: Vec<(usize, Obj)> = g.into_iter().map(|i| (i, out[i].clone())).collect();
        g.sort_by(|(_, a), (_, b)| compare(a, b, &sort));
        let peers = |a: &Obj, b: &Obj| sort.iter().all(|(f, _)| order(&field(a, f), &field(b, f)).is_eq());
        let n = g.len() as i64;
        if n * n > 50_000_000 && (from.is_some() || work.iter().any(|w| !["sum", "count", "row_number", "rank", "dense_rank"].contains(&w.op.as_str()))) {
            return why("a window over thousands of rows");
        }
        for w in work {
            let all: Vec<Value> = g.iter().map(|(_, r)| field(r, &w.field)).collect();
            let (mut rank, mut dense) = (1i64, 1i64);
            // a running total is one pass, whatever its length
            let running = from.is_none() && to == Some(0) && (w.op == "sum" || w.op == "count") && sort.is_empty();
            let mut total = 0.;
            for j in 0..n {
                let ju = j as usize;
                if j > 0 && !peers(&g[ju - 1].1, &g[ju].1) {
                    (rank, dense) = (j + 1, dense + 1);
                }
                let (mut a, mut b) = (from.map_or(0, |f| (j + f).max(0)), to.map_or(n - 1, |t| (j + t).min(n - 1)));
                // rows its sort can't tell apart are taken together, unless it's asked not to
                if !sort.is_empty() && t.get("ignorePeers") != Some(&Value::Bool(true)) && !(w.op == "lag" || w.op == "lead") {
                    while a > 0 && a < n && peers(&g[a as usize - 1].1, &g[a as usize].1) {
                        a -= 1;
                    }
                    while b >= 0 && b + 1 < n && peers(&g[b as usize + 1].1, &g[b as usize].1) {
                        b += 1;
                    }
                }
                let frame = if a <= b { &all[a as usize..=b as usize] } else { &[] };
                let off = w.param.unwrap_or(1.) as i64;
                let v = match w.op.as_str() {
                    "row_number" => (j + 1).into(),
                    "rank" => rank.into(),
                    "dense_rank" => dense.into(),
                    "lag" => usize::try_from(j - off).ok().and_then(|i| all.get(i).cloned()).unwrap_or_default(),
                    "lead" => usize::try_from(j + off).ok().and_then(|i| all.get(i).cloned()).unwrap_or_default(),
                    "first_value" => frame.first().cloned().unwrap_or_default(),
                    "last_value" => frame.last().cloned().unwrap_or_default(),
                    op if running => {
                        total += if op == "count" { 1. } else { number(&all[ju]).unwrap_or(0.) };
                        num(total)
                    }
                    op => aggregate(op, frame),
                };
                put(&mut out[g[ju].0], &w.to, v);
            }
        }
    }
    Ok(out)
}
