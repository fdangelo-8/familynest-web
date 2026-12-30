/**
 * The install offer of the browser (`beforeinstallprompt`, #148). The event
 * comes once, early and maybe before the screen that offers the icon, so it is
 * kept here. `installed` is the event `appinstalled`.
 */

import { markInstalled } from "@/lib/install-invite";

export type InstallPromptEvent = Event & {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/** The forms of the phone (F5 #506) with a finger: where the invite exists. */
export function isPhoneForInvite(): boolean {
  return (
    window.matchMedia("(max-width: 899px), (max-height: 599px)").matches &&
    window.matchMedia("(pointer: coarse)").matches
  );
}

let deferred: InstallPromptEvent | null = null;
let listening = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** Starts keeping the two events. Safe to call many times. */
export function listenForInstallPrompt(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("beforeinstallprompt", (event) => {
    // On a computer the browser keeps its own offer.
    if (!isPhoneForInvite()) return;
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    markInstalled(Date.now());
    emit();
  });
}

export function getInstallPrompt(): InstallPromptEvent | null {
  return deferred;
}

/** `prompt()` of an event can be called once only. */
export function takeInstallPrompt(): InstallPromptEvent | null {
  const event = deferred;
  deferred = null;
  return event;
}

export function subscribeInstallPrompt(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
