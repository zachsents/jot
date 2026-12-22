//! CSS colors, as the one way of writing them a host has to read.

use std::sync::Arc;

/// A CSS color as `#rrggbb`, or `#rrggbbaa` when it's see-through; none when it isn't one.
pub fn hex(css: &str) -> Option<Arc<str>> {
    let css = css.trim();
    // the parser takes hex without its "#", which CSS doesn't
    if !css.starts_with('#') && matches!(css.len(), 3 | 4 | 6 | 8) && css.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    if css.eq_ignore_ascii_case("currentcolor") {
        return Some("#000000".into());
    }
    let [r, g, b, a] = csscolorparser::parse(css).ok()?.to_rgba8();
    Some(if a == 255 { format!("#{r:02x}{g:02x}{b:02x}") } else { format!("#{r:02x}{g:02x}{b:02x}{a:02x}") }.into())
}

/// How much of a color `hex` wrote is there: 0 to 1.
pub fn opacity(hex: &str) -> f32 {
    hex.get(7..9).and_then(|a| u8::from_str_radix(a, 16).ok()).map_or(1., |a| f32::from(a) / 255.)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_css() {
        for (css, want) in [
            ("#f60", "#ff6600"),
            ("#F60C", "#ff6600cc"),
            ("rebeccapurple", "#663399"),
            ("RED", "#ff0000"),
            ("rgb(0 0 0 / .4)", "#00000066"),
            ("rgb(1, 2, 3)", "#010203"),
            ("rgba(255,255,255,0.5)", "#ffffff80"),
            ("hsl(120 100% 25%)", "#008000"),
            ("hsl(30 70% 55%)", "#dd8c3c"),
            ("hsl(-30deg, 70%, 55%)", "#dd3c8c"),
            ("oklch(0.62796 0.25768 29.234)", "#ff0000"),
            ("transparent", "#00000000"),
            (" white ", "#ffffff"),
        ] {
            assert_eq!(hex(css).as_deref(), Some(want), "{css}");
        }
        for css in ["", "fff", "ff6600", "accent", "#ff", "rgb(", "#ggg", "none"] {
            assert_eq!(hex(css), None, "{css}");
        }
        assert_eq!((opacity("#ff6600"), opacity("#ff660080")), (1., 128. / 255.));
    }
}
