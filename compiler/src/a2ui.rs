// The IR on the wire: A2UI v1.0, the format Switch (and any A2UI client) already draws.
//
// A compiled Jot widget is one A2UI `createSurface` message: a flat list of components (each with an `id`,
// one `root`, children by id or a template over a list in the data model) and the surface's data model
// (every #id's value and every @collection). Components A2UI's basic catalog has (Text, Image, Icon, Row,
// Column, List, Card, Tabs, Divider, Button, TextField, CheckBox, Slider, ChoicePicker, DateTimeInput, Video,
// AudioPlayer) keep basic's names and props, so a plain A2UI client draws the core of any Jot widget. The
// Jot catalog is a superset: its other components, and a few extra fields on any component, which a client
// that doesn't know them ignores:
//
//   traits: ["sortable", "typeahead"]        behaviors (+trait)
//   events: [{ name, approve?: true }]       !after events; approve marks a ?before (vetoable) hook
//   style:  { tone: "accent", ":checked": { tone: "muted" } }   tokens, and tokens per state
//   parts:  { popup: { placement: "top", tone: "accent" } }     addressed parts
//   lang, code                               an escaped block (wgsl, js, vega-lite, css, html, json)
//
// Values are A2UI dynamic values: a literal, `{"@path": "/id"}` (a #id), `{"@path": "field"}` (a ^field,
// relative inside a template), or `{"@call": "formatString", "args": {"value": "Hi ${/name}"}}`. Arithmetic
// is the Jot catalog's one function, `{"@call": "math", "args": {"op": "*", "a": …, "b": …}}`, and an
// interpolation holding arithmetic is `{"@call": "concat", "args": {"values": [...]}}`.
//
// Reading A2UI back into IR (fromA2UI) is the TypeScript side's (src/lang/a2ui.ts): only a renderer needs it.

use alloc::collections::BTreeSet;
use alloc::format;
use alloc::string::String;
use alloc::vec::Vec;

use crate::js;
use crate::value::{obj, Obj, Value};
use crate::vocab;

/// The A2UI component a Jot type is drawn as.
pub fn a2ui_name(ty: &str) -> String {
    match vocab::component(ty) {
        Some(c) => String::from(c.a2ui),
        None => pascal(ty),
    }
}

/// `/(^|[-_])([a-z0-9])/g` → the letter up, the separator gone.
fn pascal(s: &str) -> String {
    let cs: Vec<char> = s.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    let word = |c: char| c.is_ascii_lowercase() || c.is_ascii_digit();
    while i < cs.len() {
        if i == 0 && word(cs[0]) {
            out.push(cs[0].to_ascii_uppercase());
            i += 1;
        } else if (cs[i] == '-' || cs[i] == '_') && i + 1 < cs.len() && word(cs[i + 1]) {
            out.push(cs[i + 1].to_ascii_uppercase());
            i += 2;
        } else {
            out.push(cs[i]);
            i += 1;
        }
    }
    out
}

fn basic(ty: &str) -> Option<&'static str> {
    vocab::component(ty).filter(|c| c.basic).map(|c| c.a2ui)
}

// ------------------------------------------------------------------ values

fn path(p: String) -> Value {
    obj([("@path", Value::Str(p))])
}

/// A dotted name (`line.label`, `temp.c`) as a JSON pointer's segments (`line/label`).
fn segs(name: String) -> String {
    name.replace('.', "/")
}

fn tpl_part(e: &Value) -> Option<String> {
    match e.at("k").as_str() {
        Some("state") => Some(format!("${{/{}}}", segs(e.at("id").text()))),
        Some("field") => Some(format!("${{{}}}", segs(e.at("name").text()))),
        _ => None,
    }
}

/// An IR value (a literal or an expression) as an A2UI dynamic value.
pub fn dynamic(v: &Value) -> Value {
    let o = match v {
        Value::Obj(o) => o,
        Value::Arr(_) => return Value::Undefined,
        x => return x.clone(),
    };
    match o.at("k").as_str() {
        Some("num") | Some("str") | Some("bool") => o.at("v").clone(),
        Some("state") => path(format!("/{}", segs(o.at("id").text()))),
        Some("field") => path(segs(o.at("name").text())),
        Some("bin") => obj([
            ("@call", "math".into()),
            ("args", obj([("op", o.at("op").clone()), ("a", dynamic(o.at("a"))), ("b", dynamic(o.at("b")))])),
        ]),
        Some("tpl") => {
            let parts = o.at("parts").iter_js();
            if parts.iter().all(|p| matches!(p, Value::Str(_))) {
                let mut s = String::new();
                for p in &parts {
                    s.push_str(p.as_str().unwrap());
                }
                return Value::Str(s);
            }
            let simple = parts.iter().all(|p| matches!(p, Value::Str(_)) || tpl_part(p).is_some());
            if simple {
                let mut s = String::new();
                for p in &parts {
                    match p {
                        Value::Str(x) => s.push_str(&x.replace("${", "\\${")),
                        _ => s.push_str(&tpl_part(p).unwrap()),
                    }
                }
                return obj([("@call", "formatString".into()), ("args", obj([("value", Value::Str(s))]))]);
            }
            let values = parts.iter().map(|p| if matches!(p, Value::Str(_)) { p.clone() } else { dynamic(p) }).collect();
            obj([("@call", "concat".into()), ("args", obj([("values", Value::Arr(values))]))])
        }
        _ => Value::Undefined,
    }
}

fn style_out(s: &Value) -> Option<Obj> {
    let mut o = Obj::new();
    for (k, v) in s.at("base").entries_js() {
        o.set(&k, dynamic(&v));
    }
    for (st, m) in s.at("states").entries_js() {
        let mut x = Obj::new();
        for (k, v) in m.entries_js() {
            x.set(&k, dynamic(&v));
        }
        o.set(&format!(":{}", st), Value::Obj(x));
    }
    if o.is_empty() {
        None
    } else {
        Some(o)
    }
}

/// An element's props under their own names; one the wire form uses for something else is `prop_<name>`.
fn props_out(c: &mut Obj, ty: &str, props: &Value) {
    for (k, v) in props.entries_js() {
        if k == "sub" || (ty == "image" && k == "src") {
            continue;
        }
        // Jot's label: is the accessible name; A2UI's label is visible text
        let key = if k == "label" {
            String::from("ariaLabel")
        } else if vocab::is_a2ui_field(&k) {
            format!("prop_{}", k)
        } else {
            k
        };
        c.set(&key, dynamic(&v));
    }
}

// ------------------------------------------------------------------ IR → A2UI

struct Emit {
    comps: Vec<Value>,
    used: BTreeSet<String>,
}

impl Emit {
    fn id_for(&mut self, n: &Value) -> String {
        let mut id = n.at("key").text();
        while self.used.contains(&id) {
            id.push('_');
        }
        self.used.insert(id.clone());
        id
    }

    /// A slot in the list, filled once the component is whole (a parent comes before its children).
    fn reserve(&mut self) -> usize {
        self.comps.push(Value::Undefined);
        self.comps.len() - 1
    }

    fn emit(&mut self, n: &Value, forced: Option<&str>) -> String {
        let id = match forced {
            Some(f) => String::from(f),
            None => self.id_for(n),
        };
        let ty = n.at("type").text();
        let mut c = Obj::new();
        c.define("id", Value::Str(id.clone()));
        c.define("component", Value::Str(a2ui_name(&ty)));
        let slot = self.reserve();
        let basic = basic(&ty);
        let text = dynamic(n.at("text"));
        let kids: Vec<Value> = n.at("children").iter_js().into_iter().filter(|k| k.at("type").as_str() != Some("data")).collect();
        // the label: basic components each name it their own way
        if !text.is_undefined() {
            if ty == "button" {
                let lid = format!("{}.label", id);
                self.used.insert(lid.clone());
                c.set("child", Value::Str(lid.clone()));
                self.comps.push(obj([("id", Value::Str(lid)), ("component", "Text".into()), ("text", text)]));
            } else if matches!(basic, Some(b) if b != "Text" && b != "Card" && b != "Image" && b != "Icon") {
                c.set("label", text);
            } else {
                c.set("text", text);
            }
        }
        let props = n.at("props");
        if !props.at("sub").is_undefined() {
            c.set("sub", dynamic(props.at("sub")));
        }
        // the value: a #id is a binding to its place in the data model
        let nid = n.at("id");
        let nval = n.at("value");
        if nid.truthy() && !nval.truthy() {
            c.set("value", path(format!("/{}", segs(nid.text()))));
        } else if nval.truthy() {
            c.set("value", dynamic(nval));
        }
        // `state` names the element's own #id where the value alone can't: beside a value of its own, and on a value
        // element holding its #id (`text "{#qty}" #qty`), whose path is the same as a read of the host's data
        // (`status @line`) on the wire
        if nid.truthy() && (nval.truthy() || vocab::component(&ty).map_or(false, |v| v.scalar)) {
            c.set("state", nid.clone());
        }
        match ty.as_str() {
            "textarea" => c.set("variant", "longText".into()),
            "password" => c.set("variant", "obscured".into()),
            "radio" => c.set("variant", "mutuallyExclusive".into()),
            "checks" => c.set("variant", "multipleSelection".into()),
            "date" => c.set("enableDate", Value::Bool(true)),
            _ => {}
        }
        if ty == "image" && !props.at("src").is_undefined() {
            c.set("url", dynamic(props.at("src")));
        }
        let options = n.at("options");
        if ty == "icon" {
            if let Some(first) = options.as_arr().and_then(|o| o.first()) {
                if first.truthy() {
                    c.set("name", first.clone());
                }
            }
        }
        if options.truthy() {
            if basic == Some("ChoicePicker") {
                let list = options.iter_js().into_iter().map(|o| obj([("label", o.clone()), ("value", o)])).collect();
                c.set("options", Value::Arr(list));
            } else {
                c.set("options", options.clone());
            }
        }
        let range = n.at("range");
        if range.truthy() {
            let r = range.as_arr();
            c.set("min", r.and_then(|r| r.first()).cloned().unwrap_or(Value::Undefined));
            c.set("max", r.and_then(|r| r.get(1)).cloned().unwrap_or(Value::Undefined));
        }
        props_out(&mut c, &ty, props);
        let traits = n.at("traits");
        if traits.length().map_or(false, |l| l > 0) {
            c.set("traits", traits.clone());
        }
        // events: a button's first !after is basic's action; the rest (and every ?before) go in events
        let mut evs = n.at("events").iter_js();
        if ty == "button" {
            if let Some(i) = evs.iter().position(|e| e.at("kind").as_str() == Some("after")) {
                c.set("action", obj([("event", obj([("name", evs[i].at("action").clone())]))]));
                evs.remove(i);
            }
        }
        if !evs.is_empty() {
            let list = evs
                .iter()
                .map(|e| {
                    if e.at("kind").as_str() == Some("before") {
                        obj([("name", e.at("action").clone()), ("approve", Value::Bool(true))])
                    } else {
                        obj([("name", e.at("action").clone())])
                    }
                })
                .collect();
            c.set("events", Value::Arr(list));
        }
        if let Some(st) = style_out(n.at("style")) {
            c.set("style", Value::Obj(st));
        }
        let parts = n.at("parts");
        if parts.key_count() > 0 {
            let mut p = Obj::new();
            for (name, spec) in parts.entries_js() {
                let mut x = style_out(spec.at("style")).unwrap_or_default();
                if spec.at("placement").truthy() {
                    x.set("placement", spec.at("placement").clone());
                }
                p.set(&name, Value::Obj(x));
            }
            c.set("parts", Value::Obj(p));
        }
        let esc = n.at("escape");
        if esc.truthy() {
            c.set("lang", esc.at("lang").clone());
            c.set("code", esc.at("source").clone());
        }
        // children (a json fence's are the IR spliced in from its source)
        let bind = n.at("bind");
        if bind.truthy() && !kids.is_empty() {
            let tpl = if kids.len() == 1 {
                self.emit(&kids[0], None)
            } else {
                let tpl = format!("{}.item", id);
                self.used.insert(tpl.clone());
                let col_slot = self.reserve();
                let children: Vec<Value> = kids.iter().map(|k| Value::Str(self.emit(k, None))).collect();
                self.comps[col_slot] = obj([("id", Value::Str(tpl.clone())), ("component", "Column".into()), ("children", Value::Arr(children))]);
                tpl
            };
            c.set("children", obj([("componentId", Value::Str(tpl)), ("path", Value::Str(format!("/{}", segs(bind.text()))))]));
        } else if bind.truthy() {
            c.set("data", path(format!("/{}", segs(bind.text()))));
        } else if ty == "tabs" {
            let mut tabs = Vec::new();
            for t in &kids {
                let tid = self.id_for(t);
                let mut col = Obj::new();
                col.define("id", Value::Str(tid.clone()));
                col.define("component", "Column".into());
                col.define("children", Value::Arr(Vec::new()));
                let col_slot = self.reserve();
                if t.at("id").truthy() {
                    col.set("tabValue", t.at("id").clone());
                }
                props_out(&mut col, "tab", t.at("props"));
                if let Some(st) = style_out(t.at("style")) {
                    col.set("style", Value::Obj(st));
                }
                let children: Vec<Value> = t.at("children").iter_js().iter().map(|k| Value::Str(self.emit(k, None))).collect();
                col.set("children", Value::Arr(children));
                self.comps[col_slot] = Value::Obj(col);
                let title = match dynamic(t.at("text")) {
                    Value::Undefined | Value::Null => Value::str(""),
                    x => x,
                };
                tabs.push(obj([("title", title), ("child", Value::Str(tid))]));
            }
            c.set("tabs", Value::Arr(tabs));
        } else if ty == "card" && !kids.is_empty() {
            if kids.len() == 1 {
                let child = self.emit(&kids[0], None);
                c.set("child", Value::Str(child));
            } else {
                let bid = format!("{}.body", id);
                self.used.insert(bid.clone());
                let col_slot = self.reserve();
                c.set("child", Value::Str(bid.clone()));
                let children: Vec<Value> = kids.iter().map(|k| Value::Str(self.emit(k, None))).collect();
                self.comps[col_slot] = obj([("id", Value::Str(bid)), ("component", "Column".into()), ("children", Value::Arr(children))]);
            }
        } else if !kids.is_empty() {
            let children: Vec<Value> = kids.iter().map(|k| Value::Str(self.emit(k, None))).collect();
            c.set("children", Value::Arr(children));
        }
        self.comps[slot] = Value::Obj(c);
        id
    }
}

/// The compiled widget as one A2UI surface: its components and data model.
pub fn to_surface(ir: &Value, surface_id: Option<&str>) -> Value {
    let mut e = Emit { comps: Vec::new(), used: BTreeSet::new() };
    let mut data_model = Obj::new();
    // state in a stable order (by id), so a round trip writes the same bytes
    let mut state = ir.at("state").entries_js();
    state.sort_by(|a, b| js::cmp_utf16(&a.0, &b.0));
    for (id, st) in state {
        let d = st.at("default");
        if !d.is_nullish() {
            data_model.set(&id, d.clone());
        }
    }
    for (name, rows) in ir.at("data").entries_js() {
        data_model.set(&name, rows);
    }
    let tops: Vec<Value> = ir.at("nodes").iter_js().into_iter().filter(|n| n.at("type").as_str() != Some("data")).collect();
    if tops.len() == 1 {
        e.emit(&tops[0], Some("root"));
    } else if tops.len() > 1 {
        e.used.insert(String::from("root"));
        let slot = e.reserve();
        let children: Vec<Value> = tops.iter().map(|n| Value::Str(e.emit(n, None))).collect();
        e.comps[slot] = obj([("id", "root".into()), ("component", "Column".into()), ("children", Value::Arr(children))]);
    }
    obj([
        ("surfaceId", Value::str(surface_id.unwrap_or("jot"))),
        ("catalogId", Value::str(vocab::A2UI_CATALOG)),
        ("dataModel", Value::Obj(data_model)),
        ("components", Value::Arr(e.comps)),
    ])
}

/// The compiled widget as A2UI messages: one createSurface carrying its components and data model.
pub fn to_a2ui(ir: &Value, surface_id: Option<&str>) -> Value {
    Value::Arr(alloc::vec![obj([("version", "1.0".into()), ("createSurface", to_surface(ir, surface_id))])])
}
