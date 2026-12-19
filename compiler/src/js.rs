// What the compiler needs of JavaScript's own semantics, so its output is byte for byte what the TypeScript
// compiler wrote: whitespace as `\s` and `trim()` see it, `String(number)`, `JSON.stringify` of a string, and
// string order as UTF-16 code units (the order `sort()` uses).

use alloc::string::String;
use core::cmp::Ordering;
use core::fmt::Write;

/// JavaScript's WhiteSpace and LineTerminator: what `\s` matches and `trim()` removes.
pub fn is_space(c: char) -> bool {
    matches!(
        c,
        '\u{9}'
            | '\u{a}'
            | '\u{b}'
            | '\u{c}'
            | '\u{d}'
            | ' '
            | '\u{a0}'
            | '\u{1680}'
            | '\u{2000}'..='\u{200a}'
            | '\u{2028}'
            | '\u{2029}'
            | '\u{202f}'
            | '\u{205f}'
            | '\u{3000}'
            | '\u{feff}'
    )
}

pub fn trim(s: &str) -> &str {
    s.trim_matches(is_space)
}

pub fn trim_start(s: &str) -> &str {
    s.trim_start_matches(is_space)
}

/// How many whitespace characters a line starts with (each is one UTF-16 unit, as `length` counts them).
pub fn leading_space(s: &str) -> usize {
    s.chars().take_while(|c| is_space(*c)).count()
}

/// `s` less its first `n` characters (or all of it).
pub fn skip_chars(s: &str, n: usize) -> &str {
    match s.char_indices().nth(n) {
        Some((i, _)) => &s[i..],
        None => "",
    }
}

/// `String(x)` for a number.
pub fn num_to_string(x: f64) -> String {
    let mut out = String::new();
    write_num(x, &mut out);
    out
}

pub fn write_num(x: f64, out: &mut String) {
    if x.is_nan() {
        out.push_str("NaN");
        return;
    }
    if x == 0.0 {
        out.push('0');
        return;
    }
    if x.is_infinite() {
        out.push_str(if x > 0.0 { "Infinity" } else { "-Infinity" });
        return;
    }
    let mut v = x;
    if v < 0.0 {
        out.push('-');
        v = -v;
    }
    // the shortest digits that read back as v (Rust's `{:e}`, as JavaScript picks them), and its exponent
    let mut e = String::new();
    let _ = write!(e, "{:e}", v);
    let (mant, exp) = match e.split_once('e') {
        Some(p) => p,
        None => (e.as_str(), "0"),
    };
    let exp: i32 = exp.parse().unwrap_or(0);
    let mut digits = String::with_capacity(mant.len());
    for c in mant.chars() {
        if c != '.' {
            digits.push(c);
        }
    }
    let k = digits.len() as i32;
    let n = exp + 1;
    if k <= n && n <= 21 {
        out.push_str(&digits);
        for _ in 0..(n - k) {
            out.push('0');
        }
    } else if 0 < n && n <= 21 {
        out.push_str(&digits[..n as usize]);
        out.push('.');
        out.push_str(&digits[n as usize..]);
    } else if -6 < n && n <= 0 {
        out.push_str("0.");
        for _ in 0..(-n) {
            out.push('0');
        }
        out.push_str(&digits);
    } else {
        out.push_str(&digits[..1]);
        if k > 1 {
            out.push('.');
            out.push_str(&digits[1..]);
        }
        out.push('e');
        out.push(if n - 1 >= 0 { '+' } else { '-' });
        let _ = write!(out, "{}", (n - 1).abs());
    }
}

/// `JSON.stringify(s)` for a string.
pub fn quote(s: &str, out: &mut String) {
    out.push('"');
    let bytes = s.as_bytes();
    let mut start = 0;
    for (i, &b) in bytes.iter().enumerate() {
        let esc: Option<&str> = match b {
            b'"' => Some("\\\""),
            b'\\' => Some("\\\\"),
            0x08 => Some("\\b"),
            0x0c => Some("\\f"),
            b'\n' => Some("\\n"),
            b'\r' => Some("\\r"),
            b'\t' => Some("\\t"),
            0..=0x1f => None,
            _ => continue,
        };
        out.push_str(&s[start..i]);
        match esc {
            Some(e) => out.push_str(e),
            None => {
                const HEX: &[u8; 16] = b"0123456789abcdef";
                out.push_str("\\u00");
                out.push(HEX[(b >> 4) as usize] as char);
                out.push(HEX[(b & 15) as usize] as char);
            }
        }
        start = i + 1;
    }
    out.push_str(&s[start..]);
    out.push('"');
}

pub fn quoted(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    quote(s, &mut out);
    out
}

/// String order as JavaScript compares strings: by UTF-16 code units.
pub fn cmp_utf16(a: &str, b: &str) -> Ordering {
    a.encode_utf16().cmp(b.encode_utf16())
}

pub fn utf16_len(s: &str) -> usize {
    s.chars().map(|c| c.len_utf16()).sum()
}

/// A key JavaScript orders first among an object's keys (an array index: 0 to 2^32 - 2, written canonically).
pub fn array_index(k: &str) -> Option<u32> {
    let b = k.as_bytes();
    if b.is_empty() || b.len() > 10 || (b[0] == b'0' && b.len() > 1) || !b.iter().all(|c| c.is_ascii_digit()) {
        return None;
    }
    let mut n: u64 = 0;
    for c in b {
        n = n * 10 + (c - b'0') as u64;
    }
    if n <= 4_294_967_294 {
        Some(n as u32)
    } else {
        None
    }
}

/// Names every plain JavaScript object inherits: `obj[name]` is truthy for them even when the object lacks them.
pub fn inherited(k: &str) -> bool {
    matches!(
        k,
        "constructor"
            | "__proto__"
            | "toString"
            | "toLocaleString"
            | "valueOf"
            | "hasOwnProperty"
            | "isPrototypeOf"
            | "propertyIsEnumerable"
            | "__defineGetter__"
            | "__defineSetter__"
            | "__lookupGetter__"
            | "__lookupSetter__"
    )
}

/// `toLowerCase()`
pub fn lower(s: &str) -> String {
    s.to_lowercase()
}
