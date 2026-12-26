//! The contract of a canvas block (docs/ESCAPES.md), as a host sees it: what its script draws, as ops.

use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use jot_blocks::canvas::{Base, Canvas, Colors, Drawing, Family, Frame, Ink, Op, Pointer, PointerKind, TextAlign};
use jot_blocks::script::Out;
use jiff::tz::TimeZone;
use jot_blocks::{Clock, Fault};
use serde_json::{Value, json};

fn zone() -> TimeZone {
    TimeZone::get("America/New_York").unwrap()
}

fn colors() -> Colors {
    [("fg", "#111111"), ("accent", "#2255ff"), ("surface", "#ffffff"), ("line", "rgb(0 0 0 / .2)")].map(|(k, v)| (k.to_string(), v.to_string())).into()
}

fn at(t: f64) -> Frame {
    Frame { t, w: 200., h: 100., scale: 2. }
}

fn start(source: &str) -> (Canvas, Vec<Out>) {
    Canvas::start(source, &json!({}), colors(), Clock::at(1_797_863_415_250., zone()), 200., 100.)
}

fn draw(source: &str) -> Drawing {
    let (mut c, mut out) = start(source);
    let (d, more) = c.frame(&at(0.));
    out.extend(more);
    out.retain(|o| matches!(o, Out::Fault(_)));
    assert_eq!(out, [], "{source}");
    d
}

/// What went wrong, given time enough for a slow machine that interprets.
fn fault(source: &str) -> Fault {
    let (mut c, mut out) = Canvas::start_within(source, &json!({}), colors(), Clock::at(1_797_863_415_250., zone()), (200., 100.), Duration::from_secs(60));
    out.extend(c.frame(&at(0.)).1);
    out.into_iter().find_map(|o| if let Out::Fault(f) = o { Some(f) } else { None }).unwrap_or_else(|| panic!("no fault: {source}"))
}

fn fill(op: &Op) -> (&[f32], &Ink, Option<f32>) {
    let Op::Fill { d, ink, alpha } = op else { panic!("{op:?}") };
    (d, ink, *alpha)
}

fn flat(op: &Op) -> &str {
    let (Op::Fill { ink: Ink::Flat(c), .. } | Op::Text { ink: Ink::Flat(c), .. }) = op else { panic!("{op:?}") };
    c
}

/// An outline's box: x0, y0, x1, y1 (its curves' handles in it).
fn bounds(op: &Op) -> [f32; 4] {
    let (mut b, mut i) = ([f32::MAX, f32::MAX, f32::MIN, f32::MIN], 0);
    let d = fill(op).0;
    while i < d.len() {
        let n = [2, 2, 6, 0][d[i] as usize];
        for p in d[i + 1..i + 1 + n].chunks(2) {
            b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])];
        }
        i += n + 1;
    }
    b
}

fn near(a: [f32; 4], b: [f32; 4]) {
    assert!(a.iter().zip(b).all(|(a, b)| (a - b).abs() < 0.1), "{a:?} isn't {b:?}");
}

#[test]
fn positional_calls_draw_as_they_did() {
    let d = draw("rect(10, 20, 30, 40, 'accent'); circle(50, 50, 10, '#f00'); circle(50, 50, 10, '#f00', 4); line(0, 0, 10, 0, 'fg', 2); text('hi', 5, 6)");
    assert_eq!(d.again, None);
    assert_eq!(d.ops.iter().map(flat).collect::<Vec<_>>(), ["#2255ff", "#ff0000", "#ff0000", "#111111", "#111111"]);
    assert_eq!(fill(&d.ops[0]).0, [0., 10., 20., 1., 40., 20., 1., 40., 60., 1., 10., 60., 3.]);
    near(bounds(&d.ops[1]), [40., 40., 60., 60.]);
    near(bounds(&d.ops[2]), [38., 38., 62., 62.]);
    // round ends
    near(bounds(&d.ops[3]), [-1., -1., 11., 1.]);
    assert_eq!(
        d.ops[4],
        Op::Text { t: "hi".into(), size: 14., weight: 500, family: Family::Sans, align: TextAlign::Center, base: Base::Middle, width: None, m: [1., 0., 0., 1., 5., 6.], ink: Ink::Flat("#111111".into()), alpha: None }
    );
}

#[test]
fn options_fill_and_stroke() {
    let d = draw("rect(10, 10, 20, 20, { fill: 'accent', stroke: '#000', width: 4, radius: 5, alpha: .5 }); shape([[0, 0], [10, 0], [10, 10]], { stroke: 'fg', width: 2, cap: 'square' }); shape([[0, 0], [10, 0]], { fill: 'none', stroke: 'none' })");
    assert_eq!(d.ops.len(), 3);
    assert_eq!((fill(&d.ops[0]).2, fill(&d.ops[1]).2), (Some(0.5), Some(0.5)));
    near(bounds(&d.ops[1]), [8., 8., 32., 32.]);
    // open, with square ends and a mitred corner
    near(bounds(&d.ops[2]), [-1., -1., 11., 11.]);
}

#[test]
fn a_shape_of_points_pieces_or_a_path() {
    let d = draw("shape([[0, 0], [10, 0], [10, 10]], 'fg'); shape([[[0, 0], [10, 0], [10, 10]], [[20, 0], [30, 0], [30, 10]]], 'fg'); shape('M0 0 H40 A20 20 0 0 1 40 40 Z', { fill: 'accent' }); shape([[0, 0], [10, 0], [10, 10]])");
    assert_eq!(fill(&d.ops[0]).0, [0., 0., 0., 1., 10., 0., 1., 10., 10., 3.]);
    assert_eq!(fill(&d.ops[1]).0.iter().filter(|v| **v == 3.).count(), 2);
    // half a circle, its handles a little past it
    let [x0, y0, x1, y1] = bounds(&d.ops[2]);
    assert!((x0, y0) == (0., 0.) && (60. ..61.5).contains(&x1) && (y1 - 40.).abs() < 0.01);
    assert_eq!(flat(&d.ops[3]), "#111111");
}

#[test]
fn strokes_follow_an_uneven_scale() {
    let d = draw("scale(10, 1); circle(5, 50, 4, { stroke: 'fg', width: 2 }); line(2, 10, 8, 10, { color: 'fg', width: 2, cap: 'butt' })");
    // ten times as wide across as it's thick
    near(bounds(&d.ops[0]), [0., 45., 100., 55.]);
    near(bounds(&d.ops[1]), [20., 9., 80., 11.]);
}

#[test]
fn a_line_with_no_length_is_a_dot() {
    let d = draw("line(10, 10, 10, 10, 'fg', 6); path([[20, 20]], 'fg', 8); line(30, 30, 30, 30, { width: 6, cap: 'butt' }); path([[40, 40], [40, 40]], 'fg', 4)");
    assert_eq!(d.ops.len(), 3);
    near(bounds(&d.ops[0]), [7., 7., 13., 13.]);
    near(bounds(&d.ops[1]), [16., 16., 24., 24.]);
    near(bounds(&d.ops[2]), [38., 38., 42., 42.]);
}

#[test]
fn gradients_turn_with_what_is_drawn() {
    let d = draw("translate(100, 50); rotate(Math.PI / 2); rect(0, 0, 10, 10, linear(0, 0, 10, 0, ['#fff', 'accent'])); rect(0, 0, 10, 10, { fill: radial(5, 5, 5, [[0, '#fff'], [1, 'rgb(0 0 0 / 0)']], 4) }); rect(0, 0, 10, 10, conic(1, 2, 3, ['red', 'blue']))");
    let Ink::Linear { linear, stops, m } = fill(&d.ops[0]).1 else { panic!() };
    assert_eq!((linear, stops[0].clone(), stops[1].clone()), (&[0., 0., 10., 0.], (0., Arc::from("#ffffff")), (1., Arc::from("#2255ff"))));
    assert!((m[1] - 1.).abs() < 1e-6 && (m[2] + 1.).abs() < 1e-6 && m[0].abs() < 1e-6 && (m[4], m[5]) == (100., 50.));
    let Ink::Radial { radial, stops, .. } = fill(&d.ops[1]).1 else { panic!() };
    assert_eq!((radial, &*stops[1].1), (&[5., 5., 5., 4., 5., 0.], "#00000000"));
    let Ink::Conic { conic, .. } = fill(&d.ops[2]).1 else { panic!() };
    assert_eq!(conic, &[1., 2., 3.]);
}

#[test]
fn transforms_nest_and_alpha_holds() {
    let d = draw("save(); translate(10, 0); scale(2); alpha(.5); rect(0, 0, 5, 5, 'fg'); restore(); rect(0, 0, 5, 5, { fill: 'fg', alpha: .25 }); restore(); restore(); alpha(0); rect(0, 0, 1, 1, 'fg')");
    assert_eq!(d.ops.len(), 2);
    assert_eq!((bounds(&d.ops[0]), fill(&d.ops[0]).2), ([10., 0., 20., 10.], Some(0.5)));
    assert_eq!((bounds(&d.ops[1]), fill(&d.ops[1]).2), ([0., 0., 5., 5.], Some(0.25)));
}

#[test]
fn words_have_their_options() {
    let d = draw("text(12.5, 10, 20, { size: 20, weight: 'bold', family: 'Georgia, serif', align: 'right', baseline: 'top', width: 60, rotate: Math.PI, color: 'accent', alpha: .5 }); text('a', 1, 2, '#000', 9, 'left'); text('m', 0, 0, { family: 'mono', weight: 650 })");
    let Op::Text { t, size, weight, family, align, base, width, m, ink, alpha } = &d.ops[0] else { panic!() };
    assert_eq!((&**t, *size, *weight, *family, *align, *base, *width, *alpha), ("12.5", 20., 700, Family::Serif, TextAlign::End, Base::Top, Some(60.), Some(0.5)));
    assert_eq!((ink, m[0].round(), m[4], m[5]), (&Ink::Flat("#2255ff".into()), -1., 10., 20.));
    assert!(matches!(&d.ops[1], Op::Text { size: 9., align: TextAlign::Start, base: Base::Middle, .. }));
    assert!(matches!(&d.ops[2], Op::Text { family: Family::Mono, weight: 650, .. }));
}

#[test]
fn clear_empties_or_fills() {
    let d = draw("rect(0, 0, 5, 5, 'fg'); clear(); rect(0, 0, 5, 5, 'accent')");
    assert_eq!(d.ops.iter().map(flat).collect::<Vec<_>>(), ["#ffffff", "#2255ff"]);
    near(bounds(&d.ops[0]), [0., 0., 200., 100.]);
    assert_eq!(draw("rect(0, 0, 5, 5, 'fg'); clear('transparent')").ops, []);
    // see-through, it's on top
    assert_eq!(draw("rect(0, 0, 5, 5, 'fg'); clear('rgb(0 0 0 / .5)')").ops.len(), 2);
}

#[test]
fn a_frame_draws_over_what_was_there() {
    let (mut c, _) = start("frame(t => rect(t, 0, 1, 1, 'fg'))");
    assert_eq!(c.frame(&at(0.)).0.ops.len(), 1);
    let d = c.frame(&at(1.)).0;
    assert_eq!((d.ops.len(), d.again), (2, Some(0.)));
    // a trail that fades is as long as it shows
    let (mut c, _) = start("frame(t => { rect(0, 0, w, h, 'rgb(0 0 0 / .1)'); circle(t, 5, 2, '#fff') })");
    let n = (0..400).map(|i| c.frame(&at(f64::from(i))).0.ops.len()).max().unwrap();
    assert!((100..120).contains(&n), "{n}");
    // drawn again just as it was, it's drawn once
    let (mut c, _) = start("frame(t => { for (let i = 0; i < 50; i++) rect(i, 0, 1, 1, 'fg'); rect(t % 9, 9, 1, 1, 'accent') })");
    let n = (0..200).map(|i| c.frame(&at(f64::from(i))).0.ops.len()).max().unwrap();
    assert!(n < 2100, "{n}");
}

#[test]
fn a_still_layer_is_under_every_frame() {
    let (mut c, _) = start("let n = 0; still(() => { n++; rect(0, 0, w, 5, 'fg') }); frame(t => rect(t, 9, n, 1, 'accent')); on('again', () => still(() => rect(1, 1, 1, 1, 'line')))");
    let a = c.frame(&at(0.)).0;
    let b = c.frame(&at(1.)).0;
    assert_eq!((a.ops.len(), b.ops.len()), (2, 2));
    // the same layer, not another like it
    let (Op::Fill { d: x, .. }, Op::Fill { d: y, .. }) = (&a.ops[0], &b.ops[0]) else { panic!() };
    assert!(Arc::ptr_eq(x, y));
    let (seq, r) = c.still().unwrap();
    assert_eq!(r, 0..1);
    assert_eq!(c.action("again", &json!(null)), [Out::Draw]);
    let d = c.frame(&at(2.)).0;
    assert_eq!((flat(&d.ops[0]), d.ops.len()), ("#00000033", 2));
    assert!(c.still().unwrap().0 > seq);
    // a new size draws it again
    let d = c.frame(&Frame { w: 300., ..at(3.) }).0;
    assert_eq!(d.ops.len(), 2);
    // cleared in a frame, it goes back over the fill
    let (mut c, _) = start("still(() => rect(0, 0, 9, 9, 'fg')); frame(() => { rect(0, 0, 1, 1, 'red'); clear(); rect(0, 0, 2, 2, 'accent') })");
    let d = c.frame(&at(0.)).0;
    assert_eq!(d.ops.iter().map(flat).collect::<Vec<_>>(), ["#ffffff", "#111111", "#2255ff"]);
    assert_eq!(c.still().unwrap().1, 1..2);
    // taken off
    let (mut c, _) = start("still(() => rect(0, 0, 9, 9, 'fg')); frame(() => { clear('transparent'); rect(0, 0, 2, 2, 'accent') }); on('off', () => still(null))");
    assert_eq!(c.frame(&at(0.)).0.ops.len(), 2);
    c.action("off", &json!(null));
    assert_eq!(c.frame(&at(1.)).0.ops.len(), 1);
    assert_eq!(c.still(), None);
}

#[test]
fn only_a_still_layer_asks_for_nothing_more() {
    let (mut c, _) = start("still(() => rect(0, 0, 9, 9, 'fg'))");
    let d = c.frame(&at(0.)).0;
    assert_eq!((d.ops.len(), d.again), (1, None));
    assert_eq!(c.frame(&at(1.)).0, d);
}

#[test]
fn a_canvas_starts_on_one_thread_and_goes_on_in_another() {
    let begun = thread::spawn(|| {
        let (mut c, _) = start("let n = 0; frame(() => { clear(); circle(10, 10, 4, 'accent'); set('n', ++n) })");
        let first = c.frame(&at(0.)).0;
        (c, first)
    });
    let (mut c, first) = begun.join().unwrap();
    assert!(!first.ops.is_empty());
    assert_eq!(c.frame(&at(1.)), (first, vec![Out::Set { id: "n".into(), value: json!(2) }]));
    let mut red = colors();
    red.insert("accent".into(), "#ff0000".into());
    c.colors(red);
    assert!(matches!(c.frame(&at(2.)).0.ops.last(), Some(Op::Fill { ink: Ink::Flat(ink), .. }) if &**ink == "#ff0000"));
}

#[test]
fn a_throttled_frame_keeps_the_clocks_beat() {
    let now = Arc::new(Mutex::new(10_100.));
    let t = now.clone();
    let clock = Clock { now: Arc::new(move || *t.lock().unwrap()), zone: TimeZone::UTC };
    let (mut c, _) = Canvas::start("let n = 0; frame(() => { clear(); text(++n, 0, 0) }, { fps: 4 }); on('go', () => set('n', n))", &json!({}), colors(), clock, 200., 100.);
    let said = |d: &Drawing| if let Some(Op::Text { t, .. }) = d.ops.last() { t.to_string() } else { String::new() };
    let d = c.frame(&at(0.)).0;
    assert_eq!((said(&d), d.again), ("1".into(), Some(150.)));
    *now.lock().unwrap() = 10_200.;
    let d = c.frame(&at(0.1)).0;
    assert_eq!((said(&d), d.again), ("1".into(), Some(50.)));
    *now.lock().unwrap() = 10_250.;
    let d = c.frame(&at(0.15)).0;
    assert_eq!((said(&d), d.again), ("2".into(), Some(250.)));
    assert_eq!(c.action("go", &json!(null)), [Out::Set { id: "n".into(), value: json!(2) }]);
}

#[test]
fn a_frame_that_never_changes_is_looked_at_less() {
    let (mut c, _) = start("frame(() => { clear(); rect(0, 0, state.x || 1, 1, 'fg') })");
    for i in 0..30 {
        assert_eq!(c.frame(&at(f64::from(i))).0.again, Some(0.));
    }
    assert_eq!(c.frame(&at(31.)).0.again, Some(100.));
    assert_eq!(c.state(&json!({ "x": 5 })), [Out::Draw]);
    let d = c.frame(&at(32.)).0;
    assert_eq!((bounds(&d.ops[1]), d.again), ([0., 0., 5., 1.], Some(0.)));
}

#[test]
fn the_pointer_and_actions_reach_it() {
    let (mut c, _) = start("pointer(p => { set('p', [p.type, p.x, p.y, p.buttons, mouse.down]); if (p.type === 'down') circle(p.x, p.y, 3, 'accent') }); on('wipe', ev => { clear('transparent'); set('by', ev.value) })");
    assert_eq!(c.frame(&at(0.)).0, Drawing::default());
    let p = |kind| Pointer { kind, x: 5., y: 6., pressure: 0.5, buttons: 1 };
    assert_eq!(c.pointer(&p(PointerKind::Down)), [Out::Set { id: "p".into(), value: json!(["down", 5, 6, 1, true]) }, Out::Draw]);
    assert_eq!(c.frame(&at(0.)).0.ops.len(), 1);
    assert_eq!(c.pointer(&p(PointerKind::Up)), [Out::Set { id: "p".into(), value: json!(["up", 5, 6, 1, false]) }]);
    assert_eq!(c.action("wipe", &json!({ "value": 7 })), [Out::Set { id: "by".into(), value: json!(7) }, Out::Draw]);
    assert_eq!(c.frame(&at(0.)).0.ops, []);
}

#[test]
fn a_theme_draws_it_again() {
    let (mut c, _) = start("still(() => rect(0, 0, 9, 9, 'fg')); frame(() => rect(0, 0, 1, 1, linear(0, 0, 1, 1, ['fg', 'accent'])))");
    c.frame(&at(0.));
    assert_eq!(c.colors([("fg".to_string(), "white".to_string()), ("accent".into(), "red".into())].into()), [Out::Draw]);
    let d = c.frame(&at(1.)).0;
    assert_eq!(flat(&d.ops[0]), "#ffffff");
    assert!(matches!(fill(&d.ops[1]).1, Ink::Linear { stops, .. } if &*stops[1].1 == "#ff0000"));
}

#[test]
fn helpers() {
    let d = draw("dots(50, 'fg', 2); grid(50, 'accent'); rect(0, 0, 1, 1, hsl(120, 100, 25))");
    assert_eq!(fill(&d.ops[0]).0.iter().filter(|v| **v == 3.).count(), 4 * 2);
    // lines on whole pixels: x 50, 100, 150 and y 50
    assert_eq!(fill(&d.ops[1]).0[..3], [0., 50., 0.]);
    assert_eq!(bounds(&d.ops[1]), [0., 0., 200., 100.]);
    assert_eq!(flat(&d.ops[2]), "#008000");
}

#[test]
fn mistakes_have_their_line() {
    for (source, message, line) in [
        ("\nfill()", "ReferenceError: 'fill' is not defined", 2),
        ("frame(() => {\n  rect(0, 0, 1, 1, { colour: 'fg' })\n})", "TypeError: rect: unknown option \"colour\" (it takes fill, stroke, width, radius, join, alpha)", 2),
        ("linear(0, 0, 1, 1)", "TypeError: linear: stops must be a list like [[0, \"#fff\"], [1, \"#000\"]] or [\"#fff\", \"#000\"] (got undefined)", 1),
        ("radial(0, 0, -1, ['red'])", "TypeError: radial: a radius can't be negative", 1),
        ("conic(0, 'x', 0, ['red'])", "TypeError: conic: cy must be a number (got \"x\")", 1),
        ("linear(0, 0, 1, 1, ['fg', 'nocolor'])", "TypeError: linear: stop 1's color \"nocolor\" isn't a color", 1),
        ("linear(0, 0, 1, 1, [[2, 'fg']])", "TypeError: linear: stop 0's offset must be a number from 0 to 1 (got 2)", 1),
        ("shape('M0 0 L')", "TypeError: shape: L takes 2 numbers: expected a number at the end", 1),
        ("shape(5)", "TypeError: shape: give it [x, y] points, a list of point lists, or an SVG path string (got number)", 1),
        ("frame(() => { for (let i = 0; i < 100001; i++) rect(0, 0, 1, 1) })", "RangeError: over 100000 draw calls at once: put what doesn't move in still(fn), or draw less", 1),
    ] {
        let f = fault(source);
        assert_eq!((f.message.as_str(), f.line), (message, Some(line)), "{source}");
    }
    assert_eq!(fault("rect(0, 0, 5, 5, 'fg', -1)").message, "RangeError: rect: a radius can't be negative");
}

#[test]
fn a_frame_that_throws_stops() {
    let (mut c, _) = start("frame(t => { clear(); rect(0, 0, 5, 5, 'fg'); if (t > 0) null.x })");
    assert_eq!(c.frame(&at(0.)).0.again, Some(0.));
    let (d, out) = c.frame(&at(1.));
    assert_eq!((d.ops.len(), d.again, out.len()), (2, None, 1));
    let (d, out) = c.frame(&at(2.));
    assert_eq!((d.ops.len(), d.again, out.len()), (2, None, 0));
    assert!(c.alive());
}

#[test]
fn an_endless_frame_is_stopped() {
    let limit = Duration::from_millis(300);
    let (mut c, _) = Canvas::start_within("frame(() => { for (;;) {} })", &json!({}), colors(), Clock::local(TimeZone::system()), (10., 10.), limit);
    let (_, out) = c.frame(&at(0.));
    assert!(matches!(&out[..], [Out::Fault(f)] if f.message.contains("endless loop") && f.line == Some(1)), "{out:?}");
    assert!(!c.alive());
    // one that asks for more painting than there's time for
    let source = "const d = 'M0 0' + 'A9 7 0 0 1 9 4A3 7 0 1 1 0 5'.repeat(200); frame(() => { for (let i = 0; i < 1000; i++) shape(d, { stroke: 'fg', width: 3 }) })";
    let (mut c, _) = Canvas::start_within(source, &json!({}), colors(), Clock::local(TimeZone::system()), (10., 10.), Duration::from_secs(1));
    let (d, out) = c.frame(&at(0.));
    assert!(matches!(&out[..], [Out::Fault(f)] if f.message.contains("too long to paint") || f.message.contains("too much to hold")), "{out:?}");
    assert_eq!(d.again, None);
    assert!(c.alive());
    let f = fault("clear(); for (let i = 0; i < 90000; i++) dots(4, 'fg', 1)");
    assert!(f.message.contains("too much to hold"), "{f:?}");
}

#[test]
fn nonsense_draws_nothing_and_breaks_nothing() {
    let d = draw("rect(); rect(NaN, 0, 1, 1, 'fg'); circle(1, 1, -5, 'fg'); circle('a', 1, 5, 'fg'); line(); path(); path([]); path([[1]], 'fg'); shape([]); shape([[1, 2]], 'fg'); shape([[NaN, 1], ['x', 2]], { stroke: 'fg' }); scale(0); rect(0, 0, 5, 5, 'fg'); text('x', 0, 0); scale(1 / 0); circle(1, 1, 1e300, { stroke: 'fg', width: 1e300 }); rotate(NaN); text('', 1, 1); text(null, NaN, 1); dots(0); grid(-1); shape('M0 0')");
    assert!(d.ops.len() <= 1, "{:?}", d.ops);
}

#[test]
fn its_shape_on_the_wire() {
    let d = draw("rect(0, 0, 1, 2, 'fg'); alpha(.5); text('a', 1, 2, linear(0, 0, 1, 0, ['#fff', '#000']))");
    let got: Value = serde_json::to_value(&d).unwrap();
    assert_eq!(
        got,
        json!({ "ops": [
            { "op": "fill", "d": [0., 0., 0., 1., 1., 0., 1., 1., 2., 1., 0., 2., 3.], "ink": "#111111" },
            { "op": "text", "t": "a", "size": 14., "weight": 500, "family": "sans", "align": "center", "base": "middle", "m": [1., 0., 0., 1., 1., 2.], "ink": { "linear": [0., 0., 1., 0.], "stops": [[0., "#ffffff"], [1., "#000000"]], "m": [1., 0., 0., 1., 0., 0.] }, "alpha": 0.5 },
        ] })
    );
}

#[test]
fn it_says_which_actions_it_hears() {
    let (mut c, out) = start("on('go', () => {})\nframe(() => rect(0, 0, 5, 5), { fps: 4 })");
    assert_eq!(out, []);
    let before = c.frame(&at(0.)).0;
    assert!(c.hears("go") && !c.hears("stop"));
    // asking changes nothing it draws, nor when
    let after = c.frame(&at(0.)).0;
    assert_eq!((before.ops, before.again), (after.ops, after.again));
}
