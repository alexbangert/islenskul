import { AudioButton } from "@/components/audio"
import type { Pair } from "@/lib/content/schema"

export function PhraseList({ items }: { items: Pair[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((p) => (
        <li key={p.is} className="flex items-start gap-2">
          <AudioButton text={p.is} />
          <div className="flex min-w-0 flex-col">
            <span className="text-base font-medium" lang="is">{p.is}</span>
            <span className="text-muted-foreground">{p.de}</span>
            {p.note && <span className="text-sm text-muted-foreground">{p.note}</span>}
          </div>
        </li>
      ))}
    </ul>
  )
}
