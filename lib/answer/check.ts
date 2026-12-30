import type { ErrorTag, FormIndex } from "@/lib/content/schema"
import { CONTRACTIONS } from "./contractions"
import { editDistance, fold, tokenize } from "./normalize"
import { compareForms, type Features } from "./tags"

export type Verdict = "correct" | "minor" | "wrong"

export interface Issue {
  tag: ErrorTag
  /** What the learner wrote. */
  actual?: string
  /** What the solution has at this position. */
  expected?: string
  lemma?: string
  actualFeatures?: Features
  expectedFeatures?: Features
  /** Preposition directly governing the expected word. */
  governor?: string
}

export interface CheckResult {
  verdict: Verdict
  /** The accepted answer closest to the input. */
  solution: string
  issues: Issue[]
}

const MINOR: ReadonlySet<ErrorTag> = new Set<ErrorTag>(["accent", "typo"])

/** Prepositions with one fixed case, plus í/á, which take both. */
export const GOVERNMENT: Record<string, ("ÞF" | "ÞGF" | "EF")[]> = {
  frá: ["ÞGF"], af: ["ÞGF"], að: ["ÞGF"], hjá: ["ÞGF"], úr: ["ÞGF"],
  um: ["ÞF"], gegnum: ["ÞF"], til: ["EF"], án: ["EF"],
  í: ["ÞF", "ÞGF"], á: ["ÞF", "ÞGF"], með: ["ÞF", "ÞGF"],
  við: ["ÞF", "ÞGF"], fyrir: ["ÞF", "ÞGF"], eftir: ["ÞF", "ÞGF"],
}

function compareWord(actual: string, expected: string, forms: FormIndex): Issue {
  const base = { actual, expected }
  if (fold(actual) === fold(expected)) return { tag: "accent", ...base }

  // One lemma in BÍN, but two words to a learner: who and what.
  if (expected === "hver" && actual === "hvað" || expected === "hvað" && actual === "hver") return { tag: "wrong-word", ...base }

  const a = forms[actual] ?? []
  const e = forms[expected] ?? []
  let closest: { issue: Issue; distance: number } | null = null
  for (const lemma of new Set(e.map(([l]) => l))) {
    const actualTags = a.filter(([l]) => l === lemma).map(([, t]) => t)
    if (actualTags.length === 0) continue
    const expectedTags = e.filter(([l]) => l === lemma).map(([, t]) => t)
    const cmp = compareForms(actualTags, expectedTags)
    // On a tie prefer nouns (plain tags such as "ÞFET") over adjectives:
    // "íslenska" next to "tala" is the language, not the adjective.
    const distance = cmp.distance + (expectedTags.some((t) => !t.includes("-")) ? 0 : 0.5)
    if (!closest || distance < closest.distance) {
      closest = {
        distance,
        issue: {
          tag: cmp.tag,
          ...base,
          lemma,
          actualFeatures: cmp.actual,
          expectedFeatures: cmp.expected,
        },
      }
    }
  }
  if (closest) return closest.issue
  // A real other word is not a typo, even if it is only one letter away.
  if (
    a.length === 0 &&
    expected.length >= 4 &&
    editDistance(fold(actual), fold(expected)) === 1
  ) {
    return { tag: "typo", ...base }
  }
  return { tag: "wrong-word", ...base }
}

const COST: Partial<Record<ErrorTag, number>> = { accent: 0.1, typo: 0.2, "wrong-word": 1.5 }
const substitutionCost = (issue: Issue) => COST[issue.tag] ?? 0.6

function align(input: string[], target: string[], forms: FormIndex) {
  const n = input.length
  const m = target.length
  const cost = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  const pair = (i: number, j: number): Issue | null =>
    input[i] === target[j] ? null : compareWord(input[i], target[j], forms)

  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      if (i === 0 || j === 0) {
        cost[i][j] = i + j
        continue
      }
      const issue = pair(i - 1, j - 1)
      cost[i][j] = Math.min(
        cost[i - 1][j - 1] + (issue ? substitutionCost(issue) : 0),
        cost[i - 1][j] + 1,
        cost[i][j - 1] + 1
      )
    }
  }

  const issues: Issue[] = []
  let i = n
  let j = m
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const issue = pair(i - 1, j - 1)
      const c = issue ? substitutionCost(issue) : 0
      if (Math.abs(cost[i][j] - cost[i - 1][j - 1] - c) < 1e-9) {
        if (issue) {
          const governor = target[j - 2]
          if (governor && issue.tag === "wrong-case" && GOVERNMENT[governor]) {
            issue.governor = governor
          }
          issues.unshift(issue)
        }
        i--
        j--
        continue
      }
    }
    if (i > 0 && Math.abs(cost[i][j] - cost[i - 1][j] - 1) < 1e-9) {
      issues.unshift({ tag: "extra-word", actual: input[--i] })
    } else {
      issues.unshift({ tag: "missing-word", expected: target[--j] })
    }
  }
  return { cost: cost[n][m], issues }
}

/** If only the order differs, report that instead of missing and extra words. */
function sameWordsReordered(input: string[], target: string[]): boolean {
  const key = (t: string[]) => t.map(fold).sort().join(" ")
  return (
    input.length === target.length &&
    key(input) === key(target) &&
    input.map(fold).join(" ") !== target.map(fold).join(" ")
  )
}

/** Words are compared in lowercase; messages should still say "Þýskalandi". */
function withOriginalCase(word: string, solution: string): string {
  const words = solution.split(/[^\p{L}]+/u)
  return words.find((w) => w !== words[0] && w.toLowerCase() === word) ?? word
}

function toWords(text: string): string[] {
  return tokenize(text).flatMap((w) => (CONTRACTIONS[w] ?? w).split(" "))
}

export function checkAnswer(
  input: string,
  accepted: string[],
  forms: FormIndex
): CheckResult {
  const words = toWords(input)
  let best: { cost: number; solution: string; issues: Issue[] } | null = null

  for (const solution of accepted) {
    const target = toWords(solution)
    const candidate = sameWordsReordered(words, target)
      ? { cost: 0.5, issues: [{ tag: "word-order" } as Issue] }
      : align(words, target, forms)
    if (!best || candidate.cost < best.cost - 1e-9) best = { ...candidate, solution }
  }

  const { solution } = best!
  const issues = best!.issues.map((i) =>
    i.expected ? { ...i, expected: withOriginalCase(i.expected, solution) } : i
  )
  const verdict: Verdict =
    issues.length === 0
      ? "correct"
      : issues.every((i) => MINOR.has(i.tag))
        ? "minor"
        : "wrong"
  return { verdict, solution, issues }
}
