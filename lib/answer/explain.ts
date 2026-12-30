import type { Issue } from "./check"
import { GOVERNMENT } from "./check"

const CASE = { NF: "Nominativ", ÞF: "Akkusativ", ÞGF: "Dativ", EF: "Genitiv" }
const NUMBER = { ET: "Singular", FT: "Plural" }
const PERSON = { "1P": "1. Person", "2P": "2. Person", "3P": "3. Person" }
const GENDER = { KK: "männlich", KVK: "weiblich", HK: "sächlich" }

/** German one-sentence diagnosis for an issue. */
export function explainIssue(issue: Issue): string {
  const { actual, expected, actualFeatures: a, expectedFeatures: e } = issue
  switch (issue.tag) {
    case "accent":
      return `Fast: Achte auf die isländischen Buchstaben – „${expected}“ statt „${actual}“.`
    case "typo":
      return `Kleiner Tippfehler: „${expected}“ statt „${actual}“.`
    case "wrong-case": {
      const wanted = e?.case && CASE[e.case]
      if (issue.governor && wanted) {
        const reason =
          GOVERNMENT[issue.governor]?.length === 1
            ? `„${issue.governor}“ verlangt den ${wanted}`
            : `Nach „${issue.governor}“ steht hier der ${wanted}`
        return `Richtiges Wort, falscher Fall. ${reason}: „${expected}“.`
      }
      return wanted
        ? `Richtiges Wort, falscher Fall: Hier steht der ${wanted}, also „${expected}“.`
        : `Richtiges Wort, falscher Fall: „${expected}“.`
    }
    case "wrong-person":
    case "wrong-number":
      return e?.person && e.number
        ? `Richtiges Verb, falsche Form: Hier brauchst du die ${PERSON[e.person]} ${NUMBER[e.number]}, also „${expected}“.`
        : e?.number
        ? `Richtiges Wort, aber hier steht der ${NUMBER[e.number]}: „${expected}“.`
        : `Richtiges Wort, falsche Zahl: „${expected}“.`
    case "wrong-gender":
      return a?.gender && e?.gender
        ? `Richtiges Wort, falsches Geschlecht: „${actual}“ ist ${GENDER[a.gender]}, hier brauchst du die ${GENDER[e.gender]}e Form, also „${expected}“.`
        : `Richtiges Wort, falsches Geschlecht: „${expected}“.`
    case "wrong-definiteness":
      return e?.definite
        ? `Hier fehlt der angehängte Artikel: „${expected}“.`
        : `Hier steht das Wort ohne angehängten Artikel: „${expected}“.`
    case "wrong-form":
      return `Richtiges Wort, falsche Form: „${expected}“ statt „${actual}“.`
    case "word-order":
      return "Alle Wörter stimmen, nur die Reihenfolge nicht."
    case "missing-word":
      return `Es fehlt „${expected}“.`
    case "extra-word":
      return `„${actual}“ gehört hier nicht hin.`
    case "wrong-word":
      if (actual && /^(hver|hvað)$/.test(actual) && expected && /^(hver|hvað)$/.test(expected)) {
        return `„Hver“ fragt nach Personen, „hvað“ nach Dingen. Hier passt „${expected}“.`
      }
      return `Hier passt „${expected}“ statt „${actual}“.`
    case "comprehension":
      return "Das passt inhaltlich nicht."
  }
}
