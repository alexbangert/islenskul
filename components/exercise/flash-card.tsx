"use client"

import { useEffect, useState } from "react"
import { CheckIcon, XIcon } from "lucide-react"
import { AudioButton } from "@/components/audio"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { useSettings } from "@/hooks/use-settings"
import { resolveGender } from "@/lib/answer/normalize"
import type { CardView } from "@/lib/exercise/formats"
import { t } from "@/lib/strings"
import type { Result } from "./feedback"

/** The learner recalls the other side and rates the memory. */
export function FlashCard({ view, onResult }: { view: CardView; onResult: (result: Result) => void }) {
  const [open, setOpen] = useState(false)
  const { settings } = useSettings()
  const is = resolveGender(view.is, settings.gender)
  const rate = (known: boolean) =>
    onResult({ verdict: known ? "correct" : "wrong", solution: is, issues: [] })

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "1") rate(false)
      if (e.key === "2") rate(true)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const icelandic = (
    <div className="flex items-center gap-1">
      <AudioButton text={is} />
      <p className="text-2xl font-medium" lang="is">{is}</p>
      {view.gender && <span className="text-muted-foreground">({t.gender[view.gender]})</span>}
    </div>
  )
  const german = <p className="text-2xl font-medium">{view.de}</p>
  return (
    <div className="flex flex-col gap-5">
      {view.recall ? german : icelandic}
      {open ? (
        <>
          <Separator />
          <div role="status">{view.recall ? icelandic : german}</div>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" variant="outline" aria-keyshortcuts="1" onClick={() => rate(false)}>
              <XIcon data-icon="inline-start" />
              {t.exercise.notKnown}
            </Button>
            <Button size="lg" aria-keyshortcuts="2" onClick={() => rate(true)}>
              <CheckIcon data-icon="inline-start" />
              {t.exercise.known}
            </Button>
          </div>
        </>
      ) : (
        <Button size="lg" className="self-start" autoFocus onClick={() => setOpen(true)}>{t.exercise.reveal}</Button>
      )}
    </div>
  )
}
