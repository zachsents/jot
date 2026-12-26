//! The contract of a logic block (docs/ESCAPES.md), as a host sees it.

use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use jot_blocks::script::{Logic, Out};
use jiff::tz::TimeZone;
use jot_blocks::{Clock, Fault};
use serde_json::{Value, json};

fn zone() -> TimeZone {
    TimeZone::get("America/New_York").unwrap()
}

fn set(id: &str, value: Value) -> Out {
    Out::Set { id: id.into(), value }
}

/// 2026-12-21 09:30:15.250 in New York.
fn clock() -> Clock {
    Clock::at(1_797_863_415_250., zone())
}

fn run(source: &str) -> Vec<Out> {
    Logic::start(source, &json!({}), clock()).1
}

fn fault(out: &[Out]) -> &Fault {
    out.iter().find_map(|o| if let Out::Fault(f) = o { Some(f) } else { None }).unwrap_or_else(|| panic!("no fault in {out:?}"))
}

#[test]
fn derives_and_sets() {
    let (mut l, out) = Logic::start("derive('double', s => s.n * 2); on('add', ev => set('n', state.n + ev.value))", &json!({ "n": 2 }), clock());
    assert_eq!(out, [set("double", json!(4))]);
    assert_eq!(l.action("add", &json!({ "action": "add", "value": 3 })), [set("n", json!(5)), set("double", json!(10))]);
    assert_eq!(l.state(&json!({ "n": 1 })), [set("double", json!(2))]);
    // nothing new, nothing said
    assert_eq!(l.state(&json!({ "other": 1 })), []);
    assert_eq!(l.action("nobody", &json!(null)), []);
}

#[test]
fn a_derived_list_with_the_same_contents_is_not_new() {
    let (mut l, _) = Logic::start("derive('big', s => s.rows.filter(r => r.n > 1))", &json!({ "rows": [{ "n": 1 }, { "n": 2 }] }), clock());
    assert_eq!(l.state(&json!({ "rows": [{ "n": 0 }, { "n": 2 }] })), []);
}

#[test]
fn pushes_with_an_id() {
    let (mut l, _) = Logic::start("on('add', ev => push('list', { t: ev.value }))", &json!({ "list": [{ "id": "a", "t": "x" }] }), clock());
    let out = l.action("add", &json!({ "value": "y" }));
    let [Out::Set { id, value }] = &out[..] else { panic!("{out:?}") };
    assert_eq!((id.as_str(), value[0]["id"].as_str(), value[1]["t"].as_str()), ("list", Some("a"), Some("y")));
    assert!(value[1]["id"].as_str().unwrap().starts_with('i'));
}

#[test]
fn timers_fire_when_told() {
    let now = Arc::new(Mutex::new(1000.));
    let t = now.clone();
    let clock = Clock { now: Arc::new(move || *t.lock().unwrap()), zone: TimeZone::UTC };
    let (mut l, out) = Logic::start("let n = 0; every(100, () => set('n', ++n)); after(20, () => set('once', true)); every(1, () => {})", &json!({}), clock);
    assert_eq!(out, [Out::Timer { id: 1, ms: 100. }, Out::Timer { id: 2, ms: 20. }, Out::Timer { id: 3, ms: 50. }]);
    assert_eq!(l.timer(2), [set("once", json!(true))]);
    assert_eq!(l.timer(2), []);
    *now.lock().unwrap() = 1103.;
    assert_eq!(l.timer(1), [set("n", json!(1)), Out::Timer { id: 1, ms: 97. }]);
    // it slept: the beat holds, the missed ones are gone
    *now.lock().unwrap() = 1750.;
    assert_eq!(l.timer(1), [set("n", json!(2)), Out::Timer { id: 1, ms: 50. }]);
}

#[test]
fn values_cross_as_json() {
    let out = run("set('a', NaN); set('b', new Date(0)); set('c', undefined); set('d', { m: new Map(), f() {}, s: 'é😀\\0x' }); set('e', 1.5); set('f', 3)");
    assert_eq!(out, [set("a", json!(null)), set("b", json!("1970-01-01T00:00:00.000Z")), set("c", json!(null)), set("d", json!({ "m": {}, "s": "é😀\0x" })), set("e", json!(1.5)), set("f", json!(3))]);
}

#[test]
fn the_clock_and_the_zone_are_the_hosts() {
    let out = run("const d = new Date(); set('t', Date.now()); set('l', [d.getHours(), d.getMinutes(), d.getDate(), d.getTimezoneOffset()])");
    assert_eq!(out, [set("t", json!(1_797_863_415_250u64)), set("l", json!([9, 30, 21, 300]))]);
    // the machine's own, near enough to say it's read right
    let (_, out) = Logic::start("set('o', new Date().getTimezoneOffset())", &json!({}), Clock::local(TimeZone::system()));
    let [Out::Set { value, .. }] = &out[..] else { panic!("{out:?}") };
    assert!(value.as_i64().unwrap().abs() <= 14 * 60);
}

#[test]
fn logs() {
    assert_eq!(run("console.log('a', 1, { b: 2 })"), [Out::Log("a 1 [object Object]".into())]);
}

#[test]
fn faults_have_their_line() {
    assert_eq!(*fault(&run("set('a', 1)\n\nmissing()")), Fault::new("ReferenceError: 'missing' is not defined", Some(3)));
    assert_eq!(*fault(&run("set('a', 1)\nlet x = = 2")).line.as_ref().unwrap(), 2);
    assert!(fault(&run("let x = (")).message.starts_with("SyntaxError: "));
    assert_eq!(*fault(&run("throw new Error('no good')")), Fault::new("no good", Some(1)));
    assert_eq!(fault(&run("throw 'words'")).message, "words");
    // in a handler, a derive, a timer, a promise: the script goes on
    let (mut l, out) = Logic::start("on('go', () => {\n  null.x\n})\nderive('d', s => s.a.b)\non('ok', () => set('ok', 1))\nPromise.reject(new TypeError('late'))", &json!({}), clock());
    assert_eq!(*fault(&out), Fault::new("TypeError: cannot read property 'b' of undefined", Some(4)));
    assert_eq!(*fault(&l.action("go", &json!(null))), Fault::new("TypeError: cannot read property 'x' of null", Some(2)));
    assert_eq!(l.action("ok", &json!(null))[0], set("ok", json!(1)));
    assert!(l.alive());
}

#[test]
fn async_handlers_fault_too() {
    let (mut l, _) = Logic::start("on('go', async () => { await null; throw new RangeError('later') })", &json!({}), clock());
    assert_eq!(fault(&l.action("go", &json!(null))).message, "RangeError: later");
}

#[test]
fn an_endless_loop_is_stopped() {
    let limit = Duration::from_millis(300);
    for (source, line) in [("while (true) {}", None), ("function spin() {\n  for (;;) {}\n}\nspin()", Some(1)), ("const f = () => Promise.resolve().then(f); f()", None)] {
        let at = Instant::now();
        let (mut l, out) = Logic::start_within(source, &json!({}), clock(), limit);
        assert!(at.elapsed() < Duration::from_millis(1500), "{source}: {:?}", at.elapsed());
        let f = fault(&out);
        assert_eq!(f.message, "the script ran for over 0.3s without yielding (an endless loop?), so it was stopped", "{source}");
        assert_eq!(f.line, line, "{source}");
        assert!(!l.alive());
        assert_eq!(l.state(&json!({ "a": 1 })), []);
    }
}

/// Loops inside a built-in, where QuickJS never looks up.
#[test]
fn a_long_builtin_is_stopped() {
    let at = Instant::now();
    let (l, out) = Logic::start_within("const a = []; a.length = 4294967295; a.indexOf(1); a.includes(2); a.lastIndexOf(3)", &json!({}), clock(), Duration::from_millis(300));
    assert!(at.elapsed() < Duration::from_millis(1500), "{:?}", at.elapsed());
    assert!(fault(&out).message.contains("endless loop"));
    assert!(!l.alive());
}

#[test]
fn memory_and_depth_have_limits() {
    let f = run("const a = []; for (;;) a.push('x'.repeat(100000) + a.length)");
    assert_eq!(fault(&f).message, "InternalError: out of memory");
    let f = run("const deep = n => deep(n + 1) + 1\ndeep(0)");
    assert_eq!(*fault(&f), Fault::new("InternalError: stack overflow", Some(1)));
    // and one that goes a fair way down is fine
    assert_eq!(run("const down = n => n ? down(n - 1) + 1 : 0; set('n', down(900))"), [set("n", json!(900))]);
    let f = run("const a = { toString() { return `${this}` } }; `${a}`");
    assert_eq!(fault(&f).message, "InternalError: stack overflow");
    let f = run("let a = []; for (let i = 0; i < 6000; i++) a = [a]; set('a', a)");
    assert_eq!(fault(&f).message, "set(\"a\"): its value is nested over 100 deep");
}

#[test]
fn nothing_else_is_there() {
    let names = ["window", "self", "document", "fetch", "XMLHttpRequest", "WebSocket", "importScripts", "setTimeout", "setInterval", "queueMicrotask", "performance", "structuredClone", "TextEncoder", "atob", "Intl", "__host", "require", "process", "std", "os", "Atomics"];
    let source = format!("set('there', {}.filter(n => typeof globalThis[n] !== 'undefined'))", json!(names));
    assert_eq!(run(&source), [set("there", json!([]))]);
    assert_eq!(run("import('os').then(() => set('got', 1))"), []);
}

/// Whatever a script goes down by, JavaScript's own limit is met before the sandbox's: an error, not a trap.
#[test]
fn every_way_down_ends_in_an_error() {
    assert_eq!(run("const f = n => n ? [1].map(() => f(n - 1))[0] + 1 : 0; set('n', f(300))"), [set("n", json!(300))]);
    for source in [
        "const f = () => [2, 1].sort(f); f()",
        "const f = () => 'a'.replace(/a/, f); f()",
        "const o = { get x() { return this.x } }; o.x",
        "const f = () => JSON.stringify({ toJSON: f }); f()",
        "class A { constructor() { new A() } } new A()",
        "const f = (...a) => f(...a, 1); f()",
        "const f = () => Reflect.apply(f, null, []); f()",
        "const p = new Proxy({}, { get: (t, k, r) => r[k] }); p.x",
        "eval('('.repeat(100000))",
    ] {
        let out = run(source);
        assert!(fault(&out).message.contains("stack overflow"), "{source}: {out:?}");
    }
}

#[test]
fn it_says_which_actions_it_hears() {
    let (mut l, out) = Logic::start("on('add', () => { on('later', () => {}) })\nafter(5, () => on('timed', () => {}))\nthrow new Error('no')\non('never', () => {})", &json!({}), clock());
    assert_eq!(fault(&out).line, Some(3));
    let heard = |l: &mut Logic| ["add", "later", "timed", "never", "", "constructor"].map(|a| l.hears(a));
    assert_eq!(heard(&mut l), [true, false, false, false, false, false]);
    assert_eq!(l.action("add", &json!(null)), []);
    l.timer(1);
    assert_eq!(heard(&mut l), [true, true, true, false, false, false]);
    // one that was stopped hears nothing
    let (mut l, _) = Logic::start_within("on('go', () => { while (true) {} })", &json!({}), clock(), Duration::from_millis(200));
    assert!(l.hears("go"));
    l.action("go", &json!(null));
    assert!(!l.alive() && !l.hears("go"));
}
