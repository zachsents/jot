//! Draws the cases `scripts/canvases.ts` made of the web's canvases, natively, and holds them against the
//! browser's pictures: `cargo run --release --example draw -- <folder> [the repository]`. Beside each case it writes
//! `<name>.native.png`, and says how many pixels are off by more than a little.
//!
//! Its words are in this machine's fonts, without kerning: on a Mac, the system's own.

use std::path::Path;

use jiff::tz::TimeZone;
use jot_blocks::Clock;
use jot_blocks::canvas::{Base, Canvas, Colors, Family, Frame, Ink, Op, Stops, TextAlign};
use serde_json::Value;
use tiny_skia::{Color, FillRule, GradientStop, LinearGradient, Paint, PathBuilder, Pixmap, Point, RadialGradient, Shader, SpreadMode, SweepGradient, Transform};

const SCALE: f32 = 2.;

fn main() {
    let dir = std::env::args().nth(1).expect("which folder?");
    let root = std::env::args().nth(2).unwrap_or_else(|| "..".into());
    let mut cases: Vec<_> = std::fs::read_dir(&dir).unwrap().map(|e| e.unwrap().path()).filter(|p| p.extension().is_some_and(|e| e == "json")).collect();
    cases.sort();
    let fonts = Fonts::load();
    for file in cases {
        let case: Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
        let name = case["name"].as_str().unwrap();
        let n = |k: &str| case[k].as_f64().unwrap();
        let (w, h, now) = (n("w") as f32, n("h") as f32, std::env::var("NOW").ok().and_then(|n| n.parse().ok()).unwrap_or(n("now")));
        let colors: Colors = serde_json::from_value(case["colors"].clone()).unwrap();
        let clock = Clock::at(now, TimeZone::fixed(jiff::tz::Offset::from_seconds(n("zone") as i32 * -60).unwrap()));
        let (mut c, mut said) = Canvas::start(case["script"].as_str().unwrap(), &case["state"], colors, clock, w, h);
        let mut d = Default::default();
        // a few seconds in, as the browser's was
        for i in 0..60 {
            let (next, out) = c.frame(&Frame { t: f64::from(i) / 20., w, h, scale: SCALE });
            d = next;
            said.extend(out);
        }
        for s in said {
            println!("{name}: {s:?}");
        }
        let ground = if case["dark"].as_bool().unwrap() { Color::BLACK } else { Color::WHITE };
        let web = Pixmap::load_png(Path::new(&dir).join(format!("{name}.web.png"))).unwrap();
        let mut p = Pixmap::new(web.width(), web.height()).unwrap();
        p.fill(ground);
        d.ops.iter().for_each(|op| paint(&mut p, op, &fonts));
        p.save_png(Path::new(&dir).join(format!("{name}.native.png"))).unwrap();
        let (off, mean) = apart(&p, &web, (0, 0));
        let mut line = format!("{name:32} {:4} ops, {:6} numbers: {off:5.2}% of pixels off by over 24, {mean:.2} on average", d.ops.len(), d.ops.iter().map(|o| if let Op::Fill { d, .. } = o { d.len() } else { 0 }).sum::<usize>());
        if let Some(shot) = case["shot"]["file"].as_str() {
            // the committed picture has 12 points of page around the widget
            let shot = Pixmap::load_png(Path::new(&root).join(shot)).unwrap();
            let at = |k: &str| ((case["shot"][k].as_f64().unwrap() + 12.) * f64::from(SCALE)).round() as u32;
            let (off, mean) = apart(&p, &shot, (at("x"), at("y")));
            line += &format!("; from the committed one {off:.2}%, {mean:.2}");
        }
        println!("{line}");
    }
}

/// How many pixels in a hundred differ by over 24 of 255, and the mean difference: at the best of a pixel
/// either way, since a page rounds where its canvas falls.
fn apart(a: &Pixmap, b: &Pixmap, (x0, y0): (u32, u32)) -> (f64, f64) {
    let (x0, y0) = (x0 as i64, y0 as i64);
    let shifts = [(0, 0), (0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)];
    shifts.iter().map(|(dx, dy)| shifted(a, b, x0 + dx, y0 + dy)).min_by(|a, b| a.0.total_cmp(&b.0)).unwrap()
}

fn shifted(a: &Pixmap, b: &Pixmap, x0: i64, y0: i64) -> (f64, f64) {
    let (mut off, mut sum, mut n) = (0u64, 0u64, 0u64);
    for y in 0..a.height() {
        for x in 0..a.width() {
            let at = (i64::from(x) + x0, i64::from(y) + y0);
            let (Some(p), Ok(qx), Ok(qy)) = (a.pixel(x, y), at.0.try_into(), at.1.try_into()) else { continue };
            let Some(q) = b.pixel(qx, qy) else { continue };
            let d = [p.red().abs_diff(q.red()), p.green().abs_diff(q.green()), p.blue().abs_diff(q.blue())].into_iter().max().unwrap();
            off += u64::from(d > 24);
            sum += u64::from(d);
            n += 1;
        }
    }
    (off as f64 * 100. / n as f64, sum as f64 / n as f64)
}

fn color(hex: &str, alpha: f32) -> Color {
    let at = |i: usize| hex.get(i..i + 2).map_or(255, |h| u8::from_str_radix(h, 16).unwrap());
    let mut c = Color::from_rgba8(at(1), at(3), at(5), at(7));
    c.apply_opacity(alpha);
    c
}

fn transform(m: &[f32; 6]) -> Transform {
    Transform::from_row(m[0], m[1], m[2], m[3], m[4], m[5])
}

fn shader(ink: &Ink, alpha: f32) -> Option<Shader<'static>> {
    let all = |s: &Stops| s.iter().map(|(o, c)| GradientStop::new(*o, color(c, alpha))).collect::<Vec<_>>();
    let pad = SpreadMode::Pad;
    match ink {
        Ink::Flat(c) => Some(Shader::SolidColor(color(c, alpha))),
        Ink::Linear { linear: [x0, y0, x1, y1], stops, m } => LinearGradient::new(Point::from_xy(*x0, *y0), Point::from_xy(*x1, *y1), all(stops), pad, transform(m)),
        Ink::Radial { radial: [cx, cy, r, fx, fy, fr], stops, m } => RadialGradient::new(Point::from_xy(*fx, *fy), *fr, Point::from_xy(*cx, *cy), *r, all(stops), pad, transform(m)),
        Ink::Conic { conic: [cx, cy, angle], stops, m } => SweepGradient::new(Point::from_xy(*cx, *cy), 0., 360., all(stops), pad, transform(m).pre_concat(Transform::from_rotate_at(angle.to_degrees(), *cx, *cy))),
    }
}

fn paint(p: &mut Pixmap, op: &Op, fonts: &Fonts) {
    let at = Transform::from_scale(SCALE, SCALE);
    match op {
        Op::Fill { d, ink, alpha } => {
            let mut b = PathBuilder::new();
            let mut i = 0;
            while i < d.len() {
                let v = &d[i + 1..];
                i += match d[i] as u8 {
                    0 => {
                        b.move_to(v[0], v[1]);
                        3
                    }
                    1 => {
                        b.line_to(v[0], v[1]);
                        3
                    }
                    2 => {
                        b.cubic_to(v[0], v[1], v[2], v[3], v[4], v[5]);
                        7
                    }
                    _ => {
                        b.close();
                        1
                    }
                };
            }
            let (Some(path), Some(shader)) = (b.finish(), shader(ink, alpha.unwrap_or(1.))) else { return };
            p.fill_path(&path, &Paint { shader, ..Paint::default() }, FillRule::Winding, at, None);
        }
        Op::Text { t, size, weight, family, align, base, width, m, ink, alpha } => {
            let Some((path, wide, up, down)) = fonts.line(t, *size, *weight, *family) else { return };
            let across = width.map_or(1., |w| w / wide);
            let x = match align {
                TextAlign::Start => 0.,
                TextAlign::Center => -wide / 2.,
                TextAlign::End => -wide,
            };
            // as a browser places them: "middle" is the middle of the em box
            let y = match base {
                Base::Alphabetic => 0.,
                Base::Top => up,
                Base::Bottom => -down,
                Base::Middle => (up - down) / 2.,
            };
            let to = at.pre_concat(transform(m)).pre_scale(across, 1.).pre_translate(x, y);
            let Some(path) = path.transform(to) else { return };
            // the ink's matrix is in the canvas's points; the path is in pixels already
            let Some(mut shader) = shader(ink, alpha.unwrap_or(1.)) else { return };
            shader.transform(at);
            p.fill_path(&path, &Paint { shader, ..Paint::default() }, FillRule::Winding, Transform::identity(), None);
        }
    }
}

/// The system's fonts for each family, where it has them.
struct Fonts(Vec<(Family, Vec<u8>)>);

struct Pen(PathBuilder, f32, f32);

impl ttf_parser::OutlineBuilder for Pen {
    fn move_to(&mut self, x: f32, y: f32) {
        self.0.move_to(self.1 + x * self.2, -y * self.2);
    }
    fn line_to(&mut self, x: f32, y: f32) {
        self.0.line_to(self.1 + x * self.2, -y * self.2);
    }
    fn quad_to(&mut self, a: f32, b: f32, x: f32, y: f32) {
        self.0.quad_to(self.1 + a * self.2, -b * self.2, self.1 + x * self.2, -y * self.2);
    }
    fn curve_to(&mut self, a: f32, b: f32, c: f32, d: f32, x: f32, y: f32) {
        self.0.cubic_to(self.1 + a * self.2, -b * self.2, self.1 + c * self.2, -d * self.2, self.1 + x * self.2, -y * self.2);
    }
    fn close(&mut self) {
        self.0.close();
    }
}

impl Fonts {
    fn load() -> Fonts {
        let mac = "/System/Library/Fonts";
        let any = |files: &[String]| files.iter().find_map(|f| std::fs::read(f).ok());
        let linux = "/usr/share/fonts/truetype";
        let sets = [
            (Family::Sans, vec![format!("{mac}/SFNS.ttf"), format!("{linux}/dejavu/DejaVuSans.ttf"), format!("{linux}/liberation/LiberationSans-Regular.ttf")]),
            (Family::Rounded, vec![format!("{mac}/SFNSRounded.ttf"), format!("{linux}/dejavu/DejaVuSans.ttf")]),
            (Family::Mono, vec![format!("{mac}/SFNSMono.ttf"), format!("{linux}/dejavu/DejaVuSansMono.ttf")]),
            (Family::Serif, vec![format!("{mac}/NewYork.ttf"), format!("{linux}/dejavu/DejaVuSerif.ttf")]),
        ];
        Fonts(sets.into_iter().filter_map(|(f, files)| any(&files).map(|d| (f, d))).collect())
    }

    /// A line of words: its outline from x 0 on the baseline, how wide it is, and how far it goes up and down.
    fn line(&self, t: &str, size: f32, weight: u16, family: Family) -> Option<(tiny_skia::Path, f32, f32, f32)> {
        let (_, data) = self.0.iter().find(|(f, _)| *f == family).or(self.0.first())?;
        let mut face = ttf_parser::Face::parse(data, 0).ok()?;
        face.set_variation(ttf_parser::Tag::from_bytes(b"wght"), f32::from(weight));
        face.set_variation(ttf_parser::Tag::from_bytes(b"opsz"), size.clamp(17., 28.));
        let k = size / f32::from(face.units_per_em());
        let mut pen = Pen(PathBuilder::new(), 0., k);
        for c in t.chars() {
            let Some(g) = face.glyph_index(c) else { continue };
            face.outline_glyph(g, &mut pen);
            pen.1 += f32::from(face.glyph_hor_advance(g).unwrap_or(0)) * k;
        }
        Some((pen.0.finish()?, pen.1, f32::from(face.ascender()) * k, -f32::from(face.descender()) * k))
    }
}
