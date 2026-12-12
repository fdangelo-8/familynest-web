"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import type { ChoosableColor } from "@/components/ui/ColorChoice/ColorChoice";
import { List, ListRow, ValueRow } from "@/components/ui/List/List";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { dayAndMonth, todayKeyInRome } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { memberColorLabel } from "@/lib/member-colors";
import { ColorSheet } from "./ColorSheet";
import { DangerZone } from "./DangerZone";
import { NameSheet } from "./NameSheet";
import {
  ACCOUNT_PAGE,
  deliveryLabel,
  type DeletionOutlook,
  type DeliveryMode,
  type Failure,
} from "./model";
import { it } from "./messages/it";
import { downloadMyData } from "./save";

export type ProfileViewProps = {
  /** The h1: the name of the account, or the name in the Nest when it is empty */
  name: string;
  /** Name in the Nest: gives the initial of the avatar */
  memberName: string;
  color: ChoosableColor;
  /** Colours of the other members of the Nest, without names */
  taken: ChoosableColor[];
  mail: string | null;
  /** Instant of the last password change, or `null` */
  passwordChangedAt: string | null;
  /** The day in Rome when the page was built: the first render of the browser */
  todayKey: string;
  /** «Accedi con Google» when the account has no password; else `null` */
  signInText: string | null;
  /** The page of A19 exists: «Modifica» and «Cambia» lead there */
  accountPageExists: boolean;
  delivery: DeliveryMode;
  householdName: string;
  outlook: DeletionOutlook;
  /** Row «Calendari collegati»: the line under it */
  calendarsInfo: string;
};

const DATA_ERROR: Record<Failure, string> = {
  network: it.dataErrorNetwork,
  server: it.dataErrorServer,
};

function subscribeOnline(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

function subscribeNothing() {
  return () => {};
}

/**
 * Content of «Il tuo profilo» (A17, #550): the head, then three blocks (the
 * data, the settings, the way out). On a computer the first block sits on the
 * left and the other two on the right. The name and the colour change in two
 * sheets and are shown at once.
 */
export function ProfileView({
  name: initialName,
  memberName,
  color: initialColor,
  taken,
  mail,
  passwordChangedAt,
  todayKey: serverToday,
  signInText,
  accountPageExists,
  delivery,
  householdName,
  outlook,
  calendarsInfo,
}: ProfileViewProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  // The day is read in the browser, but the first render uses the server's:
  // the text of the date is the same on both sides.
  const today = useSyncExternalStore(
    subscribeNothing,
    () => todayKeyInRome(),
    () => serverToday,
  );

  const [name, setName] = useState(initialName);
  const [color, setColor] = useState<ChoosableColor>(initialColor);
  const [sheet, setSheet] = useState<"name" | "color" | null>(null);

  /* ---------- Export ---------- */
  const [exporting, setExporting] = useState(false);
  const exportingRef = useRef(false);
  const [dataError, setDataError] = useState<Failure | null>(null);

  async function onDownload() {
    if (exportingRef.current) return;
    exportingRef.current = true;
    setExporting(true);
    setDataError(null);
    const result = await downloadMyData();
    exportingRef.current = false;
    setExporting(false);
    if (result.ok) {
      showToast({
        text: it.dataDownloaded,
        icon: "download",
        withoutNav: true,
      });
    } else {
      setDataError(result.reason);
    }
  }

  const passwordValue =
    passwordChangedAt === null
      ? undefined
      : t(it.passwordChanged, {
          // Noon of the day «today»: same first paint on the server and in the
          // browser, even when their clocks disagree about the year.
          date: dayAndMonth(
            new Date(passwordChangedAt),
            new Date(`${today}T12:00:00Z`),
          ),
        });
  const passwordText = signInText ?? passwordValue;
  const passwordAction =
    signInText === null && accountPageExists
      ? { editHref: ACCOUNT_PAGE }
      : { onEdit: undefined };

  return (
    <>
      {online ? null : <Alert variant="offline">{it.offlineText}</Alert>}
      <div className="colonne-profilo">
        <div className="colonne-profilo__colonna">
          <div className="testa-persona">
            <Avatar name={memberName} color={color} size="xl" nameShown />
            <div className="testa-persona__testi">
              <h1 className="testa-persona__nome">{name}</h1>
              <p className="testa-persona__sotto">{it.subtitle}</p>
            </div>
          </div>

          <section aria-label={it.yourData}>
            <List flush>
              <ValueRow
                label={it.labels.name}
                value={name}
                popup
                onEdit={() => setSheet("name")}
              />
              <ValueRow
                label={it.labels.color}
                value={memberColorLabel(color)}
                action="change"
                popup
                leading={<Avatar name={memberName} color={color} nameShown />}
                onEdit={() => setSheet("color")}
              />
              <ValueRow
                label={it.labels.mail}
                value={mail ?? undefined}
                {...(accountPageExists
                  ? { editHref: ACCOUNT_PAGE }
                  : { onEdit: undefined })}
              />
              <ValueRow
                label={it.labels.password}
                value={passwordText}
                action="change"
                {...passwordAction}
              />
            </List>
          </section>
        </div>

        <div className="colonne-profilo__colonna">
          <section
            className="colonne-profilo__blocco--filo"
            aria-label={it.yourSettings}
          >
            <List flush>
              <ListRow
                href="/impostazioni/notifiche"
                icon="bell"
                title={it.notifications}
                text={deliveryLabel(delivery)}
                arrow
              />
              <ListRow
                href="/calendari-collegati"
                icon="calendar"
                title={it.linkedCalendars}
                text={calendarsInfo}
                arrow
              />
              <ListRow
                icon="download"
                title={it.exportData}
                busy={exporting}
                onClick={() => void onDownload()}
                arrow
              />
            </List>
            {dataError ? (
              <Alert
                variant="errore"
                icon={dataError === "network" ? "wifi-off" : "circle-alert"}
              >
                {DATA_ERROR[dataError]}
              </Alert>
            ) : null}
          </section>

          <section
            className="colonne-profilo__blocco--filo"
            aria-label={it.leave}
          >
            <DangerZone
              householdName={householdName}
              initialOutlook={outlook}
            />
          </section>
        </div>
      </div>

      {sheet === "name" ? (
        <NameSheet
          initial={name}
          onClose={() => setSheet(null)}
          onSaved={(saved) => {
            setName(saved);
            router.refresh();
          }}
        />
      ) : null}
      {sheet === "color" ? (
        <ColorSheet
          current={color}
          taken={taken}
          onClose={() => setSheet(null)}
          onSaved={(saved) => {
            setColor(saved);
            // The Nest square in the frame shows the new colour.
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
