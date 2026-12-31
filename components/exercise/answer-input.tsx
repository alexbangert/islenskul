"use client"

import { useRef, type ComponentProps } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const LETTERS = ["á", "é", "í", "ó", "ú", "ý", "ð", "þ", "æ", "ö"]

/** Text field with keys for the letters a German keyboard lacks. */
export function AnswerInput({
  value,
  onValueChange,
  ...props
}: {
  value: string
  onValueChange: (value: string) => void
} & Pick<ComponentProps<"input">, "id" | "disabled" | "autoFocus" | "aria-invalid">) {
  const ref = useRef<HTMLInputElement>(null)

  const insert = (letter: string) => {
    const el = ref.current
    if (!el) return
    const start = el.selectionStart ?? value.length
    const end = el.selectionEnd ?? value.length
    const before = value.slice(0, start)
    // Capitals only at the start of a text or sentence.
    const char = /(^|[.!?]\s+)$/.test(before) ? letter.toUpperCase() : letter
    onValueChange(before + char + value.slice(end))
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + 1, start + 1)
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <Input
        {...props}
        ref={ref}
        value={value}
        lang="is"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        onChange={(e) => onValueChange(e.target.value)}
      />
      <div className="flex flex-wrap gap-1" role="group" aria-label="Isländische Buchstaben">
        {LETTERS.map((l) => (
          <Button
            key={l}
            type="button"
            variant="outline"
            size="icon"
            disabled={props.disabled}
            // Keeps the caret in the field.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => insert(l)}
          >
            {l}
          </Button>
        ))}
      </div>
    </div>
  )
}
