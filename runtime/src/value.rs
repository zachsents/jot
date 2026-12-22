//! Values as Jot reads them. Data is any JSON; what isn't there is `Null`.

use std::borrow::Cow;

use serde_json::{Map, Value};

pub type Obj = Map<String, Value>;

pub static NONE: Value = Value::Null;

/// A value as a condition: false, nothing, 0, "" and an empty list are false.
pub fn truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().is_some_and(|n| n != 0. && !n.is_nan()),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(_) => true,
    }
}

/// A value as a number: a figure, one written out, a flag as 0 or 1.
pub fn number(v: &Value) -> Option<f64> {
    match v {
        Value::Number(n) => n.as_f64().filter(|n| n.is_finite()),
        Value::String(s) => Some(s.trim()).filter(|s| !s.is_empty()).and_then(|s| s.parse().ok()).filter(|n: &f64| n.is_finite()),
        Value::Bool(b) => Some(f64::from(u8::from(*b))),
        Value::Array(a) if a.len() == 1 => number(&a[0]),
        _ => None,
    }
}

/// A figure as JSON holds it: whole ones without a point.
pub fn num(n: f64) -> Value {
    if n.is_finite() && n.fract() == 0. && n.abs() < 9e15 { Value::from(n as i64) } else { serde_json::Number::from_f64(n).map_or(Value::Null, Value::Number) }
}

/// Nothing, or words with nothing in them.
pub fn blank(v: &Value) -> bool {
    match v {
        Value::Null => true,
        Value::String(s) => s.is_empty(),
        _ => false,
    }
}

/// The words of a value as they are: a string's own, a figure's digits; none for nothing.
pub fn text(v: &Value) -> Cow<'_, str> {
    match v {
        Value::String(s) => Cow::Borrowed(s),
        Value::Null => Cow::Borrowed(""),
        Value::Number(n) => Cow::Owned(match n.as_f64() {
            Some(f) if f.fract() == 0. && f.abs() < 1e15 => format!("{}", f as i64),
            _ => n.to_string(),
        }),
        Value::Bool(b) => Cow::Borrowed(if *b { "true" } else { "false" }),
        Value::Array(a) => Cow::Owned(a.iter().map(|x| text(x).into_owned()).collect::<Vec<_>>().join(",")),
        Value::Object(_) => Cow::Owned(v.to_string()),
    }
}

/// Two values that are the same choice: a figure and the same one written out are.
pub fn same(a: &Value, b: &Value) -> bool {
    a == b || (!a.is_null() && !b.is_null() && !a.is_array() && !b.is_array() && text(a) == text(b))
}

/// A dotted name inside a value: `line.label` walks objects, `cells.0` indexes a list, and a name after a
/// list of words asks whether the list holds it (`alerting.cpu` is true while `alerting` has "cpu").
pub fn path<'a>(root: &'a Value, path: &str) -> Cow<'a, Value> {
    let mut cur = root;
    for seg in path.split(['.', '/']) {
        match cur {
            Value::Array(a) => {
                if let Ok(i) = seg.parse::<usize>() {
                    cur = a.get(i).unwrap_or(&NONE);
                } else if seg == "length" {
                    return Cow::Owned(Value::from(a.len()));
                } else {
                    return Cow::Owned(Value::Bool(a.iter().any(|x| x.as_str() == Some(seg))));
                }
            }
            Value::Object(o) => cur = o.get(seg).unwrap_or(&NONE),
            _ => return Cow::Borrowed(&NONE),
        }
    }
    Cow::Borrowed(cur)
}

/// A name in an object: the key itself when it's there, else its dotted path.
pub fn lookup<'a>(o: &'a Obj, name: &str) -> Cow<'a, Value> {
    if let Some(v) = o.get(name) {
        return Cow::Borrowed(v);
    }
    match name.split_once(['.', '/']) {
        Some((head, rest)) => o.get(head).map_or(Cow::Borrowed(&NONE), |v| path(v, rest)),
        None => Cow::Borrowed(&NONE),
    }
}

/// The value at a dotted path, for writing: objects (and lists) are made on the way.
pub fn slot<'a>(root: &'a mut Value, path: &str) -> &'a mut Value {
    let mut cur = root;
    for seg in path.split(['.', '/']).filter(|s| !s.is_empty()) {
        let index = seg.parse::<usize>().ok();
        if let (Value::Array(_), Some(i)) | (Value::Null, Some(i)) = (&*cur, index) {
            if cur.is_null() {
                *cur = Value::Array(vec![]);
            }
            let Value::Array(a) = cur else { unreachable!() };
            if a.len() <= i {
                a.resize(i + 1, Value::Null);
            }
            cur = &mut a[i];
            continue;
        }
        if !cur.is_object() {
            *cur = Value::Object(Obj::new());
        }
        let Value::Object(o) = cur else { unreachable!() };
        cur = o.entry(seg).or_insert(Value::Null);
    }
    cur
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn paths() {
        let v = json!({ "line": { "label": "A", "cells": [{ "n": 1 }] }, "alerting": ["cpu"] });
        let o = v.as_object().unwrap();
        assert_eq!(*lookup(o, "line.label"), json!("A"));
        assert_eq!(*lookup(o, "line.cells.0.n"), json!(1));
        assert_eq!(*lookup(o, "line.cells.length"), json!(1));
        assert_eq!(*lookup(o, "alerting.cpu"), json!(true));
        assert_eq!(*lookup(o, "alerting.disk"), json!(false));
        assert_eq!(*lookup(o, "nothing.here"), Value::Null);
    }

    #[test]
    fn writes_on_the_way() {
        let mut v = json!({ "line": { "label": "A" } });
        *slot(&mut v, "line.cells.1") = json!(5);
        assert_eq!(v, json!({ "line": { "label": "A", "cells": [null, 5] } }));
        *slot(&mut v, "line.label") = json!("B");
        assert_eq!(*path(&v, "line.label"), json!("B"));
    }

    #[test]
    fn conditions_and_numbers() {
        for (v, is) in [(json!([]), false), (json!([0]), true), (json!(""), false), (json!(0), false), (json!({}), true), (json!(null), false)] {
            assert_eq!(truthy(&v), is, "{v}");
        }
        assert_eq!(number(&json!(" 4.5 ")), Some(4.5));
        assert_eq!(number(&json!("")), None);
        assert_eq!(number(&json!(null)), None);
        assert_eq!(text(&json!(3.0)), "3");
        assert_eq!(num(2.5), json!(2.5));
        assert_eq!(num(2.0), json!(2));
    }
}
