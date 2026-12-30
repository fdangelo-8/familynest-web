"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNowMinute } from "@/components/calendario/useNowMinute";
import {
  modelFromSnapshot,
  viewOfCopyTile,
} from "@/components/oggi/from-snapshot";
import { HomeTile } from "@/components/oggi/HomeTiles";
import { it as oggiTexts } from "@/components/oggi/messages/it";
import { OfflineNotice, OggiMain, OggiView } from "@/components/oggi/OggiView";
import { isEmptyTile, type Mark } from "@/components/oggi/tiles";
import { BottomNavView } from "@/components/ui/AppFrame/BottomNav";
import { DesktopBar } from "@/components/ui/AppFrame/DesktopBar";
import { NestProvider } from "@/components/ui/AppFrame/NestProvider";
import { NotificationCountContext } from "@/components/ui/AppFrame/notification-count-context";
import { PhoneHeader } from "@/components/ui/AppFrame/PhoneHeader";
import { Shell } from "@/components/ui/AppFrame/Shell";
import { ShortcutsProvider } from "@/components/ui/AppFrame/Shortcuts";
import { SideNav } from "@/components/ui/AppFrame/SideNav";
import { SkipLink } from "@/components/ui/AppFrame/SkipLink";
import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { ControlledLens } from "@/components/ui/Lens/Lens";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { TodayScene } from "@/components/ui/TodayScene/TodayScene";
import { PLACEHOLDERS } from "@/lib/app-routes";
import { useShellLayout, useTabletPortrait } from "@/lib/breakpoints";
import { addDaysToDayKey, dayMoment, formatGreeting } from "@/lib/datetime";
import { it } from "@/lib/i18n/messages/it";
import type { Lens } from "@/lib/lens";
import type { TodaySnapshotV1 } from "@/lib/today-snapshot";

/** Nothing is checked in the view from the copy. */
const NO_MARKS: ReadonlyMap<string, Mark> = new Map();

/** The bell without network: no number, we do not know if there are new ones. */
const NO_NOTIFICATIONS = {
  count: 0,
  refresh: async () => {},
  setCount: () => {},
};

/**
 * Every link of the view opens its address with a navigation of the document:
 * without network the service worker then answers with this page at that
 * address (#1008, 534 grafica §10.1). On `window`, before the links of Next
 * can take the click.
 */
function useDocumentLinks(): void {
  useEffect(() => {
    const open = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const link = (event.target as Element).closest?.("a[href]");
      const href = link?.getAttribute("href");
      // «Vai al contenuto» and other places of this page stay as they are.
      if (!href?.startsWith("/")) return;
      event.preventDefault();
      event.stopPropagation();
      window.location.assign(href);
    };
    window.addEventListener("click", open, true);
    return () => window.removeEventListener("click", open, true);
  }, []);
}

/**
 * Where Oggi drawn from the copy of the phone goes, in the page «Senza rete»
 * (#1192, #1008). `copy` is given only when it belongs to the person of the
 * session saved in this browser. At `/oggi` it is the whole Oggi with its
 * frame; at any other address the page keeps its form (`rt1-24`) with the
 * navigation, to go back to Oggi. No Supabase client here, and the queue is
 * never sent.
 */
export function OfflineToday({
  copy,
  fallback,
  retrying,
  onRetry,
  announcement,
}: {
  copy: TodaySnapshotV1 | null;
  fallback: ReactNode;
  retrying: boolean;
  onRetry: () => void;
  /** «Ancora senza rete», said after a «Riprova» that found nothing */
  announcement: string;
}) {
  if (!copy) return fallback;
  return (
    <CopyFrame
      copy={copy}
      fallback={fallback}
      retrying={retrying}
      onRetry={onRetry}
      announcement={announcement}
    />
  );
}

function CopyFrame({
  copy,
  fallback,
  retrying,
  onRetry,
  announcement,
}: {
  copy: TodaySnapshotV1;
  fallback: ReactNode;
  retrying: boolean;
  onRetry: () => void;
  announcement: string;
}) {
  // Read in the browser only: there is a copy only after an effect.
  const [pathname] = useState(() => window.location.pathname);
  const isToday = pathname === "/oggi";
  // Always «Io» at the start: the lens of the profile is not in the copy.
  const [lens, setLens] = useState<Lens>("io");
  const me = copy.people.find((person) => person.id === copy.meId);
  const nest = useMemo(
    () =>
      me ? { name: me.name, color: me.color as MemberColor } : (null as null),
    [me],
  );
  useDocumentLinks();

  useEffect(() => {
    if (isToday) document.title = PLACEHOLDERS["oggi"].browserTitle;
  }, [isToday]);

  return (
    <NestProvider
      nestName={null}
      members={[]}
      me={nest}
      startLens="io"
      defaultVisibility="private"
    >
      <NotificationCountContext.Provider value={NO_NOTIFICATIONS}>
        <ControlledLens value={lens} onChange={setLens}>
          <ShortcutsProvider>
            {isToday ? <SkipLink /> : null}
            <Shell sidebar={<SideNav pathname={pathname} />}>
              {isToday ? (
                <>
                  <PhoneHeader pathname={pathname} />
                  <DesktopBar pathname={pathname} />
                  <CopyOggi
                    copy={copy}
                    lens={lens}
                    name={me?.name ?? null}
                    retrying={retrying}
                    onRetry={onRetry}
                  />
                  <p className="visivamente-nascosto" role="status">
                    {announcement}
                  </p>
                </>
              ) : (
                fallback
              )}
              <BottomNavView pathname={pathname} />
            </Shell>
          </ShortcutsProvider>
        </ControlledLens>
      </NotificationCountContext.Provider>
    </NestProvider>
  );
}

function CopyOggi({
  copy,
  lens,
  name,
  retrying,
  onRetry,
}: {
  copy: TodaySnapshotV1;
  lens: Lens;
  name: string | null;
  retrying: boolean;
  onRetry: () => void;
}) {
  // The clock of now, not of the copy: greeting, scene and «adesso».
  const nowMs = useNowMinute();
  const desktop = useShellLayout() !== "telefono";
  const tablet = useTabletPortrait();
  const { showToast } = useToast();
  const model = useMemo(
    () => (nowMs === 0 ? null : modelFromSnapshot(copy, lens, nowMs)),
    [copy, lens, nowMs],
  );
  // Only the installed app gets here: the scene is there on the phone.
  const scene =
    nowMs !== 0 && !desktop ? (
      <TodayScene
        shape={tablet ? "largo" : "telefono"}
        moment={dayMoment(nowMs)}
      />
    ) : null;
  // Without network nothing can be checked.
  const refuse = () => showToast({ text: it.offline.needsNetwork, icon: null });

  if (!model) return <OggiMain scene={scene}>{null}</OggiMain>;

  const tiles = model.tiles.flatMap((entry) => {
    const view = viewOfCopyTile(entry, NO_MARKS);
    return isEmptyTile(view, entry.size)
      ? []
      : [
          <HomeTile
            key={entry.tile}
            view={view}
            size={entry.size}
            onCheck={refuse}
          />,
        ];
  });
  return (
    <OggiMain scene={scene}>
      <OggiView
        desktop={desktop}
        nowMs={nowMs}
        greeting={formatGreeting(nowMs)}
        name={name}
        today={model.today}
        tomorrow={model.tomorrow}
        tomorrowKey={addDaysToDayKey(copy.dayKey, 1)}
        tomorrowPartial={model.tomorrowPartial}
        upcoming={model.upcoming}
        counts={model.counts}
        tiles={tiles}
        offlineNotice={
          <OfflineNotice
            desktop={desktop}
            at={Date.parse(copy.savedAt)}
            text={
              desktop ? oggiTexts.offlineTextCopyDesktop : oggiTexts.offlineText
            }
          >
            {/* In the line: no spinner and no change of look while it checks */}
            <Button variant="link" inactive={retrying} onClick={onRetry}>
              {oggiTexts.retry}
            </Button>
          </OfflineNotice>
        }
      />
    </OggiMain>
  );
}
