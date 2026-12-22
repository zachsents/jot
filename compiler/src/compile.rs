// AST → widget IR, plus a report of constructs, escapes and platform degradation.
//
// The IR is JSON (see docs/IR.md) and is built as a `Value` with JavaScript's object semantics, so it is the
// same bytes the reference compiler wrote, raw widget JSON spliced in from a ```json fence included.

use alloc::collections::BTreeMap;
use alloc::format;
use alloc::rc::Rc;
use alloc::string::String;
use alloc::vec::Vec;
use core::cell::RefCell;

use crate::defs::{collect_defs, expand_defs, Ctx};
use crate::js;
use crate::json;
use crate::parser::{parse, parse_template, read_expr, Diagnostic, Expr, NodeRef, PartAst, Tok, TplPart};
use crate::value::{obj, Obj, Value};
use crate::vocab;

/// How to compile.
#[derive(Clone, Debug, Default)]
pub struct Options {
    /// The host's data: each @collection's rows by name (a ```data fence of the same name wins).
    pub data: Option<Obj>,
    /// The source is complete (not a prefix of a stream): its last line is whole even with no trailing
    /// newline, so nothing is left partial (a chart reports, a video loads at once).
    pub final_: bool,
}

/// A compiled widget: the IR and the report, each as the JSON the IR doc describes.
#[derive(Clone, Debug)]
pub struct Compiled {
    pub ir: Value,
    pub report: Value,
}

impl Compiled {
    /// `{"ir": …, "report": …}`
    pub fn to_json(&self) -> String {
        let mut out = String::from("{\"ir\":");
        self.ir.write_json(&mut out);
        out.push_str(",\"report\":");
        self.report.write_json(&mut out);
        out.push('}');
        out
    }
}

fn parse_scalar(v: &str) -> Value {
    match v {
        "true" | "on" | "yes" => return Value::Bool(true),
        "false" | "off" | "no" => return Value::Bool(false),
        _ => {}
    }
    if is_decimal(v) {
        return Value::Num(v.parse::<f64>().unwrap_or(f64::NAN));
    }
    if v.starts_with('"') {
        return match json::parse_string(v) {
            Some(s) => Value::Str(s),
            None => match json::parse(v) {
                Ok(x) => x,
                Err(_) => Value::Str(String::from(&v[1..])),
            },
        };
    }
    Value::str(v)
}

/// `/^-?\d+(\.\d+)?$/`
fn is_decimal(v: &str) -> bool {
    let b = v.as_bytes();
    let mut i = 0;
    if i < b.len() && b[i] == b'-' {
        i += 1;
    }
    let s = i;
    while i < b.len() && b[i].is_ascii_digit() {
        i += 1;
    }
    if i == s {
        return false;
    }
    if i < b.len() && b[i] == b'.' {
        i += 1;
        let f = i;
        while i < b.len() && b[i].is_ascii_digit() {
            i += 1;
        }
        if i == f {
            return false;
        }
    }
    i == b.len()
}

fn parse_value(v: &str) -> Value {
    if let Some(id) = v.strip_prefix('#') {
        return Expr::State(String::from(id)).to_value();
    }
    // `key:@name` reads that value of the data model (`asof:@asOf`, `args:@camera`, `src:@line.src`)
    if let Some(name) = v.strip_prefix('@') {
        if !name.is_empty() {
            return Expr::State(String::from(name)).to_value();
        }
    }
    if let Some(name) = v.strip_prefix('^') {
        return Expr::Field(String::from(name)).to_value();
    }
    parse_scalar(v)
}

// ------------------------------------------------------------------ the nodes being built

#[derive(Clone, Debug, Default)]
struct Style {
    base: Obj,
    /// state → its tokens, in the order they first appeared
    states: Vec<(String, Obj)>,
}

impl Style {
    fn to_value(&self) -> Value {
        let mut states = Obj::new();
        for (k, m) in &self.states {
            states.set(k, Value::Obj(m.clone()));
        }
        obj([("base", Value::Obj(self.base.clone())), ("states", Value::Obj(states))])
    }

    fn state_mut(&mut self, name: &str) -> &mut Obj {
        let i = match self.states.iter().position(|(k, _)| k == name) {
            Some(i) => i,
            None => {
                self.states.push((String::from(name), Obj::new()));
                self.states.len() - 1
            }
        };
        &mut self.states[i].1
    }
}

#[derive(Clone, Debug, Default)]
struct Part {
    style: Style,
    placement: Option<&'static str>,
}

#[derive(Clone, Copy, PartialEq)]
enum Scope<'a> {
    Base,
    State(&'a str),
}

fn scope_set(style: &mut Style, scope: Scope, k: &str, v: Value) {
    match scope {
        Scope::Base => style.base.set(k, v),
        Scope::State(s) => style.state_mut(s).set(k, v),
    }
}

enum Child {
    Built(Rc<RefCell<BNode>>),
    /// raw widget JSON from a ```json fence
    Raw(Value),
}

struct BNode {
    key: String,
    ty: String,
    props: Obj,
    traits: Vec<String>,
    events: Vec<Value>,
    style: Style,
    parts: Vec<(String, Part)>,
    children: Vec<Child>,
    line: usize,
    /// the optional fields (partial, def, escape, text, value, id, default, bind, options, range), in the order
    /// they were first set
    opt: Obj,
}

impl BNode {
    fn part_mut(&mut self, name: &str) -> Option<&mut Part> {
        // `__proto__` names no part an object can hold
        if name == "__proto__" {
            return None;
        }
        let i = match self.parts.iter().position(|(k, _)| k == name) {
            Some(i) => i,
            None => {
                self.parts.push((String::from(name), Part::default()));
                self.parts.len() - 1
            }
        };
        Some(&mut self.parts[i].1)
    }

    fn id(&self) -> Option<&str> {
        self.opt.get("id").and_then(|v| v.as_str()).filter(|s| !s.is_empty())
    }

    fn to_value(&self) -> Value {
        let mut o = Obj::new();
        o.define("key", Value::Str(self.key.clone()));
        o.define("type", Value::Str(self.ty.clone()));
        o.define("props", Value::Obj(self.props.clone()));
        o.define("traits", Value::Arr(self.traits.iter().map(|t| Value::Str(t.clone())).collect()));
        o.define("events", Value::Arr(self.events.clone()));
        o.define("style", self.style.to_value());
        let mut parts = Obj::new();
        for (name, p) in &self.parts {
            let mut x = Obj::new();
            x.define("style", p.style.to_value());
            if let Some(pl) = p.placement {
                x.define("placement", Value::str(pl));
            }
            parts.set(name, Value::Obj(x));
        }
        o.define("parts", Value::Obj(parts));
        o.define(
            "children",
            Value::Arr(
                self.children
                    .iter()
                    .map(|c| match c {
                        Child::Built(b) => b.borrow().to_value(),
                        Child::Raw(v) => v.clone(),
                    })
                    .collect(),
            ),
        );
        o.define("line", Value::Num(self.line as f64));
        for (k, v) in self.opt.iter() {
            o.define(k, v.clone());
        }
        Value::Obj(o)
    }
}

/// Apply `:state`, `:placement` and `key:value` mods to a part's style.
fn apply_mods(mods: &[Tok], style: &mut Style, placement: &mut Option<&'static str>, line: usize, diags: &mut Vec<Diagnostic>) {
    let mut scope: Scope = Scope::Base;
    for tok in mods {
        match tok {
            Tok::State(v) => {
                if let Some(p) = vocab::placement(v) {
                    *placement = Some(p);
                } else if vocab::is_state(v) {
                    style.state_mut(v);
                    scope = Scope::State(v);
                } else {
                    diags.push(Diagnostic::warn(line, format!("unknown state :{}", v)));
                }
            }
            Tok::Prop { k, v } => scope_set(style, scope, k, parse_value(v)),
            _ => {}
        }
    }
}

/// Elements that say a name and a line about it, and show no value beside them.
const TITLED: &[&str] = &["empty", "event", "heading", "step", "title"];
/// Elements with nothing to show but their words: a field alone is what they say (a `link`'s is where it goes, unless
/// it has an `href:`).
const SAID: &[&str] = &["button", "empty", "event", "step"];

/// A value as words, in the element's `fmt:`.
fn said(e: Expr) -> Value {
    Expr::Tpl(alloc::vec![TplPart::Expr(e)]).to_value()
}

/// The first `{^field}`, `{#id}` or `{@name}` in a prop's string.
fn braced(s: &str) -> Option<&str> {
    s.match_indices('{').find_map(|(i, _)| {
        let end = i + s[i..].find('}')?;
        let name = s[i + 1..end].strip_prefix(['^', '#', '@'])?;
        (!name.is_empty() && name.bytes().all(|b| b.is_ascii_alphanumeric() || !b.is_ascii() || b"_.-".contains(&b))).then(|| &s[i..=end])
    })
}

struct Target {
    id: String,
    parts: Vec<PartAst>,
    line: usize,
}

struct Builder<'a> {
    diagnostics: &'a mut Vec<Diagnostic>,
    state: Obj,
    data: Obj,
    /// data keys still holding the host's rows (a fence of the same name replaces them)
    host: Vec<String>,
    targets: Vec<Target>,
    by_id: BTreeMap<String, Rc<RefCell<BNode>>>,
    /// every `@name` a node binds rows from, and every control's `#id` with its line (an #id named like one warns)
    binds: Vec<String>,
    ids: Vec<(String, usize)>,
}

impl Builder<'_> {
    fn build(&mut self, a: &NodeRef) -> Rc<RefCell<BNode>> {
        let a = a.borrow();
        // a bare fence becomes an escape node of its language
        let ty: String = match &a.ty {
            Some(t) => t.clone(),
            None => match &a.fence {
                Some(f) => String::from(vocab::fence_type(&f.lang).unwrap_or("html")),
                None => String::from(match a.head.first() {
                    Some(Tok::Str { .. }) | Some(Tok::Field(_)) => "text",
                    _ => "row",
                }),
            },
        };
        if !vocab::is_component(&ty) {
            self.diagnostics.push(Diagnostic::warn(a.line, format!("unknown component '{}', drawn as a box", ty)));
        }
        let comp = vocab::component(&ty);
        let mut node = BNode {
            key: a.key.clone().unwrap_or_else(|| format!("n{}", a.line)),
            ty: ty.clone(),
            props: Obj::new(),
            traits: Vec::new(),
            events: Vec::new(),
            style: Style::default(),
            parts: Vec::new(),
            children: Vec::new(),
            line: a.line,
            opt: Obj::new(),
        };
        if a.partial {
            node.opt.set("partial", Value::Bool(true));
        }
        if let Some(d) = &a.def_of {
            node.opt.set("def", Value::Str(d.clone()));
        }
        if let Some(f) = &a.fence {
            node.opt.set(
                "escape",
                obj([("lang", Value::Str(f.lang.clone())), ("source", Value::Str(f.source.clone())), ("complete", Value::Bool(f.complete))]),
            );
        }

        let toks = &a.head;
        let mut options: Vec<String> = Vec::new();
        let mut piped = false;
        let flag_words: &[&str] = comp.map(|c| c.flags).unwrap_or(&[]);
        let mut placement: Option<&'static str> = None;
        let mut scope: Scope = Scope::Base;
        // an @name a control first read as its #id (a #id after it makes it the options instead)
        let mut bind_as_id: Option<String> = None;
        // the last lone ^field read (a second one makes it the label)
        let mut lone_read: Option<Expr> = None;
        let mut i = 0;
        while i < toks.len() {
            let tok = &toks[i];
            let prev_pipe = i > 0 && toks[i - 1] == Tok::Pipe;
            let next_pipe = toks.get(i + 1) == Some(&Tok::Pipe);
            match tok {
                Tok::Str { v, .. } => {
                    if prev_pipe || next_pipe {
                        options.push(v.clone());
                        piped = true;
                        i += 1;
                        continue;
                    }
                    if !node.opt.contains("text") && (ty == "item" || TITLED.contains(&ty.as_str())) {
                        if let Some(first) = lone_read.take() {
                            // `item ^name "by {^who}"`: its name, then the line about it, as two strings are
                            node.opt.remove("value");
                            node.opt.set("text", said(first));
                        }
                    }
                    if !node.opt.contains("text") {
                        node.opt.set("text", parse_template(v).to_value());
                    } else {
                        // a plain subtitle stays a plain string (the same on the wire both ways)
                        let sub = match parse_template(v) {
                            Expr::Str(s) => Value::Str(s),
                            t => t.to_value(),
                        };
                        node.props.set("sub", sub);
                    }
                }
                Tok::Word(v) => {
                    if vocab::is_flag(v) && !prev_pipe && !next_pipe {
                        scope_set(&mut node.style, scope, v, Value::Bool(true));
                    } else if !prev_pipe && !next_pipe && (vocab::is_global_flag(v) || flag_words.contains(&v.as_str())) {
                        // a bare flag word (`multiple`, `required`, a component's own) is a boolean prop, not an option
                        node.props.set(v, Value::Bool(true));
                    } else {
                        options.push(v.clone());
                        if prev_pipe || next_pipe {
                            piped = true;
                        }
                    }
                }
                Tok::Pipe | Tok::Op(_) | Tok::Gt => {}
                Tok::Id(_) | Tok::Field(_) | Tok::Num(_) => {
                    if let Tok::Num(n) = tok {
                        if prev_pipe || next_pipe {
                            options.push(js::num_to_string(*n));
                            piped = true;
                            i += 1;
                            continue;
                        }
                    }
                    if let Tok::Id(v) = tok {
                        if !matches!(toks.get(i + 1), Some(Tok::Op(_))) {
                            // `select @fruits #pick`: the @name first read as its #id is where its options come from
                            if let Some(b) = bind_as_id.take() {
                                node.opt.set("bind", Value::Str(b));
                            }
                            node.opt.set("id", Value::Str(v.clone()));
                            i += 1;
                            continue;
                        }
                    }
                    if let Some((e, next)) = read_expr(toks, i) {
                        let lone = matches!(tok, Tok::Field(_)) && next == i + 1;
                        if lone && !node.opt.contains("text") {
                            if let Some(first) = lone_read.take() {
                                if comp.map_or(false, |c| c.state.is_some()) {
                                    // `checkbox ^done ^label`: a control holds the first, and a second is its words
                                    node.opt.set("text", said(e));
                                    i = next;
                                    continue;
                                }
                                // `item ^label ^value`: a second makes the first the label, as a string before it would be
                                node.opt.set("text", said(first));
                                if TITLED.contains(&ty.as_str()) {
                                    // `event ^title ^detail`: two lines of words, as two strings are
                                    node.opt.remove("value");
                                    node.props.set("sub", said(e));
                                    i = next;
                                    continue;
                                }
                            }
                        }
                        lone_read = if lone { Some(e.clone()) } else { None };
                        node.opt.set("value", e.to_value());
                        i = next;
                        continue;
                    }
                }
                Tok::Def(v) => {
                    if !v.is_empty() {
                        node.opt.set("default", parse_scalar(v));
                    }
                }
                Tok::Bind(v) => {
                    if comp.map_or(false, |c| c.scalar) && !node.opt.contains("value") {
                        // an element that shows one value reads it: `title @day`, `meter @load / @cores`
                        match read_expr(toks, i) {
                            Some((e, next)) => {
                                node.opt.set("value", e.to_value());
                                i = next;
                                continue;
                            }
                            None => node.opt.set("value", Expr::State(v.clone()).to_value()),
                        }
                    } else if comp.map_or(false, |c| c.collection) || ty == "chart" || ty == "data" {
                        node.opt.set("bind", Value::Str(v.clone()));
                    } else if ty != "menu" && comp.map_or(false, |c| c.state.is_some()) {
                        // (a menu's rows are what it lists: whether it's open is only ever its #id)
                        if node.opt.contains("id") {
                            // `select #pick @fruits`: it has its #id, so @fruits is where its options come from
                            node.opt.set("bind", Value::Str(v.clone()));
                        } else {
                            node.opt.set("id", Value::Str(v.clone()));
                            bind_as_id = Some(v.clone());
                        }
                    } else {
                        node.opt.set("bind", Value::Str(v.clone()));
                    }
                }
                Tok::Trait(v) => {
                    if !vocab::is_trait(v) {
                        self.diagnostics.push(Diagnostic::warn(a.line, format!("unknown behavior +{}", v)));
                    }
                    if !node.traits.contains(v) {
                        node.traits.push(v.clone());
                    }
                }
                Tok::After(v) => node.events.push(obj([("kind", "after".into()), ("action", Value::Str(v.clone()))])),
                Tok::Before(v) => node.events.push(obj([("kind", "before".into()), ("action", Value::Str(v.clone()))])),
                Tok::State(v) => {
                    if let Some(p) = vocab::placement(v) {
                        placement = Some(p);
                    } else if vocab::is_state(v) {
                        node.style.state_mut(v);
                        scope = Scope::State(v);
                    } else {
                        self.diagnostics.push(Diagnostic::warn(a.line, format!("unknown state :{}", v)));
                    }
                }
                Tok::Prop { k, v } => {
                    // (what a press copies is filled in then)
                    if let Some(read) = Some(v).filter(|_| k != "copy").and_then(|v| braced(v)) {
                        self.diagnostics.push(Diagnostic::warn(
                            a.line,
                            format!("{} in {}: stays as written, only an element's own words are filled in: read a whole value ({}:^field) from the data", read, k, k),
                        ));
                    }
                    if vocab::is_style_key(k) {
                        scope_set(&mut node.style, scope, k, parse_value(v));
                    } else {
                        node.props.set(k, parse_value(v));
                    }
                }
                Tok::Range(lo, hi) => node.opt.set("range", Value::Arr(alloc::vec![Value::Num(*lo), Value::Num(*hi)])),
            }
            i += 1;
        }
        let says = SAID.contains(&ty.as_str()) || (ty == "link" && (node.props.contains("href") || node.props.contains("url")));
        if let Some(e) = lone_read.filter(|_| says && !node.opt.contains("text")) {
            node.opt.remove("value");
            node.opt.set("text", said(e));
        }
        if let Some(v) = &bind_as_id {
            self.diagnostics.push(Diagnostic::info(a.line, format!("@{} on a {} read as #{}", v, ty, v)));
        }
        if let Some(b) = node.opt.get("bind").and_then(|b| b.as_str()) {
            self.binds.push(String::from(b));
        }
        if !options.is_empty() {
            node.opt.set("options", Value::Arr(options.iter().map(|o| Value::Str(o.clone())).collect()));
        }
        if let Some(p) = placement {
            if let Some(popup) = node.part_mut("popup") {
                popup.placement = Some(p);
            }
        }
        for p in &a.parts {
            if let Some(part) = node.part_mut(&p.name) {
                let mut pl = part.placement;
                apply_mods(&p.mods, &mut part.style, &mut pl, a.line, self.diagnostics);
                if pl.is_some() {
                    part.placement = pl;
                }
            }
        }

        // state entity
        if let Some(id) = node.id().map(String::from) {
            match comp.and_then(|c| c.state) {
                Some(kind) => {
                    // `multiple` makes a select or a toggle group hold several values: a list, as checks do
                    let multiple = matches!(node.props.at("multiple"), Value::Bool(true));
                    let kind = if multiple && matches!(ty.as_str(), "select" | "toggles") { "list" } else { kind };
                    let mut d = node.opt.get("default").cloned().unwrap_or(Value::Undefined);
                    if d.is_undefined() {
                        d = match kind {
                            "number" => match node.opt.get("range").and_then(|r| r.as_arr()).and_then(|r| r.first()) {
                                Some(lo) => lo.clone(),
                                None => Value::Num(0.0),
                            },
                            "boolean" => Value::Bool(false),
                            // a string control starts on its first choice only when it has a real list of choices (a | b);
                            // tabs (their choices are their `tab`s) start on none, and draw their first
                            "string" => {
                                if piped {
                                    Value::Str(options.first().cloned().unwrap_or_default())
                                } else if ty == "tabs" {
                                    Value::Null
                                } else {
                                    Value::str("")
                                }
                            }
                            "list" => Value::Arr(Vec::new()),
                            _ => Value::Null,
                        };
                    }
                    if kind == "list" {
                        if let Value::Str(s) = &d {
                            d = Value::Arr(s.split(',').map(js::trim).filter(|x| !x.is_empty()).map(Value::str).collect());
                        }
                        if !matches!(d, Value::Null | Value::Arr(_)) {
                            d = Value::Arr(alloc::vec![d]);
                        }
                    }
                    let entity = obj([("id", Value::Str(id.clone())), ("kind", Value::str(kind)), ("default", d), ("node", Value::Str(node.key.clone()))]);
                    self.state.set(&id, entity);
                    self.ids.push((id.clone(), a.line));
                }
                None => {
                    if !self.state.truthy_at(&id) {
                        let mut d = match node.opt.get("default") {
                            Some(v) if !v.is_nullish() => v.clone(),
                            _ => Value::Null,
                        };
                        // `combobox multiple =Rust` holds a list, as a multiple select does
                        let list = ty == "combobox" && matches!(node.props.at("multiple"), Value::Bool(true));
                        if list {
                            d = match d {
                                Value::Str(s) => Value::Arr(s.split(',').map(js::trim).filter(|x| !x.is_empty()).map(Value::str).collect()),
                                Value::Null => Value::Arr(Vec::new()),
                                Value::Arr(xs) => Value::Arr(xs),
                                other => Value::Arr(alloc::vec![other]),
                            };
                            self.ids.push((id.clone(), a.line));
                        }
                        let entity = obj([("id", Value::Str(id.clone())), ("kind", Value::str(if list { "list" } else { "any" })), ("default", d), ("node", Value::Str(node.key.clone()))]);
                        self.state.set(&id, entity);
                    }
                }
            }
        }

        // data fences fill collections instead of rendering
        let escape = node.opt.get("escape").cloned();
        let bind = node.opt.get("bind").and_then(|b| b.as_str()).filter(|b| !b.is_empty()).map(String::from);
        if ty == "data" {
            if let Some(esc) = &escape {
                if esc.at("complete").truthy() {
                    if let Some(bind) = &bind {
                        match json::parse(esc.at("source").as_str().unwrap_or("")) {
                            Ok(v) => {
                                // a list is a collection; an object or a scalar is one value of the data model
                                let rows = v;
                                if bind != "__proto__" || self.data.contains(bind) {
                                    self.host.retain(|k| k != bind);
                                }
                                self.data.set(bind, rows);
                            }
                            Err(e) => self.diagnostics.push(Diagnostic::warn(a.line, format!("data @{}: {}", bind, e))),
                        }
                    }
                }
            }
        }
        // a raw widget-JSON fence is spliced in as IR, still addressable
        if ty == "json" && escape.as_ref().map_or(false, |e| e.at("complete").truthy()) {
            let source = String::from(escape.as_ref().unwrap().at("source").as_str().unwrap_or(""));
            let spliced = json::parse(&source).and_then(|raw| {
                let list = match raw {
                    Value::Arr(a) => a,
                    r => alloc::vec![r],
                };
                let mut out = Vec::new();
                for (i, r) in list.iter().enumerate() {
                    out.push(from_wire(r, &format!("{}.{}", node.key, i), a.line)?);
                }
                Ok(out)
            });
            match spliced {
                Ok(nodes) => node.children = nodes.into_iter().map(Child::Raw).collect(),
                Err(e) => self.diagnostics.push(Diagnostic::warn(a.line, format!("json: {}", e))),
            }
        }

        let id = node.id().map(String::from);
        let rc = Rc::new(RefCell::new(node));
        if let Some(id) = id {
            self.by_id.insert(id, rc.clone());
        }

        for c in &a.children {
            {
                let cb = c.borrow();
                if cb.ty.is_none() && cb.fence.is_none() && cb.target.is_none() && cb.head.is_empty() {
                    continue;
                }
                if cb.target.is_some() && cb.ty.is_none() {
                    self.targets.push(Target { id: cb.target.clone().unwrap(), parts: cb.parts.clone(), line: cb.line });
                    continue;
                }
            }
            let child = self.build(c);
            rc.borrow_mut().children.push(Child::Built(child));
        }
        rc
    }
}

/// Compile Jot source to the IR and its report.
pub fn compile(source: &str, opts: &Options) -> Compiled {
    compile_with_host(source, opts).0
}

/// compile(), and the data keys that still hold the host's rows (for a caller that passed placeholders).
pub fn compile_with_host(source: &str, opts: &Options) -> (Compiled, Vec<String>) {
    let (mut nodes, ast_diags) = parse(source, opts.final_);
    let mut diagnostics: Vec<Diagnostic> = ast_diags;
    let table = collect_defs(&mut nodes, &mut diagnostics);
    let mut ctx = Ctx { instance_seq: 0 };
    let nodes = expand_defs(nodes, &table, &mut diagnostics, 0, &mut ctx);

    let mut data = Obj::new();
    let mut host = Vec::new();
    if let Some(d) = &opts.data {
        for (k, v) in d.iter() {
            data.define(k, v.clone());
            host.push(k.clone());
        }
    }
    let mut b = Builder { diagnostics: &mut diagnostics, state: Obj::new(), data, host, targets: Vec::new(), by_id: BTreeMap::new(), binds: Vec::new(), ids: Vec::new() };
    let mut built: Vec<Rc<RefCell<BNode>>> = Vec::new();
    for a in &nodes {
        {
            let ab = a.borrow();
            if ab.target.is_some() && ab.ty.is_none() {
                b.targets.push(Target { id: ab.target.clone().unwrap(), parts: ab.parts.clone(), line: ab.line });
                continue;
            }
        }
        built.push(b.build(a));
    }
    // `#room > popup :above` lines address parts of entities declared elsewhere
    let targets = core::mem::take(&mut b.targets);
    for t in &targets {
        let node = match b.by_id.get(&t.id) {
            Some(n) => n.clone(),
            None => {
                b.diagnostics.push(Diagnostic::info(t.line, format!("#{} not declared yet", t.id)));
                continue;
            }
        };
        let mut n = node.borrow_mut();
        for p in &t.parts {
            if let Some(part) = n.part_mut(&p.name) {
                let mut pl = part.placement;
                apply_mods(&p.mods, &mut part.style, &mut pl, t.line, b.diagnostics);
                if pl.is_some() {
                    part.placement = pl;
                }
            }
        }
    }
    // a control's #id named like a collection shares its one slot: picking would replace the rows
    for (id, line) in &b.ids {
        if b.binds.iter().any(|x| x == id) {
            b.diagnostics.push(Diagnostic::warn(*line, format!("#{} shares its name with the collection @{}: one slot holds both, so its value would replace those rows", id, id)));
        }
    }
    let Builder { state, data, host, .. } = b;
    let mut ir = Obj::new();
    ir.define("version", Value::Num(1.0));
    ir.define("nodes", Value::Arr(built.iter().map(|n| n.borrow().to_value()).collect()));
    ir.define("state", Value::Obj(state));
    ir.define("data", Value::Obj(data));
    let ir = Value::Obj(ir);
    let report = make_report(&ir, &diagnostics);
    (Compiled { ir, report }, host)
}

// ------------------------------------------------------------------ raw widget JSON

/// Raw widget JSON (the wire format) back into an IR node, for ```json escapes. A value JavaScript couldn't
/// read (children that aren't a list, a type that can't be a string) fails the whole fence.
fn from_wire(raw: &Value, key: &str, line: usize) -> Result<Value, String> {
    let or = |v: &Value, d: Value| if v.is_nullish() { d } else { v.clone() };
    let ty = match raw.at("type") {
        Value::Undefined | Value::Null => String::from("col"),
        t => t.to_js_string().ok_or_else(|| String::from("Cannot convert object to primitive value"))?,
    };
    let mut n = Obj::new();
    n.define("key", Value::str(key));
    n.define("type", Value::Str(ty));
    n.define("props", or(raw.at("props"), Value::Obj(Obj::new())));
    n.define("traits", or(raw.at("traits"), Value::Arr(Vec::new())));
    n.define("events", or(raw.at("events"), Value::Arr(Vec::new())));
    let style = raw.at("style");
    n.define(
        "style",
        obj([("base", or(style.at("base"), Value::Obj(Obj::new()))), ("states", or(style.at("states"), Value::Obj(Obj::new())))]),
    );
    n.define("parts", or(raw.at("parts"), Value::Obj(Obj::new())));
    n.define("children", Value::Arr(Vec::new()));
    n.define("line", Value::Num(line as f64));
    match raw.at("text") {
        Value::Str(s) => n.define("text", Expr::Str(s.clone()).to_value()),
        t if t.truthy() => n.define("text", t.clone()),
        _ => {}
    }
    match raw.at("value") {
        Value::Undefined => {}
        Value::Num(x) => n.define("value", Expr::Num(*x).to_value()),
        v => n.define("value", v.clone()),
    }
    for k in ["id", "default", "bind", "options", "range"] {
        let v = raw.at(k);
        if !v.is_undefined() {
            n.define(k, v.clone());
        }
    }
    let esc = raw.at("escape");
    if esc.truthy() {
        n.define("escape", obj([("lang", esc.at("lang").clone()), ("source", esc.at("source").clone()), ("complete", Value::Bool(true))]));
    }
    let children = match raw.at("children") {
        Value::Undefined | Value::Null => Vec::new(),
        Value::Arr(a) => a.clone(),
        _ => return Err(String::from("children.map is not a function")),
    };
    let mut kids = Vec::new();
    for (i, c) in children.iter().enumerate() {
        kids.push(from_wire(c, &format!("{}.{}", key, i), line)?);
    }
    n.define("children", Value::Arr(kids));
    Ok(Value::Obj(n))
}

// ------------------------------------------------------------------ report

/// An insertion-ordered set.
#[derive(Clone, Default)]
struct Set<T>(Vec<T>);

impl<T: PartialEq + Clone> Set<T> {
    fn add(&mut self, x: T) {
        if !self.0.contains(&x) {
            self.0.push(x);
        }
    }
}

fn expr_constructs(e: &Value, out: &mut Set<String>) {
    let o = match e {
        Value::Obj(o) => o,
        _ => return,
    };
    match o.at("k").as_str() {
        Some("field") => out.add(String::from("^field")),
        Some("state") => out.add(String::from("#ref")),
        Some("bin") => {
            out.add(String::from("math"));
            expr_constructs(o.at("a"), out);
            expr_constructs(o.at("b"), out);
        }
        Some("tpl") => {
            let parts = o.at("parts").iter_js();
            if parts.iter().any(|p| !matches!(p, Value::Str(_))) {
                out.add(String::from("{interpolation}"));
            }
            for p in &parts {
                if !matches!(p, Value::Str(_)) {
                    expr_constructs(p, out);
                }
            }
        }
        _ => {}
    }
}

fn style_constructs(s: &Value, out: &mut Set<String>) {
    let scan = |m: &Value, out: &mut Set<String>| {
        for v in m.values_js() {
            out.add(String::from("token"));
            if let Value::Str(x) = &v {
                if x.starts_with('[') {
                    out.add(String::from("[arbitrary]"));
                }
            }
            expr_constructs(&v, out);
        }
    };
    scan(s.at("base"), out);
    for st in s.at("states").values_js() {
        out.add(String::from(":state style"));
        scan(&st, out);
    }
}

fn node_constructs(n: &Value) -> (Set<String>, Set<Value>) {
    let mut c: Set<String> = Set::default();
    let mut e: Set<Value> = Set::default();
    c.add(String::from("element"));
    if n.at("text").truthy() {
        c.add(String::from("\"text\""));
        expr_constructs(n.at("text"), &mut c);
    }
    if n.at("value").truthy() {
        expr_constructs(n.at("value"), &mut c);
    }
    if n.at("id").truthy() {
        c.add(String::from("#id"));
    }
    if n.at("def").truthy() {
        c.add(String::from("def"));
    }
    if !n.at("default").is_undefined() {
        c.add(String::from("=default"));
    }
    if n.at("bind").truthy() {
        c.add(String::from("@collection"));
    }
    if n.at("options").truthy() {
        c.add(String::from("a | b"));
    }
    if n.at("range").truthy() {
        c.add(String::from("a..b"));
    }
    for t in n.at("traits").iter_js() {
        c.add(format!("+{}", t.text()));
    }
    for ev in n.at("events").iter_js() {
        c.add(String::from(if ev.at("kind").as_str() == Some("after") { "!action" } else { "?action" }));
    }
    style_constructs(n.at("style"), &mut c);
    for v in n.at("props").values_js() {
        expr_constructs(&v, &mut c);
    }
    for p in n.at("parts").values_js() {
        c.add(String::from("> part"));
        if p.at("placement").truthy() {
            c.add(String::from(":placement"));
        }
        style_constructs(p.at("style"), &mut c);
    }
    if n.at("escape").truthy() {
        e.add(n.at("escape").at("lang").clone());
    }
    (c, e)
}

/// `[...set].sort()`: strings by UTF-16 code units, everything else by its string form, undefined last.
fn js_sort(mut xs: Vec<Value>) -> Vec<Value> {
    xs.sort_by(|a, b| match (a.is_undefined(), b.is_undefined()) {
        (true, true) => core::cmp::Ordering::Equal,
        (true, false) => core::cmp::Ordering::Greater,
        (false, true) => core::cmp::Ordering::Less,
        _ => js::cmp_utf16(&a.text(), &b.text()),
    });
    xs
}

fn bump(totals: &mut Obj, k: &str) {
    let n = match totals.get(k) {
        Some(Value::Num(n)) => *n,
        _ => 0.0,
    };
    totals.set(k, Value::Num(n + 1.0));
}

struct Report {
    subtrees: Vec<Value>,
    platforms: Vec<Value>,
    totals: Obj,
}

fn note(n: &Value, ty: Value, platform: &str, support: &str, text: &str) -> Value {
    obj([
        ("node", n.at("key").clone()),
        ("type", ty),
        ("line", n.at("line").clone()),
        ("platform", Value::str(platform)),
        ("support", Value::str(support)),
        ("note", Value::str(text)),
    ])
}

fn walk(n: &Value, r: &mut Report) -> (Set<String>, Set<Value>) {
    let (own_c, own_e) = node_constructs(n);
    for c in &own_c.0 {
        bump(&mut r.totals, c);
    }
    for e in &own_e.0 {
        bump(&mut r.totals, &format!("```{}", e.text()));
    }
    let mut c = own_c.clone();
    let mut e = own_e.clone();
    let children = n.at("children").iter_js();
    for ch in &children {
        let (rc, re) = walk(ch, r);
        for x in rc.0 {
            c.add(x);
        }
        for x in re.0 {
            e.add(x);
        }
    }
    if !children.is_empty() || n.at("escape").truthy() {
        let mut cs = c.0.clone();
        cs.sort_by(|a, b| js::cmp_utf16(a, b));
        r.subtrees.push(obj([
            ("node", n.at("key").clone()),
            ("type", n.at("type").clone()),
            ("line", n.at("line").clone()),
            ("constructs", Value::Arr(cs.into_iter().map(Value::Str).collect())),
            ("escapes", Value::Arr(js_sort(e.0.clone()))),
        ]));
    }
    let ty = n.at("type").text();
    match vocab::component(&ty) {
        Some(comp) => {
            for (platform, support, text) in comp.platforms {
                r.platforms.push(note(n, n.at("type").clone(), platform, support, text));
            }
        }
        None => {
            if !js::inherited(&ty) {
                let msg = format!("unknown component '{}'", ty);
                r.platforms.push(note(n, n.at("type").clone(), "gpui", "unsupported", &msg));
                r.platforms.push(note(n, n.at("type").clone(), "swiftui", "unsupported", &msg));
            }
        }
    }
    for t in n.at("traits").iter_js() {
        let name = t.text();
        if let Some(td) = vocab::trait_def(&name) {
            for (platform, support, text) in td.platforms {
                r.platforms.push(note(n, Value::Str(format!("+{}", name)), platform, support, text));
            }
        }
    }
    let popup = n.at("parts").at("popup");
    if popup.at("placement").truthy() {
        r.platforms.push(note(
            n,
            Value::Str(format!("{} > popup :{}", ty, popup.at("placement").text())),
            "swiftui",
            "degraded",
            "iPhone presents popovers as sheets unless presentationCompactAdaptation(.popover)",
        ));
    }
    (c, e)
}

fn make_report(ir: &Value, diagnostics: &[Diagnostic]) -> Value {
    let mut r = Report { subtrees: Vec::new(), platforms: Vec::new(), totals: Obj::new() };
    for n in ir.at("nodes").iter_js() {
        walk(&n, &mut r);
    }
    // by line, stably
    r.subtrees.sort_by(|a, b| {
        let la = match a.at("line") {
            Value::Num(x) => *x,
            _ => 0.0,
        };
        let lb = match b.at("line") {
            Value::Num(x) => *x,
            _ => 0.0,
        };
        la.partial_cmp(&lb).unwrap_or(core::cmp::Ordering::Equal)
    });
    obj([
        ("subtrees", Value::Arr(r.subtrees)),
        ("platforms", Value::Arr(r.platforms)),
        ("diagnostics", Value::Arr(diagnostics.iter().map(|d| d.to_value()).collect())),
        ("constructs", Value::Obj(r.totals)),
    ])
}

// ------------------------------------------------------------------ wire format

/// The IR as an agent would have to write it: no keys, lines or streaming flags, no empty fields.
pub fn to_wire(ir: &Value) -> Value {
    fn strip(n: &Value) -> Value {
        let mut o = Obj::new();
        o.define("type", n.at("type").clone());
        for k in ["text", "value", "id"] {
            if n.at(k).truthy() {
                o.define(k, n.at(k).clone());
            }
        }
        if !n.at("default").is_undefined() {
            o.define("default", n.at("default").clone());
        }
        for k in ["bind", "options", "range"] {
            if n.at(k).truthy() {
                o.define(k, n.at(k).clone());
            }
        }
        if n.at("props").key_count() > 0 {
            o.define("props", n.at("props").clone());
        }
        for k in ["traits", "events"] {
            if n.at(k).length().map_or(false, |l| l > 0) {
                o.define(k, n.at(k).clone());
            }
        }
        let style = n.at("style");
        let mut st = Obj::new();
        if style.at("base").key_count() > 0 {
            st.define("base", style.at("base").clone());
        }
        if style.at("states").key_count() > 0 {
            st.define("states", style.at("states").clone());
        }
        if !st.is_empty() {
            o.define("style", Value::Obj(st));
        }
        if n.at("parts").key_count() > 0 {
            o.define("parts", n.at("parts").clone());
        }
        let esc = n.at("escape");
        if esc.truthy() {
            o.define("escape", obj([("lang", esc.at("lang").clone()), ("source", esc.at("source").clone())]));
        }
        let children = n.at("children");
        if children.length().map_or(false, |l| l > 0) && n.at("type").as_str() != Some("json") {
            o.define("children", Value::Arr(children.iter_js().iter().map(strip).collect()));
        }
        Value::Obj(o)
    }
    let nodes: Vec<Value> = ir.at("nodes").iter_js().iter().filter(|n| n.at("type").as_str() != Some("data")).map(strip).collect();
    if nodes.len() == 1 {
        nodes.into_iter().next().unwrap()
    } else {
        Value::Arr(nodes)
    }
}
