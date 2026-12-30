"use client"

import { useEffect, useEffectEvent, useState } from "react"
import { XIcon } from "lucide-react"
import { AudioButton, playUrl, stopAudio, useAudioUrl } from "@/components/audio"
import { Button } from "@/components/ui/button"
import { useSettings } from "@/hooks/use-settings"
import type { BiteStep, Lesson } from "@/lib/content/schema"
import { shuffle } from "@/lib/exercise/formats"
import { t } from "@/lib/strings"
import { cn } from "@/lib/utils"
import { StepCard } from "./step-card"

type Dialogue = Lesson["dialogue"]
type Chat = Extract<BiteStep, { type: "chat" }>

/** A recording that never ends must not block the conversation. */
const MAX_WAIT = 8_000
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The dialogue unfolds line by line and waits for the learner's answers. */
export function ChatStep({ step, dialogue, onDone }: { step: Chat; dialogue: Dialogue; onDone: () => void }) {
  const [at, setAt] = useState(step.from)
  /** The learner's line that has been answered last. */
  const [said, setSaid] = useState(-1)
  const [german, setGerman] = useState<number[]>([])
  const [options] = useState(() =>
    Object.fromEntries(
      Object.entries(step.wrong).map(([i, wrong]) => [i, shuffle([dialogue.lines[Number(i)].is, ...wrong.map((w) => w.is)], Math.random)])
    )
  )
  const [tried, setTried] = useState<string[]>([])
  const urlFor = useAudioUrl()
  const { settings } = useSettings()
  const done = at > step.to
  const mine = !done && dialogue.lines[at].speaker === step.you
  const waiting = mine && said !== at

  const speak = useEffectEvent(async (i: number) => {
    const line = dialogue.lines[i]
    const url = urlFor(line.is, dialogue.speakers[line.speaker].voice)
    if (url) await Promise.race([playUrl(url, settings.slow).catch(() => wait(600)), wait(MAX_WAIT)])
  })
  useEffect(() => {
    if (done || waiting) return
    let active = true
    speak(at).then(() => active && setAt(at + 1))
    return () => {
      active = false
      stopAudio()
    }
  }, [at, done, waiting])

  const answer = (text: string) => {
    if (text === dialogue.lines[at].is) {
      setTried([])
      setSaid(at)
    } else if (!tried.includes(text)) {
      setTried([...tried, text])
    }
  }
  const visible = dialogue.lines.slice(step.from, waiting ? at : at + 1).slice(0, step.to - step.from + 1)
  const lastWrong = waiting && step.wrong[at]?.find((w) => w.is === tried.at(-1))

  return (
    <StepCard type="chat" title={dialogue.title} description={t.bite.chatText(dialogue.speakers[step.you].name)} done={done} onDone={onDone}>
      <ol className="flex flex-col gap-3" aria-live="polite">
        {visible.map((line, k) => {
          const i = step.from + k
          const own = line.speaker === step.you
          const speaker = dialogue.speakers[line.speaker]
          return (
            <li key={i} className={cn("flex max-w-[85%] flex-col gap-1 rounded-2xl px-3 py-2", own ? "self-end bg-secondary" : "self-start border")}>
              <span className="text-sm text-muted-foreground">{own ? t.bite.you : speaker.name}</span>
              <span className="flex items-center gap-1">
                <AudioButton text={line.is} voice={speaker.voice} />
                <span className="text-base font-medium" lang="is">{line.is}</span>
              </span>
              {german.includes(i) || own ? (
                <span className="text-muted-foreground">{line.de}</span>
              ) : (
                <Button variant="ghost" size="sm" className="self-start" onClick={() => setGerman([...german, i])}>{t.bite.translate}</Button>
              )}
            </li>
          )
        })}
      </ol>
      {waiting && (
        <div className="flex flex-col gap-3">
          <p className="font-medium">{t.bite.say(dialogue.lines[at].de)}</p>
          <div className="flex flex-col gap-2">
            {options[at].map((o) => {
              const wrong = tried.includes(o)
              return (
                <Button
                  key={o}
                  size="lg"
                  variant={wrong ? "destructive" : "outline"}
                  className="h-auto min-h-10 justify-start py-2 text-left whitespace-normal"
                  aria-disabled={wrong}
                  lang="is"
                  onClick={() => answer(o)}
                >
                  {wrong && <XIcon data-icon="inline-start" />}
                  {o}
                </Button>
              )
            })}
          </div>
          <p role="status" className="min-h-6">{lastWrong ? lastWrong.why : ""}</p>
        </div>
      )}
    </StepCard>
  )
}
