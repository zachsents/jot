// The Jot models (jot-2b, jot-0.8b): their Hugging Face repos, how to prompt them, and their eval numbers
// (from the training repo's results/numbers.json: 300 held-out test requests against Claude Sonnet 5.5
// with Jot's live prompt; speed is the median of 30 requests, one at a time).

export const HF = {
  big: "https://huggingface.co/zachsents/jot-2b",
  small: "https://huggingface.co/zachsents/jot-0.8b",
}

export interface BrowserModel {
  id: "small" | "big"
  name: string
  repo: string
  file: string
  /** the commit the demo loads, so a cached copy of an older version is never reused */
  rev: string
  /** the GGUF's size, for the download warning */
  mb: number
}

export const BROWSER_MODELS: BrowserModel[] = [
  { id: "small", name: "jot-0.8b", repo: "zachsents/jot-0.8b", file: "jot-0.8b-q8_0.gguf", rev: "3f8acbfec69d644efd3188756dc9c8761d51178e", mb: 812 },
  { id: "big", name: "jot-2b", repo: "zachsents/jot-2b", file: "jot-2b-q8_0.gguf", rev: "7b2afc58fa6296e19c1e890c7a9b703e3fe97c49", mb: 2012 },
]

export const SYSTEM_LINE = "You write Jot UI for the request."

export const ggufUrl = (m: BrowserModel) => `https://huggingface.co/${m.repo}/resolve/${m.rev}/${m.file}`

/** The prompt exactly as the models were trained on it: Qwen's chat markers, no thinking block. */
export const modelPrompt = (brief: string) => `<|im_start|>system\n${SYSTEM_LINE}<|im_end|>\n<|im_start|>user\n${brief.trim()}<|im_end|>\n<|im_start|>assistant\n`

export interface QualityRow {
  name: string
  link?: string
  compiles: number
  valid: number
  judgeMean: number
  judge4plus: number
  /** side by side against Sonnet: wins or ties, % */
  winOrTie?: number
  wins?: number
  ties?: number
  losses?: number
}

export const QUALITY: QualityRow[] = [
  { name: "jot-2b", link: HF.big, compiles: 97.0, valid: 93.0, judgeMean: 3.11, judge4plus: 31.7, winOrTie: 47.3, wins: 134, ties: 8, losses: 158 },
  { name: "jot-0.8b", link: HF.small, compiles: 96.0, valid: 91.3, judgeMean: 2.88, judge4plus: 25.0, winOrTie: 36.0, wins: 96, ties: 12, losses: 192 },
  { name: "Claude Sonnet 5.5", compiles: 91.3, valid: 77.7, judgeMean: 3.05, judge4plus: 30.0 },
]

export interface SpeedRow {
  name: string
  where: string
  firstToken: number
  firstLine: number
  whole: number
  tokS: number
  estimated?: boolean
}

export const SPEED: SpeedRow[] = [
  { name: "Claude Sonnet 5.5", where: "Anthropic API", firstToken: 841, firstLine: 1256, whole: 9019, tokS: 147, estimated: true },
  { name: "jot-2b", where: "A100, vLLM", firstToken: 34, firstLine: 111, whole: 1657, tokS: 281 },
  { name: "jot-0.8b", where: "A100, vLLM", firstToken: 30, firstLine: 74, whole: 989, tokS: 485 },
  { name: "jot-2b", where: "M4 Mac mini, llama.cpp Q8_0", firstToken: 211, firstLine: 660, whole: 10182, tokS: 46 },
  { name: "jot-0.8b", where: "M4 Mac mini, llama.cpp Q8_0", firstToken: 92, firstLine: 313, whole: 5093, tokS: 100 },
]

/** How the training set grew, and what the 2B scored at each size. */
export const DATA_STEPS = [
  { samples: 1423, judgeMean: 2.58, winOrTie: 24.7 },
  { samples: 6428, judgeMean: 2.89, winOrTie: 37.0 },
  { samples: 8897, judgeMean: 2.99, winOrTie: 37.3 },
  { samples: 19804, judgeMean: 3.11, winOrTie: 47.3 },
]

export interface SideBySide {
  id: string
  verdict: "student" | "big"
  w: number
  h: number
  brief: string
}

/** Eight test requests, picked at random in the same mix of verdicts as the whole test set. */
export const SIDE_BY_SIDE: SideBySide[] = [
  { id: "test-1-0", verdict: "student", w: 1156, h: 877, brief: "Book a thermostat installer: open slots by day, a note for the gate code, confirm only after approval" },
  { id: "test-10-0", verdict: "big", w: 1156, h: 771, brief: "A speaker group with a group volume slider, play and pause, and a mute switch per speaker" },
  { id: "test-6-18", verdict: "student", w: 1252, h: 913, brief: "Teaching staff directory with search, a department filter and office hours in a popover" },
  { id: "test-10-19", verdict: "big", w: 1052, h: 802, brief: "Changelog timeline for a CLI release" },
  { id: "test-1-12", verdict: "student", w: 1156, h: 928, brief: "IT purchase cart with quantity steppers, a running total, a promo code and a shipping choice" },
  { id: "test-14-16", verdict: "big", w: 1412, h: 943, brief: "Studio audio file list with search, a type filter, sorting and multi-select" },
  { id: "test-8-11", verdict: "student", w: 1564, h: 763, brief: "Side-by-side diff of a job posting, added lines in green and removed in red" },
  { id: "test-8-12", verdict: "big", w: 1252, h: 1353, brief: "Audit log of patient record access: filter chips, a search box, a timeline grouped by day" },
]

export const DEMO_BRIEFS = [
  "my todo list for this week, let me check things off and see what's overdue",
  "a tip calculator: bill amount, a tip percent slider, and split it between people",
  "a pomodoro timer with start, pause and reset, and how many sessions I've done today",
  "pick a delivery time slot for tomorrow and confirm it",
]
