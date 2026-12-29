import type { ErrorTag } from "@/lib/content/schema"

/** Grammatical features read from a BÍN tag such as "ÞGFET", "GM-FH-NT-1P-ET" or "FSB-KVK-NFET". */
export interface Features {
  case?: "NF" | "ÞF" | "ÞGF" | "EF"
  number?: "ET" | "FT"
  person?: "1P" | "2P" | "3P"
  gender?: "KK" | "KVK" | "HK"
  definite?: boolean
}

export function parseTag(tag: string): Features {
  const f: Features = {}
  for (const part of tag.split("-")) {
    const nominal = /^(NF|ÞF|ÞGF|EF)(ET|FT)?(gr)?\d?$/.exec(part)
    if (nominal) {
      f.case = nominal[1] as Features["case"]
      if (nominal[2]) f.number = nominal[2] as Features["number"]
      f.definite = Boolean(nominal[3])
    } else if (/^(ET|FT)\d?$/.test(part)) {
      f.number = part.slice(0, 2) as Features["number"]
    } else if (/^[123]P$/.test(part)) {
      f.person = part as Features["person"]
    } else if (part === "KK" || part === "KVK" || part === "HK") {
      f.gender = part
    }
  }
  return f
}

const FEATURE_TAG: [keyof Features, ErrorTag][] = [
  ["person", "wrong-person"],
  ["case", "wrong-case"],
  ["number", "wrong-number"],
  ["gender", "wrong-gender"],
  ["definite", "wrong-definiteness"],
]

/**
 * Names the feature in which two forms of a lemma differ. Many forms are
 * ambiguous, so the pair of readings with the fewest differences wins.
 */
export function compareForms(
  actual: string[],
  expected: string[]
): { tag: ErrorTag; actual: Features; expected: Features; distance: number } {
  let best = {
    tag: "wrong-form" as ErrorTag,
    actual: {} as Features,
    expected: {} as Features,
  }
  let bestDiff = Infinity
  for (const e of expected.map(parseTag)) {
    for (const a of actual.map(parseTag)) {
      const diff = FEATURE_TAG.filter(([k]) => a[k] !== e[k])
      if (diff.length > 0 && diff.length < bestDiff) {
        bestDiff = diff.length
        // Several differences at once: too vague to name just one of them.
        best = {
          tag: diff.length <= 2 ? diff[0][1] : "wrong-form",
          actual: a,
          expected: e,
        }
      }
    }
  }
  return { ...best, distance: bestDiff }
}
