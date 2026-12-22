//! Charts read out of Vega-Lite specs, held against what Vega-Lite itself draws of them (`charts.json`, made by
//! `scripts/charts.ts`: each mark's place, series and figure).

use std::collections::BTreeMap;

use jiff::tz::TimeZone;
use jot_blocks::Fault;
use jot_blocks::chart::{Chart, Mapped, Read, Series, Shown, read};
use serde_json::{Value, json};

fn zone() -> TimeZone {
    TimeZone::get("America/New_York").unwrap()
}

fn cases() -> Vec<Value> {
    serde_json::from_str(include_str!("charts.json")).unwrap()
}

fn mapped(spec: &Value, rows: &Value) -> Mapped {
    match read(&spec.to_string(), rows.as_array().map(Vec::as_slice), &zone()) {
        Ok(Read::Chart(m)) => *m,
        other => panic!("{spec}\n{other:?}"),
    }
}

/// Why a spec isn't one of the charts.
fn unfit(spec: Value, rows: &Value) -> String {
    match read(&spec.to_string(), rows.as_array().map(Vec::as_slice), &zone()) {
        Ok(Read::Picture { why, spec }) => {
            assert_eq!(spec["data"]["values"], *rows);
            why
        }
        other => panic!("{spec}\n{other:?}"),
    }
}

fn fault(spec: &str, rows: &Value) -> Fault {
    match read(spec, rows.as_array().map(Vec::as_slice), &zone()) {
        Err(f) => f,
        other => panic!("{spec}\n{other:?}"),
    }
}

/// Figures by where they are along the axis and their series.
type Table = BTreeMap<(usize, String), f64>;

fn alike(name: &str, a: &Table, b: &Table) {
    let near = a.len() == b.len() && a.iter().zip(b).all(|((k, v), (j, w))| k == j && (v - w).abs() <= 1e-6 * w.abs().max(1.));
    assert!(near, "{name}\nhere: {a:?}\nVega: {b:?}");
}

#[test]
fn says_what_vega_draws() {
    let mut n = 0;
    for c in cases().iter().filter(|c| c["marks"].is_array()) {
        let name = c["name"].as_str().unwrap();
        let marks: Vec<(&Value, String, f64)> = c["marks"].as_array().unwrap().iter().map(|m| (&m[0], m[1].as_str().unwrap_or("").to_string(), m[2].as_f64().unwrap_or(f64::NAN))).collect();
        n += 1;
        let (labels, series) = match mapped(&c["spec"], &c["rows"]).chart {
            Chart::Bars { labels, series, .. } | Chart::Lines { labels, series, .. } => (labels, series),
            Chart::Donut { slices, .. } => {
                let whole: f64 = slices.iter().map(|s| s.value).sum();
                let here = slices.iter().map(|s| ((0, s.label.clone()), s.value / whole)).collect();
                alike(name, &here, &marks.iter().map(|(p, _, v)| ((0, p.as_str().unwrap().to_string()), *v)).collect());
                continue;
            }
            Chart::Points { series, .. } => {
                let mut here: Vec<_> = series.iter().flat_map(|s| s.points.iter().map(|p| (if series.len() > 1 { s.name.clone() } else { String::new() }, p.0.to_string(), p.1.to_string()))).collect();
                let mut there: Vec<_> = marks.iter().map(|(p, s, v)| (s.clone(), p.as_f64().unwrap().to_string(), v.to_string())).collect();
                here.sort();
                there.sort();
                assert_eq!(here, there, "{name}");
                continue;
            }
            Chart::Histogram { values, bins, .. } => {
                assert_eq!((values.len(), bins), (c["rows"].as_array().unwrap().len(), Some(marks.len() as u32)), "{name}");
                assert_eq!(marks.iter().map(|m| m.2).sum::<f64>(), values.len() as f64);
                continue;
            }
            other => panic!("{name}: {other:?}"),
        };
        // where Vega's places are to scale, each is told by its turn, and so are the labels with something at them
        let used: Vec<usize> = (0..labels.len()).filter(|i| series.iter().any(|s| s.values[*i].is_some())).collect();
        let turn = |i: usize| if c["places"].is_array() { i } else { used.iter().position(|u| *u == i).unwrap() };
        let places: Vec<Value> = c["places"].as_array().cloned().unwrap_or_else(|| {
            let mut p: Vec<f64> = marks.iter().map(|m| m.0.as_f64().unwrap()).collect();
            p.sort_by(f64::total_cmp);
            p.dedup();
            p.into_iter().map(Value::from).collect()
        });
        if c["places"].is_array() {
            assert_eq!(labels.len(), places.len(), "{name}: {labels:?}");
            for (l, p) in labels.iter().zip(&places) {
                assert!(p.as_str().is_none_or(|p| p == l), "{name}: {labels:?} {places:?}");
            }
        }
        let many = series.len() > 1;
        let mut here = Table::new();
        for s in &series {
            for (i, v) in s.values.iter().enumerate().filter_map(|(i, v)| Some((i, (*v)?))) {
                here.insert((turn(i), if many { s.name.clone() } else { String::new() }), v);
            }
        }
        let mut there = Table::new();
        for (p, s, v) in marks {
            *there.entry((places.iter().position(|q| q == p || q.as_f64().is_some_and(|q| Some(q) == p.as_f64())).unwrap(), if many { s } else { String::new() })).or_default() += v;
        }
        alike(name, &here, &there);
    }
    assert!(n > 45, "{n}");
}

/// The repository's own: which are charts here, and why the rest aren't.
#[test]
fn the_repositorys_charts() {
    let mut said = vec![];
    for c in cases().iter().filter(|c| c["from"].is_string()) {
        let got = read(&c["spec"].to_string(), c["rows"].as_array().map(Vec::as_slice), &zone()).unwrap();
        said.push((c["from"].as_str().unwrap().rsplit('/').next().unwrap().to_string(), match got {
            Read::Chart(m) => format!("{:?}", m.chart).split(' ').next().unwrap().to_string(),
            Read::Picture { why, .. } => why,
        }));
    }
    let want = [
        ("complex.jot", "Lines"),
        ("broken.json", "Bars"),
        ("widget.jot", "Lines"),
        // one bar edge to the next, and a line down through them
        ("clt.jot", "a line down at its x"),
        ("brain__view.page.jot", "squares by their color"),
        ("print.ui", "Lines"),
        ("SKILL.md", "Bars"),
        ("escapes-all.ts", "Lines"),
        ("cases.jsonl", "points in colors of their own"),
    ];
    assert_eq!(said, want.map(|(a, b)| (a.to_string(), b.to_string())));
}

fn sales() -> Value {
    json!([{ "m": "Jan", "v": 4, "g": "a", "goal": 5 }, { "m": "Feb", "v": 9, "g": "a", "goal": 5 }, { "m": "Mar", "v": 6, "g": "a", "goal": 5 }])
}

fn shown(c: &Chart) -> &Shown {
    match c {
        Chart::Bars { shown, .. } | Chart::Lines { shown, .. } | Chart::Donut { shown, .. } | Chart::Points { shown, .. } | Chart::Histogram { shown, .. } | Chart::Days { shown, .. } => shown,
        _ => panic!("{c:?}"),
    }
}

fn bar(more: Value) -> Value {
    let mut y = json!({ "field": "v", "type": "quantitative" });
    y.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
    json!({ "mark": "bar", "encoding": { "x": { "field": "m", "sort": null }, "y": y } })
}

#[test]
fn figures_and_scales() {
    let of = |more: Value| shown(&mapped(&bar(more), &sales()).chart).clone();
    let d = Shown::default;
    assert_eq!(of(json!({ "axis": { "format": "$,.2f" } })), Shown { fmt: "usd".into(), ..d() });
    assert_eq!(of(json!({ "axis": { "format": ".0%" } })), Shown { fmt: "pct".into(), ..d() });
    assert_eq!(of(json!({ "axis": { "labelExpr": "datum.label + ' km'" } })), Shown { suffix: " km".into(), ..d() });
    assert_eq!(of(json!({ "axis": { "labelExpr": "'~' + format(datum.value, 'd') + '%'" } })), Shown { prefix: "~".into(), suffix: "%".into(), ..d() });
    assert_eq!(of(json!({ "scale": { "domain": [0, 20] } })), Shown { max: Some(20.), ..d() });
    assert_eq!(of(json!({ "scale": { "domainMax": 9 } })), d());
    assert_eq!(of(json!({ "axis": { "values": [0, 5, 10] } })), Shown { marks: vec![0., 5., 10.], ..d() });
    for (more, why) in [
        (json!({ "axis": { "labelExpr": "datum.value / 60 + ' h'" } }), "an axis whose labels are worked out"),
        (json!({ "scale": { "type": "log" } }), "a log scale"),
        (json!({ "scale": { "domain": [0, 5] } }), "a scale that cuts off some of the data"),
        (json!({ "scale": { "domain": [2, 20] } }), "bars from somewhere other than zero"),
        (json!({ "stack": "center" }), "a stack round its middle"),
        (json!({ "sort": "descending" }), "an axis upside down"),
    ] {
        assert_eq!(unfit(bar(more), &sales()), why);
    }
}

#[test]
fn titles_and_colors() {
    let mut spec = bar(json!({ "title": "Sales ($)" }));
    spec["title"] = json!({ "text": "By month", "subtitle": ["this", "year"] });
    spec["mark"] = json!({ "type": "bar", "color": "teal", "cornerRadius": 4 });
    let m = mapped(&spec, &sales());
    assert_eq!((m.title.as_str(), m.subtitle.as_str(), m.x.as_str(), m.y.as_str()), ("By month", "this year", "", "Sales ($)"));
    let Chart::Bars { series, .. } = m.chart else { panic!() };
    assert_eq!(series, [Series { name: "Sales ($)".into(), values: vec![Some(4.), Some(9.), Some(6.)], ink: Some("#008080".into()) }]);
    // a scale's own colors go to their series
    let rows = json!([{ "d": 1, "v": 2, "k": "bad" }, { "d": 1, "v": 3, "k": "good" }]);
    let m = mapped(&json!({ "mark": "bar", "encoding": { "x": { "field": "d", "type": "ordinal" }, "y": { "field": "v", "type": "quantitative" }, "color": { "field": "k", "scale": { "domain": ["good", "bad"], "range": ["#0f0", "red"] } } } }), &rows);
    let Chart::Bars { series, stacked: true, .. } = m.chart else { panic!() };
    assert_eq!(series.iter().map(|s| (s.name.as_str(), s.ink.as_deref())).collect::<Vec<_>>(), [("good", Some("#00ff00")), ("bad", Some("#ff0000"))]);
}

#[test]
fn layers_over_one_chart() {
    let xy = json!({ "x": { "field": "m", "sort": null }, "y": { "field": "v", "type": "quantitative" } });
    let of = |layers: Value| json!({ "encoding": xy, "layer": layers });
    let s = |layers: Value| shown(&mapped(&of(layers), &sales()).chart).clone();
    assert_eq!(s(json!([{ "mark": "bar" }, { "mark": { "type": "text", "dy": -5 }, "encoding": { "text": { "field": "v", "format": ".1f" } } }])), Shown { figures: true, fmt: "1".into(), ..Shown::default() });
    assert_eq!(s(json!([{ "mark": "bar" }, { "mark": "rule", "encoding": { "y": { "datum": 7 } } }])).limit, Some(7.));
    assert_eq!(s(json!([{ "mark": "line" }, { "mark": "rule", "encoding": { "x": null, "y": { "field": "goal", "type": "quantitative" } } }])).limit, Some(5.));
    assert_eq!(s(json!([{ "mark": "bar" }, { "mark": "rule", "encoding": { "x": null, "y": { "field": "v", "aggregate": "max", "type": "quantitative" } } }])).limit, Some(9.));
    assert_eq!(s(json!([{ "mark": "line" }, { "data": { "values": [{ "goal": 8 }] }, "mark": "rule", "encoding": { "x": null, "y": { "field": "goal", "type": "quantitative" } } }])).limit, Some(8.));
    assert_eq!(s(json!([{ "mark": "line" }, { "mark": "point" }, { "transform": [{ "filter": "datum.m == 'Feb'" }], "mark": { "type": "point", "size": 90 } }])).lit, Some(1));
    // two measures, a line each
    let two = json!({ "layer": [
        { "mark": { "type": "line", "color": "#123" }, "encoding": { "x": { "field": "m", "sort": null }, "y": { "field": "v", "type": "quantitative", "title": "Sold" } } },
        { "mark": "line", "encoding": { "x": { "field": "m", "sort": null }, "y": { "field": "goal", "type": "quantitative" }, "color": { "datum": "Goal" } } },
    ] });
    let Chart::Lines { series, filled: false, .. } = mapped(&two, &sales()).chart else { panic!() };
    assert_eq!(series.iter().map(|s| (s.name.as_str(), s.values[1], s.ink.as_deref())).collect::<Vec<_>>(), [("Sold", Some(9.), Some("#112233")), ("Goal", Some(5.), None)]);
    let Chart::Lines { filled: true, series, .. } = mapped(&of(json!([{ "mark": "area" }, { "mark": "line" }])), &sales()).chart else { panic!() };
    assert_eq!(series.len(), 1);
    for (layers, why) in [
        (json!([{ "mark": "bar" }, { "mark": "line" }]), "a line over a bar"),
        (json!([{ "mark": "bar" }, { "mark": "rule", "encoding": { "x": { "datum": "Feb" }, "y": null } }]), "a line down at its x"),
        (json!([{ "mark": "bar" }, { "mark": "text", "encoding": { "text": { "field": "g" } } }]), "words on the chart that aren't its figures"),
        (json!([{ "mark": "bar" }, { "mark": "rule", "encoding": { "y": { "datum": 7 } } }, { "mark": "rule", "encoding": { "y": { "datum": 8 } } }]), "more than one line across"),
        (json!([{ "mark": "bar" }, { "mark": "errorbar" }]), "the mark \"errorbar\""),
    ] {
        assert_eq!(unfit(of(layers), &sales()), why);
    }
}

#[test]
fn one_bar_lit() {
    let mut spec = bar(json!({}));
    spec["encoding"]["color"] = json!({ "condition": { "test": "datum.v > 8", "value": "orange" }, "value": "gray" });
    assert_eq!(shown(&mapped(&spec, &sales()).chart).lit, Some(1));
    spec["encoding"]["color"]["condition"]["test"] = json!({ "field": "m", "equal": "Mar" });
    assert_eq!(shown(&mapped(&spec, &sales()).chart).lit, Some(2));
    let four = json!([{ "m": "a", "v": 1 }, { "m": "b", "v": 2 }, { "m": "c", "v": 3 }, { "m": "d", "v": 4 }]);
    spec["encoding"]["color"]["condition"]["test"] = "datum.v > 2".into();
    assert_eq!(unfit(spec, &four), "a color by a test");
}

#[test]
fn time_reads_in_the_persons_zone() {
    // a bare day is that day here, not the evening before
    let days = json!([{ "d": "2026-03-07", "v": 1 }, { "d": "2026-03-08", "v": 2 }, { "d": "2026-03-10", "v": 4 }]);
    let of = |mark: &str, more: Value| {
        let mut x = json!({ "field": "d", "type": "temporal" });
        x.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        json!({ "mark": mark, "encoding": { "x": x, "y": { "field": "v", "type": "quantitative" } } })
    };
    let Chart::Bars { labels, series, .. } = mapped(&of("bar", json!({})), &days).chart else { panic!() };
    assert_eq!(labels, ["Mar 7", "Mar 8", "Mar 9", "Mar 10"]);
    assert_eq!(series[0].values, [Some(1.), Some(2.), None, Some(4.)]);
    let Chart::Lines { labels, at, .. } = mapped(&of("line", json!({ "axis": { "format": "%A" } })), &days).chart else { panic!() };
    assert_eq!(labels, ["Saturday", "Sunday", "Tuesday"]);
    // the clocks went forward on the 8th
    assert_eq!((at[1] - at[0], at[2] - at[1]), (86_400_000., 2. * 86_400_000. - 3_600_000.));
    let Chart::Lines { labels, .. } = mapped(&of("line", json!({})), &json!([{ "d": "2026-03-07T09:05:00Z", "v": 1 }, { "d": "2026-03-07T21:00:00Z", "v": 2 }])).chart else { panic!() };
    assert_eq!(labels, ["4:05 AM", "4:00 PM"]);
    // squares by week and weekday are days
    let heat = json!({ "mark": "rect", "encoding": { "x": { "field": "d", "timeUnit": "yearweek", "type": "ordinal" }, "y": { "field": "d", "timeUnit": "day", "type": "ordinal" }, "color": { "field": "v", "aggregate": "sum", "type": "quantitative" } } });
    let Chart::Days { days, .. } = mapped(&heat, &days).chart else { panic!() };
    assert_eq!(days.iter().map(|d| (d.date.as_str(), d.value)).collect::<Vec<_>>(), [("2026-03-07", 1.), ("2026-03-08", 2.), ("2026-03-10", 4.)]);
}

#[test]
fn a_bare_line_is_a_sparkline() {
    let spec = json!({ "mark": { "type": "area", "color": "#0a0" }, "encoding": { "x": { "field": "m", "sort": null, "axis": null }, "y": { "field": "v", "type": "quantitative", "axis": null } } });
    assert_eq!(mapped(&spec, &sales()).chart, Chart::Spark { values: vec![Some(4.), Some(9.), Some(6.)], ink: Some("#00aa00".into()), filled: true });
}

#[test]
fn what_doesnt_fit_says_why() {
    let v = json!({ "field": "v", "type": "quantitative" });
    let m = json!({ "field": "m" });
    for (spec, why) in [
        (json!({ "mark": "bar", "encoding": { "x": m, "y": v, "column": { "field": "g" } } }), "several charts side by side"),
        (json!({ "hconcat": [] }), "several charts side by side"),
        (json!({ "mark": "boxplot", "encoding": { "x": m, "y": v } }), "the mark \"boxplot\""),
        (json!({ "mark": "circle", "encoding": { "x": m, "y": v } }), "points by a name or a bin"),
        (json!({ "mark": "bar", "encoding": { "x": m, "y": v, "color": { "field": "goal", "type": "quantitative" } } }), "a figure as color"),
        (json!({ "mark": "bar", "encoding": { "x": m, "y": v, "y2": { "field": "goal" } } }), "marks from one figure to another"),
        (json!({ "mark": { "type": "line", "interpolate": "step-after" }, "encoding": { "x": m, "y": v } }), "a stepped line"),
        (json!({ "transform": [{ "regression": "v", "on": "goal" }], "mark": "bar", "encoding": { "x": m, "y": v } }), "the transform \"regression\""),
        (json!({ "transform": [{ "filter": "random() > 0.5" }], "mark": "bar", "encoding": { "x": m, "y": v } }), "the function random() in an expression"),
        (json!({ "params": [{ "name": "k", "value": 3, "bind": { "input": "range" } }], "mark": "bar", "encoding": { "x": m, "y": v } }), "a parameter something else sets"),
        (json!({ "layer": [{ "mark": "bar", "encoding": { "x": m, "y": v } }], "resolve": { "scale": { "y": "independent" } } }), "two scales on one axis"),
    ] {
        assert_eq!(unfit(spec, &sales()), why);
    }
    // a line each at places the others aren't would break where Vega's runs on
    let rows = json!([{ "x": 1, "v": 1, "g": "a" }, { "x": 2, "v": 2, "g": "b" }, { "x": 3, "v": 3, "g": "a" }, { "x": 4, "v": 3, "g": "b" }]);
    assert_eq!(unfit(json!({ "mark": "line", "encoding": { "x": { "field": "x", "type": "quantitative" }, "y": v, "color": { "field": "g" } } }), &rows), "lines with points at different places");
}

#[test]
fn mistakes_are_the_webs_words() {
    let rows = sales();
    let f = fault("{\"mark\": \"bar\",\n \"encoding\": {},}", &rows);
    assert_eq!((f.message.as_str(), f.line), ("not valid JSON: trailing comma", Some(2)));
    assert_eq!(fault("[]", &rows).message, "the fence must be one Vega-Lite spec object");
    assert!(fault("{\"mark\": \"bar\"}", &Value::Null).message.starts_with("the chart has no data: bind a collection"));
    assert!(fault("{\"mark\": \"bar\"}", &json!([])).message.starts_with("the chart drew nothing: its collection has no rows"));
    assert!(fault("{}", &rows).message.starts_with("Invalid specification"));
    let gone = bar(json!({ "field": "total" })).to_string();
    assert_eq!(fault(&gone, &rows).message, "Infinite extent for field \"total\": [Infinity, -Infinity] (the data's fields are: m, v, g, goal)");
    let gone = r#"{"mark": "bar", "encoding": {"x": {"field": "month"}, "y": {"field": "v", "type": "quantitative"}}}"#;
    assert_eq!(fault(gone, &rows).message, "no row has the field \"month\" (the data's fields are: m, v, g, goal)");
    let none = bar(json!({ "field": "g" })).to_string();
    assert_eq!(fault(&none, &rows).message, "the chart drew no marks: check the encoding's fields and types (the data's fields are: m, v, g, goal)");
}

#[test]
fn its_shape_on_the_wire() {
    let got = serde_json::to_value(mapped(&bar(json!({ "scale": { "domain": [0, 10] } })), &sales()).chart).unwrap();
    assert_eq!(got, json!({ "chart": "bars", "labels": ["Jan", "Feb", "Mar"], "series": [{ "name": "v", "values": [4., 9., 6.] }], "max": 10. }));
}

/// Whatever a spec is, it's answered.
#[test]
fn nonsense_never_panics() {
    let rows = json!([{ "m": "é", "v": 1e308, "d": "2026-01-01", "n": null, "l": [1, [2]], "o": { "p": 1 } }, { "m": 3, "v": -1e308, "d": "x" }, 5, null]);
    let fields = ["m", "v", "d", "n", "l", "o.p", "é", ""];
    let mut n = 0;
    for mark in ["bar", "line", "area", "point", "arc", "rect"] {
        for a in fields {
            for b in fields {
                for kind in ["quantitative", "nominal", "temporal", "ordinal"] {
                    for more in [json!({}), json!({ "bin": true }), json!({ "timeUnit": "yearweek" }), json!({ "aggregate": "median" }), json!({ "sort": "-y", "stack": "normalize" }), json!({ "bin": { "step": 1e-300 } }), json!({ "scale": { "domain": [] }, "axis": { "format": "é%", "labelExpr": "datum" } })] {
                        let ch = |f: &str| {
                            let mut c = json!({ "field": f, "type": kind });
                            c.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
                            c
                        };
                        let spec = json!({ "mark": mark, "encoding": { "x": ch(a), "y": ch(b), "theta": ch(a), "color": { "field": b } } });
                        let _ = read(&spec.to_string(), rows.as_array().map(Vec::as_slice), &zone());
                        let spec = json!({ "mark": mark, "encoding": { "x": ch(a), "y": { "field": b, "type": "quantitative" } } });
                        let _ = read(&spec.to_string(), rows.as_array().map(Vec::as_slice), &zone());
                        n += 2;
                    }
                }
            }
        }
    }
    assert_eq!(n, 21504);
    for t in ["{\"window\":[{\"op\":\"lag\",\"field\":\"v\",\"as\":\"x\",\"param\":-9}],\"frame\":[5,-5]}", "{\"bin\":true,\"field\":\"v\",\"as\":[]}", "{\"flatten\":[\"l\"],\"as\":[]}", "{\"fold\":\"v\"}", "{\"pivot\":\"m\",\"value\":\"v\"}", "{\"aggregate\":[{}]}", "{}", "3"] {
        let _ = read(&format!("{{\"transform\":[{t}],\"mark\":\"bar\",\"encoding\":{{\"y\":{{\"field\":\"v\",\"type\":\"quantitative\"}}}}}}"), rows.as_array().map(Vec::as_slice), &zone());
    }
}
