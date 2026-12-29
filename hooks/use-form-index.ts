"use client"

import { useEffect, useState } from "react"
import type { FormIndex } from "@/lib/content/schema"

let request: Promise<FormIndex> | null = null

function load(): Promise<FormIndex> {
  request ??= fetch("/data/form-index.json")
    .then((r) => {
      if (!r.ok) throw new Error(`form index: ${r.status}`)
      return r.json() as Promise<FormIndex>
    })
    .catch(() => {
      // Checking still works without it, only the diagnoses get coarser.
      request = null
      return {}
    })
  return request
}

export function useFormIndex(): FormIndex {
  const [forms, setForms] = useState<FormIndex>({})
  useEffect(() => {
    let active = true
    load().then((f) => active && setForms(f))
    return () => {
      active = false
    }
  }, [])
  return forms
}
