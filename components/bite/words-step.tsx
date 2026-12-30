"use client"

import { useState } from "react"
import { AudioButton, playUrl, useAudioUrl } from "@/components/audio"
import { Button } from "@/components/ui/button"
import { useSettings } from "@/hooks/use-settings"
import { nounGender } from "@/lib/content/gender"
import type { Pair, Word } from "@/lib/content/schema"
import { t } from "@/lib/strings"
import { StepCard } from "./step-card"

export type NewWord = Word & { example?: Pair }

/** Tapping a word plays it and shows its meaning and a sentence with it. */
export function WordsStep({ words, onDone }: { words: NewWord[]; onDone: () => void }) {
  const [open, setOpen] = useState<string[]>([])
  const urlFor = useAudioUrl()
  const { settings } = useSettings()
  const reveal = (w: Word) => {
    if (!open.includes(w.id)) setOpen([...open, w.id])
    const url = urlFor(w.is)
    if (url) playUrl(url, settings.slow).catch(() => {})
  }
  return (
    <StepCard type="words" title={t.bite.words} description={t.bite.wordsText} done={open.length === words.length} onDone={onDone}>
      <div className="grid gap-2 sm:grid-cols-2">
        {words.map((w) => {
          const shown = open.includes(w.id)
          const gender = nounGender(w)
          return (
            <div key={w.id} className="flex flex-col gap-1">
              <Button
                size="lg"
                variant={shown ? "secondary" : "outline"}
                className="h-auto min-h-16 w-full flex-col gap-0.5 py-2 whitespace-normal"
                aria-expanded={shown}
                onClick={() => reveal(w)}
              >
                <span className="text-lg" lang="is">{shown && w.feminine ? `${w.is} · ${w.feminine}` : w.is}</span>
                <span className="flex flex-wrap items-baseline justify-center gap-x-2 font-normal text-muted-foreground">
                  <span>{shown ? w.de : t.bite.tap}</span>
                  {shown && gender && <span className="text-xs">({t.gender[gender]})</span>}
                </span>
              </Button>
              {shown && w.example && (
                <div className="flex items-start gap-1 pb-2">
                  <AudioButton text={w.example.is} />
                  <p className="flex min-w-0 flex-col">
                    <span className="font-medium" lang="is">{w.example.is}</span>
                    <span className="text-sm text-muted-foreground">{w.example.de}</span>
                  </p>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </StepCard>
  )
}
