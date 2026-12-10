import Link from "next/link";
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
        {row.sourceLabel || row.second ? (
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

export function EventRowView({ row }: { row: EventRow }) {
  const classes = cx(
    "riga-impegno",
    row.past && "riga-impegno--passata",
    row.allDay && "riga-impegno--tutto-il-giorno",
  );
  if (row.href !== null) {
    return (
      <Link href={row.href} className={classes}>
        <RowBody row={row} />
      </Link>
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
    <div className="sovrapposti" data-testid="sovrapposti">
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
