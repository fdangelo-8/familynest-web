"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { setOrganizers } from "@/app/(app)/impostazioni/actions";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { List, ListRow, ValueRow } from "@/components/ui/List/List";
import { joinNames } from "@/lib/event-texts";
import { AdminSheet } from "./AdminSheet";
import { useDevice } from "./hooks";
import { LeaveHousehold } from "./LeaveHousehold";
import { it } from "./messages/it";
import {
  appearanceLabel,
  notificationsLine,
  type Organizer,
  type SaveResult,
} from "./model";
import { OfflineNotice } from "./Parts";
import { appearanceToMode, type Appearance } from "@/lib/appearance";
import { useNewsState } from "@/components/ui/AppFrame/NewsState";
import { plural, t } from "@/lib/i18n";
import { it as texts } from "@/lib/i18n/messages/it";

/** `/impostazioni`: who lives here, who organizes and, on the phone, the rows to the pages (§2). */
export function SettingsHome({
  livesHere,
  adults,
  canChange,
  appearance,
  eveningTime,
  quiet,
  version,
  nestName,
  blocked,
  lastAdult,
  couple,
}: {
  livesHere: string;
  /** Adults with an account, in the order of the Nest */
  adults: Organizer[];
  canChange: boolean;
  appearance: Appearance;
  eveningTime: string;
  quiet: boolean;
  version: string;
  nestName: string;
  blocked: boolean;
  lastAdult: boolean;
  /** Exactly two members, both adults with an account */
  couple: boolean;
}) {
  const router = useRouter();
  const device = useDevice();
  const news = useNewsState();
  const [sheet, setSheet] = useState(false);
  // Always the values read by the server: after saving, or after a failure
  // that may have written a part, the page reads them again.
  const people = adults;
  const canEdit = canChange;
  const organizers = people.filter((person) => person.isAdmin);

  async function save(
    chosen: string[],
    requestId: string,
  ): Promise<SaveResult> {
    const result = await setOrganizers(chosen, requestId);
    router.refresh();
    return result;
  }

  const common = {
    label: it.organizes,
    value: joinNames(organizers.map((person) => person.name)),
    leading: organizers.map((person) => (
      <Avatar
        key={person.id}
        name={person.name}
        color={person.color}
        size="m"
        nameShown
      />
    )),
  };

  return (
    <>
      <OfflineNotice />
      <h1 className="impostazioni__titolo impostazioni__titolo--indice">
        {it.title}
      </h1>

      <List flush className="impostazioni__alto">
        <ValueRow label={it.livesHere} value={livesHere} />
        {canEdit ? (
          <ValueRow {...common} action="change" onEdit={() => setSheet(true)} />
        ) : (
          <ValueRow {...common} />
        )}
      </List>

      <div className="impostazioni__telefono">
        <h2 className="impostazioni__sezione">{it.presents}</h2>
        <List flush>
          <ListRow
            href="/impostazioni/aspetto"
            icon="palette"
            title={it.appearance}
            text={appearanceLabel(appearanceToMode(appearance), device)}
            arrow
          />
        </List>

        <h2 className="impostazioni__sezione">{it.alertsAndPrivacy}</h2>
        <List flush>
          <ListRow
            href="/impostazioni/notifiche"
            icon="bell"
            title={it.notifications}
            text={notificationsLine(eveningTime, quiet)}
            arrow
          />
          <ListRow
            href="/impostazioni/privacy"
            icon="shield-check"
            title={it.privacy}
            text={it.privacyLine}
            arrow
          />
        </List>

        <h2 className="impostazioni__sezione">{it.other}</h2>
        <List flush>
          <ListRow
            href="/impostazioni/novita"
            icon="megaphone"
            title={texts.news.title}
            text={news && news.newCount > 0 ? news.headline : undefined}
            tag={
              news && news.newCount > 0
                ? plural(texts.news.tag, news.newCount)
                : undefined
            }
            arrow
          />
          <ListRow
            href="/impostazioni/informazioni"
            icon="info"
            title={it.about}
            text={t(it.version, { version })}
            arrow
          />
        </List>
      </div>

      <div className="impostazioni__gruppo">
        <LeaveHousehold
          householdName={nestName}
          blocked={blocked}
          lastAdult={lastAdult}
        />
      </div>

      {sheet ? (
        <AdminSheet
          people={people}
          couple={couple}
          onSave={save}
          onClose={() => setSheet(false)}
        />
      ) : null}
    </>
  );
}
