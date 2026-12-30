"use client";

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { cx } from "@/components/ui/cx";
import { Icon, type IconName } from "@/components/ui/Icon/Icon";
import { CheckRow } from "@/components/ui/List/CheckRow";
import { ListRow } from "@/components/ui/List/List";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { SourceLabel } from "@/components/calendario/SourceLabel";
import { t } from "@/lib/i18n";
import type { TitlePart } from "./highlight";
import { it } from "./messages/it";
import type { RowModel } from "./model";
import type { SearchController } from "./useSearchController";

/** A title with the words looked for inside `mark.evidenzia`. */
function Title({ parts }: { parts: TitlePart[] }) {
  return (
    <>
      {parts.map((part, index) =>
        part.mark ? (
          <mark className="evidenzia" key={index}>
            {part.text}
          </mark>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

const PAGE_ICONS: Record<"event" | "deadline" | "shopping_item", IconName> = {
  event: "calendar",
  deadline: "alarm-clock",
  shopping_item: "shopping-cart",
};

/** The second line of a row of the page. */
function pageText(row: RowModel): ReactNode {
  if (row.line === null) return undefined;
  if (row.sourceLabel) {
    return (
      <>
        <SourceLabel label={row.sourceLabel} /> {row.line}
      </>
    );
  }
  if (row.urgent && row.kind === "deadline") {
    return (
      <>
        <span className="riga-lista__allerta">{row.line}</span>
        <VisuallyHidden>{it.urgent}</VisuallyHidden>
      </>
    );
  }
  return row.line;
}

/** A row of the groups of the page (inside a `List flush`). */
export function PageRow({
  row,
  ctrl,
}: {
  row: RowModel;
  ctrl: SearchController;
}) {
  const person = row.avatarMemberId
    ? ctrl.peopleById.get(row.avatarMemberId)
    : undefined;

  if (row.lead.type === "person") {
    const member = ctrl.peopleById.get(row.lead.memberId);
    if (!member || row.href === null) return null;
    return (
      <ListRow
        href={row.href}
        onClick={(event) => ctrl.onRowClick(row, event)}
        avatar={{ name: member.name, color: member.color }}
        title={<Title parts={row.title} />}
        arrow
        data-testid="ricerca-riga"
      />
    );
  }

  if (row.masked || row.href === null) {
    // «Occupato» of someone else: not a link, not a button, no focus.
    return (
      <ListRow
        icon="calendar"
        title={<Title parts={row.title} />}
        text={pageText(row)}
        finished={row.finished}
        modifier="riga-lista--occupata"
        trailing={
          person ? (
            <Avatar
              name={person.name}
              color={person.color}
              size="pila"
              nameShown
            />
          ) : null
        }
        data-testid="ricerca-riga"
      />
    );
  }

  if (row.kind === "todo" && row.todoId !== null) {
    const done = ctrl.doneIds.has(row.todoId);
    const hidden = [
      row.locked ? it.privateSuffix : "",
      person ? t(it.assignee, { name: person.name }) : "",
    ].join("");
    return (
      <CheckRow
        checked={done}
        onCheckedChange={() => void ctrl.toggleTodo(row)}
        checkLabel={t(it.todoCheck, { title: row.titleText })}
        title={<Title parts={row.title} />}
        titleText={row.titleText}
        href={row.href}
        onLinkClick={(event) => ctrl.onRowClick(row, event)}
        info={row.line ?? undefined}
        infoTone={row.urgent ? "allerta" : undefined}
        hiddenText={hidden === "" ? undefined : hidden}
        locked={row.locked}
        people={person ? [{ name: person.name, color: person.color }] : []}
        done={done}
        itemKey={row.key}
        data-testid="ricerca-riga"
      />
    );
  }

  const lock = row.locked ? (
    <span className="riga-lista__lucchetto" aria-hidden="true">
      <Icon name="lock" size="s" />
    </span>
  ) : null;
  return (
    <ListRow
      href={row.href}
      onClick={(event) => ctrl.onRowClick(row, event)}
      icon={PAGE_ICONS[row.kind as keyof typeof PAGE_ICONS]}
      title={<Title parts={row.title} />}
      titleSuffix={row.locked ? it.privateSuffix : undefined}
      text={pageText(row)}
      finished={row.finished}
      trailing={
        lock || person ? (
          <>
            {lock}
            {person ? (
              // The name of the dot is part of the name of the link.
              <Avatar name={person.name} color={person.color} size="pila" />
            ) : null}
          </>
        ) : undefined
      }
      arrow
      data-testid="ricerca-riga"
    />
  );
}

function RowAvatar({
  row,
  ctrl,
}: {
  row: RowModel;
  ctrl: SearchController;
}): ReactNode {
  const person = row.avatarMemberId
    ? ctrl.peopleById.get(row.avatarMemberId)
    : undefined;
  return person ? (
    <Avatar name={person.name} color={person.color} nameShown />
  ) : null;
}

function Info({ row }: { row: RowModel }) {
  if (row.info === null && !row.sourceLabel) return null;
  return (
    <span
      className={cx(
        "riga-lista__info",
        row.urgent && "riga-lista__info--allerta",
      )}
    >
      <SourceLabel label={row.sourceLabel} />
      {row.sourceLabel && row.info ? " " : null}
      {row.info}
      {row.urgent && row.kind === "deadline" ? (
        <VisuallyHidden>{it.urgent}</VisuallyHidden>
      ) : null}
    </span>
  );
}

/** Day, icon or dot of the person, at the left of a row of the palette. */
function Lead({ row, ctrl }: { row: RowModel; ctrl: SearchController }) {
  const { lead } = row;
  if (lead.type === "day") {
    return <span className="riga-lista__ora">{lead.text}</span>;
  }
  if (lead.type === "icon") {
    return (
      <span className="icona-riquadro">
        <Icon name={lead.icon} />
      </span>
    );
  }
  const person = ctrl.peopleById.get(lead.memberId);
  return person ? (
    <Avatar name={person.name} color={person.color} nameShown />
  ) : null;
}

/** Day or icon, title and information of a row of the palette. */
function RowBody({
  row,
  ctrl,
  trailing,
}: {
  row: RowModel;
  ctrl: SearchController;
  trailing: ReactNode;
}) {
  return (
    <>
      <Lead row={row} ctrl={ctrl} />
      <span className="riga-lista__testo">
        <span
          className={cx("riga-lista__titolo", row.masked && "t-secondario")}
        >
          <Title parts={row.title} />
          {row.locked && row.kind === "event" ? (
            <>
              {" "}
              <Icon name="lock" size="s" />
              <VisuallyHidden>{it.privateRead}</VisuallyHidden>
            </>
          ) : null}
        </span>
        <Info row={row} />
      </span>
      {trailing}
    </>
  );
}

/** A row of the palette (an option of the list the arrows move in). */
export function PaletteRow({
  row,
  ctrl,
}: {
  row: RowModel;
  ctrl: SearchController;
}) {
  const selected = ctrl.activeKey === row.key;
  const avatar = <RowAvatar row={row} ctrl={ctrl} />;

  if (row.masked) {
    return (
      <li role="presentation">
        <div
          className={cx("riga-lista", row.finished && "riga-lista--finita")}
          role="option"
          aria-selected="false"
          aria-disabled="true"
          id={ctrl.itemId(row.key)}
          data-testid="ricerca-riga"
          data-masked="true"
        >
          <RowBody row={row} ctrl={ctrl} trailing={avatar} />
        </div>
      </li>
    );
  }

  return (
    <li role="presentation">
      <Link
        href={row.href ?? "/oggi"}
        className={cx(
          "riga-lista",
          "riga-lista--cliccabile",
          row.finished && "riga-lista--finita",
          selected && "is-selezionata",
        )}
        role="option"
        aria-selected={selected}
        id={ctrl.itemId(row.key)}
        tabIndex={-1}
        onClick={(event) => ctrl.onRowClick(row, event)}
        onMouseMove={() => {
          if (!selected) ctrl.select(row.key);
        }}
        data-testid="ricerca-riga"
      >
        <RowBody
          row={row}
          ctrl={ctrl}
          trailing={
            selected ? (
              <kbd className="kbd" aria-hidden="true">
                ↵
              </kbd>
            ) : (
              avatar
            )
          }
        />
      </Link>
    </li>
  );
}
