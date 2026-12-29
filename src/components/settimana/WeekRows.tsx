import Link from "next/link";
import { joinNames } from "@/components/calendario/model";
import { SourceLabel } from "@/components/calendario/SourceLabel";
import { AvatarStack } from "@/components/ui/AvatarStack/AvatarStack";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon/Icon";
import { Tag } from "@/components/ui/Tag/Tag";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";
import type {
  DayItem,
  EventRow,
  NowRow,
  OverlapGroup,
  TogetherRow,
} from "./model";

/**
 * The rows of a day of the week (#537, §2.3): an event, an «Occupato» of
 * someone else, «Liberi insieme», the line of «adesso» and the red contour of
 * the rows «Alla stessa ora». Classes `.riga-impegno*`, `.riga-adesso`,
 * `.sovrapposti` of the calendar 2.0.
 */

function RowBody({ row }: { row: EventRow }) {
  return (
    <>
      <span className="riga-impegno__ora">{row.time ?? it.allDay}</span>
      <span className="riga-impegno__testo">
        <span className="riga-impegno__titolo">
          {row.title}
          {row.masked ? (
            <>
              {" "}
              <Icon name="lock" size="s" />
            </>
          ) : null}
        </span>
        {row.pendingId ? (
          <span className="t-corpo t-secondario">{row.second}</span>
        ) : row.sourceLabel || row.second ? (
          <span
            className={cx(
              "riga-impegno__seconda",
              row.sourceLabel && "riga-impegno__seconda--fonte",
            )}
          >
            {row.sourceLabel ? <SourceLabel label={row.sourceLabel} /> : null}
            {row.second}
          </span>
        ) : null}
      </span>
      <AvatarStack people={row.dots} />
    </>
  );
}

/**
 * A row that opens the panel in place of the page (#1024, A4c): `href` is the
 * address of the panel, so «open in a new tab» works; a plain click calls
 * `onOpen` and nothing is asked to the server.
 */
export type EventRowPanel = {
  href: string;
  /** The panel shows this row (`aria-current="true"`) */
  current: boolean;
  onOpen: (row: HTMLElement) => void;
};

export function EventRowView({
  row,
  panel,
}: {
  row: EventRow;
  panel?: EventRowPanel;
}) {
  const classes = cx(
    "riga-impegno",
    row.past && "riga-impegno--passata",
    row.allDay && "riga-impegno--tutto-il-giorno",
  );
  if (row.href !== null) {
    return (
      <Link
        href={panel?.href ?? row.href}
        className={classes}
        prefetch={panel ? false : undefined}
        aria-current={panel?.current ? "true" : undefined}
        onClick={
          panel
            ? (event) => {
                // A modified click keeps the meaning of the browser.
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                ) {
                  return;
                }
                event.preventDefault();
                panel.onOpen(event.currentTarget);
              }
            : undefined
        }
      >
        <RowBody row={row} />
      </Link>
    );
  }
  // Still on the phone (#1199): a static row, neither a link nor a button.
  if (row.pendingId) {
    return (
      <div
        className={classes}
        role="group"
        aria-label={row.accessibleName ?? undefined}
        data-in-attesa={row.pendingId}
      >
        <RowBody row={row} />
      </div>
    );
  }
  return (
    <div
      className={cx(classes, "riga-impegno--occupato")}
      role="group"
      aria-label={row.accessibleName ?? undefined}
    >
      <RowBody row={row} />
    </div>
  );
}

function TogetherRowView({ row }: { row: TogetherRow }) {
  return (
    <div className="riga-impegno riga-impegno--insieme">
      <span className="riga-impegno__ora">{row.time}</span>
      <span className="riga-impegno__testo">
        <span className="riga-impegno__titolo">{it.together}</span>
        <span className="riga-impegno__seconda">{row.second}</span>
      </span>
      <AvatarStack people={row.dots} />
    </div>
  );
}

function NowRowView({ row }: { row: NowRow }) {
  return (
    <div
      className="riga-adesso"
      role="separator"
      aria-label={t(it.nowLabel, { time: row.time })}
    >
      <span className="riga-adesso__ora" aria-hidden="true">
        {row.time}
      </span>
    </div>
  );
}

function OverlapGroupView({ group }: { group: OverlapGroup }) {
  return (
    <div
      role="group"
      aria-label={t(it.sameTimeGroup, {
        titles: joinNames(group.rows.map((row) => row.title)),
      })}
      className="sovrapposti"
      data-testid="sovrapposti"
    >
      <Tag variant="allerta" className="sovrapposti__etichetta">
        {it.sameTime}
      </Tag>
      {group.rows.map((row) => (
        <EventRowView key={row.key} row={row} />
      ))}
    </div>
  );
}

export function ItemView({ item }: { item: DayItem }) {
  if (item.kind === "event") return <EventRowView row={item} />;
  if (item.kind === "insieme") return <TogetherRowView row={item} />;
  if (item.kind === "adesso") return <NowRowView row={item} />;
  return <OverlapGroupView group={item} />;
}
