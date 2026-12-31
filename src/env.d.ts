/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

/** Chromium's install prompt, held back for our own buttons. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>
  readonly userChoice: Promise<unknown>
}

interface Window {
  /** Set by InstallState.astro on the home and About pages. */
  swimInstall?: {
    event: BeforeInstallPromptEvent | null
    /** Closes the home page's bar for a while. */
    close(): void
    prompt(): Promise<void>
  }
}
