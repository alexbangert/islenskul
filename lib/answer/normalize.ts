export function tokenize(text: string): string[] {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[.,!?;:"„“”‚‘’'()…–—]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
}

const FOLD: Record<string, string> = {
  á: "a", é: "e", í: "i", ó: "o", ú: "u", ý: "y",
  ð: "d", þ: "th", æ: "ae", ö: "o",
}

/** Maps Icelandic letters to what people type without an Icelandic keyboard. */
export function fold(word: string): string {
  return word.replace(/[áéíóúýðþæö]/g, (c) => FOLD[c])
}

export type LearnerGender = "m" | "f" | "n"

/** Resolves the "{m|f|n}" slot for one gender. */
export function resolveGender(text: string, gender: LearnerGender): string {
  const index = { m: 0, f: 1, n: 2 }[gender]
  return text.replace(/\{([^}]*)\}/g, (_, slot: string) => {
    const parts = slot.split("|")
    return parts[index] ?? parts[0]
  })
}

/** All concrete answers; the learner's own gender comes first. */
export function expandAnswers(
  accepted: string[],
  gender: LearnerGender = "m"
): string[] {
  const order = [gender, ...(["m", "f", "n"] as const).filter((g) => g !== gender)]
  return [
    ...new Set(order.flatMap((g) => accepted.map((a) => resolveGender(a, g)))),
  ]
}

export function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        prev[j] + 1,
        row[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      )
    }
    prev = row
  }
  return prev[b.length]
}
