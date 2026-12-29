"use client"

import { useRef, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { DownloadIcon, UploadIcon } from "lucide-react"
import { cacheAudio } from "@/components/audio"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { useSettings } from "@/hooks/use-settings"
import { db, exportData, importData, saveSettings } from "@/lib/db"
import { t } from "@/lib/strings"
import { GenderChoice } from "./gender-choice"

const s = t.settings

export function SettingsView({ audioUrls }: { audioUrls: string[] }) {
  const { settings, isSet } = useSettings()
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{s.gender}</CardTitle>
          <CardDescription>{s.genderText}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <GenderChoice value={isSet ? settings.gender : null} />
          <Field orientation="horizontal">
            <Checkbox id="slow" checked={settings.slow} onCheckedChange={(slow) => void saveSettings({ slow })} />
            <FieldContent>
              <FieldLabel htmlFor="slow">{s.slow}</FieldLabel>
              <FieldDescription>{s.slowText}</FieldDescription>
            </FieldContent>
          </Field>
          <Field orientation="horizontal">
            <Checkbox id="more-typing" checked={settings.moreTyping} onCheckedChange={(moreTyping) => void saveSettings({ moreTyping })} />
            <FieldContent>
              <FieldLabel htmlFor="more-typing">{s.moreTyping}</FieldLabel>
              <FieldDescription>{s.moreTypingText}</FieldDescription>
            </FieldContent>
          </Field>
        </CardContent>
      </Card>
      <OfflineCard urls={audioUrls} />
      <DataCard />
      <ReportsCard />
      <Card>
        <CardHeader>
          <CardTitle>{s.sources}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p>
            Beugungsformen: Beygingarlýsing íslensks nútímamáls. Stofnun Árna Magnússonar í íslenskum fræðum. Höfundur og
            ritstjóri Kristín Bjarnadóttir. <a className="underline" href="https://bin.arnastofnun.is">bin.arnastofnun.is</a>,
            Lizenz CC BY-SA 4.0. Für diese App auf den Kurswortschatz gekürzt.
          </p>
          <p>
            Stimmen: Piper-Modelle Salka, Steinn, Ugla und Búi, trainiert mit dem Korpus Talrómur der Universität Reykjavík,{" "}
            <a className="underline" href="http://hdl.handle.net/20.500.12537/104">hdl.handle.net/20.500.12537/104</a>, Lizenz CC BY 4.0.
          </p>
          <p>Lektionstexte und Erklärungen wurden mit KI erstellt und automatisch geprüft, aber nicht von Muttersprachlern redigiert.</p>
        </CardContent>
      </Card>
    </div>
  )
}

function OfflineCard({ urls }: { urls: string[] }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle")
  const [done, setDone] = useState(0)
  const save = async () => {
    setState("busy")
    setDone(0)
    try {
      await navigator.storage?.persist?.()
      await cacheAudio(urls, setDone)
      setState("done")
    } catch {
      setState("error")
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{s.offline}</CardTitle>
        <CardDescription>{s.offlineText}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Button size="lg" variant="outline" disabled={state === "busy"} onClick={save}>
          <DownloadIcon data-icon="inline-start" />
          {s.offlineSave}
        </Button>
        <span role="status">
          {state === "busy" && s.offlineBusy(done, urls.length)}
          {state === "done" && s.offlineDone}
          {state === "error" && s.offlineError}
        </span>
      </CardContent>
    </Card>
  )
}

function DataCard() {
  const file = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [message, setMessage] = useState("")

  const download = async () => {
    const url = URL.createObjectURL(new Blob([await exportData()], { type: "application/json" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `islenska-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }
  const restore = async () => {
    const json = pending
    setPending(null)
    if (json === null) return
    try {
      await importData(json)
      setMessage(s.importDone)
    } catch {
      setMessage(s.importError)
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{s.data}</CardTitle>
        <CardDescription>{s.dataText}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Button size="lg" variant="outline" onClick={download}>
          <DownloadIcon data-icon="inline-start" />
          {s.export}
        </Button>
        <Button size="lg" variant="outline" onClick={() => file.current?.click()}>
          <UploadIcon data-icon="inline-start" />
          {s.import}
        </Button>
        <input
          ref={file}
          type="file"
          accept="application/json"
          className="hidden"
          aria-label={s.import}
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ""
            if (f) setPending(await f.text())
          }}
        />
        <span role="status">{message}</span>
        <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{s.importTitle}</AlertDialogTitle>
              <AlertDialogDescription>{s.importText}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{s.cancel}</AlertDialogCancel>
              <AlertDialogAction onClick={restore}>{s.importOk}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}

function ReportsCard() {
  const reports = useLiveQuery(() => db.reports.reverse().toArray())
  return (
    <Card>
      <CardHeader>
        <CardTitle>{s.reports}</CardTitle>
        <CardDescription>{reports?.length ? s.reportsText : s.reportsNone}</CardDescription>
      </CardHeader>
      {Boolean(reports?.length) && (
        <CardContent>
          <ul className="flex flex-col gap-3">
            {reports!.map((r) => (
              <li key={r.id} className="flex flex-col">
                <span lang="is" className="font-medium">{r.input}</span>
                <span className="text-muted-foreground">
                  {t.common.solution}: <span lang="is">{r.solution}</span> ({r.exerciseId})
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  )
}
