//! Inline Markdown in a text's string: **strong**, *em*, ~~gone~~, ==lit==, `code`, [words](address), and
//! a list marker at its start. A mark that isn't closed is as written.

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Mark {
    pub strong: bool,
    pub em: bool,
    pub gone: bool,
    pub lit: bool,
    pub code: bool,
    pub href: Option<String>,
}

/// Words in one style.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Span {
    pub words: String,
    pub mark: Mark,
}

/// A text: its marker ("•", "1."), and its words.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Line {
    pub marker: Option<String>,
    pub spans: Vec<Span>,
}

pub fn line(s: &str, lists: bool) -> Line {
    let mut out = Line::default();
    let mut rest = s;
    if lists {
        let t = s.trim_start();
        if let Some(r) = t.strip_prefix("- ") {
            out.marker = Some("•".into());
            rest = r.trim_start_matches(' ');
        } else {
            let n = t.bytes().take_while(u8::is_ascii_digit).count();
            if (1..=3).contains(&n) && matches!(t.as_bytes().get(n), Some(b'.' | b')')) && t.as_bytes().get(n + 1) == Some(&b' ') {
                out.marker = Some(t[..=n].to_string());
                rest = t[n + 1..].trim_start_matches(' ');
            }
        }
    }
    spans(rest, &Mark::default(), &mut out.spans);
    out
}

/// The words alone (a screen reader's, a typeahead's).
pub fn words(s: &str) -> String {
    line(s, true).spans.iter().map(|s| s.words.as_str()).collect()
}

fn push(out: &mut Vec<Span>, buf: &mut String, mark: &Mark) {
    if buf.is_empty() {
        return;
    }
    let words = std::mem::take(buf);
    match out.last_mut() {
        Some(last) if last.mark == *mark => last.words.push_str(&words),
        _ => out.push(Span { words, mark: mark.clone() }),
    }
}

fn spans(s: &str, mark: &Mark, out: &mut Vec<Span>) {
    let c: Vec<char> = s.chars().collect();
    let of = |a: usize, b: usize| c[a..b].iter().collect::<String>();
    let mut buf = String::new();
    let mut i = 0;
    while i < c.len() {
        match c[i] {
            '`' => {
                if let Some(j) = (i + 1..c.len()).find(|j| c[*j] == '`').filter(|j| *j > i + 1) {
                    push(out, &mut buf, mark);
                    push(out, &mut of(i + 1, j), &Mark { code: true, ..mark.clone() });
                    i = j + 1;
                    continue;
                }
            }
            '[' => {
                if let Some((j, k)) = link(&c, i) {
                    push(out, &mut buf, mark);
                    let href = of(j + 2, k);
                    let inner = Mark { href: safe(&href), ..mark.clone() };
                    spans(&of(i + 1, j), &inner, out);
                    i = k + 1;
                    continue;
                }
            }
            '*' | '~' | '=' => {
                let twice = c.get(i + 1) == Some(&c[i]);
                let wide = match (c[i], twice) {
                    ('*', true) | ('~' | '=', true) => 2,
                    ('*', false) => 1,
                    _ => 0,
                };
                if wide > 0 && let Some(end) = closing(&c, i, wide) {
                    push(out, &mut buf, mark);
                    let mut inner = mark.clone();
                    match (c[i], wide) {
                        ('*', 2) => inner.strong = true,
                        ('*', _) => inner.em = true,
                        ('~', _) => inner.gone = true,
                        _ => inner.lit = true,
                    }
                    spans(&of(i + wide, end), &inner, out);
                    i = end + wide;
                    continue;
                }
            }
            _ => {}
        }
        buf.push(c[i]);
        i += 1;
    }
    push(out, &mut buf, mark);
}

/// `[words](address)` from `i`: where its words end, and its closing bracket.
fn link(c: &[char], i: usize) -> Option<(usize, usize)> {
    let j = (i + 1..c.len()).find(|j| c[*j] == ']').filter(|j| *j > i + 1 && c.get(j + 1) == Some(&'('))?;
    let k = (j + 2..c.len()).find(|k| c[*k] == ')' || c[*k].is_whitespace()).filter(|k| *k > j + 2 && c[*k] == ')')?;
    Some((j, k))
}

/// Where a mark opened at `i` closes: its words start and end with something, and a single `*` touches no
/// word outside it.
fn closing(c: &[char], i: usize, wide: usize) -> Option<usize> {
    let word = |k: Option<&char>| k.is_some_and(|c| c.is_alphanumeric() || *c == '_');
    let gap = |k: Option<&char>| k.is_none_or(|c| c.is_whitespace());
    let open = i + wide;
    if gap(c.get(open)) || (wide == 1 && ((i > 0 && word(c.get(i - 1))) || c[open] == '*')) {
        return None;
    }
    let mut j = open + 1;
    while j + wide <= c.len() {
        if c[j..j + wide].iter().all(|x| *x == c[i]) && !c[j - 1].is_whitespace() && !(wide == 1 && (c.get(j + 1) == Some(&'*') || word(c.get(j + 1)))) {
            return Some(j);
        }
        j += 1;
    }
    None
}

/// An address that's safe to follow: http(s), mailto, a path or an anchor.
pub fn safe(href: &str) -> Option<String> {
    let h = href.trim();
    let low = h.to_ascii_lowercase();
    let scheme = h.find(':').is_some_and(|i| i > 0 && h[..i].chars().all(|c| c.is_alphanumeric() || "+.-_".contains(c)));
    let ok = ["http:", "https:", "mailto:", "tel:"].iter().any(|s| low.starts_with(s)) || h.starts_with(['/', '#', '?']) || (!h.is_empty() && !scheme);
    ok.then(|| h.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(s: &str) -> Vec<(String, String)> {
        line(s, true)
            .spans
            .into_iter()
            .map(|s| {
                let m = s.mark;
                let marks: String = [(m.strong, 'b'), (m.em, 'i'), (m.gone, 's'), (m.lit, 'm'), (m.code, 'c'), (m.href.is_some(), 'a')].iter().filter(|(on, _)| *on).map(|(_, c)| *c).collect();
                (s.words, marks)
            })
            .collect()
    }

    fn is(s: &str, want: &[(&str, &str)]) {
        assert_eq!(said(s), want.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect::<Vec<_>>(), "{s}");
    }

    #[test]
    fn marks() {
        is("**A** b", &[("A", "b"), (" b", "")]);
        is("a *b* c", &[("a ", ""), ("b", "i"), (" c", "")]);
        is("**a *b* c**", &[("a ", "b"), ("b", "bi"), (" c", "b")]);
        is("~~x~~ ==y== `z*`", &[("x", "s"), (" ", ""), ("y", "m"), (" ", ""), ("z*", "c")]);
        is("[d](https://e.com) f", &[("d", "a"), (" f", "")]);
    }

    #[test]
    fn as_written() {
        for s in ["a == b", "3 * 4 * 5", "2*3*4", "**open", "a - b", "[x] y", "** a **"] {
            is(s, &[(s, "")]);
        }
    }

    #[test]
    fn markers() {
        assert_eq!(line("- a", true).marker.as_deref(), Some("•"));
        assert_eq!(line("12. a", true).marker.as_deref(), Some("12."));
        assert_eq!(line("- a", false).marker, None);
        assert_eq!(line("2026. a", true).marker, None);
        assert_eq!(words("- **a** b"), "a b");
    }

    #[test]
    fn addresses() {
        for (h, ok) in [("https://a.b", true), ("/x", true), ("page/two", true), ("javascript:alert(1)", false), ("data:text/html,x", false)] {
            assert_eq!(safe(h).is_some(), ok, "{h}");
        }
    }
}
