//! Jot's fenced blocks, run natively: what `docs/ESCAPES.md` says of each, without a web view.
//!
//! - [`script`]: ` ```js ` on its own, a widget's logic.
//! - [`canvas`]: ` ```js ` under `canvas`, its drawing as outlines to fill.
//! - [`chart`]: ` ```vega-lite ` under `chart`, as one of the charts a host draws itself.
//! - [`shader`]: ` ```wgsl ` under `shader`, checked, and in Metal's language too.
//!
//! Scripts run in QuickJS compiled to wasm (the web's own version and preludes), interpreted or, with the
//! feature `jit`, as machine code, so a block has no way to a file, the network or a clock but the ones it's
//! handed, on any platform. Nothing here draws, and nothing waits: the host calls, and is answered. A running
//! block is `Send`: interpreted, a canvas takes some 30 ms to start and draw, which a host can do on another
//! thread, and have it back.

pub mod canvas;
pub mod chart;
pub mod script;
pub mod shader;
mod vm;

use std::fmt;
use std::sync::Arc;

use jiff::Timestamp;
use jiff::tz::TimeZone;

/// What went wrong in a block, for the person and for the agent that wrote it (`ui.escape_error`).
#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Fault {
    pub message: String,
    /// The line inside the fence, when it's known, from 1.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line: Option<u32>,
}

impl Fault {
    pub fn new(message: impl Into<String>, line: Option<u32>) -> Fault {
        Fault { message: message.into(), line }
    }
}

impl fmt::Display for Fault {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self.line {
            Some(n) if !self.message.starts_with("line ") => write!(f, "line {n}: {}", self.message),
            _ => f.write_str(&self.message),
        }
    }
}

impl std::error::Error for Fault {}

/// The only clock a script has: what time it is, and the time zone it's read in.
#[derive(Clone)]
pub struct Clock {
    /// Milliseconds since 1970, UTC.
    pub now: Arc<dyn Fn() -> f64 + Send + Sync>,
    pub zone: TimeZone,
}

impl Clock {
    /// This machine's time, in the person's time zone.
    pub fn local(zone: TimeZone) -> Clock {
        Clock { now: Arc::new(|| std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0., |d| d.as_millis() as f64)), zone }
    }

    /// One moment, held still: a picture that comes out the same.
    pub fn at(ms: f64, zone: TimeZone) -> Clock {
        Clock { now: Arc::new(move || ms), zone }
    }

    /// How many minutes local time is behind UTC at a moment (ms since 1970), as JavaScript's
    /// `getTimezoneOffset`: 300 in New York in winter, -60 in Paris.
    fn behind(&self, ms: f64) -> i32 {
        Timestamp::from_millisecond(ms as i64).map_or(0, |t| -self.zone.to_offset(t).seconds() / 60)
    }
}
