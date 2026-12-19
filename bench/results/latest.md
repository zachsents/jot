# Jot benchmark results

Measured 2026-12-19T03:05:50.222Z. Tokenizers: Claude tokenizer (claude-sonnet-5.5, Messages API usage.input_tokens) (primary), o200k_base (tiktoken) (cross-check).

The JSX/MDX baselines are hand-written (idiomatic React with a headless component library), so they're a fair guess at what a model writes, not a measurement of one. The A2UI column is the same widget as the A2UI v1.0 JSON Jot compiles to, which is what an agent writes for Switch today. The Intelligent UI column is OpenAI's ChatGPT format (Markdown + JSX primitives + JS), reconstructed from their article; bench/iui/FORMAT.md marks every rule as stated or guessed, and guesses lean toward fewer tokens. Host data is passed to every form the same way and never counted.

## Aggregate

| Tokenizer | Jot | JSX | Intelligent UI | A2UI JSON | Tree IR JSON | saved vs JSX | saved vs Intelligent UI | saved vs A2UI |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Claude | 7497 | 25703 | 9548 | 20209 | 17412 | **71%** | **21%** | **63%** |
| o200k | 5411 | 16841 | 6724 | 13187 | 10912 | **68%** | **20%** | **59%** |

## Scenarios

| Scenario | Jot | JSX | IUI | A2UI | vs JSX | vs IUI | vs A2UI | o200k Jot/JSX/IUI/A2UI | renders clean | behaviors |
|---|---:|---:|---:|---:|---:|---:|---:|---|---|---|
| App settings | 509 | 1686 | 638 | 1541 | 70% | 20% | 67% | 365/1115/451/998 | – | – |
| Music player | 826 | 1714 | 874 | 1886 | 52% | 5% | 56% | 603/1145/614/1240 | – | – |
| Team calendar | 281 | 1088 | 422 | 1032 | 74% | 33% | 73% | 215/725/322/686 | – | – |
| Chat thread | 313 | 1087 | 391 | 951 | 71% | 20% | 67% | 227/682/279/615 | – | – |
| Sign-up form | 436 | 1903 | 528 | 1126 | 77% | 17% | 61% | 308/1205/373/722 | – | – |
| Product card | 382 | 1560 | 435 | 1108 | 76% | 12% | 66% | 272/1064/318/731 | – | – |
| Checkout | 660 | 2310 | 818 | 2163 | 71% | 19% | 69% | 474/1527/567/1417 | – | – |
| Todo list | 407 | 1686 | 494 | 1062 | 76% | 18% | 62% | 305/1062/363/695 | – | – |
| Sales dashboard | 213 | 1541 | 461 | 705 | 86% | 54% | 70% | 155/989/333/466 | – | – |
| Kanban board | 486 | 1542 | 424 | 1511 | 68% | -15% | 68% | 347/1011/307/967 | – | – |
| File browser | 749 | 1739 | 763 | 1540 | 57% | 2% | 51% | 531/1126/523/997 | – | – |
| Pricing plans | 475 | 1118 | 503 | 1691 | 58% | 6% | 72% | 339/726/350/1109 | – | – |
| Onboarding stepper | 343 | 2731 | 674 | 1059 | 87% | 49% | 68% | 236/1850/475/660 | – | – |
| Growth model | 1187 | 2116 | 1785 | 1891 | 44% | 34% | 37% | 869/1445/1212/1270 | – | – |
| Orders table | 230 | 1882 | 338 | 943 | 88% | 32% | 76% | 165/1169/237/614 | – | – |

## Stress tests

| Test | Passed | Time | Notes |
|---|---|---:|---|
| Adversarial and malformed input fails gracefully | 13/13 | 23.1s |  |
| Deeply nested tree (120 levels) | 5/5 | 0.8s |  |
| All escape hatches in one widget | 11/11 | 4.6s |  |
| Streaming: correct render at every token prefix | 2/2 | 1.1s |  |

## Live runs (real Claude, self-repair)

| Run | Model | Outcome | Repair retries | Time |
|---|---|---|---:|---:|
| Deliberately broken widget (4 failing blocks), repaired by the model | anthropic/claude-sonnet-5.5 | repaired | 1 | 11.0s |
| "The most complex widget you can make" | anthropic/claude-opus-5.5 | clean | 0 | 56.5s |
| Settings panel | anthropic/claude-sonnet-5.5 | clean | 0 | 11.0s |
| Kanban board | anthropic/claude-sonnet-5.5 | clean | 0 | 11.7s |
| Shader hero | anthropic/claude-sonnet-5.5 | clean | 0 | 9.3s |
