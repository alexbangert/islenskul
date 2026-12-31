"use client"

import { useLiveQuery } from "dexie-react-hooks"
import { db, DEFAULT_SETTINGS } from "@/lib/db"

export function useSettings() {
  const stored = useLiveQuery(() => db.settings.get("settings"))
  return { settings: { ...DEFAULT_SETTINGS, ...stored } }
}
