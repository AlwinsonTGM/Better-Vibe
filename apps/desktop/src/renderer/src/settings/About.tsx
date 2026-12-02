import { useEffect, useState, type JSX } from 'react'
import type { AppInfo } from '../../../shared/ipc'
import {
  ABOUT_DISCLAIMER,
  ABOUT_LICENSE,
  ABOUT_LICENCE_FILES_LINE,
  ABOUT_REPO_LABEL,
  ABOUT_REPO_URL,
  aboutIdentity,
} from './about-copy'

/**
 * Settings > About (V4, issue #28): one quiet block stating what this app IS — its
 * name and the version the running bundle carries, the licence, where the source
 * lives, and the trademark line from `docs/research/mistral-tos-api-compliance.md`
 * §7(2). Before v4 the app gave the user nowhere to read any of it.
 *
 * Token layer only (`border-border` / `text-muted-foreground`, the same card recipe
 * as Settings > Environment), so the block holds across all six Prism quadrants and
 * light. The repo link is an EXTERNAL anchor: `target="_blank"` routes the click
 * through main's `setWindowOpenHandler` → `shell.openExternal`, no new IPC.
 */
export function About(): JSX.Element {
  const info = useAppInfo()
  return (
    <div className="flex flex-col gap-1.5 rounded-[9px] border border-border p-3 text-[13px] text-muted-foreground">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold text-foreground">{aboutIdentity(info)}</span>
        <span aria-hidden>·</span>
        <span>{ABOUT_LICENSE}</span>
        <span aria-hidden>·</span>
        <a
          href={ABOUT_REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="underline decoration-border underline-offset-2 hover:text-primary"
        >
          {ABOUT_REPO_LABEL}
        </a>
      </div>
      <p className="text-[12px] leading-normal text-muted-foreground/80">{ABOUT_DISCLAIMER}</p>
      <p className="text-[12px] leading-normal text-muted-foreground/80">
        {ABOUT_LICENCE_FILES_LINE}
      </p>
    </div>
  )
}

/**
 * The identity read: null until main answers, and null if it ever fails — the block then
 * shows the bare product name instead of an error, because there is nothing a user could
 * do about a failed name read that the fallback does not already cover.
 */
function useAppInfo(): AppInfo | null {
  const [info, setInfo] = useState<AppInfo | null>(null)
  useEffect(() => {
    let cancelled = false
    void window.api.getAppInfo().then((next) => {
      if (!cancelled) setInfo(next)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return info
}
