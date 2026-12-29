"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { canKeepLocalCopy } from "@/lib/device-data";
import { fade } from "@/lib/pending-events";
import { it } from "./messages/it";

/**
 * «Senza rete» of the calendar on the phone (#1199, `ap1-43`): the bordered
 * notice that takes the place of the red one, with no «Riprova». The words
 * depend on whether this device may keep a queue. It comes and goes with a
 * dissolve.
 */
export function CalendarOfflineNotice({ show }: { show: boolean }) {
  const [mounted, setMounted] = useState(show);
  if (show && !mounted) setMounted(true);
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const animation = fade(element, show ? 0 : 1);
    let alive = true;
    if (!show) {
      void (animation?.finished ?? Promise.resolve()).then(
        () => {
          if (alive) setMounted(false);
        },
        () => {},
      );
    }
    return () => {
      alive = false;
      animation?.cancel();
    };
  }, [show, mounted]);

  if (!mounted) return null;
  return (
    <Alert variant="offline" bordered icon="wifi-off" lead="" alertRef={ref}>
      {canKeepLocalCopy() ? it.calendarOffline : it.calendarOfflineNoQueue}
    </Alert>
  );
}
