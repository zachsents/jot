//! The tree a widget arrives as (docs/IR.md): A2UI's messages, their flat components read into nodes.

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::rc::Rc;
use std::sync::OnceLock;

use serde_json::Value;

use crate::value::{Obj, text};

/// A value that may read data.
#[derive(Clone, Debug, PartialEq)]
pub enum Expr {
    Lit(Value),
    /// The row's `^field`.
    Field(String),
    /// The data model's `@name`, or a `#id`.
    Data(String),
    Math(char, Box<Expr>, Box<Expr>),
    /// Words with values in them: `Lit` strings are as written, the rest are shown as values are.
    Words(Vec<Expr>),
}

impl Expr {
    /// A literal's words, when that's what it is.
    pub fn word(&self) -> Option<&str> {
        match self {
            Expr::Lit(Value::String(s)) => Some(s),
            _ => None,
        }
    }

    /// The top name in the data model it reads by itself (`#by` in `sort:#by`).
    pub fn data(&self) -> Option<&str> {
        match self {
            Expr::Data(id) => Some(id),
            _ => None,
        }
    }
}

/// Tokens, and tokens per state (`:checked tone:accent`), in the order written.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Style {
    pub base: BTreeMap<String, Expr>,
    pub states: Vec<(String, BTreeMap<String, Expr>)>,
}

impl Style {
    pub fn get(&self, key: &str) -> Option<&Expr> {
        self.base.get(key)
    }

    /// A flag (`grow`, `mono`), or one with a value that isn't `false`.
    pub fn has(&self, key: &str) -> bool {
        self.base.get(key).is_some_and(|v| *v != Expr::Lit(Value::Bool(false)))
    }

    pub fn is_empty(&self) -> bool {
        self.base.is_empty() && self.states.is_empty()
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Place {
    Top,
    Bottom,
    Left,
    Right,
}

impl Place {
    pub fn of(s: &str) -> Option<Place> {
        Some(match s {
            "top" | "above" => Place::Top,
            "bottom" | "below" => Place::Bottom,
            "left" | "start" => Place::Left,
            "right" | "end" => Place::Right,
            _ => return None,
        })
    }
}

/// An addressed part (`> popup :above`): where it goes, and its style.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Part {
    pub place: Option<Place>,
    pub style: Style,
}

/// `!name` fires once it happened; `before` (`?name`) asks the agent first.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Event {
    pub name: String,
    pub before: bool,
}

/// A fenced block: its language and its source.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Fence {
    pub lang: String,
    pub source: String,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Node {
    /// Stable across loads: `n<line>` for the line of Jot it's from; "root" for what only holds several.
    pub key: String,
    /// The Jot component ("slider").
    pub kind: String,
    /// Its first string.
    pub text: Option<Expr>,
    /// What it shows or edits when that isn't its `#id`.
    pub value: Option<Expr>,
    pub id: Option<String>,
    /// The collection its children repeat over, a dotted name.
    pub bind: Option<String>,
    pub options: Vec<String>,
    pub range: Option<(f64, f64)>,
    pub props: BTreeMap<String, Expr>,
    pub traits: Vec<String>,
    pub events: Vec<Event>,
    pub style: Style,
    pub parts: BTreeMap<String, Part>,
    pub fence: Option<Fence>,
    pub kids: Vec<Rc<Node>>,
}

impl Node {
    pub fn prop(&self, name: &str) -> Option<&Expr> {
        self.props.get(name)
    }

    /// A flag among its props (`multiple`), or one with a value that isn't `false`.
    pub fn flag(&self, name: &str) -> bool {
        self.props.get(name).is_some_and(|v| *v != Expr::Lit(Value::Bool(false)))
    }

    pub fn has(&self, behavior: &str) -> bool {
        self.traits.iter().any(|t| t == behavior)
    }

    /// Its second string.
    pub fn sub(&self) -> Option<&Expr> {
        self.props.get("sub")
    }

    pub fn part(&self, name: &str) -> Option<&Part> {
        self.parts.get(name)
    }

    pub fn before(&self) -> bool {
        self.events.iter().any(|e| e.before)
    }

    /// The line of Jot it's from.
    pub fn line(&self) -> u32 {
        let digits: String = self.key.trim_start_matches(|c: char| !c.is_ascii_digit()).chars().take_while(char::is_ascii_digit).collect();
        digits.parse().unwrap_or(1)
    }

    /// Every node from this one down, itself first.
    pub fn each(self: &Rc<Node>, f: &mut impl FnMut(&Rc<Node>)) {
        f(self);
        for k in &self.kids {
            k.each(f);
        }
    }
}

/// A widget as it arrived: its nodes, its data model, and what in it is a `#id` (with the kind of value
/// its component holds).
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Tree {
    pub surface: String,
    pub root: Option<Rc<Node>>,
    pub data: Obj,
    pub ids: BTreeMap<String, Kind>,
    /// Asks an agent hasn't answered, as the host sent them.
    pub asks: Vec<Value>,
    /// Values among its data that no component declares and the host only keeps for it: a script made them.
    pub kept: BTreeSet<String>,
}

impl Tree {
    /// Whether a top value is the widget's own, not the host's data: a `#id`, or one its script makes.
    pub fn owns(&self, name: &str) -> bool {
        self.ids.contains_key(name) || self.kept.contains(name) || !self.data.contains_key(name)
    }
}

/// What a `#id` holds, from its component.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Kind {
    Number,
    Boolean,
    String,
    Order,
    List,
    #[default]
    Any,
}

struct Component {
    /// Its name on the wire.
    wire: String,
    state: Kind,
    /// Its value is a read of data, not its own state (`status @line`).
    scalar: bool,
    /// It draws rows (`table`, `gallery`).
    collection: bool,
}

struct Vocab {
    components: HashMap<String, Component>,
    by_wire: HashMap<String, String>,
    fields: HashSet<String>,
}

fn vocab() -> &'static Vocab {
    static V: OnceLock<Vocab> = OnceLock::new();
    V.get_or_init(|| {
        let v: Value = serde_json::from_str(include_str!("../../src/lang/vocab/vocab.json")).unwrap_or_default();
        let mut components = HashMap::new();
        let mut by_wire = HashMap::new();
        for (name, c) in v["components"].as_object().into_iter().flatten() {
            let wire = c["a2ui"].as_str().map_or_else(|| pascal(name), str::to_string);
            by_wire.entry(wire.clone()).or_insert_with(|| name.clone());
            let state = match c["state"].as_str().unwrap_or_default() {
                "number" => Kind::Number,
                "boolean" => Kind::Boolean,
                "string" => Kind::String,
                "order" => Kind::Order,
                "list" => Kind::List,
                _ => Kind::Any,
            };
            components.insert(name.clone(), Component { wire, state, scalar: c["scalar"] == Value::Bool(true), collection: c["collection"] == Value::Bool(true) });
        }
        // The basic catalog's names, where two of Jot's share one.
        for (wire, kind) in [("Column", "col"), ("DateTimeInput", "date"), ("AudioPlayer", "audio"), ("CheckBox", "checkbox")] {
            by_wire.insert(wire.into(), kind.into());
        }
        let fields = v["a2ui"]["fields"].as_array().into_iter().flatten().filter_map(|f| f.as_str().map(str::to_string)).collect();
        Vocab { components, by_wire, fields }
    })
}

/// Whether a component draws rows itself (`table`, `gallery`), rather than what it's given once.
pub fn collects(kind: &str) -> bool {
    vocab().components.get(kind).is_some_and(|c| c.collection)
}

/// Whether a component is in the vocabulary.
pub fn known(kind: &str) -> bool {
    vocab().components.contains_key(kind)
}

/// A component's name on the wire.
pub fn wire_name(kind: &str) -> String {
    vocab().components.get(kind).map_or_else(|| pascal(kind), |c| c.wire.clone())
}

fn pascal(s: &str) -> String {
    let mut up = true;
    s.chars()
        .filter_map(|c| {
            if c == '-' || c == '_' {
                up = true;
                return None;
            }
            let c = if up { c.to_ascii_uppercase() } else { c };
            up = false;
            Some(c)
        })
        .collect()
}

fn kind_of(c: &Obj) -> String {
    let name = c.get("component").and_then(Value::as_str).unwrap_or("Column");
    let variant = c.get("variant").and_then(Value::as_str).unwrap_or_default();
    match (name, variant) {
        ("TextField", "longText") => "textarea".into(),
        ("TextField", "obscured") => "password".into(),
        ("TextField", _) => "input".into(),
        ("ChoicePicker", "multipleSelection") => "checks".into(),
        ("ChoicePicker", _) => "radio".into(),
        _ => vocab().by_wire.get(name).cloned().unwrap_or_else(|| {
            let mut out = String::new();
            for (i, c) in name.chars().enumerate() {
                if c.is_ascii_uppercase() && i > 0 {
                    out.push('-');
                }
                out.push(c.to_ascii_lowercase());
            }
            out
        }),
    }
}

fn dotted(pointer: &str) -> String {
    pointer.trim_start_matches('/').replace('/', ".")
}

/// An A2UI dynamic value, as Jot's expression.
pub fn expr(v: &Value) -> Expr {
    let Value::Object(o) = v else { return Expr::Lit(v.clone()) };
    if let Some(p) = o.get("@path").and_then(Value::as_str) {
        return if p.starts_with('/') { Expr::Data(dotted(p)) } else { Expr::Field(dotted(p)) };
    }
    let args = o.get("args");
    let arg = |k: &str| args.and_then(|a| a.get(k)).map_or(Expr::Lit(Value::String(String::new())), expr);
    match o.get("@call").and_then(Value::as_str) {
        Some("math") => {
            let op = args.and_then(|a| a.get("op")).and_then(Value::as_str).and_then(|s| s.chars().next()).unwrap_or('+');
            Expr::Math(op, Box::new(arg("a")), Box::new(arg("b")))
        }
        Some("concat") => Expr::Words(args.and_then(|a| a.get("values")).and_then(Value::as_array).into_iter().flatten().map(expr).collect()),
        Some("formatString") => format_string(args.and_then(|a| a.get("value")).and_then(Value::as_str).unwrap_or_default()),
        _ => Expr::Lit(v.clone()),
    }
}

/// `"Hi ${/name}, ${field}"`; `\${` is as written.
fn format_string(s: &str) -> Expr {
    let mut parts = vec![];
    let mut lit = String::new();
    let mut rest = s;
    while !rest.is_empty() {
        if let Some(r) = rest.strip_prefix("\\${") {
            lit.push_str("${");
            rest = r;
        } else if let Some(r) = rest.strip_prefix("${") {
            let Some(end) = r.find('}') else { break };
            if !lit.is_empty() {
                parts.push(Expr::Lit(Value::String(std::mem::take(&mut lit))));
            }
            let p = r[..end].trim();
            parts.push(if p.starts_with('/') { Expr::Data(dotted(p)) } else { Expr::Field(dotted(p)) });
            rest = &r[end + 1..];
        } else {
            let c = rest.chars().next().unwrap_or_default();
            lit.push(c);
            rest = &rest[c.len_utf8()..];
        }
    }
    if !lit.is_empty() {
        parts.push(Expr::Lit(Value::String(lit)));
    }
    Expr::Words(parts)
}

fn style(v: Option<&Value>) -> Style {
    let mut s = Style::default();
    for (k, v) in v.and_then(Value::as_object).into_iter().flatten() {
        match k.strip_prefix(':') {
            Some(state) => s.states.push((state.to_string(), v.as_object().into_iter().flatten().map(|(k, v)| (k.clone(), expr(v))).collect())),
            None => {
                s.base.insert(k.clone(), expr(v));
            }
        }
    }
    s
}

/// A component's own props: every field the wire form gives no other meaning.
fn props(n: &mut Node, c: &Obj) {
    for (k, x) in c.iter().filter(|(k, _)| !vocab().fields.contains(*k)) {
        let k = if k == "ariaLabel" { "label" } else { k.strip_prefix("prop_").unwrap_or(k) };
        n.props.insert(k.into(), expr(x));
    }
}

/// How far nodes nest: past it nothing is read, since every step of drawing goes down the tree again.
const DEEP: usize = 64;

struct Reader<'a> {
    comps: HashMap<&'a str, &'a Obj>,
    ids: BTreeMap<String, Kind>,
}

impl Tree {
    /// Reads A2UI's messages in order; ones that say nothing about a surface are passed over.
    pub fn read(messages: &Value) -> Tree {
        let one;
        let list: &[Value] = match messages {
            Value::Array(a) => a,
            other => {
                one = [other.clone()];
                &one
            }
        };
        let mut t = Tree::default();
        let mut comps: HashMap<&str, &Obj> = HashMap::new();
        for m in list {
            if let Some(cs) = m.get("createSurface").and_then(Value::as_object) {
                if let Some(id) = cs.get("surfaceId").and_then(Value::as_str) {
                    t.surface = id.to_string();
                }
                if let Some(a) = cs.get("asks").and_then(Value::as_array) {
                    t.asks = a.clone();
                }
                t.kept.extend(cs.get("kept").and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_str).map(String::from));
                t.data.extend(cs.get("dataModel").and_then(Value::as_object).into_iter().flatten().map(|(k, v)| (k.clone(), v.clone())));
                add(cs.get("components"), &mut comps);
            }
            if let Some(uc) = m.get("updateComponents") {
                add(uc.get("components"), &mut comps);
            }
            if let Some(ud) = m.get("updateDataModel") {
                let at = dotted(ud.get("path").and_then(Value::as_str).unwrap_or("/"));
                let value = ud.get("value").cloned().unwrap_or_default();
                if at.is_empty() {
                    if let Value::Object(o) = value {
                        t.data.extend(o);
                    }
                } else {
                    let mut all = Value::Object(std::mem::take(&mut t.data));
                    *crate::value::slot(&mut all, &at) = value;
                    if let Value::Object(o) = all {
                        t.data = o;
                    }
                }
            }
        }
        let mut r = Reader { comps, ids: BTreeMap::new() };
        t.root = r.node("root", &mut vec![]).map(Rc::new);
        t.ids = r.ids;
        t
    }
}

fn add<'a>(list: Option<&'a Value>, comps: &mut HashMap<&'a str, &'a Obj>) {
    for c in list.and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_object) {
        if let Some(id) = c.get("id").and_then(Value::as_str) {
            comps.insert(id, c);
        }
    }
}

impl<'a> Reader<'a> {
    fn list(&mut self, v: Option<&'a Value>, seen: &mut Vec<&'a str>) -> Vec<Rc<Node>> {
        v.and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_str).filter_map(|id| self.node(id, seen)).map(Rc::new).collect()
    }

    fn node(&mut self, id: &'a str, seen: &mut Vec<&'a str>) -> Option<Node> {
        let c = *self.comps.get(id)?;
        if seen.len() >= DEEP || seen.contains(&id) {
            return None;
        }
        seen.push(id);
        let n = self.read(id, c, seen);
        seen.pop();
        Some(n)
    }

    fn read(&mut self, id: &'a str, c: &'a Obj, seen: &mut Vec<&'a str>) -> Node {
        let kind = kind_of(c);
        let v = vocab();
        let known = v.components.get(&kind);
        // The root is the first line's element, unless it's only what holds several.
        let key = if id == "root" && !self.comps.contains_key("n1") { "n1" } else { id };
        let mut n = Node { key: key.into(), style: style(c.get("style")), ..Node::default() };
        let said = |k: &str| c.get(k).and_then(Value::as_str);
        n.text = c.get("text").or_else(|| c.get("label")).map(expr);
        if kind == "button"
            && let Some(words) = said("child").and_then(|l| self.comps.get(l)).filter(|l| l.get("component").and_then(Value::as_str) == Some("Text"))
        {
            n.text = words.get("text").map(expr);
        }
        if let Some(sub) = c.get("sub") {
            n.props.insert("sub".into(), expr(sub));
        }
        // A control's or a container's value at a top name is its #id (`slider #n`); a value element's is a
        // read of the host's data (`status @line`) unless `state` names it its own; a deeper path is always a read.
        let value = c.get("value").map(expr);
        let at = value.as_ref().and_then(Expr::data).map(str::to_string);
        match &at {
            Some(at) if said("state") == Some(at) => {}
            Some(at) if said("state").is_none() && !known.is_some_and(|k| k.scalar) && !at.contains('.') => n.id = Some(at.clone()),
            _ => n.value = value,
        }
        if let Some(own) = said("state") {
            n.id = Some(own.to_string());
        }
        n.options = c.get("options").and_then(Value::as_array).into_iter().flatten().map(|o| text(o.get("value").or_else(|| o.get("label")).unwrap_or(o)).into_owned()).collect();
        n.range = c.get("min").and_then(Value::as_f64).zip(c.get("max").and_then(Value::as_f64));
        n.traits = c.get("traits").and_then(Value::as_array).into_iter().flatten().filter_map(|t| t.as_str().map(str::to_string)).collect();
        match c.get("action") {
            Some(Value::String(s)) if !s.is_empty() => {
                n.props.insert("action".into(), Expr::Lit(Value::String(s.clone())));
            }
            Some(a @ Value::Object(o)) => {
                if let Some(ev) = o.get("event").and_then(Value::as_object) {
                    if let Some(name) = ev.get("name").and_then(Value::as_str).filter(|n| !n.is_empty()) {
                        n.events.push(Event { name: name.into(), before: false });
                    }
                    // A context of same-named paths is the tool's body: `args:script,params`.
                    if let Some(context) = ev.get("context").and_then(Value::as_object).filter(|o| !o.is_empty() && !c.contains_key("args"))
                        && context.iter().all(|(k, v)| v.get("@path").and_then(Value::as_str).is_some_and(|p| p.rsplit('/').next() == Some(k)))
                    {
                        n.props.insert("args".into(), Expr::Lit(Value::String(context.keys().cloned().collect::<Vec<_>>().join(","))));
                    }
                } else if o.contains_key("@path") {
                    n.props.insert("action".into(), expr(a));
                }
            }
            _ => {}
        }
        for e in c.get("events").and_then(Value::as_array).into_iter().flatten() {
            n.events.push(Event { name: text(&e["name"]).into_owned(), before: crate::value::truthy(&e["approve"]) });
        }
        for (name, p) in c.get("parts").and_then(Value::as_object).into_iter().flatten() {
            let mut rest = p.as_object().cloned().unwrap_or_default();
            let place = rest.shift_remove("placement").and_then(|p| p.as_str().and_then(Place::of));
            n.parts.insert(name.clone(), Part { place, style: style(Some(&Value::Object(rest))) });
        }
        if let Some(source) = said("code") {
            n.fence = Some(Fence { lang: said("lang").unwrap_or("text").into(), source: source.into() });
        }
        if kind == "image" && let Some(url) = c.get("url") {
            n.props.insert("src".into(), expr(url));
        }
        if kind == "icon" && let Some(name) = said("name") {
            n.options = vec![name.into()];
        }
        props(&mut n, c);
        // Its children: ids, a template over a list, a basic Card's child, basic Tabs.
        match c.get("children") {
            list @ Some(Value::Array(_)) => n.kids = self.list(list, seen),
            Some(Value::Object(t)) => {
                n.bind = t.get("path").and_then(Value::as_str).map(dotted);
                if let Some(of) = t.get("componentId").and_then(Value::as_str)
                    && let Some(row) = self.node(of, seen)
                {
                    n.kids = if row.kind == "col" && of.ends_with(".item") { row.kids } else { vec![Rc::new(row)] };
                }
            }
            _ => {}
        }
        if kind == "card"
            && let Some(of) = said("child")
            && let Some(body) = self.node(of, seen)
        {
            n.kids = if body.kind == "col" && of.ends_with(".body") { body.kids } else { vec![Rc::new(body)] };
        }
        if kind == "tabs" && let Some(tabs) = c.get("tabs").and_then(Value::as_array) {
            for (i, t) in tabs.iter().enumerate() {
                let of = t.get("child").and_then(Value::as_str);
                let body = of.and_then(|id| self.comps.get(id).copied());
                let mut tab = Node { key: of.map_or_else(|| format!("{}.{i}", n.key), str::to_string), kind: "tab".into(), text: t.get("title").map(expr), ..Node::default() };
                if let Some(b) = body {
                    tab.id = b.get("tabValue").map(|v| text(v).into_owned()).filter(|v| !v.is_empty());
                    props(&mut tab, b);
                    tab.style = style(b.get("style"));
                    tab.kids = self.list(b.get("children"), seen);
                }
                n.kids.push(Rc::new(tab));
            }
        }
        if let Some(p) = c.get("data").and_then(|d| d.get("@path")).and_then(Value::as_str) {
            n.bind = Some(dotted(p));
        }
        if let Some(id) = &n.id {
            self.ids.entry(id.clone()).or_insert(known.map_or(Kind::Any, |k| k.state));
        }
        n.kind = kind;
        n
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn read(components: Value, data: Value) -> Tree {
        Tree::read(&json!([{ "version": "1.0", "createSurface": { "surfaceId": "s", "components": components, "dataModel": data } }]))
    }

    #[test]
    fn a_template_is_its_rows() {
        let t = read(
            json!([
                { "id": "root", "component": "Column", "children": { "componentId": "n1.item", "path": "/line/rows" } },
                { "id": "n1.item", "component": "Column", "children": ["n2", "n3"] },
                { "id": "n2", "component": "Text", "value": { "@path": "name" } },
                { "id": "n3", "component": "Slider", "value": { "@path": "/n" }, "min": 1, "max": 9 }
            ]),
            json!({ "n": 4, "line": { "rows": [] } }),
        );
        let root = t.root.unwrap();
        assert_eq!((root.key.as_str(), root.bind.as_deref(), root.kids.len()), ("n1", Some("line.rows"), 2));
        assert_eq!(root.kids[0].value, Some(Expr::Field("name".into())));
        assert_eq!((root.kids[1].id.as_deref(), root.kids[1].range), (Some("n"), Some((1., 9.))));
        assert_eq!(t.ids.get("n"), Some(&Kind::Number));
    }

    #[test]
    fn its_own_values_and_the_hosts_data() {
        let t = Tree::read(&json!([{ "version": "1.0", "createSurface": {
            "surfaceId": "s",
            "components": [{ "id": "root", "component": "Slider", "value": { "@path": "/n" }, "min": 1, "max": 9 }],
            "dataModel": { "n": 4, "rows": [], "count": 2 },
            "kept": ["count"],
        } }]));
        assert_eq!(["n", "count", "new", "rows"].map(|k| t.owns(k)), [true, true, true, false]);
    }

    #[test]
    fn what_holds_several_lines_isnt_the_first_of_them() {
        let t = read(json!([{ "id": "root", "component": "Column", "children": ["n1", "n3"] }, { "id": "n1", "component": "Text", "text": "a" }, { "id": "n3", "component": "Text", "text": "b" }]), json!({}));
        let root = t.root.unwrap();
        assert_eq!((root.key.as_str(), root.line(), root.kids.iter().map(|k| k.key.as_str()).collect::<Vec<_>>()), ("root", 1, vec!["n1", "n3"]));
    }

    #[test]
    fn a_value_elements_name_is_data() {
        let t = read(json!([{ "id": "root", "component": "Status", "value": { "@path": "/line" } }]), json!({ "line": {} }));
        let root = t.root.unwrap();
        assert_eq!((root.kind.as_str(), root.id.clone(), root.value.clone()), ("status", None, Some(Expr::Data("line".into()))));
        assert!(t.ids.is_empty());
    }

    #[test]
    fn a_button_takes_its_labels_words() {
        let t = read(json!([{ "id": "root", "component": "Button", "child": "l", "action": { "event": { "name": "book", "context": { "id": { "@path": "id" } } } } }, { "id": "l", "component": "Text", "text": "Book" }]), json!({}));
        let root = t.root.unwrap();
        assert_eq!(root.text.as_ref().and_then(Expr::word), Some("Book"));
        assert_eq!(root.events, vec![Event { name: "book".into(), before: false }]);
        assert_eq!(root.prop("args").and_then(Expr::word), Some("id"));
    }

    #[test]
    fn words_with_values() {
        assert_eq!(expr(&json!({ "@call": "formatString", "args": { "value": "Hi ${/a/b}, ${c} \\${d}" } })), Expr::Words(vec![Expr::Lit(json!("Hi ")), Expr::Data("a.b".into()), Expr::Lit(json!(", ")), Expr::Field("c".into()), Expr::Lit(json!(" ${d}"))]));
    }
}
