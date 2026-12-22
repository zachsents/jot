//! The draw API, from the commands a script made (`[op, ...args]`) to ops. It does what the web's
//! `workers/paint.ts` does with a canvas's context, sticky parts and all: a color or a width a context
//! wouldn't take leaves the last one.

use std::collections::HashMap;
use std::ops::Range;
use std::sync::Arc;
use std::time::{Duration, Instant};

use kurbo::{Affine, BezPath, Cap, Circle, Join, Point, Rect, RoundedRect, RoundedRectRadii, Shape, Stroke, StrokeOpts, Vec2};
use serde_json::Value;

use super::color::{hex, opacity};
use super::path::{steps, svg};
use super::{Base, Colors, Family, Ink, Op, Stops, TextAlign};

/// `OPS` in the web's paint.ts, in its order: a command starts with an index into it.
const OPS: [&str; 17] = ["clear", "rect", "circle", "line", "path", "text", "dots", "grid", "shape", "save", "restore", "translate", "rotate", "scale", "alpha", "layer", "begin"];

/// Draw calls one call into a script may make. The guest counts them and says so at the script's line; this
/// holds when a script gets around that. A frame can carry the commands of one other call, so twice.
const CAP: usize = 100_000;
const MAX_SAVES: usize = 256;
/// What a script that never clears may leave behind, before the oldest of it goes.
const MAX_OPS: usize = 20_000;
/// How many numbers its outlines may be in all, painted in one call or left over from many (32 MB).
const MAX_NUMBERS: usize = 8_000_000;
/// A path's corner this sharp is cut off, as on a canvas.
const MITER: f64 = 10.;

type Res<T = ()> = Result<T, String>;

/// A color or a gradient a shape is filled with, before the matrix it's drawn through.
#[derive(Clone)]
enum Paint {
    Flat(Arc<str>),
    Linear([f32; 4], Stops),
    Radial([f32; 6], Stops),
    Conic([f32; 3], Stops),
}

impl Paint {
    fn ink(&self, m: Affine) -> Ink {
        let m = matrix(m);
        match self {
            Paint::Flat(c) => Ink::Flat(c.clone()),
            Paint::Linear(linear, stops) => Ink::Linear { linear: *linear, stops: stops.clone(), m },
            Paint::Radial(radial, stops) => Ink::Radial { radial: *radial, stops: stops.clone(), m },
            Paint::Conic(conic, stops) => Ink::Conic { conic: *conic, stops: stops.clone(), m },
        }
    }

    /// Nothing of it shows, or all of it hides what's behind.
    fn clear(&self) -> bool {
        matches!(self, Paint::Flat(c) if opacity(c) == 0.)
    }
}

fn matrix(m: Affine) -> [f32; 6] {
    m.as_coeffs().map(|v| v as f32)
}

/// A context's settings that `save` keeps.
#[derive(Clone)]
struct Pen {
    m: Affine,
    alpha: f64,
    fill: Paint,
    stroke: Paint,
    width: f64,
    cap: Cap,
    join: Join,
    font: (u16, f64, Family),
    align: TextAlign,
    base: Base,
}

impl Pen {
    fn new() -> Pen {
        let black = Paint::Flat("#000000".into());
        Pen { m: Affine::IDENTITY, alpha: 1., fill: black.clone(), stroke: black, width: 1., cap: Cap::Butt, join: Join::Miter, font: (400, 10., Family::Sans), align: TextAlign::Start, base: Base::Alphabetic }
    }
}

/// A surface: what's painted on it, and its context.
struct Layer {
    ops: Vec<Op>,
    pen: Pen,
    saved: Vec<Pen>,
    /// Saves past the cap: ignored, with their restores.
    extra: usize,
    /// Where each see-through cover fell (an index into `ops`), and how much still shows of what's between
    /// it and the one before.
    faded: Vec<(usize, f32)>,
}

impl Layer {
    fn new() -> Layer {
        Layer { ops: vec![], pen: Pen::new(), saved: vec![], extra: 0, faded: vec![] }
    }

    fn wipe(&mut self) {
        self.ops.clear();
        self.faded.clear();
    }

    /// The whole canvas was painted over, `a` of the way to hiding what's there: what no longer shows goes
    /// (a trail that fades is a few dozen frames, not all of them).
    fn cover(&mut self, a: f32) {
        self.faded.push((self.ops.len(), 1.));
        for (_, t) in &mut self.faded {
            *t *= 1. - a;
        }
        let gone = self.faded.iter().take_while(|(_, t)| *t < 1. / 255.).count();
        if gone > 0 {
            let to = self.faded[gone - 1].0;
            self.ops.drain(..to);
            self.faded.drain(..gone);
            for (i, _) in &mut self.faded {
                *i -= to;
            }
        }
    }

    /// For a script that never clears: what's painted again just as it was hides what it was, and past a
    /// great many ops the oldest go.
    fn prune(&mut self) -> bool {
        let size = |op: &Op| if let Op::Fill { d, .. } = op { d.len() } else { 0 };
        let mut held: usize = self.ops.iter().map(size).sum();
        if self.ops.len() < 2_000 && held < MAX_NUMBERS {
            return false;
        }
        let mut seen: HashMap<(Arc<str>, usize, [u32; 4]), ()> = HashMap::new();
        let mut keep = vec![true; self.ops.len()];
        for (i, op) in self.ops.iter().enumerate().rev() {
            if let Op::Fill { d, ink: Ink::Flat(c), alpha: None } = op
                && opacity(c) == 1.
            {
                let at = |k: usize| d.get(k).copied().unwrap_or_default().to_bits();
                let sum = d.iter().fold(0u32, |h, v| h.rotate_left(5) ^ v.to_bits().wrapping_mul(0x9e37_79b9));
                keep[i] = seen.insert((c.clone(), d.len(), [at(1), at(2), at(d.len() / 2), sum]), ()).is_none();
            }
        }
        let over = keep.iter().filter(|k| **k).count().saturating_sub(MAX_OPS);
        for k in keep.iter_mut().filter(|k| **k).take(over) {
            *k = false;
        }
        held -= self.ops.iter().zip(&keep).filter(|(_, k)| !**k).map(|(op, _)| size(op)).sum::<usize>();
        for (op, k) in self.ops.iter().zip(&mut keep).filter(|(_, k)| **k) {
            if held < MAX_NUMBERS {
                break;
            }
            held -= size(op);
            *k = false;
        }
        let mut before = 0;
        let mut marks = self.faded.iter_mut().peekable();
        for (i, k) in keep.iter().enumerate() {
            while let Some((at, _)) = marks.next_if(|(at, _)| *at == i) {
                *at = before;
            }
            before += usize::from(*k);
        }
        marks.for_each(|(at, _)| *at = before);
        let mut k = keep.iter();
        self.ops.retain(|_| k.next().is_none_or(|k| *k));
        keep.contains(&false)
    }
}

/// The canvas a script draws on and its still layer.
pub struct Board {
    w: f32,
    h: f32,
    /// How far an outline may stray from its shape, in points.
    fine: f64,
    limit: Duration,
    main: Layer,
    layer: Layer,
    /// The still layer holds a drawing (frames start from it), and which one it is.
    layered: bool,
    seq: u64,
    /// Where the still layer is in `main`.
    under: Option<Range<usize>>,
    /// What's on `main` is one frame's: it was wiped as it began, or in it.
    fresh: bool,
    paints: HashMap<String, Option<Paint>>,
    paths: HashMap<String, Arc<BezPath>>,
}

impl Board {
    pub fn new(w: f32, h: f32, limit: Duration) -> Board {
        Board { w, h, fine: 0.05, limit, main: Layer::new(), layer: Layer::new(), layered: false, seq: 0, under: None, fresh: false, paints: HashMap::new(), paths: HashMap::new() }
    }

    pub fn ops(&self) -> &[Op] {
        &self.main.ops
    }

    pub fn size(&self) -> (f32, f32) {
        (self.w, self.h)
    }

    pub fn still(&self) -> Option<(u64, Range<usize>)> {
        self.under.clone().map(|r| (self.seq, r))
    }

    pub fn whole(&self) -> bool {
        self.fresh
    }

    pub fn recolor(&mut self) {
        self.paints.clear();
    }

    /// Pixels in a point: outlines are as fine as they need.
    pub fn scale(&mut self, scale: f32) {
        self.fine = 0.1 / f64::from(if scale > 0. { scale.clamp(1., 8.) } else { 2. });
    }

    /// A new size empties it.
    pub fn resize(&mut self, w: f32, h: f32) -> bool {
        if (w, h) == (self.w, self.h) {
            return false;
        }
        (self.w, self.h, self.layered, self.under, self.fresh) = (w, h, false, None, false);
        self.main = Layer::new();
        self.layer = Layer::new();
        true
    }

    /// The commands of a call: a leading `layer` repaints the still layer (null drops it), `begin` starts a
    /// frame over it, and without one they're painted on what's there.
    pub fn replay(&mut self, json: &str, colors: &Colors) -> Res {
        let cmds: Vec<Vec<Value>> = serde_json::from_str(json).map_err(|_| "the drawing isn't one: its commands don't read back".to_string())?;
        let until = Instant::now() + self.limit;
        let mut at = 0;
        let mut frame = false;
        for c in &cmds {
            match name(c) {
                Some("layer") => {
                    self.layered = c.get(1).is_some_and(Value::is_array);
                    self.seq += 1;
                    self.layer.wipe();
                    if let Some(Value::Array(list)) = c.get(1) {
                        let list = list.iter().filter_map(|c| c.as_array().map(Vec::as_slice));
                        let mut layer = std::mem::replace(&mut self.layer, Layer::new());
                        let r = self.run(&mut layer, None, list, until, colors);
                        self.layer = layer;
                        r?;
                    }
                }
                Some("begin") => frame = true,
                _ => break,
            }
            at += 1;
        }
        if !frame && at == cmds.len() {
            return Ok(());
        }
        let mut main = std::mem::replace(&mut self.main, Layer::new());
        let mut under = None;
        if frame && self.layered {
            main.wipe();
            main.ops.extend_from_slice(&self.layer.ops);
            under = Some(0..main.ops.len());
            self.fresh = true;
        } else if frame {
            self.fresh = false;
        }
        let r = self.run(&mut main, under, cmds[at..].iter().map(Vec::as_slice), until, colors);
        // only what builds up from one call to the next needs thinning
        if !(frame && self.fresh) && main.prune() {
            self.under = None;
        }
        self.main = main;
        r
    }

    /// One batch of drawing on a layer: from the base transform and full alpha, its saves restored after.
    /// `under` is where the still layer is in it, which `clear` leaves.
    fn run<'a>(&mut self, layer: &mut Layer, under: Option<Range<usize>>, cmds: impl Iterator<Item = &'a [Value]>, until: Instant, colors: &Colors) -> Res {
        let framed = under.is_some();
        (layer.pen.m, layer.pen.alpha, layer.extra) = (Affine::IDENTITY, 1., 0);
        let mut p = Painter { b: self, l: layer, under, wiped: false, colors, made: 0 };
        let mut r = Ok(());
        for (n, c) in cmds.enumerate() {
            if n >= 2 * CAP {
                r = Err(format!("RangeError: over {CAP} draw calls at once: put what doesn't move in still(fn), or draw less"));
                break;
            }
            // one is quick; a hundred thousand of the longest path aren't
            if Instant::now() > until {
                r = Err("the drawing took too long to paint, so it was stopped: put what doesn't move in still(fn), or draw less".to_string());
                break;
            }
            if p.made > MAX_NUMBERS {
                r = Err("the drawing is too much to hold, so it was stopped: its paths have millions of points, draw fewer or simpler ones".to_string());
                break;
            }
            r = p.draw(c);
            if r.is_err() {
                break;
            }
        }
        let (under, wiped) = (p.under, p.wiped);
        if let Some(first) = layer.saved.drain(..).next() {
            layer.pen = first;
        }
        if framed || wiped {
            self.under = under;
            self.fresh |= wiped;
        }
        r
    }
}

fn name(c: &[Value]) -> Option<&'static str> {
    c.first().and_then(Value::as_u64).and_then(|i| OPS.get(i as usize)).copied()
}

/// An argument that isn't there, or that JSON made null of, is undefined.
fn arg(c: &[Value], i: usize) -> Option<&Value> {
    c.get(i).filter(|v| !v.is_null())
}

/// JavaScript's `Number(v)`, as a canvas's own calls read what they're given.
fn number(v: Option<&Value>) -> f64 {
    match v {
        Some(Value::Number(n)) => n.as_f64().unwrap_or(f64::NAN),
        Some(Value::Bool(b)) => f64::from(u8::from(*b)),
        Some(Value::String(s)) if s.trim().is_empty() => 0.,
        Some(Value::String(s)) => s.trim().parse().unwrap_or(f64::NAN),
        _ => f64::NAN,
    }
}

/// A number, and nothing that would only become one.
fn num(v: Option<&Value>, d: f64) -> f64 {
    v.and_then(Value::as_f64).unwrap_or(d)
}

fn unit(v: Option<&Value>) -> f64 {
    num(v, 1.).clamp(0., 1.)
}

/// JavaScript's `String(v)`.
fn string(v: Option<&Value>) -> String {
    match v {
        None => "undefined".into(),
        Some(Value::String(s)) => s.clone(),
        Some(Value::Array(a)) => a.iter().map(|v| if v.is_null() { String::new() } else { string(Some(v)) }).collect::<Vec<_>>().join(","),
        Some(Value::Object(_)) => "[object Object]".into(),
        Some(v) => v.to_string(),
    }
}

fn none(v: Option<&Value>) -> bool {
    match v {
        None | Some(Value::Null | Value::Bool(false)) => true,
        Some(Value::String(s)) => s == "none",
        _ => false,
    }
}

fn kind(v: &Value) -> Option<(&'static str, &Vec<Value>)> {
    ["linear", "radial", "conic"].into_iter().find_map(|k| v.get(k).and_then(Value::as_array).map(|a| (k, a)))
}

fn options(v: Option<&Value>) -> Option<&Value> {
    v.filter(|v| v.is_object() && kind(v).is_none())
}

fn cap(v: Option<&Value>) -> Option<Cap> {
    match v?.as_str()? {
        "butt" => Some(Cap::Butt),
        "round" => Some(Cap::Round),
        "square" => Some(Cap::Square),
        _ => None,
    }
}

fn join(v: Option<&Value>) -> Option<Join> {
    match v?.as_str()? {
        "miter" => Some(Join::Miter),
        "round" => Some(Join::Round),
        "bevel" => Some(Join::Bevel),
        _ => None,
    }
}

/// One of the families there are, by its own name or by the CSS list's first that says which it is.
fn family(v: Option<&Value>) -> Family {
    let Some(s) = v.and_then(Value::as_str) else { return Family::Sans };
    let list = s.to_ascii_lowercase();
    list.split(',')
        .find_map(|f| {
            let f = f.trim().trim_matches(['"', '\'']);
            let has = |words: &[&str]| words.iter().any(|w| f.contains(w));
            if has(&["rounded", "nunito"]) {
                Some(Family::Rounded)
            } else if has(&["mono", "menlo", "consolas", "courier", "code"]) {
                Some(Family::Mono)
            } else if has(&["sans", "helvetica", "arial", "system", "inter", "verdana", "segoe", "roboto"]) {
                Some(Family::Sans)
            } else if has(&["serif", "georgia", "times", "garamond", "palatino", "baskerville", "didot", "new york"]) {
                Some(Family::Serif)
            } else {
                None
            }
        })
        .unwrap_or_default()
}

fn weight(v: Option<&Value>) -> u16 {
    match v {
        Some(Value::Number(n)) if n.as_f64().is_some_and(|n| (1. ..=1000.).contains(&n)) => n.as_f64().unwrap_or(500.).round() as u16,
        Some(Value::String(s)) => match s.as_str() {
            "normal" => 400,
            "bold" | "bolder" => 700,
            "lighter" => 100,
            s => s.parse().ok().filter(|n| (1..=999).contains(n)).unwrap_or(500),
        },
        _ => 500,
    }
}

/// What's in a value, cut short, for a message.
fn show(v: Option<&Value>) -> String {
    let s = v.map_or("undefined".into(), Value::to_string);
    if s.chars().count() > 40 { s.chars().take(40).chain(['…']).collect() } else { s }
}

/// Stop `i` of a list: its offset and its color, or neither when it isn't one.
fn stop(stops: &[Value], i: usize) -> Option<(&Value, f64, &Value)> {
    match &stops[i] {
        c @ Value::String(_) => Some((c, if stops.len() > 1 { i as f64 / (stops.len() - 1) as f64 } else { 0. }, c)),
        Value::Array(a) if a.len() == 2 => Some((&a[0], a[0].as_f64().unwrap_or(f64::NAN), &a[1])),
        _ => None,
    }
}

/// A color by the name the host gave it, or any other.
fn named(c: &str, colors: &Colors) -> Option<Arc<str>> {
    hex(colors.get(c).filter(|c| !c.is_empty()).map_or(c, String::as_str))
}

/// A gradient, or what's wrong with it.
fn gradient(v: &Value, colors: &Colors) -> Res<Paint> {
    let Some((kind, a)) = kind(v) else { return Err(format!("not a paint ({}): make one with linear(...), radial(...) or conic(...)", show(Some(v)))) };
    let names: &[&str] = match kind {
        "linear" => &["x0", "y0", "x1", "y1"],
        "radial" => &["cx", "cy", "r", "fx", "fy", "fr"],
        _ => &["cx", "cy", "angle"],
    };
    let mut n = [0f64; 6];
    for (i, name) in names.iter().enumerate() {
        let v = a.get(i).filter(|v| !v.is_null());
        n[i] = match v.and_then(Value::as_f64) {
            Some(x) => x,
            None if v.is_none() && kind == "radial" && i > 2 => [0., 0., 0., n[0], n[1], 0.][i],
            None => return Err(format!("{kind}: {name} must be a number (got {})", show(a.get(i)))),
        };
    }
    if kind == "radial" && (n[2] < 0. || n[5] < 0.) {
        return Err("radial: a radius can't be negative".into());
    }
    let list = v.get("stops");
    let Some(stops) = list.and_then(Value::as_array).filter(|s| !s.is_empty()) else {
        return Err(format!("{kind}: stops must be a list like [[0, \"#fff\"], [1, \"#000\"]] or [\"#fff\", \"#000\"] (got {})", show(list)));
    };
    if stops.len() > 64 {
        return Err(format!("{kind}: at most 64 stops (got {})", stops.len()));
    }
    let mut out = Vec::with_capacity(stops.len());
    for i in 0..stops.len() {
        let Some((said, o, c)) = stop(stops, i) else { return Err(format!("{kind}: stop {i} must be [offset, color] or a color (got {})", show(stops.get(i)))) };
        if !(0. ..=1.).contains(&o) {
            return Err(format!("{kind}: stop {i}'s offset must be a number from 0 to 1 (got {})", show(Some(said))));
        }
        let Some(c) = c.as_str().and_then(|c| named(c, colors)) else { return Err(format!("{kind}: stop {i}'s color {} isn't a color", show(Some(c)))) };
        out.push((o as f32, c));
    }
    // a context keeps them in order of offset, equal ones as they were added
    out.sort_by(|a, b| a.0.total_cmp(&b.0));
    let (n, stops) = (n.map(|v| v as f32), Stops::from(out));
    Ok(match kind {
        "linear" => Paint::Linear([n[0], n[1], n[2], n[3]], stops),
        "radial" => Paint::Radial(n, stops),
        _ => Paint::Conic([n[0], n[1], n[2]], stops),
    })
}

/// The guest's checks: "paint" takes a gradient as JSON, "path" a path string. What's wrong, or "".
pub fn problem(kind: &str, value: &str, colors: &Colors) -> String {
    if kind == "path" {
        return svg(value).err().unwrap_or_default();
    }
    if value.len() > 20_000 {
        return "that gradient is too big: at most 64 stops".into();
    }
    match serde_json::from_str(value) {
        Ok(v) => gradient(&v, colors).err().unwrap_or_default(),
        Err(_) => "not a paint: make one with linear(...), radial(...) or conic(...)".into(),
    }
}

struct Painter<'a> {
    b: &'a mut Board,
    l: &'a mut Layer,
    under: Option<Range<usize>>,
    wiped: bool,
    colors: &'a Colors,
    /// Numbers in the outlines made so far.
    made: usize,
}

impl Painter<'_> {
    /// A color argument; none when a context would keep the one it has.
    fn paint(&mut self, v: Option<&Value>) -> Option<Paint> {
        match v {
            Some(Value::String(s)) => {
                if let Some(p) = self.b.paints.get(s) {
                    return p.clone();
                }
                let p = hex(self.colors.get(s).map_or(s, |c| c)).map(Paint::Flat);
                if self.b.paints.len() > 4096 {
                    self.b.paints.clear();
                }
                self.b.paints.insert(s.clone(), p.clone());
                p
            }
            Some(v) if kind(v).is_some() => gradient(v, self.colors).ok(),
            _ => Some(Paint::Flat("#888888".into())),
        }
    }

    fn fill_with(&mut self, v: Option<&Value>) {
        if let Some(p) = self.paint(v) {
            self.l.pen.fill = p;
        }
    }

    fn stroke_with(&mut self, v: Option<&Value>, width: f64) {
        if let Some(p) = self.paint(v) {
            self.l.pen.stroke = p;
        }
        if width.is_finite() && width > 0. {
            self.l.pen.width = width;
        }
    }

    fn put(&mut self, path: &BezPath, paint: &Paint, alpha: f64) {
        let alpha = alpha * self.l.pen.alpha;
        if alpha <= 0. || paint.clear() {
            return;
        }
        let m = self.l.pen.m;
        // squashed to a line, there's nothing of it to see
        if m.determinant() == 0. {
            return;
        }
        if let Some(d) = steps(path, m) {
            self.made += d.len();
            self.l.ops.push(Op::Fill { d, ink: paint.ink(m), alpha: (alpha < 1.).then_some(alpha as f32) });
        }
    }

    fn fill(&mut self, path: &BezPath, alpha: f64) {
        let paint = self.l.pen.fill.clone();
        self.put(path, &paint, alpha);
    }

    fn stroke(&mut self, path: &BezPath, alpha: f64) {
        let pen = &self.l.pen;
        let [a, b, c, d, ..] = pen.m.as_coeffs();
        // the stroke is made before the matrix, so what strays in it strays as much further as it's scaled
        let scale = a.hypot(b).max(c.hypot(d));
        if !(scale > 0. && scale.is_finite()) {
            return;
        }
        // as fine as it's drawn, but no finer than a millionth of it: something vast is one curve, not a billion
        let r = path.bounding_box().inflate(pen.width, pen.width);
        let far = [r.x0, r.y0, r.x1, r.y1].iter().fold(0f64, |m, v| m.max(v.abs()));
        if far.is_nan() || far >= 1e9 {
            return;
        }
        let fine = (self.b.fine / scale).min(pen.width / 4.).max(far * 1e-6);
        let style = Stroke { width: pen.width, join: pen.join, miter_limit: MITER, start_cap: pen.cap, end_cap: pen.cap, ..Stroke::default() };
        let paint = pen.stroke.clone();
        self.put(&kurbo::stroke(path.elements().iter().copied(), &style, &StrokeOpts::default(), fine), &paint, alpha);
    }

    /// Fills and strokes a path as options say.
    fn finish(&mut self, o: &Value, path: &BezPath) {
        let a = unit(o.get("alpha"));
        if a <= 0. {
            return;
        }
        let ink = Value::from("fg");
        let fill = fill_of(o, &ink);
        if !none(fill) {
            self.fill_with(fill);
            self.fill(path, a);
        }
        if !none(o.get("stroke")) {
            self.stroke_with(o.get("stroke"), num(o.get("width"), 1.));
            self.l.pen.join = join(o.get("join")).unwrap_or(Join::Miter);
            self.l.pen.cap = cap(o.get("cap")).unwrap_or(Cap::Butt);
            self.stroke(path, a);
        }
    }

    fn draw(&mut self, c: &[Value]) -> Res {
        let n = |i: usize| number(arg(c, i));
        match name(c) {
            Some("clear") => self.clear(arg(c, 1)),
            Some("rect") => {
                let opts = options(arg(c, 5));
                let r = match opts {
                    Some(o) => [num(o.get("radius"), 0.).max(0.); 4],
                    None => radii(arg(c, 6))?,
                };
                if opts.is_none() {
                    self.fill_with(arg(c, 5));
                }
                let rect = [n(1), n(2), n(3), n(4)];
                if rect.iter().any(|v| !v.is_finite()) {
                    return Ok(());
                }
                let path = round_rect(rect, r, self.b.fine);
                match opts {
                    Some(o) => self.finish(o, &path),
                    None => {
                        if r == [0.; 4] {
                            self.covers(rect);
                        }
                        self.fill(&path, 1.);
                    }
                }
            }
            Some("circle") => {
                let r = n(3).max(if n(3).is_nan() { f64::NAN } else { 0. });
                let path = if [n(1), n(2), r].iter().all(|v| v.is_finite()) && r > 0. { ring(Point::new(n(1), n(2)), r, self.b.fine) } else { BezPath::new() };
                if let Some(o) = options(arg(c, 4)) {
                    self.finish(o, &path);
                } else if arg(c, 5).is_some_and(|v| v.as_f64() != Some(0.) && !none(Some(v))) {
                    self.stroke_with(arg(c, 4), n(5));
                    self.stroke(&path, 1.);
                } else {
                    self.fill_with(arg(c, 4));
                    self.fill(&path, 1.);
                }
            }
            Some("line") => {
                let o = options(arg(c, 5));
                let (a, ends) = o.map_or((1., Cap::Round), |o| (unit(o.get("alpha")), cap(o.get("cap")).unwrap_or(Cap::Round)));
                if a <= 0. {
                    return Ok(());
                }
                let w = match o {
                    Some(o) => num(o.get("width"), 1.),
                    None => arg(c, 6).map_or(1., |v| number(Some(v))),
                };
                self.stroke_with(ink(o, arg(c, 5)), w);
                self.l.pen.cap = ends;
                let (p, q) = (Point::new(n(1), n(2)), Point::new(n(3), n(4)));
                if p.is_finite() && q.is_finite() {
                    self.segment(p, q, a);
                }
            }
            Some("path") => self.curve(c),
            Some("text") => self.text(c),
            Some("dots") => {
                let gap = spacing(arg(c, 1), 20.);
                self.fill_with(arg(c, 2).or(Some(&Value::from("line"))));
                let r = arg(c, 3).map_or(1., |v| number(Some(v)));
                let mut p = BezPath::new();
                let mut x = gap / 2.;
                while x < f64::from(self.b.w) && r.is_finite() {
                    let mut y = gap / 2.;
                    while y < f64::from(self.b.h) {
                        p.extend(Rect::from_origin_size((x - r / 2., y - r / 2.), (r * 1.2, r * 1.2)).path_elements(1.));
                        y += gap;
                    }
                    x += gap;
                }
                self.fill(&p, 1.);
            }
            Some("grid") => {
                let gap = spacing(arg(c, 1), 24.);
                self.stroke_with(arg(c, 2).or(Some(&Value::from("line"))), 1.);
                let (w, h) = (f64::from(self.b.w), f64::from(self.b.h));
                // each line, a point wide, is a rectangle
                let mut p = BezPath::new();
                let mut x = gap;
                while x < w {
                    p.extend(Rect::new(js_round(x), 0., js_round(x) + 1., h).path_elements(1.));
                    x += gap;
                }
                let mut y = gap;
                while y < h {
                    p.extend(Rect::new(0., js_round(y), w, js_round(y) + 1.).path_elements(1.));
                    y += gap;
                }
                let paint = self.l.pen.stroke.clone();
                self.put(&p, &paint, 1.);
            }
            Some("shape") => self.shape(arg(c, 1), arg(c, 2))?,
            Some("save") => {
                if self.l.saved.len() >= MAX_SAVES {
                    self.l.extra += 1;
                } else {
                    self.l.saved.push(self.l.pen.clone());
                }
            }
            Some("restore") => {
                if self.l.extra > 0 {
                    self.l.extra -= 1;
                } else if let Some(p) = self.l.saved.pop() {
                    self.l.pen = p;
                }
            }
            Some("translate") => self.l.pen.m *= Affine::translate((num(arg(c, 1), 0.), num(arg(c, 2), 0.))),
            Some("rotate") => self.l.pen.m *= Affine::rotate(num(arg(c, 1), 0.)),
            Some("scale") => {
                let x = num(arg(c, 1), 1.);
                self.l.pen.m *= Affine::scale_non_uniform(x, num(arg(c, 2), x));
            }
            Some("alpha") => self.l.pen.alpha = unit(arg(c, 1)),
            _ => {}
        }
        Ok(())
    }

    /// Fills the canvas whatever it's drawn through. In a frame over a still layer, the layer stays: it goes
    /// back on top of the fill.
    fn clear(&mut self, c: Option<&Value>) {
        let empties = matches!(c, Some(Value::String(s)) if s == "transparent" || s == "none");
        let paint = self.paint(c.or(Some(&Value::from("surface")))).unwrap_or_else(|| self.l.pen.fill.clone());
        let alpha = self.l.pen.alpha;
        let hides = !empties && alpha == 1. && opaque(&paint);
        if empties || hides {
            self.l.wipe();
            self.wiped = true;
        } else if let Paint::Flat(c) = &paint {
            self.l.cover(opacity(c) * alpha as f32);
        }
        if !empties && alpha > 0. && !paint.clear() {
            let r = Rect::new(0., 0., self.b.w.into(), self.b.h.into()).to_path(1.);
            if let Some(d) = steps(&r, Affine::IDENTITY) {
                self.l.ops.push(Op::Fill { d, ink: paint.ink(Affine::IDENTITY), alpha: (alpha < 1.).then_some(alpha as f32) });
            }
        }
        if self.under.is_some() {
            let from = self.l.ops.len();
            self.l.ops.extend_from_slice(&self.b.layer.ops);
            self.under = Some(from..self.l.ops.len());
        }
    }

    /// A plain rectangle about to be filled: over the whole canvas, it hides or fades what's there.
    fn covers(&mut self, [x, y, w, h]: [f64; 4]) {
        let pen = &self.l.pen;
        let [_, b, c, _, _, _] = pen.m.as_coeffs();
        let Paint::Flat(color) = &pen.fill else { return };
        let a = opacity(color) * pen.alpha as f32;
        let r = pen.m.transform_rect_bbox(Rect::new(x, y, x + w, y + h).abs());
        if a == 0. || b != 0. || c != 0. || r.x0 > 0. || r.y0 > 0. || r.x1 < self.b.w.into() || r.y1 < self.b.h.into() {
            return;
        }
        if a == 1. && self.under.is_none() {
            self.l.wipe();
            self.wiped = true;
        } else if self.under.is_none() {
            self.l.cover(a);
        }
    }

    /// A straight line; one with no length is a dot, where its ends are round or square.
    fn segment(&mut self, p: Point, q: Point, alpha: f64) {
        if p != q {
            let mut path = BezPath::new();
            path.move_to(p);
            path.line_to(q);
            return self.stroke(&path, alpha);
        }
        let (r, paint) = (self.l.pen.width / 2., self.l.pen.stroke.clone());
        let dot = match self.l.pen.cap {
            Cap::Butt => return,
            Cap::Round => ring(p, r, self.b.fine),
            Cap::Square => Rect::from_center_size(p, (r * 2., r * 2.)).to_path(1.),
        };
        self.put(&dot, &paint, alpha);
    }

    /// `path`: a stroke smoothed through its points.
    fn curve(&mut self, c: &[Value]) {
        let Some(Value::Array(pts)) = arg(c, 1) else { return };
        if pts.is_empty() {
            return;
        }
        let o = options(arg(c, 2));
        let (mut a, mut ends, mut corner) = (1., Cap::Round, Join::Round);
        let mut w = arg(c, 3).map_or(2., |v| number(Some(v)));
        if let Some(o) = o {
            (a, w) = (unit(o.get("alpha")), num(o.get("width"), 2.));
            (ends, corner) = (cap(o.get("cap")).unwrap_or(Cap::Round), join(o.get("join")).unwrap_or(Join::Round));
        }
        if a <= 0. {
            return;
        }
        let color = ink(o, arg(c, 2));
        self.stroke_with(color, w);
        self.fill_with(color);
        (self.l.pen.cap, self.l.pen.join) = (ends, corner);
        let at: Vec<Point> = pts.iter().map(point).collect();
        if let [p] = at[..] {
            if p.is_finite() && w.is_finite() && w > 0. {
                self.fill(&ring(p, w / 2., self.b.fine), a);
            }
            return;
        }
        let mut path = BezPath::new();
        let whole = at.iter().copied().filter(|p| p.is_finite()).collect::<Vec<_>>();
        let [first, mid @ .., last] = &whole[..] else { return };
        if whole.iter().all(|p| p == first) {
            return self.segment(*first, *first, a);
        }
        path.move_to(*first);
        for (i, p) in mid.iter().enumerate() {
            path.quad_to(*p, p.midpoint(whole[i + 2]));
        }
        path.line_to(*last);
        self.stroke(&path, a);
    }

    /// A polygon, polyline, several of them, or SVG path data; filled, stroked or both.
    fn shape(&mut self, pts: Option<&Value>, o: Option<&Value>) -> Res {
        let filled;
        let opts = match options(o) {
            Some(o) => o,
            None => {
                filled = serde_json::json!({ "fill": o.unwrap_or(&Value::from("fg")) });
                &filled
            }
        };
        let path = match pts {
            Some(Value::String(d)) => {
                if let Some(p) = self.b.paths.get(d) {
                    p.clone()
                } else {
                    let p = Arc::new(svg(d).map_err(|m| format!("TypeError: shape: {m}"))?);
                    if d.len() <= 8000 {
                        if self.b.paths.len() >= 256 {
                            self.b.paths.clear();
                        }
                        self.b.paths.insert(d.clone(), p.clone());
                    }
                    p
                }
            }
            Some(Value::Array(pts)) => {
                let ink = Value::from("fg");
                // filled, it closes; only stroked, it stays open unless `close: true`
                let close = opts.get("close").filter(|v| !v.is_null()).map_or(!none(fill_of(opts, &ink)), truthy);
                Arc::new(trace(pts, close))
            }
            v => return Err(format!("TypeError: shape: give it [x, y] points, a list of point lists, or an SVG path string (got {})", show(v))),
        };
        self.finish(opts, &path);
        Ok(())
    }

    fn text(&mut self, c: &[Value]) {
        let t: Arc<str> = string(arg(c, 1)).replace(['\n', '\r', '\t', '\x0b', '\x0c'], " ").into();
        let at = Vec2::new(number(arg(c, 2)), number(arg(c, 3)));
        let fg = Value::from("fg");
        let mut width = None;
        let (mut m, mut a, mut turned) = (self.l.pen.m * Affine::translate(at), 1., false);
        if let Some(o) = options(arg(c, 4)) {
            a = unit(o.get("alpha"));
            if a <= 0. {
                return;
            }
            let size = num(o.get("size"), 14.);
            if size >= 0. {
                self.l.pen.font = (weight(o.get("weight")), size, family(o.get("family")));
            }
            self.l.pen.align = match o.get("align").and_then(Value::as_str) {
                Some("left" | "start") => TextAlign::Start,
                Some("right" | "end") => TextAlign::End,
                _ => TextAlign::Center,
            };
            self.l.pen.base = match o.get("baseline").and_then(Value::as_str) {
                Some("alphabetic" | "baseline") => Base::Alphabetic,
                Some("top" | "hanging") => Base::Top,
                Some("bottom" | "ideographic") => Base::Bottom,
                _ => Base::Middle,
            };
            self.fill_with(o.get("color").filter(|v| !v.is_null()).or(Some(&fg)));
            let turn = num(o.get("rotate"), 0.);
            width = o.get("width").and_then(Value::as_f64).filter(|w| *w > 0.).map(|w| w as f32);
            m *= Affine::rotate(turn);
            // drawn about its own point: a gradient's points are from there too
            turned = turn != 0. || width.is_some() || a < 1.;
        } else {
            self.fill_with(arg(c, 4).or(Some(&fg)));
            let size = arg(c, 5).map_or(14., |v| number(Some(v)));
            if size.is_finite() && size >= 0. {
                self.l.pen.font = (500, size, Family::Sans);
            }
            match arg(c, 6).map(|v| v.as_str()) {
                None | Some(Some("center")) => self.l.pen.align = TextAlign::Center,
                Some(Some("left" | "start")) => self.l.pen.align = TextAlign::Start,
                Some(Some("right" | "end")) => self.l.pen.align = TextAlign::End,
                _ => {}
            }
            self.l.pen.base = Base::Middle;
        }
        let pen = &self.l.pen;
        let (weight, size, family) = pen.font;
        let alpha = pen.alpha * a;
        if t.trim().is_empty() || size == 0. || alpha <= 0. || pen.fill.clear() || !m.is_finite() || m.determinant() == 0. {
            return;
        }
        let ink = pen.fill.ink(if turned { m } else { pen.m });
        self.l.ops.push(Op::Text { t, size: size as f32, weight, family, align: pen.align, base: pen.base, width, m: matrix(m), ink, alpha: (alpha < 1.).then_some(alpha as f32) });
    }
}

/// A line's color: its options' (the ink, unless they say), or the argument in their place.
fn ink<'a>(o: Option<&'a Value>, v: Option<&'a Value>) -> Option<&'a Value> {
    static FG: std::sync::LazyLock<Value> = std::sync::LazyLock::new(|| Value::from("fg"));
    match o {
        Some(o) => o.get("color").filter(|v| !v.is_null()).or(Some(&FG)),
        None => v,
    }
}

/// A shape's fill: its `fill`, or the ink color when it has neither a fill nor a stroke.
fn fill_of<'a>(o: &'a Value, ink: &'a Value) -> Option<&'a Value> {
    match o.get("fill") {
        None if none(o.get("stroke")) => Some(ink),
        v => v,
    }
}

fn truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64() != Some(0.),
        Value::String(s) => !s.is_empty(),
        _ => true,
    }
}

fn opaque(p: &Paint) -> bool {
    match p {
        Paint::Flat(c) => opacity(c) == 1.,
        // a radial one leaves what's outside its cone, now and then
        Paint::Linear(_, s) | Paint::Conic(_, s) => s.iter().all(|(_, c)| opacity(c) == 1.),
        Paint::Radial(..) => false,
    }
}

fn point(v: &Value) -> Point {
    let at = |i: usize| v.get(i).map_or(f64::NAN, |v| if v.is_null() { 0. } else { number(Some(v)) });
    Point::new(at(0), at(1))
}

/// Points, or a list of point lists: one path of many pieces, so a single stroke where they cross.
fn trace(pts: &[Value], close: bool) -> BezPath {
    let many = pts.first().and_then(|l| l.get(0)).is_some_and(Value::is_array);
    let mut p = BezPath::new();
    let mut piece = |l: &[Value]| {
        let at = l.iter().filter(|q| q.is_array()).map(point).filter(|p| p.is_finite());
        let mut n = 0;
        for q in at {
            if n == 0 { p.move_to(q) } else { p.line_to(q) }
            n += 1;
        }
        if close && n > 1 {
            p.close_path();
        }
    };
    if many { pts.iter().filter_map(Value::as_array).for_each(|l| piece(l)) } else { piece(pts) }
    p
}

/// The least a curve that stands for a circle may stray from it, of its radius: seven curves to one at most,
/// however vast it is.
const ROUND: f64 = 1e-5;

fn ring(at: Point, r: f64, fine: f64) -> BezPath {
    Circle::new(at, r).to_path((fine / 4.).max(r * ROUND))
}

/// `Number(v) || d`, and no closer than 2.
fn spacing(v: Option<&Value>, d: f64) -> f64 {
    let n = number(v);
    if n.is_finite() && n != 0. { n.max(2.) } else { d }
}

fn js_round(v: f64) -> f64 {
    (v + 0.5).floor()
}

/// `roundRect`'s radii: one, or a list for the corners from the top left round.
fn radii(v: Option<&Value>) -> Res<[f64; 4]> {
    let at = |v: &Value| match number(Some(v)) {
        r if r < 0. => Err("RangeError: rect: a radius can't be negative".to_string()),
        r => Ok(if r.is_finite() { r } else { 0. }),
    };
    Ok(match v {
        Some(Value::Array(l)) => match &l[..] {
            [a] => [at(a)?; 4],
            [a, b] => [at(a)?, at(b)?, at(a)?, at(b)?],
            [a, b, c] => [at(a)?, at(b)?, at(c)?, at(b)?],
            [a, b, c, d] => [at(a)?, at(b)?, at(c)?, at(d)?],
            _ => return Err("RangeError: rect: a radius is a number, or a list of 1 to 4 of them".into()),
        },
        Some(v) => [at(v)?; 4],
        None => [0.; 4],
    })
}

fn round_rect([x, y, w, h]: [f64; 4], [a, b, c, d]: [f64; 4], fine: f64) -> BezPath {
    let r = Rect::new(x, y, x + w, y + h);
    if [a, b, c, d] == [0.; 4] || w == 0. || h == 0. {
        // as it's given: one drawn backward still strokes and fills the same
        return r.abs().to_path(1.);
    }
    // corners that don't fit all shrink alike
    let (wide, tall) = (w.abs(), h.abs());
    let fit = [a + b, c + d].iter().map(|s| wide / s).chain([b + c, d + a].iter().map(|s| tall / s)).fold(1f64, f64::min);
    let (mut a, mut b, mut c, mut d) = (a * fit, b * fit, c * fit, d * fit);
    if w < 0. {
        (a, b, c, d) = (b, a, d, c);
    }
    if h < 0. {
        (a, b, c, d) = (d, c, b, a);
    }
    RoundedRect::from_rect(r.abs(), RoundedRectRadii::new(a, b, c, d)).to_path((fine / 4.).max(a.max(b).max(c).max(d) * ROUND))
}
