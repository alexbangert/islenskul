import { PhraseList } from "@/components/stage/phrase-list"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { Drill, GrammarTopic } from "@/lib/content/schema"
import { t } from "@/lib/strings"
import { GrammarTable } from "./grammar-table"
import { DrillPractice } from "./drill-practice"

export function GrammarTopicView({ topic, drills }: { topic: GrammarTopic; drills: Drill[] }) {
  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">{topic.title}</h1>
        <p className="text-muted-foreground">{topic.summary}</p>
      </header>
      {topic.sections.map((s) => (
        <section key={s.heading} className="flex flex-col gap-4">
          <h3 className="text-lg font-medium">{s.heading}</h3>
          {s.paragraphs.map((p) => <p key={p} className="leading-relaxed">{p}</p>)}
          {s.table && <GrammarTable table={s.table} />}
          {s.examples.length > 0 && <PhraseList items={s.examples} />}
        </section>
      ))}
      {topic.skill && <DrillPractice skill={topic.skill} drills={drills} />}
      <Card>
        <CardHeader>
          <CardTitle>{t.grammar.pitfalls}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-4">
            {topic.pitfalls.map((p) => (
              <li key={p.wrong} className="flex flex-col">
                <span lang="is" className="text-muted-foreground line-through">{p.wrong}</span>
                <span lang="is" className="font-medium">{p.right}</span>
                <span>{p.why}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </article>
  )
}
