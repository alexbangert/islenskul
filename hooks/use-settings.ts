"use client"

import { useLiveQuery } from "dexie-react-hooks"
import { db, DEFAULT_SETTINGS } from "@/lib/db"

/** `isSet` is undefined while loading, false until the learner has chosen a form. */
export function useSettings() {
  const stored = useLiveQuery(async () => (await db.settings.get("settings")) ?? null)
  return {
    settings: { ...DEFAULT_SETTINGS, ...stored },
    isSet: stored === undefined ? undefined : Boolean(stored?.gender),
  }
}
