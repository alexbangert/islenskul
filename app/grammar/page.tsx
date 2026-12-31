import type { Metadata } from "next"
import Link from "next/link"
import { getGrammarTopics } from "@/lib/content/load"
import { t } from "@/lib/strings"

export const metadata: Metadata = { title: t.grammar.title }

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{t.grammar.title}</h1>
        <p className="text-muted-foreground">{t.grammar.intro}</p>
      </header>
      <ul className="flex flex-col divide-y rounded-2xl border">
        {getGrammarTopics().map((topic) => (
          <li key={topic.id}>
            <Link href={`/grammar/${topic.id}`} className="flex flex-col gap-0.5 px-4 py-3 hover:bg-muted">
              <span className="font-medium">{topic.title}</span>
              <span className="text-sm text-muted-foreground">{topic.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
