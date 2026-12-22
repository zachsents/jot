// A JSON value with JavaScript's object semantics, so the IR serializes exactly as JSON.stringify wrote it:
// an object's keys come in insertion order, except array-index keys ("0", "7"), which come first in numeric
// order; assigning `__proto__` makes no key (defining one does, as JSON.parse and spread do); `undefined`
// members are skipped (and are null in an array); numbers print as JavaScript prints them.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use crate::js;

#[derive(Clone, Debug, Default)]
pub enum Value {
    /// JavaScript's undefined: a member holding it isn't written
    #[default]
    Undefined,
    Null,
    Bool(bool),
    Num(f64),
    Str(String),
    Arr(Vec<Value>),
    Obj(Obj),
}

/// A JavaScript object: own keys in JavaScript's order.
#[derive(Clone, Debug, Default)]
pub struct Obj {
    entries: Vec<(String, Value)>,
    /// some key is an array index, so iteration sorts those first
    has_index: bool,
    /// key → position, once the object is big enough to want it
    index: Option<BTreeMap<String, usize>>,
}

const INDEX_AT: usize = 24;

impl Obj {
    pub fn new() -> Obj {
        Obj::default()
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    fn reindex(&mut self) {
        let mut ix = BTreeMap::new();
        for (i, (k, _)) in self.entries.iter().enumerate() {
            ix.insert(k.clone(), i);
        }
        self.index = Some(ix);
    }

    fn position(&self, k: &str) -> Option<usize> {
        match &self.index {
            Some(ix) => ix.get(k).copied(),
            None => self.entries.iter().position(|(kk, _)| kk == k),
        }
    }

    pub fn get(&self, k: &str) -> Option<&Value> {
        self.position(k).map(|i| &self.entries[i].1)
    }

    pub fn get_mut(&mut self, k: &str) -> Option<&mut Value> {
        match self.position(k) {
            Some(i) => Some(&mut self.entries[i].1),
            None => None,
        }
    }

    pub fn contains(&self, k: &str) -> bool {
        self.position(k).is_some()
    }

    /// The own value, or undefined.
    pub fn at(&self, k: &str) -> &Value {
        self.get(k).unwrap_or(&UNDEFINED)
    }

    /// CreateDataProperty: an own key, kept where it was if it was already there.
    pub fn define(&mut self, k: &str, v: Value) {
        match self.position(k) {
            Some(i) => self.entries[i].1 = v,
            None => {
                if js::array_index(k).is_some() {
                    self.has_index = true;
                }
                let at = self.entries.len();
                self.entries.push((String::from(k), v));
                match &mut self.index {
                    Some(ix) => {
                        ix.insert(String::from(k), at);
                    }
                    None if self.entries.len() > INDEX_AT => self.reindex(),
                    None => {}
                }
            }
        }
    }

    /// `delete o[k]`.
    pub fn remove(&mut self, k: &str) {
        if let Some(i) = self.position(k) {
            self.entries.remove(i);
            if self.index.is_some() {
                self.reindex();
            }
        }
    }

    /// Assignment (`o[k] = v`): `__proto__` sets the prototype, not a key, unless the object has one of its own.
    pub fn set(&mut self, k: &str, v: Value) {
        if k == "__proto__" && !self.contains(k) {
            return;
        }
        self.define(k, v);
    }

    /// `o[k]` is truthy: an own truthy value, or a name every object inherits.
    pub fn truthy_at(&self, k: &str) -> bool {
        match self.get(k) {
            Some(v) => v.truthy(),
            None => js::inherited(k),
        }
    }

    /// The order of positions JavaScript iterates in.
    fn order(&self) -> Option<Vec<usize>> {
        if !self.has_index {
            return None;
        }
        let mut idx: Vec<(u32, usize)> = Vec::new();
        let mut rest: Vec<usize> = Vec::new();
        for (i, (k, _)) in self.entries.iter().enumerate() {
            match js::array_index(k) {
                Some(n) => idx.push((n, i)),
                None => rest.push(i),
            }
        }
        idx.sort_by_key(|p| p.0);
        let mut out: Vec<usize> = idx.into_iter().map(|p| p.1).collect();
        out.extend(rest);
        Some(out)
    }

    /// Own keys and values in JavaScript's order.
    pub fn iter(&self) -> ObjIter<'_> {
        ObjIter { obj: self, order: self.order(), at: 0 }
    }

    pub fn keys(&self) -> impl Iterator<Item = &String> {
        self.iter().map(|(k, _)| k)
    }

    pub fn values(&self) -> impl Iterator<Item = &Value> {
        self.iter().map(|(_, v)| v)
    }
}

pub struct ObjIter<'a> {
    obj: &'a Obj,
    order: Option<Vec<usize>>,
    at: usize,
}

impl<'a> Iterator for ObjIter<'a> {
    type Item = (&'a String, &'a Value);
    fn next(&mut self) -> Option<Self::Item> {
        let i = match &self.order {
            Some(o) => *o.get(self.at)?,
            None => {
                if self.at >= self.obj.entries.len() {
                    return None;
                }
                self.at
            }
        };
        self.at += 1;
        let (k, v) = &self.obj.entries[i];
        Some((k, v))
    }
}

impl PartialEq for Obj {
    fn eq(&self, other: &Obj) -> bool {
        self.len() == other.len() && self.iter().zip(other.iter()).all(|(a, b)| a.0 == b.0 && a.1 == b.1)
    }
}

impl PartialEq for Value {
    fn eq(&self, other: &Value) -> bool {
        match (self, other) {
            (Value::Undefined, Value::Undefined) | (Value::Null, Value::Null) => true,
            (Value::Bool(a), Value::Bool(b)) => a == b,
            (Value::Num(a), Value::Num(b)) => a == b,
            (Value::Str(a), Value::Str(b)) => a == b,
            (Value::Arr(a), Value::Arr(b)) => a == b,
            (Value::Obj(a), Value::Obj(b)) => a == b,
            _ => false,
        }
    }
}

pub static UNDEFINED: Value = Value::Undefined;

impl Value {
    pub fn str(s: &str) -> Value {
        Value::Str(String::from(s))
    }

    pub fn is_undefined(&self) -> bool {
        matches!(self, Value::Undefined)
    }

    pub fn is_nullish(&self) -> bool {
        matches!(self, Value::Undefined | Value::Null)
    }

    pub fn truthy(&self) -> bool {
        match self {
            Value::Undefined | Value::Null => false,
            Value::Bool(b) => *b,
            Value::Num(n) => *n != 0.0 && !n.is_nan(),
            Value::Str(s) => !s.is_empty(),
            Value::Arr(_) | Value::Obj(_) => true,
        }
    }

    /// `typeof v === "object"` (null included)
    pub fn is_object_type(&self) -> bool {
        matches!(self, Value::Null | Value::Arr(_) | Value::Obj(_))
    }

    pub fn as_str(&self) -> Option<&str> {
        match self {
            Value::Str(s) => Some(s),
            _ => None,
        }
    }

    pub fn as_obj(&self) -> Option<&Obj> {
        match self {
            Value::Obj(o) => Some(o),
            _ => None,
        }
    }

    pub fn as_obj_mut(&mut self) -> Option<&mut Obj> {
        match self {
            Value::Obj(o) => Some(o),
            _ => None,
        }
    }

    pub fn as_arr(&self) -> Option<&Vec<Value>> {
        match self {
            Value::Arr(a) => Some(a),
            _ => None,
        }
    }

    /// `v.k` for a property the compiler reads by name: an object's own value, else undefined.
    pub fn at(&self, k: &str) -> &Value {
        match self {
            Value::Obj(o) => o.at(k),
            _ => &UNDEFINED,
        }
    }

    /// `v.length`: an array's or a string's (in UTF-16 units), else none.
    pub fn length(&self) -> Option<usize> {
        match self {
            Value::Arr(a) => Some(a.len()),
            Value::Str(s) => Some(js::utf16_len(s)),
            _ => None,
        }
    }

    /// `Object.keys(v).length` (0 where JavaScript would throw).
    pub fn key_count(&self) -> usize {
        match self {
            Value::Obj(o) => o.len(),
            Value::Arr(a) => a.len(),
            Value::Str(s) => js::utf16_len(s),
            _ => 0,
        }
    }

    /// `Object.values(v)` (empty where JavaScript would throw). A string gives one string per UTF-16 unit.
    pub fn values_js(&self) -> Vec<Value> {
        match self {
            Value::Obj(o) => o.values().cloned().collect(),
            Value::Arr(a) => a.clone(),
            Value::Str(s) => {
                let mut out = Vec::new();
                for c in s.chars() {
                    let mut buf = [0u16; 2];
                    let units = c.encode_utf16(&mut buf).len();
                    if units == 1 {
                        out.push(Value::Str(String::from(c)));
                    } else {
                        // a lone surrogate each, which no Rust string holds: a stand-in that reads as text
                        out.push(Value::str("\u{fffd}"));
                        out.push(Value::str("\u{fffd}"));
                    }
                }
                out
            }
            _ => Vec::new(),
        }
    }

    /// `Object.entries(v)` (empty where JavaScript would throw).
    pub fn entries_js(&self) -> Vec<(String, Value)> {
        match self {
            Value::Obj(o) => o.iter().map(|(k, v)| (k.clone(), v.clone())).collect(),
            Value::Arr(a) => a.iter().enumerate().map(|(i, v)| (js::num_to_string(i as f64), v.clone())).collect(),
            Value::Str(_) => {
                let vals = self.values_js();
                vals.into_iter().enumerate().map(|(i, v)| (js::num_to_string(i as f64), v)).collect()
            }
            _ => Vec::new(),
        }
    }

    /// `for (const x of v)`: an array's items, a string's characters (nothing where JavaScript would throw).
    pub fn iter_js(&self) -> Vec<Value> {
        match self {
            Value::Arr(a) => a.clone(),
            Value::Str(s) => s.chars().map(|c| Value::Str(String::from(c))).collect(),
            _ => Vec::new(),
        }
    }

    /// `String(v)`, or None where JavaScript throws (an object with its own `toString` key).
    pub fn to_js_string(&self) -> Option<String> {
        Some(match self {
            Value::Undefined => String::from("undefined"),
            Value::Null => String::from("null"),
            Value::Bool(b) => String::from(if *b { "true" } else { "false" }),
            Value::Num(n) => js::num_to_string(*n),
            Value::Str(s) => s.clone(),
            Value::Arr(a) => {
                let mut out = String::new();
                for (i, x) in a.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    if !x.is_nullish() {
                        out.push_str(&x.to_js_string()?);
                    }
                }
                out
            }
            Value::Obj(o) => {
                if o.contains("toString") {
                    return None;
                }
                String::from("[object Object]")
            }
        })
    }

    /// `${v}` where a throw can't be told apart: an object that can't be a string reads as one.
    pub fn text(&self) -> String {
        self.to_js_string().unwrap_or_else(|| String::from("[object Object]"))
    }

    /// `JSON.stringify(v)`
    pub fn to_json(&self) -> String {
        let mut out = String::new();
        self.write_json(&mut out);
        out
    }

    pub fn write_json(&self, out: &mut String) {
        match self {
            Value::Undefined | Value::Null => out.push_str("null"),
            Value::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
            Value::Num(n) => {
                if n.is_finite() {
                    js::write_num(*n, out)
                } else {
                    out.push_str("null")
                }
            }
            Value::Str(s) => js::quote(s, out),
            Value::Arr(a) => {
                out.push('[');
                for (i, x) in a.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    x.write_json(out);
                }
                out.push(']');
            }
            Value::Obj(o) => {
                out.push('{');
                let mut first = true;
                for (k, v) in o.iter() {
                    if v.is_undefined() {
                        continue;
                    }
                    if !first {
                        out.push(',');
                    }
                    first = false;
                    js::quote(k, out);
                    out.push(':');
                    v.write_json(out);
                }
                out.push('}');
            }
        }
    }
}

/// Build an object from (key, value) pairs, defined in order.
pub fn obj<const N: usize>(pairs: [(&str, Value); N]) -> Value {
    let mut o = Obj::new();
    for (k, v) in pairs {
        o.define(k, v);
    }
    Value::Obj(o)
}

impl From<&str> for Value {
    fn from(s: &str) -> Value {
        Value::Str(String::from(s))
    }
}

impl From<String> for Value {
    fn from(s: String) -> Value {
        Value::Str(s)
    }
}

impl From<f64> for Value {
    fn from(n: f64) -> Value {
        Value::Num(n)
    }
}

impl From<bool> for Value {
    fn from(b: bool) -> Value {
        Value::Bool(b)
    }
}

impl From<Obj> for Value {
    fn from(o: Obj) -> Value {
        Value::Obj(o)
    }
}

impl From<Vec<Value>> for Value {
    fn from(a: Vec<Value>) -> Value {
        Value::Arr(a)
    }
}
