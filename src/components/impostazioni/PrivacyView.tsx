"use client";

import { useRef, useState } from "react";
import { setDefaultVisibility } from "@/app/(app)/impostazioni/actions";
import { Alert } from "@/components/ui/Alert/Alert";
import { List, ListRow } from "@/components/ui/List/List";
import { hasAppRoute } from "@/lib/app-routes";
import { joinNames } from "@/lib/event-texts";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";
import { failureOfStatus, type Failure, type SaveResult } from "./model";
import { OfflineNotice } from "./Parts";
import { VisibilitySheet, type NewEventVisibility } from "./VisibilitySheet";

const CHILD_WISHLIST = (id: string) => `/figli/${id}/lista-desideri`;

/** Starts the download of «I tuoi dati». The file is prepared by the server. */
async function downloadMyData(): Promise<SaveResult> {
  try {
    const response = await fetch("/profilo/dati", {
      method: "POST",
      cache: "no-store",
    });
    if (!response.ok) {
      return { ok: false, reason: failureOfStatus(response.status) };
    }
    const blob = await response.blob();
    const disposition = response.headers.get("content-disposition") ?? "";
    const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "dati.json";
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** `/impostazioni/privacy`: who sees what, what is open to the outside, your data (§8). */
export function PrivacyView({
  visibility: initial,
  linkChildren,
  invited,
}: {
  visibility: NewEventVisibility;
  linkChildren: { id: string; name: string }[];
  /** Names of who is invited and waiting; `null` for who does not organize */
  invited: string[] | null;
}) {
  const [visibility, setVisibility] = useState(initial);
  const [sheet, setSheet] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportingRef = useRef(false);
  const [exported, setExported] = useState<"done" | Failure | null>(null);

  async function saveVisibility(next: NewEventVisibility): Promise<SaveResult> {
    const result = await setDefaultVisibility(next);
    if (result.ok) setVisibility(next);
    return result;
  }

  async function onExport() {
    if (exportingRef.current) return;
    exportingRef.current = true;
    setExporting(true);
    setExported(null);
    const result = await downloadMyData();
    exportingRef.current = false;
    setExporting(false);
    setExported(result.ok ? "done" : result.reason);
  }

  const linkNames = joinNames(linkChildren.map((child) => child.name));
  const linkText =
    linkChildren.length === 0
      ? it.nobody
      : t(it.countAndNames, {
          count: linkChildren.length,
          names:
            linkChildren.length === 1
              ? t(it.wishlistOne, { names: linkNames })
              : t(it.wishlistMany, { names: linkNames }),
        });
  const firstChild = linkChildren[0];
  const linksHref =
    firstChild && hasAppRoute(CHILD_WISHLIST(firstChild.id))
      ? CHILD_WISHLIST(firstChild.id)
      : null;
  const invitedText =
    invited === null
      ? null
      : invited.length === 0
        ? it.nobody
        : t(it.countAndNames, {
            count: invited.length,
            names: joinNames(invited),
          });

  return (
    <>
      <OfflineNotice />
      <h1 className="impostazioni__titolo">{it.privacy}</h1>

      <h2 className="impostazioni__sezione">{it.whoSees}</h2>
      <List flush>
        <ListRow
          onClick={() => setSheet(true)}
          icon="eye"
          title={it.newEventBorn}
          text={visibility === "household" ? it.visibilityAll : it.visibilityMe}
          arrow
        />
        {hasAppRoute("/calendari-collegati") ? (
          <ListRow
            href="/calendari-collegati"
            icon="eye-off"
            title={it.linkedBorn}
            text={it.linkedBornValue}
            arrow
          />
        ) : null}
        <ListRow
          icon="users"
          title={it.childProfiles}
          text={it.childProfilesValue}
        />
      </List>

      <h2 className="impostazioni__sezione">{it.outside}</h2>
      <List flush>
        {linksHref ? (
          <ListRow
            href={linksHref}
            icon="link"
            title={it.openLinks}
            text={linkText}
            arrow
          />
        ) : (
          <ListRow icon="link" title={it.openLinks} text={linkText} />
        )}
        {invitedText !== null ? (
          <ListRow
            href="/nest"
            icon="user-plus"
            title={it.invitesPending}
            text={invitedText}
            arrow
          />
        ) : null}
      </List>

      <h2 className="impostazioni__sezione">{it.yourData}</h2>
      <List flush>
        <ListRow
          onClick={() => void onExport()}
          icon="download"
          title={it.exportData}
          arrow
        />
      </List>
      {exporting ? null : exported === "done" ? (
        <Alert variant="ok" className="impostazioni__avviso">
          {it.exportDone}
        </Alert>
      ) : exported ? (
        <Alert
          variant="errore"
          icon={exported === "network" ? "wifi-off" : "circle-alert"}
          className="impostazioni__avviso"
        >
          {exported === "network"
            ? it.exportFailedNetwork
            : it.exportFailedServer}
        </Alert>
      ) : null}

      {sheet ? (
        <VisibilitySheet
          value={visibility}
          onSave={saveVisibility}
          onClose={() => setSheet(false)}
        />
      ) : null}
    </>
  );
}
