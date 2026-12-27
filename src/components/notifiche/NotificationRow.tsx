import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon/Icon";
import { Tag } from "@/components/ui/Tag/Tag";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { editHref } from "@/components/aggiungi/coordination";
import { it } from "@/lib/i18n/messages/it";
import type { HomeRow, RowLead, TurnRow } from "./model";

function Lead({ lead }: { lead: RowLead }) {
  if (lead.type === "avatar") {
    return <Avatar name={lead.name} color={lead.color} size="riga" nameShown />;
  }
  return (
    <span className="notifica__icona" aria-hidden="true">
      <Icon name={lead.icon} size="l" />
    </span>
  );
}

/** A row of «Tocca a te»: not clickable, its buttons are the only actions. */
export function TurnRowItem({
  row,
  busy,
  inactive,
  leaving,
  snoozeHidden,
  onDone,
  onSnooze,
}: {
  row: TurnRow;
  /** The action is running: spinner, a second tap does nothing */
  busy: boolean;
  /** Offline: the buttons that write stay but do nothing */
  inactive: boolean;
  /** The row is going away (short fade) */
  leaving: boolean;
  /** «Dopo» was used or refused since the page opened */
  snoozeHidden: boolean;
  onDone: () => void;
  onSnooze: () => void;
}) {
  const titleId = `notifica-${row.index}-titolo`;
  const subId = `notifica-${row.index}-sotto`;
  const describedBy = `${titleId} ${subId}`;
  const { action } = row;

  const done = (label: string) => (
    <Button
      variant="quieto"
      small
      loading={busy}
      inactive={inactive}
      onClick={onDone}
      aria-describedby={describedBy}
    >
      {label}
    </Button>
  );

  return (
    <li
      className={cx("notifica", leaving && "notifica--esce")}
      data-riga={row.index}
      data-testid="notifica"
    >
      <Lead lead={row.lead} />
      <div className="notifica__corpo">
        <p className="notifica__titolo" id={titleId}>
          {row.title}
        </p>
        <p className="notifica__sotto" id={subId}>
          {row.sub}
        </p>
      </div>
      {row.expired ? (
        <Tag variant="allerta" className="notifica__etichetta">
          {it.notifiche.expired}
        </Tag>
      ) : null}
      <div className="notifica__azioni">
        {action.kind === "recurring" ? done(it.notifiche.doIt) : null}
        {action.kind === "deadline" ? (
          <>
            {action.repeats ? done(it.notifiche.deadlineDone) : null}
            <Button
              variant="link"
              href={editHref("scadenza", action.deadlineId)}
              aria-describedby={describedBy}
            >
              {it.notifiche.moveDate}
            </Button>
          </>
        ) : null}
        {action.kind === "todo" ? (
          <>
            {done(it.notifiche.todoDone)}
            <Button
              variant="link"
              href="/casa/da-fare"
              aria-describedby={describedBy}
            >
              {it.notifiche.open}
            </Button>
          </>
        ) : null}
        {action.kind === "event" ? (
          <Button
            variant="quieto"
            small
            href={action.href}
            aria-describedby={describedBy}
          >
            {it.notifiche.openEvent}
          </Button>
        ) : null}
        {action.kind === "birthday" ? (
          <>
            <Button
              variant="quieto"
              small
              href={`/figli/${encodeURIComponent(action.childId)}/lista-desideri`}
              aria-describedby={describedBy}
            >
              {it.notifiche.prepareList}
            </Button>
            {action.canSnooze && !snoozeHidden ? (
              <Button
                variant="link"
                loading={busy}
                inactive={inactive}
                onClick={onSnooze}
                aria-describedby={describedBy}
              >
                {it.notifiche.later}
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
    </li>
  );
}

/** A row of «In casa»: one link when it leads somewhere, else still. */
export function HomeRowItem({
  row,
  unread,
}: {
  row: HomeRow;
  unread: boolean;
}) {
  const className = cx("notifica", unread && "notifica--da-leggere");
  const content = (
    <>
      <Lead lead={row.lead} />
      <div className="notifica__corpo">
        <p className="notifica__titolo">
          {unread ? (
            <VisuallyHidden>{it.notifiche.unreadPrefix}</VisuallyHidden>
          ) : null}
          {row.parts.map((part, index) =>
            part.kind === "bold" ? <b key={index}>{part.text}</b> : part.text,
          )}
        </p>
        <p className="notifica__sotto">{row.when}</p>
      </div>
      {unread ? <span className="notifica__punto" aria-hidden="true" /> : null}
    </>
  );
  return row.href ? (
    <li data-testid="notifica">
      <Link href={row.href} className={className}>
        {content}
      </Link>
    </li>
  ) : (
    <li className={className} data-testid="notifica">
      {content}
    </li>
  );
}
