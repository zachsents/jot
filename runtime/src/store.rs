//! A widget's data model: what the host sent and every `#id`, the rows a collection repeats over, what a
//! control holds and writes, and the words of a text.

use std::borrow::Cow;
use std::cmp::Ordering;
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::rc::Rc;

use jiff::tz::TimeZone;
use serde_json::Value;

use crate::format::{self, format_at, formats, plain};
use crate::inline::{self, Line};
use crate::tree::{Expr, Kind, Node, Tree, collects};
use crate::value::{NONE, Obj, blank, lookup, num, number, path, same, slot, text, truthy};

/// What only holds its children: a row's list in one repeats them.
const CONTAINERS: [&str; 6] = ["row", "col", "grid", "stack", "list", "wrap"];

/// Where a node is drawn: in which row of which list, and the rows that one is in.
#[derive(Clone, Debug, Default)]
pub struct At(Option<Rc<Row>>);

#[derive(Debug)]
struct Row {
    up: At,
    list: List,
    index: usize,
    key: String,
    /// A plain value as a row: `{value, index}`.
    own: Option<Value>,
    prefix: String,
}

#[derive(Debug)]
enum List {
    /// A collection of the data model, by its dotted name.
    Data(String),
    /// A field of the row above.
    Field(String),
    /// Rows of the renderer's own making.
    Given(Rc<Vec<Value>>),
}

impl At {
    /// What a node drawn here is named: its key, after the rows it's in.
    pub fn name(&self, key: &str) -> String {
        format!("{}{key}", self.prefix())
    }

    pub fn prefix(&self) -> &str {
        self.0.as_ref().map_or("", |r| &r.prefix)
    }

    pub fn is_row(&self) -> bool {
        self.0.is_some()
    }

    pub fn index(&self) -> usize {
        self.0.as_ref().map_or(0, |r| r.index)
    }

    pub fn key(&self) -> &str {
        self.0.as_ref().map_or("", |r| &r.key)
    }

    /// The collection the outermost row is of.
    pub fn collection(&self) -> Option<&str> {
        let r = self.0.as_ref()?;
        match &r.list {
            List::Data(name) => Some(name),
            _ => r.up.collection(),
        }
    }

    fn into(&self, node: &str, list: List, index: usize, row: &Value) -> At {
        let key = key_of(row, index);
        let own = (!row.is_object()).then(|| serde_json::json!({ "value": row, "index": index }));
        let prefix = format!("{}{node}/{key}/", self.prefix());
        At(Some(Rc::new(Row { up: self.clone(), list, index, key, own, prefix })))
    }
}

/// A row to draw a node's children for.
#[derive(Clone, Debug)]
pub struct Item {
    pub key: String,
    pub at: At,
}

/// A choice: what choosing it writes, and how it reads.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Opt {
    pub value: Value,
    pub label: String,
    pub sub: String,
    pub icon: String,
    pub group: String,
    pub off: bool,
}

impl Opt {
    /// The choice as a string, which is how a control names it.
    pub fn name(&self) -> String {
        text(&self.value).into_owned()
    }

    pub fn word(w: &str) -> Opt {
        Opt { value: Value::String(w.into()), label: w.into(), ..Opt::default() }
    }
}

/// A choice, and where it's from.
#[derive(Clone, Debug)]
pub struct Offer {
    pub opt: Opt,
    /// The element that says it: an `item` of its own, or the one every row is said by.
    pub node: Option<Rc<Node>>,
    /// Where that element reads from: its row, else where the control is.
    pub at: At,
}

/// A row without an id of its own is given one it keeps while it moves (`r3`), never shown outside.
fn made_id(id: &str) -> bool {
    id.strip_prefix('r').is_some_and(|d| !d.is_empty() && d.bytes().all(|b| b.is_ascii_digit()))
}

/// The id a row came with.
fn own_id(row: &Value) -> Option<&Value> {
    row.get("id").filter(|v| !v.is_null() && !v.as_str().is_some_and(made_id))
}

fn key_of(row: &Value, i: usize) -> String {
    row.get("id").filter(|v| !v.is_null()).map_or_else(|| i.to_string(), |v| text(v).into_owned())
}

fn with_ids(v: &mut Value) {
    for (i, r) in v.as_array_mut().into_iter().flatten().enumerate() {
        if let Value::Object(o) = r && !o.contains_key("id") {
            o.insert("id".into(), Value::String(format!("r{i}")));
        }
    }
}

/// A value as the outside knows it: rows without the ids they were given here.
pub fn clean(v: &Value) -> Value {
    match v {
        Value::Array(a) => Value::Array(a.iter().map(clean).collect()),
        Value::Object(o) => Value::Object(o.iter().filter(|(k, v)| !(*k == "id" && v.as_str().is_some_and(made_id))).map(|(k, v)| (k.clone(), clean(v))).collect()),
        _ => v.clone(),
    }
}

pub struct Store {
    /// Every top value: the host's data and the `#id`s.
    pub values: Obj,
    pub ids: BTreeMap<String, Kind>,
    /// `#id`s changed here, by a person or a script: what the host sends of them no longer sets them,
    /// until it says something new.
    pub touched: BTreeSet<String>,
    served: Obj,
    /// What a component starts its `#id` at when nothing says.
    seeds: Obj,
    sorted: HashMap<String, String>,
    pub zone: TimeZone,
}

impl Default for Store {
    fn default() -> Store {
        Store { values: Obj::new(), ids: BTreeMap::new(), touched: BTreeSet::new(), served: Obj::new(), seeds: Obj::new(), sorted: HashMap::new(), zone: TimeZone::UTC }
    }
}

impl Store {
    /// Takes a widget as it arrived, for the first time or again: the host's data as it is now, and each
    /// `#id` as the host has it, unless it was changed here and the host hasn't said otherwise since.
    /// `held`: `#id`s changed here that the host hasn't been told of. Answers what changed.
    pub fn load(&mut self, tree: &Tree, held: &BTreeSet<String>) -> Vec<String> {
        self.ids = tree.ids.clone();
        let mut changed = vec![];
        self.values.retain(|k, _| {
            let keep = tree.data.contains_key(k) || tree.ids.contains_key(k) || self.touched.contains(k);
            if !keep {
                changed.push(k.clone());
            }
            keep
        });
        for (k, v) in &tree.data {
            if tree.ids.contains_key(k) || self.touched.contains(k) {
                let news = self.served.get(k) != Some(v);
                self.served.insert(k.clone(), v.clone());
                if held.contains(k) || (self.touched.contains(k) && !news) {
                    continue;
                }
                self.touched.remove(k);
            }
            let mut v = v.clone();
            with_ids(&mut v);
            if self.bare(k, &v) && self.values.get(k).is_some_and(|now| self.seeds.get(k) == Some(now)) {
                continue;
            }
            if self.values.get(k) != Some(&v) {
                self.values.insert(k.clone(), v);
                changed.push(k.clone());
            }
        }
        if !changed.is_empty() {
            self.sorted.retain(|_, _| false);
        }
        changed
    }

    /// The host's data changed: one value by its path, or several at the top (`/`).
    pub fn data(&mut self, at: &str, value: Value) {
        let at = at.trim_matches('/').replace('/', ".");
        let mut put = |at: &str, mut v: Value| {
            with_ids(&mut v);
            let (top, rest) = at.split_once('.').map_or((at, ""), |(a, b)| (a, b));
            *slot(self.values.entry(top).or_insert(Value::Null), rest) = v;
        };
        match value {
            Value::Object(o) if at.is_empty() => o.into_iter().for_each(|(k, v)| put(&k, v)),
            v if !at.is_empty() => put(&at, v),
            _ => {}
        }
        self.sorted.clear();
    }

    /// What the host was told, or says, a `#id` is: hearing it again is no news.
    pub fn told(&mut self, id: &str) {
        self.served.insert(id.into(), self.values.get(id).cloned().unwrap_or_default());
    }

    /// Whether a value is what an `#id` has when nobody said one: nothing, empty words, or a figure's 0.
    fn bare(&self, id: &str, v: &Value) -> bool {
        blank(v) || (self.ids.get(id) == Some(&Kind::Number) && v.as_f64() == Some(0.))
    }

    /// Whether nobody has said what a `#id` is, the widget's own lines included: a component may start it.
    pub fn unsaid(&self, id: &str) -> bool {
        !self.touched.contains(id) && self.bare(id, self.get(id))
    }

    /// A component starts its `#id` at something its default doesn't say (a carousel at 1, a choice over rows at
    /// the first of them, whose default is empty words).
    pub fn seed(&mut self, id: &str, v: Value) {
        if !self.unsaid(id) {
            return;
        }
        self.seeds.insert(id.into(), v.clone());
        self.values.insert(id.into(), v);
    }

    pub fn get(&self, id: &str) -> &Value {
        self.values.get(id).unwrap_or(&NONE)
    }

    /// Any value of the data model, by its dotted name.
    pub fn read(&self, name: &str) -> Cow<'_, Value> {
        lookup(&self.values, name)
    }

    /// Writes one, by its dotted name; the top value it's in counts as changed here.
    pub fn write(&mut self, name: &str, v: Value) {
        let (top, rest) = if self.values.contains_key(name) { (name, "") } else { name.split_once('.').unwrap_or((name, "")) };
        self.touched.insert(top.into());
        *slot(self.values.entry(top).or_insert(Value::Null), rest) = v;
    }

    // ---------------------------------------------------------------- rows

    /// The row a place is in.
    pub fn row<'a>(&'a self, at: &'a At) -> &'a Value {
        let Some(r) = &at.0 else { return &NONE };
        if let Some(own) = &r.own {
            return own;
        }
        let list: &Value = match &r.list {
            List::Given(rows) => return rows.get(r.index).unwrap_or(&NONE),
            List::Data(name) => match self.read(name) {
                Cow::Borrowed(v) => v,
                Cow::Owned(_) => &NONE,
            },
            List::Field(name) => match self.row(&r.up) {
                Value::Object(o) => match lookup(o, name) {
                    Cow::Borrowed(v) => v,
                    Cow::Owned(_) => &NONE,
                },
                _ => &NONE,
            },
        };
        match list {
            Value::Array(a) => a.get(r.index).filter(|v| key_of(v, r.index) == r.key).or_else(|| a.iter().enumerate().find(|(i, v)| key_of(v, *i) == r.key).map(|(_, v)| v)).unwrap_or(&NONE),
            Value::Object(_) => list,
            _ => &NONE,
        }
    }

    fn row_mut<'a>(&'a mut self, at: &At) -> Option<&'a mut Value> {
        let r = at.0.as_ref()?;
        let list: &mut Value = match &r.list {
            List::Given(_) => return None,
            List::Data(name) => {
                let (top, rest) = if self.values.contains_key(name) { (name.as_str(), "") } else { name.split_once('.').unwrap_or((name, "")) };
                self.touched.insert(top.into());
                slot(self.values.get_mut(top)?, rest)
            }
            List::Field(name) => slot(self.row_mut(&r.up)?, name),
        };
        match list {
            Value::Array(a) => {
                let i = if a.get(r.index).is_some_and(|v| key_of(v, r.index) == r.key) { r.index } else { a.iter().enumerate().position(|(i, v)| key_of(v, i) == r.key)? };
                a.get_mut(i)
            }
            other => Some(other),
        }
    }

    /// The rows of the collection a node is bound to, sorted, filtered and cut as it asks.
    pub fn rows(&self, n: &Node) -> Vec<(usize, Value)> {
        let Some(bind) = &n.bind else { return vec![] };
        let all: Vec<Value> = match self.read(bind).into_owned() {
            Value::Array(a) => a,
            o @ Value::Object(_) => vec![o],
            _ => vec![],
        };
        let mut rows: Vec<(usize, Value)> = all.into_iter().enumerate().collect();
        let root = At::default();
        let of = |k: &str| n.prop(k).map(|e| self.eval(e, &root).into_owned()).unwrap_or_default();
        let needle = text(&of("filter")).trim().to_lowercase();
        if !needle.is_empty() {
            rows.retain(|(_, r)| holds(r, &needle));
        }
        if let Some(most) = number(&of("limit")).filter(|n| *n > 0.) {
            rows.truncate(most as usize);
        }
        rows
    }

    /// Sorts the collections whose `sort:` says something new: the sorted order becomes the order, so a
    /// later drag starts from what's shown.
    pub fn sort(&mut self, root: &Rc<Node>) {
        let mut todo = vec![];
        root.each(&mut |n| {
            if let (Some(bind), Some(by)) = (&n.bind, n.prop("sort")) {
                let by = text(&self.eval(by, &At::default())).into_owned();
                if !by.is_empty() && self.sorted.get(&n.key) != Some(&by) {
                    todo.push((n.key.clone(), bind.clone(), by));
                }
            }
        });
        for (key, bind, by) in todo {
            let (field, down) = match by.strip_prefix('-') {
                Some(f) => (f, true),
                None => (by.as_str(), ["rating", "score", "stars", "votes", "likes"].iter().any(|w| by.contains(w))),
            };
            let (top, rest) = if self.values.contains_key(&bind) { (bind.as_str(), "") } else { bind.split_once('.').unwrap_or((&bind, "")) };
            if let Some(Value::Array(rows)) = self.values.get_mut(top).map(|v| slot(v, rest)) {
                rows.sort_by(|a, b| {
                    let o = compare(&path(a, field), &path(b, field));
                    if down { o.reverse() } else { o }
                });
            }
            self.sorted.insert(key, by);
        }
    }

    /// The rows a node repeats its children over: its `@collection`, or for a container or a collection the
    /// current row's list (`col ^accounts`, `gallery ^photos`); none when it doesn't repeat (`item ^question`
    /// says its value, and holds its children once).
    pub fn items(&self, n: &Node, at: &At) -> Option<Vec<Item>> {
        let make = |list: List, i: usize, v: &Value| {
            let at = at.into(&n.key, list, i, v);
            Item { key: at.key().to_string(), at }
        };
        if let Some(bind) = &n.bind {
            return Some(self.rows(n).iter().map(|(i, v)| make(List::Data(bind.clone()), *i, v)).collect());
        }
        let Some(Expr::Field(field)) = &n.value else { return None };
        let holds = CONTAINERS.contains(&n.kind.as_str());
        if !holds && !collects(&n.kind) {
            return None;
        }
        match &*self.field(at, field) {
            Value::Array(_) => Some(self.within(n, at, field)),
            v @ Value::Object(_) if holds => Some(vec![make(List::Field(field.clone()), 0, v)]),
            // A collection's value may be its own (`carousel ^at`).
            v => (holds || v.is_null()).then(Vec::new),
        }
    }

    /// The rows in a list the row itself holds, under a node.
    fn within(&self, n: &Node, at: &At, field: &str) -> Vec<Item> {
        let rows = self.field(at, field);
        let make = |(i, v)| {
            let at = at.into(&n.key, List::Field(field.into()), i, v);
            Item { key: at.key().to_string(), at }
        };
        rows.as_array().into_iter().flatten().enumerate().map(make).collect()
    }

    /// A field of the row a place is in.
    fn field<'a>(&'a self, at: &'a At, name: &str) -> Cow<'a, Value> {
        match self.row(at) {
            Value::Object(o) => lookup(o, name),
            _ => Cow::Borrowed(&NONE),
        }
    }

    /// A place in a list the renderer made itself.
    pub fn given(&self, n: &Node, at: &At, rows: &Rc<Vec<Value>>, i: usize) -> At {
        at.into(&n.key, List::Given(rows.clone()), i, rows.get(i).unwrap_or(&NONE))
    }

    /// Moves a row of a collection before the one now at `to` (as the list is without it).
    pub fn reorder(&mut self, bind: &str, key: &str, to: usize) -> bool {
        let mut list = self.read(bind).into_owned();
        let Value::Array(a) = &mut list else { return false };
        let Some(from) = a.iter().enumerate().position(|(i, v)| key_of(v, i) == key) else { return false };
        let row = a.remove(from);
        let to = to.min(a.len());
        a.insert(to, row);
        self.write(bind, list);
        from != to
    }

    // ---------------------------------------------------------------- values

    pub fn eval<'a>(&'a self, e: &'a Expr, at: &'a At) -> Cow<'a, Value> {
        match e {
            Expr::Lit(v) => Cow::Borrowed(v),
            Expr::Field(name) => self.field(at, name),
            Expr::Data(name) => self.read(name),
            Expr::Math(op, a, b) => {
                let (Some(a), Some(b)) = (number(&self.eval(a, at)), number(&self.eval(b, at))) else { return Cow::Borrowed(&NONE) };
                Cow::Owned(match op {
                    '+' => num(a + b),
                    '-' => num(a - b),
                    '*' => num(a * b),
                    '/' if b != 0. => num(a / b),
                    _ => Value::Null,
                })
            }
            Expr::Words(parts) => Cow::Owned(Value::String(
                parts
                    .iter()
                    .map(|p| match p {
                        Expr::Lit(Value::String(s)) => s.clone(),
                        p => match &*self.eval(p, at) {
                            Value::String(s) => s.clone(),
                            v => plain(v),
                        },
                    })
                    .collect(),
            )),
        }
    }

    pub fn prop<'a>(&'a self, n: &'a Node, name: &str, at: &'a At) -> Cow<'a, Value> {
        n.prop(name).map_or(Cow::Borrowed(&NONE), |e| self.eval(e, at))
    }

    /// A prop's words; empty when it isn't there.
    pub fn said(&self, n: &Node, name: &str, at: &At) -> String {
        text(&self.prop(n, name, at)).into_owned()
    }

    /// One value in a format: words are as they are, `or` stands in for one that isn't there.
    pub fn shown(&self, v: &Value, spec: &str) -> String {
        match v {
            Value::String(s) if spec.is_empty() => s.clone(),
            v if spec.is_empty() => plain(v),
            v => format::format(v, spec, &self.zone),
        }
    }

    /// How an element writes the i-th value in its words: in its `fmt:` for it, `or:` where it's missing.
    fn written(&self, n: &Node, at: &At) -> impl Fn(&Value, usize) -> String {
        let spec = formats(&self.said(n, "fmt", at));
        let or = n.prop("or").map(|e| text(&self.eval(e, at)).into_owned());
        move |v, i| match &or {
            Some(or) if blank(v) || v.as_array().is_some_and(Vec::is_empty) => or.clone(),
            _ => self.shown(v, format_at(&spec, i)),
        }
    }

    /// A string with values in it, each written as in the element's words (a pair's value, a subtitle); none when
    /// it's a value alone.
    pub fn filled(&self, n: &Node, e: &Expr, at: &At) -> Option<String> {
        let Expr::Words(parts) = e else { return None };
        let (written, mut seen) = (self.written(n, at), 0);
        let part = |p: &Expr| match p {
            Expr::Lit(Value::String(s)) => s.clone(),
            p => {
                seen += 1;
                written(&self.eval(p, at), seen - 1)
            }
        };
        Some(parts.iter().map(part).collect())
    }

    /// An element's second string.
    pub fn second(&self, n: &Node, at: &At) -> String {
        n.sub().map(|e| self.filled(n, e, at).unwrap_or_else(|| text(&self.eval(e, at)).into_owned())).unwrap_or_default()
    }

    /// The words of a node's text (its string, else its value), with its marks, `fmt:` on each value and
    /// `or:` where one is missing. A value's own words are never read for marks.
    pub fn line(&self, n: &Node, e: &Expr, at: &At, lists: bool) -> Line {
        const SLOT: u32 = 0xe000;
        let shown = self.written(n, at);
        let mut slots: Vec<String> = vec![];
        let template = match e {
            Expr::Lit(Value::String(s)) if n.text.is_some() || n.value.is_none() => s.clone(),
            Expr::Words(parts) => parts
                .iter()
                .map(|p| match p {
                    Expr::Lit(Value::String(s)) => s.clone(),
                    p => {
                        slots.push(shown(&self.eval(p, at), slots.len()));
                        char::from_u32(SLOT + slots.len() as u32 - 1).map(String::from).unwrap_or_default()
                    }
                })
                .collect(),
            // A bare value: no marks, just its format.
            e => {
                let v = self.eval(e, at);
                return Line { marker: None, spans: vec![inline::Span { words: shown(&v, 0), mark: inline::Mark::default() }] };
            }
        };
        let mut line = inline::line(&template, lists);
        let fill = |s: &str| -> String { s.chars().map(|c| (c as u32).checked_sub(SLOT).and_then(|i| slots.get(i as usize).cloned()).unwrap_or_else(|| c.to_string())).collect() };
        for s in &mut line.spans {
            s.words = fill(&s.words);
            s.mark.href = s.mark.href.as_deref().and_then(|h| inline::safe(&fill(h)));
        }
        line
    }

    /// A node's label as plain words: its string.
    pub fn label(&self, n: &Node, at: &At) -> String {
        n.text.as_ref().map(|e| self.line(n, e, at, false).spans.iter().map(|s| s.words.as_str()).collect()).unwrap_or_default()
    }

    /// A prop string's `{#id}`, `{^field}` and `{@name}`, read live (a prop isn't a template to the
    /// compiler); in HTML each is escaped and a figure goes in as written.
    pub fn fill(&self, s: &str, at: &At, html: bool) -> String {
        let mut out = String::new();
        let mut rest = s;
        while let Some(i) = rest.find('{') {
            out.push_str(&rest[..i]);
            let tail = &rest[i..];
            let named = tail[1..].chars().next().filter(|c| "#^@".contains(*c)).zip(tail.find('}')).map(|(sigil, end)| (sigil, &tail[2..end], end));
            let Some((sigil, name, end)) = named.filter(|(_, n, _)| !n.is_empty() && n.chars().all(|c| c.is_alphanumeric() || "_.-".contains(c))) else {
                out.push('{');
                rest = &tail[1..];
                continue;
            };
            let v = match (sigil, self.row(at)) {
                ('^', Value::Object(o)) => lookup(o, name),
                ('^', _) => Cow::Borrowed(&NONE),
                _ => self.read(name),
            };
            let one = |v: &Value| match v {
                Value::String(s) => s.clone(),
                Value::Number(_) if html => text(v).into_owned(),
                v => plain(v),
            };
            let words = match &*v {
                Value::Null => String::new(),
                Value::Array(a) => a.iter().map(one).collect::<Vec<_>>().join(", "),
                v => one(v),
            };
            if html {
                for c in words.chars() {
                    if "&<>\"'".contains(c) { out.push_str(&format!("&#{};", c as u32)) } else { out.push(c) }
                }
            } else {
                out.push_str(&words);
            }
            rest = &tail[end + 1..];
        }
        out.push_str(rest);
        out
    }

    // ---------------------------------------------------------------- controls

    /// What a control holds: its `^field` of the row, its `#id`, or the data it reads.
    pub fn held<'a>(&'a self, n: &'a Node, at: &'a At) -> Cow<'a, Value> {
        match (&n.value, &n.id) {
            (Some(e @ Expr::Field(_)), _) => self.eval(e, at),
            (_, Some(id)) => Cow::Borrowed(self.get(id)),
            (Some(e), None) => self.eval(e, at),
            _ => Cow::Borrowed(&NONE),
        }
    }

    /// Writes what a control holds where it reads it. One that came as a list stays one, so the host gets
    /// back the shape it sent.
    pub fn put(&mut self, n: &Node, at: &At, v: Value) {
        let v = if self.held(n, at).is_array() && !v.is_array() && !v.is_null() { Value::Array(vec![v]) } else { v };
        match (&n.value, &n.id) {
            (Some(Expr::Field(field)), _) => {
                if let Some(row) = self.row_mut(at) {
                    *slot(row, field) = v;
                }
            }
            (_, Some(id)) => self.write(&id.clone(), v),
            (Some(Expr::Data(name)), None) => self.write(&name.clone(), v),
            _ => {}
        }
    }

    /// The top value a control writes to, when it's a `#id` or a value of the data model.
    pub fn target(&self, n: &Node, at: &At) -> Option<String> {
        match (&n.value, &n.id) {
            (Some(Expr::Field(_)), _) => at.collection().map(|c| c.split('.').next().unwrap_or(c).to_string()),
            (_, Some(id)) => Some(id.clone()),
            (Some(Expr::Data(name)), None) => Some(name.split('.').next().unwrap_or(name).to_string()),
            _ => None,
        }
    }

    /// Whether `when:` and `unless:` let an element be there.
    pub fn there(&self, n: &Node, at: &At) -> bool {
        n.prop("when").is_none_or(|e| truthy(&self.eval(e, at))) && !n.prop("unless").is_some_and(|e| truthy(&self.eval(e, at)))
    }

    /// The choices a control offers, without where they're from.
    pub fn options(&self, n: &Node, at: &At) -> Vec<Opt> {
        self.offers(n, at).into_iter().map(|o| o.opt).collect()
    }

    /// The choices a control offers: written out (`a | b`), given by `options:`, its `item` children (`section`s
    /// group them), or a collection's rows. With rows, a lone child or its `item`s say how each reads.
    pub fn offers(&self, n: &Node, at: &At) -> Vec<Offer> {
        let given = |opt| Offer { opt, node: None, at: at.clone() };
        if let Some(e) = n.prop("options") {
            return match &*self.eval(e, at) {
                Value::String(s) => written(&s.replace('|', ",")).iter().filter(|v| !blank(v)).map(|v| given(row_option(v))).collect(),
                v => v.as_array().into_iter().flatten().map(|v| given(row_option(v))).collect(),
            };
        }
        if n.bind.is_none() {
            let mut out: Vec<Offer> = n.options.iter().map(|w| given(Opt::word(w))).collect();
            self.written_offers(&n.kids, at, "", &mut out);
            return out;
        }
        self.rows_said(n, self.items(n, at).unwrap_or_default())
    }

    /// The choices in a list a row holds, said as the rows it's among are: a tree's next level.
    pub fn offers_in(&self, n: &Node, at: &At, field: &str) -> Vec<Offer> {
        self.rows_said(n, self.within(n, at, field))
    }

    fn rows_said(&self, n: &Node, rows: Vec<Item>) -> Vec<Offer> {
        let mut out = vec![];
        let kids: Vec<&Rc<Node>> = n.kids.iter().filter(|k| !matches!(k.kind.as_str(), "data" | "def" | "divider" | "style" | "logic")).collect();
        let each: Vec<&Rc<Node>> = if kids.len() == 1 { kids } else { kids.into_iter().filter(|k| k.kind == "item").collect() };
        for it in rows {
            let row = self.row(&it.at);
            let row = row.get("value").filter(|_| row.get("index").is_some() && row.as_object().is_some_and(|o| o.len() == 2)).unwrap_or(row);
            let own = row_option(row);
            if each.is_empty() {
                out.push(Offer { opt: own, node: None, at: it.at });
                continue;
            }
            // A row with no value of its own is known by the words it's said in.
            let named = !row.is_object() || row.get("value").is_some_and(|v| !v.is_null()) || own_id(row).is_some();
            for k in each.iter().filter(|k| self.there(k, &it.at)) {
                out.push(Offer { opt: self.offered(k, &it.at, own.clone(), named), node: Some(Rc::clone(k)), at: it.at.clone() });
            }
        }
        out
    }

    /// A row's choice as its element says it: what that leaves out is as the row has it.
    fn offered(&self, k: &Node, at: &At, mut o: Opt, named: bool) -> Opt {
        let words = if k.text.is_some() { self.label(k, at) } else { k.value.as_ref().map(|e| text(&self.eval(e, at)).into_owned()).unwrap_or_default() };
        if !words.is_empty() {
            o.label = words;
        }
        let v = self.prop(k, "value", at);
        if !v.is_null() {
            o.value = v.into_owned();
        } else if !named {
            o.value = Value::String(o.label.clone());
        }
        let icon = self.said(k, "icon", at);
        if !icon.is_empty() {
            o.icon = icon;
        }
        match (k.sub(), &k.value) {
            (Some(_), _) => o.sub = self.second(k, at),
            (None, Some(e)) if k.text.is_some() => o.sub = self.shown(&self.eval(e, at), &self.said(k, "fmt", at)),
            _ => {}
        }
        if k.prop("disabled").is_some() {
            o.off = truthy(&self.prop(k, "disabled", at));
        }
        o
    }

    fn written_offers(&self, kids: &[Rc<Node>], at: &At, group: &str, out: &mut Vec<Offer>) {
        for k in kids.iter().filter(|k| self.there(k, at)) {
            match k.kind.as_str() {
                "section" => self.written_offers(&k.kids, at, &self.label(k, at), out),
                "item" | "text" => {
                    let label = self.label(k, at);
                    let v = self.prop(k, "value", at).into_owned();
                    let opt = Opt {
                        value: if v.is_null() { Value::String(label.clone()) } else { v },
                        sub: self.second(k, at),
                        icon: self.said(k, "icon", at),
                        off: truthy(&self.prop(k, "disabled", at)),
                        group: group.into(),
                        label,
                    };
                    out.push(Offer { opt, node: Some(k.clone()), at: at.clone() });
                }
                _ => {}
            }
        }
    }

    /// A press's body for a tool: `args:` (an object from data, or a list of `key=value` and of keys read
    /// from the row, else from the data model). None when the element has none.
    pub fn args(&self, n: &Node, at: &At) -> Option<Obj> {
        let v = self.eval(n.prop("args")?, at).into_owned();
        let mut out = Obj::new();
        let read = |name: &str, here: bool| -> Value {
            let own = match self.row(at) {
                Value::Object(o) if here => lookup(o, name).into_owned(),
                _ => Value::Null,
            };
            if own.is_null() { self.read(name).into_owned() } else { own }
        };
        match v {
            Value::Object(o) => {
                for (k, x) in o {
                    let v = match x.get("@path").and_then(Value::as_str) {
                        Some(p) => read(&p.trim_start_matches('/').replace('/', "."), !p.starts_with('/')),
                        None if x.get("@call").is_some() => self.eval(&crate::tree::expr(&x), at).into_owned(),
                        None => x,
                    };
                    out.insert(k, clean(&v));
                }
            }
            Value::String(s) => {
                let s = s.trim();
                let s = s.strip_prefix('[').and_then(|s| s.strip_suffix(']')).unwrap_or(s);
                if s.starts_with('{') {
                    if let Ok(Value::Object(o)) = serde_json::from_str(s) {
                        out = o;
                    }
                } else {
                    for part in s.split(',') {
                        let (key, given) = part.split_once('=').map_or((part.trim(), None), |(k, v)| (k.trim(), Some(v.trim())));
                        if key.is_empty() {
                            continue;
                        }
                        match given {
                            Some(raw) => {
                                let v = match raw {
                                    "true" => Value::Bool(true),
                                    "false" => Value::Bool(false),
                                    raw => raw.parse::<f64>().ok().filter(|n| n.is_finite()).map_or_else(|| Value::String(raw.into()), num),
                                };
                                out.insert(key.into(), v);
                            }
                            None => {
                                let v = read(key, true);
                                if !v.is_null() {
                                    out.insert(key.rsplit(['.', '/']).next().unwrap_or(key).into(), clean(&v));
                                }
                            }
                        }
                    }
                }
            }
            _ => {}
        }
        Some(out)
    }

    /// The state an agent hears with an event: every value, a long list as its rows' ids.
    pub fn told_state(&self) -> Value {
        Value::Object(
            self.values
                .iter()
                .map(|(k, v)| match v {
                    Value::Array(a) if a.len() > 20 => (k.clone(), Value::Array(a.iter().map(|r| r.get("id").filter(|i| !i.as_str().is_some_and(made_id)).cloned().unwrap_or_else(|| clean(r))).collect())),
                    v => (k.clone(), clean(v)),
                })
                .collect(),
        )
    }

    /// Whether a value is among what a control holds (one, or a list of them).
    pub fn holds(&self, n: &Node, at: &At, v: &Value) -> bool {
        match &*self.held(n, at) {
            Value::Array(a) => a.iter().any(|x| same(x, v)),
            x => same(x, v),
        }
    }
}

/// A list written out in a prop: `[Mon,Tue]`, `0,50,100`, `["a, b","c"]`.
pub fn written(s: &str) -> Vec<Value> {
    let s = s.trim();
    let inside = s.strip_prefix('[').and_then(|s| s.strip_suffix(']')).unwrap_or(s);
    if let Ok(Value::Array(a)) = serde_json::from_str(&format!("[{inside}]")) {
        return a;
    }
    let one = |p: &str| {
        let t = ['"', '\''].iter().find_map(|q| p.strip_prefix(*q)?.strip_suffix(*q)).unwrap_or(p);
        match t.parse::<f64>() {
            _ if t == "null" => Value::Null,
            Ok(n) if n.is_finite() => num(n),
            _ => Value::String(t.into()),
        }
    };
    inside.split(',').map(|p| one(p.trim())).collect()
}

/// A row as a choice: a plain one is itself; else its `value` (its own id, its label), said as its
/// `label`, `name`, `title`.
pub fn row_option(row: &Value) -> Opt {
    if !row.is_object() {
        return Opt { value: row.clone(), label: if row.is_string() { text(row).into_owned() } else { plain(row) }, ..Opt::default() };
    }
    let own = own_id(row);
    let first = |keys: &[&str]| keys.iter().filter_map(|k| row.get(*k)).find(|v| !v.is_null());
    let label = first(&["label", "name", "title", "value"]).or(own).map(|v| if v.is_string() { text(v).into_owned() } else { plain(v) }).unwrap_or_default();
    Opt {
        value: first(&["value"]).or(own).cloned().unwrap_or_else(|| Value::String(label.clone())),
        sub: first(&["sub", "description", "detail"]).map(|v| text(v).into_owned()).unwrap_or_default(),
        icon: first(&["icon"]).map(|v| text(v).into_owned()).unwrap_or_default(),
        off: row.get("disabled").is_some_and(truthy),
        group: first(&["group"]).map(|v| text(v).into_owned()).unwrap_or_default(),
        label,
    }
}

fn holds(row: &Value, needle: &str) -> bool {
    match row {
        Value::Object(o) => o.iter().any(|(k, v)| !(k == "id" && v.as_str().is_some_and(made_id)) && holds(v, needle)),
        Value::Array(a) => a.iter().any(|v| holds(v, needle)),
        Value::Null => false,
        v => text(v).to_lowercase().contains(needle),
    }
}

/// Figures by size, anything else by its words, without case.
pub fn compare(a: &Value, b: &Value) -> Ordering {
    match (a, b) {
        (Value::Number(_), Value::Number(_)) => number(a).partial_cmp(&number(b)).unwrap_or(Ordering::Equal),
        _ => {
            let (x, y) = (text(a).to_lowercase(), text(b).to_lowercase());
            x.cmp(&y).then_with(|| text(a).cmp(&text(b)))
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn store(data: Value, ids: &[(&str, Kind)]) -> Store {
        let mut s = Store::default();
        let tree = Tree { data: data.as_object().cloned().unwrap(), ids: ids.iter().map(|(k, v)| (k.to_string(), *v)).collect(), ..Tree::default() };
        s.load(&tree, &BTreeSet::new());
        s
    }

    fn node(f: impl FnOnce(&mut Node)) -> Node {
        let mut n = Node { key: "n1".into(), ..Node::default() };
        f(&mut n);
        n
    }

    #[test]
    fn rows_within_rows() {
        let s = store(json!({ "services": [{ "label": "A", "accounts": [{ "label": "x" }, { "label": "y" }] }] }), &[]);
        let outer = node(|n| n.bind = Some("services".into()));
        let inner = node(|n| {
            n.key = "n2".into();
            n.kind = "col".into();
            n.value = Some(Expr::Field("accounts".into()));
        });
        let at = &s.items(&outer, &At::default()).unwrap()[0].at;
        let rows = s.items(&inner, at).unwrap();
        assert_eq!(rows.len(), 2);
        assert_eq!(*s.eval(&Expr::Field("label".into()), &rows[1].at), json!("y"));
        assert_eq!(rows[1].at.name("n3"), "n1/r0/n2/1/n3");
        assert_eq!(rows[1].at.collection(), Some("services"));
        // Its value, not rows: what it holds is drawn once.
        let of = |kind: &str, field: &str| {
            let n = node(|n| {
                n.kind = kind.into();
                n.value = Some(Expr::Field(field.into()));
            });
            s.items(&n, at).map(|rows| rows.len())
        };
        assert_eq!((of("item", "label"), of("collapsible", "accounts"), of("carousel", "label")), (None, None, None));
        assert_eq!((of("col", "label"), of("gallery", "accounts"), of("gallery", "none")), (Some(0), Some(2), Some(0)));
    }

    #[test]
    fn a_plain_row_is_its_value() {
        let s = store(json!({ "days": ["Mon", "Tue"] }), &[]);
        let rows = s.items(&node(|n| n.bind = Some("days".into())), &At::default()).unwrap();
        assert_eq!(*s.eval(&Expr::Field("value".into()), &rows[1].at), json!("Tue"));
        assert_eq!(*s.eval(&Expr::Field("index".into()), &rows[1].at), json!(1));
    }

    #[test]
    fn a_control_writes_where_it_reads() {
        let mut s = store(json!({ "todos": [{ "id": "a", "done": false }, { "id": "b", "done": false }], "n": 1, "line": { "kind": ["x"] } }), &[("n", Kind::Number)]);
        let rows = s.items(&node(|n| n.bind = Some("todos".into())), &At::default()).unwrap();
        s.put(&node(|n| n.value = Some(Expr::Field("done".into()))), &rows[1].at, json!(true));
        assert_eq!(s.get("todos"), &json!([{ "id": "a", "done": false }, { "id": "b", "done": true }]));
        s.put(&node(|n| n.id = Some("n".into())), &At::default(), json!(4));
        assert_eq!(s.get("n"), &json!(4));
        s.put(&node(|n| n.value = Some(Expr::Data("line.kind".into()))), &At::default(), json!("y"));
        assert_eq!(*s.read("line.kind"), json!(["y"]));
    }

    #[test]
    fn whats_done_here_stays_until_the_host_says_more() {
        let ids = [("tab", Kind::String)];
        let tree = |tab: &str, rows: Value| Tree { data: json!({ "tab": tab, "rows": rows }).as_object().cloned().unwrap(), ids: ids.iter().map(|(k, v)| (k.to_string(), *v)).collect(), ..Tree::default() };
        let mut s = Store::default();
        let none = BTreeSet::new();
        s.load(&tree("a", json!([])), &none);
        s.write("tab", json!("b"));
        assert_eq!(s.load(&tree("a", json!([1])), &none), vec!["rows"]);
        assert_eq!(s.get("tab"), &json!("b"));
        s.told("tab");
        s.load(&tree("b", json!([1])), &none);
        assert_eq!(s.get("tab"), &json!("b"));
        s.load(&tree("c", json!([1])), &none);
        assert_eq!(s.get("tab"), &json!("c"));
        s.write("tab", json!("d"));
        s.load(&tree("e", json!([1])), &["tab".to_string()].into());
        assert_eq!(s.get("tab"), &json!("d"), "not told yet: it stands");
    }

    #[test]
    fn a_start_stands_in_for_nothing_said() {
        let ids = [("room", Kind::String)];
        let tree = |room: &str| Tree { data: json!({ "room": room }).as_object().cloned().unwrap(), ids: ids.iter().map(|(k, v)| (k.to_string(), *v)).collect(), ..Tree::default() };
        let mut s = Store::default();
        let none = BTreeSet::new();
        s.load(&tree(""), &none);
        s.seed("room", json!(4));
        assert!(s.load(&tree(""), &none).is_empty(), "read again, it still stands");
        assert_eq!(s.get("room"), &json!(4));
        s.load(&tree("attic"), &none);
        s.seed("room", json!(4));
        assert_eq!(s.get("room"), &json!("attic"));
    }

    #[test]
    fn a_figure_nobody_set_is_started_too() {
        let tree = |at: i64| Tree { data: json!({ "slide": at }).as_object().cloned().unwrap(), ids: [("slide".to_string(), Kind::Number)].into(), ..Tree::default() };
        let mut s = Store::default();
        let none = BTreeSet::new();
        s.load(&tree(0), &none);
        assert!(s.unsaid("slide"));
        s.seed("slide", json!(1));
        assert_eq!(s.get("slide"), &json!(1));
        assert!(s.load(&tree(0), &none).is_empty(), "read again, it still stands");
        s.load(&tree(3), &none);
        s.seed("slide", json!(1));
        assert_eq!(s.get("slide"), &json!(3));
        s.write("slide", json!(0));
        assert!(!s.unsaid("slide"), "a 0 somebody set is one");
    }

    #[test]
    fn words_marks_and_formats() {
        let s = store(json!({ "raised": 1234.5, "name": "**x**", "none": null }), &[]);
        let n = node(|n| {
            n.text = Some(Expr::Words(vec![Expr::Lit(json!("**")), Expr::Data("raised".into()), Expr::Lit(json!("** by ")), Expr::Data("name".into())]));
            n.props.insert("fmt".into(), Expr::Lit(json!("usd,_")));
        });
        let line = s.line(&n, n.text.as_ref().unwrap(), &At::default(), true);
        assert_eq!(line.spans.iter().map(|s| (s.words.as_str(), s.mark.strong)).collect::<Vec<_>>(), [("$1,234.50", true), (" by **x**", false)]);
        let or = node(|n| {
            n.value = Some(Expr::Data("none".into()));
            n.props.insert("or".into(), Expr::Lit(json!("0")));
        });
        assert_eq!(s.line(&or, or.value.as_ref().unwrap(), &At::default(), true).spans[0].words, "0");
    }

    #[test]
    fn a_second_string_is_formatted_as_the_first() {
        let s = store(json!({ "cash": 128000, "none": null }), &[]);
        let sub = |sub: Vec<Expr>, fmt: &str, or: Option<&str>| {
            let n = node(|n| {
                n.props.insert("sub".into(), Expr::Words(sub));
                n.props.insert("fmt".into(), Expr::Lit(json!(fmt)));
                n.props.extend(or.map(|or| ("or".to_string(), Expr::Lit(json!(or)))));
            });
            s.second(&n, &At::default())
        };
        let cash = || Expr::Data("cash".into());
        assert_eq!(sub(vec![cash()], "usd", None), "$128,000");
        assert_eq!(sub(vec![Expr::Lit(json!("about ")), cash(), Expr::Lit(json!(" of ")), cash()], "usd,compact", None), "about $128,000 of 128K");
        assert_eq!(sub(vec![Expr::Data("none".into())], "usd", Some("nothing yet")), "nothing yet");
    }

    #[test]
    fn a_tools_body() {
        let s = store(json!({ "rows": [{ "name": "a", "n": 3 }], "script": "x", "camera": { "printer": "p" } }), &[]);
        let at = &s.items(&node(|n| n.bind = Some("rows".into())), &At::default()).unwrap()[0].at;
        let args = |v: Value| s.args(&node(|n| { n.props.insert("args".into(), crate::tree::expr(&v)); }), at).unwrap();
        assert_eq!(Value::Object(args(json!("name,script,list=move-in,n=2,on=true"))), json!({ "name": "a", "script": "x", "list": "move-in", "n": 2, "on": true }));
        assert_eq!(Value::Object(args(json!({ "@path": "/camera" }))), json!({ "printer": "p" }));
        assert_eq!(Value::Object(args(json!({ "k": { "@path": "n" }, "s": { "@path": "/script" } }))), json!({ "k": 3, "s": "x" }));
        assert_eq!(Value::Object(args(json!(""))), json!({}));
    }

    #[test]
    fn choices() {
        let s = store(json!({ "rooms": [{ "id": "s", "name": "Single" }, { "id": "d", "name": "Double" }], "sizes": [1, 2] }), &[]);
        let named = |o: Vec<Opt>| o.into_iter().map(|o| (o.name(), o.label)).collect::<Vec<_>>();
        assert_eq!(named(s.options(&node(|n| n.bind = Some("rooms".into())), &At::default())), [("s".into(), "Single".into()), ("d".into(), "Double".to_string())]);
        assert_eq!(named(s.options(&node(|n| { n.props.insert("options".into(), Expr::Data("sizes".into())); }), &At::default())), [("1".into(), "1".into()), ("2".into(), "2".to_string())]);
        // Written out in its line.
        for (said, first) in [("[S,M,L]", json!("S")), ("S, M, L", json!("S")), ("S | M | L", json!("S")), ("[1,2,3]", json!(1)), ("[\"a, b\",\"c\",\"d\"]", json!("a, b"))] {
            let all = s.options(&node(|n| { n.props.insert("options".into(), Expr::Lit(json!(said))); }), &At::default());
            assert_eq!((all.len(), &all[0].value), (3, &first), "{said}");
        }
        // A lone child says how each reads.
        let each = Rc::new(node(|n| {
            n.kind = "item".into();
            n.text = Some(Expr::Words(vec![Expr::Lit(json!("Room ")), Expr::Field("id".into())]));
            n.props.insert("sub".into(), Expr::Field("name".into()));
            n.props.insert("value".into(), Expr::Field("name".into()));
        }));
        let rooms = s.options(&node(|n| (n.bind, n.kids) = (Some("rooms".into()), vec![each])), &At::default());
        assert_eq!(rooms.iter().map(|o| (o.name(), o.label.as_str(), o.sub.as_str())).collect::<Vec<_>>(), [("Single".into(), "Room s", "Single"), ("Double".to_string(), "Room d", "Double")]);
        // Several say the rows they're there for; a row with no value of its own is known by those words.
        let s = store(json!({ "jobs": [{ "id": "r0", "what": "Cut", "late": true }, { "id": "r1", "what": "Glue" }] }), &[]);
        let item = |words: &str, when: &str| {
            Rc::new(node(|n| {
                n.kind = "item".into();
                n.text = Some(Expr::Words(vec![Expr::Field("what".into()), Expr::Lit(json!(words))]));
                n.props.insert(when.into(), Expr::Field("late".into()));
            }))
        };
        let jobs = s.offers(&node(|n| (n.bind, n.kids) = (Some("jobs".into()), vec![item(", late", "when"), item("", "unless")])), &At::default());
        assert_eq!(jobs.iter().map(|o| (o.opt.name(), o.at.key())).collect::<Vec<_>>(), [("Cut, late".into(), "r0"), ("Glue".to_string(), "r1")]);
        assert!(jobs[0].node.as_ref().unwrap().prop("when").is_some());
    }

    #[test]
    fn sorted_once() {
        let mut s = store(json!({ "by": "price", "rows": [{ "price": 3, "rating": 1 }, { "price": 1, "rating": 5 }, { "price": 2, "rating": 9 }] }), &[("by", Kind::String)]);
        let n = Rc::new(node(|n| {
            n.bind = Some("rows".into());
            n.props.insert("sort".into(), Expr::Data("by".into()));
        }));
        let order = |s: &Store| s.get("rows").as_array().unwrap().iter().map(|r| r["price"].as_i64().unwrap()).collect::<Vec<_>>();
        s.sort(&n);
        assert_eq!(order(&s), [1, 2, 3]);
        assert!(s.reorder("rows", "r0", 0));
        s.sort(&n);
        assert_eq!(order(&s), [3, 1, 2], "a drag after a sort stands");
        s.write("by", json!("rating"));
        s.sort(&n);
        assert_eq!(order(&s), [2, 1, 3], "best first");
    }
}
