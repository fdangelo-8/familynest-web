"use client";

import { useRouter, usePathname } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { useFramePathname } from "@/components/ui/AppFrame/useFramePathname";
import { usePageSearchParams } from "@/components/ui/AppFrame/usePageSearchParams";
import { getShellLayout, useShellLayout } from "@/lib/breakpoints";
import { isValidDayKey, startOfDay } from "@/lib/datetime";
import { eventHref } from "@/lib/household-events";

/**
 * The address of the panel of an event (#1024, shared with A4c #671):
 * `<page>?impegno=<id>&giorno-impegno=<Rome day the occurrence starts>`, on
 * top of what the address of the page already has. The panel is one step of the
 * history: opening it from a row adds it, passing to another event replaces
 * it, closing takes it back. Nothing is asked to the server (`pushState`), so
 * the page behind is not read again and it works without network.
 */

const EVENT_PARAM = "impegno";
const DAY_PARAM = "giorno-impegno";

export type EventPanelTarget = {
  id: string;
  /** null when the address has no valid day: the next occurrence, as in A3 */
  day: string | null;
};

/** Id and day of an `eventHref`, or null for any other address. */
export function panelTargetOfHref(
  href: string,
): { id: string; day: string } | null {
  const url = new URL(href, "http://local");
  const id = /^\/impegni\/([^/]+)$/.exec(url.pathname)?.[1];
  const day = url.searchParams.get("giorno");
  return id && day ? { id: decodeURIComponent(id), day } : null;
}

/**
 * The event the address points at now. The address changes at once, the page
 * is drawn after: two arrows in a row must start from here.
 */
export function addressedEvent(): { id: string | null; day: string | null } {
  const params = new URLSearchParams(window.location.search);
  return { id: params.get(EVENT_PARAM), day: params.get(DAY_PARAM) };
}

/** The address of the page without the panel. */
function withoutPanel(path: string, query: string): string {
  const params = new URLSearchParams(query);
  params.delete(EVENT_PARAM);
  params.delete(DAY_PARAM);
  const rest = params.toString();
  return rest ? `${path}?${rest}` : path;
}

export function useEventPanelAddress(path: string) {
  const router = useRouter();
  const pathname = usePathname();
  const framePathname = useFramePathname();
  const params = usePageSearchParams();
  const layout = useShellLayout();

  const id = framePathname === path ? params.get(EVENT_PARAM) || null : null;
  const rawDay = params.get(DAY_PARAM);
  const day = rawDay !== null && isValidDayKey(rawDay) ? rawDay : null;
  const query = params.toString();

  // Opened from a row of this page: there is a step of the history to take
  // back. Opened by its address (reload, new tab, link): there is none.
  const openedHere = useRef(false);
  const wasOpen = useRef(id !== null);
  const closing = useRef(false);
  useEffect(() => {
    const open = id !== null;
    if (open && !wasOpen.current) openedHere.current = true;
    if (!open) openedHere.current = false;
    wasOpen.current = open;
    closing.current = false;
  }, [id]);

  // With the phone shape there is no panel: the page of A3 takes its place.
  useEffect(() => {
    if (id === null || pathname !== path) return;
    if (getShellLayout() !== "telefono") return;
    router.replace(
      day === null
        ? `/impegni/${encodeURIComponent(id)}`
        : eventHref(id, startOfDay(day)),
    );
  }, [id, day, layout, pathname, path, router]);

  const href = useCallback(
    (eventId: string, eventDay: string): string => {
      const next = new URLSearchParams(query);
      next.set(EVENT_PARAM, eventId);
      next.set(DAY_PARAM, eventDay);
      return `${path}?${next.toString()}`;
    },
    [path, query],
  );

  /** Opens the panel, or passes it to another event (no new step). */
  const open = useCallback(
    (eventId: string, eventDay: string) => {
      const url = href(eventId, eventDay);
      if (new URLSearchParams(window.location.search).has(EVENT_PARAM)) {
        window.history.replaceState(null, "", url);
      } else {
        window.history.pushState(null, "", url);
      }
    },
    [href],
  );

  const close = useCallback(() => {
    // A second Esc before the step is taken back would leave the page.
    if (closing.current) return;
    closing.current = true;
    if (openedHere.current) {
      window.history.back();
      return;
    }
    window.history.replaceState(null, "", withoutPanel(path, query));
  }, [path, query]);

  return {
    target: id === null ? null : ({ id, day } satisfies EventPanelTarget),
    href,
    open,
    close,
  };
}
