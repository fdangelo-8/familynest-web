"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  setDigestWeekdays,
  setMorningTime,
} from "@/app/(app)/impostazioni/actions";
import type { IconName } from "@/components/ui/Icon/Icon";
import { List, ValueRow } from "@/components/ui/List/List";
import {
  digestTimeLabel,
  isMorningDigestTime,
  type DigestTime,
} from "@/lib/digest";
import { DaysSheet } from "./DaysSheet";
import { it } from "./messages/it";
import {
  weekdaysText,
  type NotificationValues,
  type SaveResult,
} from "./model";
import { OfflineNotice, SaveAlert, SwitchRow } from "./Parts";
import { TimeSheet } from "./TimeSheet";
import { useSwitches } from "./useSwitches";

const MAIN = "main";
const INSIDE = "inside";

/** `/impostazioni/notifiche/sintesi`: the morning summary (§5, `mn1-16`). */
export function DigestView({
  values: initial,
  time: initialTime,
  days: initialDays,
}: {
  values: NotificationValues;
  time: DigestTime;
  days: number[];
}) {
  const router = useRouter();
  const [time, setTime] = useState<DigestTime>(initialTime);
  const [days, setDays] = useState(initialDays);
  const [sheet, setSheet] = useState<"time" | "days" | null>(null);
  const { values, error, busy, change } = useSwitches({
    morning_digest: initial.morning_digest,
    digest_events: initial.digest_events,
    digest_rides: initial.digest_rides,
    digest_deadlines: initial.digest_deadlines,
    digest_shopping: initial.digest_shopping,
  });

  async function saveTime(next: string): Promise<SaveResult> {
    if (!isMorningDigestTime(next)) return { ok: false, reason: "server" };
    const result = await setMorningTime(next);
    if (result.ok) {
      setTime(next);
      router.refresh();
    }
    return result;
  }

  async function saveDays(next: number[]): Promise<SaveResult> {
    const result = await setDigestWeekdays(next);
    if (result.ok) {
      setDays(next);
      router.refresh();
    }
    return result;
  }

  const row = (
    key: keyof typeof values,
    icon: IconName,
    title: string,
    section: string,
    line?: string,
  ) => (
    <SwitchRow
      icon={icon}
      title={title}
      line={line}
      checked={values[key]}
      busy={busy.has(key)}
      onChange={(next) => void change(key, title, section, next)}
    />
  );
  const alertFor = (section: string) =>
    error && error.section === section ? (
      <SaveAlert
        reason={error.reason}
        network={error.text.network}
        server={error.text.server}
      />
    ) : null;

  return (
    <>
      <OfflineNotice />
      <h1 className="impostazioni__titolo">{it.digestTitle}</h1>
      <p className="impostazioni__frase">{it.digestIntro}</p>

      <List flush className="impostazioni__alto">
        {row(
          "morning_digest",
          "sunrise",
          it.sendDigest,
          MAIN,
          it.sendDigestLine,
        )}
      </List>
      {alertFor(MAIN)}
      <List flush>
        <ValueRow
          label={it.atWhatTime}
          value={digestTimeLabel(time)}
          action="change"
          onEdit={() => setSheet("time")}
        />
        <ValueRow
          label={it.onWhichDays}
          value={weekdaysText(days)}
          action="change"
          onEdit={() => setSheet("days")}
        />
      </List>

      <h2 className="impostazioni__sezione">{it.whatIsInside}</h2>
      <List flush>
        {row("digest_events", "calendar", it.digestEvents, INSIDE)}
        {row("digest_rides", "car", it.digestRides, INSIDE)}
        {row("digest_deadlines", "hourglass", it.digestDeadlines, INSIDE)}
        {row("digest_shopping", "shopping-cart", it.digestShopping, INSIDE)}
      </List>
      {alertFor(INSIDE)}
      <p className="impostazioni__nota">{it.digestNote}</p>

      {sheet === "time" ? (
        <TimeSheet
          title={it.atWhatTime}
          value={time}
          allowed={isMorningDigestTime}
          rangeError={it.morningTimeRange}
          onSave={saveTime}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "days" ? (
        <DaysSheet
          value={days}
          onSave={saveDays}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </>
  );
}
