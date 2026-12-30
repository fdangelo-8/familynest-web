/**
 * The number of the bell, apart from its provider: the bars of the frame are
 * also drawn by the page «Senza rete» (#1008), which must not bring in the
 * Supabase client of `NotificationCount.tsx`.
 */
import { createContext, useContext } from "react";

export type NotificationCountValue = {
  /** Unread notifications the bell shows. 0 = no number, no dot. */
  count: number;
  /** Reads the number again (after «Segna tutte come lette», or on demand) */
  refresh: () => Promise<void>;
  /** Sets the number without asking (after «Segna tutte come lette»: 0) */
  setCount: (count: number) => void;
};

export const NotificationCountContext =
  createContext<NotificationCountValue | null>(null);

/** The number for the bell, and how to change it. Inside the app frame only. */
export function useNotificationCount(): NotificationCountValue {
  const value = useContext(NotificationCountContext);
  if (!value) {
    throw new Error(
      "useNotificationCount must be used inside <NotificationCountProvider>",
    );
  }
  return value;
}
