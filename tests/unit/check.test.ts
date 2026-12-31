import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { checkAnswer } from "@/lib/answer/check"
import { explainIssue } from "@/lib/answer/explain"
import { expandAnswers } from "@/lib/answer/normalize"
import type { FormIndex } from "@/lib/content/schema"

const forms: FormIndex = JSON.parse(
  readFileSync("tests/unit/fixtures/forms.json", "utf8")
)

const check = (input: string, ...accepted: string[]) =>
  checkAnswer(input, expandAnswers(accepted), forms)

describe("correct answers", () => {
  it.each([
    ["Ég er frá Þýskalandi.", "Ég er frá Þýskalandi."],
    ["ég er frá þýskalandi", "Ég er frá Þýskalandi."],
    ["Ertu Jón?", "Ert þú Jón?"],
    ["Hvað heitirðu?", "Hvað heitir þú?"],
    ["Ég er þreyttur", "Ég er {þreyttur|þreytt|þreytt}."],
    ["Ég er þreytt", "Ég er {þreyttur|þreytt|þreytt}."],
    ["  Allt gott , takk .  En þú ? ", "Allt gott, takk. En þú?"],
    ["Hún er hér".normalize("NFD"), "Hún er hér."],
  ])("%s", (input, solution) => {
    expect(check(input, solution).verdict).toBe("correct")
  })

  it("picks whichever alternative is closest", () => {
    const r = check("Í dag er hann upptekinn", "Hann er upptekinn í dag.", "Í dag er hann upptekinn.")
    expect(r.verdict).toBe("correct")
    expect(r.solution).toBe("Í dag er hann upptekinn.")
  })
})

describe("minor slips", () => {
  it.each([
    ["Eg er her", "Ég er hér.", "accent"],
    ["Thu ert Anna", "Þú ert Anna.", "accent"],
    ["Godan daginn", "Góðan daginn!", "accent"],
    ["Ég er kennarii", "Ég er kennari.", "typo"],
    ["Hún er læknr", "Hún er læknir.", "typo"],
  ])("%s", (input, solution, tag) => {
    const r = check(input, solution)
    expect(r.verdict).toBe("minor")
    expect(r.issues.every((i) => i.tag === tag)).toBe(true)
  })
})

describe("mistakes with a diagnosis", () => {
  it.each([
    ["Ég er frá Þýskaland", "Ég er frá Þýskalandi.", "wrong-case"],
    ["Ég tala íslenska", "Ég tala íslensku.", "wrong-case"],
    ["Ég ert Anna", "Ég er Anna.", "wrong-person"],
    ["Ég heitir Páll", "Ég heiti Páll.", "wrong-person"],
    ["Anna er þreyttur", "Anna er þreytt.", "wrong-gender"],
    ["Guðrún er svangur", "Guðrún er svöng.", "wrong-gender"],
    ["Ég ekki er kennari", "Ég er ekki kennari.", "word-order"],
    ["Ég er kennari", "Ég er ekki kennari.", "missing-word"],
    ["Ég er ekki einn kennari", "Ég er ekki kennari.", "extra-word"],
    ["Hver heitir þú", "Hvað heitir þú?", "wrong-word"],
    ["Hvernig heitir þú", "Hvað heitir þú?", "wrong-word"],
    ["Er er hér", "Hann er hér.", "wrong-word"],
  ])("%s -> %s", (input, solution, tag) => {
    const r = check(input, solution)
    expect(r.verdict).toBe("wrong")
    expect(r.issues.map((i) => i.tag)).toEqual([tag])
  })

  it("names the governing preposition", () => {
    const { issues } = check("Ég er frá Þýskaland", "Ég er frá Þýskalandi.")
    expect(explainIssue(issues[0])).toBe(
      "Richtiges Wort, falscher Fall. „frá“ verlangt den Dativ: „Þýskalandi“."
    )
  })

  it("names the person", () => {
    const { issues } = check("Við er hér", "Við erum hér.")
    expect(explainIssue(issues[0])).toContain("1. Person Plural")
  })

  it("explains gender, and who as opposed to what", () => {
    const [gender] = check("Anna er svangur", "Anna er svöng.").issues
    expect(explainIssue(gender)).toBe(
      "Richtiges Wort, falsches Geschlecht: „svangur“ ist männlich, hier brauchst du die weibliche Form, also „svöng“."
    )
    const [who] = check("Hver heitir þú", "Hvað heitir þú?").issues
    expect(explainIssue(who)).toBe("„Hver“ fragt nach Personen, „hvað“ nach Dingen. Hier passt „hvað“.")
  })

  it("handles empty input", () => {
    expect(check("", "Ég er hér.").verdict).toBe("wrong")
  })
})

describe("sentence building", () => {
  it.each([
    ["Hún er kennara", "Hún er kennari.", "wrong-case"],
    ["Þessi konu er vinkona", "Þessi kona er vinkona.", "wrong-case"],
    ["Við erum læknir", "Við erum læknar.", "wrong-number"],
    ["Anna er svangur", "Anna er svöng.", "wrong-gender"],
    ["Hún vera kennari", "Hún er kennari.", "wrong-person"],
  ])("%s -> %s", (input, solution, tag) => {
    const r = check(input, solution)
    expect(r.verdict).toBe("wrong")
    expect(r.issues.map((i) => i.tag)).toEqual([tag])
  })
})
