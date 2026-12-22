//! The wasm run as machine code (wasmtime), compiled as the crate is built (build.rs): some 15 times as
//! fast as interpreting it. Machine code has to be let run: a Mac app with a hardened runtime is killed at its
//! first block unless it has the entitlement `com.apple.security.cs.allow-unsigned-executable-memory`
//! (`allow-jit` covers only pages mapped for it, and these aren't).
//!
//! The engine asks for the time as it goes, but a built-in that loops inside C doesn't: a thread counts
//! tenths of a second while a script runs, and the compiled code stops itself at a count.

use std::sync::OnceLock;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread::{self, Thread};
use std::time::{Duration, Instant};

pub use wasmtime::{Caller, Error, Linker, Memory, TypedFunc, WasmParams as Params};
use wasmtime::{Engine, Instance, Module, Trap};

use super::{Host, Stop};

pub type Store = wasmtime::Store<Host>;

include!("config.rs");

const TICK: Duration = Duration::from_millis(100);

struct Ready {
    engine: Engine,
    module: Module,
    ticker: Thread,
}

/// Calls under way: the ticker sleeps while there are none.
static BUSY: AtomicUsize = AtomicUsize::new(0);

fn ready() -> &'static Ready {
    static READY: OnceLock<Ready> = OnceLock::new();
    READY.get_or_init(|| {
        let engine = Engine::new(&config()).expect("the engine takes the settings it was built with");
        // SAFETY: what build.rs wrote with this same version of wasmtime, part of this binary.
        let module = unsafe { Module::deserialize(&engine, include_bytes!(concat!(env!("OUT_DIR"), "/quickjs.cwasm"))) }.expect("quickjs.cwasm is this engine's");
        let count = engine.clone();
        let tick = move || {
            loop {
                while BUSY.load(Ordering::Acquire) == 0 {
                    thread::park();
                }
                thread::sleep(TICK);
                count.increment_epoch();
            }
        };
        let ticker = thread::Builder::new().name("jot-blocks".into()).stack_size(64 << 10).spawn(tick).expect("a thread").thread().clone();
        Ready { engine, module, ticker }
    })
}

pub fn start(host: Host, imports: fn(&mut Linker<Host>) -> Result<(), Error>) -> Result<(Store, Instance), Error> {
    let Ready { engine, module, .. } = ready();
    let mut store = Store::new(engine, host);
    free(&mut store);
    let mut linker = Linker::new(engine);
    imports(&mut linker)?;
    let instance = linker.instantiate(&mut store, module)?;
    Ok((store, instance))
}

/// For a call of the host's own, which takes no time to speak of.
pub fn free(store: &mut Store) {
    store.set_epoch_deadline(1 << 40);
}

/// Calls into the script, and stops it at a time.
pub fn call<P: Params>(store: &mut Store, f: &TypedFunc<P, i32>, params: P, until: Instant) -> Result<i32, Stop> {
    let ticks = until.saturating_duration_since(Instant::now()).as_millis() / TICK.as_millis() + 2;
    store.set_epoch_deadline(ticks as u64);
    if BUSY.fetch_add(1, Ordering::AcqRel) == 0 {
        ready().ticker.unpark();
    }
    // a thread has less than that to give (a Windows app's main one, 1 MB in all): then it's a stack of its own
    let r = stacker::maybe_grow(DEEP + (512 << 10), DEEP + (1 << 20), || f.call(&mut *store, params));
    BUSY.fetch_sub(1, Ordering::AcqRel);
    r.map_err(|e| match e.downcast_ref::<Trap>() {
        Some(Trap::Interrupt) => Stop::Late,
        _ => Stop::Broke(e.root_cause().to_string()),
    })
}
