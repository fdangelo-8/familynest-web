"use client";

import { useEffect, useState } from "react";
import { NEWS_SHEET_DELAY_MS } from "@/components/ui/AppFrame/NewsState";
import { InstallSheet } from "@/components/ui/InstallSheet/InstallSheet";
import { hasOpenOverlay } from "@/components/ui/overlay";
import { isInstalledApp } from "@/lib/installed-app";
import {
  canInvite,
  markInstalled,
  markShown,
  readInviteState,
  snoozeInvite,
} from "@/lib/install-invite";
import {
  getInstallPrompt,
  isPhoneForInvite,
  listenForInstallPrompt,
  subscribeInstallPrompt,
  takeInstallPrompt,
} from "@/lib/install-prompt";

/** Wait after the page is up: the news sheet, if due, comes first. */
const SETTLE_MS = NEWS_SHEET_DELAY_MS * 2;

type Variant = "android" | "ios";

/** iPhone and iPad (which may say it is a Mac, but has a touch screen). */
function isIos(): boolean {
  const { userAgent, maxTouchPoints } = navigator;
  if (/iPhone|iPad|iPod/.test(userAgent)) return true;
  return userAgent.includes("Macintosh") && maxTouchPoints > 1;
}

function focusIsInField(): boolean {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return false;
  return (
    active.isContentEditable ||
    active.matches(
      "textarea, select, input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio])",
    )
  );
}

/** The form to show now, or null when the invite is not for this device. */
function variantNow(): Variant | null {
  if (getInstallPrompt()) return "android";
  return isIos() ? "ios" : null;
}

/**
 * The invite to add the icon (#148, point 6), mounted in Today once its
 * content is there. One try for each arrival on the page: when the browser
 * offers the installation later, the try waits for the offer.
 */
export function InstallInvite() {
  const [variant, setVariant] = useState<Variant | null>(null);
  /** The sheet is asked to leave with its exit animation */
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    listenForInstallPrompt();
    // The visit is counted by `InstallVisit`, before `SETTLE_MS` is over.
    let done = false;
    let ready = false;

    const attempt = () => {
      if (done || !ready) return;
      if (window.location.pathname !== "/oggi") return;
      const next = variantNow();
      // No offer yet: it may still come.
      if (!next) return;
      done = true;
      const state = readInviteState();
      if (!state || !canInvite(state, Date.now())) return;
      if (isInstalledApp() || !isPhoneForInvite()) return;
      if (hasOpenOverlay() || focusIsInField()) return;
      markShown();
      setVariant(next);
    };

    let timer = 0;
    const settle = () => {
      timer = window.setTimeout(() => {
        ready = true;
        attempt();
      }, SETTLE_MS);
    };
    if (document.readyState === "complete") settle();
    else window.addEventListener("load", settle, { once: true });

    const unsubscribe = subscribeInstallPrompt(() => {
      // `appinstalled`: the offer is gone and the sheet leaves.
      const state = readInviteState();
      if (state?.installedAt !== undefined) setLeaving(true);
      attempt();
    });

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("load", settle);
      unsubscribe();
      setVariant(null);
      setLeaving(false);
    };
  }, []);

  if (!variant) return null;

  const later = () => {
    // Installed or accepted: nothing to postpone.
    if (readInviteState()?.installedAt === undefined) snoozeInvite(Date.now());
    setVariant(null);
  };

  const add = async () => {
    const event = takeInstallPrompt();
    try {
      if (!event) throw new Error("no offer");
      await event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === "accepted") markInstalled(Date.now());
    } catch {
      // The offer expired: it counts as «Non adesso», with no message.
    }
    setLeaving(true);
  };

  return (
    <InstallSheet
      open
      variant={variant}
      onClose={later}
      onAdd={add}
      closeRequested={leaving}
    />
  );
}
