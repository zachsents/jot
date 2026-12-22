//! Value formats (`fmt:`), worded as `src/lang/format.ts` words them: "usd", "pct", "int", "2",
//! "compact", "short", "mmss", "date", "time", "count", "plural:thread", a currency code. One that
//! doesn't fit the value leaves it as `plain` shows it.

use jiff::Timestamp;
use jiff::civil::{Date, DateTime};
use jiff::tz::TimeZone;
use serde_json::Value;

use crate::value::{number, text};

/// A value with no format: a figure short enough to read, a flag as on or off, nothing as a dash.
pub fn plain(v: &Value) -> String {
    match v {
        Value::Null => "–".into(),
        Value::Bool(b) => if *b { "on" } else { "off" }.into(),
        Value::Number(_) => match number(v) {
            Some(n) => grouped(n, 0, if n.abs() < 10. { 2 } else if n.abs() < 1000. { 1 } else { 0 }),
            None => "–".into(),
        },
        _ => text(v).into_owned(),
    }
}

/// The digits of a figure, the shortest that say it: `("-", "1234", "5678")`.
fn digits(n: f64) -> (bool, String, String) {
    let s = format!("{}", n.abs());
    let (whole, part) = s.split_once('.').unwrap_or((&s, ""));
    (n < 0., whole.to_string(), part.to_string())
}

/// Rounded half away from nothing at `most` places, at least `least` shown, thousands apart.
pub fn grouped(n: f64, least: usize, most: usize) -> String {
    if !n.is_finite() {
        return "–".into();
    }
    let (minus, whole, part) = round(digits(n), least, most);
    let mut out = String::new();
    for (i, c) in whole.chars().enumerate() {
        if i > 0 && (whole.len() - i) % 3 == 0 {
            out.push(',');
        }
        out.push(c);
    }
    if !part.is_empty() {
        out.push('.');
        out.push_str(&part);
    }
    let none = out.chars().all(|c| !c.is_ascii_digit() || c == '0');
    if minus && !none { format!("-{out}") } else if minus { format!("-{out}").replacen("-0", "0", 1) } else { out }
}

fn round((minus, whole, mut part): (bool, String, String), least: usize, most: usize) -> (bool, String, String) {
    let mut whole: Vec<u8> = whole.bytes().map(|b| b - b'0').collect();
    let mut frac: Vec<u8> = part.bytes().map(|b| b - b'0').collect();
    if frac.len() > most {
        let up = frac[most] >= 5;
        frac.truncate(most);
        if up {
            let mut carry = true;
            for d in frac.iter_mut().rev().chain(whole.iter_mut().rev()) {
                if *d == 9 {
                    *d = 0;
                } else {
                    *d += 1;
                    carry = false;
                    break;
                }
            }
            if carry {
                whole.insert(0, 1);
            }
        }
    }
    while frac.len() > least && frac.last() == Some(&0) {
        frac.pop();
    }
    while frac.len() < least {
        frac.push(0);
    }
    let words = |d: Vec<u8>| d.into_iter().map(|d| char::from(b'0' + d)).collect::<String>();
    part = words(frac);
    (minus, words(whole), part)
}

/// Seconds as a clock: "4:05", past an hour "1:04:05".
pub fn clock(seconds: f64) -> String {
    let t = seconds.abs().round() as u64;
    let (h, m, s) = (t / 3600, t % 3600 / 60, t % 60);
    let minus = if seconds < 0. && t > 0 { "-" } else { "" };
    if h > 0 { format!("{minus}{h}:{m:02}:{s:02}") } else { format!("{minus}{m}:{s:02}") }
}

/// One value in one format; none, or an empty one, as `plain` shows it (words as they are).
pub fn format(v: &Value, spec: &str, zone: &TimeZone) -> String {
    let spec = spec.trim();
    let f = spec.to_ascii_lowercase();
    let or_plain = || if let Value::String(s) = v { s.clone() } else { plain(v) };
    if f.is_empty() {
        return or_plain();
    }
    let n = number(v).filter(|_| !v.is_boolean());
    if f == "count" || f.starts_with("plural:") {
        let Some(c) = v.as_array().map(|a| a.len() as f64).or(n) else { return or_plain() };
        let figure = grouped(c, 0, 0);
        if f == "count" {
            return figure;
        }
        let word = &spec["plural:".len()..];
        let (one, many) = word.split_once('/').map_or_else(|| (word.to_string(), format!("{word}s")), |(a, b)| (a.to_string(), b.to_string()));
        return format!("{figure} {}", if c == 1. { one } else { many });
    }
    match f.as_str() {
        "date" => return date(v, zone).unwrap_or_else(or_plain),
        "time" => return time(v, zone).unwrap_or_else(or_plain),
        _ => {}
    }
    let Some(n) = n else { return or_plain() };
    match f.as_str() {
        "int" => grouped(n, 0, 0),
        "pct" => {
            let (minus, whole, part) = digits(n);
            // Two places over, in the digits themselves.
            let padded = format!("{part:0<2}");
            let all = format!("{whole}{}", &padded[..2]);
            let whole = all.trim_start_matches('0');
            let value = format!("{}{}.{}", if minus { "-" } else { "" }, if whole.is_empty() { "0" } else { whole }, if padded.len() > 2 { &padded[2..] } else { "0" });
            format!("{}%", grouped(value.parse().unwrap_or(n * 100.), 0, usize::from(n.abs() < 0.1 && n != 0.)))
        }
        "compact" => compact(n),
        "short" => if n.abs() < 10. { grouped_fixed(n) } else { grouped(n, 0, 0) },
        "mmss" => clock(n),
        d if d.len() == 1 && d.as_bytes()[0].is_ascii_digit() => {
            let places = usize::from(d.as_bytes()[0] - b'0');
            grouped(n, places, places)
        }
        code if code.len() == 3 && code.bytes().all(|b| b.is_ascii_lowercase()) => money(n, code),
        _ => plain(v),
    }
}

/// One decimal, always.
fn grouped_fixed(n: f64) -> String {
    grouped(n, 1, 1)
}

fn compact(n: f64) -> String {
    let steps = [(1e12, "T"), (1e9, "B"), (1e6, "M"), (1e3, "K")];
    for (i, (size, unit)) in steps.iter().enumerate() {
        if n.abs() >= *size {
            let shown = grouped(n / size, 0, 1);
            // 999,950 rounds up to the next unit.
            if shown.trim_start_matches('-') == "1,000" && i > 0 {
                return format!("{}1{}", if n < 0. { "-" } else { "" }, steps[i - 1].1);
            }
            return format!("{shown}{unit}");
        }
    }
    let shown = grouped(n, 0, 1);
    if shown.trim_start_matches('-') == "1,000" { shown.replace("1,000", "1K") } else { shown }
}

fn money(n: f64, code: &str) -> String {
    let (sign, places) = match code {
        "usd" => ("$", 2),
        "eur" => ("€", 2),
        "gbp" => ("£", 2),
        "jpy" => ("¥", 0),
        "krw" => ("₩", 0),
        "vnd" => ("₫", 0),
        "inr" => ("₹", 2),
        "cny" => ("CN¥", 2),
        "cad" => ("CA$", 2),
        "aud" => ("A$", 2),
        "nzd" => ("NZ$", 2),
        "mxn" => ("MX$", 2),
        "brl" => ("R$", 2),
        "hkd" => ("HK$", 2),
        "twd" => ("NT$", 2),
        "ils" => ("₪", 2),
        "php" => ("₱", 2),
        "clp" | "isk" | "ugx" | "xaf" | "xof" | "pyg" | "rwf" => ("", 0),
        _ => ("", 2),
    };
    let places = if n.fract() == 0. { 0 } else { places };
    let figure = grouped(n.abs(), places, places);
    let minus = if n < 0. && figure.chars().any(|c| c.is_ascii_digit() && c != '0') { "-" } else { "" };
    if sign.is_empty() { format!("{minus}{}\u{a0}{figure}", code.to_uppercase()) } else { format!("{minus}{sign}{figure}") }
}

const MONTHS: [&str; 12] = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

fn day(d: Date) -> String {
    format!("{} {}, {}", &MONTHS[usize::from(d.month() as u8 - 1)][..3], d.day(), d.year())
}

/// A moment, however it's written: ms since 1970, an ISO date-time (its own offset, else the person's
/// time), or a bare day.
pub fn moment(v: &Value, zone: &TimeZone) -> Option<Timestamp> {
    if let Some(n) = v.as_f64().or_else(|| v.as_str().and_then(|s| s.trim().parse().ok())) {
        return (n.abs() > 1e9).then(|| Timestamp::from_millisecond(n as i64).ok()).flatten();
    }
    let s = v.as_str()?.trim();
    if let Ok(t) = s.parse::<Timestamp>() {
        return Some(t);
    }
    if let Ok(t) = s.replacen(' ', "T", 1).parse::<Timestamp>() {
        return Some(t);
    }
    let civil: DateTime = s.parse().ok().or_else(|| s.parse::<Date>().ok().map(|d| d.at(0, 0, 0, 0)))?;
    zone.to_ambiguous_timestamp(civil).compatible().ok()
}

fn bare_day(s: &str) -> Option<Date> {
    (s.len() == 10).then(|| s.parse().ok()).flatten()
}

fn date(v: &Value, zone: &TimeZone) -> Option<String> {
    if let Some(n) = number(v) {
        // A day of the year: "June 21".
        if (1. ..=366.).contains(&n) {
            let d = Date::constant(2026, 1, 1).checked_add(jiff::Span::new().days(n.round() as i64 - 1)).ok()?;
            return Some(format!("{} {}", MONTHS[usize::from(d.month() as u8 - 1)], d.day()));
        }
        return moment(v, zone).map(|t| day(t.to_zoned(zone.clone()).date()));
    }
    let s = v.as_str()?.trim();
    if let Some(d) = bare_day(s) {
        return Some(day(d));
    }
    moment(v, zone).map(|t| day(t.to_zoned(zone.clone()).date()))
}

fn hour(h: i64, m: i64, always: bool) -> String {
    let (h12, half) = (if h % 12 == 0 { 12 } else { h % 12 }, if h < 12 { "AM" } else { "PM" });
    if m == 0 && !always { format!("{h12} {half}") } else { format!("{h12}:{m:02} {half}") }
}

fn time(v: &Value, zone: &TimeZone) -> Option<String> {
    let clocked = v.as_str().and_then(|s| {
        let (h, m) = s.trim().split_once(':')?;
        let (h, m): (f64, f64) = (h.parse().ok()?, (m.len() == 2).then(|| m.parse().ok()).flatten()?);
        Some(h + m / 60.)
    });
    if let Some(hours) = clocked.or_else(|| number(v).filter(|n| n.abs() <= 48.)) {
        let mins = (hours.rem_euclid(24.) * 60.).round() as i64 % 1440;
        return Some(hour(mins / 60, mins % 60, false));
    }
    if v.as_str().is_some_and(|s| bare_day(s.trim()).is_some()) {
        return None;
    }
    let z = moment(v, zone)?.to_zoned(zone.clone());
    Some(hour(i64::from(z.hour()), i64::from(z.minute()), true))
}

/// `fmt:usd` is one format for every value; `fmt:int,mmss` one for each value in turn (`_` or nothing
/// skips one).
pub fn formats(spec: &str) -> Vec<String> {
    if spec.is_empty() { vec![] } else { spec.split([',', '|']).map(|s| s.trim().to_string()).collect() }
}

/// The format for the i-th value of a text.
pub fn format_at(formats: &[String], i: usize) -> &str {
    let f = if formats.len() == 1 { formats.first() } else { formats.get(i) };
    f.map(String::as_str).filter(|f| *f != "_").unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn f(v: Value, spec: &str) -> String {
        format(&v, spec, &TimeZone::get("America/Los_Angeles").unwrap())
    }

    #[test]
    fn as_the_web_words_them() {
        for (v, spec, is) in [
            (json!(1234.5), "usd", "$1,234.50"),
            (json!(20), "usd", "$20"),
            (json!(-5), "usd", "-$5"),
            (json!(0.42), "pct", "42%"),
            (json!(0.034), "pct", "3.4%"),
            (json!(1.5), "pct", "150%"),
            (json!(1234.567), "int", "1,235"),
            (json!(1234.567), "2", "1,234.57"),
            (json!(3), "2", "3.00"),
            (json!(12400), "compact", "12.4K"),
            (json!(999_999), "compact", "1M"),
            (json!(950), "compact", "950"),
            (json!(1540), "mmss", "25:40"),
            (json!(3725), "mmss", "1:02:05"),
            (json!(-90), "mmss", "-1:30"),
            (json!("2026-06-21"), "date", "Jun 21, 2026"),
            (json!(172), "date", "June 21"),
            (json!("2026-06-21T06:30:00Z"), "date", "Jun 20, 2026"),
            (json!(18.5), "time", "6:30 PM"),
            (json!(18), "time", "6 PM"),
            (json!("18:30"), "time", "6:30 PM"),
            (json!("2026-06-21T18:00:00Z"), "time", "11:00 AM"),
            (json!("2026-01-21T18:00:00Z"), "time", "10:00 AM"),
            (json!("2026-06-21T18:00:00"), "time", "6:00 PM"),
            (json!(9.99), "eur", "€9.99"),
            (json!(4.24), "short", "4.2"),
            (json!(24.9), "short", "25"),
            (json!([1, 2, 3]), "count", "3"),
            (json!(1), "plural:thread", "1 thread"),
            (json!(3), "plural:thread", "3 threads"),
            (json!(2), "plural:child/children", "2 children"),
            (json!("soon"), "usd", "soon"),
            (json!(null), "usd", "–"),
        ] {
            assert_eq!(f(v.clone(), spec), is, "{v} as {spec}");
        }
    }

    #[test]
    fn without_a_format() {
        for (v, is) in [(json!(3.21159), "3.21"), (json!(31.4159), "31.4"), (json!(31415.9), "31,416"), (json!(true), "on"), (json!(null), "–"), (json!("a"), "a"), (json!(-0.001), "0"), (json!(1.005), "1.01")] {
            assert_eq!(plain(&v), is, "{v}");
        }
    }
}
