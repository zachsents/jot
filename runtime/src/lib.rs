//! What a Jot widget means, for a renderer written in Rust: the tree it arrives as (`tree`), values as
//! Jot reads them (`value`), formats, inline marks and icons (`format`, `inline`, `icons`), and its data
//! model with the rows, options and changes a renderer needs (`store`). It draws nothing and asks nothing
//! of a host. The web's renderer (`src/render/web/core`) is the reference: where the two differ, this one
//! is wrong.

pub mod format;
pub mod icons;
pub mod inline;
pub mod store;
pub mod tree;
pub mod value;

pub use jiff::tz::TimeZone;
pub use store::{At, Item, Opt, Store};
pub use tree::{Event, Expr, Fence, Node, Part, Place, Style, Tree};
