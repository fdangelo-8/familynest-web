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
import { ConnectList, ConnectRow } from "@/components/ui/ConnectRow/ConnectRow";
import { Icon } from "@/components/ui/Icon/Icon";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { List, ListRow } from "@/components/ui/List/List";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { brandRich, messages } from "@/lib/brand";
import { useShellLayout } from "@/lib/breakpoints";
import { ConnectForm } from "./ConnectForm";
import { ConnectSheet } from "./ConnectSheet";
import { ICloudSheet, useICloudResult } from "./ICloudSheet";
import {
  LinkAlert,
  OfflineNotice,
  ReconnectNotice,
  linkProblem,
  takeUnlinked,
  useLinkToast,
  type Unlinked,
} from "./notices";
import {
  PROVIDERS,
  PROVIDER_ICON,
  PROVIDER_LINE,
  PROVIDER_NAME,
  PROVIDER_SERVICE,
  type AccountRow,
  type LinkNotice,
  type ProviderKey,
} from "./model";
import { PreConnectSheet } from "./PreConnectSheet";
import { requestSync } from "./save";

export type CalendarsViewProps = {
  accounts: AccountRow[];
  /** «Con il titolo»: «Lavoro» di Laura, … (mine and of the other adults) */
  titled: string[];
  /** «Solo come «occupato»» */
  busy: string[];
  /** Accounts out of date: they are synchronised when the page opens */
  stale: boolean;
  /** «15:40»: when the page was read */
  loadedAt: string;
  /** Mail of the account just linked again (read from the database) */
  alreadyLinkedEmail: string | null;
  /** What the way back from the provider said, if the adult just came back */
  linkNotice: LinkNotice | null;
};

const texts = messages.calendariCollegati;

/** Microsoft pages where the permission given to an app can be taken away. */
const MICROSOFT_PERSONAL = "https://account.live.com/consent/Manage";
const MICROSOFT_WORK = "https://myapps.microsoft.com";

/**
 * «Calendari collegati» (A12, #545; boards cb1-38, cb1-41, cb1-42): my
 * accounts, how the others see the calendars, the notices, and the empty state
 * with the two rows «Collega». Linked calendars are read only.
 */
export function CalendarsView({
  accounts: allAccounts,
  titled,
  busy,
  stale,
  loadedAt,
  alreadyLinkedEmail,
  linkNotice,
}: CalendarsViewProps) {
  const router = useRouter();
  const online = useOnline();
  const computer = useShellLayout() !== "telefono";
  const countId = useId();
  const [, startTransition] = useTransition();
  const [notice] = useState(linkNotice);
  const [sheet, setSheet] = useState<"choose" | ProviderKey | null>(null);
  const [leaving, setLeaving] = useState<ProviderKey | null>(null);
  const [unlinked, setUnlinked] = useState<Unlinked | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { showToast } = useToast();
  /** «Ricollega iCloud»: the mail of that account */
  const [reconnectEmail, setReconnectEmail] = useState<string>();
  const onICloudResult = useICloudResult(headingRef);

  // An account just unlinked must not come back from a copy read before.
  const accounts = allAccounts.filter((a) => a.id !== unlinked?.accountId);
  const empty = accounts.length === 0;

  useLinkToast(notice, alreadyLinkedEmail);

  // When the page opens: what is out of date is synchronised, without notices.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !stale || !navigator.onLine) return;
    started.current = true;
    void requestSync().then(() => startTransition(() => router.refresh()));
  }, [stale, router]);

  // Back from «Scollega»: the toast, and the focus on the title.
  useEffect(() => {
    // Later than the effects: the page shown again starts over once.
    const timer = window.setTimeout(() => {
      const value = takeUnlinked();
      if (!value) return;
      setUnlinked(value);
      showToast({
        lead: PROVIDER_NAME[value.provider],
        text: texts.toastUnlinked,
        withoutNav: true,
      });
      headingRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [showToast]);

  const problem = notice && linkProblem(notice) !== null ? notice : null;
  // In the empty state the problem belongs to the row of its service, except
  // when trying again cannot help.
  const inRow =
    problem !== null && empty && problem.result !== "not_configured"
      ? problem
      : null;
  const reconnect = accounts.filter((a) => a.reconnectText !== null);
  const hasNotices =
    !online ||
    (problem !== null && inRow === null) ||
    reconnect.length > 0 ||
    unlinked?.provider === "outlook" ||
    unlinked?.provider === "icloud";

  return (
    <div className="collegati">
      <h1
        className="collegati__titolo collegati__titolo--barra"
        tabIndex={-1}
        ref={headingRef}
      >
        {texts.title}
      </h1>

      {hasNotices ? (
        <div className="collegati__avvisi">
          {!online ? <OfflineNotice loadedAt={loadedAt} /> : null}
          {problem !== null && inRow === null ? (
            <LinkAlert notice={problem} online={online} />
          ) : null}
          {reconnect.map((account) => (
            <ReconnectNotice
              key={account.id}
              provider={account.provider}
              text={account.reconnectText ?? ""}
              online={online}
              onReconnectICloud={() => {
                setReconnectEmail(account.reconnectEmail);
                setSheet("icloud");
              }}
            />
          ))}
          {unlinked?.provider === "icloud" ? (
            <Alert variant="info">
              {texts.icloud.unlinked}
              <span className="avviso__azioni">
                <a
                  className="btn-link"
                  href={texts.icloud.unlinkedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {texts.icloud.unlinkedLink}
                  <VisuallyHidden>{texts.icloud.newTab}</VisuallyHidden>
                </a>
              </span>
            </Alert>
          ) : null}
          {unlinked?.provider === "outlook" ? (
            <Alert variant="info">
              {brandRich(texts.outlookUnlinked, {
                b: (children: ReactNode) => <b>{children}</b>,
              })}
              <span className="avviso__azioni">
                <a
                  className="btn-link"
                  href={MICROSOFT_PERSONAL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {texts.personalAccount}
                </a>{" "}
                <a
                  className="btn-link"
                  href={MICROSOFT_WORK}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {texts.workAccount}
                </a>
              </span>
            </Alert>
          ) : null}
        </div>
      ) : !empty ? (
        <p className="collegati__frase">{texts.icloud.intro}</p>
      ) : null}

      {empty ? (
        <>
          <div className="vuoto-nudo collegati__vuoto">
            <Icon name="calendar" size="xl" className="vuoto-nudo__icona" />
            <h2 className="vuoto-nudo__titolo">{texts.emptyTitle}</h2>
            <p className="vuoto-nudo__testo">{texts.icloud.emptyText}</p>
          </div>
          <div className="collegati__collega">
            <ConnectList
              errorText={inRow ? linkProblem(inRow) : undefined}
              data-testid="collegati-collega"
            >
              {PROVIDERS.map((provider) => {
                const failed = inRow?.provider === provider;
                return (
                  <ConnectRow
                    key={provider}
                    service={PROVIDER_SERVICE[provider]}
                    icon={PROVIDER_ICON[provider]}
                    line={PROVIDER_LINE[provider]}
                    status={
                      leaving === provider ? "busy" : failed ? "error" : "idle"
                    }
                    inactive={!online}
                    onConnect={() => {
                      if (!failed) {
                        setReconnectEmail(undefined);
                        setSheet(provider);
                        return;
                      }
                      // «Riprova» goes straight to the service.
                      const form = document.getElementById(
                        `riprova-${provider}`,
                      );
                      if (form instanceof HTMLFormElement) form.requestSubmit();
                    }}
                  />
                );
              })}
            </ConnectList>
            {inRow ? (
              <ConnectForm
                provider={inRow.provider}
                id={`riprova-${inRow.provider}`}
                className="collegati__modulo"
                onSubmitting={(value) =>
                  setLeaving(value ? inRow.provider : null)
                }
              >
                {() => null}
              </ConnectForm>
            ) : null}
          </div>
          <p className="collegati__nota">{texts.emptyNote}</p>
        </>
      ) : (
        <>
          <section className="collegati__gruppo" aria-labelledby={countId}>
            <div className="titolo-gruppo">
              {/* The number is only spaced by the margin: the name is written
                  out, «Collegati 2 account» (graphic specification, §7). */}
              <h2
                className="titolo-gruppo__titolo"
                id={countId}
                aria-label={`${texts.connected} ${accounts.length}${texts.connectedCountSuffix}`}
              >
                {texts.connected}
                <span className="titolo-gruppo__conto">{accounts.length}</span>
              </h2>
              <IconButton
                icon="plus"
                className={computer ? "btn-icona--filo" : "btn-icona--pieno"}
                aria-label={texts.connectAnother}
                aria-haspopup="dialog"
                aria-disabled={!online}
                onClick={online ? () => setSheet("choose") : undefined}
              />
            </div>
            <List flush>
              {accounts.map((account) => (
                <ListRow
                  key={account.id}
                  href={`/calendari-collegati/account/${account.id}`}
                  icon={PROVIDER_ICON[account.provider]}
                  title={account.title}
                  text={account.line}
                  tag={
                    account.status === "temporary_error"
                      ? texts.lateTag
                      : account.status === "reconnect"
                        ? texts.reconnectTag
                        : undefined
                  }
                  arrow
                />
              ))}
            </List>
            {accounts.some((a) => a.status === "temporary_error") ? (
              <p className="collegati__nota">{texts.lateNote}</p>
            ) : null}
          </section>
          {titled.length > 0 || busy.length > 0 ? (
            <section className="collegati__gruppo">
              <h2 className="collegati__sezione">{texts.othersSection}</h2>
              <List flush lines={false}>
                {titled.length > 0 ? (
                  <ListRow
                    icon="eye"
                    title={texts.withTitle}
                    text={titled.join(", ")}
                  />
                ) : null}
                {busy.length > 0 ? (
                  <ListRow
                    icon="eye-off"
                    title={texts.onlyBusy}
                    text={busy.join(", ")}
                  />
                ) : null}
              </List>
              <p className="collegati__nota">{texts.othersNote}</p>
            </section>
          ) : null}
        </>
      )}

      {sheet === "choose" ? (
        <ConnectSheet
          online={online}
          onClose={(chosen) => {
            setReconnectEmail(undefined);
            setSheet(chosen);
          }}
        />
      ) : null}
      {sheet === "google" || sheet === "outlook" ? (
        <PreConnectSheet
          provider={sheet}
          online={online}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "icloud" ? (
        <ICloudSheet
          online={online}
          reconnectEmail={reconnectEmail}
          onClose={(result) => {
            setSheet(null);
            if (result) onICloudResult(result);
          }}
        />
      ) : null}
    </div>
  );
}
