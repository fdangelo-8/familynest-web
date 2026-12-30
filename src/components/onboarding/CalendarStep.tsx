"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Ref,
} from "react";
import { ICloudSheet } from "@/components/calendari-collegati/ICloudSheet";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import {
  ConnectRow,
  type ConnectStatus,
} from "@/components/ui/ConnectRow/ConnectRow";
import { brandText, messages } from "@/lib/brand";
import type { LinkResult } from "@/lib/calendar-sync/oauth";
import type { OAuthProviderId, ProviderId } from "@/lib/calendar-sync/types";
import { plural, t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { CalendarPromises, calendarPhrase } from "./CalendarParts";
import { BackArrow, StepFooter, StepFrame, StepHeading } from "./StepFrame";
import styles from "./onboarding.module.css";

const text = it.onboarding;

/** Google first, then Outlook (R§4), then iCloud (#36). */
const ROWS: ReadonlyArray<{ id: ProviderId; name: string; line: string }> = [
  { id: "google", name: text.calendar.google, line: text.calendar.googleLine },
  {
    id: "outlook",
    name: text.calendar.outlook,
    line: text.calendar.outlookLine,
  },
  {
    id: "icloud",
    name: messages.calendariCollegati.icloud.service,
    line: messages.calendariCollegati.icloud.line,
  },
];

/** How the last link ended (the short cookie of #34 §10). */
export type CalendarNotice = {
  provider: OAuthProviderId;
  result: LinkResult;
};

/** Events of the next four weeks by provider; null when not known. */
export type CalendarCounts = Partial<Record<ProviderId, number | null>>;

export type CalendarStepProps = {
  /** Providers with a linked account */
  linked: ProviderId[];
  /** Resolves after the first synchronisation (at most 10 seconds) */
  counts: Promise<CalendarCounts> | null;
  steps: { current: number; total: number };
  /** Arrow «Indietro»; null for whoever joined with an invitation */
  backHref: string | null;
  /** Where «Continua» and «Più tardi» go, decided by the server */
  next: string;
  notice: CalendarNotice | null;
};

/** The account is there: the row says «Collegato», no notice is needed. */
function isLinked(notice: CalendarNotice): boolean {
  return notice.result === "linked" || notice.result === "already_linked";
}

/** The failure belongs to the row, which says «Riprova». */
function failsRow(notice: CalendarNotice): boolean {
  return (
    !isLinked(notice) &&
    notice.result !== "not_configured" &&
    notice.result !== "admin_approval"
  );
}

function noticeText(notice: CalendarNotice): string {
  const name = text.calendar.providerNames[notice.provider];
  if (notice.result === "no_calendar_permission") {
    return t(text.calendar.noPermission, { name });
  }
  if (notice.result === "not_configured") return text.calendar.notConfigured;
  if (notice.result === "admin_approval") {
    return brandText(messages.onboarding.adminApproval, { name });
  }
  return t(text.calendar.failed, { name });
}

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function Notice({
  notice,
  offline,
  alertRef,
}: {
  notice: CalendarNotice | null;
  offline: boolean;
  alertRef: Ref<HTMLDivElement>;
}) {
  if (offline) {
    return (
      <Alert variant="errore" icon="wifi-off">
        {text.calendar.offline}
      </Alert>
    );
  }
  if (!notice || isLinked(notice)) return null;
  return (
    <Alert
      variant="errore"
      icon="triangle-alert"
      alertRef={alertRef}
      tabIndex={-1}
    >
      {noticeText(notice)}
    </Alert>
  );
}

/**
 * Step 3 of the first start (A21 #554 §5): link Google, Outlook or iCloud, or
 * skip. For Google and Outlook the link is a plain form post to the route of
 * #34 §10 and a full page trip to the provider, so nothing here ever sees a
 * code or a token; iCloud has its own sheet on top of the step (#36).
 */
export function CalendarStep({
  linked,
  counts: pending,
  steps,
  backHref,
  next,
  notice: initialNotice,
}: CalendarStepProps) {
  const router = useRouter();
  // The result cookie is deleted after the first read; the notice stays here.
  const [notice] = useState(initialNotice);
  const [connecting, setConnecting] = useState<ProviderId | null>(null);
  const [appleSheet, setAppleSheet] = useState(false);
  const [going, setGoing] = useState(false);
  const [counts, setCounts] = useState<CalendarCounts | null>(null);
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const offline = !online;
  const forms = useRef<Partial<Record<ProviderId, HTMLFormElement | null>>>({});
  const mainRef = useRef<HTMLButtonElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const anyLinked = linked.length > 0;

  useEffect(() => {
    let live = true;
    pending?.then(
      (value) => live && setCounts(value),
      () => live && setCounts({}),
    );
    return () => {
      live = false;
    };
  }, [pending]);

  // Back from the provider: the cookie has done its job. After a linked account
  // the focus goes to the main button, after a failure to the notice.
  useEffect(() => {
    if (initialNotice === null) return;
    // A route, not a server action: an action that changes a cookie makes
    // Next render the page again and the title leaves the head (#590).
    void fetch("/api/calendar-sync/link-result", { method: "POST" }).catch(
      () => undefined,
    );
    if (isLinked(initialNotice)) mainRef.current?.focus();
    else alertRef.current?.focus();
  }, [initialNotice]);

  // Coming back with the browser button: the page may be restored as it was.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) setConnecting(null);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  function statusOf(provider: ProviderId): ConnectStatus {
    if (linked.includes(provider)) return "connected";
    if (connecting === provider) return "busy";
    if (notice && notice.provider === provider && failsRow(notice)) {
      return "error";
    }
    return "idle";
  }

  function connect(provider: ProviderId) {
    if (connecting !== null) return;
    if (provider === "icloud") {
      setAppleSheet(true);
      return;
    }
    setConnecting(provider);
    forms.current[provider]?.requestSubmit();
  }

  function connectedLine(provider: ProviderId): string | undefined {
    const count = counts?.[provider];
    return typeof count === "number"
      ? plural(text.calendar.events, count)
      : undefined;
  }

  function goOn() {
    if (going || connecting !== null) return;
    setGoing(true);
    router.push(next);
  }

  const busy = connecting !== null;

  return (
    <StepFrame
      phrase={calendarPhrase()}
      current={steps.current}
      total={steps.total}
      back={backHref ? <BackArrow href={backHref} /> : undefined}
      later={
        anyLinked ? undefined : (
          <Button variant="link" href={next} inactive={going}>
            {text.calendar.later}
          </Button>
        )
      }
    >
      <StepHeading above={text.calendar.above} title={text.calendar.title} />
      {/* One form per provider: the pill of the row submits it. */}
      {ROWS.filter((row) => row.id !== "icloud").map((row) => (
        <form
          key={row.id}
          ref={(node) => {
            forms.current[row.id] = node;
          }}
          method="post"
          action={`/calendari-collegati/collega/${row.id}`}
          hidden
        >
          <input type="hidden" name="destination" value="onboarding" />
        </form>
      ))}
      <div className="passo-avvio__contenuto passo-avvio__contenuto--collega">
        <div className={`elenco-collega ${styles.connect}`}>
          <Notice notice={notice} offline={offline} alertRef={alertRef} />
          <ul
            className="elenco-collega__righe"
            aria-label={text.calendar.listName}
          >
            {ROWS.map((row) => (
              <ConnectRow
                key={row.id}
                service={row.name}
                icon={row.id}
                line={row.line}
                status={statusOf(row.id)}
                connectedLine={connectedLine(row.id)}
                lineLoading={
                  linked.includes(row.id) &&
                  pending !== null &&
                  counts?.[row.id] === undefined
                }
                inactive={offline}
                onConnect={() => connect(row.id)}
              />
            ))}
          </ul>
        </div>
        <CalendarPromises />
      </div>
      <StepFooter>
        {backHref ? (
          <Button
            variant="secondary"
            small
            href={backHref}
            className="passo-avvio__solo-computer"
          >
            {text.back}
          </Button>
        ) : null}
        {anyLinked ? (
          <Button
            small
            buttonRef={mainRef}
            inactive={busy}
            loading={going}
            onClick={goOn}
            className="passo-avvio__principale"
          >
            {text.next}
          </Button>
        ) : (
          <>
            <Button
              variant="secondary"
              small
              inactive={busy}
              loading={going}
              onClick={goOn}
              className="passo-avvio__solo-telefono"
            >
              {text.calendar.without}
            </Button>
            <Button
              small
              inactive={busy}
              loading={going}
              onClick={goOn}
              className="passo-avvio__principale passo-avvio__solo-computer"
            >
              {text.calendar.without}
            </Button>
          </>
        )}
      </StepFooter>
      {appleSheet ? (
        <ICloudSheet
          online={online}
          destination="onboarding"
          onClose={(result) => {
            setAppleSheet(false);
            // The row says «Collegato» once the server has read the account.
            if (result) router.refresh();
          }}
        />
      ) : null}
    </StepFrame>
  );
}
