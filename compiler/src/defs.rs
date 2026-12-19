// `def`: component definitions, expanded at compile time (the IR never holds a def, so every backend
// draws them for free). Same grammar as everything else:
//
//   def plan price:0 per:"mo"          ← a def line: its name, then its parameters' defaults
//     card ^text
//       stat "{^price}" "per {^per}"
//       slot                           ← where the instance's children go (else after the body)
//
//   plan "Pro" price:20 tone:accent    ← an instance: "text" is ^text, a second string ^sub, key:value
//     button "Choose"                     are parameters; style tokens, +traits and !events land on its root
//
// `^name` inside a def reads a parameter when the instance or the def names one; otherwise it stays a
// field of the current collection item. An #id a def declares is local to each instance.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::format;
use alloc::string::String;
use alloc::vec::Vec;

use crate::js;
use crate::json;
use crate::parser::{node, AstNode, Diagnostic, Fence, NodeRef, PartAst, Tok};
use crate::vocab;

pub struct DefTable {
    pub defs: BTreeMap<String, NodeRef>,
}

/// Instances are numbered per compile, so every streamed prefix gives a def's local ids the same names.
pub struct Ctx {
    pub instance_seq: usize,
}

/// Pull every `def` out of the tree (anywhere), returning the table.
pub fn collect_defs(nodes: &mut Vec<NodeRef>, diags: &mut Vec<Diagnostic>) -> DefTable {
    let mut defs = BTreeMap::new();
    walk(nodes, &mut defs, diags);
    DefTable { defs }
}

fn walk(list: &mut Vec<NodeRef>, defs: &mut BTreeMap<String, NodeRef>, diags: &mut Vec<Diagnostic>) {
    let mut i = 0;
    while i < list.len() {
        let a = list[i].clone();
        if a.borrow().ty.as_deref() == Some("def") {
            let (name, line) = {
                let b = a.borrow();
                let name = b.head.iter().find_map(|t| match t {
                    Tok::Word(v) => Some(v.clone()),
                    _ => None,
                });
                (name, b.line)
            };
            if let Some(name) = name {
                if defs.contains_key(&name) {
                    diags.push(Diagnostic::warn(line, format!("def {} redefined", name)));
                }
                defs.insert(name, a.clone());
            }
            list.remove(i);
            continue;
        }
        let mut children = core::mem::take(&mut a.borrow_mut().children);
        walk(&mut children, defs, diags);
        a.borrow_mut().children = children;
        i += 1;
    }
}

fn is_number(raw: &str) -> bool {
    // /^-?\d+(\.\d+)?$/
    let b = raw.as_bytes();
    let mut i = 0;
    if i < b.len() && b[i] == b'-' {
        i += 1;
    }
    let s = i;
    while i < b.len() && b[i].is_ascii_digit() {
        i += 1;
    }
    if i == s {
        return false;
    }
    if i < b.len() && b[i] == b'.' {
        i += 1;
        let f = i;
        while i < b.len() && b[i].is_ascii_digit() {
            i += 1;
        }
        if i == f {
            return false;
        }
    }
    i == b.len()
}

fn arg_token(raw: &str) -> Tok {
    if let Some(r) = raw.strip_prefix('#') {
        return Tok::Id(String::from(r));
    }
    // `rows:@people` read as `list ^rows`: the list binds @people
    if let Some(r) = raw.strip_prefix('@') {
        return Tok::Bind(String::from(r));
    }
    if let Some(r) = raw.strip_prefix('^') {
        return Tok::Field(String::from(r));
    }
    if raw.starts_with('"') {
        return match json::parse_string(raw) {
            Some(v) => Tok::Str { v, open: false },
            None => Tok::Str { v: String::from(&raw[1..]), open: true },
        };
    }
    if is_number(raw) {
        return Tok::Num(raw.parse::<f64>().unwrap_or(f64::NAN));
    }
    Tok::Word(String::from(raw))
}

/// The text a parameter shows inside a string: a literal as it is, a #ref or ^field as an interpolation.
fn arg_text(raw: &str) -> String {
    if raw.starts_with('#') || raw.starts_with('^') {
        return format!("{{{}}}", raw);
    }
    if raw.starts_with('"') {
        return json::parse_string(raw).unwrap_or_else(|| String::from(&raw[1..]));
    }
    String::from(raw)
}

fn is_name_byte(c: u8) -> bool {
    c.is_ascii_alphanumeric() || c == b'_' || c == b'-'
}

/// `s.replace(/\{\^([A-Za-z0-9_\-]+)\}/g, …)`: each `{^name}` the args know becomes the arg's text.
fn sub_params(s: &str, args: &BTreeMap<String, String>) -> String {
    let b = s.as_bytes();
    let mut out = String::with_capacity(s.len());
    let mut last = 0;
    let mut i = 0;
    while i + 1 < b.len() {
        if b[i] == b'{' && b[i + 1] == b'^' {
            let mut j = i + 2;
            while j < b.len() && is_name_byte(b[j]) {
                j += 1;
            }
            if j > i + 2 && j < b.len() && b[j] == b'}' {
                let name = &s[i + 2..j];
                if let Some(raw) = args.get(name) {
                    out.push_str(&s[last..i]);
                    out.push_str(&arg_text(raw));
                    last = j + 1;
                }
                i = j + 1;
                continue;
            }
        }
        i += 1;
    }
    out.push_str(&s[last..]);
    out
}

/// `s.replace(/#([A-Za-z0-9_\-]+)/g, …)`: each #id the def declares gets the instance's name.
fn sub_locals(s: &str, locals: &BTreeSet<String>, prefix: &str) -> String {
    let b = s.as_bytes();
    let mut out = String::with_capacity(s.len());
    let mut last = 0;
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'#' {
            let mut j = i + 1;
            while j < b.len() && is_name_byte(b[j]) {
                j += 1;
            }
            if j > i + 1 {
                let name = &s[i + 1..j];
                if locals.contains(name) {
                    out.push_str(&s[last..i]);
                    out.push('#');
                    out.push_str(prefix);
                    out.push('_');
                    out.push_str(name);
                    last = j;
                }
                i = j;
                continue;
            }
        }
        i += 1;
    }
    out.push_str(&s[last..]);
    out
}

/// Expand instances of defs in place (recursively, with a depth cap against a def that uses itself).
/// Returns the expanded list (an instance may become several roots).
pub fn expand_defs(nodes: Vec<NodeRef>, table: &DefTable, diags: &mut Vec<Diagnostic>, depth: usize, ctx: &mut Ctx) -> Vec<NodeRef> {
    if table.defs.is_empty() {
        return nodes;
    }
    let mut out = Vec::new();
    for a in nodes {
        let ty = a.borrow().ty.clone();
        let def = ty.as_ref().and_then(|t| table.defs.get(t)).cloned();
        match def {
            None => {
                let children = a.borrow().children.clone();
                let expanded = expand_defs(children, table, diags, depth, ctx);
                a.borrow_mut().children = expanded;
                out.push(a);
            }
            Some(_) if depth > 12 => {
                let line = a.borrow().line;
                diags.push(Diagnostic::warn(line, format!("def {} nests too deep (does it use itself?)", ty.unwrap_or_default())));
            }
            Some(def) => out.extend(instantiate(&a, &def, table, diags, depth, ctx)),
        }
    }
    out
}

struct Inst<'a> {
    args: &'a BTreeMap<String, String>,
    locals: &'a BTreeSet<String>,
    prefix: &'a str,
    children: &'a [NodeRef],
    partial: bool,
    key: String,
    ty: String,
}

impl Inst<'_> {
    fn rename(&self, id: &str) -> String {
        if self.locals.contains(id) {
            format!("{}_{}", self.prefix, id)
        } else {
            String::from(id)
        }
    }

    fn sub_str(&self, s: &str) -> String {
        sub_locals(&sub_params(s, self.args), self.locals, self.prefix)
    }

    fn sub_tok(&self, t: &Tok) -> Tok {
        match t {
            Tok::Field(v) => match self.args.get(v) {
                Some(raw) => arg_token(raw),
                None => t.clone(),
            },
            Tok::Id(v) => Tok::Id(self.rename(v)),
            Tok::Str { v, open } => Tok::Str { v: self.sub_str(v), open: *open },
            Tok::Prop { k, v } => {
                let mut v = v.clone();
                if v.starts_with('^') && self.args.contains_key(&v[1..]) {
                    v = self.args.get(&v[1..]).unwrap().clone();
                } else if v.starts_with('#') && self.locals.contains(&v[1..]) {
                    v = format!("#{}", self.rename(&v[1..]));
                } else if v.starts_with('"') {
                    v = js::quoted(&self.sub_str(&arg_text(&v)));
                }
                Tok::Prop { k: k.clone(), v }
            }
            _ => t.clone(),
        }
    }

    fn clone_node(&self, n: &NodeRef) -> Vec<NodeRef> {
        let b = n.borrow();
        if b.ty.as_deref() == Some("slot") {
            return self.children.to_vec();
        }
        let children: Vec<NodeRef> = b.children.iter().flat_map(|c| self.clone_node(c)).collect();
        alloc::vec![node(AstNode {
            line: b.line,
            indent: b.indent,
            ty: b.ty.clone(),
            target: b.target.clone(),
            head: b.head.iter().map(|t| self.sub_tok(t)).collect(),
            parts: b.parts.iter().map(|p| PartAst { name: p.name.clone(), mods: p.mods.iter().map(|t| self.sub_tok(t)).collect() }).collect(),
            fence: b.fence.as_ref().map(|f| Fence { lang: f.lang.clone(), source: sub_params(&f.source, self.args), complete: f.complete }),
            children,
            partial: b.partial || self.partial,
            // an instance's nodes take keys from the instance's line, so two instances never share a key
            key: Some(format!("{}.{}", self.key, b.line)),
            def_of: Some(self.ty.clone()),
        })]
    }
}

fn has_slot(n: &NodeRef) -> bool {
    let b = n.borrow();
    b.ty.as_deref() == Some("slot") || b.children.iter().any(has_slot)
}

fn find_locals(n: &NodeRef, locals: &mut BTreeSet<String>) {
    let b = n.borrow();
    if let Some(first) = b.head.iter().position(|t| matches!(t, Tok::Id(_))) {
        if !matches!(b.head.get(first + 1), Some(Tok::Op(_))) {
            if let Tok::Id(v) = &b.head[first] {
                locals.insert(v.clone());
            }
        }
    }
    for c in &b.children {
        find_locals(c, locals);
    }
}

fn instantiate(inst: &NodeRef, def: &NodeRef, table: &DefTable, diags: &mut Vec<Diagnostic>, depth: usize, ctx: &mut Ctx) -> Vec<NodeRef> {
    let (inst_head, inst_children, inst_parts, inst_partial, inst_key, inst_line, inst_indent, inst_ty) = {
        let b = inst.borrow();
        (b.head.clone(), b.children.clone(), b.parts.clone(), b.partial, b.key.clone(), b.line, b.indent, b.ty.clone().unwrap_or_default())
    };
    let (def_head, def_children) = {
        let b = def.borrow();
        (b.head.clone(), b.children.clone())
    };

    // parameters: the def's defaults, then the instance's values
    let mut args: BTreeMap<String, String> = BTreeMap::new();
    for t in &def_head {
        if let Tok::Prop { k, v } = t {
            args.insert(k.clone(), v.clone());
        }
    }
    let strs: Vec<&String> = inst_head
        .iter()
        .filter_map(|t| match t {
            Tok::Str { v, .. } => Some(v),
            _ => None,
        })
        .collect();
    if let Some(s) = strs.first() {
        args.insert(String::from("text"), js::quoted(s));
    }
    if let Some(s) = strs.get(1) {
        args.insert(String::from("sub"), js::quoted(s));
    }
    let declared: BTreeSet<String> = def_head
        .iter()
        .filter_map(|t| match t {
            Tok::Prop { k, .. } => Some(k.clone()),
            _ => None,
        })
        .collect();
    let mut root_mods: Vec<Tok> = Vec::new();
    let mut inst_id: Option<String> = None;
    for t in &inst_head {
        match t {
            Tok::Prop { k, v } => {
                if vocab::is_style_key(k) && !declared.contains(k) {
                    root_mods.push(t.clone());
                } else {
                    args.insert(k.clone(), v.clone());
                }
            }
            // `plist @people`: an instance's @collection lands on the root too, like its traits and events
            Tok::Trait(_) | Tok::After(_) | Tok::Before(_) | Tok::State(_) | Tok::Word(_) | Tok::Bind(_) => root_mods.push(t.clone()),
            Tok::Id(v) => inst_id = Some(v.clone()),
            _ => {}
        }
    }
    let prefix = match &inst_id {
        Some(id) => id.clone(),
        None => {
            ctx.instance_seq += 1;
            format!("{}{}", inst_ty, ctx.instance_seq)
        }
    };
    // ids the def declares (an element's own #id) are local to this instance
    let mut locals = BTreeSet::new();
    for c in &def_children {
        find_locals(c, &mut locals);
    }
    let it = Inst {
        args: &args,
        locals: &locals,
        prefix: &prefix,
        children: &inst_children,
        partial: inst_partial,
        key: inst_key.unwrap_or_else(|| format!("n{}", inst_line)),
        ty: inst_ty.clone(),
    };
    let mut body: Vec<NodeRef> = def_children.iter().flat_map(|c| it.clone_node(c)).collect();
    if !def_children.iter().any(has_slot) && !inst_children.is_empty() {
        if body.len() == 1 {
            body[0].borrow_mut().children.extend(inst_children.iter().cloned());
        } else {
            body.extend(inst_children.iter().cloned());
        }
    }
    if body.len() == 1 {
        let mut b0 = body[0].borrow_mut();
        b0.head.extend(root_mods);
        b0.parts.extend(inst_parts);
        if let Some(id) = &inst_id {
            if !b0.head.iter().any(|t| matches!(t, Tok::Id(_))) {
                b0.head.push(Tok::Id(id.clone()));
            }
        }
    } else if !root_mods.is_empty() || !inst_parts.is_empty() {
        diags.push(Diagnostic::info(
            inst_line,
            format!("def {} has several roots: its style, +traits and !events go on a wrapping col", inst_ty),
        ));
        body = alloc::vec![node(AstNode {
            line: inst_line,
            indent: inst_indent,
            ty: Some(String::from("col")),
            head: root_mods,
            parts: inst_parts,
            children: body,
            partial: inst_partial,
            ..Default::default()
        })];
    }
    expand_defs(body, table, diags, depth + 1, ctx)
}
