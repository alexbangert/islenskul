import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { nounGender } from "@/lib/content/gender"
import type { Word } from "@/lib/content/schema"
import { t } from "@/lib/strings"

export function WordList({ words }: { words: Word[] }) {
  return (
    <Accordion>
      <AccordionItem value="words">
        <AccordionTrigger>{t.lesson.words(words.length)}</AccordionTrigger>
        <AccordionContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
            {words.map((w) => {
              const gender = nounGender(w)
              return (
                <div key={w.id} className="contents">
                  <dt lang="is" className="font-medium">
                    {w.feminine ? `${w.is} · ${w.feminine}` : w.is}
                  </dt>
                  <dd className="text-muted-foreground">{w.de}{gender && ` (${t.gender[gender]})`}</dd>
                </div>
              )
            })}
          </dl>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
