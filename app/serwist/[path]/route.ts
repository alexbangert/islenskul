import { randomUUID } from "node:crypto"
import { createSerwistRoute } from "@serwist/turbopack"
import { getGrammarTopics, getStages } from "@/lib/content/load"

// The HTML changes with every build, so every build gets a new revision.
const revision = randomUUID()
const pages = [
  "/",
  "/grammar",
  "/review",
  "/progress",
  "/settings",
  "/~offline",
  ...getStages().map((s) => `/stages/${s.id}`),
  ...getGrammarTopics().map((g) => `/grammar/${g.id}`),
]

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } =
  createSerwistRoute({
    swSrc: "app/sw.ts",
    // Recordings are cached per page at runtime instead.
    globIgnores: ["public/audio/**/*"],
    additionalPrecacheEntries: pages.map((url) => ({ url, revision })),
    useNativeEsbuild: true,
  })
