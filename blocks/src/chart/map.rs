//! What a spec says, as one of the host's charts. A property that only sets how something looks (corners,
//! widths, a color scheme, an axis's angle) is the host's to decide and is passed over; one that changes what
//! the chart says and has no counterpart is why it isn't mapped.

use jiff::Timestamp;
use jiff::tz::TimeZone;
use jot_runtime::format::moment;
use jot_runtime::value::{Obj, num, number, text};
use serde_json::Value;

use super::expr::Expr;
use super::rows::{Bins, Test, Unit, aggregate, field, grouped, has, key, known, order, transform};
use super::{Chart, Day, Got, Mapped, Points, Series, Shown, Slice, values, why, words, wrong};
use crate::canvas::color::hex;

/// How many series the host's palette tells apart, and how many of points; stacked ones past it are summed.
const SERIES: usize = 8;
const POINT_SERIES: usize = 3;
/// How many labels a gap in an axis may add.
const FILL: usize = 750;

#[derive(Clone, Copy, Debug, PartialEq)]
enum Kind {
    Nominal,
    Ordinal,
    Quantity,
    Time,
}

#[derive(Clone, Debug, PartialEq)]
enum Binned {
    No,
    /// Bins to work out.
    By(Bins),
    /// Their edges are in the rows: this field, and maybe where each ends.
    Done(Option<String>),
}

/// A channel with a field in it (or a count, which has none).
#[derive(Clone, Debug)]
struct Chan {
    field: String,
    agg: Option<String>,
    unit: Option<Unit>,
    bin: Binned,
    kind: Kind,
    raw: Obj,
}

impl PartialEq for Chan {
    fn eq(&self, o: &Chan) -> bool {
        (&self.field, &self.agg, &self.unit, &self.bin, self.kind) == (&o.field, &o.agg, &o.unit, &o.bin, o.kind)
    }
}

/// One mark of the spec, what it's encoded by (its parents' too) and its rows.
struct Layer {
    mark: String,
    def: Obj,
    enc: Obj,
    rows: Vec<Obj>,
    /// Its rows aren't the chart's: it has data or a transform of its own.
    own: bool,
}

/// What a chart's fault says the data has.
struct Known<'a> {
    fields: &'a [String],
    zone: &'a TimeZone,
    /// The whole spec, which layers may name data in.
    spec: &'a Obj,
}

impl Known<'_> {
    fn list(&self) -> String {
        if self.fields.is_empty() { String::new() } else { format!(" (the data's fields are: {})", self.fields.join(", ")) }
    }

    fn no_marks<T>(&self) -> Got<T> {
        wrong(format!("the chart drew no marks: check the encoding's fields and types{}", self.list()))
    }
}

fn str<'a>(o: &'a Obj, k: &str) -> &'a str {
    o.get(k).and_then(Value::as_str).unwrap_or("")
}

/// A title: words, or lines of them.
fn title(v: &Value) -> String {
    match v {
        Value::Array(a) => a.iter().map(text).collect::<Vec<_>>().join(" "),
        v => text(v).into_owned(),
    }
}

impl Chan {
    fn read(name: &str, v: &Value, rows: &[Obj], known_: &Known) -> Got<Chan> {
        let Some(raw) = v.as_object().cloned() else { return why(format!("an odd {name}")) };
        let field_ = match raw.get("field") {
            None => String::new(),
            Some(Value::String(s)) => s.clone(),
            Some(_) => return why("a repeated field"),
        };
        let agg = match raw.get("aggregate") {
            None | Some(Value::Null) => None,
            Some(Value::String(s)) => {
                known(s)?;
                Some(s.clone())
            }
            Some(_) => return why("the row a figure is most or least in (argmax, argmin)"),
        };
        if field_.is_empty() && agg.as_deref() != Some("count") {
            return why(format!("{name} without a field"));
        }
        let unit = raw.get("timeUnit").filter(|u| !u.is_null()).map(|u| Unit::read(u, known_.zone)).transpose()?;
        let scale = raw.get("scale").and_then(|s| s.get("type")).and_then(Value::as_str).unwrap_or("");
        let bin = raw.get("bin").filter(|b| **b != Value::Bool(false) && !b.is_null());
        let kind = match raw.get("type").and_then(Value::as_str).unwrap_or("") {
            "quantitative" => Kind::Quantity,
            "temporal" => Kind::Time,
            "ordinal" => Kind::Ordinal,
            "nominal" => Kind::Nominal,
            "geojson" => return why("a map"),
            // what Vega-Lite takes one without a type for
            _ if raw.get("sort").is_some_and(Value::is_array) => Kind::Ordinal,
            _ if unit.is_some() || matches!(scale, "time" | "utc") => Kind::Time,
            _ if bin.is_some() || agg.is_some() || !matches!(scale, "" | "ordinal" | "point" | "band") => Kind::Quantity,
            _ => Kind::Nominal,
        };
        if !field_.is_empty() && !has(rows, &field_) {
            return wrong(if matches!(kind, Kind::Quantity | Kind::Time) { format!("Infinite extent for field \"{field_}\": [Infinity, -Infinity]{}", known_.list()) } else { format!("no row has the field \"{field_}\"{}", known_.list()) });
        }
        if !matches!(scale, "" | "linear" | "time" | "utc" | "ordinal" | "point" | "band") {
            return why(format!("a {scale} scale"));
        }
        let bin = match bin {
            None => Binned::No,
            Some(Value::String(_)) => Binned::Done(None),
            Some(b) if b.get("binned") == Some(&Value::Bool(true)) => Binned::Done(None),
            Some(b) => Binned::By(Bins::read(b, &rows.iter().filter_map(|r| number(&field(r, &field_))).collect::<Vec<_>>())?),
        };
        Ok(Chan { field: field_, agg, unit, bin, kind, raw })
    }

    /// It measures: a length along its axis, not a place on it.
    fn measures(&self) -> bool {
        self.kind == Kind::Quantity && self.bin == Binned::No && self.unit.is_none()
    }

    /// Its places are to scale: figures or moments, not names.
    fn scaled(&self) -> bool {
        matches!(self.kind, Kind::Quantity | Kind::Time)
    }

    /// Where a row is on it.
    fn place(&self, r: &Obj, zone: &TimeZone) -> Value {
        let v = field(r, &self.field);
        if let Some(u) = &self.unit {
            return u.start(&v).map_or(Value::Null, num);
        }
        if let Binned::By(b) = &self.bin {
            return number(&v).and_then(|n| b.of(n)).map_or(Value::Null, |k| num(b.edge(k)));
        }
        match self.kind {
            Kind::Time => moment(&v, zone).map_or(Value::Null, |t| t.as_millisecond().into()),
            Kind::Quantity => number(&v).map_or(Value::Null, num),
            _ => v,
        }
    }

    fn axis(&self) -> Option<&Value> {
        self.raw.get("axis").or_else(|| self.raw.get("legend"))
    }

    fn no_axis(&self) -> bool {
        self.raw.get("axis") == Some(&Value::Null)
    }

    /// The title it's given; none when it isn't.
    fn title(&self) -> Option<String> {
        self.raw.get("title").or_else(|| self.axis()?.get("title")).map(title)
    }

    /// Its title, or the one Vega-Lite makes.
    fn name(&self) -> String {
        self.title().filter(|t| !t.is_empty()).unwrap_or_else(|| match self.agg.as_deref() {
            Some("count") => "Count of Records".into(),
            Some(a) => format!("{}{} of {}", a[..1].to_uppercase(), &a[1..], self.field),
            None => self.field.clone(),
        })
    }

    fn format(&self) -> &str {
        self.axis().and_then(|a| a.get("format")).or_else(|| self.raw.get("format")).and_then(Value::as_str).unwrap_or("")
    }

    fn label_expr(&self) -> Got<Option<Expr>> {
        self.axis().and_then(|a| a.get("labelExpr")).map(|e| Expr::read(&text(e)).or_else(why)).transpose()
    }

    fn descends(&self) -> bool {
        self.raw.get("sort").and_then(Value::as_str) == Some("descending")
    }
}

/// A place on the axis, a series and a figure.
struct Rec {
    at: Value,
    of: Value,
    n: Option<f64>,
    /// The row it's from, or the group's own fields.
    row: Obj,
}

/// Each place with its figure: the rows', or their groups' when the figure's worked out of several.
fn recs(rows: &[Obj], at: Option<&Chan>, n: &Chan, of: Option<&Chan>, zone: &TimeZone) -> Got<Vec<Rec>> {
    if at.is_some_and(|c| c.agg.is_some()) || of.is_some_and(|c| c.agg.is_some()) {
        return why("a figure worked out on both axes");
    }
    let place = |c: Option<&Chan>, r: &Obj| c.map_or(Value::Null, |c| c.place(r, zone));
    let all = rows.iter().map(|r| Rec { at: place(at, r), of: place(of, r), n: number(&field(r, &n.field)), row: r.clone() });
    // a place that isn't a figure or a moment isn't on a scale of them
    let all = all.filter(|r| at.is_none_or(|c| !c.scaled() || !r.at.is_null()));
    let Some(op) = &n.agg else { return Ok(all.collect()) };
    Ok(grouped(all, |r| format!("{}\u{1f}{}", key(&r.at), key(&r.of)))
        .into_iter()
        .map(|g| {
            let v = aggregate(op, &g.iter().map(|r| field(&r.row, &n.field)).collect::<Vec<_>>());
            let mut row = Obj::new();
            for (c, v) in [(at, &g[0].at), (of, &g[0].of)] {
                if let Some(c) = c {
                    row.insert(c.field.clone(), if c.scaled() { v.clone() } else { field(&g[0].row, &c.field) });
                }
            }
            row.insert(if op == "count" { "__count".into() } else { format!("{op}_{}", n.field) }, v.clone());
            Rec { at: g[0].at.clone(), of: g[0].of.clone(), n: number(&v), row }
        })
        .collect())
}

/// A channel's own values, each once, in the order its axis or legend has them.
fn ordered<'a>(c: &Chan, recs: &'a [Rec], pick: fn(&'a Rec) -> &'a Value, sums: bool) -> Got<Vec<Value>> {
    let groups = grouped(recs.iter(), |r| key(pick(r)));
    let mut all: Vec<Value> = groups.iter().map(|g| pick(g[0]).clone()).collect();
    let sort = c.raw.get("sort");
    if c.scaled() {
        all.sort_by(order);
        if c.descends() {
            all.reverse();
        }
        return Ok(all);
    }
    let by_figure = |op: &str, of: &dyn Fn(&Rec) -> Value, down: bool| {
        let mut with: Vec<(Value, Value)> = groups.iter().map(|g| (aggregate(op, &g.iter().map(|r| of(r)).collect::<Vec<_>>()), pick(g[0]).clone())).collect();
        with.sort_by(|a, b| order(&a.1, &b.1));
        with.sort_by(|a, b| if down { order(&b.0, &a.0) } else { order(&a.0, &b.0) });
        with.into_iter().map(|(_, v)| v).collect::<Vec<_>>()
    };
    let figure = |r: &Rec| r.n.map_or(Value::Null, num);
    let op = if sums { "sum" } else { "min" };
    match sort {
        Some(Value::Null) => {}
        // what isn't named comes after, as the data has it
        Some(Value::Array(first)) => {
            let at = |v: &Value| first.iter().position(|f| key(f) == key(v) || text(f) == text(v)).unwrap_or(first.len());
            all.sort_by_key(at);
        }
        Some(Value::String(s)) if !matches!(s.as_str(), "ascending" | "descending") => {
            let (down, by) = s.strip_prefix('-').map_or((false, s.as_str()), |b| (true, b));
            if !matches!(by, "x" | "y" | "theta") {
                return why(format!("an order by {by:?}"));
            }
            all = by_figure(op, &figure, down);
        }
        Some(Value::Object(o)) => {
            let down = str(o, "order") == "descending";
            if let Some(e) = o.get("encoding").and_then(Value::as_str) {
                if !matches!(e, "x" | "y" | "theta") {
                    return why(format!("an order by {e:?}"));
                }
                all = by_figure(op, &figure, down);
            } else if let Some(f) = o.get("field").and_then(Value::as_str) {
                let op = o.get("op").and_then(Value::as_str).unwrap_or(op);
                known(op)?;
                // a group keeps its figure and its own fields: another's is gone
                let there = recs.iter().any(|r| r.row.contains_key(f));
                if there {
                    all = by_figure(op, &|r| field(&r.row, f), down);
                } else if recs.iter().any(|r| r.row.contains_key(&format!("{op}_{f}"))) {
                    all = by_figure("sum", &figure, down);
                } else {
                    return why("an order by a field that isn't drawn");
                }
            } else if str(o, "op") == "count" {
                all = by_figure("count", &figure, down);
            }
        }
        _ => {
            all.sort_by(order);
            if c.descends() {
                all.reverse();
            }
        }
    }
    if let Some(d) = c.raw.get("scale").and_then(|s| s.get("domain")).and_then(Value::as_array) {
        let kept: Vec<Value> = d.to_vec();
        let rest: Vec<Value> = all.into_iter().filter(|v| !kept.iter().any(|k| text(k) == text(v))).collect();
        if !rest.is_empty() {
            return why("a scale that leaves out some of the data");
        }
        all = kept;
    }
    if c.raw.get("scale").and_then(|s| s.get("reverse")) == Some(&Value::Bool(true)) {
        all.reverse();
    }
    Ok(all)
}

/// The unit moments are at the start of, when they all are.
fn inferred(all: &[Value], zone: &TimeZone) -> Option<Unit> {
    let z: Vec<_> = all.iter().filter_map(|v| Some(Timestamp::from_millisecond(v.as_f64()? as i64).ok()?.to_zoned(zone.clone()))).collect();
    if z.iter().any(|z| z.hour() + z.minute() + z.second() != 0) {
        return None;
    }
    let name = if z.len() < 2 || z.iter().any(|z| z.day() != 1) {
        "yearmonthdate"
    } else if z.iter().any(|z| z.month() != 1) {
        "yearmonth"
    } else {
        "year"
    };
    Some(Unit { name: name.into(), zone: zone.clone() })
}

/// An axis's places as words.
fn labels(c: &Chan, all: &[Value], ends: &dyn Fn(&Value) -> Option<Value>, zone: &TimeZone) -> Got<Vec<String>> {
    let f = c.format();
    let zoned = |v: &Value, zone: &TimeZone| Some(Timestamp::from_millisecond(v.as_f64()? as i64).ok()?.to_zoned(zone.clone()));
    let figure = |v: &Value| v.as_f64().filter(|_| !f.is_empty()).and_then(|n| words::number(n, f)).unwrap_or_else(|| text(v).into_owned());
    let mut out: Vec<String> = if c.kind == Kind::Time || c.unit.is_some() {
        let unit = c.unit.clone().or_else(|| inferred(all, zone));
        let in_zone = unit.as_ref().map_or(zone, |u| &u.zone);
        let z: Vec<_> = all.iter().map(|v| zoned(v, in_zone)).collect();
        let same = |f: &dyn Fn(&jiff::Zoned) -> i64| z.iter().flatten().map(f).collect::<std::collections::HashSet<_>>().len() <= 1;
        let one_year = same(&|z| z.year().into());
        z.iter()
            .map(|z| {
                let Some(z) = z else { return String::new() };
                if !f.is_empty()
                    && let Some(w) = words::time(z, f)
                {
                    return w;
                }
                match &unit {
                    Some(u) if one_year && all.len() > 1 && u.name == "yearmonth" => words::time(z, "%b"),
                    Some(u) if one_year && all.len() > 1 && matches!(u.name.as_str(), "yearmonthdate" | "yearweek") => words::time(z, "%b %-d"),
                    Some(u) => Some(u.words(z)),
                    None if same(&|z| z.date().to_string().replace('-', "").parse().unwrap_or(0)) => words::time(z, "%-I:%M %p"),
                    None => words::time(z, "%b %-d, %-I:%M %p"),
                }
                .unwrap_or_default()
            })
            .collect()
    } else {
        all.iter()
            .map(|v| match ends(v) {
                Some(end) => format!("{}\u{2013}{}", figure(v), figure(&end)),
                None if v.is_null() => "null".into(),
                None if v.is_number() => figure(v),
                None => text(v).into_owned(),
            })
            .collect()
    };
    if let Some(e) = c.label_expr()? {
        for (l, v) in out.iter_mut().zip(all) {
            let datum = Obj::from_iter([("value".to_string(), v.clone()), ("label".to_string(), l.as_str().into())]);
            *l = text(&e.of(&datum, zone)).into_owned();
        }
    }
    Ok(out)
}

/// How a measure's figures read, by its axis's format: what goes before and after each, and Jot's `fmt:`.
fn figures(c: &Chan, shown: &mut Shown, zone: &TimeZone) -> Got<()> {
    if let Some((before, fmt)) = words::jots(c.format()).filter(|_| !c.format().is_empty()) {
        (shown.prefix, shown.fmt) = (before.into(), fmt);
    }
    let Some(e) = c.label_expr()? else { return Ok(()) };
    // words around the figure, when that's all it adds
    let said = |n: i64| text(&e.of(&Obj::from_iter([("value".to_string(), n.into()), ("label".to_string(), n.to_string().into())]), zone)).into_owned();
    match (said(7).split_once('7'), said(3).split_once('3')) {
        (Some(a), Some(b)) if a == b => (shown.prefix, shown.suffix) = (a.0.into(), a.1.into()),
        _ => return why("an axis whose labels are worked out"),
    }
    Ok(())
}

/// The figures an axis is written to be marked at.
fn marks(c: &Chan) -> Vec<f64> {
    c.axis().and_then(|a| a.get("values")).and_then(Value::as_array).map(|a| a.iter().filter_map(Value::as_f64).collect()).unwrap_or_default()
}

/// What a measure's scale is held to: the top it's given. `zero`: it's drawn from nothing up.
fn top(c: &Chan, least: f64, most: f64, zero: bool) -> Got<Option<f64>> {
    let Some(s) = c.raw.get("scale") else { return if c.descends() { why("an axis upside down") } else { Ok(None) } };
    if s.is_null() {
        return why("figures without a scale");
    }
    if c.descends() || s.get("reverse") == Some(&Value::Bool(true)) {
        return why("an axis upside down");
    }
    let mut ends = [s.get("domainMin"), s.get("domainMax")];
    let mut holds = true;
    match s.get("domain") {
        None => {}
        Some(Value::Array(a)) if a.len() == 2 => ends = [a.first(), a.last()],
        Some(d) if d.get("unionWith").is_some() => {
            holds = false;
            ends = [d["unionWith"].get(0), d["unionWith"].get(1)];
        }
        Some(_) => return why("a scale that follows something else"),
    }
    let mut out = [None, None];
    for (e, out) in ends.into_iter().zip(&mut out) {
        if let Some(v) = e.filter(|v| !v.is_null()) {
            *out = Some(v.as_f64().map_or_else(|| why("a scale that follows something else"), Ok)?);
        }
    }
    let [lo, hi] = out;
    if holds && (lo.is_some_and(|lo| lo > least) || hi.is_some_and(|hi| hi < most)) {
        return why("a scale that cuts off some of the data");
    }
    if zero && lo.is_some_and(|lo| lo > 0.) {
        return why("bars from somewhere other than zero");
    }
    Ok(hi.filter(|hi| *hi > most))
}

/// How a mark is colored.
enum Color {
    None,
    /// One color.
    Ink(Option<String>),
    /// A name of its own in the legend (`{"datum": "Actual"}`).
    Named(String),
    By(Box<Chan>),
    /// One color for what passes a test, another for the rest.
    Test(Test),
}

fn color(l: &Layer, k: &Known) -> Got<Color> {
    let names = if l.mark == "line" { ["color", "stroke", "fill"] } else { ["color", "fill", "stroke"] };
    let own = || {
        let c = names.iter().find_map(|n| l.def.get(*n)).filter(|c| c.is_string());
        c.map_or(Color::None, |c| Color::Ink(hex(&text(c)).map(|c| c.to_string())))
    };
    let Some(v) = names.iter().find_map(|n| l.enc.get(*n)).filter(|v| !v.is_null()) else { return Ok(own()) };
    let mut v = v.clone();
    if let Some(c) = v.get("condition").cloned() {
        let c = match c {
            Value::Array(a) if a.len() == 1 => a[0].clone(),
            Value::Array(_) => return why("a color by several tests"),
            c => c,
        };
        if c.get("param").is_some() || c.get("selection").is_some() {
            // nothing's picked yet, and then everything is
            v = if c.get("field").is_some() || c.get("value").is_some() { c } else { v };
        } else if let Some(t) = c.get("test") {
            return if v.get("field").is_some() || c.get("field").is_some() { why("a color by a test and a field") } else { Ok(Color::Test(Test::read(t, k.zone)?)) };
        }
    }
    if let Some(n) = v.get("datum") {
        return Ok(Color::Named(text(n).into_owned()));
    }
    if v.get("field").is_none() && v.get("aggregate").is_none() {
        return Ok(v.get("value").map_or_else(own, |c| Color::Ink(hex(&text(c)).map(|c| c.to_string()))));
    }
    if v.get("scale") == Some(&Value::Null) {
        return why("colors that are in the data");
    }
    Ok(Color::By(Box::new(Chan::read("color", &v, &l.rows, k)?)))
}

/// The colors a series channel's scale gives its values.
fn inks(c: &Chan, all: &[Value]) -> Vec<Option<String>> {
    let scale = c.raw.get("scale");
    let get = |k: &str| scale.and_then(|s| s.get(k)).and_then(Value::as_array);
    let Some(range) = get("range") else { return vec![None; all.len()] };
    all.iter().enumerate().map(|(i, v)| get("domain").map_or(Some(i), |d| d.iter().position(|d| text(d) == text(v))).and_then(|i| range.get(i % range.len().max(1))).and_then(|c| hex(&text(c))).map(|c| c.to_string())).collect()
}

const PLACED: [&str; 7] = ["facet", "repeat", "concat", "hconcat", "vconcat", "spec", "projection"];

fn flatten(spec: &Obj, over: &Obj, rows: &[Obj], own: bool, top: bool, k: &Known, out: &mut Vec<Layer>) -> Got<()> {
    if PLACED.iter().any(|p| spec.contains_key(*p)) {
        return why("several charts side by side");
    }
    let mut own = own;
    let mut rows = rows.to_vec();
    if let Some(d) = spec.get("data").filter(|_| !top) {
        (rows, own) = (values(d, k.spec)?, true);
    }
    for t in spec.get("transform").and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default() {
        rows = transform(rows, t, k.zone)?;
        own |= !top;
    }
    for a in ["x", "y"] {
        if spec.get("resolve").and_then(|r| r.get("scale")?.get(a)) == Some(&"independent".into()) {
            return why("two scales on one axis");
        }
    }
    let mut enc = over.clone();
    for (ch, v) in spec.get("encoding").and_then(Value::as_object).into_iter().flatten() {
        if v.is_null() {
            enc.remove(ch);
            continue;
        }
        // a layer's own channel is over its parent's, property by property
        match (enc.get_mut(ch).and_then(Value::as_object_mut), v.as_object()) {
            (Some(a), Some(b)) if !b.contains_key("field") && !b.contains_key("value") && !b.contains_key("datum") && !b.contains_key("aggregate") => a.extend(b.clone()),
            _ => {
                enc.insert(ch.clone(), v.clone());
            }
        }
    }
    if ["facet", "row", "column"].iter().any(|c| enc.contains_key(*c)) {
        return why("several charts side by side");
    }
    if let Some(layers) = spec.get("layer").and_then(Value::as_array) {
        for l in layers {
            let Some(l) = l.as_object() else { return wrong("a layer that isn't an object") };
            flatten(l, &enc, &rows, own, false, k, out)?;
        }
        return Ok(());
    }
    let (mark, def) = match spec.get("mark") {
        Some(Value::String(m)) => (m.clone(), Obj::new()),
        Some(Value::Object(d)) => (str(d, "type").to_string(), d.clone()),
        _ => return wrong("Invalid specification. Make sure the specification includes at least one of the following properties: \"mark\", \"layer\", \"facet\", \"hconcat\", \"vconcat\", \"concat\", or \"repeat\"."),
    };
    if spec.contains_key("selection") {
        return why("a selection");
    }
    out.push(Layer { mark, def, enc, rows, own });
    Ok(())
}

/// A layer's channel, when it has one with a field.
fn chan(l: &Layer, name: &str, k: &Known) -> Got<Option<Chan>> {
    match l.enc.get(name) {
        None | Some(Value::Null) => Ok(None),
        Some(v) if v.get("field").is_none() && v.get("aggregate").is_none() => {
            if v.get("value").is_some() || v.get("datum").is_some() || v.get("condition").is_some() { why(format!("a fixed {name}")) } else { Ok(None) }
        }
        Some(v) => Chan::read(name, v, &l.rows, k).map(Some),
    }
}

/// What splits a chart into series: its color, or what else tells lines and points apart.
fn split(l: &Layer, k: &Known) -> Got<Option<Chan>> {
    let mut by = match color(l, k)? {
        Color::By(c) => Some(*c),
        _ => None,
    };
    for name in ["strokeDash", "shape", "detail"] {
        let Some(v) = l.enc.get(name).filter(|v| v.get("field").is_some()) else { continue };
        let c = Chan::read(name, v, &l.rows, k)?;
        if by.as_ref().is_some_and(|b| b.field != c.field) {
            return why(format!("series by two fields ({} and {})", by.unwrap().field, c.field));
        }
        by.get_or_insert(c);
    }
    for name in ["opacity", "fillOpacity", "strokeOpacity", "strokeWidth", "angle", "radius", "size"] {
        let figure = l.enc.get(name).is_some_and(|v| v.get("field").is_some() || v.get("aggregate").is_some());
        if figure && (name != "size" || !matches!(l.mark.as_str(), "point" | "circle" | "square")) {
            return why(format!("figures as {name}"));
        }
    }
    Ok(by)
}

/// The chart, drawn, before what every kind of it shares.
struct Drawn {
    chart: Chart,
    /// Which way its measure runs: a limit is across it, on this channel.
    along: &'static str,
    place: Option<Chan>,
    measure: Option<Chan>,
    /// Each label's place.
    all: Vec<Value>,
}

pub fn chart(spec: &Obj, zone: &TimeZone) -> Got<Mapped> {
    let rows = values(spec.get("data").unwrap_or(&Value::Null), spec)?;
    let fields: Vec<String> = rows.first().map(|r| r.keys().cloned().collect()).unwrap_or_default();
    let k = Known { fields: &fields, zone, spec };
    for p in spec.get("params").and_then(Value::as_array).into_iter().flatten() {
        if p.get("select").is_none() || p.get("value").is_some() || p.get("bind").is_some_and(|b| b != "scales") {
            return why("a parameter something else sets");
        }
    }
    let mut layers = vec![];
    flatten(spec, &Obj::new(), &rows, false, true, &k, &mut layers)?;
    let (mut mains, mut rules, mut said, mut dots) = (vec![], vec![], vec![], vec![]);
    let lines = layers.iter().any(|l| matches!(l.mark.as_str(), "line" | "area"));
    for l in layers {
        match l.mark.as_str() {
            "bar" | "line" | "area" | "arc" | "rect" => mains.push(l),
            "point" | "circle" | "square" if lines => dots.push(l),
            "point" | "circle" | "square" => mains.push(l),
            "rule" => rules.push(l),
            "text" => said.push(l),
            "" => return wrong("a mark without its type"),
            m => return why(format!("the mark {m:?}")),
        }
    }
    if mains.is_empty() {
        return why("lines or words with no chart under them");
    }
    if mains.iter().all(|l| l.rows.is_empty()) {
        return k.no_marks();
    }
    let mut d = match mains[0].mark.as_str() {
        "bar" if mains.len() == 1 => bars(&mains[0], &k)?,
        "arc" if mains.len() == 1 => donut(&mains[0], &k)?,
        "rect" if mains.len() == 1 => days(&mains[0], &k)?,
        "point" | "circle" | "square" if mains.len() == 1 => points(&mains[0], &k)?,
        "line" | "area" if mains.iter().all(|l| matches!(l.mark.as_str(), "line" | "area")) => trend(&mains, &k)?,
        _ => return why(format!("a {} over a {}", mains[1].mark, mains[0].mark)),
    };
    let mut shown = Shown::default();
    if let Some(m) = &d.measure {
        figures(m, &mut shown, zone)?;
    }
    for l in &dots {
        lit(l, &d, &mains[0], &k, &mut shown)?;
    }
    for l in &said {
        label(l, &d, &mains[0], &k, &mut shown)?;
    }
    for l in &rules {
        if shown.limit.is_some() {
            return why("more than one line across");
        }
        shown.limit = Some(limit(l, &d, &k)?);
    }
    if matches!(d.chart, Chart::Donut { .. } | Chart::Days { .. } | Chart::Histogram { .. }) && shown.limit.is_some() {
        return why("a line across a chart that takes none");
    }
    let words = |c: &Option<Chan>| c.as_ref().and_then(Chan::title).unwrap_or_default();
    let (mut x, mut y) = (words(&d.place), words(&d.measure));
    if d.along == "x" {
        (x, y) = (y, x);
    }
    match &mut d.chart {
        // both ends bare, and nothing said: a small line
        Chart::Lines { series, filled, stacked: false, shown: s, .. } if series.len() == 1 && shown.limit.is_none() && shown.lit.is_none() && !shown.figures && [&d.place, &d.measure].iter().all(|c| c.as_ref().is_some_and(Chan::no_axis)) && s.max.is_none() => {
            let s = series.remove(0);
            d.chart = Chart::Spark { values: s.values, ink: s.ink, filled: *filled };
        }
        Chart::Bars { shown: s, .. } | Chart::Lines { shown: s, .. } | Chart::Donut { shown: s, .. } | Chart::Points { shown: s, .. } | Chart::Histogram { shown: s, .. } | Chart::Days { shown: s, .. } => {
            let own = std::mem::take(s);
            *s = Shown { max: own.max, marks: own.marks, lit: own.lit.or(shown.lit), fmt: if own.fmt.is_empty() { shown.fmt } else { own.fmt }, ..shown };
        }
        _ => {}
    }
    let (said, under) = match spec.get("title") {
        Some(t @ Value::Object(_)) => (t.get("text").map(title).unwrap_or_default(), t.get("subtitle").map(title).unwrap_or_default()),
        Some(t) => (title(t), String::new()),
        None => Default::default(),
    };
    Ok(Mapped { chart: d.chart, title: said, subtitle: under, x, y })
}

/// The places of an axis to scale, none left out: a day with nothing is a gap, not a day that never was.
fn filled(c: &Chan, all: Vec<Value>, zone: &TimeZone) -> Got<Vec<Value>> {
    let down = c.descends();
    let mut n: Vec<f64> = all.iter().filter_map(Value::as_f64).collect();
    n.sort_by(f64::total_cmp);
    if n.len() < 2 {
        return Ok(all);
    }
    let (first, last) = (n[0], n[n.len() - 1]);
    let mut out = vec![];
    let unit = c.unit.clone().or_else(|| if c.kind == Kind::Time { inferred(&all, zone) } else { None });
    if let Binned::By(b) = &c.bin {
        out = (0..b.count).map(|i| b.edge(i)).collect();
    } else if unit.as_ref().is_some_and(|u| u.next(first).is_some()) {
        let unit = unit.unwrap();
        let mut at = first;
        while at <= last {
            out.push(at);
            if out.len() > FILL.max(n.len()) {
                return why("bars far apart in time");
            }
            at = unit.next(at).unwrap_or(f64::INFINITY);
        }
    } else if unit.is_some() {
        // months of any year and the like: only what there is
        return Ok(all);
    } else {
        let step = n.windows(2).map(|w| w[1] - w[0]).fold(f64::INFINITY, f64::min);
        let count = (last - first) / step;
        if count > FILL as f64 || n.iter().any(|v| ((v - first) / step - ((v - first) / step).round()).abs() > 1e-6) {
            return why("bars at uneven places on a scale");
        }
        // the figures themselves where there are some, so a float's error doesn't lose them
        for i in 0..=count.round() as usize {
            let v = first + step * i as f64;
            out.push(n.iter().copied().find(|o| (o - v).abs() < step * 1e-3).unwrap_or(v));
        }
    }
    // a unit's days may start at another hour than the rows' own: what there is stays
    if n.iter().any(|v| !out.contains(v)) {
        return Ok(all);
    }
    if down {
        out.reverse();
    }
    Ok(out.into_iter().map(num).collect())
}

/// Whether series are set on one another, and as shares of each label's whole.
fn stack(m: &Chan, by_default: bool) -> Got<(bool, bool)> {
    Ok(match m.raw.get("stack") {
        None => (by_default, false),
        Some(Value::Null | Value::Bool(false)) => (false, false),
        Some(Value::Bool(true)) => (true, false),
        Some(v) => match v.as_str() {
            Some("zero") => (true, false),
            Some("normalize") => (true, true),
            _ => return why("a stack round its middle"),
        },
    })
}

/// Each series' figure for each label.
#[derive(Clone, Copy, PartialEq)]
enum Twice {
    /// Two figures for one label are set on one another.
    Sum,
    /// Bars over one another: the longest is what shows.
    Most,
    /// A line can't be in two places at once.
    No,
}

fn table(recs: &[Rec], all: &[Value], of: &[Value], twice: Twice) -> Got<Vec<Vec<Option<f64>>>> {
    let index = |v: &[Value]| v.iter().enumerate().map(|(i, v)| (key(v), i)).collect::<std::collections::HashMap<_, _>>();
    let (at, series) = (index(all), index(of));
    let mut out = vec![vec![None; all.len()]; of.len()];
    for r in recs {
        let (Some(i), Some(s), Some(n)) = (at.get(&key(&r.at)), series.get(&key(&r.of)), r.n) else { continue };
        let slot: &mut Option<f64> = &mut out[*s][*i];
        *slot = Some(match (*slot, twice) {
            (None, _) => n,
            (Some(a), Twice::Sum) => a + n,
            (Some(a), Twice::Most) => if n.abs() > a.abs() { n } else { a },
            (Some(a), Twice::No) if a == n => a,
            (Some(_), Twice::No) => return why("a line with two figures at one place"),
        });
    }
    Ok(out)
}

fn shares(t: &mut [Vec<Option<f64>>]) {
    for i in 0..t.first().map_or(0, Vec::len) {
        let whole: f64 = t.iter().filter_map(|s| s[i]).sum();
        for s in t.iter_mut() {
            s[i] = s[i].filter(|_| whole != 0.).map(|v| v / whole);
        }
    }
}

/// The least and most a table reaches, stacked or not.
fn reach(t: &[Vec<Option<f64>>], stacked: bool) -> (f64, f64) {
    let mut out = (f64::INFINITY, f64::NEG_INFINITY);
    let mut see = |v: f64| out = (out.0.min(v), out.1.max(v));
    for i in 0..t.first().map_or(0, Vec::len) {
        let here = || t.iter().filter_map(move |s| s[i]);
        if stacked {
            see(here().filter(|v| *v > 0.).sum());
            see(here().filter(|v| *v < 0.).sum());
        } else {
            here().for_each(&mut see);
        }
    }
    out
}

fn names(c: &Chan, of: &[Value], k: &Known) -> Got<Vec<String>> {
    labels(c, of, &|_| None, k.zone)
}

/// What a bar or an area reaches back to: the axis, unless it's a range.
fn from_zero(l: &Layer, end: &str) -> Got<()> {
    match l.enc.get(end) {
        None => Ok(()),
        Some(v) if v.get("datum").and_then(Value::as_f64) == Some(0.) => Ok(()),
        _ => why("marks from one figure to another"),
    }
}

fn bars(l: &Layer, k: &Known) -> Got<Drawn> {
    let (x, y) = (chan(l, "x", k)?, chan(l, "y", k)?);
    let m = |c: &Option<Chan>| c.as_ref().is_some_and(Chan::measures);
    let across = match (m(&x), m(&y)) {
        (true, false) => true,
        (false, true) => false,
        (true, true) => {
            let worked = |c: &Option<Chan>| c.as_ref().is_some_and(|c| c.agg.is_some());
            str(&l.def, "orient") == "horizontal" || (worked(&x) && !worked(&y))
        }
        (false, false) => return why("bars without a measure"),
    };
    let (mut place, measure) = if across { (y, x.unwrap()) } else { (x, y.unwrap()) };
    let (end, far) = if across { ("y2", "x2") } else { ("x2", "y2") };
    from_zero(l, far)?;
    if let Some(v) = l.enc.get(end) {
        match place.as_mut().map(|p| &mut p.bin) {
            Some(b @ Binned::Done(_)) => *b = Binned::Done(v.get("field").and_then(Value::as_str).map(str::to_string)),
            // a bar from one figure to the next is a bin, said or not
            Some(b @ Binned::No) if v.get("field").is_some() => *b = Binned::Done(Some(str(v.as_object().unwrap(), "field").to_string())),
            _ => return why("marks from one figure to another"),
        }
    }
    let mut by = split(l, k)?;
    let side = chan(l, if across { "yOffset" } else { "xOffset" }, k)?;
    if let Some(s) = &side {
        if by.as_ref().is_some_and(|b| b.field != s.field) {
            return why("bars side by side and stacked at once");
        }
        by.get_or_insert(s.clone());
    }
    // a color for each label says nothing its label doesn't
    if by.as_ref().is_some_and(|b| place.as_ref().is_some_and(|p| p.field == b.field && p.unit == b.unit) || (*b == measure || b.field == measure.field) && b.kind == Kind::Quantity) {
        by = None;
    }
    if by.as_ref().is_some_and(|b| b.kind == Kind::Quantity && b.bin == Binned::No) {
        return why("a figure as color");
    }
    let rows = recs(&l.rows, place.as_ref(), &measure, by.as_ref(), k.zone)?;
    if rows.iter().all(|r| r.n.is_none()) {
        return k.no_marks();
    }
    let hue = color(l, k)?;
    let (stacked, share) = stack(&measure, side.is_none())?;
    let mut all = place.as_ref().map_or(Ok(vec![Value::Null]), |p| ordered(p, &rows, |r| &r.at, stacked))?;
    // how raw figures spread, as the host counts them
    if let (Some(p), false, None, Some("count"), Color::None | Color::Ink(_)) = (&place, across, &by, measure.agg.as_deref(), &hue)
        && let Binned::By(b) = &p.bin
        && b.loose
        && p.scaled()
        && !p.descends()
    {
        let values: Vec<f64> = l.rows.iter().filter_map(|r| number(&field(r, &p.field))).collect();
        let most = rows.iter().filter_map(|r| r.n).fold(0., f64::max);
        let shown = Shown { max: top(&measure, 0., most, true)?, marks: marks(&measure), ..Shown::default() };
        return Ok(Drawn { chart: Chart::Histogram { values, bins: Some(b.count as u32), shown }, along: "y", place, measure: Some(measure), all });
    }
    let mut ends: Vec<(Value, Value)> = vec![];
    if let Some(p) = &place {
        if p.scaled() && !matches!(p.bin, Binned::Done(_)) {
            all = filled(p, all, k.zone)?;
        }
        match &p.bin {
            Binned::By(b) => ends = (0..b.count).map(|i| (num(b.edge(i)), num(b.edge(i + 1)))).collect(),
            Binned::Done(Some(e)) => {
                ends = l.rows.iter().map(|r| (p.place(r, k.zone), field(r, e))).collect();
                let wide = |e: &(Value, Value)| Some(number(&e.1)? - number(&e.0)?);
                let first = ends.first().and_then(wide);
                if ends.iter().any(|e| wide(e).zip(first).is_none_or(|(a, b)| (a - b).abs() > b.abs() * 1e-6)) {
                    return why("bars of more than one width");
                }
            }
            _ => {}
        }
    }
    let of = by.as_ref().map_or(Ok(vec![Value::Null]), |b| ordered(b, &rows, |r| &r.of, true))?;
    let mut t = table(&rows, &all, &of, if by.is_some() { Twice::Sum } else { Twice::Most })?;
    // several figures for one label with nothing to tell them apart are still set on one another, summed or not
    let over = by.is_some() && !stacked && side.is_none() && (0..all.len()).any(|i| t.iter().filter(|s| s[i].is_some()).count() > 1);
    if over {
        return why("bars over one another");
    }
    let stacked = by.is_some() && side.is_none();
    if share {
        shares(&mut t);
    }
    if !stacked && of.len() > SERIES {
        return why(format!("{} series side by side", of.len()));
    }
    let (least, most) = reach(&t, stacked);
    let lit = match &hue {
        Color::Test(test) => tested(test, &rows, &all, k)?,
        _ => None,
    };
    let shown = Shown { max: if share { Some(1.) } else { top(&measure, least, most, true)? }, marks: marks(&measure), fmt: if share { "pct".into() } else { String::new() }, lit, ..Shown::default() };
    let (called, ink) = match &by {
        Some(b) => (names(b, &of, k)?, inks(b, &of)),
        None => (vec![measure.name()], vec![if let Color::Ink(i) = hue { i } else { None }]),
    };
    let labels = place.as_ref().map_or(Ok(vec![String::new()]), |p| labels(p, &all, &|v| ends.iter().find(|e| key(&e.0) == key(v)).map(|e| e.1.clone()), k.zone))?;
    let series = called.into_iter().zip(ink).zip(t).map(|((name, ink), values)| Series { name, values, ink }).collect();
    Ok(Drawn { chart: Chart::Bars { labels, series, stacked, horizontal: across, shown }, along: if across { "x" } else { "y" }, place, measure: Some(measure), all })
}

/// The one label whose figures pass a test: it's lit. More than one can't be.
fn tested(test: &Test, recs: &[Rec], all: &[Value], k: &Known) -> Got<Option<usize>> {
    let hits: Vec<usize> = (0..all.len()).filter(|i| recs.iter().any(|r| key(&r.at) == key(&all[*i]) && test.of(&r.row, k.zone))).collect();
    match hits[..] {
        [] => Ok(None),
        [i] => Ok(Some(i)),
        _ if hits.len() == all.len() - 1 && all.len() > 2 => Ok((0..all.len()).find(|i| !hits.contains(i))),
        _ => why("a color by a test"),
    }
}

fn trend(mains: &[Layer], k: &Known) -> Got<Drawn> {
    let mut place: Option<Chan> = None;
    let mut measure: Option<Chan> = None;
    let mut rows: Vec<Rec> = vec![];
    let mut of: Vec<Value> = vec![];
    let (mut called, mut ink) = (vec![], vec![]);
    let (mut area, mut stacked, mut share) = (false, false, false);
    let mut seen: Vec<(Chan, Chan, Option<Chan>)> = vec![];
    for l in mains {
        let step = str(&l.def, "interpolate");
        if step.starts_with("step") {
            return why("a stepped line");
        }
        from_zero(l, "x2")?;
        from_zero(l, "y2")?;
        let (Some(x), Some(y)) = (chan(l, "x", k)?, chan(l, "y", k)?) else { return why("a line without both axes") };
        if !y.measures() || (x.agg.is_some() && x.measures()) {
            return why(if x.measures() { "a line that runs down" } else { "a line without a measure" });
        }
        if let Some(o) = l.enc.get("order").and_then(|o| o.get("field"))
            && *o != x.field.as_str()
        {
            return why("a line that turns back");
        }
        let by = split(l, k)?.filter(|b| b.field != x.field);
        if by.as_ref().is_some_and(|b| b.kind == Kind::Quantity && b.bin == Binned::No && l.enc.get("color").is_some_and(|c| c.get("field").is_some())) && by.as_ref().is_some_and(|b| b.raw.contains_key("type")) {
            return why("a figure as color");
        }
        let filled = l.mark == "area";
        let hue = color(l, k)?;
        // an area with its line over it is one
        if seen.iter().any(|(a, b, c)| *a == x && *b == y && *c == by) && !l.own {
            area |= filled;
            continue;
        }
        if !seen.is_empty() {
            if by.is_some() || seen.iter().any(|s| s.2.is_some()) {
                return why("lines by a field over other lines");
            }
            if filled != area {
                return why("a line over an area of something else");
            }
            if seen[0].0 != x {
                return why("lines along two axes");
            }
        }
        if matches!(hue, Color::Test(_)) {
            return why("a color by a test");
        }
        let mut own = recs(&l.rows, Some(&x), &y, by.as_ref(), k.zone)?;
        if own.iter().all(|r| r.n.is_none()) {
            return k.no_marks();
        }
        area |= filled;
        if let Some(b) = &by {
            of = ordered(b, &own, |r| &r.of, true)?;
            (called, ink) = (names(b, &of, k)?, inks(b, &of));
            (stacked, share) = stack(&y, filled)?;
            if !filled && stacked {
                return why("lines set on one another");
            }
        } else {
            let name = if let Color::Named(n) = &hue { n.clone() } else { y.name() };
            let id = Value::from(of.len());
            own.iter_mut().for_each(|r| r.of = id.clone());
            of.push(id);
            called.push(name);
            ink.push(if let Color::Ink(i) = hue { i } else { None });
        }
        rows.extend(own);
        if let Some(m) = &mut measure {
            // the first scale that's given is the chart's
            if !m.raw.contains_key("scale")
                && let Some(s) = y.raw.get("scale")
            {
                m.raw.insert("scale".into(), s.clone());
            }
        } else {
            (place, measure) = (Some(x.clone()), Some(y.clone()));
        }
        seen.push((x, y, by));
    }
    let (place, measure) = (place.unwrap(), measure.unwrap());
    // several figures under one title are the axis's; each is told by its field
    if seen.len() > 1 && called.iter().all(|n| *n == called[0]) {
        called = seen.iter().map(|s| s.1.field.clone()).collect();
    }
    if place.descends() && place.scaled() || place.raw.get("scale").is_some_and(|s| place.scaled() && (s.get("reverse") == Some(&Value::Bool(true)))) {
        return why("an axis that runs backwards");
    }
    let all = ordered(&place, &rows, |r| &r.at, stacked)?;
    let mut t = table(&rows, &all, &of, if stacked { Twice::Sum } else { Twice::No })?;
    if !stacked && of.len() > SERIES {
        return why(format!("{} lines", of.len()));
    }
    // a gap where a series has no row is Vega's straight line across, and the host's break
    if !stacked && of.len() > 1 {
        let there: std::collections::HashSet<(String, String)> = rows.iter().map(|r| (key(&r.of), key(&r.at))).collect();
        for s in &of {
            let has: Vec<bool> = all.iter().map(|a| there.contains(&(key(s), key(a)))).collect();
            let (a, b) = (has.iter().position(|h| *h).unwrap_or(0), has.iter().rposition(|h| *h).unwrap_or(0));
            if has[a..=b].contains(&false) {
                return why("lines with points at different places");
            }
        }
    }
    if share {
        shares(&mut t);
    }
    let (least, most) = reach(&t, stacked);
    let shown = Shown { max: if share { Some(1.) } else { top(&measure, least, most, area)? }, marks: marks(&measure), fmt: if share { "pct".into() } else { String::new() }, ..Shown::default() };
    let at: Vec<f64> = if place.scaled() { all.iter().filter_map(Value::as_f64).collect() } else { vec![] };
    let labels = labels(&place, &all, &|_| None, k.zone)?;
    let ticks = place.no_axis().then(|| vec![String::new(); labels.len()]);
    let series = called.into_iter().zip(ink).zip(t).map(|((name, ink), values)| Series { name, values, ink }).collect();
    Ok(Drawn { chart: Chart::Lines { labels, at, ticks, series, filled: area, stacked, shown }, along: "y", place: Some(place), measure: Some(measure), all })
}

fn points(l: &Layer, k: &Known) -> Got<Drawn> {
    let (Some(x), Some(y)) = (chan(l, "x", k)?, chan(l, "y", k)?) else { return why("points along one axis") };
    if x.kind == Kind::Time || y.kind == Kind::Time {
        return why("points over time");
    }
    if !x.measures() || !y.measures() {
        return why("points by a name or a bin");
    }
    if x.agg.is_some() || y.agg.is_some() {
        return why("points worked out of several rows");
    }
    if x.descends() || y.descends() {
        return why("an axis upside down");
    }
    let by = split(l, k)?;
    if by.as_ref().is_some_and(|b| b.measures()) {
        return why("a figure as color");
    }
    let hue = color(l, k)?;
    let size = chan(l, "size", k).or_else(|e| if l.enc["size"].get("field").is_none() { Ok(None) } else { Err(e) })?;
    let rows = recs(&l.rows, Some(&x), &y, by.as_ref(), k.zone)?;
    let of = by.as_ref().map_or(Ok(vec![Value::Null]), |b| ordered(b, &rows, |r| &r.of, true))?;
    if of.len() > POINT_SERIES {
        return why(format!("{} series of points", of.len()));
    }
    let largest = size.as_ref().map_or(0., |s| rows.iter().filter_map(|r| number(&field(&r.row, &s.field))).fold(0., f64::max));
    // from half the standard dot's area to nine times it
    let area = |r: &Rec| size.as_ref().filter(|_| largest > 0.).map_or(1., |s| (number(&field(&r.row, &s.field)).unwrap_or(0.).max(0.) / largest * 8.5 + 0.5) as f32);
    let called = by.as_ref().map_or(Ok(vec![y.name()]), |b| names(b, &of, k))?;
    let mut lit = None;
    let series: Vec<Points> = called
        .into_iter()
        .zip(&of)
        .map(|(name, s)| {
            let own: Vec<(&Rec, f64, f64)> = rows.iter().filter(|r| key(&r.of) == key(s)).filter_map(|r| Some((r, r.at.as_f64()?, r.n?))).collect();
            if let Color::Test(t) = &hue {
                let hits: Vec<usize> = own.iter().enumerate().filter(|(_, o)| t.of(&o.0.row, k.zone)).map(|(i, _)| i).collect();
                lit = Some(hits);
            }
            Points { name, points: own.into_iter().map(|(r, x, y)| (x, y, area(r))).collect() }
        })
        .collect();
    let lit = match lit.as_deref() {
        None | Some([]) => None,
        Some([i]) => Some(*i),
        _ => return why("a color by a test"),
    };
    let all: Vec<&(f64, f64, f32)> = series.iter().flat_map(|s| &s.points).collect();
    if all.is_empty() {
        return k.no_marks();
    }
    let ends = |of: fn(&(f64, f64, f32)) -> f64| all.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), p| (a.min(of(p)), b.max(of(p))));
    let ((a, b), (c, d)) = (ends(|p| p.0), ends(|p| p.1));
    top(&x, a, b, false)?;
    if x.label_expr()?.is_some() {
        return why("an axis whose labels are worked out");
    }
    let shown = Shown { max: top(&y, c, d, false)?, marks: marks(&y), lit, ..Shown::default() };
    let said = |c: &Chan| c.title().unwrap_or_else(|| c.name());
    Ok(Drawn { chart: Chart::Points { x_label: said(&x), y_label: said(&y), series, shown }, along: "y", place: Some(x), measure: Some(y), all: vec![] })
}

fn donut(l: &Layer, k: &Known) -> Got<Drawn> {
    let Some(theta) = chan(l, "theta", k)?.or(chan(l, "angle", k)?) else { return why("arcs without an angle") };
    if ["theta2", "radius", "radius2", "x", "y"].iter().any(|c| l.enc.contains_key(*c)) {
        return why("arcs with more than an angle");
    }
    let Some(by) = split(l, k)?.filter(|b| !b.measures()) else { return why("parts without names") };
    let rows = recs(&l.rows, Some(&by), &theta, None, k.zone)?;
    let all = ordered(&by, &rows, |r| &r.at, true)?;
    let t = table(&rows, &all, &[Value::Null], Twice::Sum)?;
    if t[0].iter().flatten().any(|v| *v < 0.) {
        return why("a part less than nothing");
    }
    if t[0].iter().flatten().all(|v| *v == 0.) {
        return k.no_marks();
    }
    let slices = labels(&by, &all, &|_| None, k.zone)?.into_iter().zip(&t[0]).map(|(label, v)| Slice { label, value: v.unwrap_or(0.) }).collect();
    Ok(Drawn { chart: Chart::Donut { slices, shown: Shown::default() }, along: "theta", place: Some(by), measure: Some(theta), all })
}

/// Squares by the week and the day of it are days.
fn days(l: &Layer, k: &Known) -> Got<Drawn> {
    let (Some(x), Some(y), Color::By(c)) = (chan(l, "x", k)?, chan(l, "y", k)?, color(l, k)?) else { return why("squares by their color") };
    let unit = |c: &Chan| c.unit.as_ref().map_or(String::new(), |u| u.name.clone());
    let pair = [unit(&x), unit(&y)];
    let calendar = x.field == y.field && [["week", "day"], ["yearweek", "day"], ["date", "month"], ["date", "yearmonth"], ["yearmonth", "date"], ["month", "date"]].iter().any(|p| pair == *p);
    if !calendar || c.kind != Kind::Quantity {
        return why("squares by their color");
    }
    let day = Chan { unit: Some(Unit { name: "yearmonthdate".into(), zone: x.unit.as_ref().map_or(k.zone.clone(), |u| u.zone.clone()) }), kind: Kind::Time, ..x.clone() };
    let rows = recs(&l.rows, Some(&day), &c, None, k.zone)?;
    let zone = &day.unit.as_ref().unwrap().zone;
    let mut out: Vec<Day> = rows.iter().filter_map(|r| Some(Day { date: Timestamp::from_millisecond(r.at.as_i64()?).ok()?.to_zoned(zone.clone()).date().to_string(), value: r.n? })).collect();
    out.sort_by(|a, b| a.date.cmp(&b.date));
    if out.is_empty() {
        return k.no_marks();
    }
    if !["week", "yearweek"].contains(&pair[0].as_str()) && !pair.iter().any(|p| p.starts_with("year")) && out.first().map(|d| d.date[..4].to_string()) != out.last().map(|d| d.date[..4].to_string()) {
        return why("the days of several years as one");
    }
    Ok(Drawn { chart: Chart::Days { days: out, steps: vec![], shown: Shown::default() }, along: "color", place: None, measure: Some(*c), all: vec![] })
}

/// Points on a line are the line's own; one alone is the point that's lit.
fn lit(l: &Layer, d: &Drawn, main: &Layer, k: &Known, shown: &mut Shown) -> Got<()> {
    let (x, y) = (chan(l, "x", k)?, chan(l, "y", k)?);
    if x != d.place || y != d.measure {
        return why("points over a line of something else");
    }
    if l.rows.len() == main.rows.len() {
        let same = match (color(l, k)?, color(main, k)?) {
            (Color::By(a), Color::By(b)) => a.field == b.field,
            (Color::By(_) | Color::Test(_), _) => false,
            _ => true,
        };
        let sized = l.enc.get("size").is_some_and(|s| s.get("field").is_some());
        return if same && !sized { Ok(()) } else { why("points in colors of their own") };
    }
    let Some(x) = x else { return Ok(()) };
    match (&l.rows[..], shown.lit) {
        ([r], None) => {
            shown.lit = d.all.iter().position(|a| key(a) == key(&x.place(r, k.zone)));
            Ok(())
        }
        _ => why("some points marked"),
    }
}

/// Words over marks that say each one's figure.
fn label(l: &Layer, d: &Drawn, main: &Layer, k: &Known, shown: &mut Shown) -> Got<()> {
    let Some(t) = l.enc.get("text").filter(|t| t.get("field").is_some() || t.get("aggregate").is_some()) else { return why("words on the chart") };
    let t = Chan::read("text", t, &l.rows, k)?;
    let Some(m) = &d.measure else { return why("words on the chart") };
    let same = t.field == m.field && t.agg == m.agg;
    let along = chan(l, d.along, k)?;
    if !same || along.as_ref() != Some(m) || l.rows.len() != main.rows.len() || matches!(d.chart, Chart::Days { .. } | Chart::Histogram { .. }) {
        return why("words on the chart that aren't its figures");
    }
    if d.along != "theta" && chan(l, if d.along == "x" { "y" } else { "x" }, k)? != d.place {
        return why("words on the chart that aren't its figures");
    }
    let f = t.raw.get("format").and_then(Value::as_str).unwrap_or("");
    if let Some((before, fmt)) = words::jots(f).filter(|_| !f.is_empty() && shown.fmt.is_empty()) {
        (shown.prefix, shown.fmt) = (before.into(), fmt);
    }
    shown.figures = true;
    Ok(())
}

/// The figure a rule is across at.
fn limit(l: &Layer, d: &Drawn, k: &Known) -> Got<f64> {
    let other = if d.along == "x" { "y" } else { "x" };
    if ["x2", "y2"].iter().any(|c| l.enc.contains_key(*c)) {
        return why("a line from one figure to another");
    }
    let Some(v) = l.enc.get(d.along) else { return why(format!("a line down at its {other}")) };
    if let Some(n) = v.get("datum") {
        return n.as_f64().map_or_else(|| why("a line at something that isn't a figure"), Ok);
    }
    if v.get("value").is_some() {
        return why("a line at a place on the screen");
    }
    let c = Chan::read(d.along, v, &l.rows, k)?;
    if !c.measures() {
        return why("a line at something that isn't a figure");
    }
    let all: Vec<Value> = l.rows.iter().map(|r| field(r, &c.field)).collect();
    let at = match &c.agg {
        Some(op) => aggregate(op, &all),
        None if all.iter().all(|v| *v == all[0]) => all.first().cloned().unwrap_or_default(),
        None => return why("a line for each row"),
    };
    number(&at).map_or_else(|| why("a line at something that isn't a figure"), Ok)
}
