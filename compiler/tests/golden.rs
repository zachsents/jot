// The golden corpus (compiler/tests/golden, written by `bun scripts/golden.ts write`; it started as the
// TypeScript compiler's output, before that was retired): every case's compile JSON, toWire and toA2UI must
// be the same bytes, and every streamed prefix of the prefix sets must hash the same.
//
//   cargo test --release --test golden -- --nocapture

use std::fs;
use std::path::PathBuf;

use jot::{compile, to_a2ui, to_wire, Options, Value};

fn dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/golden")
}

/// FNV-1a 32 of the UTF-8 bytes, as 8 hex digits.
fn fnv32(s: &str) -> String {
    let mut h: u32 = 0x811c9dc5;
    for b in s.as_bytes() {
        h = (h ^ *b as u32).wrapping_mul(0x01000193);
    }
    format!("{:08x}", h)
}

/// A JSON parse error's message is the JS engine's own wording: keep what precedes it (`json: `, `data @x: `).
fn normalize(json: &str) -> String {
    const KEY: &str = "\"message\":\"";
    let mut out = String::with_capacity(json.len());
    let mut rest = json;
    while let Some(at) = rest.find(KEY) {
        let (head, tail) = rest.split_at(at + KEY.len());
        out.push_str(head);
        let lead = if tail.starts_with("json: ") {
            Some("json: ".len())
        } else if let Some(t) = tail.strip_prefix("data @") {
            let name = t.bytes().take_while(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-' | b'.')).count();
            if t[name..].starts_with(": ") {
                Some("data @".len() + name + 2)
            } else {
                None
            }
        } else {
            None
        };
        match lead {
            Some(n) => {
                out.push_str(&tail[..n]);
                out.push('*');
                // skip the rest of the string
                let b = tail.as_bytes();
                let mut i = n;
                while i < b.len() && b[i] != b'"' {
                    i += if b[i] == b'\\' { 2 } else { 1 };
                }
                rest = &tail[i..];
            }
            None => rest = tail,
        }
    }
    out.push_str(rest);
    out
}

fn options(opts: &Value) -> Options {
    Options {
        data: opts.at("data").as_obj().cloned(),
        final_: opts.at("final").truthy(),
    }
}

fn outputs(source: &str, opts: &Options) -> [String; 3] {
    let c = compile(source, opts);
    [normalize(&c.to_json()), to_wire(&c.ir).to_json(), to_a2ui(&c.ir, None).to_json()]
}

fn same(got: &str, want: &str) -> bool {
    match want.strip_prefix("fnv32:") {
        Some(h) => fnv32(got) == h,
        None => got == want,
    }
}

fn first_diff(a: &str, b: &str) -> String {
    let i = a.bytes().zip(b.bytes()).take_while(|(x, y)| x == y).count();
    let lo = |s: &str| {
        let mut k = i.saturating_sub(60);
        while !s.is_char_boundary(k) {
            k -= 1;
        }
        k
    };
    let hi = |s: &str| {
        let mut k = (i + 60).min(s.len());
        while !s.is_char_boundary(k) {
            k += 1;
        }
        k
    };
    format!("at byte {}:\n   got …{}…\n  want …{}…", i, &a[lo(a)..hi(a)], &b[lo(b)..hi(b)])
}

#[test]
fn golden_cases() {
    let cases = fs::read_to_string(dir().join("cases.jsonl")).unwrap();
    let expected = fs::read_to_string(dir().join("expected.txt")).unwrap();
    let exp: Vec<&str> = expected.trim_end_matches('\n').split('\n').collect();
    let mut pass = 0;
    let mut total = 0;
    let mut fails: Vec<String> = Vec::new();
    for (i, line) in cases.trim_end_matches('\n').split('\n').enumerate() {
        total += 1;
        let c = jot::json::parse(line).unwrap();
        let name = c.at("name").as_str().unwrap();
        let source = c.at("source").as_str().unwrap();
        let want = &exp[i * 4 + 1..i * 4 + 4];
        assert_eq!(exp[i * 4], name, "expected.txt is out of step with cases.jsonl");
        let got = outputs(source, &options(c.at("opts")));
        let bad: Vec<&str> = ["compile", "toWire", "toA2UI"].iter().enumerate().filter(|(k, _)| !same(&got[*k], want[*k])).map(|(_, n)| *n).collect();
        if bad.is_empty() {
            pass += 1;
        } else {
            let mut msg = format!("{}: {} differ", name, bad.join(", "));
            for (k, n) in ["compile", "toWire", "toA2UI"].iter().enumerate() {
                if bad.contains(n) && !want[k].starts_with("fnv32:") {
                    msg.push_str(&format!("\n  {} {}", n, first_diff(&got[k], want[k])));
                    break;
                }
            }
            fails.push(msg);
        }
    }
    for f in fails.iter().take(25) {
        println!("FAIL {}", f);
    }
    println!("golden: {}/{} cases match", pass, total);
    assert_eq!(pass, total, "{} golden cases differ", total - pass);
}

#[test]
fn golden_prefixes() {
    let text = fs::read_to_string(dir().join("prefixes.jsonl")).unwrap();
    let mut pass = 0usize;
    let mut total = 0usize;
    let mut fails: Vec<String> = Vec::new();
    for line in text.trim_end_matches('\n').split('\n') {
        let c = jot::json::parse(line).unwrap();
        let name = c.at("name").as_str().unwrap();
        let source = c.at("source").as_str().unwrap();
        let hashes = c.at("hashes").as_str().unwrap();
        let opts = options(c.at("opts"));
        let mut k = 0;
        for (at, ch) in source.char_indices() {
            let p = &source[..at + ch.len_utf8()];
            let got = fnv32(&normalize(&compile(p, &opts).to_json()));
            total += 1;
            if hashes.get(k..k + 8) == Some(got.as_str()) {
                pass += 1;
            } else if fails.len() < 25 {
                fails.push(format!("{}: the prefix of {} code points differs", name, k / 8 + 1));
            }
            k += 8;
        }
        assert_eq!(k, hashes.len(), "{}: the hashes don't cover the source", name);
    }
    for f in &fails {
        println!("FAIL {}", f);
    }
    println!("golden: {}/{} prefixes match", pass, total);
    assert_eq!(pass, total, "{} streamed prefixes differ", total - pass);
}
