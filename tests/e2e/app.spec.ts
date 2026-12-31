import { readdirSync, readFileSync } from "node:fs"
import { expect, test, type Page } from "@playwright/test"
import type { Drill, Exercise, Stage, Unit, UnitStep, Word } from "../../lib/content/schema"

const read = (p: string) => JSON.parse(readFileSync(p, "utf8"))
const stages: Stage[] = readdirSync("content/stages").sort().map((f) => read(`content/stages/${f}`))
const words: Word[] = read("content/generated/words.json")
const drills = new Map<string, Drill>(read("content/generated/drills.json").map((d: Drill) => [d.id, d]))
const audio: Record<string, string> = read("content/generated/audio.json")
const wordOf = (id: string) => words.find((w) => w.id === id)!
const unitOf = (id: string) => stages.flatMap((s) => s.units).find((u) => u.id === id)!

const nounOf = (e: Exercise) => (e.type === "cloze" ? e.text : e.parts.join(" · "))
/** The solution on screen: the drill is known by its id, the sentence by its German text. */
async function current(page: Page) {
  const card = page.locator("[data-item]")
  const id = (await card.getAttribute("data-item"))!
  const format = (await card.getAttribute("data-format"))!
  const drill = drills.get(id)
  if (!drill) return { card, id, format, right: wordOf(id).is }
  if (format === "card") return { card, id, format, right: "" }
  const text = await card.innerText()
  const e = drill.exercises.find((x) => text.includes(x.de))!
  expect(e, `${id}: ${text}`).toBeTruthy()
  const right = e.type === "cloze" ? e.options[e.answer] : format === "gap" ? e.gap.word : e.accepted[0]
  return { card, id, format, right, exercise: e }
}

/** Answers whatever is on screen, in whatever format it appears. */
async function solve(page: Page, { answer, wrong = false }: { answer?: string; wrong?: boolean } = {}) {
  const { card, id, format, right } = await current(page)
  if (format === "card") {
    await card.getByRole("button", { name: "Aufdecken" }).click()
    await card.getByRole("button", { name: wrong ? "Nicht gewusst" : "Gewusst", exact: true }).click()
    return { id, format, right }
  }
  if (format === "choose") {
    if (wrong) {
      const names = await card.locator("button[lang=is]").allInnerTexts()
      await card.getByRole("button", { name: names.find((n) => n !== right)!, exact: true }).click()
    } else await card.getByRole("button", { name: right, exact: true }).click()
  } else {
    await card.getByLabel("Deine Antwort").fill(answer ?? (wrong ? "xx" : right))
    await card.getByRole("button", { name: "Prüfen" }).click()
  }
  await expect(page.getByText(wrong || answer ? "Noch nicht ganz" : "Richtig!")).toBeVisible()
  return { id, format, right }
}
const next = (page: Page) => page.getByRole("button", { name: "Weiter", exact: true }).click()

const store = (page: Page, name: string) =>
  page.evaluate(
    (name) =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open("islenskul")
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const all = open.result.transaction(name).objectStore(name).getAll()
          all.onsuccess = () => {
            open.result.close()
            resolve(all.result)
          }
        }
      }),
    name
  )
const reviewCount = async (page: Page) => (await store(page, "reviews")).length

/** Stores data as an earlier visit would have left it. */
const seed = (page: Page, name: string, records: object[]) =>
  page.evaluate(
    ([name, list]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("islenskul")
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction(name as string, "readwrite")
          for (const r of list as object[]) tx.objectStore(name as string).put(r)
          tx.oncomplete = () => { open.result.close(); resolve() }
        }
      }),
    [name, records] as const
  )
const home = async (page: Page) => {
  await page.goto("/")
  await expect(page.getByText("Als Nächstes")).toBeVisible()
}
const finish = (page: Page, list: Stage[]) =>
  seed(page, "finished", list.flatMap((s) => s.units.map((u) => ({ id: u.id, at: 1 }))))

/** Plays one step without a mistake, or with one that is shown and then corrected. */
async function playStep(page: Page, unit: Unit, s: Exclude<UnitStep, { type: "drill" }>, mistakes = false) {
  const own = unit.words.map(({ id, example }) => ({ ...wordOf(id), example }))
  const step = page.locator(`[data-step=${s.type}]`)
  if (s.type === "guess") {
    await expect(step.getByText(s.question)).toBeVisible()
    await step.getByRole("button", { name: s.options[mistakes ? (s.answer + 1) % s.options.length : s.answer], exact: true }).click()
    await expect(page.getByText(s.rule)).toBeVisible()
  } else if (s.type === "words") {
    for (const w of own) {
      await expect(step.getByRole("button", { name: "Weiter", exact: true })).toBeHidden()
      await step.getByRole("button", { name: new RegExp(`^${w.is}`) }).click()
      await expect(step.getByText(w.example.de, { exact: true })).toBeVisible()
      await expect(step.getByRole("button", { name: `Anhören: ${w.example.is}`, exact: true })).toBeVisible()
    }
  } else if (s.type === "pairs") {
    const is = step.getByRole("group", { name: "Isländisch" })
    const de = step.getByRole("group", { name: "Deutsch" })
    if (mistakes) {
      await is.getByRole("button", { name: own[0].is, exact: true }).click()
      await de.getByRole("button", { name: own[1].de, exact: true }).click()
      await expect(page.getByText("Das passt nicht zusammen.")).toBeVisible()
    }
    for (const w of own) {
      await is.getByRole("button", { name: w.is, exact: true }).click()
      await de.getByRole("button", { name: w.de, exact: true }).click()
    }
  } else {
    await expect(step.getByRole("table")).toBeVisible()
  }
  await next(page)
}

/** Plays one unit to its end. With mistakes, the first exercise is missed and comes back. */
async function playUnit(page: Page, unit: Unit, mistakes = false) {
  let missed = false
  for (const s of unit.steps) {
    if (s.type !== "drill") {
      await playStep(page, unit, s, mistakes)
      continue
    }
    for (let i = 0; i < s.words.length; i++) {
      await solve(page, { wrong: mistakes && !missed })
      missed ||= mistakes
      await next(page)
    }
  }
  if (missed) {
    await solve(page)
    await next(page)
  }
  await expect(page.getByText("Einheit geschafft")).toBeVisible()
}

for (const [n, stage] of stages.entries()) {
  test(`all units complete stage ${n + 1} @mobile`, async ({ page }) => {
    test.setTimeout(180_000)
    await home(page)
    await finish(page, stages.slice(0, n))
    await page.goto(`/stages/${stage.id}#${stage.units[0].id}`)
    for (const [i, unit] of stage.units.entries()) {
      await playUnit(page, unit)
      const following = stage.units[i + 1]
      if (following) await page.getByRole("button", { name: `Weiter: ${following.title}` }).click()
    }
    await expect(page.getByRole("link", { name: "Nächste Stufe" })).toHaveCount(n < stages.length - 1 ? 1 : 0)
    // The words of the stage and the 30 nouns in the skill it teaches; the nominative is not reviewed.
    const own = words.filter((w) => w.stage === stage.id).length
    await expect.poll(() => reviewCount(page)).toBe(own + (stage.id === "nominative" ? 0 : 30))

    await home(page)
    await expect(page.getByText("Abgeschlossen", { exact: true })).toHaveCount(n + 1)
    await page.goto("/progress")
    const units = stages.map((s) => s.units.length)
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
    await expect(page.getByText(`${sum(units.slice(0, n + 1))} / ${sum(units)}`)).toBeVisible()
    await expect(page.getByRole("row", { name: /^hestur/ }).getByRole("cell").nth(n)).toHaveText("100 %")
    await expect(page.getByRole("row", { name: /^hestur/ }).getByText("–")).toHaveCount(2)
  })
}

test("one unit: mistakes, example audio, back gesture, reload, home @mobile", async ({ page }) => {
  const unit = unitOf("first-words")
  await page.goto("/stages/nouns")
  await page.getByRole("button", { name: `Beginnen: ${unit.title}` }).click()
  await expect(page).toHaveURL(/#first-words$/)
  await page.getByRole("button", { name: /^þetta/ }).click()
  const played = page.waitForRequest((r) => r.url().endsWith(audio["salka:Þetta er Anna."]))
  await page.getByRole("button", { name: "Anhören: Þetta er Anna." }).click()
  await played
  await page.goBack()
  await expect(page.getByText("7 kleine Einheiten.")).toBeVisible()
  await page.goto("/stages/nouns#three-genders")
  await page.reload()
  await playUnit(page, unitOf("three-genders"), true)
  // Five words and their genders.
  await expect.poll(() => reviewCount(page)).toBe(10)
  await page.goto("/stages/nouns")
  await page.reload()
  await expect(page.getByText("Geschafft", { exact: true })).toHaveCount(1)
  await home(page)
  await expect(page.getByText(`Einheit 1 von 7: ${unit.title}`)).toBeVisible()
  await expect(page.getByText("1 von 7", { exact: true })).toBeVisible()
  await page.getByRole("link", { name: "Fortsetzen" }).click()
  await expect(page.getByRole("heading", { name: unit.title })).toBeVisible()
})

test("review mixes words and skills in several formats, with changing sentences @mobile", async ({ page }) => {
  test.setTimeout(120_000)
  await home(page)
  await finish(page, stages)
  await seed(page, "reviews", [...drills.values()].filter((d) => d.skill === "ÞFET").map((d) => ({ id: d.id, box: 1, due: 1 })))
  const formats = new Set<string>()
  const kinds = new Set<string>()
  for (let round = 0; round < 3; round++) {
    await page.goto("/review")
    if (round > 0) {
      const more = page.getByRole("button", { name: "Trotzdem üben" })
      await expect(more.or(page.locator("[data-item]"))).toBeVisible()
      if (await more.isVisible()) await more.click()
    }
    const total = Number((await page.getByText(/^Übung 1 von/).innerText()).split(" ").at(-1))
    for (let i = 0; i < total; i++) {
      await expect(page.getByText(`Übung ${i + 1} von ${total}`)).toBeVisible()
      const { id, format } = await solve(page)
      formats.add(format)
      kinds.add(drills.has(id) ? "skill" : "word")
      if (format !== "card") await next(page)
    }
    await expect(page.getByText(`${total} von ${total} Einträgen`)).toBeVisible()
  }
  expect([...formats]).toEqual(expect.arrayContaining(["card", "choose", "gap"]))
  expect([...kinds].sort()).toEqual(["skill", "word"])
})

test("free practice: locked at first, then diagnosis and override", async ({ page }) => {
  await page.goto("/grammar/accusative")
  await expect(page.getByText("Lerne zuerst ein paar Nomen")).toBeVisible()
  await finish(page, stages)
  await seed(page, "reviews", [{ id: "hestur.noun-m", box: 0, due: 1 }])
  await page.reload()
  await page.getByRole("button", { name: "Beginnen" }).click()
  const { exercise } = await current(page)
  await expect(page.getByText(nounOf(exercise!))).toBeVisible()
  const right = (exercise as Extract<Exercise, { type: "build" }>).accepted[0]
  const typed = right.replace(/hest(?=\.)/, "hestur")
  await solve(page, { answer: typed })
  const status = page.getByRole("status")
  await expect(status.getByText("falscher Fall")).toContainText("Akkusativ")
  await expect(status.getByText("fällt das -ur weg")).toBeVisible()
  await expect(status.getByRole("button", { name: `Anhören: ${right}` })).toBeVisible()
  await page.getByRole("button", { name: "Meine Antwort war auch richtig" }).click()
  await expect(page.getByText("Als richtig gewertet")).toBeVisible()
  await page.goto("/settings")
  await expect(page.getByText(typed, { exact: true })).toBeVisible()
})

test("free practice of the nominative: a full round, nothing scheduled", async ({ page }) => {
  await home(page)
  await finish(page, stages)
  const nouns = words.filter((w) => w.pos.startsWith("noun-"))
  await seed(page, "reviews", nouns.map((w) => ({ id: w.id, box: 0, due: 1 })))
  await page.goto("/grammar/nominative")
  await page.getByRole("button", { name: "Beginnen" }).click()
  for (let i = 0; i < 10; i++) {
    await solve(page)
    await next(page)
  }
  await expect(page.getByText("10 von 10 auf Anhieb richtig.", { exact: true })).toBeVisible()
  expect(await reviewCount(page)).toBe(nouns.length)
})

test("more typing, and keys for Icelandic letters", async ({ page }) => {
  await page.goto("/settings")
  await page.getByRole("checkbox", { name: "Mehr tippen" }).click()
  await expect(page.getByRole("checkbox", { name: "Mehr tippen" })).toBeChecked()
  const unit = unitOf("this-is")
  await page.goto("/stages/nominative#this-is")
  await playStep(page, unit, unit.steps[0] as Extract<UnitStep, { type: "guess" }>)
  expect((await current(page)).format).toBe("type")
  await page.getByRole("button", { name: "þ", exact: true }).click()
  await expect(page.getByLabel("Deine Antwort")).toHaveValue("Þ")
  await solve(page)
})

test("a unit by keyboard alone", async ({ page }) => {
  await page.goto("/stages/accusative#see-have-buy")
  const card = page.locator("[data-step], [data-item]")
  const press = async (name: string | RegExp) => {
    const target = card.getByRole("button", { name, exact: true })
    const focused = () => target.evaluate((el) => el === document.activeElement)
    for (let i = 0; i < 25 && !(await focused()); i++) await page.keyboard.press("Tab")
    // Pairs are shuffled, so the partner may lie before the focus.
    for (let i = 0; i < 25 && !(await focused()); i++) await page.keyboard.press("Shift+Tab")
    await expect(target).toBeFocused()
    await page.keyboard.press("Enter")
  }
  const own = unitOf("see-have-buy").words.map(({ id }) => wordOf(id))
  for (const w of own) await press(new RegExp(`^${w.is}`))
  await press("Weiter")
  for (const w of own) {
    await press(w.is)
    await press(w.de)
  }
  await press("Weiter")
  await press("Weiter")
  await press("Hún á hjól.")
  await press("Weiter")
  await expect(page.getByText("Einheit geschafft")).toBeVisible()
})

test("grammar table practice", async ({ page }) => {
  await page.goto("/grammar/verb-vera")
  await page.getByRole("button", { name: "Tabelle üben" }).click()
  await page.getByLabel("1. Singular, Verb").fill("er")
  await page.getByRole("button", { name: "Prüfen" }).click()
  await expect(page.getByText("1 von 6 richtig")).toBeVisible()
})

test("works offline, including audio", async ({ page, context }) => {
  await page.goto("/stages/nouns")
  await page.evaluate(() => navigator.serviceWorker.ready)
  const cached = (text: string) => page.evaluate(async (u) => Boolean(await caches.match(u)), `/audio/${audio[`salka:${text}`]}`)
  await expect.poll(() => cached("Þetta er hestur.")).toBe(true)
  await expect.poll(() => cached("þetta")).toBe(true)
  await expect.poll(() => cached("Þetta er Anna.")).toBe(true)
  await context.setOffline(true)
  // Stage 2 was never opened, but is precached.
  for (const [path, heading] of [["/stages/nouns", stages[0].title], ["/stages/nominative", stages[1].title], ["/grammar/verb-vera", "Das Verb að vera (sein)"]]) {
    await page.goto(path)
    await expect(page.getByRole("heading", { name: heading })).toBeVisible()
  }
  // Client-side navigation has to survive as well.
  await page.getByRole("link", { name: "Lernen" }).click()
  await page.getByRole("link", { name: new RegExp(stages[2].title) }).click()
  await page.getByRole("button", { name: "Beginnen: Sehen, haben, kaufen" }).click()
  await expect(page.getByText("Neue Wörter", { exact: true })).toBeVisible()
  await page.goto("/stages/nouns#first-words")
  await page.getByRole("button", { name: /^þetta/ }).click()
  const played = page.waitForResponse((r) => r.url().endsWith(audio["salka:Þetta er Anna."]) && r.ok())
  await page.getByRole("button", { name: "Anhören: Þetta er Anna." }).click()
  expect((await played).fromServiceWorker()).toBe(true)
})

test("backup round trip rejects foreign files", async ({ page }) => {
  const box = page.getByRole("checkbox", { name: "Mehr tippen" })
  await page.goto("/settings")
  await box.click()
  await expect(box).toBeChecked()
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Sicherung herunterladen" }).click()
  const file = await (await download).path()
  await box.click()
  await expect(box).not.toBeChecked()
  const input = page.locator('input[type="file"]')
  await input.setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") })
  await page.getByRole("button", { name: "Ersetzen" }).click()
  await expect(page.getByText("keine gültige Sicherung")).toBeVisible()
  await input.setInputFiles(file)
  await page.getByRole("button", { name: "Ersetzen" }).click()
  await expect(box).toBeChecked()
})
