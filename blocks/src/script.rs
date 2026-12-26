//! A ` ```js ` block on its own: a widget's logic. It reads and writes its widget's state, hears its
//! actions, derives values and sets timers, and can do nothing else.
//!
//! ```
//! use jiff::tz::TimeZone;
//! use jot_blocks::{Clock, script::{Logic, Out}};
//! use serde_json::json;
//!
//! let (mut logic, out) = Logic::start("derive('total', s => s.a + s.b)", &json!({ "a": 1, "b": 2 }), Clock::local(TimeZone::system()));
//! assert_eq!(out, [Out::Set { id: "total".into(), value: json!(3) }]);
//! let out = logic.state(&json!({ "a": 5 }));
//! assert_eq!(out, [Out::Set { id: "total".into(), value: json!(7) }]);
//! ```

use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use serde_json::Value;

use crate::vm::{Entry, LIMIT, Said, Vm};
use crate::{Clock, Fault};

/// What a script asks of its host.
#[derive(Clone, Debug, PartialEq)]
pub enum Out {
    /// A state value it wrote (`set`, `push`, a `derive` that came out new). The script has it already: it
    /// isn't handed back with `state`. A value it left undefined is null.
    Set { id: String, value: Value },
    /// Call `timer(id)` once, this many ms from now. An `every` asks again each time it's fired, on its
    /// first beat whatever the host was late by.
    Timer { id: i32, ms: f64 },
    /// `console.log`, its arguments with spaces between.
    Log(String),
    /// Something went wrong in it. It goes on hearing its host (`alive`), unless it was stopped.
    Fault(Fault),
    /// A canvas wants to be drawn again now (what it draws changed outside a frame).
    Draw,
}

/// A running logic block.
pub struct Logic {
    vm: Vm,
    clock: Clock,
    /// Timers that repeat: how often, and when they were next due.
    every: HashMap<i32, (f64, f64)>,
}

impl Logic {
    /// Runs a block's script over its widget's state (an object, each `#id`'s value). It always starts: a
    /// script that throws says so in what comes out, and what it had set up by then stays.
    pub fn start(source: &str, state: &Value, clock: Clock) -> (Logic, Vec<Out>) {
        Self::start_within(source, state, clock, LIMIT)
    }

    /// The same with another limit on each call than the contract's 3 s.
    pub fn start_within(source: &str, state: &Value, clock: Clock, limit: Duration) -> (Logic, Vec<Out>) {
        let vm = Vm::open(include_str!("guest/logic.js"), clock.clone(), Arc::new(|_, _| String::new()), limit);
        let mut logic = match vm {
            Ok(vm) => Logic { vm, clock, every: HashMap::new() },
            // the sandbox is ours, and whole: its tests run it on every platform it's built for
            Err(f) => panic!("{f}"),
        };
        if logic.vm.say(Entry::State, &[&state.to_string()]) && logic.vm.run(source) {
            logic.vm.tell(Entry::Start, &[]);
        }
        let out = logic.out();
        (logic, out)
    }

    /// State changed outside the script (a control, another block, the agent): the values that did, by id.
    pub fn state(&mut self, changed: &Value) -> Vec<Out> {
        self.vm.say(Entry::State, &[&changed.to_string()]);
        self.out()
    }

    /// A widget's action happened: `event` is `{action, value, item, node}`.
    pub fn action(&mut self, name: &str, event: &Value) -> Vec<Out> {
        self.vm.say(Entry::Event, &[name, &event.to_string()]);
        self.out()
    }

    /// Whether the script has an `on(action, …)` handler now. An `!action` it hears that has no `args:` stays in
    /// the widget: the host hands it over with `action`, and sends it nowhere else. A stopped script hears nothing.
    pub fn hears(&mut self, action: &str) -> bool {
        self.vm.hears(action)
    }

    /// A timer it asked for is due.
    pub fn timer(&mut self, id: i32) -> Vec<Out> {
        self.vm.tell(Entry::Fire, &[f64::from(id)]);
        let mut out = self.out();
        if self.alive()
            && let Some((ms, due)) = self.every.get_mut(&id)
        {
            let now = (self.clock.now)();
            *due += *ms;
            if *due <= now || *due > now + *ms {
                // it fell behind (the machine slept, a call took long), or the clock was set back
                *due = now + if *due <= now { *ms - (now - *due) % *ms } else { *ms };
            }
            out.push(Out::Timer { id, ms: *due - now });
        }
        out
    }

    /// Whether it still runs: a script stopped as an endless loop never does again.
    pub fn alive(&self) -> bool {
        !self.vm.dead()
    }

    fn out(&mut self) -> Vec<Out> {
        let now = (self.clock.now)();
        let every = &mut self.every;
        let said = self.vm.said();
        said.into_iter()
            .map(|s| {
                if let Said::Timer { id, ms, repeat: true } = s {
                    every.insert(id, (ms, now + ms));
                }
                heard(s)
            })
            .collect()
    }
}

pub(crate) fn heard(s: Said) -> Out {
    match s {
        Said::Set { id, json } if json.is_empty() => Out::Set { id, value: Value::Null },
        Said::Set { id, json } => match serde_json::from_str(&json) {
            Ok(value) => Out::Set { id, value },
            Err(_) => Out::Fault(Fault::new(format!("set(\"{id}\"): its value is nested over 100 deep"), None)),
        },
        Said::Log(json) => Out::Log(serde_json::from_str::<Vec<String>>(&json).unwrap_or_default().join(" ")),
        Said::Timer { id, ms, .. } => Out::Timer { id, ms },
        Said::Fault(f) => Out::Fault(f),
    }
}
