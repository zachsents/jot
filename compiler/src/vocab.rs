// The vocabulary the compiler consults, built from src/lang/vocab/vocab.json (see build.rs).

pub struct Component {
    pub name: &'static str,
    /// its A2UI component name on the wire
    pub a2ui: &'static str,
    /// A2UI's basic catalog has it (as `a2ui`): the wire form uses basic's props
    pub basic: bool,
    /// what an #id on it holds: number, boolean, string, order or list
    pub state: Option<&'static str>,
    /// its children are the template for each item of an @collection
    pub collection: bool,
    /// it shows one value: `@name` in its head reads that value of the data model (`title @day`), not a collection
    pub scalar: bool,
    /// bare words it reads as boolean props
    pub flags: &'static [&'static str],
    /// (platform, support, note) in the vocabulary's order, the UI SDK default for gpui included
    pub platforms: &'static [(&'static str, &'static str, &'static str)],
}

pub struct Trait {
    pub name: &'static str,
    pub platforms: &'static [(&'static str, &'static str, &'static str)],
}

include!(concat!(env!("OUT_DIR"), "/vocab.rs"));

pub fn component(name: &str) -> Option<&'static Component> {
    COMPONENTS.binary_search_by(|c| c.name.cmp(name)).ok().map(|i| &COMPONENTS[i])
}

/// `COMPONENTS[name]` is truthy in JavaScript: a component, or a name every object inherits.
pub fn is_component(name: &str) -> bool {
    component(name).is_some() || crate::js::inherited(name)
}

pub fn trait_def(name: &str) -> Option<&'static Trait> {
    TRAITS.binary_search_by(|t| t.name.cmp(name)).ok().map(|i| &TRAITS[i])
}

pub fn is_trait(name: &str) -> bool {
    trait_def(name).is_some() || crate::js::inherited(name)
}

fn lookup(table: &'static [(&'static str, &'static str)], k: &str) -> Option<&'static str> {
    table.binary_search_by(|p| p.0.cmp(k)).ok().map(|i| table[i].1)
}

pub fn fence_type(lang: &str) -> Option<&'static str> {
    lookup(FENCE_TYPES, lang)
}

pub fn placement(word: &str) -> Option<&'static str> {
    lookup(PLACEMENTS, word)
}

fn has(list: &'static [&'static str], k: &str) -> bool {
    list.binary_search(&k).is_ok()
}

pub fn is_state(k: &str) -> bool {
    has(STATES, k)
}

pub fn is_style_key(k: &str) -> bool {
    has(STYLE_KEYS, k)
}

pub fn is_flag(k: &str) -> bool {
    has(FLAGS, k)
}

pub fn is_global_flag(k: &str) -> bool {
    has(GLOBAL_FLAGS, k)
}

pub fn is_a2ui_field(k: &str) -> bool {
    has(A2UI_FIELDS, k)
}

/// The languages a component takes its body in, as a fenced block (the vocabulary's `escape`); none has no such body.
pub fn fence_langs(t: &str) -> &'static [&'static str] {
    FENCE_OWNERS.binary_search_by(|p| p.0.cmp(t)).map_or(&[], |i| FENCE_OWNERS[i].1)
}
