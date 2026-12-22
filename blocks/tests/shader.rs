//! The contract of a shader block (docs/ESCAPES.md): what's checked, what's said, and what's handed on.

use jot_blocks::canvas::Frame;
use jot_blocks::shader::Shader;
use serde_json::json;

fn fault(source: &str) -> (String, Option<u32>) {
    let f = Shader::build(source, []).map(|s| s.wgsl).expect_err(source);
    (f.message, f.line)
}

/// The ` ```wgsl ` blocks of a Jot source.
fn blocks(jot: &str) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    let mut indent = None;
    for l in jot.lines() {
        match indent {
            None if l.trim() == "```wgsl" => {
                indent = Some(l.len() - l.trim_start().len());
                out.push(String::new());
            }
            Some(_) if l.trim() == "```" => indent = None,
            Some(n) => {
                let last = out.last_mut().unwrap();
                last.push_str(l.get(n..).unwrap_or(""));
                last.push('\n');
            }
            None => {}
        }
    }
    out
}

#[test]
fn every_shader_in_the_repository_translates() {
    let mut n = 0;
    for f in ["bench/results/live/complex.jot", "bench/results/live/aurora.jot", "bench/results/live/broken.jot", "bench/scenarios/analytics/widget.jot", "compiler/tests/golden/extra/replay-most-complex-0.jot"] {
        let path = format!("{}/../{f}", env!("CARGO_MANIFEST_DIR"));
        for source in blocks(&std::fs::read_to_string(&path).unwrap()) {
            let s = Shader::build(&source, ["glow"]).unwrap_or_else(|e| panic!("{f}: {e}"));
            assert!(s.msl.contains("vertex sh_vsOutput sh_vs(") && s.msl.contains("fragment sh_fsOutput sh_fs("), "{}", s.msl);
            assert!(s.msl.contains("[[buffer(0)]]"));
            n += 1;
        }
    }
    assert_eq!(n, 5);
}

#[test]
fn uniforms_are_the_ids_and_what_the_code_reads() {
    let source = "// u.not_this\nfn frag(uv: vec2f) -> vec4f { return vec4f(u.speed * u.time, u . late, uv.x, 1.0); }";
    let s = Shader::build(source, ["on", "speed", "2x", "a-b", "time", "struct"]).unwrap();
    assert_eq!(s.fields, ["on", "speed", "late"]);
    assert!(s.wgsl.contains("  time: f32,\n  on: f32,\n  speed: f32,\n  late: f32,\n}"));
    let f = Frame { t: 1.5, w: 100., h: 50.2, scale: 2. };
    assert_eq!(s.uniforms(&f, (0.5, 0.25), &json!({ "on": true, "speed": "3" })), [200., 100., 0.5, 0.25, 1.5, 1., 3., 0.]);
}

#[test]
fn mistakes_have_their_line() {
    for (source, says, line) in [
        ("fn frag(uv: vec2f) -> vec4f {\n  let a = nope;\n  return vec4f(uv, a, 1.0);\n}", "line 2: no definition in scope for identifier: `nope`", Some(2)),
        ("fn frag(uv: vec2f) -> vec4f {\n  return vec4f(uv, 1.0, 1.0)\n}", "line 3: expected ", Some(3)),
        ("fn frag(uv: vec2f) -> vec4f {\n  let c: vec3f = uv;\n  return vec4f(c, 1.0);\n}", "line 2: ", Some(2)),
        ("fn frag(uv: vec2f) -> vec4f {\n  let c = uv * vec3f(1.0);\n  return vec4f(c, 1.0);\n}", "line 2: Operation Multiply can't work with vec2<f32> and vec3<f32>, in `uv * vec3f(1.0)`", Some(2)),
        ("fn frag(uv: vec2f) -> vec4f {\n  let c = sin(uv, 2.0);\n  return vec4f(c, 1.0, 1.0);\n}", "line 2: ", Some(2)),
        ("fn frag(uv: vec2f) -> vec4f {\n  let c = mix(uv, vec3f(1.0), 0.5);\n  return vec4f(c, 1.0, 1.0);\n}", "line 2: ", Some(2)),
        ("fn frag(uv: vec2f) -> vec4f {\n  let c = uv;\n  c.x = 2.0;\n  return vec4f(c, 1.0, 1.0);\n}", "line 3: ", Some(3)),
        ("fn frag(uv: vec2f) -> vec4f {\n  if (uv.x) { return vec4f(1.0); }\n  return vec4f(uv, 1.0, 1.0);\n}", "line 2: ", Some(2)),
        ("fn frag(uv: vec2f) -> vec4f {\n  return uv;\n}", "line 2: ", Some(2)),
        ("fn frag(uv: vec2f) -> vec4f {\n  let i = uv.x + 1;\n  let j = 2u;\n  return vec4f(uv, i, j);\n}", "line 4: expected `f32`, found `u32`", Some(4)),
        ("fn shade(uv: vec2f) -> vec4f { return vec4f(uv, 0.0, 1.0); }", "there's no frag", None),
        ("\nfn frag(uv: vec2f) -> vec3f { return vec3f(uv, 0.0); }", "frag must be fn frag(uv: vec2f) -> vec4f", Some(2)),
        ("fn frag(uv: vec3f) -> vec4f { return vec4f(uv, 0.0); }", "frag must be fn frag(uv: vec2f) -> vec4f", Some(1)),
        ("fn frag() -> vec4f { return vec4f(u.time); }", "frag must be fn frag(uv: vec2f) -> vec4f", Some(1)),
        ("fn frag(uv: vec2f) -> vec4f {\n  return vec4f(0.1, 0.2, 0.3, 1.0);\n}", "one flat color", Some(1)),
        ("@group(0) @binding(1) var t: texture_2d<f32>;\nfn frag(uv: vec2f) -> vec4f { return textureLoad(t, vec2i(uv), 0); }", "t is bound to a buffer or a texture", Some(1)),
        ("fn frag(uv: vec2f) -> vec4f { return vec4f(uv, 0.0, 1.0); }\n@compute @workgroup_size(1) fn go() {}", "go is an entry point", Some(2)),
        ("", "there's no frag", None),
    ] {
        let (m, l) = fault(source);
        println!("{l:?} {m}");
        assert!(m.contains(says) && l == line, "{source}\n{l:?} {m}");
    }
}

#[test]
fn a_shader_that_only_moves_is_fine() {
    Shader::build("fn frag(uv: vec2f) -> vec4f { return vec4f(palette(u.time), 1.0); }", []).unwrap();
    Shader::build("fn at() -> f32 { return u.mouse.x; }\nfn frag(uv: vec2f) -> vec4f { return vec4f(at()); }", []).unwrap();
    // a loop that never ends is the GPU's to stop: it's checked, not run
    Shader::build("fn frag(uv: vec2f) -> vec4f { var i = 0.0; loop { i += uv.x; if (i > 9.0) { break; } } return vec4f(i); }", []).unwrap();
}
