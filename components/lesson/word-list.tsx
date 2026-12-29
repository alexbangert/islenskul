import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import type { Word } from "@/lib/content/schema"
import { t } from "@/lib/strings"

const GENDER: Record<string, string> = { m: "m.", f: "f.", n: "n." }

export function WordList({ words }: { words: Word[] }) {
  return (
    <Accordion>
      <AccordionItem value="words">
        <AccordionTrigger>{t.lesson.words(words.length)}</AccordionTrigger>
        <AccordionContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
            {words.map((w) => (
              <div key={w.id} className="contents">
                <dt lang="is" className="font-medium">
                  {w.is}{" "}
                  <span className="font-normal text-muted-foreground">
                    {w.pos.startsWith("noun-") && GENDER[w.pos.slice(5)]}
                  </span>
                </dt>
                <dd className="text-muted-foreground">{w.de}</dd>
              </div>
            ))}
          </dl>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
