"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useOnline } from "@/components/impostazioni/hooks";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import { List, ListRow, ValueRow } from "@/components/ui/List/List";
import { SegmentedControl } from "@/components/ui/SegmentedControl/SegmentedControl";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { Toggle } from "@/components/ui/Toggle/Toggle";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { brandText, messages } from "@/lib/brand";
import { ICloudSheet, useICloudResult } from "./ICloudSheet";
import { it as local } from "./messages/it";
import {
  OfflineNotice,
  ReconnectNotice,
  announceUnlinked,
  takeLinked,
  useLinkToast,
} from "./notices";
import {
  PROVIDER_NAME,
  joinNames,
  keepOrder,
  type AccountDetail,
  type CalendarItem,
  type LinkNotice,
} from "./model";
import {
  disconnectAccount,
  requestSync,
  setCalendarEnabled,
  setCalendarVisibility,
} from "./save";

export type AccountViewProps = {
  account: AccountDetail;
  /** «15:40»: when the page was read */
  loadedAt: string;
  linkNotice: LinkNotice | null;
};

const texts = messages.calendariCollegati;

function summary(calendar: CalendarItem): ReactNode {
  if (!calendar.isEnabled) return texts.notBrought;
  if (calendar.failingSince) {
    return (
      <span className="riga-lista__allerta">
        {brandText(texts.failing, { since: calendar.failingSince })}
      </span>
    );
  }
  if (calendar.visibility === "busy") return texts.seesBusy;
  if (calendar.visibility === "household") return texts.seesTitle;
  return texts.seesNothing;
}

/**
 * The page of one account (cb1-39): which calendars to bring here, how the
 * others see the chosen one, what is read, and «Scollega». Switches and
 * segments save at the touch and go back if the save fails.
 */
export function AccountView({
  account,
  loadedAt,
  linkNotice,
}: AccountViewProps) {
  const router = useRouter();
  const online = useOnline();
  const { showToast } = useToast();
  const [, startTransition] = useTransition();
  const baseId = useId();
  const blockId = `${baseId}-scelta`;
  const hintId = `${baseId}-aiuto`;
  const provider = PROVIDER_NAME[account.provider];
  const headingRef = useRef<HTMLHeadingElement>(null);

  /* ---------- data: the order stays while the page is open ---------- */
  const [calendars, setCalendars] = useState(account.calendars);
  const [seen, setSeen] = useState(account.calendars);
  if (seen !== account.calendars) {
    setSeen(account.calendars);
    setCalendars((current) => keepOrder(current, account.calendars));
  }
  const calendarsRef = useRef(calendars);
  useEffect(() => {
    calendarsRef.current = calendars;
  });
  const patch = (id: string, value: Partial<CalendarItem>) =>
    setCalendars((current) =>
      current.map((c) => (c.id === id ? { ...c, ...value } : c)),
    );
  /* ---------- reading again ---------- */
  // One refresh only, after the synchronisations: a second one asked while the
  // first is still arriving can make Next load the whole page again, and the
  // chosen calendar is lost (#1207). So nothing is read while one is running:
  // the last to finish reads for everyone.
  const syncing = useRef(0);
  const unlinked = useRef(false);
  const refresh = () => {
    if (syncing.current > 0 || unlinked.current) return;
    startTransition(() => router.refresh());
  };
  const syncThenRefresh = () => {
    syncing.current += 1;
    void requestSync(account.id).then(() => {
      syncing.current -= 1;
      refresh();
    });
  };

  // An account never synchronised (just linked): one attempt when the page
  // opens, without notices (#1249).
  const openingRef = useRef(false);
  useEffect(() => {
    if (openingRef.current) return;
    openingRef.current = true;
    if (!account.neverSynced || account.reconnectText || !navigator.onLine) {
      return;
    }
    syncThenRefresh();
  });

  const [notice] = useState(linkNotice);
  useLinkToast(notice, null, () => headingRef.current?.focus());

  /* ---------- iCloud: just linked, or linked again from here ---------- */
  const [reconnecting, setReconnecting] = useState(false);
  const onICloudResult = useICloudResult(headingRef);
  useEffect(() => {
    // Later than the effects: the page shown again starts over once.
    const timer = window.setTimeout(() => {
      if (!takeLinked(account.id)) return;
      showToast({
        lead: PROVIDER_NAME.icloud,
        text: texts.toastLinked,
        withoutNav: true,
      });
      headingRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [account.id, showToast]);

  /* ---------- saving ---------- */
  const [failed, setFailed] = useState<"toggle" | "visibility" | null>(null);
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const inFlight = useRef(new Set<string>());
  const begin = (key: string) => {
    if (inFlight.current.has(key)) return false;
    inFlight.current.add(key);
    setSaving(new Set(inFlight.current));
    setFailed(null);
    return true;
  };
  const end = (key: string) => {
    inFlight.current.delete(key);
    setSaving(new Set(inFlight.current));
  };

  // «Annulla» of the toast switches the calendar on again with the latest `toggle`.
  const toggleRef = useRef<(id: string, next: boolean) => Promise<void>>(
    async () => undefined,
  );
  const toggle = async (id: string, next: boolean) => {
    const calendar = calendarsRef.current.find((c) => c.id === id);
    if (!calendar || !begin(id)) return;
    patch(id, { isEnabled: next });
    const saved = await setCalendarEnabled(id, next);
    end(id);
    if (!saved.ok) {
      patch(id, { isEnabled: !next });
      setFailed("toggle");
      return;
    }
    if (next) {
      syncThenRefresh();
      return;
    }
    showToast({
      lead: calendar.name,
      text: texts.toastCalendarOff,
      withoutNav: true,
      onUndo: () => void toggleRef.current(id, true),
    });
    refresh();
  };
  useEffect(() => {
    toggleRef.current = toggle;
  });

  /* ---------- the chosen calendar ---------- */
  const enabled = calendars.filter((c) => c.isEnabled);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const chosen = enabled.find((c) => c.id === chosenId) ?? enabled[0];
  const howSeen = chosen
    ? brandText(texts.howSeen, { calendar: chosen.name })
    : "";

  const changeVisibility = async (visibility: "busy" | "household") => {
    if (!chosen || chosen.visibility === visibility) return;
    const { id, visibility: before } = chosen;
    const key = `vista-${id}`;
    if (!begin(key)) return;
    patch(id, { visibility });
    const saved = await setCalendarVisibility(id, visibility);
    end(key);
    if (!saved.ok) {
      patch(id, { visibility: before });
      setFailed("visibility");
      return;
    }
    refresh();
  };

  /* ---------- «Scollega» ---------- */
  const [confirming, setConfirming] = useState(false);
  const unlink = async () => {
    const { ok } = await disconnectAccount(account.id);
    unlinked.current = ok;
    return ok;
  };
  const closeConfirm = () => {
    setConfirming(false);
    if (!unlinked.current) return;
    announceUnlinked({ accountId: account.id, provider: account.provider });
    startTransition(() => {
      router.replace("/calendari-collegati");
      router.refresh();
    });
  };

  const saveAlert = (
    <Alert variant="errore" className="collegati__errore">
      {texts.saveError}
    </Alert>
  );

  return (
    <div className="collegati">
      <h1 className="collegati__titolo" tabIndex={-1} ref={headingRef}>
        {account.title}
      </h1>
      <p className="collegati__frase collegati__mail">
        {brandText(texts.accountSubtitle, {
          email: account.email,
          updated: account.updated,
        })}
      </p>

      {!online || account.reconnectText ? (
        <div className="collegati__avvisi">
          {!online ? <OfflineNotice loadedAt={loadedAt} /> : null}
          {account.reconnectText ? (
            <ReconnectNotice
              provider={account.provider}
              text={account.reconnectText}
              online={online}
              onReconnectICloud={() => setReconnecting(true)}
            />
          ) : null}
        </div>
      ) : null}

      <section className="collegati__gruppo">
        <h2 className="collegati__sezione">{texts.calendarsSection}</h2>
        <List flush>
          {calendars.length === 0 ? (
            <ListRow
              icon="calendar"
              title={texts.noCalendarsTitle}
              text={
                account.provider === "icloud"
                  ? texts.icloud.noCalendarsHelp
                  : brandText(texts.noCalendarsText, { provider })
              }
            />
          ) : null}
          {calendars.map((calendar) => (
            <ListRow
              key={calendar.id}
              icon="calendar"
              title={calendar.name}
              text={summary(calendar)}
              saving={saving.has(calendar.id)}
              onSelect={
                calendar.isEnabled && enabled.length > 1
                  ? () => setChosenId(calendar.id)
                  : undefined
              }
              selected={chosen?.id === calendar.id}
              selectControls={blockId}
              selectDescribedBy={hintId}
              selectInactive={!online}
              trailing={
                <Toggle
                  aria-label={brandText(texts.bring, {
                    calendar: calendar.name,
                  })}
                  checked={calendar.isEnabled}
                  busy={saving.has(calendar.id)}
                  inactive={!online}
                  onChange={(next) => void toggle(calendar.id, next)}
                />
              }
            />
          ))}
        </List>
        <VisuallyHidden>
          <span id={hintId}>{texts.chooseHint}</span>
        </VisuallyHidden>
        {failed === "toggle" ? saveAlert : null}
      </section>

      {chosen ? (
        <div className="collegati__scelta" id={blockId}>
          <p className="titoletto-gruppo">{howSeen}</p>
          <div className="contenitore-selettore">
            <SegmentedControl
              className="selettore--vista"
              aria-label={howSeen}
              options={[
                { value: "household", label: texts.segmentTitle },
                { value: "busy", label: texts.segmentBusy },
              ]}
              value={chosen.visibility}
              inactive={!online}
              onChange={(value) => {
                if (value !== "private") void changeVisibility(value);
              }}
            />
          </div>
          {failed === "visibility" ? saveAlert : null}
        </div>
      ) : null}

      <section className="collegati__gruppo">
        <h2 className="collegati__sezione">{texts.readSection}</h2>
        <List flush>
          <ValueRow label={texts.readLabel} value={texts.readValue} />
          <ValueRow
            label={
              account.provider === "icloud"
                ? local.icloudNotReadLabel
                : texts.notReadLabel
            }
            value={texts.notReadValue}
          />
          <ValueRow label={texts.writeLabel} value={texts.writeValue} />
        </List>
      </section>

      <div className="collegati__gruppo collegati__scollega">
        <Button
          variant="pericolo"
          inactive={!online}
          aria-haspopup="dialog"
          onClick={() => setConfirming(true)}
        >
          {brandText(texts.unlink, { provider })}
        </Button>
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={closeConfirm}
        title={brandText(texts.unlinkTitle, { email: account.email })}
        text={
          account.provider === "icloud"
            ? brandText(texts.icloud.unlinkText)
            : enabled.length > 0
              ? brandText(texts.unlinkWithCalendars, {
                  names: joinNames(enabled.map((c) => c.name)),
                  provider,
                })
              : brandText(texts.unlinkNothing, { provider })
        }
        errorText={texts.unlinkError}
        actions={[
          {
            label: texts.unlinkAction,
            variant: "pericolo-pieno",
            onClick: unlink,
          },
        ]}
      />

      {reconnecting ? (
        <ICloudSheet
          online={online}
          reconnectEmail={account.email}
          onClose={(result) => {
            setReconnecting(false);
            if (result) onICloudResult(result);
          }}
        />
      ) : null}
    </div>
  );
}
