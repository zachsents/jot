// The compiler's own unit tests (ported from the TypeScript compiler's src/lang/test.test.ts and a2ui.test.ts).

use jot::{compile, js, to_a2ui, to_wire, Obj, Options, Value};

fn stream(src: &str) -> jot::Compiled {
    compile(src, &Options::default())
}

fn done(src: &str) -> jot::Compiled {
    compile(src, &Options { final_: true, ..Default::default() })
}

fn node<'a>(c: &'a jot::Compiled, path: &[usize]) -> &'a Value {
    let mut n = &c.ir.at("nodes").as_arr().unwrap()[path[0]];
    for &i in &path[1..] {
        n = &n.at("children").as_arr().unwrap()[i];
    }
    n
}

#[test]
fn a_last_line_with_no_newline_is_partial_while_streaming_whole_once_final() {
    let src = "card \"x\"\n  bar @rows x:month y:sales";
    assert_eq!(node(&stream(src), &[0, 0]).at("partial"), &Value::Bool(true));
    let d = done(src);
    assert!(node(&d, &[0, 0]).at("partial").is_undefined());
    assert!(node(&d, &[0]).at("partial").is_undefined());
    // a document that ends inside a fence: final runs the fence to the end
    let fenced = done("chart @rows\n  ```vega-lite\n  {}\n");
    assert_eq!(node(&fenced, &[0]).at("escape").at("complete"), &Value::Bool(true));
    assert!(node(&fenced, &[0]).at("partial").is_undefined());
    assert_eq!(node(&stream("chart @rows\n  ```vega-lite\n  {}\n"), &[0]).at("escape").at("complete"), &Value::Bool(false));
}

#[test]
fn every_prefix_compiles() {
    let src = "def plan price:0\n  card ^text\n    stat \"{^price}\"\n    slot\nplan \"Pro\" price:20 tone:accent\n  button \"Go\" !go\nselect #g \"1\" | \"2\" > popup :above\n```json\n{\"type\": \"text\", \"text\": \"hi\"}\n```\n";
    for (at, ch) in src.char_indices() {
        let c = stream(&src[..at + ch.len_utf8()]);
        assert!(c.ir.at("nodes").as_arr().is_some());
    }
}

#[test]
fn basic_components_keep_a2ui_basic_props() {
    let c = stream("card \"Hi\"\n  text \"Hello {#name}\"\n  slider #n 1..10 =3 \"Count\"\n  button \"Go\" tone:accent !go\n");
    let msgs = to_a2ui(&c.ir, None);
    let s = msgs.as_arr().unwrap()[0].at("createSurface");
    let comps = s.at("components").as_arr().unwrap();
    let by = |t: &str| comps.iter().find(|c| c.at("component").as_str() == Some(t)).unwrap();
    assert!(!by("Card").at("child").is_undefined());
    let slider = by("Slider");
    assert_eq!(slider.at("label"), &Value::str("Count"));
    assert_eq!(slider.at("min"), &Value::Num(1.0));
    assert_eq!(slider.at("max"), &Value::Num(10.0));
    assert_eq!(slider.at("value").to_json(), r#"{"@path":"/n"}"#);
    assert_eq!(by("Button").at("action").to_json(), r#"{"event":{"name":"go"}}"#);
    let label = by("Button").at("child").as_str().unwrap();
    assert_eq!(comps.iter().find(|c| c.at("id").as_str() == Some(label)).unwrap().at("text"), &Value::str("Go"));
    assert_eq!(by("Text").at("text").to_json(), r#"{"@call":"formatString","args":{"value":"Hello ${/name}"}}"#);
    assert_eq!(s.at("dataModel").at("n"), &Value::Num(3.0));
}

#[test]
fn defs_expand_with_params_slots_and_local_ids() {
    let c = done("def counter\n  row\n    slider #n 0..10\n    text \"{#n}\"\ncounter\ncounter #b\ncounter\n");
    let ids: Vec<String> = c.ir.at("state").as_obj().unwrap().keys().cloned().collect();
    assert_eq!(ids, ["counter1_n", "b", "b_n", "counter2_n"]);
    let p = done("def plan price:0 per:\"mo\"\n  card ^text\n    stat \"{^price}\" \"per {^per}\"\n    slot\nplan \"Pro\" price:20 tone:accent\n  button \"Choose\"\n");
    let card = node(&p, &[0]);
    assert_eq!(card.at("def"), &Value::str("plan"));
    assert_eq!(card.at("text").to_json(), r#"{"k":"str","v":"Pro"}"#);
    assert_eq!(card.at("style").at("base").at("tone"), &Value::str("accent"));
    assert_eq!(node(&p, &[0, 0]).at("text").to_json(), r#"{"k":"str","v":"20"}"#);
    assert_eq!(node(&p, &[0, 1]).at("type"), &Value::str("button"));
}

#[test]
fn to_wire_drops_keys_lines_and_empty_fields() {
    let c = done("card \"Hi\"\n  text \"a\"\n");
    assert_eq!(to_wire(&c.ir).to_json(), r#"{"type":"card","text":{"k":"str","v":"Hi"},"children":[{"type":"text","text":{"k":"str","v":"a"}}]}"#);
}

#[test]
fn diagnostics_say_what_was_skipped() {
    let c = done("card ~\n  blink\n  text \"x\" +nope :sideways\n");
    let msgs: Vec<String> = c.report.at("diagnostics").as_arr().unwrap().iter().map(|d| d.at("message").text()).collect();
    assert_eq!(msgs, ["unexpected '~' ignored", "unknown component 'blink', drawn as a box", "unknown behavior +nope", "unknown state :sideways"]);
}

#[test]
fn host_data_and_data_fences() {
    let mut data = Obj::new();
    data.define("rows", Value::Arr(vec![Value::Num(1.0)]));
    data.define("other", Value::Arr(vec![]));
    let c = compile("data @rows\n  ```json\n  [{\"a\": 1}]\n  ```\nlist @rows\n  text ^a\n", &Options { data: Some(data), final_: true });
    assert_eq!(c.ir.at("data").to_json(), r#"{"rows":[{"a":1}],"other":[]}"#);
}

#[test]
fn javascript_numbers() {
    for (x, s) in [
        (0.0, "0"),
        (-0.0, "0"),
        (1.0, "1"),
        (0.1, "0.1"),
        (2.5, "2.5"),
        (1e21, "1e+21"),
        (1e20, "100000000000000000000"),
        (123456789012345680000.0, "123456789012345680000"),
        (1e-7, "1e-7"),
        (0.000001, "0.000001"),
        (1.5e-10, "1.5e-10"),
        (333333333333333300000.0, "333333333333333300000"),
        (f64::NAN, "NaN"),
    ] {
        assert_eq!(js::num_to_string(x), s);
    }
}

#[test]
fn javascript_object_key_order() {
    let mut o = Obj::new();
    for k in ["b", "2", "a", "1", "01", "__proto__"] {
        o.set(k, Value::Num(1.0));
    }
    o.define("__proto__", Value::Num(2.0));
    let keys: Vec<&String> = o.keys().collect();
    assert_eq!(keys, ["1", "2", "b", "a", "01", "__proto__"]);
    let parsed = jot::json::parse(r#"{"b":1,"2":2,"a":3,"1":4,"__proto__":5,"b":6}"#).unwrap();
    assert_eq!(parsed.to_json(), r#"{"1":4,"2":2,"b":6,"a":3,"__proto__":5}"#);
}

#[test]
fn an_option_that_starts_with_a_digit_is_one_label() {
    let c = done("segmented #r 7d | 30d | 90d =30d\nsegmented #q a | 1000+ | b\nselect #m 2026-07 | 2026-08\nsegmented #s 1x|2x\nsegmented #n 1 | 2.5 | 3\n");
    let opts = |i: usize| node(&c, &[i]).at("options").to_json();
    assert_eq!(opts(0), r#"["7d","30d","90d"]"#);
    assert!(node(&c, &[0]).at("value").is_undefined());
    assert_eq!(c.ir.at("state").at("r").at("default"), &Value::str("30d"));
    assert_eq!(opts(1), r#"["a","1000+","b"]"#);
    assert_eq!(opts(2), r#"["2026-07","2026-08"]"#);
    assert_eq!(c.ir.at("state").at("m").at("default"), &Value::str("2026-07"));
    assert_eq!(opts(3), r#"["1x","2x"]"#);
    assert_eq!(opts(4), r#"["1","2.5","3"]"#);
    // outside an option list a number reads as before
    let s = done("slider #v 1..10=3\nprogress 75\n");
    assert_eq!(node(&s, &[0]).at("range").to_json(), "[1,10]");
    assert_eq!(s.ir.at("state").at("v").at("default"), &Value::Num(3.0));
    assert_eq!(node(&s, &[1]).at("value").to_json(), r#"{"k":"num","v":75}"#);
}

#[test]
fn a_def_instance_keeps_its_collection() {
    let c = done("def plist\n  list\n    text ^name\nplist @people\n");
    assert_eq!(node(&c, &[0]).at("type"), &Value::str("list"));
    assert_eq!(node(&c, &[0]).at("bind"), &Value::str("people"));
    assert_eq!(node(&c, &[0, 0]).at("value").to_json(), r#"{"k":"field","name":"name"}"#);
    // a parameter that holds a collection: the instance's, else the def's default
    let p = done("def plist rows:@x\n  list ^rows\n    text ^name\nplist rows:@people\nplist\n");
    assert_eq!(node(&p, &[0]).at("bind"), &Value::str("people"));
    assert!(node(&p, &[0]).at("options").is_undefined());
    assert_eq!(node(&p, &[1]).at("bind"), &Value::str("x"));
}

#[test]
fn checks_hold_a_list() {
    let c = done("checks #c a | b | c =\"a,b\"\nchecks #d x | y =x\nchecks #e x | y\n");
    let d = |id: &str| c.ir.at("state").at(id).at("default").to_json();
    assert_eq!(d("c"), r#"["a","b"]"#);
    assert_eq!(d("d"), r#"["x"]"#);
    assert_eq!(d("e"), "[]");
    assert_eq!(c.ir.at("state").at("c").at("kind"), &Value::str("list"));
    let msgs = to_a2ui(&c.ir, None);
    assert_eq!(msgs.as_arr().unwrap()[0].at("createSurface").at("dataModel").at("c").to_json(), r#"["a","b"]"#);
}

#[test]
fn multiple_select_and_toggles_hold_a_list() {
    let c = done("select #s multiple a | b | c =\"a,b\"\nselect #m multiple a | b\ntoggles #t bold | italic multiple =bold\nselect #one a | b\ntoggles #k x | y\n");
    let st = |id: &str| c.ir.at("state").at(id);
    assert_eq!(st("s").at("default").to_json(), r#"["a","b"]"#);
    assert_eq!(st("m").at("default").to_json(), "[]");
    assert_eq!(st("t").at("default").to_json(), r#"["bold"]"#);
    assert_eq!(st("s").at("kind"), &Value::str("list"));
    assert_eq!(st("t").at("kind"), &Value::str("list"));
    // one value without `multiple`, as before
    assert_eq!(st("one").at("default"), &Value::str("a"));
    assert_eq!(st("one").at("kind"), &Value::str("string"));
    assert_eq!(st("k").at("kind"), &Value::str("order"));
}

#[test]
fn tabs_with_no_default_start_on_none() {
    let c = done("tabs #view\n  tab \"One\"\n  tab \"Two\"\ntabs #t =two\n  tab \"Two\"\ninput #name\nsegmented #s a | b\n");
    let d = |id: &str| c.ir.at("state").at(id).at("default").clone();
    assert_eq!(d("view"), Value::Null);
    assert_eq!(d("t"), Value::str("two"));
    assert_eq!(d("name"), Value::str(""));
    assert_eq!(d("s"), Value::str("a"));
}

#[test]
fn at_name_reads_the_data_model_in_value_elements_props_and_strings() {
    let c = done("title @day\nmeter @load / @cores\ntext \"# {@day}\"\ntimer asof:@asOf left:^remainingMs\ncol @line\n  text ^label\nstatus @line.label detail:@line.detail\n");
    // an element that shows one value reads it, and binds nothing
    assert_eq!(node(&c, &[0]).at("value").to_json(), r#"{"k":"state","id":"day"}"#);
    assert!(node(&c, &[0]).at("bind").is_undefined());
    assert_eq!(node(&c, &[1]).at("value").to_json(), r#"{"k":"bin","op":"/","a":{"k":"state","id":"load"},"b":{"k":"state","id":"cores"}}"#);
    assert_eq!(node(&c, &[2]).at("text").to_json(), r##"{"k":"tpl","parts":["# ",{"k":"state","id":"day"}]}"##);
    assert_eq!(node(&c, &[3]).at("props").at("asof").to_json(), r#"{"k":"state","id":"asOf"}"#);
    assert_eq!(node(&c, &[3]).at("props").at("left").to_json(), r#"{"k":"field","name":"remainingMs"}"#);
    // a container still binds (an object is one row)
    assert_eq!(node(&c, &[4]).at("bind"), &Value::str("line"));
    assert_eq!(node(&c, &[5]).at("value").to_json(), r#"{"k":"state","id":"line.label"}"#);
    // on the wire a dotted name is a JSON pointer
    let msgs = to_a2ui(&c.ir, None);
    let comps = msgs.as_arr().unwrap()[0].at("createSurface").at("components").as_arr().unwrap().clone();
    let status = comps.iter().find(|x| x.at("component").as_str() == Some("Status")).unwrap();
    assert_eq!(status.at("value").to_json(), r#"{"@path":"/line/label"}"#);
    let text = comps.iter().find(|x| x.at("text").to_json().contains("${/day}"));
    assert!(text.is_some());
}

#[test]
fn a_data_fence_keeps_an_object_as_one_value() {
    let c = done("data @line\n  ```json\n  {\"label\": \"Delta\", \"cells\": [{\"id\": 1}]}\n  ```\ndata @rows\n  ```json\n  [{\"a\": 1}]\n  ```\n");
    assert_eq!(c.ir.at("data").at("line").at("label"), &Value::str("Delta"));
    assert_eq!(c.ir.at("data").at("rows").as_arr().unwrap().len(), 1);
}

#[test]
fn a_block_right_after_what_lacks_one_is_its_body() {
    // As written by a model that doesn't indent it: beside it, or at the margin.
    let c = done("col\n  canvas h:[200px]\n  ```js\n  frame(() => 0)\n  ```\n  chart @rows\n```vega-lite\n{}\n```\n  text \"after\"\n");
    let col = node(&c, &[0]);
    assert_eq!(col.at("children").as_arr().unwrap().len(), 3);
    assert_eq!(node(&c, &[0, 0]).at("escape").at("source"), &Value::str("frame(() => 0)"));
    assert_eq!(node(&c, &[0, 1]).at("escape").at("lang"), &Value::str("vega-lite"));
    // One that has its block, or takes another language, leaves the next one alone.
    let c = done("canvas\n  ```js\n  1\n  ```\n```js\n2\n```\nshader\n```css\np {}\n```\nmarkdown ^notes\n```md\nalone\n```\n");
    let kinds: Vec<&str> = c.ir.at("nodes").as_arr().unwrap().iter().map(|n| n.at("type").as_str().unwrap()).collect();
    assert_eq!(kinds, ["canvas", "logic", "shader", "style", "markdown", "markdown"]);
}

#[test]
fn a_markdown_fence_is_the_body_of_its_markdown() {
    let c = done("markdown\n  ```md\n  # Hi\n  - one\n  ```\n```md\nalone\n```\n");
    assert_eq!(node(&c, &[0]).at("type"), &Value::str("markdown"));
    assert_eq!(node(&c, &[0]).at("escape").at("lang"), &Value::str("md"));
    assert_eq!(node(&c, &[1]).at("type"), &Value::str("markdown"));
}

#[test]
fn new_states_and_component_flags() {
    let c = done("text \"x\" :running tone:accent\nmodel src:\"a.stl\" autorotate live !part_build\nfeed tool:camera interactive !browser_input\n");
    assert_eq!(node(&c, &[0]).at("style").at("states").at("running").at("tone"), &Value::str("accent"));
    assert_eq!(node(&c, &[1]).at("props").at("autorotate"), &Value::Bool(true));
    assert_eq!(node(&c, &[1]).at("props").at("live"), &Value::Bool(true));
    assert!(node(&c, &[1]).at("options").is_undefined());
    assert_eq!(node(&c, &[2]).at("props").at("interactive"), &Value::Bool(true));
    assert!(c.report.at("diagnostics").as_arr().unwrap().iter().all(|d| d.at("level").as_str() == Some("info")));
}

#[test]
fn an_option_with_a_leading_zero_keeps_its_digits() {
    let c = done("color #c swatches 000000 | FFFFFF | 1E5AC8 | 0077CC\nslider #n 0..10 =05\n");
    let opts: Vec<String> = node(&c, &[0]).at("options").as_arr().unwrap().iter().map(|o| o.as_str().unwrap().to_string()).collect();
    assert_eq!(opts, ["000000", "FFFFFF", "1E5AC8", "0077CC"]);
    assert_eq!(node(&c, &[1]).at("range").to_json(), "[0,10]");
}

#[test]
fn a_control_with_its_id_reads_an_at_name_as_its_options() {
    let c = done("select #pick @fruits \"Fruit\"\nselect @fruits #pick2\nselect @size\n");
    assert_eq!(node(&c, &[0]).at("id"), &Value::str("pick"));
    assert_eq!(node(&c, &[0]).at("bind"), &Value::str("fruits"));
    assert_eq!(node(&c, &[1]).at("id"), &Value::str("pick2"));
    assert_eq!(node(&c, &[1]).at("bind"), &Value::str("fruits"));
    // alone, @size is still the control's own value (and says so)
    assert_eq!(node(&c, &[2]).at("id"), &Value::str("size"));
    assert!(node(&c, &[2]).at("bind").is_undefined());
    let msgs: Vec<String> = c.report.at("diagnostics").as_arr().unwrap().iter().map(|d| d.at("message").text()).collect();
    assert_eq!(msgs, vec!["@size on a select read as #size".to_string()]);
}

#[test]
fn two_lone_reads_are_the_label_then_the_value() {
    let a = done("kv @facts\n  item ^label ^value\n");
    let b = done("kv @facts\n  item \"{^label}\" ^value\n");
    assert_eq!(node(&a, &[0, 0]).at("text").to_json(), node(&b, &[0, 0]).at("text").to_json());
    assert_eq!(node(&a, &[0, 0]).at("value").to_json(), node(&b, &[0, 0]).at("value").to_json());
    // a read in math, or after a label, is still the one value
    let m = done("item \"Used\" ^used\nmeter ^used / ^total\n");
    assert_eq!(node(&m, &[0]).at("text").to_json(), r#"{"k":"str","v":"Used"}"#);
    assert!(node(&m, &[1]).at("text").is_undefined());
}

#[test]
fn a_controls_second_read_is_its_words() {
    let a = done("col @todos\n  checkbox ^done ^label\n  slider ^at ^name min:0\n");
    let b = done("col @todos\n  checkbox ^done \"{^label}\"\n  slider ^at \"{^name}\" min:0\n");
    assert_eq!(to_a2ui(&a.ir, None).to_json(), to_a2ui(&b.ir, None).to_json());
}

#[test]
fn an_events_second_read_is_its_detail() {
    let a = done("timeline @steps\n  event ^title ^detail time:^at\n");
    let b = done("timeline @steps\n  event \"{^title}\" \"{^detail}\" time:^at\n");
    assert_eq!(to_a2ui(&a.ir, None).to_json(), to_a2ui(&b.ir, None).to_json());
}

#[test]
fn a_field_then_a_string_are_the_name_and_a_line_about_it() {
    for ty in ["item", "event", "step", "title", "empty"] {
        let a = done(&format!("col @people\n  {ty} ^name \"by {{^who}}\" icon:sun\n"));
        let b = done(&format!("col @people\n  {ty} \"{{^name}}\" \"by {{^who}}\" icon:sun\n"));
        assert_eq!(to_a2ui(&a.ir, None).to_json(), to_a2ui(&b.ir, None).to_json(), "{ty}");
    }
    // What a control holds or a button sends comes before its words.
    let c = done("col @people\n  checkbox ^here \"Here\" \"since {^when}\"\n  button ^id \"Open\" \"now\"\n");
    for (i, words) in [(0, "Here"), (1, "Open")] {
        assert!(!node(&c, &[0, i]).at("value").is_undefined());
        assert_eq!(node(&c, &[0, i]).at("text").at("v"), &Value::str(words));
        assert!(!node(&c, &[0, i]).at("props").at("sub").is_undefined());
    }
}

#[test]
fn a_field_alone_is_what_a_button_says() {
    for ty in ["button", "link href:^page", "event", "step", "empty"] {
        let a = done(&format!("col @people\n  {} ^name icon:sun !go\n", ty));
        let b = done(&format!("col @people\n  {} \"{{^name}}\" icon:sun !go\n", ty));
        assert_eq!(to_a2ui(&a.ir, None).to_json(), to_a2ui(&b.ir, None).to_json(), "{ty}");
    }
    assert!(node(&done("col @people\n  link ^page\n"), &[0, 0]).at("text").is_undefined(), "where it goes");
}

#[test]
fn a_props_string_is_as_written() {
    let c = done("list @rooms\n  link \"See\" href:\"/rooms/{^id}\"\n  button \"Copy\" copy:\"{^id}\"\n  text \"{^id}\" tip:\"{ }\"\n");
    let said: Vec<String> = c.report.at("diagnostics").as_arr().unwrap().iter().map(|d| d.at("message").text()).collect();
    assert!(said.len() == 1 && said[0].starts_with("{^id} in href:"), "{said:?}");
}

#[test]
fn a_menu_lists_its_rows() {
    let c = done("menu \"Go to\" @places\n  item \"{^name}\" !go\n");
    assert_eq!(node(&c, &[0]).at("bind"), &Value::str("places"));
    assert!(node(&c, &[0]).at("id").is_undefined());
    let held = done("menu \"Go to\" #open @places\n  item \"{^name}\" !go\n");
    assert_eq!(node(&held, &[0]).at("bind"), &Value::str("places"));
    assert_eq!(node(&held, &[0]).at("id"), &Value::str("open"));
}

#[test]
fn a_multiple_combobox_holds_a_list() {
    let c = done("combobox #langs multiple =Rust \"Languages\"\ncombobox #one =Go\n");
    assert_eq!(c.ir.at("state").at("langs").at("kind"), &Value::str("list"));
    assert_eq!(c.ir.at("state").at("langs").at("default").to_json(), r#"["Rust"]"#);
    assert_eq!(c.ir.at("state").at("one").at("default"), &Value::str("Go"));
}

#[test]
fn an_id_named_like_a_collection_warns() {
    let c = done("select #fruits a | b\nlist @fruits\n  text ^name\n");
    let warns: Vec<String> = c.report.at("diagnostics").as_arr().unwrap().iter().filter(|d| d.at("level").as_str() == Some("warn")).map(|d| d.at("message").text()).collect();
    assert_eq!(warns.len(), 1);
    assert!(warns[0].starts_with("#fruits shares its name with the collection @fruits"));
    let ok = done("select #pick a | b\nlist @fruits\n  text ^name\n");
    assert!(ok.report.at("diagnostics").as_arr().unwrap().iter().all(|d| d.at("level").as_str() != Some("warn")));
}
