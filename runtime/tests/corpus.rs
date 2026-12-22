//! What arrives is what was written: every case of the compiler's golden corpus, sent as A2UI and read
//! back, is the tree the compiler made.

use std::collections::BTreeMap;
use std::rc::Rc;

use jot_runtime::tree::known;
use jot_runtime::{Event, Expr, Fence, Node, Part, Place, Style, Tree};
use serde_json::Value;

fn expr(v: &Value) -> Expr {
    let Some(k) = v.get("k").and_then(Value::as_str) else { return Expr::Lit(v.clone()) };
    let name = |k: &str| v[k].as_str().unwrap_or_default().to_string();
    match k {
        "field" => Expr::Field(name("name")),
        "state" => Expr::Data(name("id")),
        "bin" => Expr::Math(name("op").chars().next().unwrap(), Box::new(expr(&v["a"])), Box::new(expr(&v["b"]))),
        "tpl" => {
            // Words side by side arrive as one.
            let mut parts: Vec<Expr> = vec![];
            for p in v["parts"].as_array().unwrap().iter().map(expr) {
                match (parts.last_mut(), p) {
                    (Some(Expr::Lit(Value::String(a))), Expr::Lit(Value::String(b))) => a.push_str(&b),
                    (_, p) => parts.push(p),
                }
            }
            Expr::Words(parts)
        }
        _ => Expr::Lit(v["v"].clone()),
    }
}

fn map(v: &Value) -> BTreeMap<String, Expr> {
    v.as_object().into_iter().flatten().map(|(k, v)| (k.clone(), expr(v))).collect()
}

fn style(v: &Value) -> Style {
    Style { base: map(&v["base"]), states: v["states"].as_object().into_iter().flatten().map(|(k, v)| (k.clone(), map(v))).collect() }
}

fn node(v: &Value) -> Node {
    let said = |k: &str| v.get(k).and_then(Value::as_str).map(str::to_string);
    // An icon has one name, whatever was written after it.
    let most = if v["type"] == "icon" { 1 } else { usize::MAX };
    Node {
        key: said("key").unwrap(),
        kind: said("type").unwrap(),
        text: v.get("text").map(expr),
        value: v.get("value").map(expr),
        id: said("id"),
        bind: said("bind"),
        options: v["options"].as_array().into_iter().flatten().take(most).map(|o| o.as_str().unwrap().to_string()).collect(),
        range: v["range"].as_array().map(|r| (r[0].as_f64().unwrap(), r[1].as_f64().unwrap())),
        props: map(&v["props"]),
        traits: v["traits"].as_array().into_iter().flatten().map(|t| t.as_str().unwrap().to_string()).collect(),
        events: v["events"].as_array().into_iter().flatten().map(|e| Event { name: e["action"].as_str().unwrap().into(), before: e["kind"] == "before" }).collect(),
        style: style(&v["style"]),
        parts: v["parts"].as_object().into_iter().flatten().map(|(k, p)| (k.clone(), Part { place: p["placement"].as_str().and_then(Place::of), style: style(&p["style"]) })).collect(),
        fence: v.get("escape").map(|e| Fence { lang: e["lang"].as_str().unwrap().into(), source: e["source"].as_str().unwrap().into() }),
        kids: v["children"].as_array().into_iter().flatten().filter(|k| k["type"] != "data").map(|k| Rc::new(node(k))).collect(),
    }
}

/// The first thing two trees differ in.
fn differ(got: &Node, want: &Node) -> Option<String> {
    let shallow = |n: &Node| Node { kids: vec![], ..n.clone() };
    if shallow(got) != shallow(want) {
        return Some(format!("   got {:?}\n  want {:?}", shallow(got), shallow(want)));
    }
    if got.kids.len() != want.kids.len() {
        let kinds = |n: &Node| n.kids.iter().map(|k| k.kind.clone()).collect::<Vec<_>>().join(" ");
        return Some(format!("{} {}: got {}, want {}", got.kind, got.key, kinds(got), kinds(want)));
    }
    got.kids.iter().zip(&want.kids).find_map(|(a, b)| differ(a, b))
}

/// On a stack the compiler's stress cases fit, unoptimized.
#[test]
fn as_written() {
    std::thread::Builder::new().stack_size(1 << 28).spawn(corpus).unwrap().join().unwrap();
}

fn corpus() {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../compiler/tests/golden");
    let cases = std::fs::read_to_string(format!("{dir}/cases.jsonl")).unwrap();
    let (mut total, mut off) = (0, vec![]);
    for line in cases.lines() {
        let c = jot::json::parse(line).unwrap();
        let source = c.at("source").as_str().unwrap();
        let options = jot::Options { data: c.at("opts").at("data").as_obj().cloned(), final_: true };
        let made = jot::compile(source, &options);
        // One nested past what serde reads (a stress case) is read, and cut, without a tree to compare.
        let sent: Value = serde_json::from_str(&jot::to_a2ui(&made.ir, None).to_json()).unwrap();
        let got = Tree::read(&sent);
        let Ok(whole) = serde_json::from_str::<Value>(&made.to_json()) else { continue };
        let ir = &whole["ir"];
        total += 1;
        let nodes: Vec<Node> = ir["nodes"].as_array().unwrap().iter().filter(|n| n["type"] != "data").map(node).collect();
        // Mangled source makes components of its own, whose names the wire can't carry.
        let mut made_up = false;
        nodes.iter().for_each(|n| Rc::new(n.clone()).each(&mut |n| made_up |= !known(&n.kind)));
        if made_up {
            continue;
        }
        let Some(root) = got.root else {
            if !nodes.is_empty() {
                off.push(format!("{}\nno root", c.at("name").as_str().unwrap()));
            }
            continue;
        };
        // The root goes by its own name, and several nodes at the top are one column's.
        let want = if nodes.len() == 1 { Node { key: root.key.clone(), ..nodes[0].clone() } } else { Node { kids: nodes.into_iter().map(Rc::new).collect(), ..Node { kids: vec![], ..(*root).clone() } } };
        if let Some(d) = differ(&root, &want) {
            off.push(format!("{}\n{d}", c.at("name").as_str().unwrap()));
        }
    }
    for f in off.iter().take(12) {
        println!("{f}\n");
    }
    assert!(off.is_empty(), "{} of {total} differ", off.len());
}
