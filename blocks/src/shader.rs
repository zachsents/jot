//! A ` ```wgsl ` block under `shader`: one function, `frag`, checked and put in a whole module, in WGSL and
//! in Metal's language, with the uniforms it reads laid out for each frame.

use naga::back::msl;
use naga::front::wgsl;
use naga::valid::{Capabilities, ValidationFlags, Validator};
use serde_json::Value;

use crate::Fault;
use crate::canvas::Frame;

/// A shader ready to draw: entries `sh_vs` (a triangle over everything, 3 vertices, no buffers) and
/// `sh_fs`, and one uniform buffer, at `@group(0) @binding(0)` in WGSL and buffer 0 in Metal's.
#[derive(Clone, Debug, PartialEq)]
pub struct Shader {
    pub wgsl: String,
    pub msl: String,
    /// The uniforms after `res`, `mouse` and `time`, in order.
    pub fields: Vec<String>,
}

impl Shader {
    /// Checks a block's code. `ids` are the widget's numeric and boolean `#id`s; a name the code reads off
    /// `u` is a uniform whether or not it's one of them (0 until it's set).
    pub fn build<'a>(source: &str, ids: impl IntoIterator<Item = &'a str>) -> Result<Shader, Fault> {
        let fields = fields(source, ids);
        let above = prelude(&fields);
        let lines = above.lines().count() as u32;
        let code = format!("{above}\n{source}");
        let module = wgsl::parse_str(&code).map_err(|e| {
            let mut spots = e.labels().map(|(s, _)| s).filter(|s| line(&code, *s, lines).is_some());
            // two types that don't fit: the first is where one was asked for, the last where the other is
            let clash = e.message().starts_with("expected `") && e.message().contains("found `");
            let spot = if clash { spots.last() } else { spots.next() };
            let at = spot.and_then(|s| line(&code, s, lines));
            // what's wrong with the prelude's call to it is what's wrong with `frag`
            if at.is_none() && !source.contains("fn frag") {
                return Fault::new("there's no frag: write fn frag(uv: vec2f) -> vec4f { ... }", None);
            }
            if at.is_none() {
                return Fault::new(FRAG, line_of(source, "fn frag"));
            }
            let what = spot.filter(|_| clash).and_then(|s| code.get(s.to_range()?)).map_or(String::new(), |w| format!(", in `{w}`"));
            fault(&format!("{}{what}", e.message()), at)
        })?;
        for e in &module.entry_points {
            if e.name != "sh_vs" && e.name != "sh_fs" {
                return Err(fault(&format!("{} is an entry point, and the block has its own: write only frag and what it calls", e.name), line_of(source, &e.name)));
            }
        }
        for (_, g) in module.global_variables.iter() {
            if let (Some(_), Some(name)) = (&g.binding, &g.name)
                && name != "u"
            {
                return Err(fault(&format!("{name} is bound to a buffer or a texture, and a block has none but u: take it out"), line_of(source, name)));
            }
        }
        let info = Validator::new(ValidationFlags::all(), Capabilities::empty()).validate(&module).map_err(|e| {
            // the smallest thing it points at in the block is what's wrong; the rest is what that's in
            let spot = e.spans().filter(|(s, _)| line(&code, *s, lines).is_some()).filter_map(|(s, _)| Some((s, s.to_range()?))).min_by_key(|(_, r)| r.len());
            let at = spot.as_ref().and_then(|(s, _)| line(&code, **s, lines));
            // each error says what it's in, down to what's wrong
            let mut cause: &dyn std::error::Error = e.as_inner();
            while let Some(c) = cause.source() {
                cause = c;
            }
            let mut text = plainly(&cause.to_string());
            if let Some((_, r)) = spot
                && let Some(what) = code.get(r).filter(|w| w.len() <= 80 && !w.contains('\n'))
            {
                text += &format!(", in `{what}`");
            }
            if at.is_none() || text.contains("return type") {
                return Fault::new(FRAG, line_of(source, "fn frag"));
            }
            fault(&text, at)
        })?;
        if let Some((frag, f)) = module.functions.iter().find(|(_, f)| f.name.as_deref() == Some("frag")) {
            // read by nothing in it, neither the place nor any uniform: every pixel is one color, for good
            let u = module.global_variables.iter().find(|(_, g)| g.name.as_deref() == Some("u")).map(|(h, _)| h);
            let still = u.is_some_and(|u| info[frag][u].is_empty());
            let flat = f.expressions.iter().all(|(h, e)| !matches!(e, naga::Expression::FunctionArgument(_)) || info[frag][h].ref_count == 0);
            if still && flat {
                return Err(Fault::new("the shader draws one flat color on every pixel: frag's result doesn't depend on uv or u.time", line_of(source, "fn frag")));
            }
        }
        let msl = metal(&module, &info).map_err(|e| Fault::new(format!("it doesn't translate to Metal: {e}"), None))?;
        Ok(Shader { wgsl: code, msl, fields })
    }

    /// The uniform buffer for a frame, whole: `res` in pixels, `mouse` (0 to 1 across the box, up from its
    /// bottom; the middle until it's been there), `time`, then each field from the widget's state, and
    /// nothing up to 16 bytes. Every number is 4 bytes, as the machine has them.
    pub fn uniforms(&self, frame: &Frame, mouse: (f32, f32), state: &Value) -> Vec<f32> {
        let px = |v: f32| (v * if frame.scale > 0. { frame.scale } else { 1. }).round().max(1.);
        let mut out = vec![px(frame.w), px(frame.h), mouse.0, mouse.1, frame.t as f32];
        out.extend(self.fields.iter().map(|f| state.get(f).and_then(jot_runtime::value::number).unwrap_or(0.) as f32));
        out.resize(out.len().next_multiple_of(4), 0.);
        out
    }
}

const FRAG: &str = "frag must be fn frag(uv: vec2f) -> vec4f";

fn fault(message: &str, at: Option<u32>) -> Fault {
    Fault::new(at.map_or(message.to_string(), |n| format!("line {n}: {message}")), at)
}

/// The checker's words with types as WGSL writes them, and without the numbers it knows expressions by.
fn plainly(said: &str) -> String {
    let mut s = said.to_string();
    for (kind, short) in [("Float, width: 4", "f32"), ("Sint, width: 4", "i32"), ("Uint, width: 4", "u32"), ("Bool, width: 1", "bool"), ("AbstractFloat, width: 8", "f32"), ("AbstractInt, width: 8", "i32")] {
        let scalar = format!("Scalar {{ kind: {kind} }}");
        for (n, size) in [("Bi", 2), ("Tri", 3), ("Quad", 4)] {
            s = s.replace(&format!("Vector {{ size: {n}, scalar: {scalar} }}"), &format!("vec{size}<{short}>"));
            for (m, rows) in [("Bi", 2), ("Tri", 3), ("Quad", 4)] {
                s = s.replace(&format!("Matrix {{ columns: {n}, rows: {m}, scalar: {scalar} }}"), &format!("mat{size}x{rows}<{short}>"));
            }
        }
        s = s.replace(&format!("Scalar({scalar})"), short).replace(&scalar, short);
    }
    // `[3] (of type vec2<f32>)` is its type, and `[3]` alone says nothing
    let mut out = String::new();
    let mut rest = s.as_str();
    while let Some(i) = rest.find('[') {
        let end = rest[i + 1..].find(|c: char| !c.is_ascii_digit()).map_or(rest.len(), |n| i + 1 + n);
        if end == i + 1 || !rest[end..].starts_with(']') {
            out += &rest[..=i];
            rest = &rest[i + 1..];
            continue;
        }
        out += &rest[..i];
        rest = &rest[end + 1..];
        if let Some(of) = rest.strip_prefix(" (of type ")
            && let Some(close) = of.find(')')
        {
            out += &of[..close];
            rest = &of[close + 1..];
        } else if out.ends_with(' ') {
            out.pop();
        }
    }
    out + rest
}

/// The line of the block a span is on; none for one in the prelude.
fn line(code: &str, s: naga::Span, above: u32) -> Option<u32> {
    s.to_range()?;
    s.location(code).line_number.checked_sub(above).filter(|n| *n > 0)
}

fn line_of(source: &str, what: &str) -> Option<u32> {
    source.lines().position(|l| l.contains(what)).map(|i| i as u32 + 1)
}

/// The struct's extra members: the ids, then what the code reads off `u`.
fn fields<'a>(source: &str, ids: impl IntoIterator<Item = &'a str>) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    let mut add = |id: &str| {
        let name = !id.is_empty() && !id.as_bytes()[0].is_ascii_digit() && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_');
        if name && !["res", "mouse", "time"].contains(&id) && !out.iter().any(|o| o == id) {
            out.push(id.into());
        }
    };
    let read = reads(source);
    // an id WGSL won't have for a name (`target`, `__x`) is only the code's mistake if it reads it
    ids.into_iter().filter(|id| read.iter().any(|r| r == id) || usable(id)).for_each(&mut add);
    read.iter().for_each(|r| add(r));
    out
}

/// Whether WGSL takes a word as a name.
fn usable(id: &str) -> bool {
    id != "_" && !id.starts_with("__") && wgsl::parse_str(&format!("struct S {{ {id}: f32 }}")).is_ok()
}

/// Every `name` in a `u.name`, comments aside.
fn reads(source: &str) -> Vec<&str> {
    let word = |c: char| c.is_ascii_alphanumeric() || c == '_';
    let mut out = vec![];
    for l in source.lines() {
        let l = l.split("//").next().unwrap_or("");
        for (i, _) in l.match_indices('u') {
            if l[..i].ends_with(|c| word(c) || c == '.') {
                continue;
            }
            let Some(name) = l[i + 1..].trim_start().strip_prefix('.') else { continue };
            let name = name.trim_start();
            let end = name.find(|c| !word(c)).unwrap_or(name.len());
            if end > 0 && !name.as_bytes()[0].is_ascii_digit() {
                out.push(&name[..end]);
            }
        }
    }
    out
}

/// What goes above the block's code (docs/ESCAPES.md, and the web's `buildWGSL`, line for line).
fn prelude(fields: &[String]) -> String {
    let mut p = String::from("struct U {\n  res: vec2f,\n  mouse: vec2f,\n  time: f32,\n");
    for f in fields {
        p += &format!("  {f}: f32,\n");
    }
    p + "}
@group(0) @binding(0) var<uniform> u: U;
fn centered(uv: vec2f) -> vec2f { return (uv - 0.5) * vec2f(u.res.x / u.res.y, 1.0) * 2.0; }
fn palette(t: f32) -> vec3f { return vec3f(0.5) + vec3f(0.5) * cos(6.28318 * (vec3f(1.0) * t + vec3f(0.0, 0.33, 0.67))); }
@vertex fn sh_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = array<vec2f, 3>(vec2f(-1.0, -3.0), vec2f(3.0, 1.0), vec2f(-1.0, 1.0));
  return vec4f(p[i], 0.0, 1.0);
}
@fragment fn sh_fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  return frag(vec2f(pos.x / u.res.x, 1.0 - pos.y / u.res.y));
}"
}

fn metal(module: &naga::Module, info: &naga::valid::ModuleInfo) -> Result<String, String> {
    let buffer = msl::BindTarget { buffer: Some(0), ..Default::default() };
    let uses = || msl::EntryPointResources { resources: [(naga::ResourceBinding { group: 0, binding: 0 }, buffer.clone())].into(), ..Default::default() };
    let options = msl::Options {
        lang_version: (2, 4),
        per_entry_point_map: [("sh_vs".to_string(), uses()), ("sh_fs".to_string(), uses())].into(),
        fake_missing_bindings: false,
        ..Default::default()
    };
    let (text, out) = msl::write_string(module, info, &options, &msl::PipelineOptions::default()).map_err(|e| e.to_string())?;
    // the host asks for them by name
    match out.entry_point_names.iter().map(|n| n.as_deref().unwrap_or("")).collect::<Vec<_>>()[..] {
        ["sh_vs", "sh_fs"] => Ok(text),
        ref names => Err(format!("its entries came out as {names:?}")),
    }
}
