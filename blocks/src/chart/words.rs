//! D3's formats (`$,.2f`, `%b %d`), in words and as Jot's own.

use jiff::Zoned;
use jot_runtime::format::grouped;

/// A figure's format, taken apart: `[symbol][,][.precision][~][type]`, its fill, width and sign left out.
struct Spec {
    dollar: bool,
    comma: bool,
    places: Option<usize>,
    kind: char,
}

fn parts(f: &str) -> Option<Spec> {
    let mut s = f.trim();
    // a fill and which side it's on
    let mut c = s.chars();
    if let (Some(a), Some(b)) = (c.next(), c.next())
        && "<>=^".contains(b)
    {
        s = &s[a.len_utf8() + 1..];
    }
    s = s.trim_start_matches(['<', '>', '=', '^']).trim_start_matches(['+', '-', '(', ' ']);
    let dollar = s.starts_with('$');
    s = s.trim_start_matches(['$', '#']).trim_start_matches(|c: char| c.is_ascii_digit());
    let comma = s.starts_with(',');
    s = s.trim_start_matches(',');
    let mut places = None;
    if let Some(rest) = s.strip_prefix('.') {
        let end = rest.find(|c: char| !c.is_ascii_digit()).unwrap_or(rest.len());
        places = Some(rest[..end].parse::<usize>().ok()?.min(9));
        s = &rest[end..];
    }
    s = s.trim_start_matches('~');
    let mut c = s.chars();
    let kind = c.next().unwrap_or(' ');
    (c.next().is_none() && " defgprsn%".contains(kind)).then_some(Spec { dollar, comma, places, kind })
}

/// A figure in a D3 format; none when it isn't one.
pub fn number(n: f64, f: &str) -> Option<String> {
    let s = parts(f)?;
    let commas = |t: String| if s.comma || s.kind == 'n' { t } else { t.replace(',', "") };
    let said = match s.kind {
        '%' | 'p' => format!("{}%", commas(grouped(n * 100., s.places.unwrap_or(0), s.places.unwrap_or(0)))),
        's' => jot_runtime::format::format(&jot_runtime::value::num(n), "compact", &jiff::tz::TimeZone::UTC),
        'd' => commas(grouped(n, 0, 0)),
        'e' | 'f' => commas(grouped(n, s.places.unwrap_or(6), s.places.unwrap_or(6))),
        _ => commas(grouped(n, 0, 6)),
    };
    Some(if !s.dollar {
        said
    } else if let Some(rest) = said.strip_prefix('-') {
        format!("-${rest}")
    } else {
        format!("${said}")
    })
}

/// A D3 format as a chart's figures take one: what goes before each, and Jot's format.
pub fn jots(f: &str) -> Option<(&'static str, String)> {
    let s = parts(f)?;
    let before = if s.dollar { "$" } else { "" };
    Some(match (s.kind, s.places) {
        ('%' | 'p', _) => (before, "pct".into()),
        ('s', _) => (before, "compact".into()),
        ('d', _) => (before, "int".into()),
        ('f', Some(2)) if s.dollar => ("", "usd".into()),
        ('f' | 'e', p) => (before, p.map_or(String::new(), |p| p.to_string())),
        _ => (before, String::new()),
    })
}

/// A moment in a D3 time format; none when it isn't one.
pub fn time(z: &Zoned, f: &str) -> Option<String> {
    let f = f.replace("%q", &((z.month() - 1) / 3 + 1).to_string()).replace("%L", &format!("{:03}", z.millisecond()));
    jiff::fmt::strtime::format(f, z).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn figures_as_d3_writes_them() {
        for (n, f, want) in [(1234.5, "$,.2f", "$1,234.50"), (0.256, ".0%", "26%"), (0.256, ".1%", "25.6%"), (1234., "d", "1234"), (1500., "~s", "1.5K"), (-3., "$,.0f", "-$3"), (12.5, "", "12.5"), (2., "+.1f", "2.0"), (7., "02d", "7")] {
            assert_eq!(number(n, f).as_deref(), Some(want), "{f}");
        }
        assert_eq!(number(1., "%b"), None);
        assert_eq!(jots("$,.0f"), Some(("$", "0".into())));
        assert_eq!(jots("$,.2f"), Some(("", "usd".into())));
        assert_eq!(jots(".1%"), Some(("", "pct".into())));
        assert_eq!(jots("$d"), Some(("$", "int".into())));
        assert_eq!(jots("$~s"), Some(("$", "compact".into())));
        assert_eq!(jots("%Y"), None);
    }
}
