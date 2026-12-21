"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
} from "react";
import { isShownOpen, openCountText } from "@/components/casa-da-fare/model";
import { it as todoIt } from "@/components/casa-da-fare/messages/it";
import { TodoColumn } from "@/components/casa-da-fare/TodoColumn";
import { useTodos } from "@/components/casa-da-fare/useTodos";
import {
  DeadlinesColumn,
  useDeadlineViews,
} from "@/components/casa-scadenze/DeadlinesColumn";
import { urgentLabel } from "@/components/casa-scadenze/model";
import { useDeadlines } from "@/components/casa-scadenze/useDeadlines";
import { SpesaColumn, splitShopping } from "@/components/casa-spesa/SpesaPage";
import { useShoppingList } from "@/components/casa-spesa/useShoppingList";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import {
  CasaLayout,
  type CasaEntry,
} from "@/components/ui/CasaLayout/CasaLayout";
import { useIsDesktop } from "@/components/ui/overlay";
import { PageError } from "@/components/ui/PageError/PageError";
import { SectionSwitcher } from "@/components/ui/SegmentedControl/SectionSwitcher";
import { Skeleton } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { calendarDaysUntil, startOfDay } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";

export type CasaSection = "spesa" | "da-fare" | "scadenze";

const SECTIONS: ReadonlyArray<{
  key: CasaSection;
  title: string;
  href: string;
}> = [
  { key: "spesa", title: it.sections.spesa, href: "/casa/spesa" },
  { key: "da-fare", title: it.sections["da-fare"], href: "/casa/da-fare" },
  { key: "scadenze", title: it.sections.scadenze, href: "/casa/scadenze" },
];

function reloadPage() {
  window.location.reload();
}

/** One list could not be read: the entries of Casa stay usable. */
function ColumnError({
  what,
  retrying,
  onRetry,
}: {
  what: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <Alert
      variant="errore"
      action={
        <Button variant="link" onClick={onRetry} loading={retrying}>
          {it.retry}
        </Button>
      }
    >
      {t(it.loadError, { what })}
    </Alert>
  );
}

function ColumnLoading({ children }: { children?: ReactNode }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <VisuallyHidden>{todoIt.loading}</VisuallyHidden>
      {children}
      <div className="gruppo-skeleton" aria-hidden="true">
        <Skeleton shape="riga" />
        <Skeleton shape="grande" />
      </div>
    </div>
  );
}

/** The column of Spesa or Scadenze: its title (read, and seen on a wide screen) and the list. */
function Column({
  section,
  info,
  children,
}: {
  section: (typeof SECTIONS)[number];
  info?: string;
  children: ReactNode;
}) {
  return (
    <section
      data-casa-column={section.key}
      className="colonna"
      aria-label={section.title}
    >
      <div className="sezione__testa casa-testa-colonna">
        <h2 className="sezione__titolo" tabIndex={-1}>
          {section.title}
        </h2>
        {info ? <span className="sezione__info">{info}</span> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Casa is one page for `/casa/spesa`, `/casa/da-fare` and `/casa/scadenze`:
 * the frame (`CasaLayout`) with the entries of Casa on the left from 900 px,
 * and the list of the open page on the right. The three lists are read, so the
 * entries and the switcher show their numbers; only the open one is drawn.
 */
export function CasaPage({
  nestName,
  current,
}: {
  nestName: string;
  current: CasaSection;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const [shoppingQuick, setShoppingQuick] = useState("");
  const [todoQuick, setTodoQuick] = useState("");
  const desktop = useIsDesktop();
  const shopping = useShoppingList({
    rootRef,
    onAddRejected: (name) => setShoppingQuick((value) => value || name),
  });
  const todos = useTodos({
    rootRef,
    onAddRejected: (title) => setTodoQuick((value) => value || title),
  });
  const deadlines = useDeadlines();
  const deadlineViews = useDeadlineViews(deadlines);

  // One live region for the page: it speaks what changed last.
  const [spoken, setSpoken] = useState({ shopping: "", todos: "", text: "" });
  if (
    spoken.shopping !== shopping.announcement ||
    spoken.todos !== todos.announcement
  ) {
    setSpoken({
      shopping: shopping.announcement,
      todos: todos.announcement,
      text:
        spoken.shopping !== shopping.announcement
          ? shopping.announcement
          : todos.announcement,
    });
  }

  const { settling, now } = todos;
  const shoppingToTake = useMemo(
    () => splitShopping(shopping.items, shopping.settling).toTake.length,
    [shopping.items, shopping.settling],
  );
  // The things shown as open: a row that was just ticked leaves when it settles.
  const open = useMemo(
    () => todos.todos.filter((todo) => isShownOpen(todo, settling)).length,
    [todos.todos, settling],
  );
  const urgentCount = deadlineViews.filter((view) => view.urgent).length;

  const nextDeadline = useMemo(() => {
    const overdue = deadlineViews.filter((view) => view.overdue).length;
    if (overdue > 0) {
      return overdue === 1
        ? it.overdueOne
        : t(it.overdueMany, { count: overdue });
    }
    const next = deadlineViews[0];
    if (!next) return it.noDeadlines;
    const days = calendarDaysUntil(startOfDay(next.deadline.dueDate), now);
    if (days <= 0) return it.nextToday;
    if (days === 1) return it.nextTomorrow;
    return t(it.nextInDays, { count: days });
  }, [deadlineViews, now]);
  const toTakeText =
    shoppingToTake > 0 ? t(it.toTake, { count: shoppingToTake }) : "";

  const entries: CasaEntry[] = [
    {
      key: "spesa",
      href: "/casa/spesa",
      sub:
        shopping.status === "loading"
          ? null
          : shopping.status === "ready"
            ? toTakeText
            : "",
    },
    {
      key: "da-fare",
      href: "/casa/da-fare",
      sub:
        todos.status === "loading"
          ? null
          : todos.status === "ready"
            ? open > 0
              ? openCountText(open)
              : todoIt.navZero
            : "",
    },
    {
      key: "scadenze",
      href: "/casa/scadenze",
      sub:
        deadlines.status === "loading"
          ? null
          : deadlines.status === "ready"
            ? nextDeadline
            : "",
    },
  ];

  const failed = {
    spesa: shopping.status === "error",
    "da-fare": todos.status === "error",
    scadenze: deadlines.status === "error",
  };

  // «Riprova» worked on Spesa or Scadenze: the error (and the button that had
  // the focus) is gone, and the focus goes to the title of the column. Da fare
  // does the same inside its own column.
  const focusOnError = useRef(false);
  const trackFocus = (event: FocusEvent<HTMLElement>) => {
    focusOnError.current =
      event.target instanceof Element &&
      event.target.closest(".avviso--errore, .errore-pagina") !== null;
  };
  const lastRead = useRef({ current, failed: failed[current] });
  useEffect(() => {
    const before = lastRead.current;
    const isFailed = failed[current];
    lastRead.current = { current, failed: isFailed };
    if (current === "da-fare" || before.current !== current) return;
    const active = document.activeElement;
    const focusLost = !active || active === document.body;
    // Only when the focus was on the error (its «Riprova»), not when the list
    // comes back by itself (for example the Spesa read again when online).
    const wasOnError = focusOnError.current;
    if (!isFailed) focusOnError.current = false;
    if (before.failed && !isFailed && focusLost && wasOnError) {
      rootRef.current
        ?.querySelector<HTMLElement>(`[data-casa-column="${current}"] h2`)
        ?.focus();
    }
  });

  // Spesa and Scadenze on the phone: the page error replaces the page. Da fare
  // keeps the head, the switcher and the selector of the view (its column
  // draws the error).
  if (failed[current] && !desktop && current !== "da-fare") {
    const ownRetry = current === "scadenze";
    return (
      <main
        id="contenuto"
        tabIndex={-1}
        ref={rootRef}
        onFocus={trackFocus}
        className="pagina pagina-desktop"
      >
        <PageError
          onRetry={ownRetry ? deadlines.retry : reloadPage}
          retrying={ownRetry ? deadlines.retrying : false}
          exit={
            current === "scadenze"
              ? { label: it.backToday, href: "/oggi" }
              : undefined
          }
        />
      </main>
    );
  }

  let column: ReactNode;
  if (current === "da-fare") {
    column = (
      <section
        className="casa-colonna"
        data-casa-column="da-fare"
        aria-label={SECTIONS[1]!.title}
      >
        <TodoColumn
          list={todos}
          quick={todoQuick}
          onQuickChange={setTodoQuick}
          desktop={desktop}
        />
      </section>
    );
  } else if (current === "spesa") {
    const section = SECTIONS[0]!;
    column = (
      <Column section={section} info={toTakeText || undefined}>
        {shopping.status === "loading" ? (
          <ColumnLoading />
        ) : shopping.status === "error" ? (
          <ColumnError
            what={it.whatSpesa}
            retrying={shopping.retrying}
            onRetry={shopping.retry}
          />
        ) : (
          <SpesaColumn
            list={shopping}
            quick={shoppingQuick}
            onQuickChange={setShoppingQuick}
          />
        )}
      </Column>
    );
  } else {
    const section = SECTIONS[2]!;
    column = (
      <Column
        section={section}
        info={
          deadlines.status === "ready" ? urgentLabel(urgentCount) : undefined
        }
      >
        {deadlines.status === "loading" ? (
          <ColumnLoading />
        ) : (
          <DeadlinesColumn list={deadlines} views={deadlineViews} />
        )}
      </Column>
    );
  }

  const offline =
    current === "spesa"
      ? shopping.offline
      : current === "da-fare"
        ? todos.offline
        : false;

  return (
    <main
      id="contenuto"
      tabIndex={-1}
      ref={rootRef}
      onFocus={trackFocus}
      className="pagina pagina-desktop"
    >
      <div className="intestazione-desktop">
        {/* From 1024 px the title is the one of the top bar (C4 of the
            designer): the h1 stays for the name and the focus, unseen */}
        <div className="intestazione visivamente-nascosto">
          <p className="intestazione__sopra">{nestName}</p>
          <h1
            className="intestazione__titolo t-titolo-pagina"
            tabIndex={-1}
            data-focus="casa-title"
          >
            {it.title}
          </h1>
        </div>
      </div>
      {desktop ? null : (
        <div className="contenitore-selettore">
          <SectionSwitcher
            aria-label={it.sectionsLabel}
            items={SECTIONS.map((section) => ({
              key: section.key,
              label: section.title,
              href: section.href,
              count:
                section.key === "spesa"
                  ? shopping.status === "ready"
                    ? shoppingToTake
                    : undefined
                  : section.key === "da-fare"
                    ? todos.status === "ready"
                      ? open
                      : undefined
                    : deadlines.status === "ready"
                      ? deadlineViews.length
                      : undefined,
            }))}
            current={current}
          />
        </div>
      )}
      <CasaLayout entries={entries} current={current} offline={offline}>
        {column}
      </CasaLayout>
      <div
        className="visivamente-nascosto"
        aria-live="polite"
        data-testid="spesa-annuncio"
      >
        {spoken.text}
      </div>
    </main>
  );
}
