// The C ABI: what the .wasm exports (and a C or Swift caller links against). Everything crosses as UTF-8
// JSON, so the same binary loads in browsers, bun/node, wasmtime and wasm3 with no bindings generator.
//
//   jot_alloc(len) -> ptr                     a buffer for the caller to write input into
//   jot_free(ptr, len)                        give back a buffer (an input, or a result: 4 + its length)
//   jot_compile(src, len, opts, len) -> ptr   compile; opts JSON: {"final": bool, "data": {name: rows},
//                                             "dataKeys": [name]} (dataKeys: the host's collections by name
//                                             only, left null; "host" in the result says which still are)
//   jot_to_wire(ir, len) -> ptr               the IR as an agent would write it
//   jot_to_surface(ir, len, opts, len) -> ptr the A2UI surface; opts JSON: {"surfaceId": "…"}
//   jot_to_a2ui(ir, len, opts, len) -> ptr    the A2UI messages ([{version, createSurface}])
//   jot_version() -> ptr                      the crate's version
//
// A result is [u32 little-endian length][that many bytes of JSON]; free it with jot_free(ptr, 4 + length).
// A result that couldn't be made is {"error": "…"}.

use alloc::alloc::{alloc, dealloc, Layout};
use alloc::string::String;
use alloc::vec::Vec;

use crate::a2ui;
use crate::compile::{compile_with_host, to_wire, Options};
use crate::js;
use crate::json;
use crate::value::{Obj, Value};

fn layout(len: usize) -> Layout {
    Layout::from_size_align(len.max(1), 1).unwrap()
}

#[no_mangle]
pub extern "C" fn jot_alloc(len: usize) -> *mut u8 {
    unsafe { alloc(layout(len)) }
}

/// # Safety
/// `ptr` must come from jot_alloc(len) or be a result of `len` bytes (4 + its JSON's length).
#[no_mangle]
pub unsafe extern "C" fn jot_free(ptr: *mut u8, len: usize) {
    if !ptr.is_null() {
        dealloc(ptr, layout(len));
    }
}

unsafe fn text(ptr: *const u8, len: usize) -> String {
    if ptr.is_null() || len == 0 {
        return String::new();
    }
    let bytes = core::slice::from_raw_parts(ptr, len);
    match core::str::from_utf8(bytes) {
        Ok(s) => String::from(s),
        Err(_) => String::from_utf8_lossy(bytes).into_owned(),
    }
}

fn result(json: &str) -> *mut u8 {
    let b = json.as_bytes();
    let n = b.len();
    unsafe {
        let p = alloc(layout(4 + n));
        core::ptr::copy_nonoverlapping((n as u32).to_le_bytes().as_ptr(), p, 4);
        core::ptr::copy_nonoverlapping(b.as_ptr(), p.add(4), n);
        p
    }
}

fn error(msg: &str) -> *mut u8 {
    let mut out = String::from("{\"error\":");
    js::quote(msg, &mut out);
    out.push('}');
    result(&out)
}

unsafe fn opts_of(ptr: *const u8, len: usize) -> Result<Value, String> {
    let t = text(ptr, len);
    if js::trim(&t).is_empty() {
        return Ok(Value::Obj(Obj::new()));
    }
    json::parse(&t)
}

/// # Safety
/// The pointers must hold `len` readable bytes each (or be null with length 0).
#[no_mangle]
pub unsafe extern "C" fn jot_compile(src: *const u8, src_len: usize, opts: *const u8, opts_len: usize) -> *mut u8 {
    let source = text(src, src_len);
    let o = match opts_of(opts, opts_len) {
        Ok(o) => o,
        Err(e) => return error(&e),
    };
    let mut options = Options { data: None, final_: o.at("final").truthy() };
    if let Value::Obj(d) = o.at("data") {
        options.data = Some(d.clone());
    } else if let Value::Arr(keys) = o.at("dataKeys") {
        let mut d = Obj::new();
        for k in keys {
            d.define(&k.text(), Value::Null);
        }
        options.data = Some(d);
    }
    let (c, host) = compile_with_host(&source, &options);
    let mut out = c.to_json();
    if matches!(o.at("dataKeys"), Value::Arr(_)) {
        out.pop();
        out.push_str(",\"host\":");
        Value::Arr(host.into_iter().map(Value::Str).collect::<Vec<_>>()).write_json(&mut out);
        out.push('}');
    }
    result(&out)
}

/// # Safety
/// As jot_compile.
#[no_mangle]
pub unsafe extern "C" fn jot_to_wire(ir: *const u8, ir_len: usize) -> *mut u8 {
    match json::parse(&text(ir, ir_len)) {
        Ok(ir) => result(&to_wire(&ir).to_json()),
        Err(e) => error(&e),
    }
}

unsafe fn surface_args(ir: *const u8, ir_len: usize, opts: *const u8, opts_len: usize) -> Result<(Value, Option<String>), String> {
    let ir = json::parse(&text(ir, ir_len))?;
    let o = opts_of(opts, opts_len)?;
    let id = o.at("surfaceId").as_str().map(String::from);
    Ok((ir, id))
}

/// # Safety
/// As jot_compile.
#[no_mangle]
pub unsafe extern "C" fn jot_to_surface(ir: *const u8, ir_len: usize, opts: *const u8, opts_len: usize) -> *mut u8 {
    match surface_args(ir, ir_len, opts, opts_len) {
        Ok((ir, id)) => result(&a2ui::to_surface(&ir, id.as_deref()).to_json()),
        Err(e) => error(&e),
    }
}

/// # Safety
/// As jot_compile.
#[no_mangle]
pub unsafe extern "C" fn jot_to_a2ui(ir: *const u8, ir_len: usize, opts: *const u8, opts_len: usize) -> *mut u8 {
    match surface_args(ir, ir_len, opts, opts_len) {
        Ok((ir, id)) => result(&a2ui::to_a2ui(&ir, id.as_deref()).to_json()),
        Err(e) => error(&e),
    }
}

#[no_mangle]
pub extern "C" fn jot_version() -> *mut u8 {
    result(&js::quoted(env!("CARGO_PKG_VERSION")))
}
