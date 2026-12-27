"use client";

import { useEffect, useMemo, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { List, ListRow } from "@/components/ui/List/List";
import { Skeleton } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { formatWeekdayShortLower } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { DeadlineSheet } from "./DeadlineSheet";
import { takeOpenedDeadline } from "./last-opened";
import {
  DEADLINE_GROUPS,
  toView,
  type DeadlineGroupKey,
  type DeadlineView,
} from "./model";
import type { DeadlinesList } from "./useDeadlines";

const text = it.deadlines;

const GROUP_TITLES: Record<DeadlineGroupKey, string> = {
  overdue: text.groupOverdue,
  soon: text.groupSoon,
  later: text.groupLater,
};

/** The line under the title: when, how often, «solo tu». */
function RowLine({ view }: { view: DeadlineView }) {
  const separator = <span aria-hidden="true"> · </span>;
  return (
    <>
      <span
        className={view.group === "overdue" ? "riga-lista__allerta" : undefined}
      >
        {view.whenText}
      </span>
      {view.repeatText ? (
        <>
          {separator}
          <span>{view.repeatText}</span>
        </>
      ) : null}
      {view.deadline.isPrivate ? (
        <>
          {separator}
          <span>{text.private}</span>
        </>
      ) : null}
    </>
  );
}

function Row({ view }: { view: DeadlineView }) {
  const { deadline, about } = view;
  return (
    <ListRow
      data-testid="scadenza-riga"
      href={`/casa/scadenze/${deadline.id}`}
      date={{
        weekday: formatWeekdayShortLower(deadline.dueDate),
        day: String(Number(deadline.dueDate.slice(8))),
      }}
      title={deadline.title}
      titleSuffix={
        about ? t(text.aboutHidden, { name: about.name }) : undefined
      }
      text={<RowLine view={view} />}
      trailing={
        deadline.isPrivate || about ? (
          <>
            {deadline.isPrivate ? (
              <span className="riga-lista__lucchetto" data-testid="lucchetto">
                <Icon name="lock" size="s" />
              </span>
            ) : null}
            {about ? (
              <Avatar
                name={about.name}
                color={about.color}
                initials={about.initials}
                size="pila"
                nameShown
              />
            ) : null}
          </>
        ) : undefined
      }
      arrow
    />
  );
}

/** What every row shows, from the data. */
export function useDeadlineViews(list: DeadlinesList): DeadlineView[] {
  const { status, deadlines, members } = list;
  return useMemo(() => {
    if (status !== "ready") return [];
    const now = new Date();
    const membersById = new Map(members.map((member) => [member.id, member]));
    return deadlines.map((deadline) => toView(deadline, membersById, now));
  }, [status, deadlines, members]);
}

function ListSkeleton() {
  return (
    <div
      className="scadenze-scheletro"
      aria-busy="true"
      aria-live="polite"
      data-testid="scadenze-caricamento"
    >
      <VisuallyHidden>{it.loading}</VisuallyHidden>
      <Skeleton className="scadenze-scheletro__titolo" />
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="scadenze-scheletro__riga"
          aria-hidden="true"
        >
          <Skeleton className="scadenze-scheletro__data" />
          <span className="scadenze-scheletro__testo">
            <Skeleton />
            <Skeleton />
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * The «Scadenze» column of Casa: the title with its count and the «+», the
 * groups, the sheet «Nuova scadenza». The page draws the frame and gives the
 * focus back after «Riprova» (`CasaPage`).
 */
export function DeadlinesColumn({
  list,
  views,
  desktop,
}: {
  list: DeadlinesList;
  views: ReadonlyArray<DeadlineView>;
  desktop: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const count = list.status === "ready" ? views.length : 0;

  // Back from the page of a deadline: the focus on the row that was opened.
  useEffect(() => {
    if (list.status !== "ready") return;
    const id = takeOpenedDeadline();
    if (!id) return;
    document
      .querySelector<HTMLElement>(
        `[data-casa-column="scadenze"] a[href="/casa/scadenze/${id}"]`,
      )
      ?.focus();
  }, [list.status]);

  const newButton = desktop ? (
    <Button
      variant="secondary"
      small
      icon="plus"
      className="scadenze-nuova"
      aria-haspopup="dialog"
      newKeyLabel={text.new}
      onClick={() => setAdding(true)}
    >
      {text.new}
    </Button>
  ) : null;

  let body;
  if (list.status === "loading") {
    body = <ListSkeleton />;
  } else if (list.status === "error") {
    body = (
      <Alert
        variant="errore"
        action={
          <Button variant="link" loading={list.retrying} onClick={list.retry}>
            {it.retry}
          </Button>
        }
      >
        {text.loadFailed}
      </Alert>
    );
  } else if (views.length === 0) {
    body = (
      <div className="riquadro-nest" data-testid="scadenze-vuoto">
        <Icon name="alarm-clock" size="l" />
        <p className="riquadro-nest__titolo">{text.empty}</p>
        <p className="riquadro-nest__testo">{text.emptyText}</p>
      </div>
    );
  } else {
    body = DEADLINE_GROUPS.map((group) => {
      const rows = views.filter((view) => view.group === group);
      if (rows.length === 0) return null;
      return (
        <section
          key={group}
          className="gruppo-righe"
          data-group={group}
          data-testid="scadenze-gruppo"
        >
          <h3 className="titoletto-gruppo">{GROUP_TITLES[group]}</h3>
          <List flush>
            {rows.map((view) => (
              <Row key={view.deadline.id} view={view} />
            ))}
          </List>
        </section>
      );
    });
  }

  return (
    <>
      <div className="titolo-gruppo">
        <h2 className="titolo-gruppo__titolo" tabIndex={-1}>
          {text.title}
          {count > 0 ? (
            <>
              {" "}
              <span className="titolo-gruppo__conto">{count}</span>
            </>
          ) : null}
        </h2>
        {desktop ? null : (
          <IconButton
            icon="plus"
            className="btn-icona--pieno"
            aria-label={text.new}
            aria-haspopup="dialog"
            onClick={() => setAdding(true)}
          />
        )}
      </div>
      {body}
      {newButton}
      {adding ? <DeadlineSheet onClose={() => setAdding(false)} /> : null}
    </>
  );
}
