"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { it as texts } from "@/app/(pubblico)/senza-rete/messages/it";
import { OfflineToday } from "@/components/offline/OfflineToday";
import { PageError } from "@/components/ui/PageError/PageError";
import { SystemPage } from "@/components/ui/SystemPage/SystemPage";
import { brandText } from "@/lib/brand";
import { formatLongDay } from "@/lib/datetime";
import { it } from "@/lib/i18n/messages/it";
import { isInstalledApp } from "@/lib/installed-app";
import { MANIFEST_PATH } from "@/lib/pwa";
import { readTodaySnapshot, type TodaySnapshotV1 } from "@/lib/today-snapshot";

/** How the app was opened does not change while the page is up. */
const subscribe = () => () => {};
const readForm = () => (isInstalledApp() ? "installed" : "browser");
/** The server does not know: nothing of either form is drawn. */
const serverForm = () => null;

/**
 * True when a request reaches the server. The service worker does not answer
 * this one (not a page, not a static file), so without network it fails.
 */
async function hasNetwork(): Promise<boolean> {
  try {
    await fetch(MANIFEST_PATH, {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * «Senza rete» (#148, point 5): what the service worker shows, at the asked
 * address, when a page cannot be loaded. The server reads nothing about people
 * or the Nest; in the installed app the browser reads the copy of the phone.
 * «Riprova» and the return of the network load that address again.
 */
export function OfflinePage() {
  const form = useSyncExternalStore(subscribe, readForm, serverForm);
  const [retrying, setRetrying] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const reload = () => window.location.reload();
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, []);

  const retry = useCallback(() => {
    setRetrying(true);
    setAnnouncement("");
    void hasNetwork().then((online) => {
      // The spinner stays while the page loads again.
      if (online) {
        window.location.reload();
        return;
      }
      setRetrying(false);
      setAnnouncement(texts.stillOffline);
    });
  }, []);

  // `undefined` while the copy is being read: neither form is drawn yet.
  const [copy, setCopy] = useState<TodaySnapshotV1 | null | undefined>(
    undefined,
  );

  // Only in the installed app: on Android a browser tab shares the database
  // with it, and reading from a tab would remove its copy. The queue is never
  // sent from here: the frame of the app does it once the page loads again.
  useEffect(() => {
    if (form !== "installed") return;
    let alive = true;
    void readTodaySnapshot().then(
      (read) => {
        if (alive) setCopy(read);
      },
      () => {
        if (alive) setCopy(null);
      },
    );
    return () => {
      alive = false;
    };
  }, [form]);

  if (form === null || (form === "installed" && copy === undefined)) {
    return <main id="contenuto" />;
  }

  return (
    <OfflineToday
      copy={copy ?? null}
      retrying={retrying}
      onRetry={retry}
      announcement={announcement}
      fallback={
        <OfflineView
          form={form}
          retrying={retrying}
          onRetry={retry}
          announcement={announcement}
        />
      }
    />
  );
}

/** The two forms of the page; the gallery draws them too. */
export function OfflineView({
  form,
  retrying,
  onRetry,
  announcement,
  today,
}: {
  form: "browser" | "installed";
  retrying: boolean;
  onRetry: () => void;
  announcement: string;
  /** Written date of the installed form; default the one of the phone */
  today?: string;
}) {
  if (form === "browser") {
    return (
      <SystemPage
        eyebrow={texts.eyebrow}
        title={texts.title}
        text={brandText(texts.text)}
        primary={{ label: it.retry, onClick: onRetry, loading: retrying }}
        status={announcement}
      />
    );
  }

  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="senza-rete pagina-desktop--centrata"
    >
      <p className="senza-rete__data">{today ?? formatLongDay(new Date())}</p>
      <PageError
        headingLevel={1}
        title={texts.installedTitle}
        text={texts.installedText}
        onRetry={onRetry}
        retrying={retrying}
      />
      <p className="visivamente-nascosto" role="status">
        {announcement}
      </p>
    </main>
  );
}
