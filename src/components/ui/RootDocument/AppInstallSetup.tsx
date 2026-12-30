"use client";

import { useEffect } from "react";
import { listenForInstallPrompt } from "@/lib/install-prompt";
import { SERVICE_WORKER_PATH } from "@/lib/service-worker";

// As soon as the script runs, not after the hydration: the browser may offer
// the installation early.
if (
  typeof window !== "undefined" &&
  !window.location.pathname.startsWith("/desideri")
) {
  listenForInstallPrompt();
}

/**
 * Registers the service worker of the installable app (#148), in the
 * production build only and never from the public wish list. If the browser
 * does not allow it (private window, blocked) the app works as before, with no
 * message. Renders nothing.
 */
export function AppInstallSetup() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (window.location.pathname.startsWith("/desideri")) return;
    if (!("serviceWorker" in navigator)) return;
    const register = () => {
      try {
        void navigator.serviceWorker
          .register(SERVICE_WORKER_PATH, { scope: "/" })
          .catch(() => undefined);
      } catch {
        // Not allowed here: nothing to do.
      }
    };
    // After the page is loaded, so it takes nothing from the first paint.
    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
