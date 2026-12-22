//! What canvases cost: `cargo run --release --example time -- <folder>`, over the cases
//! `scripts/canvases.ts` made. For each: ms to start it (its engine, its script, its first drawing), and for
//! each frame after.

use std::time::Instant;

use jiff::tz::TimeZone;
use jot_blocks::Clock;
use jot_blocks::canvas::{Canvas, Frame};
use serde_json::Value;

fn main() {
    let dir = std::env::args().nth(1).expect("which folder?");
    let mut cases: Vec<_> = std::fs::read_dir(&dir).unwrap().map(|e| e.unwrap().path()).filter(|p| p.to_string_lossy().ends_with(".json") && !p.to_string_lossy().contains(".dark")).collect();
    cases.sort();
    let from = Instant::now();
    Canvas::start("", &Value::Null, Default::default(), Clock::local(TimeZone::UTC), 1., 1.);
    println!("the first canvas in a process: {:.1} ms", from.elapsed().as_secs_f64() * 1e3);
    for file in cases {
        let case: Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
        let n = |k: &str| case[k].as_f64().unwrap() as f32;
        let frame = |t: f64| Frame { t, w: n("w"), h: n("h"), scale: 2. };
        let mut starts = vec![];
        let mut c = None;
        for _ in 0..8 {
            let from = Instant::now();
            let (mut v, _) = Canvas::start(case["script"].as_str().unwrap(), &case["state"], serde_json::from_value(case["colors"].clone()).unwrap(), Clock::local(TimeZone::UTC), n("w"), n("h"));
            v.frame(&frame(0.));
            starts.push(from.elapsed().as_secs_f64() * 1e3);
            c = Some(v);
        }
        let mut c = c.unwrap();
        let mut frames = vec![];
        for i in 1..=120 {
            // a clock's hands move once a second: each frame here is the next second's
            let from = Instant::now();
            c.frame(&frame(f64::from(i)));
            frames.push(from.elapsed().as_secs_f64() * 1e3);
        }
        for v in [&mut starts, &mut frames] {
            v.sort_by(f64::total_cmp);
        }
        println!("{:24} start {:6.2} ms, frame {:6.2} ms (worst {:.2})", case["name"].as_str().unwrap(), starts[4], frames[60], frames[119]);
    }
}
