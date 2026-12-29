import { randomUUID } from "node:crypto"
import { createSerwistRoute } from "@serwist/turbopack"
import { getAvailableLessons, getGrammarTopics } from "@/lib/content/load"

// The HTML changes with every build, so every build gets a new revision.
const revision = randomUUID()
const pages = [
  "/",
  "/grammar",
  "/review",
  "/progress",
  "/settings",
  "/~offline",
  ...getAvailableLessons().map((l) => `/lessons/${l.id}`),
  ...getGrammarTopics().map((g) => `/grammar/${g.id}`),
]

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } =
  createSerwistRoute({
    swSrc: "app/sw.ts",
    // Recordings are cached per lesson at runtime instead.
    globIgnores: ["public/audio/**/*"],
    additionalPrecacheEntries: pages.map((url) => ({ url, revision })),
    useNativeEsbuild: true,
  })
