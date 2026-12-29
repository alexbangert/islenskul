import type { Metadata } from "next"
import { SettingsView } from "@/components/app/settings-view"
import { getAllAudioUrls } from "@/lib/content/load"
import { t } from "@/lib/strings"

export const metadata: Metadata = { title: t.settings.title }

export default function Page() {

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t.settings.title}</h1>
      <SettingsView audioUrls={getAllAudioUrls()} />
    </div>
  )
}
