"use client"

import { useState } from "react"
import { CheckIcon } from "lucide-react"
import { playUrl, useAudioUrl } from "@/components/audio"
import { Button } from "@/components/ui/button"
import { useSettings } from "@/hooks/use-settings"
import { nounGender } from "@/lib/content/gender"
import type { Word } from "@/lib/content/schema"
import { shuffle } from "@/lib/exercise/formats"
import { t } from "@/lib/strings"
import { StepCard } from "./step-card"

type Side = "is" | "de"

/** Match each word with its meaning by tapping one of each. */
export function PairsStep({ words, onDone }: { words: Word[]; onDone: () => void }) {
  const [columns] = useState(() => ({ is: shuffle(words, Math.random), de: shuffle(words, Math.random) }))
  const [picked, setPicked] = useState<{ side: Side; id: string } | null>(null)
  const [matched, setMatched] = useState<string[]>([])
  const [message, setMessage] = useState("")
  const urlFor = useAudioUrl()
  const { settings } = useSettings()

  const pick = (side: Side, word: Word) => {
    const url = side === "is" && urlFor(word.is)
    if (url) playUrl(url, settings.slow).catch(() => {})
    if (!picked || picked.side === side) {
      setMessage("")
      setPicked(picked?.id === word.id ? null : { side, id: word.id })
      return
    }
    const ok = picked.id === word.id
    if (ok) setMatched([...matched, word.id])
    const gender = nounGender(word)
    setMessage(ok ? `${word.is} = ${word.de}${gender ? ` (${t.gender[gender]})` : ""}` : t.unit.noPair)
    setPicked(null)
  }

  const column = (side: Side) => (
    <div className="flex flex-col gap-2" role="group" aria-label={side === "is" ? t.unit.icelandic : t.unit.german}>
      {columns[side].map((w) => {
        const found = matched.includes(w.id)
        const active = picked?.side === side && picked.id === w.id
        return (
          <Button
            key={w.id}
            size="lg"
            variant={active ? "default" : found ? "secondary" : "outline"}
            className="h-auto min-h-12 py-2 whitespace-normal"
            aria-pressed={active}
            // Stays focusable, so that the keyboard position is not lost.
            aria-disabled={found}
            lang={side === "is" ? "is" : undefined}
            onClick={() => !found && pick(side, w)}
          >
            {found && <CheckIcon data-icon="inline-start" />}
            {w[side]}
          </Button>
        )
      })}
    </div>
  )
  return (
    <StepCard type="pairs" title={t.unit.pairs} description={t.unit.pairsText} done={matched.length === words.length} onDone={onDone}>
      <div className="grid grid-cols-2 gap-3">
        {column("is")}
        {column("de")}
      </div>
      <p role="status" className="min-h-6 text-muted-foreground">{message}</p>
    </StepCard>
  )
}
