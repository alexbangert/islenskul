import { readFileSync } from "node:fs"
import { expect, test, type Page } from "@playwright/test"
import type { Bite, BiteStep, Exercise, Lesson, Word } from "../../lib/content/schema"
import { isReviewable, lessonFormat } from "../../lib/exercise/formats"

const read = (p: string) => JSON.parse(readFileSync(p, "utf8"))
const lessons: Lesson[] = ["a1-01", "a1-02", "a1-03"].map((id) => read(`content/lessons/${id}.json`))
const biteOf = (lesson: Lesson, id: string) => lesson.bites.find((b) => b.id === id)!
const words: Word[] = read("content/generated/words.json")
const exercises = new Map<string, Exercise>(
  [
    ...lessons.flatMap((l) => l.exercises),
    ...["nominative", "predicate-adjectives", "questions-and-negation"].flatMap((id) => read(`content/grammar/${id}.json`).build),
  ].map((e: Exercise) => [e.id, e])
)

/** Answers whatever is on screen, in whatever format it appears. */
async function solve(page: Page, { answer, wrong = false }: { answer?: string; wrong?: boolean } = {}) {
  const card = page.locator("[data-item]")
  const id = (await card.getAttribute("data-item"))!
  const format = await card.getAttribute("data-format")
  const e = exercises.get(id)
  const feminine = (s: string) => s.replace(/\{[^|]*\|([^|]*)\|[^}]*\}/, "$1")
  if (format === "card") {
    await card.getByRole("button", { name: "Aufdecken" }).click()
    await card.getByRole("button", { name: wrong ? "Nicht gewusst" : "Gewusst", exact: true }).click()
    return { id, format }
  }
  const right = !e ? words.find((w) => w.id === id)!.is
    : "options" in e ? e.options[e.answer]
    : e.type === "inflect" ? e.accepted[0]
    : format === "gap" ? e.gap.word : feminine(e.accepted[0])
  if (format === "choose") {
    const options = card.locator("button[lang=is]")
    const target = card.getByRole("button", { name: right, exact: true })
    if (wrong) await options.filter({ hasNotText: right }).first().click()
    else await target.click()
  } else if (format === "order") {
    for (const w of right.replace(/[.,?!]/g, "").split(" ")) {
      await card.getByRole("button", { name: new RegExp(`^${w}$`, "i") }).and(page.locator(":enabled")).last().click()
    }
    await card.getByRole("button", { name: "Prüfen" }).click()
  } else {
    // In a sentence the inflected word replaces the gap.
    const full = e?.type === "inflect" && format === "type" ? e.text.replace("___", right) : right
    await card.getByLabel("Deine Antwort").fill(answer ?? (wrong ? "xx" : full))
    await card.getByRole("button", { name: "Prüfen" }).click()
  }
  await expect(page.getByText(wrong || answer ? "Noch nicht ganz" : "Richtig!")).toBeVisible()
  return { id, format }
}
const next = (page: Page) => page.getByRole("button", { name: "Weiter", exact: true }).click()

const storedText = (page: Page, lessonId: string) =>
  page.evaluate(
    (id) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("islenska")
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const get = open.result.transaction("lessonProgress").objectStore("lessonProgress").get(id)
          get.onsuccess = () => {
            open.result.close()
            resolve(get.result?.text)
          }
        }
      }),
    lessonId
  )

const reviewCount = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("islenska")
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const count = open.result.transaction("reviews").objectStore("reviews").count()
          count.onsuccess = () => {
            open.result.close()
            resolve(count.result)
          }
        }
      })
  )

/** Stores progress as an earlier visit would have left it. */
const seedProgress = (page: Page, records: { lessonId: string; step: number; completedAt?: number; text?: string }[]) =>
  page.evaluate(
    (list) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("islenska")
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction("lessonProgress", "readwrite")
          for (const r of list) tx.objectStore("lessonProgress").put(r)
          tx.oncomplete = () => { open.result.close(); resolve() }
        }
      }),
    records
  )

test("review mixes words and sentences in several formats @mobile", async ({ page }) => {
  await page.goto("/settings")
  await page.getByRole("button", { name: "weiblich: þreytt" }).click()
  await seedProgress(page, [{ lessonId: "a1-01", step: 6, completedAt: 1 }])
  // Words of lessons finished earlier are added on the next visit.
  await page.goto("/review")
  await expect(page.getByText("Nichts fällig")).toBeVisible()
  const seen = new Set<string | null>()
  // Three sessions of 20 make it practically certain that cards and choices both appear.
  for (let round = 0; round < 3; round++) {
    await page.goto("/review")
    await page.getByRole("button", { name: "Trotzdem üben" }).click()
    for (let i = 0; i < 20; i++) {
      await expect(page.getByText(`Übung ${i + 1} von 20`)).toBeVisible()
      const { format } = await solve(page)
      seen.add(format)
      if (format !== "card") await next(page)
    }
    await expect(page.getByText("20 von 20 Einträgen")).toBeVisible()
  }
  expect([...seen]).toEqual(expect.arrayContaining(["card", "choose"]))
})

/** Plays one step; exercises may be answered wrongly, other mistakes are shown and then corrected. */
async function playStep(page: Page, lesson: Lesson, bite: Bite, s: BiteStep, mistakes = false) {
  const own = bite.words.map(({ id, example }) => ({ ...words.find((w) => w.id === id)!, example }))
  const step = (type: string) => page.locator(`[data-step=${type}]`)
  if (s.type === "exercise") {
    const { format } = await solve(page, { wrong: mistakes })
    await next(page)
    return format
  } else if (s.type === "guess") {
    await step("guess").getByRole("button", { name: s.options[mistakes ? (s.answer + 1) % s.options.length : s.answer], exact: true }).click()
    await expect(page.getByText(s.rule)).toBeVisible()
    await next(page)
  } else if (s.type === "words") {
    for (const w of own) {
      await expect(step("words").getByRole("button", { name: "Weiter", exact: true })).toBeHidden()
      await step("words").getByRole("button", { name: new RegExp(`^${w.is}`) }).click()
      await expect(step("words").getByText(w.de, { exact: true })).toBeVisible()
      if (w.example) {
        await expect(step("words").getByText(w.example.de, { exact: true })).toBeVisible()
        await expect(step("words").getByRole("button", { name: `Anhören: ${w.example.is}`, exact: true })).toBeVisible()
      }
    }
    await next(page)
  } else if (s.type === "pairs") {
    const is = step("pairs").getByRole("group", { name: "Isländisch" })
    const de = step("pairs").getByRole("group", { name: "Deutsch" })
    if (mistakes) {
      await is.getByRole("button", { name: own[0].is, exact: true }).click()
      await de.getByRole("button", { name: own[1].de, exact: true }).click()
      await expect(page.getByText("Das passt nicht zusammen.")).toBeVisible()
    }
    for (const w of own) {
      await is.getByRole("button", { name: w.is, exact: true }).click()
      await de.getByRole("button", { name: w.de, exact: true }).click()
    }
    await next(page)
  } else if (s.type === "self") {
    await step("self").getByRole("button", { name: "weiblich: þreytt" }).click()
    await next(page)
  } else if (s.type === "table") {
    await expect(step("table").getByRole("cell", { name: "svöng", exact: true })).toHaveCount(2)
    await next(page)
  } else if (s.type === "chat") {
    for (const [i, wrong] of Object.entries(s.wrong)) {
      const right = step("chat").getByRole("button", { name: lesson.dialogue.lines[Number(i)].is, exact: true })
      await expect(right).toBeVisible({ timeout: 15_000 })
      if (mistakes) {
        await step("chat").getByRole("button", { name: wrong[0].is, exact: true }).click()
        await expect(page.getByText(wrong[0].why)).toBeVisible()
      }
      await right.click()
    }
    await step("chat").getByRole("button", { name: "Weiter", exact: true }).click({ timeout: 25_000 })
  } else {
    await step(s.type).getByRole("button", { name: "Weiter zum nächsten Schritt" }).click()
  }
}

/** Plays one bite to its end. With mistakes, the first exercise is missed and comes back. */
async function playBite(page: Page, lesson: Lesson, bite: Bite, mistakes = false) {
  let missed = false
  for (const s of bite.steps) {
    await playStep(page, lesson, bite, s, mistakes && !(s.type === "exercise" && missed))
    missed ||= s.type === "exercise"
  }
  if (mistakes && missed) {
    await solve(page)
    await next(page)
  }
  await expect(page.getByText("Häppchen geschafft")).toBeVisible()
}

for (const [n, lesson] of lessons.entries()) {
  test(`all bites complete lesson ${n + 1} @mobile`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.goto("/")
    await expect(page.getByRole("link", { name: "Beginnen" })).toBeVisible()
    await expect(page.getByRole("button", { name: "weiblich: þreytt" })).toHaveCount(0)
    await page.goto(`/lessons/${lesson.id}#${lesson.bites[0].id}`)
    for (const [i, bite] of lesson.bites.entries()) {
      await playBite(page, lesson, bite)
      const following = lesson.bites[i + 1]
      if (following) await page.getByRole("button", { name: `Weiter: ${following.title}` }).click()
    }
    await expect(page.getByRole("link", { name: "Nächste Lektion" })).toHaveCount(n < lessons.length - 1 ? 1 : 0)
    // All words except names, next to the sentences.
    const vocabulary = words.filter((w) => w.lesson === lesson.id && isReviewable(w)).length
    await expect.poll(() => reviewCount(page)).toBe(vocabulary + lesson.exercises.length)

    await page.goto("/")
    await expect(page.getByText("Abgeschlossen")).toBeVisible()
    await page.goto("/progress")
    await expect(page.getByText("1 / 3")).toBeVisible()
    await expect(page.getByText(`${lesson.exercises.length}`, { exact: true })).toBeVisible()
    await expect(page.getByText("Auswählen")).toBeVisible()
  })
}

test("one bite: mistakes, example audio, back gesture, reload, home @mobile", async ({ page }) => {
  const lesson = lessons[1]
  await page.goto("/lessons/a1-02")
  await page.getByRole("button", { name: "Beginnen: Wie heißt du?" }).click()
  await expect(page).toHaveURL(/#names$/)
  await expect(page.getByText("Neue Wörter", { exact: true })).toBeVisible()
  await expect(page.getByText("Ég heiti Páll.")).toBeHidden()
  await page.getByRole("button", { name: /^heita/ }).click()
  const url = read("content/generated/audio.json")["salka:Ég heiti Páll."]
  const played = page.waitForRequest((r) => r.url().endsWith(url))
  await page.getByRole("button", { name: "Anhören: Ég heiti Páll." }).click()
  await played
  await page.goBack()
  await expect(page.getByText("6 kleine Häppchen.")).toBeVisible()
  await page.getByRole("button", { name: "Beginnen: Wie heißt du?" }).click()
  await playBite(page, lesson, lesson.bites[0], true)
  // Three words and three sentences.
  await expect.poll(() => reviewCount(page)).toBe(6)

  await page.reload()
  await page.goto("/lessons/a1-02")
  await expect(page.getByText("Geschafft", { exact: true })).toHaveCount(1)
  // Lesson 1 comes first at home; from there on the bite is named.
  await seedProgress(page, [{ lessonId: "a1-01", step: 6, completedAt: 1 }])
  await page.goto("/")
  await expect(page.getByText("Häppchen 2 von 6: Was machst du?")).toBeVisible()
  await page.getByRole("link", { name: "Fortsetzen" }).click()
  await expect(page.getByRole("heading", { name: "Was machst du?" })).toBeVisible()
})

test("the own form: asked in lesson 3, by keyboard, kept in the settings", async ({ page }) => {
  // Another setting does not count as a choice.
  await page.goto("/settings")
  await page.getByRole("checkbox", { name: "Langsame Wiedergabe" }).click()
  await expect(page.getByRole("checkbox", { name: "Langsame Wiedergabe" })).toBeChecked()

  const bite = biteOf(lessons[2], "tired")
  const at = bite.steps.findIndex((s) => s.type === "self")
  const reach = async () => {
    await page.goto("/lessons/a1-03#tired")
    for (const s of bite.steps.slice(0, at)) await playStep(page, lessons[2], bite, s)
  }
  await reach()
  const self = page.locator("[data-step=self]")
  const female = self.getByRole("button", { name: "weiblich: þreytt" })
  await expect(female).toHaveAttribute("aria-pressed", "false")
  await expect(self.getByRole("button", { name: "Weiter", exact: true })).toBeHidden()
  await page.keyboard.press("Tab")
  await page.keyboard.press("ArrowRight")
  await expect(female).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(self.getByRole("button", { name: "Weiter", exact: true })).toBeVisible()

  await page.goto("/settings")
  await expect(page.getByRole("button", { name: "weiblich: þreytt" })).toHaveAttribute("aria-pressed", "true")
  await page.goto("/")
  await reach()
  await expect(female).toHaveAttribute("aria-pressed", "true")
  await next(page)
  // After a mistake the solution comes in the chosen form.
  for (const s of bite.steps.slice(at + 1, -1)) await playStep(page, lessons[2], bite, s)
  await solve(page, { wrong: true })
  await expect(page.getByRole("status").getByText("Ég er þreytt.")).toBeVisible()
})

test("more typing", async ({ page }) => {
  await page.goto("/settings")
  await page.getByRole("checkbox", { name: "Mehr tippen" }).click()
  await expect(page.getByRole("checkbox", { name: "Mehr tippen" })).toBeChecked()
  const lesson = lessons[2]
  const bite = biteOf(lesson, "tired")
  await page.goto("/lessons/a1-03#tired")
  const formats = []
  for (const s of bite.steps) {
    const format = await playStep(page, lesson, bite, s)
    if (s.type === "exercise") {
      expect(format).toBe(lessonFormat(exercises.get(s.id)!, true))
      formats.push(format)
    }
  }
  expect(formats).toEqual(["gap", "type", "type"])
})

test("a bite by keyboard alone", async ({ page }) => {
  await page.goto("/lessons/a1-02#they")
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
  const own = biteOf(lessons[1], "they").words.map(({ id }) => words.find((w) => w.id === id)!)
  for (const w of own) await press(new RegExp(`^${w.is}`))
  await press("Weiter")
  for (const w of own) {
    await press(w.is)
    await press(w.de)
  }
  await press("Weiter")
  await press("Þau")
  await press("Weiter")
  await expect(page.locator("[data-item]")).toBeVisible()
})

test("diagnosis and override", async ({ page }) => {
  // Only typed answers can be disputed, and lessons ask for them on request only.
  await page.goto("/settings")
  await page.getByRole("checkbox", { name: "Mehr tippen" }).click()
  await expect(page.getByRole("checkbox", { name: "Mehr tippen" })).toBeChecked()
  const bite = biteOf(lessons[0], "you-and-me")
  await page.goto("/lessons/a1-01#you-and-me")
  for (const s of bite.steps) {
    if (s.type === "exercise" && s.id === "a1-01-e04") break
    await playStep(page, lessons[0], bite, s)
  }
  await solve(page, { answer: "Ég ert Jón" })
  await expect(page.getByText("1. Person Singular")).toBeVisible()
  await page.getByRole("button", { name: "Meine Antwort war auch richtig" }).click()
  await expect(page.getByText("Als richtig gewertet")).toBeVisible()
  await page.goto("/settings")
  await expect(page.getByText("Ég ert Jón")).toBeVisible()
})

test("a lesson begun in the former view: starts at bite 1, keeps the text", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("link", { name: "Beginnen" })).toBeVisible()
  await seedProgress(page, [
    { lessonId: "a1-01", step: 6, completedAt: 1 },
    { lessonId: "a1-02", step: 0, completedAt: 1 },
    { lessonId: "a1-03", step: 4, text: "Hæ" },
  ])
  await page.reload()
  await expect(page.getByText("Häppchen 1 von 6: Müde?")).toBeVisible()
  await page.goto("/lessons/a1-02")
  await expect(page.getByText("Geschafft", { exact: true })).toHaveCount(6)

  await page.goto("/lessons/a1-03")
  await expect(page.getByText("Geschafft", { exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: "Erste Wendungen" }).click()
  await expect(page.getByText(lessons[2].intro.phrases[0].is)).toBeVisible()
  await page.getByRole("button", { name: "Beginnen: Alles zusammen" }).click()
  const on = () => page.getByRole("button", { name: "Weiter zum nächsten Schritt" }).click()
  await on()
  await on()
  await expect(page.getByLabel("Dein Text")).toHaveValue("Hæ")
})

test("letter keys, dialogue, writing and speaking", async ({ page }) => {
  await page.goto("/lessons/a1-03#together")
  const on = () => page.getByRole("button", { name: "Weiter zum nächsten Schritt" }).click()
  await page.getByRole("button", { name: "Deutsch einblenden" }).click()
  await expect(page.getByText("Hi, Guðrún! Wie geht es dir?")).toBeVisible()
  await on()

  for (const answer of ["Því miður er ég veik.", "Já, ég er heima. Ég er mjög þreytt.", "Nei, ég er ekki svöng en ég er þyrst."]) {
    await page.getByRole("button", { name: answer, exact: true }).click()
    await page.getByRole("button", { name: "Weiter", exact: true }).click()
  }
  await expect(page.getByText("Láttu þér batna!")).toBeVisible()
  await on()

  await page.getByRole("button", { name: "é", exact: true }).click()
  await expect(page.getByLabel("Dein Text")).toHaveValue("É")
  await expect.poll(() => storedText(page, "a1-03")).toBe("É")
  await page.reload()
  await on()
  await on()
  await expect(page.getByLabel("Dein Text")).toHaveValue("É")
})

test("grammar table practice", async ({ page }) => {
  await page.goto("/grammar/verb-vera")
  await page.getByRole("button", { name: "Tabelle üben" }).click()
  await page.getByLabel("1. Singular, Verb").fill("er")
  await page.getByRole("button", { name: "Prüfen" }).click()
  await expect(page.getByText("1 von 6 richtig")).toBeVisible()
})

test("sentence building: diagnosis, full round, review @mobile", async ({ page }) => {
  const topic = read("content/grammar/predicate-adjectives.json")
  const nominative = read("content/grammar/nominative.json")
  await page.goto("/grammar/nominative")
  await page.getByRole("button", { name: "Beginnen" }).click()
  await expect(page.getByText(nominative.build[0].parts.join(" · "))).toBeVisible()
  await solve(page, { answer: "Hún er kennara" })
  await expect(page.getByRole("status").getByText(/Nominativ/).first()).toBeVisible()
  await expect(page.getByRole("status").getByRole("button", { name: "Anhören: Hún er kennari." })).toBeVisible()

  await expect.poll(() => reviewCount(page)).toBe(1)

  // A whole round on another topic, including both slot answers.
  await page.goto("/grammar/predicate-adjectives")
  await page.getByRole("button", { name: "Beginnen" }).click()
  for (let i = 0; i < topic.build.length; i++) {
    await solve(page)
    await next(page)
  }
  await expect(page.getByText(`${topic.build.length} von ${topic.build.length} auf Anhieb`)).toBeVisible()

  await expect.poll(() => reviewCount(page)).toBe(topic.build.length + 1)
  await page.goto("/review")
  await page.getByRole("button", { name: "Trotzdem üben" }).click()
  await expect(page.getByText(`Übung 1 von ${topic.build.length + 1}`)).toBeVisible()
})

test("works offline, including audio", async ({ page, context }) => {
  await page.goto("/lessons/a1-01")
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => page.evaluate(async () => (await (await caches.open("audio")).keys()).length)).toBeGreaterThan(20)
  // Recordings of single words come with the review page.
  const wordUrl = `/audio/${read("content/generated/audio.json")["salka:góður"]}`
  await page.goto("/review")
  await expect.poll(() => page.evaluate(async (u) => Boolean(await caches.match(u)), wordUrl)).toBe(true)
  await context.setOffline(true)
  expect(await page.evaluate(async (u) => (await fetch(u)).ok, wordUrl)).toBe(true)
  // Lesson 2 was never opened, but is precached.
  for (const [path, heading] of [["/lessons/a1-01", "Hallo!"], ["/lessons/a1-02", "Wie heißt du?"], ["/grammar/verb-vera", "Das Verb að vera (sein)"]]) {
    await page.goto(path)
    await expect(page.getByRole("heading", { name: heading })).toBeVisible()
  }
  // Client-side navigation has to survive as well.
  await page.getByRole("link", { name: "Lernen" }).click()
  await page.getByRole("link", { name: /Wie heißt du\?/ }).click()
  await page.getByRole("button", { name: "Beginnen: Dreimal" }).click()
  await expect(page.getByText("Neue Wörter", { exact: true })).toBeVisible()
  // The recordings of lesson 1 were stored on its first visit.
  await page.goto("/lessons/a1-01#you-and-me")
  await page.getByRole("button", { name: /^ég/ }).click()
  const played = page.waitForResponse((r) => r.url().includes("/audio/") && r.ok())
  await page.getByRole("button", { name: "Anhören: Ég er Anna." }).click()
  expect((await played).fromServiceWorker()).toBe(true)
})

test("backup round trip rejects foreign files", async ({ page }) => {
  await page.goto("/settings")
  await page.getByRole("button", { name: "weiblich: þreytt" }).click()
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Sicherung herunterladen" }).click()
  const file = await (await download).path()
  await page.getByRole("button", { name: "männlich: þreyttur" }).click()
  const input = page.locator('input[type="file"]')
  await input.setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") })
  await page.getByRole("button", { name: "Ersetzen" }).click()
  await expect(page.getByText("keine gültige Sicherung")).toBeVisible()
  await input.setInputFiles(file)
  await page.getByRole("button", { name: "Ersetzen" }).click()
  await expect(page.getByRole("button", { name: "weiblich: þreytt" })).toHaveAttribute("aria-pressed", "true")
})
