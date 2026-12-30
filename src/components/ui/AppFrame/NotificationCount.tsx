"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { countUnreadNotifications } from "@/lib/notifications";
import { NotificationCountContext } from "./notification-count-context";
import { useFramePathname } from "./useFramePathname";

export { useNotificationCount } from "./notification-count-context";

/**
 * The number of unread notifications for the bell (#39). The first value
 * comes from the server with the frame; the layout does not render again when
 * the page changes, so the number is read again in the browser at every
 * change of page. A failed read means a bell without number and no error.
 */
export function NotificationCountProvider({
  initialCount,
  children,
}: {
  initialCount: number;
  children: ReactNode;
}) {
  // The page below a sheet or the search is the same page: no new read.
  const pathname = useFramePathname();
  const [count, setCountState] = useState(initialCount);
  // A newer read wins; an answer that comes late is thrown away.
  const latest = useRef(0);
  const first = useRef(true);

  const refresh = useCallback(async () => {
    latest.current += 1;
    const mine = latest.current;
    const result = await countUnreadNotifications();
    if (mine !== latest.current) return;
    setCountState(result.ok ? result.count : 0);
  }, []);

  const setCount = useCallback((next: number) => {
    latest.current += 1;
    setCountState(Math.max(0, Math.floor(next)));
  }, []);

  useEffect(() => {
    // The server has just read it for this page.
    if (first.current) {
      first.current = false;
      return;
    }
    void refresh();
  }, [pathname, refresh]);

  const value = useMemo(
    () => ({ count, refresh, setCount }),
    [count, refresh, setCount],
  );
  return (
    <NotificationCountContext.Provider value={value}>
      {children}
    </NotificationCountContext.Provider>
  );
}
