"use client";

import { useState } from "react";
import { setNotificationPreference } from "@/app/(app)/impostazioni/actions";
import { t } from "@/lib/i18n";
import { useSaver } from "./hooks";
import { it } from "./messages/it";
import type { Failure, SwitchKey } from "./model";

type SwitchError = {
  section: string;
  text: { network: string; server: string };
  reason: Failure;
};

/**
 * The switches of a page: each moves at once and saves with
 * `set_notification_preference`. If the saving fails the switch goes back and
 * the error stays under its section until the next saving works.
 */
export function useSwitches<K extends SwitchKey>(initial: Record<K, boolean>) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<SwitchError | null>(null);
  const saver = useSaver();

  async function change(key: K, title: string, section: string, next: boolean) {
    if (saver.has(key)) return;
    setError(null);
    setValues((current) => ({ ...current, [key]: next }));
    const result = await saver.run(key, () =>
      setNotificationPreference(key, next),
    );
    if (result && !result.ok) {
      setValues((current) => ({ ...current, [key]: !next }));
      setError({
        section,
        reason: result.reason,
        text: {
          network: t(it.preferenceFailedNetwork, { title }),
          server: t(it.preferenceFailedServer, { title }),
        },
      });
    }
  }

  return { values, error, busy: saver.busy, change };
}
