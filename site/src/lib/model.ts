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
  /** the GGUF's size, for the download warning */
  mb: number
}

export const BROWSER_MODELS: BrowserModel[] = [
  { id: "small", name: "jot-0.8b", repo: "zachsents/jot-0.8b", file: "jot-0.8b-q8_0.gguf", mb: 812 },
  { id: "big", name: "jot-2b", repo: "zachsents/jot-2b", file: "jot-2b-q8_0.gguf", mb: 2012 },
]

export const SYSTEM_LINE = "You write Jot UI for the request."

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
  { name: "jot-2b", link: HF.big, compiles: 98.0, valid: 89.3, judgeMean: 2.99, judge4plus: 28.7, winOrTie: 37.3, wins: 103, ties: 9, losses: 188 },
  { name: "jot-0.8b", link: HF.small, compiles: 98.0, valid: 87.7, judgeMean: 2.66, judge4plus: 18.7, winOrTie: 30.3, wins: 82, ties: 9, losses: 209 },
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
  { name: "jot-2b", where: "A100, vLLM", firstToken: 38, firstLine: 109, whole: 1818, tokS: 282 },
  { name: "jot-0.8b", where: "A100, vLLM", firstToken: 36, firstLine: 79, whole: 794, tokS: 488 },
  { name: "jot-2b", where: "M4 Mac mini, llama.cpp Q8_0", firstToken: 198, firstLine: 650, whole: 11202, tokS: 45 },
  { name: "jot-0.8b", where: "M4 Mac mini, llama.cpp Q8_0", firstToken: 100, firstLine: 318, whole: 3919, tokS: 99 },
]

/** How the training set grew, and what the 2B scored at each size. */
export const DATA_STEPS = [
  { samples: 1423, judgeMean: 2.58, winOrTie: 24.7 },
  { samples: 6428, judgeMean: 2.89, winOrTie: 37.0 },
  { samples: 8897, judgeMean: 2.99, winOrTie: 37.3 },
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
  { id: "test-7-12", verdict: "student", w: 1156, h: 1018, brief: "Status of a battery storage inverter with a chart, mode controls and an emergency shutdown" },
  { id: "test-2-18", verdict: "big", w: 892, h: 512, brief: "Contact card for a plant supervisor with call and email buttons" },
  { id: "test-9-10", verdict: "student", w: 1156, h: 729, brief: "Feedback form for a hotel stay, with a star rating" },
  { id: "test-5-15", verdict: "big", w: 1156, h: 893, brief: "Feature flag panel with switches, badges and a rollout slider" },
  { id: "test-0-19", verdict: "student", w: 1156, h: 630, brief: "Seed rate calculator: pick a crop, enter acres, see seed and cost" },
  { id: "test-5-19", verdict: "big", w: 1468, h: 741, brief: "Side-by-side diff of a contract clause with accept and reject buttons" },
  { id: "test-0-8", verdict: "big", w: 1156, h: 1089, brief: "Shipping form prefilled from saved addresses, with a speed choice" },
  { id: "test-4-1", verdict: "big", w: 1252, h: 2029, brief: "Search results for relocation housing with filters, sorting and cards" },
]

export const DEMO_BRIEFS = [
  "my todo list for this week, let me check things off and see what's overdue",
  "a tip calculator: bill amount, a tip percent slider, and split it between people",
  "a pomodoro timer with start, pause and reset, and how many sessions I've done today",
  "pick a delivery time slot for tomorrow and confirm it",
]
