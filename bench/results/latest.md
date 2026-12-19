# Jot benchmark results

Measured 2026-12-19T01:48:19.791Z. Tokenizers: Claude tokenizer (claude-sonnet-5.5, Messages API usage.input_tokens) (primary), o200k_base (tiktoken), cross-check (cross-check).

The JSX/MDX baselines are hand-written (idiomatic React with a headless component library), so they're a fair guess at what a model writes, not a measurement of one. The A2UI column is the same widget as the A2UI v1.0 JSON Jot compiles to, which is what an agent writes for Switch today. Host data is passed to every form the same way and never counted.

## Stress tests

| Test | Passed | Time | Notes |
|---|---|---:|---|
| Adversarial and malformed input fails gracefully | 13/13 | 23.1s |  |
| Deeply nested tree (120 levels) | 5/5 | 0.8s |  |
| All escape hatches in one widget | 11/11 | 4.6s |  |
| Streaming: correct render at every token prefix | 2/2 | 1.1s |  |
