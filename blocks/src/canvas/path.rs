//! SVG path data (`M0 0 L10 0 A5 5 0 0 1 20 0 Z`), read whole or refused with where it goes wrong, in the
//! web's words. And outlines, as the steps a host fills.

use std::sync::Arc;

use kurbo::{Affine, Arc as Curve, BezPath, PathEl, Point, SvgArc, Vec2};

struct Reader<'a> {
    d: &'a str,
    i: usize,
}

impl Reader<'_> {
    fn byte(&self) -> Option<u8> {
        self.d.as_bytes().get(self.i).copied()
    }

    fn space(&mut self) {
        while matches!(self.byte(), Some(b' ' | b'\t' | b'\n' | b'\r' | 0x0c)) {
            self.i += 1;
        }
    }

    /// Spaces with a comma among them, or not.
    fn comma(&mut self) -> bool {
        self.space();
        let is = self.byte() == Some(b',');
        if is {
            self.i += 1;
            self.space();
        }
        is
    }

    fn here(&self) -> String {
        if self.i >= self.d.len() { "the end".into() } else { format!("\"{}\"", self.d[self.i..].chars().take(12).collect::<String>()) }
    }

    fn number(&mut self) -> Option<f64> {
        let b = self.d.as_bytes();
        let digits = |mut i: usize| {
            while b.get(i).is_some_and(u8::is_ascii_digit) {
                i += 1;
            }
            i
        };
        let from = self.i + usize::from(matches!(self.byte(), Some(b'+' | b'-')));
        let mut end = digits(from);
        let whole = end > from;
        if b.get(end) == Some(&b'.') && (whole || b.get(end + 1).is_some_and(u8::is_ascii_digit)) {
            end = digits(end + 1);
        } else if !whole {
            return None;
        }
        if matches!(b.get(end), Some(b'e' | b'E')) {
            let e = end + 1 + usize::from(matches!(b.get(end + 1), Some(b'+' | b'-')));
            if digits(e) > e {
                end = digits(e);
            }
        }
        let n = self.d[self.i..end].parse().ok()?;
        self.i = end;
        Some(n)
    }
}

/// Path data as a path, or what's wrong with it.
pub fn svg(d: &str) -> Result<BezPath, String> {
    if d.len() > 1_000_000 {
        return Err("the path is over a million characters".into());
    }
    let mut r = Reader { d, i: 0 };
    let mut p = BezPath::new();
    // the point it's at, where this piece began, and the last curve's handle (for S and T)
    let (mut at, mut from) = (Point::ZERO, Point::ZERO);
    let (mut cubic, mut quad): (Option<Point>, Option<Point>) = (None, None);
    r.space();
    if r.i >= d.len() {
        return Err("the path is empty".into());
    }
    if !matches!(r.byte(), Some(b'M' | b'm')) {
        return Err(format!("a path starts with M (it starts with {})", r.here()));
    }
    // a piece is closed: what comes next, but a move, starts another where it began
    let mut closed = false;
    loop {
        r.space();
        let Some(c) = r.byte() else { return Ok(p) };
        let k = match c.to_ascii_lowercase() {
            b'm' | b'l' | b't' => 2,
            b'h' | b'v' => 1,
            b'c' => 6,
            b's' | b'q' => 4,
            b'a' => 7,
            b'z' => 0,
            _ => return Err(format!("expected a command (M L H V C S Q T A Z) at {}", r.here())),
        };
        let name = c as char;
        r.i += 1;
        if k == 0 {
            p.close_path();
            (at, cubic, quad, closed) = (from, None, None, true);
            continue;
        }
        r.space();
        let relative = c.is_ascii_lowercase();
        for group in 0.. {
            let mut v = [0f64; 7];
            for (j, n) in v.iter_mut().enumerate().take(k) {
                if j > 0 {
                    r.comma();
                }
                if k == 7 && (j == 3 || j == 4) {
                    *n = match r.byte() {
                        Some(b'0') => 0.,
                        Some(b'1') => 1.,
                        _ => return Err(format!("{name}'s {} flag must be 0 or 1, at {}", if j == 3 { "large-arc" } else { "sweep" }, r.here())),
                    };
                    r.i += 1;
                    continue;
                }
                let Some(x) = r.number() else {
                    let (s, per) = (if k > 1 { "s" } else { "" }, if group > 0 { " per repeat" } else { "" });
                    return Err(format!("{name} takes {k} number{s}{per}: expected a number at {}", r.here()));
                };
                *n = x;
            }
            let o = if relative { at.to_vec2() } else { Vec2::ZERO };
            let pt = |i: usize| Point::new(v[i], v[i + 1]) + o;
            let lower = c.to_ascii_lowercase();
            if closed && lower != b'm' {
                p.move_to(from);
            }
            closed = false;
            let (mut c2, mut q2) = (None, None);
            match lower {
                b'm' if group == 0 => {
                    at = pt(0);
                    from = at;
                    p.move_to(at);
                }
                b'm' | b'l' => {
                    at = pt(0);
                    p.line_to(at);
                }
                b'h' => {
                    at.x = v[0] + o.x;
                    p.line_to(at);
                }
                b'v' => {
                    at.y = v[0] + o.y;
                    p.line_to(at);
                }
                b'c' | b's' => {
                    let (a, b, end) = if lower == b'c' { (pt(0), pt(2), pt(4)) } else { (cubic.map_or(at, |c| at + (at - c)), pt(0), pt(2)) };
                    p.curve_to(a, b, end);
                    c2 = Some(b);
                    at = end;
                }
                b'q' | b't' => {
                    let (a, end) = if lower == b'q' { (pt(0), pt(2)) } else { (quad.map_or(at, |c| at + (at - c)), pt(0)) };
                    p.quad_to(a, end);
                    q2 = Some(a);
                    at = end;
                }
                _ => {
                    let end = pt(5);
                    let arc = SvgArc { from: at, to: end, radii: Vec2::new(v[0].abs(), v[1].abs()), x_rotation: v[2].to_radians(), large_arc: v[3] == 1., sweep: v[4] == 1. };
                    match Curve::from_svg_arc(&arc) {
                        Some(a) => a.to_cubic_beziers(1e-3f64.max(a.radii.length() * 1e-4), |a, b, c| p.curve_to(a, b, c)),
                        None => p.line_to(end),
                    }
                    at = end;
                }
            }
            (cubic, quad) = (c2, q2);
            // the same command again (implicit repeat) if a number follows
            let back = r.i;
            let comma = r.comma();
            if matches!(r.byte(), Some(b'0'..=b'9' | b'-' | b'+' | b'.')) {
                continue;
            }
            if comma {
                return Err(format!("a stray comma before {}", r.here()));
            }
            r.i = back;
            break;
        }
    }
}

/// A path through a matrix, as steps: 0 x y moves, 1 x y a line, 2 x1 y1 x2 y2 x y a curve, 3 closes. To a
/// thousandth of a point, so it's short when written out. None when it has nothing to fill, or runs off to
/// infinity.
pub fn steps(path: &BezPath, m: Affine) -> Option<Arc<[f32]>> {
    let mut d: Vec<f32> = Vec::with_capacity(path.elements().len() * 5);
    let (mut at, mut from) = (Point::ZERO, Point::ZERO);
    // a move waits until something is drawn from it
    let mut pending = None;
    let put = |d: &mut Vec<f32>, step: f32, pts: &[Point]| {
        d.push(step);
        d.extend(pts.iter().flat_map(|p| [p.x, p.y]).map(|v| ((v * 1000.).round() / 1000.) as f32));
    };
    for el in path.elements() {
        let el = m * *el;
        if let PathEl::MoveTo(p) = el {
            (at, from, pending) = (p, p, Some(p));
            continue;
        }
        if let Some(p) = pending.take() {
            put(&mut d, 0., &[p]);
        }
        match el {
            PathEl::MoveTo(_) => {}
            PathEl::LineTo(p) => {
                put(&mut d, 1., &[p]);
                at = p;
            }
            PathEl::QuadTo(a, p) => {
                put(&mut d, 2., &[at + (a - at) * (2. / 3.), p + (a - p) * (2. / 3.), p]);
                at = p;
            }
            PathEl::CurveTo(a, b, p) => {
                put(&mut d, 2., &[a, b, p]);
                at = p;
            }
            PathEl::ClosePath => {
                d.push(3.);
                at = from;
                pending = Some(from);
            }
        }
    }
    (!d.is_empty() && d.iter().all(|v| v.is_finite())).then(|| d.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use kurbo::Shape;

    #[test]
    fn says_what_is_wrong() {
        for (d, want) in [
            ("", "the path is empty"),
            ("L1 2", "a path starts with M (it starts with \"L1 2\")"),
            ("M0 0 X", "expected a command (M L H V C S Q T A Z) at \"X\""),
            ("M0", "M takes 2 numbers: expected a number at the end"),
            ("M0 0 L1 2 3", "L takes 2 numbers per repeat: expected a number at the end"),
            ("M0 0 L1 2,", "a stray comma before the end"),
            ("M0 0 A5 5 0 2 1 9 9", "A's large-arc flag must be 0 or 1, at \"2 1 9 9\""),
            ("M0 0 H", "H takes 1 number: expected a number at the end"),
        ] {
            assert_eq!(svg(d).unwrap_err(), want, "{d}");
        }
    }

    #[test]
    fn reads_every_command() {
        let same = |a: &str, b: &str| {
            let (a, b) = (svg(a).unwrap(), svg(b).unwrap());
            assert_eq!(steps(&a, Affine::IDENTITY), steps(&b, Affine::IDENTITY));
        };
        same("M0 0H40V30H0Z", "M0,0 L40,0 40,30 0,30z");
        same("m5 5 10 0 0 10z m1 1 1 1", "M5 5L15 5L15 15ZM6 6L7 7");
        same("M0 0C1 2 3 4 5 6S9 9 9 12", "M0 0c1 2 3 4 5 6 2 2 4 3 4 6");
        same("M0 0Q5 5 10 0T20 0", "M0 0q5 5 10 0q5 -5 10 0");
        same("M1.5.5-1-2e1", "M1.5 0.5 L-1 -20");
        same("M0 0A5 5 0 0110 0", "M0 0 a5 5 0 0 1 10 0");
        same("M0 0A0 5 0 0 1 10 0", "M0 0L10 0");
        same("M0 0h4v4zh-4", "M0 0h4v4zM0 0h-4");
        let half = svg("M0 0A5 5 0 0 1 10 0").unwrap().bounding_box();
        assert!((half.y0 + 5.).abs() < 1e-2 && half.y1.abs() < 1e-2, "{half:?}");
    }
}
