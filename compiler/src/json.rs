// JSON.parse: the grammar JavaScript accepts, and the values it makes (an object's keys in JavaScript's
// order; a repeated key keeps its first place and its last value; `__proto__` is an ordinary own key).

use alloc::format;
use alloc::string::String;
use alloc::vec::Vec;

use crate::value::{Obj, Value};

/// Deeper than this, a document is refused rather than risk the stack.
const MAX_DEPTH: usize = 2000;

pub fn parse(s: &str) -> Result<Value, String> {
    let mut p = Parser { s: s.as_bytes(), src: s, i: 0, depth: 0 };
    p.ws();
    let v = p.value()?;
    p.ws();
    if p.i < p.s.len() {
        return Err(format!("Unexpected non-whitespace character after JSON at position {}", p.pos()));
    }
    Ok(v)
}

struct Parser<'a> {
    s: &'a [u8],
    src: &'a str,
    i: usize,
    depth: usize,
}

impl<'a> Parser<'a> {
    /// The position as JavaScript counts it (UTF-16 units).
    fn pos(&self) -> usize {
        crate::js::utf16_len(&self.src[..self.i.min(self.src.len())])
    }

    fn ws(&mut self) {
        while self.i < self.s.len() && matches!(self.s[self.i], b' ' | b'\t' | b'\n' | b'\r') {
            self.i += 1;
        }
    }

    fn unexpected(&self) -> String {
        if self.i >= self.s.len() {
            return String::from("Unexpected end of JSON input");
        }
        let c = self.src[self.i..].chars().next().unwrap_or('?');
        format!("Unexpected token '{}', at position {} is not valid JSON", c, self.pos())
    }

    fn value(&mut self) -> Result<Value, String> {
        if self.i >= self.s.len() {
            return Err(self.unexpected());
        }
        match self.s[self.i] {
            b'{' => self.object(),
            b'[' => self.array(),
            b'"' => Ok(Value::Str(self.string()?)),
            b't' => self.word("true", Value::Bool(true)),
            b'f' => self.word("false", Value::Bool(false)),
            b'n' => self.word("null", Value::Null),
            b'-' | b'0'..=b'9' => self.number(),
            _ => Err(self.unexpected()),
        }
    }

    fn word(&mut self, w: &str, v: Value) -> Result<Value, String> {
        for &b in w.as_bytes() {
            if self.i >= self.s.len() || self.s[self.i] != b {
                return Err(self.unexpected());
            }
            self.i += 1;
        }
        Ok(v)
    }

    fn digits(&mut self) -> usize {
        let s = self.i;
        while self.i < self.s.len() && self.s[self.i].is_ascii_digit() {
            self.i += 1;
        }
        self.i - s
    }

    fn number(&mut self) -> Result<Value, String> {
        let start = self.i;
        if self.s[self.i] == b'-' {
            self.i += 1;
        }
        if self.i >= self.s.len() {
            return Err(self.unexpected());
        }
        if self.s[self.i] == b'0' {
            self.i += 1;
        } else if self.digits() == 0 {
            return Err(self.unexpected());
        }
        if self.i < self.s.len() && self.s[self.i] == b'.' {
            self.i += 1;
            if self.digits() == 0 {
                return Err(self.unexpected());
            }
        }
        if self.i < self.s.len() && (self.s[self.i] == b'e' || self.s[self.i] == b'E') {
            self.i += 1;
            if self.i < self.s.len() && (self.s[self.i] == b'+' || self.s[self.i] == b'-') {
                self.i += 1;
            }
            if self.digits() == 0 {
                return Err(self.unexpected());
            }
        }
        let text = &self.src[start..self.i];
        Ok(Value::Num(text.parse::<f64>().unwrap_or(f64::NAN)))
    }

    fn hex4(&mut self) -> Result<u32, String> {
        let mut n = 0u32;
        for _ in 0..4 {
            if self.i >= self.s.len() {
                return Err(String::from("Unterminated string in JSON"));
            }
            let d = match self.s[self.i] {
                c @ b'0'..=b'9' => c - b'0',
                c @ b'a'..=b'f' => c - b'a' + 10,
                c @ b'A'..=b'F' => c - b'A' + 10,
                _ => return Err(format!("Bad Unicode escape in JSON at position {}", self.pos())),
            };
            n = n * 16 + d as u32;
            self.i += 1;
        }
        Ok(n)
    }

    fn string(&mut self) -> Result<String, String> {
        self.i += 1; // the opening quote
        let mut out = String::new();
        loop {
            // a run of plain characters at once
            let run = self.i;
            while self.i < self.s.len() && self.s[self.i] != b'"' && self.s[self.i] != b'\\' && self.s[self.i] >= 0x20 {
                self.i += 1;
            }
            out.push_str(&self.src[run..self.i]);
            if self.i >= self.s.len() {
                return Err(String::from("Unterminated string in JSON"));
            }
            match self.s[self.i] {
                b'"' => {
                    self.i += 1;
                    return Ok(out);
                }
                b'\\' => {
                    self.i += 1;
                    if self.i >= self.s.len() {
                        return Err(String::from("Unterminated string in JSON"));
                    }
                    let c = self.s[self.i];
                    self.i += 1;
                    match c {
                        b'"' => out.push('"'),
                        b'\\' => out.push('\\'),
                        b'/' => out.push('/'),
                        b'b' => out.push('\u{8}'),
                        b'f' => out.push('\u{c}'),
                        b'n' => out.push('\n'),
                        b'r' => out.push('\r'),
                        b't' => out.push('\t'),
                        b'u' => {
                            let hi = self.hex4()?;
                            if (0xd800..0xdc00).contains(&hi) {
                                // a pair, when the low half follows; a lone half can't be held, so it reads as U+FFFD
                                let save = self.i;
                                if self.s.get(self.i) == Some(&b'\\') && self.s.get(self.i + 1) == Some(&b'u') {
                                    self.i += 2;
                                    let lo = self.hex4()?;
                                    if (0xdc00..0xe000).contains(&lo) {
                                        let cp = 0x10000 + ((hi - 0xd800) << 10) + (lo - 0xdc00);
                                        out.push(char::from_u32(cp).unwrap_or('\u{fffd}'));
                                        continue;
                                    }
                                    self.i = save;
                                }
                                out.push('\u{fffd}');
                            } else {
                                out.push(char::from_u32(hi).unwrap_or('\u{fffd}'));
                            }
                        }
                        _ => {
                            self.i -= 1;
                            return Err(format!("Bad escaped character in JSON at position {}", self.pos()));
                        }
                    }
                }
                _ => return Err(format!("Bad control character in string literal in JSON at position {}", self.pos())),
            }
        }
    }

    fn enter(&mut self) -> Result<(), String> {
        self.depth += 1;
        if self.depth > MAX_DEPTH {
            return Err(String::from("JSON nested too deeply"));
        }
        Ok(())
    }

    fn array(&mut self) -> Result<Value, String> {
        self.enter()?;
        self.i += 1;
        let mut out = Vec::new();
        self.ws();
        if self.i < self.s.len() && self.s[self.i] == b']' {
            self.i += 1;
            self.depth -= 1;
            return Ok(Value::Arr(out));
        }
        loop {
            self.ws();
            out.push(self.value()?);
            self.ws();
            if self.i >= self.s.len() {
                return Err(self.unexpected());
            }
            match self.s[self.i] {
                b',' => self.i += 1,
                b']' => {
                    self.i += 1;
                    self.depth -= 1;
                    return Ok(Value::Arr(out));
                }
                _ => return Err(self.unexpected()),
            }
        }
    }

    fn object(&mut self) -> Result<Value, String> {
        self.enter()?;
        self.i += 1;
        let mut o = Obj::new();
        self.ws();
        if self.i < self.s.len() && self.s[self.i] == b'}' {
            self.i += 1;
            self.depth -= 1;
            return Ok(Value::Obj(o));
        }
        loop {
            self.ws();
            if self.i >= self.s.len() || self.s[self.i] != b'"' {
                return Err(self.unexpected());
            }
            let k = self.string()?;
            self.ws();
            if self.i >= self.s.len() || self.s[self.i] != b':' {
                return Err(self.unexpected());
            }
            self.i += 1;
            self.ws();
            let v = self.value()?;
            o.define(&k, v);
            self.ws();
            if self.i >= self.s.len() {
                return Err(self.unexpected());
            }
            match self.s[self.i] {
                b',' => self.i += 1,
                b'}' => {
                    self.i += 1;
                    self.depth -= 1;
                    return Ok(Value::Obj(o));
                }
                _ => return Err(self.unexpected()),
            }
        }
    }
}

/// A JSON string literal's text (`"a\"b"` → `a"b`), or None when it isn't one.
pub fn parse_string(s: &str) -> Option<String> {
    match parse(s) {
        Ok(Value::Str(v)) => Some(v),
        _ => None,
    }
}
