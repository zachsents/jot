// Line-oriented, streaming-tolerant parser.
// Any prefix of a valid document parses: an unterminated string ends at the line's end,
// an unterminated fence holds what has arrived so far, an unknown token is skipped with a note.

use alloc::boxed::Box;
use alloc::format;
use alloc::rc::Rc;
use alloc::string::String;
use alloc::vec::Vec;
use core::cell::RefCell;

use crate::js;
use crate::value::{obj, Value};

#[derive(Clone, Debug, PartialEq)]
pub enum Tok {
    Word(String),
    Str { v: String, open: bool },
    Id(String),
    Def(String),
    Bind(String),
    Field(String),
    Trait(String),
    After(String),
    Before(String),
    State(String),
    Prop { k: String, v: String },
    Range(f64, f64),
    Num(f64),
    Op(char),
    Pipe,
    Gt,
}

#[derive(Clone, Debug)]
pub struct PartAst {
    pub name: String,
    pub mods: Vec<Tok>,
}

#[derive(Clone, Debug)]
pub struct Fence {
    pub lang: String,
    pub source: String,
    pub complete: bool,
}

/// A parsed line. Nodes are shared (a def's slot hands the same node to every place it's used), as the
/// reference compiler's objects were, so a change to one is seen wherever it sits.
#[derive(Clone, Debug, Default)]
pub struct AstNode {
    pub line: usize,
    pub indent: usize,
    pub ty: Option<String>,
    /// `#room > popup …` with no type: addresses a part of an existing entity
    pub target: Option<String>,
    pub head: Vec<Tok>,
    pub parts: Vec<PartAst>,
    pub fence: Option<Fence>,
    pub children: Vec<NodeRef>,
    pub partial: bool,
    /// a stable key other than `n<line>` (nodes expanded from a def)
    pub key: Option<String>,
    /// the def this node was expanded from
    pub def_of: Option<String>,
}

pub type NodeRef = Rc<RefCell<AstNode>>;

pub fn node(n: AstNode) -> NodeRef {
    Rc::new(RefCell::new(n))
}

#[derive(Clone, Debug, PartialEq)]
pub struct Diagnostic {
    pub line: usize,
    /// "info" or "warn"
    pub level: &'static str,
    pub message: String,
}

impl Diagnostic {
    pub fn warn(line: usize, message: String) -> Diagnostic {
        Diagnostic { line, level: "warn", message }
    }
    pub fn info(line: usize, message: String) -> Diagnostic {
        Diagnostic { line, level: "info", message }
    }
    pub fn to_value(&self) -> Value {
        obj([("line", Value::Num(self.line as f64)), ("level", Value::str(self.level)), ("message", Value::Str(self.message.clone()))])
    }
}

// ------------------------------------------------------------------ expressions

#[derive(Clone, Debug, PartialEq)]
pub enum Expr {
    Num(f64),
    Str(String),
    Bool(bool),
    /// ^field of the current collection item
    Field(String),
    /// #id of a stateful entity
    State(String),
    Bin(char, Box<Expr>, Box<Expr>),
    /// "text with {interpolation}"
    Tpl(Vec<TplPart>),
}

#[derive(Clone, Debug, PartialEq)]
pub enum TplPart {
    Lit(String),
    Expr(Expr),
}

impl Expr {
    /// The IR's JSON form: `{k: "num", v}`, `{k: "state", id}`, `{k: "bin", op, a, b}`, …
    pub fn to_value(&self) -> Value {
        match self {
            Expr::Num(n) => obj([("k", "num".into()), ("v", Value::Num(*n))]),
            Expr::Str(s) => obj([("k", "str".into()), ("v", Value::Str(s.clone()))]),
            Expr::Bool(b) => obj([("k", "bool".into()), ("v", Value::Bool(*b))]),
            Expr::Field(f) => obj([("k", "field".into()), ("name", Value::Str(f.clone()))]),
            Expr::State(id) => obj([("k", "state".into()), ("id", Value::Str(id.clone()))]),
            Expr::Bin(op, a, b) => {
                let mut o = String::new();
                o.push(*op);
                obj([("k", "bin".into()), ("op", Value::Str(o)), ("a", a.to_value()), ("b", b.to_value())])
            }
            Expr::Tpl(parts) => {
                let ps = parts
                    .iter()
                    .map(|p| match p {
                        TplPart::Lit(s) => Value::Str(s.clone()),
                        TplPart::Expr(e) => e.to_value(),
                    })
                    .collect();
                obj([("k", "tpl".into()), ("parts", Value::Arr(ps))])
            }
        }
    }
}

// ------------------------------------------------------------------ lexing

fn is_ident(c: u8) -> bool {
    c.is_ascii_alphanumeric() || c == b'_' || c == b'-' || c == b'.'
}

fn char_at(s: &str, i: usize) -> Option<char> {
    s.get(i..).and_then(|r| r.chars().next())
}

/// A name: letters, digits, `_`, `-` and `.`, less any dots it ends on ("1..14" is lexed elsewhere).
fn ident(src: &str, i: &mut usize) -> String {
    let b = src.as_bytes();
    let s = *i;
    while *i < b.len() && is_ident(b[*i]) {
        *i += 1;
    }
    while *i > s && b[*i - 1] == b'.' {
        *i -= 1;
    }
    String::from(&src[s..*i])
}

/// A string from its opening quote: escapes keep the character they escape; no closing quote leaves it open.
fn read_string(src: &str, i: &mut usize) -> (String, bool) {
    *i += 1;
    let mut v = String::new();
    let n = src.len();
    while *i < n {
        let c = char_at(src, *i).unwrap();
        if c == '\\' && *i + 1 < n {
            let e = char_at(src, *i + 1).unwrap();
            v.push(e);
            *i += 1 + e.len_utf8();
            continue;
        }
        if c == '"' {
            *i += 1;
            return (v, false);
        }
        v.push(c);
        *i += c.len_utf8();
    }
    (v, true)
}

/// A prop's or a default's value: a bracketed run, a string (as JSON), or everything up to whitespace.
fn read_value(src: &str, i: &mut usize) -> String {
    let b = src.as_bytes();
    let n = b.len();
    if b[*i] == b'[' {
        let s = *i;
        let mut depth = 0i64;
        while *i < n {
            if b[*i] == b'[' {
                depth += 1;
            }
            if b[*i] == b']' {
                depth -= 1;
                if depth == 0 {
                    *i += 1;
                    break;
                }
            }
            *i += 1;
        }
        return String::from(&src[s..*i]);
    }
    if b[*i] == b'"' {
        let (v, _) = read_string(src, i);
        return js::quoted(&v);
    }
    let s = *i;
    while *i < n {
        let c = char_at(src, *i).unwrap();
        if js::is_space(c) {
            break;
        }
        *i += c.len_utf8();
    }
    String::from(&src[s..*i])
}

/// `-?\d+(?:\.\d+)?(?:\.\.(-?\d+(?:\.\d+)?)?)?` from i: the end of the match.
fn number_end(b: &[u8], i: usize) -> usize {
    let n = b.len();
    let digits = |mut j: usize| {
        while j < n && b[j].is_ascii_digit() {
            j += 1;
        }
        j
    };
    let num = |j: usize| -> Option<usize> {
        let mut j = j;
        if j < n && b[j] == b'-' {
            j += 1;
        }
        if !(j < n && b[j].is_ascii_digit()) {
            return None;
        }
        j = digits(j);
        if j + 1 < n && b[j] == b'.' && b[j + 1].is_ascii_digit() {
            j = digits(j + 1);
        }
        Some(j)
    };
    let mut j = match num(i) {
        Some(j) => j,
        None => return i,
    };
    if j + 1 < n && b[j] == b'.' && b[j + 1] == b'.' {
        j += 2;
        if let Some(k) = num(j) {
            j = k;
        }
    }
    j
}

/// The end of a bare run from i: the next space, `|`, `=` or `//` (a comment), or the end of the line.
fn run_end(src: &str, i: usize) -> usize {
    let b = src.as_bytes();
    let mut j = i;
    while j < b.len() {
        let c = char_at(src, j).unwrap();
        if js::is_space(c) || c == '|' || c == '=' || (c == '/' && j + 1 < b.len() && b[j + 1] == b'/') {
            break;
        }
        j += c.len_utf8();
    }
    j
}

/// Whether a `|` comes right before `src[start..end]` or right after it (spaces aside): it's in an option list.
fn next_to_pipe(src: &str, start: usize, end: usize) -> bool {
    let before = src[..start].chars().rev().find(|c| !js::is_space(*c));
    let after = src[end..].chars().find(|c| !js::is_space(*c));
    before == Some('|') || after == Some('|')
}

fn js_number(s: &str) -> f64 {
    s.parse::<f64>().unwrap_or(f64::NAN)
}

pub fn lex_line(src: &str, line: usize, diags: &mut Vec<Diagnostic>) -> Vec<Tok> {
    let mut toks = Vec::new();
    let b = src.as_bytes();
    let n = b.len();
    let mut i = 0;
    while i < n {
        let c = char_at(src, i).unwrap();
        if c == ' ' || c == '\t' {
            i += 1;
            continue;
        }
        if c == '/' && i + 1 < n && b[i + 1] == b'/' {
            break; // comment to end of line
        }
        if c == '"' {
            let (v, open) = read_string(src, &mut i);
            toks.push(Tok::Str { v, open });
            continue;
        }
        let next = char_at(src, i + c.len_utf8());
        let space_after = match next {
            None => true,
            Some(x) => js::is_space(x),
        };
        if matches!(c, '+' | '-' | '*' | '/') && space_after {
            toks.push(Tok::Op(c));
            i += 1;
            continue;
        }
        if c == '|' {
            toks.push(Tok::Pipe);
            i += 1;
            continue;
        }
        if c == '>' {
            toks.push(Tok::Gt);
            i += 1;
            continue;
        }
        if matches!(c, '#' | '@' | '^' | '+' | '!' | '?' | ':') {
            i += 1;
            let name = ident(src, &mut i);
            if name.is_empty() {
                if i >= n {
                    break; // a sigil at the end of a streaming line
                }
                diags.push(Diagnostic::warn(line, format!("stray '{}' ignored", c)));
                continue;
            }
            toks.push(match c {
                '#' => Tok::Id(name),
                '@' => Tok::Bind(name),
                '^' => Tok::Field(name),
                '+' => Tok::Trait(name),
                '!' => Tok::After(name),
                '?' => Tok::Before(name),
                _ => Tok::State(name),
            });
            continue;
        }
        if c == '=' {
            i += 1;
            let v = if i < n { read_value(src, &mut i) } else { String::new() };
            toks.push(Tok::Def(v));
            continue;
        }
        if c.is_ascii_digit() || (c == '-' && matches!(next, Some(x) if x.is_ascii_digit())) {
            let end = number_end(b, i);
            // an option that starts with a digit (`7d | 30d`, `1000+`, `2026-07 | 2026-08`) is one label: the
            // run up to the next space, `|` or `=`, when it's more than a number and a `|` is next to it; so is a
            // number written with a leading zero (`000000 | 1E5AC8`, a hex color), kept as written
            let run = run_end(src, i);
            let leading_zero = b[i] == b'0' && end > i + 1 && b[i + 1].is_ascii_digit();
            if (end < run || leading_zero) && next_to_pipe(src, i, run) {
                toks.push(Tok::Word(String::from(&src[i..run])));
                i = run;
                continue;
            }
            let m = &src[i..end];
            i = end;
            if let Some(at) = m.find("..") {
                let (a, rest) = (&m[..at], &m[at + 2..]);
                if !rest.is_empty() {
                    toks.push(Tok::Range(js_number(a), js_number(rest)));
                }
            } else {
                toks.push(Tok::Num(js_number(m)));
            }
            continue;
        }
        if c.is_ascii_alphabetic() || c == '_' {
            let w = ident(src, &mut i);
            if i < n && b[i] == b':' && i + 1 < n && !js::is_space(char_at(src, i + 1).unwrap()) {
                i += 1;
                let v = read_value(src, &mut i);
                toks.push(Tok::Prop { k: w, v });
            } else if i < n && b[i] == b':' && i + 1 >= n {
                i += 1; // `tone:` mid-stream: wait for the value
            } else {
                toks.push(Tok::Word(w));
            }
            continue;
        }
        if c == '[' {
            let v = read_value(src, &mut i);
            toks.push(Tok::Word(v));
            continue;
        }
        diags.push(Diagnostic::warn(line, format!("unexpected '{}' ignored", c)));
        i += c.len_utf8();
    }
    toks
}

// ------------------------------------------------------------------ the document

/// Parse a whole (possibly partial) document. While a document streams, its last line (with no newline
/// yet) is partial and an unclosed fence is still being written. `final` says the source is complete: the
/// last line is whole and a fence left open runs to the end.
pub fn parse(text: &str, final_: bool) -> (Vec<NodeRef>, Vec<Diagnostic>) {
    let mut diagnostics = Vec::new();
    let lines: Vec<&str> = text.split('\n').collect();
    let ends_with_newline = text.ends_with('\n') || final_;
    let mut roots: Vec<NodeRef> = Vec::new();
    let mut stack: Vec<NodeRef> = Vec::new();

    let mut li = 0;
    while li < lines.len() {
        let raw = lines[li];
        let line_no = li + 1;
        let is_last = li == lines.len() - 1;
        let partial = is_last && !ends_with_newline;
        if js::trim(raw).is_empty() {
            li += 1;
            continue;
        }
        let indent = js::leading_space(raw);
        let body = js::trim(raw);

        if body.starts_with("```") {
            let mut lang = js::lower(js::trim(&body[3..]));
            if lang.is_empty() {
                lang = String::from("text");
            }
            let mut content: Vec<&str> = Vec::new();
            let mut complete = false;
            let mut j = li + 1;
            while j < lines.len() {
                let l = lines[j];
                if js::trim(l) == "```" {
                    complete = true;
                    break;
                }
                content.push(js::skip_chars(l, indent.min(js::leading_space(l))));
                j += 1;
            }
            // a complete document that ends inside a fence: the fence runs to the end (less the blank lines it ended on)
            if !complete && final_ {
                complete = true;
                while content.last().map_or(false, |l| js::trim(l).is_empty()) {
                    content.pop();
                }
            }
            // a fence is the body of the element above it when indented under it; however it's indented, when
            // that element takes its language and says nothing without it (a canvas with no script)
            let owns = |o: &NodeRef, any: bool| {
                let o = o.borrow();
                let langs = crate::vocab::fence_langs(o.ty.as_deref().unwrap_or(""));
                let lacks = langs.contains(&lang.as_str()) && (o.ty.as_deref() != Some("markdown") || o.head.is_empty());
                o.fence.is_none() && o.children.is_empty() && !langs.is_empty() && (any || lacks)
            };
            let after = stack.last().map_or(false, |o| owns(o, false));
            while !after && stack.last().map_or(false, |s| s.borrow().indent >= indent) {
                stack.pop();
            }
            let owner = stack.last().cloned();
            let attach = after || owner.as_ref().map_or(false, |o| owns(o, true));
            let fence = Fence { lang, source: content.join("\n"), complete };
            if attach {
                let o = owner.unwrap();
                let mut o = o.borrow_mut();
                o.fence = Some(fence);
                o.partial = o.partial || !complete;
            } else {
                let n = node(AstNode { line: line_no, indent, fence: Some(fence), partial: !complete, ..Default::default() });
                match owner {
                    Some(o) => o.borrow_mut().children.push(n),
                    None => roots.push(n),
                }
            }
            li = j + 1;
            continue;
        }

        let toks = lex_line(body, line_no, &mut diagnostics);
        if toks.is_empty() {
            li += 1;
            continue;
        }
        let mut n = AstNode { line: line_no, indent, partial, ..Default::default() };
        let mut k = 0;
        match &toks[0] {
            Tok::Word(w) => {
                n.ty = Some(w.clone());
                k = 1;
            }
            Tok::Id(v) if matches!(toks.get(1), Some(Tok::Gt)) => {
                n.target = Some(v.clone());
                k = 1;
            }
            _ => {}
        }
        // where tokens go: the head, or the mods of the part last named by `> part`
        let mut cur: Option<usize> = None;
        while k < toks.len() {
            if toks[k] == Tok::Gt {
                if let Some(Tok::Word(name)) = toks.get(k + 1) {
                    n.parts.push(PartAst { name: name.clone(), mods: Vec::new() });
                    cur = Some(n.parts.len() - 1);
                    k += 1;
                }
                k += 1;
                continue;
            }
            match cur {
                None => n.head.push(toks[k].clone()),
                Some(p) => n.parts[p].mods.push(toks[k].clone()),
            }
            k += 1;
        }
        // a line that is only `> part …` styles a part of its parent
        if n.ty.is_none() && n.target.is_none() && toks[0] == Tok::Gt {
            let parent = stack.iter().rev().find(|s| s.borrow().indent < indent).cloned();
            if let Some(p) = parent {
                p.borrow_mut().parts.extend(n.parts);
                li += 1;
                continue;
            }
        }
        let n = node(n);
        while stack.last().map_or(false, |s| s.borrow().indent >= indent) {
            stack.pop();
        }
        match stack.last() {
            Some(p) => p.borrow_mut().children.push(n.clone()),
            None => roots.push(n.clone()),
        }
        stack.push(n);
        li += 1;
    }
    (roots, diagnostics)
}

/// Build an expression from tokens starting at `from`: the expression and the index after it.
pub fn read_expr(toks: &[Tok], from: usize) -> Option<(Expr, usize)> {
    let operand = |t: Option<&Tok>| -> Option<Expr> {
        match t? {
            Tok::Num(v) => Some(Expr::Num(*v)),
            Tok::Field(v) => Some(Expr::Field(v.clone())),
            Tok::Id(v) => Some(Expr::State(v.clone())),
            // `@name` in an expression reads that value of the data model
            Tok::Bind(v) => Some(Expr::State(v.clone())),
            Tok::Str { v, .. } => Some(Expr::Str(v.clone())),
            _ => None,
        }
    };
    let first = operand(toks.get(from))?;
    let mut terms = alloc::vec![first];
    let mut ops: Vec<char> = Vec::new();
    let mut i = from + 1;
    while let Some(Tok::Op(op)) = toks.get(i) {
        match operand(toks.get(i + 1)) {
            Some(rhs) => {
                ops.push(*op);
                terms.push(rhs);
                i += 2;
            }
            None => {
                i += 1; // `^price /` mid-stream: drop the dangling operator
                break;
            }
        }
    }
    Some((fold(terms, ops), i))
}

fn fold(terms: Vec<Expr>, ops: Vec<char>) -> Expr {
    // * and / bind tighter than + and -
    let mut terms = terms.into_iter();
    let mut t2: Vec<Expr> = alloc::vec![terms.next().unwrap()];
    let mut o2: Vec<char> = Vec::new();
    for op in ops {
        let rhs = terms.next().unwrap();
        if op == '*' || op == '/' {
            let lhs = t2.pop().unwrap();
            t2.push(Expr::Bin(op, Box::new(lhs), Box::new(rhs)));
        } else {
            o2.push(op);
            t2.push(rhs);
        }
    }
    let mut t2 = t2.into_iter();
    let mut e = t2.next().unwrap();
    for op in o2 {
        e = Expr::Bin(op, Box::new(e), Box::new(t2.next().unwrap()));
    }
    e
}

/// `"Hello {^name}, {#n * 2} left"` → a template expression
pub fn parse_template(s: &str) -> Expr {
    if !s.contains('{') {
        return Expr::Str(String::from(s));
    }
    let mut parts: Vec<TplPart> = Vec::new();
    let mut i = 0;
    while i < s.len() {
        let open = match s[i..].find('{') {
            Some(o) => i + o,
            None => {
                parts.push(TplPart::Lit(String::from(&s[i..])));
                break;
            }
        };
        if open > i {
            parts.push(TplPart::Lit(String::from(&s[i..open])));
        }
        let close = match s[open..].find('}') {
            Some(c) => open + c,
            None => {
                // a half-written interpolation (`{#sc` while streaming) is hidden; a lone literal brace stays text
                if starts_interpolation(&s[open..]) && !ends_open(s) {
                    break;
                }
                parts.push(TplPart::Lit(String::from(&s[open..])));
                break;
            }
        };
        let inner = &s[open + 1..close];
        let mut ignore = Vec::new();
        let toks = lex_line(inner, 0, &mut ignore);
        if let Some((e, _)) = read_expr(&toks, 0) {
            parts.push(TplPart::Expr(e));
        }
        i = close + 1;
    }
    if parts.iter().all(|p| matches!(p, TplPart::Lit(_))) {
        let mut out = String::new();
        for p in parts {
            if let TplPart::Lit(x) = p {
                out.push_str(&x);
            }
        }
        return Expr::Str(out);
    }
    Expr::Tpl(parts)
}

/// `/^\{\s*[#^\w(]/`
fn starts_interpolation(s: &str) -> bool {
    let rest = s[1..].trim_start_matches(js::is_space);
    match rest.chars().next() {
        Some(c) => c == '#' || c == '^' || c == '@' || c == '(' || c == '_' || c.is_ascii_alphanumeric(),
        None => false,
    }
}

/// `/[\s;]$/`
fn ends_open(s: &str) -> bool {
    match s.chars().last() {
        Some(c) => js::is_space(c) || c == ';',
        None => false,
    }
}
