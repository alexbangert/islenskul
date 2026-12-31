"use client"

import { useSyncExternalStore } from "react"
import Link from "next/link"
import { useLiveQuery } from "dexie-react-hooks"
import { ArrowRightIcon, CheckIcon } from "lucide-react"
import { AudioProvider } from "@/components/audio"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { UnitPlayer } from "@/components/unit/unit-player"
import { useSettings } from "@/hooks/use-settings"
import type { AudioMap } from "@/lib/content/load"
import type { Drill, GrammarTable, GrammarTopic, Stage, Word } from "@/lib/content/schema"
import { finishedUnits } from "@/lib/db"
import { t } from "@/lib/strings"
import { WordList } from "./word-list"

export interface StageViewProps {
  stage: Stage
  /** Units of the stages before this one. */
  earlier: string[]
  words: Word[]
  drills: Drill[]
  topics: Pick<GrammarTopic, "id" | "title">[]
  tables: Record<string, GrammarTable>
  audio: AudioMap
  nextStageId?: string
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange)
  return () => window.removeEventListener("hashchange", onChange)
}

function show(id: string, replace = false) {
  if (replace) window.location.replace(`#${id}`)
  else window.location.hash = id
  window.scrollTo({ top: 0 })
}

/**
 * A stage as a list of small units. The open one is the URL fragment, so
 * "back" returns to the list and a single page works offline.
 */
export function StageView(props: StageViewProps) {
  const { stage, words, topics } = props
  const { units } = stage
  const open = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "")
  const { settings } = useSettings()
  const finished = useLiveQuery(finishedUnits)
  const index = units.findIndex((u) => u.id === open)
  const next = units.find((u) => !finished?.has(u.id))

  return (
    <AudioProvider audio={props.audio}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">{t.home.stage(stage.number)}</p>
          <h1 className="text-2xl font-semibold">{stage.title}</h1>
        </header>
        {finished === undefined ? null : index >= 0 ? (
          <UnitPlayer
            // Drawn anew if the setting arrives late or changes.
            key={`${open}-${settings.moreTyping}`}
            unit={units[index]}
            words={words}
            drills={props.drills}
            tables={props.tables}
            reached={[...props.earlier, ...units.slice(0, index + 1).map((u) => u.id)]}
            next={units[index + 1]}
            nextStageId={props.nextStageId}
            moreTyping={settings.moreTyping}
            onOpen={(id) => show(id, true)}
            onClose={() => show("", true)}
          />
        ) : (
          <>
            <p className="text-muted-foreground">{stage.goal}. {t.stage.intro(units.length)}</p>
            <ol className="flex flex-col divide-y rounded-2xl border">
              {units.map((u, i) => {
                const done = finished.has(u.id)
                return (
                  <li key={u.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="w-6 text-muted-foreground">{i + 1}</span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">{u.title}</span>
                      <span className="text-sm text-muted-foreground">{u.words.length > 0 ? t.unit.wordCount(u.words.length) : t.unit.practiceOnly}</span>
                    </span>
                    {done && <Badge variant="secondary"><CheckIcon data-icon="inline-start" />{t.unit.finished}</Badge>}
                    <Button variant={u === next ? "default" : "outline"} size="lg" aria-label={`${t.common.start}: ${u.title}`} onClick={() => show(u.id)}>
                      {done ? t.common.again : t.common.start}
                      {u === next && <ArrowRightIcon data-icon="inline-end" />}
                    </Button>
                  </li>
                )
              })}
            </ol>
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-medium">{t.stage.lookup}</h2>
              {words.length > 0 && <WordList words={words} />}
              <ul className="flex flex-col gap-2">
                {topics.map((topic) => (
                  <li key={topic.id}><Link className="underline underline-offset-4" href={`/grammar/${topic.id}`}>{topic.title}</Link></li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </AudioProvider>
  )
}
