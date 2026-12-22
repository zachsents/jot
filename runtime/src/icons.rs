//! Jot's icon set (`src/lang/vocab/icons.json`): each an SVG path of strokes on a 24 box, 1.75 wide with
//! round ends.

use std::collections::HashMap;
use std::sync::OnceLock;

/// An icon's strokes; none for a name that isn't one.
pub fn icon(name: &str) -> Option<&'static str> {
    static SET: OnceLock<HashMap<String, String>> = OnceLock::new();
    SET.get_or_init(|| serde_json::from_str(include_str!("../../src/lang/vocab/icons.json")).unwrap_or_default()).get(name).map(String::as_str)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn by_name() {
        assert_eq!(icon("minus"), Some("M5 12h14"));
        assert_eq!(icon("no-such-icon"), None);
    }
}
