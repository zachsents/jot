//! QuickJS in its wasm sandbox: one block's engine, what the host can call in it, and what it says back.
//!
//! The wasm imports nothing but the few functions here (`quickjs/glue.c` has its side). A call has 3 s: the
//! engine asks as it goes whether it's had its time, and what runs the wasm (an interpreter, or machine code
//! with the feature `jit`) stops what doesn't ask.

#[cfg(not(jit))]
#[path = "interpret.rs"]
mod run;
#[cfg(jit)]
#[path = "jit.rs"]
mod run;

use std::sync::Arc;
use std::time::{Duration, Instant};

use crate::{Clock, Fault};
use run::{Caller, Error, Linker, Memory, Store, TypedFunc};

/// How long one call into a script may run.
pub const LIMIT: Duration = Duration::from_secs(3);
/// What a script may hold in memory, and how deep it may go (`InternalError: stack overflow`).
const MEMORY: u32 = 64 << 20;
const STACK: u32 = 512 << 10;
/// How much later than the engine's own stop, which says where in the script it was, it's stopped anyway.
const GRACE: Duration = Duration::from_millis(100);

/// An entry point of the prelude (`names` in glue.c, in its order).
#[derive(Clone, Copy)]
pub enum Entry {
    State,
    Start,
    Event,
    Fire,
    Flush,
    Resize,
    Frame,
    Pointer,
    /// How soon a canvas wants its next frame; with an action, whether the script hears it.
    Wants,
}

/// What a script asked of its host during a call.
pub enum Said {
    Set { id: String, json: String },
    Log(String),
    Timer { id: i32, ms: f64, repeat: bool },
    Fault(Fault),
}

/// Checks a gradient (`paint`, as JSON) or path data (`path`) where a script makes it: what's wrong, or "".
pub type Check = Arc<dyn Fn(&str, &str) -> String + Send + Sync>;

pub struct Host {
    clock: Clock,
    until: Instant,
    limit: Duration,
    said: Vec<Said>,
    draw: String,
    check: Check,
    /// It ran out of time, and its engine was told so.
    stuck: bool,
    memory: Option<Memory>,
}

pub struct Vm {
    store: Store,
    memory: Memory,
    take: TypedFunc<u32, u32>,
    drop: TypedFunc<u32, ()>,
    run: TypedFunc<(u32, u32), i32>,
    say: TypedFunc<(i32, u32, u32, u32, u32), i32>,
    tell: TypedFunc<(i32, i32, f64, f64), i32>,
    dead: bool,
}

/// Why a call ended other than by itself.
enum Stop {
    /// It was past its time.
    Late,
    /// The wasm trapped.
    Broke(String),
}

fn stuck(limit: Duration) -> String {
    format!("the script ran for over {}s without yielding (an endless loop?), so it was stopped", limit.as_secs_f64())
}

/// Where a stack points in the block's script. An interrupt points at the start of the running function, not
/// the loop: a top-level one says nothing useful.
fn line_of(stack: &str, interrupted: bool) -> Option<u32> {
    for l in stack.lines() {
        let Some((before, after)) = l.split_once("block.js:") else { continue };
        let name = before.trim_start().strip_prefix("at ").and_then(|b| b.strip_suffix(" (")).unwrap_or("");
        if interrupted && (name.is_empty() || name == "<eval>") {
            return None;
        }
        let n: String = after.chars().take_while(char::is_ascii_digit).collect();
        return n.parse().ok().filter(|n| *n > 0);
    }
    None
}

/// A string of the guest's, whatever it put there.
fn text(c: &Caller<Host>, p: u32, n: u32) -> String {
    let Some(m) = c.data().memory else { return String::new() };
    let bytes = (p as usize).checked_add(n as usize).and_then(|end| m.data(c).get(p as usize..end)).unwrap_or_default();
    String::from_utf8_lossy(bytes).into_owned()
}

fn imports(l: &mut Linker<Host>) -> Result<(), Error> {
    l.func_wrap("jot", "set", |mut c: Caller<Host>, p: u32, n: u32, v: u32, vn: u32| {
        let (id, json) = (text(&c, p, n), text(&c, v, vn));
        c.data_mut().said.push(Said::Set { id, json });
    })?;
    l.func_wrap("jot", "log", |mut c: Caller<Host>, p: u32, n: u32| {
        let s = text(&c, p, n);
        c.data_mut().said.push(Said::Log(s));
    })?;
    l.func_wrap("jot", "error", |mut c: Caller<Host>, np: u32, nn: u32, mp: u32, mn: u32, sp: u32, sn: u32| {
        // of a deep stack, only its top says where
        let (name, message, stack) = (text(&c, np, nn), text(&c, mp, mn), text(&c, sp, sn.min(4096)));
        let interrupted = name == "InternalError" && message == "interrupted";
        let line = line_of(&stack, interrupted);
        let h = c.data_mut();
        let message = if interrupted {
            stuck(h.limit)
        } else if name.is_empty() || name == "Error" {
            message
        } else {
            format!("{name}: {message}")
        };
        h.said.push(Said::Fault(Fault { message, line }));
    })?;
    l.func_wrap("jot", "timer", |mut c: Caller<Host>, id: i32, ms: f64, repeat: i32| c.data_mut().said.push(Said::Timer { id, ms, repeat: repeat != 0 }))?;
    l.func_wrap("jot", "draw", |mut c: Caller<Host>, p: u32, n: u32| {
        let s = text(&c, p, n);
        c.data_mut().draw = s;
    })?;
    l.func_wrap("jot", "check", |mut c: Caller<Host>, kp: u32, kn: u32, vp: u32, vn: u32, to: u32, cap: u32| -> u32 {
        let (kind, value) = (text(&c, kp, kn), text(&c, vp, vn));
        let check = c.data().check.clone();
        let mut said = check(&kind, &value);
        while said.len() > cap as usize {
            said.pop();
        }
        let Some(m) = c.data().memory else { return 0 };
        if m.write(&mut c, to as usize, said.as_bytes()).is_ok() { said.len() as u32 } else { 0 }
    })?;
    l.func_wrap("jot", "now", |c: Caller<Host>| (c.data().clock.now)())?;
    l.func_wrap("jot", "zone", |c: Caller<Host>, ms: f64| c.data().clock.behind(ms))?;
    l.func_wrap("jot", "stop", |mut c: Caller<Host>| {
        let h = c.data_mut();
        h.stuck |= Instant::now() > h.until;
        i32::from(h.stuck)
    })?;
    Ok(())
}

// the interpreter's functions are copies, the machine code's aren't
#[cfg_attr(not(jit), allow(clippy::clone_on_copy))]
impl Vm {
    /// An engine with a block's API in it (its prelude run), its script still to come.
    pub fn open(prelude: &str, clock: Clock, check: Check, limit: Duration) -> Result<Vm, Fault> {
        let lost = |e: Error| Fault::new(format!("the sandbox didn't start: {e}"), None);
        let host = Host { clock, until: Instant::now() + limit, limit, said: vec![], draw: String::new(), check, stuck: false, memory: None };
        let (mut store, instance) = run::start(host, imports).map_err(lost)?;
        let memory = instance.get_memory(&mut store, "memory").expect("quickjs.wasm has a memory");
        store.data_mut().memory = Some(memory);
        instance.get_typed_func::<(), ()>(&mut store, "_initialize").and_then(|f| f.call(&mut store, ())).map_err(lost)?;
        let (take, drop) = (instance.get_typed_func(&mut store, "take").map_err(lost)?, instance.get_typed_func(&mut store, "drop").map_err(lost)?);
        let run = instance.get_typed_func(&mut store, "run").map_err(lost)?;
        let say = instance.get_typed_func(&mut store, "say").map_err(lost)?;
        let tell = instance.get_typed_func(&mut store, "tell").map_err(lost)?;
        let open = instance.get_typed_func::<(u32, u32, u32, u32), i32>(&mut store, "open").map_err(lost)?;
        let mut vm = Vm { store, memory, take, drop, run, say, tell, dead: false };
        let p = vm.put(prelude).map_err(|e| Fault::new(e, None))?;
        match open.call(&mut vm.store, (p, prelude.len() as u32, MEMORY, STACK)) {
            Ok(0) => {}
            Ok(_) => return Err(vm.said().into_iter().find_map(|s| if let Said::Fault(f) = s { Some(f) } else { None }).unwrap_or_else(|| Fault::new("the sandbox didn't start", None))),
            Err(e) => return Err(lost(e)),
        }
        vm.drop.call(&mut vm.store, p).map_err(lost)?;
        Ok(vm)
    }

    /// Stopped for good: it ran out of time, or its engine broke.
    pub fn dead(&self) -> bool {
        self.dead
    }

    /// Runs the block's script. False when it threw or was stopped (what it said has why).
    pub fn run(&mut self, source: &str) -> bool {
        let f = self.run.clone();
        self.with(&[source], |vm, p| vm.call(&f, (p[0].0, p[0].1)))
    }

    /// Calls an entry point with strings.
    pub fn say(&mut self, entry: Entry, args: &[&str]) -> bool {
        let f = self.say.clone();
        self.with(args, |vm, p| {
            let at = |i: usize| p.get(i).copied().unwrap_or_default();
            vm.call(&f, (entry as i32, at(0).0, at(0).1, at(1).0, at(1).1))
        })
    }

    /// Calls an entry point with numbers (at most two).
    pub fn tell(&mut self, entry: Entry, args: &[f64]) -> bool {
        let at = |i: usize| args.get(i).copied().unwrap_or(0.);
        self.call(&self.tell.clone(), (entry as i32, args.len() as i32, at(0), at(1)))
    }

    /// What it asked for since the last look, in order.
    pub fn said(&mut self) -> Vec<Said> {
        std::mem::take(&mut self.store.data_mut().said)
    }

    /// What the last call answered: draw commands as JSON, mostly.
    pub fn drew(&mut self) -> String {
        std::mem::take(&mut self.store.data_mut().draw)
    }

    /// Whether the script has a handler for an action.
    pub fn hears(&mut self, action: &str) -> bool {
        self.say(Entry::Wants, &[action]) && !self.drew().is_empty()
    }

    /// A string in the guest's memory, a 0 after it.
    fn put(&mut self, s: &str) -> Result<u32, String> {
        let p = self.take.call(&mut self.store, s.len() as u32 + 1).map_err(|e| e.to_string())?;
        if p == 0 {
            return Err("out of memory".into());
        }
        self.memory.write(&mut self.store, p as usize, s.as_bytes()).map_err(|e| e.to_string())?;
        self.memory.write(&mut self.store, p as usize + s.len(), &[0]).map_err(|e| e.to_string())?;
        Ok(p)
    }

    fn with(&mut self, args: &[&str], f: impl FnOnce(&mut Vm, &[(u32, u32)]) -> bool) -> bool {
        if self.dead {
            return false;
        }
        run::free(&mut self.store);
        let mut at = Vec::with_capacity(2);
        for s in args {
            match self.put(s) {
                Ok(p) => at.push((p, s.len() as u32)),
                Err(e) => return self.broke(&e),
            }
        }
        let ok = f(self, &at);
        if !self.dead {
            run::free(&mut self.store);
            for (p, _) in at {
                if let Err(e) = self.drop.call(&mut self.store, p) {
                    return self.broke(&e.to_string());
                }
            }
        }
        ok
    }

    fn call<P: run::Params>(&mut self, f: &TypedFunc<P, i32>, params: P) -> bool {
        if self.dead {
            return false;
        }
        let h = self.store.data_mut();
        let (limit, until) = (h.limit, Instant::now() + h.limit);
        h.until = until;
        h.draw.clear();
        match run::call(&mut self.store, f, params, until + GRACE) {
            Ok(r) => {
                let h = self.store.data_mut();
                if h.stuck {
                    // it may have ended inside a promise, which takes the stop for its own error
                    if !h.said.iter().any(|s| matches!(s, Said::Fault(f) if f.message == stuck(limit))) {
                        h.said.push(Said::Fault(Fault::new(stuck(limit), None)));
                    }
                    self.dead = true;
                }
                r == 0 && !self.dead
            }
            Err(Stop::Late) => {
                self.dead = true;
                self.store.data_mut().said.push(Said::Fault(Fault::new(stuck(limit), None)));
                false
            }
            Err(Stop::Broke(e)) => self.broke(&e),
        }
    }

    /// The engine itself stopped (a trap): the block is over, and says so.
    fn broke(&mut self, e: &str) -> bool {
        self.dead = true;
        self.store.data_mut().said.push(Said::Fault(Fault::new(format!("the script broke its sandbox and was stopped: {e}"), None)));
        false
    }
}
