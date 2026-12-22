//! A ` ```js ` block under `canvas`: a script that draws, in the same sandbox, and its drawing as the host's
//! own primitives. Every shape and stroke comes out as an outline to fill, in points from the canvas's top
//! left; every gradient and line of words with the matrix it's drawn through.
//!
//! The web paints onto pixels that stay; here what was painted stays as ops, until something covers it
//! whole (`clear`, a filled rectangle over the canvas, a still layer's next frame).

pub(crate) mod color;
mod paint;
mod path;

use std::cell::RefCell;
use std::collections::HashMap;
use std::ops::Range;
use std::rc::Rc;
use std::sync::Arc;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::script::{Out, heard};
use crate::vm::{Entry, LIMIT, Vm};
use crate::{Clock, Fault};

pub use color::hex as color;
use paint::Board;

/// What a canvas or a shader is drawn for: how long it's run (seconds), its box in points, and the pixels
/// in one.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Frame {
    pub t: f64,
    pub w: f32,
    pub h: f32,
    pub scale: f32,
}

/// A canvas's drawing: its ops, back to front, in points from its box's top left (what's outside the box
/// isn't seen: the host clips). `again`: ms until its next frame (0: the next one the screen has); none,
/// it's still.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Drawing {
    pub ops: Vec<Op>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub again: Option<f64>,
}

/// Cheap to clone: what a frame has of the last one is shared with it (`Arc::ptr_eq` on `d` tells a host
/// that keeps paths it has built).
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "op", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Op {
    /// An outline, filled where it winds (non-zero). `d` is its steps in a row: 0 x y moves, 1 x y a
    /// line, 2 x1 y1 x2 y2 x y a curve, 3 closes.
    Fill { d: Arc<[f32]>, ink: Ink, #[serde(skip_serializing_if = "Option::is_none")] alpha: Option<f32> },
    /// A line of words at (0, 0) of `m`, as `[a, b, c, d, e, f]` (x' = a x + c y + e): `align` says
    /// which part of it is at x 0, `base` at y 0. `width` stretches it to be just that wide.
    Text {
        t: Arc<str>,
        size: f32,
        weight: u16,
        family: Family,
        align: TextAlign,
        base: Base,
        #[serde(skip_serializing_if = "Option::is_none")]
        width: Option<f32>,
        m: [f32; 6],
        ink: Ink,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f32>,
    },
}

/// A gradient's colors: how far along it (0 to 1), and the color there.
pub type Stops = Arc<[(f32, Arc<str>)]>;

/// A color (`#rrggbb`, or `#rrggbbaa` when it's see-through), or colors over a distance: stops are 0 to 1,
/// in order, and `m` takes the gradient's own points to the canvas's.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(untagged)]
pub enum Ink {
    Flat(Arc<str>),
    Linear { linear: [f32; 4], stops: Stops, m: [f32; 6] },
    /// From a circle (`fx`, `fy`, `fr`) out to another: `[cx, cy, r, fx, fy, fr]`.
    Radial { radial: [f32; 6], stops: Stops, m: [f32; 6] },
    /// Round a point, clockwise from an angle in radians: `[cx, cy, angle]`.
    Conic { conic: [f32; 3], stops: Stops, m: [f32; 6] },
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Family {
    #[default]
    Sans,
    Serif,
    Mono,
    Rounded,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Base {
    #[default]
    Middle,
    Alphabetic,
    Top,
    Bottom,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum TextAlign {
    #[default]
    Start,
    Center,
    End,
}

/// The names a script may use for colors, each with the host's color for it (any CSS color): the tones
/// (`neutral accent positive warning danger info muted`, and each `-soft`), and `fg fg-2 fg-3 bg surface
/// surface-2 line`. A name left out isn't a color.
pub type Colors = HashMap<String, String>;

/// The pointer over a canvas, in points from its top left.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Pointer {
    #[serde(rename = "type")]
    pub kind: PointerKind,
    pub x: f64,
    pub y: f64,
    pub pressure: f64,
    pub buttons: u32,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PointerKind {
    Down,
    #[default]
    Move,
    Up,
    Leave,
}

/// Frames that came out the same, after which it's looked at less often.
const IDLE: u32 = 30;
/// How often, then (ms), and how many times what a frame of it takes, if that's longer.
const REST: f64 = 100.;
const EASE: f64 = 10.;

/// A running canvas script.
pub struct Canvas {
    vm: Vm,
    clock: Clock,
    colors: Rc<RefCell<Colors>>,
    board: Board,
    /// It animates: a frame that threw stops it, and what's drawn stays.
    running: bool,
    /// How many frames in a row drew the same.
    same: u32,
    last: String,
    /// What its last frame took, in ms.
    took: f64,
}

impl Canvas {
    /// Runs a block's script over its widget's state, on a canvas `w` by `h` points. Like a logic block it
    /// always starts, and says in what comes out what it threw.
    pub fn start(source: &str, state: &Value, colors: Colors, clock: Clock, w: f32, h: f32) -> (Canvas, Vec<Out>) {
        Self::start_within(source, state, colors, clock, (w, h), LIMIT)
    }

    /// The same with another limit on each call than the contract's 3 s.
    pub fn start_within(source: &str, state: &Value, colors: Colors, clock: Clock, (w, h): (f32, f32), limit: Duration) -> (Canvas, Vec<Out>) {
        let colors = Rc::new(RefCell::new(colors));
        let named = colors.clone();
        let check = Rc::new(move |kind: &str, value: &str| paint::problem(kind, value, &named.borrow()));
        let vm = match Vm::open(include_str!("../guest/canvas.js"), clock.clone(), check, limit) {
            Ok(vm) => vm,
            // the sandbox is ours, and whole: its tests run it on every platform it's built for
            Err(f) => panic!("{f}"),
        };
        let mut c = Canvas { vm, clock, colors, board: Board::new(w, h, limit), running: false, same: 0, last: String::new(), took: 0. };
        let mut out = vec![];
        c.vm.say(Entry::State, &[&state.to_string()]);
        c.vm.tell(Entry::Resize, &[w.into(), h.into()]);
        if c.vm.run(source) {
            c.vm.tell(Entry::Flush, &[]);
            let drew = c.vm.drew();
            c.hear(&mut out);
            c.running = c.paint(&drew, &mut out) && c.alive();
        }
        c.hear(&mut out);
        (c, out)
    }

    /// Draws it: its next frame if one is due, else what's there. A new size draws all of it again.
    pub fn frame(&mut self, f: &Frame) -> (Drawing, Vec<Out>) {
        let mut out = vec![];
        self.board.scale(f.scale);
        if self.board.resize(f.w, f.h) {
            self.last.clear();
            self.vm.tell(Entry::Resize, &[f.w.into(), f.h.into()]);
        }
        if self.running {
            let from = Instant::now();
            self.vm.tell(Entry::Frame, &[f.t]);
            self.took = from.elapsed().as_secs_f64() * 1e3;
            let drew = self.vm.drew();
            let failed = self.hear(&mut out);
            if !drew.is_empty() && drew == self.last && self.board.whole() {
                self.same = self.same.saturating_add(1);
            } else if !drew.is_empty() {
                self.same = 0;
                self.running &= self.paint(&drew, &mut out);
                self.last = drew;
            }
            self.running &= !failed && self.alive();
        }
        let again = self.wants();
        self.hear(&mut out);
        (Drawing { ops: self.board.ops().to_vec(), again }, out)
    }

    /// State changed outside the script: the values that did, by id.
    pub fn state(&mut self, changed: &Value) -> Vec<Out> {
        self.vm.say(Entry::State, &[&changed.to_string()]);
        self.woke(false)
    }

    /// A widget's action happened: `event` is `{action, value, item, node}`.
    pub fn action(&mut self, name: &str, event: &Value) -> Vec<Out> {
        self.vm.say(Entry::Event, &[name, &event.to_string()]);
        self.woke(true)
    }

    /// Whether the script has an `on(action, …)` handler now. An `!action` it hears that has no `args:` stays in
    /// the widget: the host hands it over with `action`, and sends it nowhere else. A stopped script hears nothing.
    pub fn hears(&mut self, action: &str) -> bool {
        self.vm.hears(action)
    }

    pub fn pointer(&mut self, p: &Pointer) -> Vec<Out> {
        self.vm.say(Entry::Pointer, &[&serde_json::to_string(p).unwrap_or_default()]);
        self.woke(true)
    }

    /// The theme changed: the still layer and the next frame are drawn in its colors. What a handler drew
    /// outside a frame keeps the ones it had.
    pub fn colors(&mut self, colors: Colors) -> Vec<Out> {
        *self.colors.borrow_mut() = colors;
        self.last.clear();
        self.board.recolor();
        let (w, h) = self.board.size();
        self.vm.tell(Entry::Resize, &[w.into(), h.into()]);
        self.woke(false)
    }

    /// Whether it still runs: a script stopped as an endless loop never does again.
    pub fn alive(&self) -> bool {
        !self.vm.dead()
    }

    /// Which of its last drawing's ops are the still layer, and a number that moves when that's drawn
    /// anew: a host can keep them as one picture, and draw only the rest each frame.
    pub fn still(&self) -> Option<(u64, Range<usize>)> {
        self.board.still()
    }

    /// Ms until the next frame it wants.
    fn wants(&mut self) -> Option<f64> {
        if !self.running {
            return None;
        }
        self.vm.tell(Entry::Wants, &[]);
        match self.vm.drew().parse::<f64>() {
            // it says it's always moving, and hasn't: look now and then, until something wakes it
            Ok(0.) if self.same >= IDLE => Some(REST.max(self.took * EASE).round()),
            Ok(0.) => Some(0.),
            Ok(period) if period > 0. => Some((period - (self.clock.now)() % period).max(1.)),
            _ => None,
        }
    }

    /// After a call that isn't a frame: paints what it drew, and asks for a frame if there's one to draw.
    fn woke(&mut self, paint: bool) -> Vec<Out> {
        let mut out = vec![];
        let drew = if paint { self.vm.drew() } else { String::new() };
        self.hear(&mut out);
        self.same = 0;
        if !drew.is_empty() {
            self.last.clear();
            self.paint(&drew, &mut out);
        }
        if !drew.is_empty() || self.wants() == Some(0.) {
            out.push(Out::Draw);
        }
        self.hear(&mut out);
        out
    }

    /// What the script said, into `out`; whether any of it was a fault.
    fn hear(&mut self, out: &mut Vec<Out>) -> bool {
        let from = out.len();
        out.extend(self.vm.said().into_iter().map(heard));
        out[from..].iter().any(|o| matches!(o, Out::Fault(_)))
    }

    /// Paints commands; false, with why in `out`, when one can't be.
    fn paint(&mut self, drew: &str, out: &mut Vec<Out>) -> bool {
        if drew.is_empty() {
            return true;
        }
        match self.board.replay(drew, &self.colors.borrow()) {
            Ok(()) => true,
            Err(message) => {
                out.push(Out::Fault(Fault::new(message, None)));
                false
            }
        }
    }
}
