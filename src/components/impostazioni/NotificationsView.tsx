"use client";

import type { IconName } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { t } from "@/lib/i18n";
import { useDevice } from "./hooks";
import { it } from "./messages/it";
import { morningLine, modeLabel, type NotificationValues } from "./model";
import { OfflineNotice, SaveAlert, SwitchRow } from "./Parts";
import { useSwitches } from "./useSwitches";

const NOW = "now";
const DIGEST = "digest";
const QUIET = "quiet";

/** `/impostazioni/notifiche`: what makes the phone ring (§5). */
export function NotificationsView({
  values: initial,
  morningTime,
  morningDays,
}: {
  values: NotificationValues;
  morningTime: string;
  morningDays: number[];
}) {
  const device = useDevice();
  const { values, error, busy, change } = useSwitches({
    rides: initial.rides,
    event_reminders: initial.event_reminders,
    assigned_todos: initial.assigned_todos,
    deadlines: initial.deadlines,
    shopping: initial.shopping,
    events: initial.events,
    birthdays: initial.birthdays,
    gifts: initial.gifts,
    quiet_hours: initial.quiet_hours,
    hide_content: initial.hide_content,
  });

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
      <h1 className="impostazioni__titolo">{it.notifications}</h1>
      <p className="impostazioni__frase">
        {device === "computer" ? it.introComputer : it.introPhone}
      </p>

      <List flush className="impostazioni__alto">
        <ListRow
          href="/impostazioni/notifiche/ricezione"
          icon="inbox"
          title={it.howToReceive}
          text={modeLabel(initial.delivery_mode)}
          arrow
        />
      </List>

      <h2 className="impostazioni__sezione">{it.immediately}</h2>
      <List flush>
        {row("rides", "car", it.rides, NOW, it.ridesLine)}
        {row("event_reminders", "clock", it.reminders, NOW, it.remindersLine)}
        {row("assigned_todos", "circle-check", it.todos, NOW)}
        {row("deadlines", "hourglass", it.deadlines, NOW, it.deadlinesLine)}
      </List>
      {alertFor(NOW)}

      <h2 className="impostazioni__sezione">
        {t(it.inDigest, { time: initial.evening_digest_time })}
      </h2>
      <List flush>
        {row("shopping", "shopping-cart", it.shopping, DIGEST)}
        {row("events", "pencil", it.events, DIGEST)}
        {row("birthdays", "cake", it.birthdays, DIGEST)}
        {row("gifts", "gift", it.gifts, DIGEST)}
      </List>
      {alertFor(DIGEST)}

      <List flush className="impostazioni__gruppo">
        {row("quiet_hours", "bell-off", it.quiet, QUIET, it.quietLine)}
        {row("hide_content", "eye-off", it.hideContent, QUIET)}
      </List>
      {alertFor(QUIET)}

      <List flush className="impostazioni__gruppo">
        <ListRow
          href="/impostazioni/notifiche/sintesi"
          icon="sunrise"
          title={it.morningDigest}
          text={morningLine({
            on: initial.morning_digest,
            time: morningTime,
            days: morningDays,
          })}
          arrow
        />
      </List>
    </>
  );
}
