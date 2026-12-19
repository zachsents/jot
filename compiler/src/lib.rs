//! The Jot compiler: Jot source to the widget IR (JSON, see docs/IR.md) and its report, and the IR to A2UI.
//!
//! One compiler, three ways in: this crate as Rust (gpui), the same code as a .wasm for the web, node and bun
//! (see src/lang/compile.ts), and a C ABI (see `ffi`) for Swift or anything else that links C.
//!
//! ```
//! let c = jot::compile("card \"Hi\"\n  slider #n 1..10\n", &jot::Options { final_: true, ..Default::default() });
//! assert_eq!(c.ir.at("nodes").as_arr().unwrap().len(), 1);
//! let wire = jot::to_a2ui(&c.ir, None);
//! assert!(wire.to_json().contains("\"Slider\""));
//! ```
#![cfg_attr(not(feature = "std"), no_std)]

extern crate alloc;

pub mod a2ui;
pub mod compile;
mod defs;
pub mod ffi;
pub mod js;
pub mod json;
pub mod parser;
#[cfg(feature = "serde")]
mod serde_impl;
pub mod value;
pub mod vocab;

pub use a2ui::{to_a2ui, to_surface};
pub use compile::{compile, to_wire, Compiled, Options};
pub use value::{Obj, Value};

// the .wasm build: no std, so it brings its own allocator and stops at a panic (a trap the host sees)
#[cfg(all(target_family = "wasm", not(feature = "std")))]
#[global_allocator]
static ALLOC: dlmalloc::GlobalDlmalloc = dlmalloc::GlobalDlmalloc;

#[cfg(all(target_family = "wasm", not(feature = "std")))]
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}
