"use client";

import { useEffect, useState } from "react";
import { it as addTexts } from "@/components/aggiungi/messages/it";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { isSharedDevice } from "@/lib/auth/shared-device";
import { DEVICE_NAMES } from "@/lib/brand";
import { canKeepLocalCopy, clearDeviceData } from "@/lib/device-data";
import { deleteDeviceDatabase } from "@/lib/device-store";
import { t } from "@/lib/i18n";
import { readQueueIdentity } from "@/lib/offline-identity";
import { QUEUE_EVENT } from "@/lib/offline-queue";
import { flushQueue } from "@/lib/offline-send";
import { readTodaySnapshot } from "@/lib/today-snapshot";
import { createClient } from "@/lib/supabase/client";
import { SESSION_LOST_EVENT } from "@/lib/supabase/session-guard";
import { it as text } from "./messages/it";

const MESSAGE_MS = 8000;
const MAX_WAIT_S = 60;

/** A full page load: nothing of the old session stays in memory. */
function goToAccess() {
  window.location.replace("/accesso");
}

/**
 * In the frame of the app (#691): sends the queue when the app opens, when the
 * network comes back and when it is visible again (retries after 1, 2, 4… up to
 * 60 seconds); keeps who the queue belongs to; leaves for the sign-in page when
 * the session is lost. Draws only the hidden announcement of what was sent.
 */
export function DeviceDataWatch() {
  const { showToast } = useToast();
  const [announced, setAnnounced] = useState({ times: 0, message: "" });

  useEffect(() => {
    let alive = true;
    let running = false;
    let again = false;
    let failures = 0;
    let timer: number | undefined;

    const say = (message: string) =>
      showToast({ text: message, icon: null, duration: MESSAGE_MS });

    async function once() {
      const run = () => flushQueue(createClient());
      // One tab at a time sends.
      const report = navigator.locks
        ? await navigator.locks.request(DEVICE_NAMES.queueLock, run)
        : await run();
      if (!alive) return;
      if (report.signedOut) {
        goToAccess();
        return;
      }
      // The rows change with no other sign: said once for each sending (#1199).
      const [title] = report.sent;
      if (title !== undefined) {
        const message =
          report.sent.length === 1
            ? t(text.sentOne, { title })
            : t(text.sentMany, { count: report.sent.length });
        setAnnounced((current) => ({ times: current.times + 1, message }));
      }
      const refused = report.rejected.at(-1);
      if (report.undoFailed) say(addTexts.event.undoFailed);
      else if (refused !== undefined) say(t(text.rejected, { title: refused }));
      else if (report.expired) say(text.expired);
      if (report.retry) {
        const wait = Math.min(2 ** failures, MAX_WAIT_S);
        failures += 1;
        timer = window.setTimeout(() => {
          timer = undefined;
          void flush();
        }, wait * 1000);
      } else {
        failures = 0;
      }
    }

    async function flush() {
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        do {
          again = false;
          window.clearTimeout(timer);
          timer = undefined;
          await once();
        } while (again && alive);
      } finally {
        running = false;
      }
    }

    /** Who is signed in: needed to queue later, and to spot someone else's data. */
    async function identify() {
      if (!canKeepLocalCopy()) {
        if (isSharedDevice()) await deleteDeviceDatabase();
        return;
      }
      if (!navigator.onLine) return;
      const read = await readQueueIdentity(createClient());
      if (!alive) return;
      if (read.status === "gone") await clearDeviceData();
      else if (read.status === "ok") {
        await readTodaySnapshot(read.identity);
        // Who listens to the queue can now read the entries of this person.
        window.dispatchEvent(new Event(QUEUE_EVENT));
      }
    }

    const onOnline = () => {
      failures = 0;
      void identify();
      void flush();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void flush();
    };
    const onQueue = () => {
      // While a retry is waiting, the timer keeps its pace.
      if (timer === undefined) void flush();
    };

    window.addEventListener("online", onOnline);
    window.addEventListener(QUEUE_EVENT, onQueue);
    window.addEventListener(SESSION_LOST_EVENT, goToAccess);
    document.addEventListener("visibilitychange", onVisible);
    void identify().then(() => flush());

    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener(QUEUE_EVENT, onQueue);
      window.removeEventListener(SESSION_LOST_EVENT, goToAccess);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [showToast]);

  // The region is always there; a new node inside it is read again even when
  // the words are the same.
  return (
    <div aria-live="polite" className="visivamente-nascosto annuncio-coda">
      {announced.message ? (
        <span key={announced.times}>{announced.message}</span>
      ) : null}
    </div>
  );
}
