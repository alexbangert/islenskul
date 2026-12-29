"use client"

import { useState } from "react"
import { ArrowRightIcon } from "lucide-react"
import { AudioButton } from "@/components/audio"
import { ChoiceList } from "@/components/exercise/choice-list"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import type { Lesson, Pair } from "@/lib/content/schema"
import { t } from "@/lib/strings"

function Line({ name, text, voice }: { name: string; text: Pair; voice?: string }) {
  return (
    <div className="flex items-start gap-2">
      <AudioButton text={text.is} voice={voice} />
      <div className="flex flex-col">
        <span className="text-sm text-muted-foreground">{name}</span>
        <span className="text-base font-medium" lang="is">{text.is}</span>
        <span className="text-muted-foreground">{text.de}</span>
      </div>
    </div>
  )
}

export function SpeakingStep({ speaking }: { speaking: Lesson["speaking"] }) {
  const [turnIndex, setTurnIndex] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const { partner, turns, closing } = speaking
  const turn = turns[turnIndex]
  const option = chosen === null ? null : turn?.options[chosen]
  const answerOf = (i: number) => turns[i].options.find((o) => o.ok)!

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.steps.speak}</CardTitle>
        <CardDescription>{speaking.setting}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {turns.slice(0, turnIndex).map((past, i) => (
          <div key={i} className="flex flex-col gap-4">
            <Line name={partner.name} text={past.partner} voice={partner.voice} />
            <Line name="Du" text={answerOf(i)} />
          </div>
        ))}
        {turn ? (
          <>
            <Line name={partner.name} text={turn.partner} voice={partner.voice} />
            <p className="font-medium">{turn.task}</p>
            <ChoiceList
              key={turnIndex}
              options={turn.options.map((o) => o.is)}
              answer={turn.options.findIndex((o) => o.ok)}
              chosen={chosen}
              onChoose={setChosen}
              lang="is"
            />
            {option && (
              <div role="status" className="flex flex-col gap-2">
                <p>{option.feedback}</p>
                <div className="flex items-center gap-1 text-muted-foreground">
                  <AudioButton text={answerOf(turnIndex).is} />
                  {t.lesson.speakAloud}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {closing && <Line name={partner.name} text={closing} voice={partner.voice} />}
            <p role="status">{t.lesson.speakDone}</p>
          </>
        )}
      </CardContent>
      <CardFooter>
        {turn ? (
          option && (
            <Button size="lg" onClick={() => { setTurnIndex(turnIndex + 1); setChosen(null) }}>
              {t.common.next}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          )
        ) : (
          <Button size="lg" variant="outline" onClick={() => setTurnIndex(0)}>{t.common.again}</Button>
        )}
      </CardFooter>
    </Card>
  )
}
