import { readFileSync } from "node:fs"
import { expect, test, type Page } from "@playwright/test"
import type { Exercise, Lesson, Word } from "../../lib/content/schema"

const read = (p: string) => JSON.parse(readFileSync(p, "utf8"))
const lesson: Lesson = read("content/lessons/a1-01.json")
const words: Word[] = read("content/generated/words.json")
const exercises = new Map<string, Exercise>(
  [
    ...["a1-01", "a1-02", "a1-03"].flatMap((id) => read(`content/lessons/${id}.json`).exercises),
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
const next = (page: Page) => page.getByRole("button", { name: "Weiter" }).click()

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

test("a full lesson: practice, finish, reload, progress @mobile", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "þreytt (weiblich)" }).click()
  await page.getByRole("link", { name: "Beginnen" }).click()
  await expect(page.getByRole("heading", { name: "Hallo!" })).toBeVisible()

  await page.getByRole("tab", { name: "Anwenden" }).click()
  await page.getByRole("button", { name: "Beginnen" }).click()
  const formats: (string | null)[] = []
  for (let i = 0; i < lesson.exercises.length; i++) {
    formats.push((await solve(page, { wrong: i === 0 })).format)
    await next(page)
  }
  expect(formats.slice(-3)).toEqual(["type", "type", "type"])
  expect(formats.slice(0, -3)).not.toContain("type")
  // The missed one comes back.
  await solve(page)
  await next(page)
  await expect(page.getByText(`${lesson.exercises.length - 1} von ${lesson.exercises.length} auf Anhieb`)).toBeVisible()

  await page.getByRole("tab", { name: "Rückblick" }).click()
  await page.getByRole("button", { name: "Lektion abschließen" }).click()
  await expect(page.getByText("Lektion abgeschlossen")).toBeVisible()

  await page.goto("/")
  await expect(page.getByText("Abgeschlossen")).toBeVisible()
  await expect(page.getByText("Lektion 2: Wie heißt du?")).toBeVisible()
  await page.goto("/progress")
  await expect(page.getByText("1 / 3")).toBeVisible()
  await expect(page.getByText(`${lesson.exercises.length}`, { exact: true })).toBeVisible()
  await expect(page.getByText("Auswählen")).toBeVisible()

  // Finishing scheduled the words too (28 without the two names), next to the 14 sentences.
  const names = words.filter((w) => w.lesson === "a1-01" && w.is === w.de).length
  const total = words.filter((w) => w.lesson === "a1-01").length - names + lesson.exercises.length
  await expect.poll(() => reviewCount(page)).toBe(total)
})

test("review mixes words and sentences in several formats @mobile", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "þreytt (weiblich)" }).click()
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("islenska")
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction("lessonProgress", "readwrite")
          tx.objectStore("lessonProgress").put({ lessonId: "a1-01", step: 6, completedAt: 1 })
          tx.oncomplete = () => { open.result.close(); resolve() }
        }
      })
  )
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

test("more typing", async ({ page }) => {
  await page.goto("/settings")
  await page.getByRole("checkbox", { name: "Mehr tippen" }).click()
  await expect(page.getByRole("checkbox", { name: "Mehr tippen" })).toBeChecked()
  await page.goto("/lessons/a1-02")
  await page.getByRole("tab", { name: "Anwenden" }).click()
  await expect(page.getByText("Schreib ganze Sätze.")).toBeVisible()
  await page.getByRole("button", { name: "Beginnen" }).click()
  await expect(page.locator("[data-item]")).toHaveAttribute("data-format", "gap")
})

test("diagnosis and override", async ({ page }) => {
  await page.goto("/lessons/a1-01")
  await page.getByRole("tab", { name: "Anwenden" }).click()
  await page.getByRole("button", { name: "Beginnen" }).click()
  while ((await page.locator("[data-item]").getAttribute("data-item")) !== "a1-01-e04") {
    await solve(page)
    await next(page)
  }
  await solve(page, { answer: "Ég ert Jón" })
  await expect(page.getByText("1. Person Singular")).toBeVisible()
  await page.getByRole("button", { name: "Meine Antwort war auch richtig" }).click()
  await expect(page.getByText("Als richtig gewertet")).toBeVisible()
  await page.goto("/settings")
  await expect(page.getByText("Ég ert Jón")).toBeVisible()
})

test("letter keys, dialogue, writing and speaking", async ({ page }) => {
  await page.goto("/lessons/a1-03")
  await page.getByRole("tab", { name: "Verstehen" }).click()
  await page.getByRole("button", { name: "Deutsch einblenden" }).click()
  await expect(page.getByText("Hi, Guðrún! Wie geht es dir?")).toBeVisible()

  await page.getByRole("tab", { name: "Produzieren" }).click()
  await page.getByRole("button", { name: "é", exact: true }).click()
  await expect(page.getByLabel("Dein Text")).toHaveValue("É")
  await expect.poll(() => storedText(page, "a1-03")).toBe("É")
  await page.reload()
  await expect(page.getByLabel("Dein Text")).toHaveValue("É")

  await page.getByRole("tab", { name: "Sprechen" }).click()
  for (const answer of ["Því miður er ég veik.", "Já, ég er heima. Ég er mjög þreytt.", "Nei, ég er ekki svöng en ég er þyrst."]) {
    await page.getByRole("button", { name: answer, exact: true }).click()
    await page.getByRole("button", { name: "Weiter" }).click()
  }
  await expect(page.getByText("Láttu þér batna!")).toBeVisible()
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
  await expect(page.getByRole("tab", { name: "Einstieg" })).toBeVisible()
  await page.goto("/lessons/a1-01")
  const played = page.waitForResponse((r) => r.url().includes("/audio/") && r.ok())
  await page.getByRole("button", { name: "Anhören: Halló!" }).click()
  expect((await played).fromServiceWorker()).toBe(true)
})

test("backup round trip rejects foreign files", async ({ page }) => {
  await page.goto("/settings")
  await page.getByRole("button", { name: "þreytt (weiblich)" }).click()
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Sicherung herunterladen" }).click()
  const file = await (await download).path()
  await page.getByRole("button", { name: "þreyttur (männlich)" }).click()
  const input = page.locator('input[type="file"]')
  await input.setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") })
  await page.getByRole("button", { name: "Ersetzen" }).click()
  await expect(page.getByText("keine gültige Sicherung")).toBeVisible()
  await input.setInputFiles(file)
  await page.getByRole("button", { name: "Ersetzen" }).click()
  await expect(page.getByRole("button", { name: "þreytt (weiblich)" })).toHaveAttribute("aria-pressed", "true")
})
