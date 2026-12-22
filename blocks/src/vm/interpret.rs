//! The wasm run by an interpreter (wasmi): it needs nothing of the system, so it runs anywhere, an iPhone
//! too. The engine asks for the time as it goes, but a built-in that loops inside C doesn't: the
//! interpreter's fuel is given out in slices, with the clock looked at between them.

use std::sync::OnceLock;
use std::time::Instant;

use wasmi::{AsContextMut, Config, Engine, Instance, Module, TypedResumableCall};
pub use wasmi::{Caller, Error, Linker, Memory, TypedFunc, WasmParams as Params};

use super::{Host, Stop};

pub type Store = wasmi::Store<Host>;

/// Instructions between looks at the clock: some tens of milliseconds.
const SLICE: u64 = 20_000_000;

/// The engine and QuickJS, read once: its functions are translated as they're first used.
fn ready() -> &'static (Engine, Module) {
    static READY: OnceLock<(Engine, Module)> = OnceLock::new();
    READY.get_or_init(|| {
        let mut config = Config::default();
        // deep enough that QuickJS's own limit is met first, and says so in JavaScript
        config.consume_fuel(true).set_max_recursion_depth(50_000).set_max_stack_height(8 << 20);
        let engine = Engine::new(&config);
        let module = Module::new(&engine, include_bytes!("../quickjs.wasm")).expect("quickjs.wasm is whole");
        (engine, module)
    })
}

pub fn start(host: Host, imports: fn(&mut Linker<Host>) -> Result<(), Error>) -> Result<(Store, Instance), Error> {
    let (engine, module) = ready();
    let mut store = Store::new(engine, host);
    free(&mut store);
    let mut linker = Linker::new(engine);
    imports(&mut linker)?;
    let instance = linker.instantiate_and_start(&mut store, module)?;
    Ok((store, instance))
}

/// For a call of the host's own, which takes no time to speak of.
pub fn free(store: &mut Store) {
    let _ = store.set_fuel(u64::MAX);
}

/// Calls into the script, and stops it at a time.
pub fn call<P: Params>(store: &mut Store, f: &TypedFunc<P, i32>, params: P, until: Instant) -> Result<i32, Stop> {
    let _ = store.set_fuel(SLICE);
    let mut at = f.call_resumable(&mut *store, params);
    loop {
        match at {
            Ok(TypedResumableCall::Finished(r)) => return Ok(r),
            Ok(TypedResumableCall::OutOfFuel(rest)) => {
                if Instant::now() > until {
                    return Err(Stop::Late);
                }
                let _ = store.set_fuel(SLICE.max(rest.required_fuel()));
                at = rest.resume(store.as_context_mut());
            }
            Ok(TypedResumableCall::HostTrap(t)) => return Err(Stop::Broke(t.host_error().to_string())),
            Err(e) => return Err(Stop::Broke(e.to_string())),
        }
    }
}
