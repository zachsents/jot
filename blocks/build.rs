//! With the feature `jit`, QuickJS's wasm is compiled here for the machine the crate is built for, so an app
//! carries machine code and no compiler, and starts a script in a millisecond.

fn main() {
    println!("cargo:rustc-check-cfg=cfg(jit)");
    println!("cargo:rerun-if-changed=src/quickjs.wasm");
    println!("cargo:rerun-if-changed=src/vm/config.rs");
    #[cfg(feature = "jit")]
    // Cranelift goes deeper than the 1 MB a Windows program's main thread has
    std::thread::Builder::new().stack_size(64 << 20).spawn(compiled::write).unwrap().join().unwrap();
}

#[cfg(feature = "jit")]
mod compiled {
    use std::env;
    use std::path::Path;

    include!("src/vm/config.rs");

    pub fn write() {
        // an iPhone lets no app make code to run
        if env::var("CARGO_CFG_TARGET_OS").unwrap() == "ios" {
            return;
        }
        let mut config = config();
        config.target(&env::var("TARGET").unwrap()).expect("a machine wasmtime compiles for");
        let engine = wasmtime::Engine::new(&config).expect("its settings go together");
        let code = engine.precompile_module(&std::fs::read("src/quickjs.wasm").unwrap()).expect("quickjs.wasm compiles");
        std::fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("quickjs.cwasm"), code).unwrap();
        println!("cargo:rustc-cfg=jit");
    }
}
