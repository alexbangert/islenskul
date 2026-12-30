"use client"

import type { ReactNode } from "react"
import { ArrowRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { t } from "@/lib/strings"

/** Moves the keyboard focus along when a new screen replaces the old one. */
const focusOnMount = (el: HTMLDivElement | null) => el?.focus({ preventScroll: true })

export function StepCard({
  type,
  title,
  description,
  done,
  onDone,
  children,
}: {
  type: string
  title: string
  description?: string
  done: boolean
  onDone: () => void
  children: ReactNode
}) {
  return (
    <Card ref={focusOnMount} tabIndex={-1} className="outline-none" data-step={type}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-5">{children}</CardContent>
      {done && (
        <CardFooter>
          <Button size="lg" onClick={onDone} autoFocus>
            {t.common.next}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </CardFooter>
      )}
    </Card>
  )
}
