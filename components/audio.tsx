"use client"

import { createContext, useContext, useEffect, type ReactNode } from "react"
import { Volume2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useSettings } from "@/hooks/use-settings"
import type { AudioMap } from "@/lib/content/load"
import { t } from "@/lib/strings"

export const AUDIO_CACHE = "audio"
const DEFAULT_VOICE = "salka"
const AudioContext = createContext<AudioMap>({})

let player: HTMLAudioElement | null = null
let finish: (() => void) | null = null

export function stopAudio() {
  player?.pause()
  finish?.()
  finish = null
}

/** Resolves when playback ends or is stopped. Blobs avoid range requests, which caches cannot serve. */
export async function playUrl(url: string, slow: boolean): Promise<void> {
  stopAudio()
  const res = await fetch(url)
  if (!res.ok) throw new Error(`audio: ${res.status}`)
  const src = URL.createObjectURL(await res.blob())
  player ??= new Audio()
  const audio = player
  audio.src = src
  audio.playbackRate = slow ? 0.75 : 1
  try {
    await new Promise<void>((resolve, reject) => {
      finish = resolve
      audio.onended = () => resolve()
      audio.onerror = () => reject(new Error("audio playback failed"))
      audio.play().catch(reject)
    })
  } finally {
    URL.revokeObjectURL(src)
  }
}

export async function cacheAudio(
  urls: string[],
  onProgress?: (done: number) => void
): Promise<void> {
  if (!("caches" in window)) return
  const cache = await caches.open(AUDIO_CACHE)
  let done = 0
  const queue = [...urls]
  const worker = async () => {
    for (let url = queue.pop(); url; url = queue.pop()) {
      if (!(await cache.match(url))) await cache.add(url)
      onProgress?.(++done)
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
}

/** Provides the recordings of a page and stores them for offline use. */
export function AudioProvider({ audio, children }: { audio: AudioMap; children: ReactNode }) {
  useEffect(() => {
    // Best effort: without a connection the recordings simply load later.
    cacheAudio(Object.values(audio)).catch(() => {})
    return stopAudio
  }, [audio])
  return <AudioContext value={audio}>{children}</AudioContext>
}

export function useAudioUrl() {
  const audio = useContext(AudioContext)
  return (text: string, voice = DEFAULT_VOICE): string | undefined =>
    audio[`${voice}:${text}`]
}

export function AudioButton({
  text,
  voice,
  label,
}: {
  text: string
  voice?: string
  /** Shows a labelled button instead of the icon only. */
  label?: string
}) {
  const url = useAudioUrl()(text, voice)
  const { settings } = useSettings()
  if (!url) return null
  return (
    <Button
      type="button"
      variant={label ? "outline" : "ghost"}
      size={label ? "lg" : "icon"}
      aria-label={label ? undefined : `${t.common.play}: ${text}`}
      onClick={() => playUrl(url, settings.slow).catch(() => {})}
    >
      <Volume2Icon data-icon={label ? "inline-start" : undefined} />
      {label}
    </Button>
  )
}
