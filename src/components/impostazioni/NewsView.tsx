"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { useNewsState } from "@/components/ui/AppFrame/NewsState";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { PageError } from "@/components/ui/PageError/PageError";
import { hasAppRoute } from "@/lib/app-routes";
import { formatMonthYear } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it as texts } from "@/lib/i18n/messages/it";
import {
  readNews,
  readNewsCache,
  saveNewsCache,
  type NewsCredit,
  type NewsItem,
  type NewsRelease,
} from "@/lib/news";
import { it } from "./messages/it";
import { NewsSkeleton } from "./NewsSkeleton";

/** Where «Suggerisci una funzione» leads (B6 #565); the row exists only with the route. */
const PROPOSALS_PATH = "/impostazioni/proposte";

type View =
  | { state: "loading" }
  | { state: "ready"; news: NewsItem[] }
  /** No network: the copy kept on this device, possibly empty */
  | { state: "offline"; copy: NewsRelease[] }
  | { state: "server" };

function creditLine(credit: NewsCredit): string | null {
  if (credit.kind === "name") {
    return t(texts.news.creditNamed, { name: credit.name });
  }
  return credit.kind === "anonymous" ? texts.news.creditFamily : null;
}

function monthOf(release: NewsRelease, isNew: boolean): string {
  const time = Date.parse(release.publishedAt);
  if (Number.isNaN(time)) return "";
  const month = formatMonthYear(time);
  return isNew ? t(texts.news.monthNew, { month }) : month;
}

function Releases({
  items,
}: {
  items: readonly (NewsRelease & { isNew?: boolean })[];
}) {
  return (
    <ol className="novita-uscite">
      {items.map((item, index) => {
        const titleId = `novita-titolo-${index}`;
        const credit = creditLine(item.credit);
        const tryNow = item.tryPath !== "" && hasAppRoute(item.tryPath);
        return (
          <li key={item.id}>
            <h2 className="novita-uscita__mese">
              {monthOf(item, item.isNew === true)}
            </h2>
            <div className="novita-uscita">
              <h3 className="novita-uscita__titolo" id={titleId}>
                {item.title}
              </h3>
              <p className="novita-uscita__testo">{item.body}</p>
              {credit ? (
                <p className="novita-uscita__grazie">{credit}</p>
              ) : null}
              {tryNow ? (
                <div className="novita-uscita__prova">
                  <Button
                    variant="tenue"
                    href={item.tryPath}
                    aria-describedby={titleId}
                  >
                    {texts.news.tryNow}
                  </Button>
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Suggest() {
  if (!hasAppRoute(PROPOSALS_PATH)) return null;
  return (
    <List flush className="novita-suggerisci">
      <ListRow
        href={PROPOSALS_PATH}
        icon="lightbulb"
        title={texts.news.suggest}
        text={texts.news.suggestText}
        arrow
      />
    </List>
  );
}

/** Reads the releases and says what to show; keeps the copy of the texts. */
async function fetchView(): Promise<View> {
  const result = await readNews();
  if (result.ok) {
    saveNewsCache(result.news);
    return { state: "ready", news: result.news };
  }
  return result.reason === "network"
    ? { state: "offline", copy: readNewsCache() }
    : { state: "server" };
}

/**
 * `/impostazioni/novita` (B5 #564): every published release, read from the
 * browser. Opening the page with a network (even a failed «Riprova» that then
 * works) is the visit that turns the signs off; without a network it is not.
 * The copy of the texts kept on the device shows while the network is away.
 */
export function NewsView() {
  const news = useNewsState();
  const markOpened = news?.markOpened;
  const [view, setView] = useState<View>({ state: "loading" });
  const [retrying, setRetrying] = useState(false);
  const retryingRef = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const serverRef = useRef<HTMLDivElement>(null);
  const focusRetryRef = useRef(false);

  const load = useCallback(async (): Promise<boolean> => {
    const next = await fetchView();
    setView(next);
    if (next.state === "ready") markOpened?.();
    return next.state === "ready";
  }, [markOpened]);

  useEffect(() => {
    let alive = true;
    void fetchView().then((next) => {
      if (!alive) return;
      setView(next);
      if (next.state === "ready") markOpened?.();
    });
    return () => {
      alive = false;
    };
  }, [markOpened]);

  const retry = useCallback(async () => {
    if (retryingRef.current) return;
    retryingRef.current = true;
    setRetrying(true);
    const done = await load();
    retryingRef.current = false;
    setRetrying(false);
    // The notice leaves with the click: the focus goes to the title.
    if (done) titleRef.current?.focus();
    // Still failing: the notice changes into the page error, whose «Riprova»
    // takes the focus (an effect below, once it is on screen).
    else focusRetryRef.current = true;
  }, [load]);

  const serverShown = view.state === "server";
  useEffect(() => {
    if (!serverShown || !focusRetryRef.current) return;
    focusRetryRef.current = false;
    serverRef.current?.querySelector("button")?.focus();
  }, [serverShown]);

  return (
    <>
      <h1 className="impostazioni__titolo" ref={titleRef} tabIndex={-1}>
        {texts.news.title}
      </h1>

      {view.state === "loading" ? <NewsSkeleton /> : null}

      {view.state === "server" ? (
        <div ref={serverRef}>
          <PageError
            headingLevel={2}
            icon="circle-alert"
            title={it.readingFailedTitle}
            text={it.readingFailedText}
            retrying={retrying}
            onRetry={() => void retry()}
            exit={{ label: it.backToToday, href: "/oggi" }}
            className="impostazioni__gruppo"
          />
        </div>
      ) : null}

      {view.state === "offline" ? (
        <>
          <Alert
            variant="errore"
            icon="wifi-off"
            role="status"
            className="novita-avviso"
          >
            {texts.news.offline}{" "}
            <button
              type="button"
              className="btn-link"
              aria-busy={retrying || undefined}
              onClick={() => void retry()}
            >
              {texts.news.retry}
            </button>
          </Alert>
          {view.copy.length > 0 ? <Releases items={view.copy} /> : null}
          <Suggest />
        </>
      ) : null}

      {view.state === "ready" && view.news.length === 0 ? (
        <>
          <div className="novita-vuoto">
            <Icon name="megaphone" size="xl" className="novita-vuoto__icona" />
            <h2 className="novita-vuoto__titolo">{texts.news.emptyTitle}</h2>
            <p className="novita-vuoto__frase">{texts.news.emptyText}</p>
          </div>
          <Suggest />
        </>
      ) : null}

      {view.state === "ready" && view.news.length > 0 ? (
        <>
          <Releases items={view.news} />
          <Suggest />
        </>
      ) : null}
    </>
  );
}
