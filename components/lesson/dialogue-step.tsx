"use client"

import { useRef, useState } from "react"
import { PlayIcon, SquareIcon } from "lucide-react"
import { AudioButton, playUrl, stopAudio, useAudioUrl } from "@/components/audio"
import { ChoiceList } from "@/components/exercise/choice-list"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { useSettings } from "@/hooks/use-settings"
import type { Lesson } from "@/lib/content/schema"
import { t } from "@/lib/strings"
import { cn } from "@/lib/utils"

export function DialogueStep({ dialogue }: { dialogue: Lesson["dialogue"] }) {
  const [german, setGerman] = useState(false)
  const [playing, setPlaying] = useState<number | null>(null)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const run = useRef(0)
  const urlFor = useAudioUrl()
  const { settings } = useSettings()

  const stop = () => {
    run.current++
    stopAudio()
    setPlaying(null)
  }
  const playAll = async () => {
    const id = ++run.current
    for (const [i, line] of dialogue.lines.entries()) {
      const url = urlFor(line.is, dialogue.speakers[line.speaker].voice)
      if (!url) continue
      setPlaying(i)
      await playUrl(url, settings.slow).catch(() => {})
      if (run.current !== id) return
    }
    setPlaying(null)
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{dialogue.title}</CardTitle>
          <CardDescription>{dialogue.setting}</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col gap-3">
            {dialogue.lines.map((line, i) => {
              const speaker = dialogue.speakers[line.speaker]
              return (
                <li key={i} className={cn("flex items-start gap-2 rounded-xl p-1", playing === i && "bg-muted")}>
                  <AudioButton text={line.is} voice={speaker.voice} />
                  <div className="flex flex-col">
                    <span className="text-sm text-muted-foreground">{speaker.name}</span>
                    <span className="text-base font-medium" lang="is">{line.is}</span>
                    {german && <span className="text-muted-foreground">{line.de}</span>}
                  </div>
                </li>
              )
            })}
          </ol>
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2">
          {playing === null ? (
            <Button size="lg" onClick={playAll}>
              <PlayIcon data-icon="inline-start" />
              {t.lesson.playAll}
            </Button>
          ) : (
            <Button size="lg" onClick={stop}>
              <SquareIcon data-icon="inline-start" />
              {t.lesson.stop}
            </Button>
          )}
          <Button size="lg" variant="outline" aria-pressed={german} onClick={() => setGerman(!german)}>
            {german ? t.common.hideGerman : t.common.showGerman}
          </Button>
        </CardFooter>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t.lesson.questions}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {dialogue.questions.map((q, i) => (
            <div key={q.question} className="flex flex-col gap-2">
              <p className="font-medium">{q.question}</p>
              <ChoiceList
                options={q.options}
                answer={q.answer}
                chosen={answers[i] ?? null}
                onChoose={(c) => setAnswers({ ...answers, [i]: c })}
              />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
