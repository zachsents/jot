# Jot benchmark results

Measured 2026-12-19T02:43:08.501Z. Tokenizers: Claude tokenizer (claude-sonnet-5.5, Messages API usage.input_tokens) (primary), o200k_base (tiktoken), cross-check (cross-check).

The JSX/MDX baselines are hand-written (idiomatic React with a headless component library), so they're a fair guess at what a model writes, not a measurement of one. The A2UI column is the same widget as the A2UI v1.0 JSON Jot compiles to, which is what an agent writes for Switch today. Host data is passed to every form the same way and never counted.

## Aggregate

| Tokenizer | Jot | JSX/MDX | A2UI JSON | Tree IR JSON | saved vs JSX | saved vs A2UI |
|---|---:|---:|---:|---:|---:|---:|
| Claude | 7497 | 25703 | 20209 | 17412 | **71%** | **63%** |
| o200k | 5411 | 16841 | 13187 | 10912 | **68%** | **59%** |

## Scenarios

| Scenario | Jot | JSX | A2UI | vs JSX | vs A2UI | o200k Jot/JSX/A2UI | renders clean | behaviors |
|---|---:|---:|---:|---:|---:|---|---|---|
| App settings | 509 | 1686 | 1541 | 70% | 67% | 365/1115/998 | – | – |
| Music player | 826 | 1714 | 1886 | 52% | 56% | 603/1145/1240 | – | – |
| Team calendar | 281 | 1088 | 1032 | 74% | 73% | 215/725/686 | – | – |
| Chat thread | 313 | 1087 | 951 | 71% | 67% | 227/682/615 | – | – |
| Sign-up form | 436 | 1903 | 1126 | 77% | 61% | 308/1205/722 | – | – |
| Product card | 382 | 1560 | 1108 | 76% | 66% | 272/1064/731 | – | – |
| Checkout | 660 | 2310 | 2163 | 71% | 69% | 474/1527/1417 | – | – |
| Todo list | 407 | 1686 | 1062 | 76% | 62% | 305/1062/695 | – | – |
| Sales dashboard | 213 | 1541 | 705 | 86% | 70% | 155/989/466 | – | – |
| Kanban board | 486 | 1542 | 1511 | 68% | 68% | 347/1011/967 | – | – |
| File browser | 749 | 1739 | 1540 | 57% | 51% | 531/1126/997 | – | – |
| Pricing plans | 475 | 1118 | 1691 | 58% | 72% | 339/726/1109 | – | – |
| Onboarding stepper | 343 | 2731 | 1059 | 87% | 68% | 236/1850/660 | – | – |
| Growth model | 1187 | 2116 | 1891 | 44% | 37% | 869/1445/1270 | – | – |
| Orders table | 230 | 1882 | 943 | 88% | 76% | 165/1169/614 | – | – |

## Stress tests

| Test | Passed | Time | Notes |
|---|---|---:|---|
| Adversarial and malformed input fails gracefully | 13/13 | 23.1s |  |
| Deeply nested tree (120 levels) | 5/5 | 0.8s |  |
| All escape hatches in one widget | 11/11 | 4.6s |  |
| Streaming: correct render at every token prefix | 2/2 | 1.1s |  |
