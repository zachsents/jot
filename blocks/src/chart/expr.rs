//! Vega's expressions (`datum.total > 100`, `year(datum.when)`): the part of them agents write. What isn't
//! here is said, and the chart is drawn by Vega itself.

use std::borrow::Cow;

use jiff::Timestamp;
use jiff::civil;
use jiff::tz::TimeZone;
use jot_runtime::format::moment;
use jot_runtime::value::{Obj, lookup, num, number, text, truthy};
use serde_json::Value;

use super::words;

#[derive(Debug)]
enum Node {
    Lit(Value),
    /// `datum` itself.
    Datum,
    Name(String),
    Of(Box<Node>, Box<Node>),
    Not(Box<Node>),
    Minus(Box<Node>),
    Plus(Box<Node>),
    Two(&'static str, Box<Node>, Box<Node>),
    If(Box<Node>, Box<Node>, Box<Node>),
    Call(String, Vec<Node>),
    List(Vec<Node>),
}

#[derive(Clone, Debug, PartialEq)]
enum Tok {
    Num(f64),
    Str(String),
    Id(String),
    Op(&'static str),
}

const OPS: [&str; 26] = ["===", "!==", "==", "!=", "<=", ">=", "&&", "||", "<", ">", "+", "-", "*", "/", "%", "!", "?", ":", "(", ")", "[", "]", ",", ".", "&", "|"];
/// How deep parentheses may go.
const DEEP: usize = 60;

fn tokens(s: &str) -> Result<Vec<Tok>, String> {
    let mut out = vec![];
    let mut rest = s.trim_start();
    while let Some(c) = rest.chars().next() {
        let used = if c.is_ascii_digit() || (c == '.' && rest[1..].starts_with(|d: char| d.is_ascii_digit())) {
            let mut end = rest.find(|c: char| !c.is_ascii_digit() && c != '.').unwrap_or(rest.len());
            if rest[end..].starts_with(['e', 'E']) {
                let from = end + 1 + usize::from(rest[end + 1..].starts_with(['-', '+']));
                end = rest[from..].find(|c: char| !c.is_ascii_digit()).map_or(rest.len(), |n| from + n);
            }
            out.push(Tok::Num(rest[..end].parse().map_err(|_| format!("{} isn't a number", &rest[..end]))?));
            end
        } else if c == '\'' || c == '"' {
            let (mut said, mut end, mut escaped) = (String::new(), None, false);
            for (i, d) in rest.char_indices().skip(1) {
                match d {
                    _ if escaped => {
                        said.push(match d {
                            'n' => '\n',
                            't' => '\t',
                            d => d,
                        });
                        escaped = false;
                    }
                    '\\' => escaped = true,
                    d if d == c => {
                        end = Some(i + 1);
                        break;
                    }
                    d => said.push(d),
                }
            }
            out.push(Tok::Str(said));
            end.ok_or("a string that never ends")?
        } else if c.is_alphabetic() || c == '_' || c == '$' {
            let end = rest.find(|c: char| !c.is_alphanumeric() && c != '_' && c != '$').unwrap_or(rest.len());
            out.push(Tok::Id(rest[..end].to_string()));
            end
        } else {
            let op = OPS.iter().find(|o| rest.starts_with(**o)).ok_or_else(|| format!("{c:?} in an expression"))?;
            out.push(Tok::Op(op));
            op.len()
        };
        rest = rest[used..].trim_start();
    }
    Ok(out)
}

struct Parser {
    toks: Vec<Tok>,
    at: usize,
    depth: usize,
}

/// How tightly each pair binds.
fn power(op: &str) -> Option<u8> {
    Some(match op {
        "||" => 1,
        "&&" => 2,
        "==" | "!=" | "===" | "!==" => 3,
        "<" | ">" | "<=" | ">=" => 4,
        "+" | "-" => 5,
        "*" | "/" | "%" => 6,
        _ => return None,
    })
}

impl Parser {
    fn eat(&mut self, op: &str) -> bool {
        let yes = matches!(self.toks.get(self.at), Some(Tok::Op(o)) if *o == op);
        self.at += usize::from(yes);
        yes
    }

    fn want(&mut self, op: &str) -> Result<(), String> {
        if self.eat(op) { Ok(()) } else { Err(format!("an expression without its {op:?}")) }
    }

    fn whole(&mut self) -> Result<Node, String> {
        self.depth += 1;
        if self.depth > DEEP {
            return Err("an expression nested too deep".into());
        }
        let test = self.pairs(0)?;
        let node = if self.eat("?") {
            let yes = self.whole()?;
            self.want(":")?;
            Node::If(Box::new(test), Box::new(yes), Box::new(self.whole()?))
        } else {
            test
        };
        self.depth -= 1;
        Ok(node)
    }

    fn pairs(&mut self, least: u8) -> Result<Node, String> {
        let mut a = self.one()?;
        while let Some(Tok::Op(op)) = self.toks.get(self.at).cloned()
            && let Some(p) = power(op).filter(|p| *p > least)
        {
            self.at += 1;
            a = Node::Two(op, Box::new(a), Box::new(self.pairs(p)?));
        }
        Ok(a)
    }

    fn list(&mut self, end: &str) -> Result<Vec<Node>, String> {
        let mut out = vec![];
        while !self.eat(end) {
            if !out.is_empty() {
                self.want(",")?;
            }
            out.push(self.whole()?);
        }
        Ok(out)
    }

    fn one(&mut self) -> Result<Node, String> {
        self.depth += 1;
        if self.depth > DEEP {
            return Err("an expression nested too deep".into());
        }
        for (op, of) in [("!", Node::Not as fn(Box<Node>) -> Node), ("-", Node::Minus), ("+", Node::Plus)] {
            if self.eat(op) {
                let n = of(Box::new(self.one()?));
                self.depth -= 1;
                return Ok(n);
            }
        }
        let tok = self.toks.get(self.at).cloned().ok_or("an expression that stops short")?;
        self.at += 1;
        let mut n = match tok {
            Tok::Num(n) => Node::Lit(num(n)),
            Tok::Str(s) => Node::Lit(Value::String(s)),
            Tok::Op("(") => {
                let n = self.whole()?;
                self.want(")")?;
                n
            }
            Tok::Op("[") => Node::List(self.list("]")?),
            Tok::Op(op) => return Err(format!("{op:?} out of place in an expression")),
            Tok::Id(id) => match id.as_str() {
                "true" => Node::Lit(true.into()),
                "false" => Node::Lit(false.into()),
                "null" | "undefined" => Node::Lit(Value::Null),
                "datum" => Node::Datum,
                "PI" => Node::Lit(num(std::f64::consts::PI)),
                "E" => Node::Lit(num(std::f64::consts::E)),
                _ if self.eat("(") => Node::Call(id, self.list(")")?),
                _ => Node::Name(id),
            },
        };
        loop {
            if self.eat(".") {
                let Some(Tok::Id(id)) = self.toks.get(self.at).cloned() else { return Err("a \".\" with no name after it".into()) };
                self.at += 1;
                n = Node::Of(Box::new(n), Box::new(Node::Lit(Value::String(id))));
            } else if self.eat("[") {
                let i = self.whole()?;
                self.want("]")?;
                n = Node::Of(Box::new(n), Box::new(i));
            } else {
                self.depth -= 1;
                return Ok(n);
            }
        }
    }
}

/// An expression, read once and asked of each row.
#[derive(Debug)]
pub struct Expr(Node);

impl Expr {
    pub fn read(source: &str) -> Result<Expr, String> {
        let mut p = Parser { toks: tokens(source)?, at: 0, depth: 0 };
        let n = p.whole()?;
        if p.at < p.toks.len() {
            return Err(format!("an expression I can't read: {source}"));
        }
        // what it can't do is known before any row is
        check(&n)?;
        Ok(Expr(n))
    }

    pub fn of(&self, datum: &Obj, zone: &TimeZone) -> Value {
        eval(&self.0, datum, zone)
    }

    pub fn test(&self, datum: &Obj, zone: &TimeZone) -> bool {
        let v = self.of(datum, zone);
        // an empty list is true in JavaScript, and in nothing of Jot's
        truthy(&v) || v.is_array()
    }
}

const FNS: &[&str] = &[
    "abs", "ceil", "floor", "round", "sqrt", "exp", "log", "sign", "sin", "cos", "tan", "atan", "atan2", "min", "max", "pow", "clamp", "isNaN", "isFinite", "isValid", "isNumber", "isString", "isDate", "isBoolean", "isDefined", "if",
    "toNumber", "toString", "toBoolean", "toDate", "length", "upper", "lower", "trim", "substring", "slice", "indexof", "replace", "split", "join", "pad", "format", "timeFormat", "datetime", "time", "year", "quarter", "month", "date",
    "day", "hours", "minutes", "seconds", "milliseconds", "inrange", "span",
];

fn check(n: &Node) -> Result<(), String> {
    match n {
        Node::Name(id) => Err(format!("an expression reads {id}, which isn't a field (datum.{id})")),
        Node::Call(id, args) => {
            if !FNS.contains(&id.as_str()) {
                return Err(format!("the function {id}() in an expression"));
            }
            args.iter().try_for_each(check)
        }
        Node::List(all) => all.iter().try_for_each(check),
        Node::Not(a) | Node::Minus(a) | Node::Plus(a) => check(a),
        Node::Of(a, b) | Node::Two(_, a, b) => check(a).and_then(|()| check(b)),
        Node::If(a, b, c) => check(a).and_then(|()| check(b)).and_then(|()| check(c)),
        Node::Lit(_) | Node::Datum => Ok(()),
    }
}

/// A value as JavaScript's arithmetic takes it: nothing is 0.
fn amount(v: &Value) -> f64 {
    match v {
        Value::Null => 0.,
        Value::String(s) if s.trim().is_empty() => 0.,
        v => number(v).unwrap_or(f64::NAN),
    }
}

fn alike(a: &Value, b: &Value, strict: bool) -> bool {
    match (a, b) {
        (Value::Number(a), Value::Number(b)) => a.as_f64() == b.as_f64(),
        (Value::String(_), Value::Number(_)) | (Value::Number(_), Value::String(_)) if !strict => amount(a) == amount(b),
        _ => a == b,
    }
}

fn eval(n: &Node, d: &Obj, zone: &TimeZone) -> Value {
    match n {
        Node::Lit(v) => v.clone(),
        Node::Datum => Value::Object(d.clone()),
        Node::Name(_) => Value::Null,
        Node::Of(a, b) => {
            let key = eval(b, d, zone);
            if matches!(**a, Node::Datum) {
                return lookup(d, &text(&key)).into_owned();
            }
            match eval(a, d, zone) {
                Value::Object(o) => lookup(&o, &text(&key)).into_owned(),
                Value::Array(a) if key == "length" => a.len().into(),
                Value::Array(a) => number(&key).and_then(|i| a.get(i as usize).cloned()).unwrap_or_default(),
                Value::String(s) if key == "length" => s.chars().count().into(),
                _ => Value::Null,
            }
        }
        Node::Not(a) => (!is(&eval(a, d, zone))).into(),
        Node::Minus(a) => num(-amount(&eval(a, d, zone))),
        Node::Plus(a) => num(amount(&eval(a, d, zone))),
        Node::If(a, b, c) => eval(if is(&eval(a, d, zone)) { b } else { c }, d, zone),
        Node::List(all) => all.iter().map(|n| eval(n, d, zone)).collect(),
        Node::Two(op, a, b) => {
            let a = eval(a, d, zone);
            match *op {
                "&&" => return if is(&a) { eval(b, d, zone) } else { a },
                "||" => return if is(&a) { a } else { eval(b, d, zone) },
                _ => {}
            }
            let b = eval(b, d, zone);
            let (x, y) = (amount(&a), amount(&b));
            match *op {
                "+" if a.is_string() || b.is_string() => format!("{}{}", shown(&a), shown(&b)).into(),
                "+" => num(x + y),
                "-" => num(x - y),
                "*" => num(x * y),
                "/" => num(x / y),
                "%" => num(x % y),
                "==" => alike(&a, &b, false).into(),
                "!=" => (!alike(&a, &b, false)).into(),
                "===" => alike(&a, &b, true).into(),
                "!==" => (!alike(&a, &b, true)).into(),
                op => {
                    let order = if let (Value::String(a), Value::String(b)) = (&a, &b) { Some(a.cmp(b)) } else { x.partial_cmp(&y) };
                    order.is_some_and(|o| match op {
                        "<" => o.is_lt(),
                        ">" => o.is_gt(),
                        "<=" => o.is_le(),
                        _ => o.is_ge(),
                    })
                    .into()
                }
            }
        }
        Node::Call(id, args) => {
            if id == "if" {
                let at = |i: usize| args.get(i).map_or(Value::Null, |n| eval(n, d, zone));
                return if is(&at(0)) { at(1) } else { at(2) };
            }
            let args: Vec<Value> = args.iter().map(|n| eval(n, d, zone)).collect();
            call(id, &args, zone)
        }
    }
}

fn is(v: &Value) -> bool {
    truthy(v) || v.is_array()
}

/// A value put in words by `+`.
fn shown(v: &Value) -> Cow<'_, str> {
    if v.is_null() { "null".into() } else { text(v) }
}

fn call(id: &str, args: &[Value], zone: &TimeZone) -> Value {
    static NULL: Value = Value::Null;
    let at = |i: usize| args.get(i).unwrap_or(&NULL);
    let n = |i: usize| amount(at(i));
    let s = |i: usize| text(at(i)).into_owned();
    let when = |i: usize| moment(at(i), zone).map(|t| t.to_zoned(zone.clone()));
    let part = |f: fn(&jiff::Zoned) -> i64| when(0).map_or(Value::Null, |z| f(&z).into());
    // from the end when it's less than nothing, as slice() counts
    let from_end = |i: usize, len: usize| args.get(i).map(amount).map(|n| if n < 0. { (len as f64 + n).max(0.) } else { n.min(len as f64) } as usize);
    match id {
        "abs" => num(n(0).abs()),
        "ceil" => num(n(0).ceil()),
        "floor" => num(n(0).floor()),
        "round" => num((n(0) + 0.5).floor()),
        "sqrt" => num(n(0).sqrt()),
        "exp" => num(n(0).exp()),
        "log" => num(n(0).ln()),
        "sign" => num(if n(0) == 0. { 0. } else { n(0).signum() }),
        "sin" => num(n(0).sin()),
        "cos" => num(n(0).cos()),
        "tan" => num(n(0).tan()),
        "atan" => num(n(0).atan()),
        "atan2" => num(n(0).atan2(n(1))),
        "min" => num(args.iter().map(amount).fold(f64::INFINITY, f64::min)),
        "max" => num(args.iter().map(amount).fold(f64::NEG_INFINITY, f64::max)),
        "pow" => num(n(0).powf(n(1))),
        "clamp" => num(n(0).max(n(1)).min(n(2))),
        "span" => at(0).as_array().and_then(|a| Some(num(number(a.last()?)? - number(a.first()?)?))).unwrap_or_default(),
        "inrange" => at(1).as_array().and_then(|r| Some((number(r.first()?)?, number(r.last()?)?))).is_some_and(|(a, b)| (a.min(b)..=a.max(b)).contains(&n(0))).into(),
        "isNaN" => (number(at(0)).is_none() && !at(0).is_null()).into(),
        "isFinite" | "isNumber" => at(0).is_number().into(),
        "isValid" | "isDefined" => (!at(0).is_null()).into(),
        "isString" => at(0).is_string().into(),
        "isBoolean" => at(0).is_boolean().into(),
        "isDate" => false.into(),
        "toNumber" => number(at(0)).map_or(Value::Null, num),
        "toString" => if at(0).is_null() { Value::Null } else { s(0).into() },
        "toBoolean" => is(at(0)).into(),
        "toDate" | "time" => moment(at(0), zone).map_or(Value::Null, |t| t.as_millisecond().into()),
        "length" => at(0).as_array().map_or_else(|| s(0).chars().count(), Vec::len).into(),
        "upper" => s(0).to_uppercase().into(),
        "lower" => s(0).to_lowercase().into(),
        "trim" => s(0).trim().into(),
        "slice" | "substring" => {
            if let Some(a) = at(0).as_array() {
                let (from, to) = (from_end(1, a.len()).unwrap_or(0), from_end(2, a.len()).unwrap_or(a.len()));
                return a.get(from..to).map(<[Value]>::to_vec).unwrap_or_default().into();
            }
            let c: Vec<char> = s(0).chars().collect();
            let (from, to) = (from_end(1, c.len()).unwrap_or(0), from_end(2, c.len()).unwrap_or(c.len()));
            c.get(from..to).unwrap_or_default().iter().collect::<String>().into()
        }
        "indexof" => match at(0) {
            Value::Array(a) => a.iter().position(|v| alike(v, at(1), true)).map_or(-1, |i| i as i64).into(),
            _ => s(0).find(&s(1)).map_or(-1, |i| s(0)[..i].chars().count() as i64).into(),
        },
        "replace" => s(0).replacen(&s(1), &s(2), 1).into(),
        "split" => s(0).split(&s(1)).map(Value::from).collect(),
        "join" => at(0).as_array().map_or(String::new(), |a| a.iter().map(text).collect::<Vec<_>>().join(&args.get(1).map_or(",".into(), text))).into(),
        "pad" => {
            let (s, long, with) = (s(0), n(1) as usize, s(2));
            let more = with.chars().next().unwrap_or(' ').to_string().repeat(long.min(100).saturating_sub(s.chars().count()));
            if text(at(3)) == "left" { more + &s } else { s + &more }.into()
        }
        "format" => number(at(0)).map_or(Value::Null, |v| words::number(v, &s(1)).unwrap_or_else(|| s(0)).into()),
        "timeFormat" => when(0).map_or(Value::Null, |z| words::time(&z, &s(1)).unwrap_or_default().into()),
        "datetime" => {
            if args.len() < 2 {
                return moment(at(0), zone).map_or(Value::Null, |t| t.as_millisecond().into());
            }
            let or = |i: usize, or: f64| if args.len() > i { n(i) } else { or };
            let made = civil::Date::new(n(0) as i16, 1, 1).ok().and_then(|d| {
                let span = jiff::Span::new().try_months(n(1) as i64).ok()?.try_days(or(2, 1.) as i64 - 1).ok()?;
                let at = d.checked_add(span).ok()?.at(0, 0, 0, 0).checked_add(jiff::Span::new().try_seconds((or(3, 0.) * 3600. + or(4, 0.) * 60. + or(5, 0.)) as i64).ok()?).ok()?;
                zone.to_ambiguous_timestamp(at).compatible().ok()
            });
            made.map_or(Value::Null, |t: Timestamp| t.as_millisecond().into())
        }
        "year" => part(|z| z.year().into()),
        "quarter" => part(|z| i64::from((z.month() - 1) / 3 + 1)),
        "month" => part(|z| i64::from(z.month()) - 1),
        "date" => part(|z| z.day().into()),
        "day" => part(|z| z.weekday().to_sunday_zero_offset().into()),
        "hours" => part(|z| z.hour().into()),
        "minutes" => part(|z| z.minute().into()),
        "seconds" => part(|z| z.second().into()),
        "milliseconds" => part(|z| z.millisecond().into()),
        _ => Value::Null,
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn answers_as_vega_does() {
        let row = json!({ "a": 3, "b": "4", "name": "Ann", "when": "2026-03-05T14:30:00", "deep": { "x": [1, 2] }, "none": null, "two words": 7 });
        let row = row.as_object().unwrap();
        for (source, want) in [
            ("datum.a + 1", json!(4)),
            ("datum.a + datum.b", json!("34")),
            ("datum.a * datum.b - 2 * 3", json!(6)),
            ("(datum.a - 1) / 4", json!(0.5)),
            ("datum['two words'] % 4", json!(3)),
            ("datum.deep.x[1]", json!(2)),
            ("datum.a > 2 && datum.name == 'Ann' ? 'yes' : \"no\"", json!("yes")),
            ("datum.a === 3 ? datum.a > 5 ? 1 : 2 : 3", json!(2)),
            ("!datum.none || false", json!(true)),
            ("datum.b == 4", json!(true)),
            ("datum.b === 4", json!(false)),
            ("round(2.5) + floor(-1.5) + 1e2", json!(101)),
            ("-datum.a", json!(-3)),
            ("year(datum.when) * 100 + month(datum.when) + 1", json!(202_603)),
            ("timeFormat(datum.when, '%b %-d')", json!("Mar 5")),
            ("format(1234.5, ',.0f')", json!("1,235")),
            ("indexof(['x', 'y'], 'y')", json!(1)),
            ("slice(datum.name, -2)", json!("nn")),
            ("isValid(datum.none)", json!(false)),
            ("datetime(2026, 2, 5) < toDate(datum.when)", json!(true)),
            ("1 / 0", Value::Null),
        ] {
            assert_eq!(Expr::read(source).unwrap().of(row, &TimeZone::UTC), want, "{source}");
        }
        for (source, says) in [("datum.", "no name after"), ("a + 1", "reads a"), ("regexp('x')", "regexp()"), ("(1", "\")\""), ("1 2", "can't read"), ("datum.a @", "'@'"), ("'x", "never ends"), ("", "stops short"), (&"(".repeat(9999), "too deep"), (&"!".repeat(9999), "too deep")] {
            let e = Expr::read(source).unwrap_err();
            assert!(e.contains(says), "{e}");
        }
    }
}
