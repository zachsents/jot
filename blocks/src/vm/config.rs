/// The machine's stack a script may use: enough that QuickJS's own limit is always met first, and says so in
/// JavaScript.
const DEEP: usize = 4 << 20;

/// How the wasm is compiled (build.rs) and run (jit.rs): the two have to say the same.
fn config() -> wasmtime::Config {
    let mut c = wasmtime::Config::new();
    // a host's crash reporter keeps its signal handlers: a bad access is checked for, not caught
    c.signals_based_traps(false).memory_reservation(0).memory_guard_size(0).memory_reservation_for_growth(1 << 20);
    c.epoch_interruption(true).async_stack_size(DEEP).max_wasm_stack(DEEP);
    c
}
