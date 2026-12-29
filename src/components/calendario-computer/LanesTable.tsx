"use client";

import { joinNames } from "@/components/calendario/model";
import { it as queueIt } from "@/components/offline/messages/it";
import type { WeekPerson } from "@/components/settimana/model";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { cx } from "@/components/ui/cx";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { Tooltip } from "@/components/ui/Tooltip/Tooltip";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import type { FreeEvening } from "@/lib/calendar";
import {
  formatDayNumber,
  formatShortWeekday,
  formatTime,
  formatWeekday,
  type CalendarDay,
} from "@/lib/datetime";
import { t, toLower } from "@/lib/i18n";
import { balloonDetail } from "./Blocks";
import type { BlockPropsOf } from "./hooks";
import { it } from "./messages/it";
import { sameTimeAs, type CalItem, type Openable } from "./model";

export type LaneRow = {
  person: WeekPerson;
  /** One list of cards for each day of the week, in order of time */
  cells: CalItem[][];
};

/** `Mercoledì dalle 18:30 e venerdì dalle 19:00: liberi insieme`, or null. */
export function togetherSentence(
  days: readonly CalendarDay[],
  evenings: ReadonlyMap<string, FreeEvening>,
): string | null {
  const parts = days.flatMap((day) => {
    const evening = evenings.get(day.key);
    if (!evening) return [];
    return [
      t(it.togetherDay, {
        day: formatWeekday(day.start),
        time: formatTime(evening.start),
      }),
    ];
  });
  if (parts.length === 0) return null;
  const [first = "", ...rest] = parts;
  return t(it.togetherLine, {
    days: joinNames([first, ...rest.map((part) => toLower(part))]),
  });
}

function Card({
  item,
  day,
  same,
  blockProps,
}: {
  item: CalItem;
  day: CalendarDay;
  /** The other card of the cell it is in conflict with */
  same: CalItem | null;
  blockProps: BlockPropsOf;
}) {
  const lines = (
    <>
      <span className="corsie__scheda-titolo">{item.title}</span>{" "}
      <span className="corsie__scheda-ora">{item.laneTime}</span>
      {item.pendingId !== undefined ? (
        <>
          {" "}
          <span className="corsie__scheda-ora">{queueIt.pendingLine}</span>
        </>
      ) : null}
    </>
  );
  if (!item.open) {
    return (
      <div
        className={cx(
          "corsie__scheda",
          item.kind === "busy" ? "corsie__scheda--occupato" : item.colorClass,
          same && "corsie__scheda--stessa-ora",
        )}
        data-in-attesa={item.pendingId}
      >
        <span aria-hidden="true" className="corsie__scheda-righe">
          {lines}
        </span>
        <VisuallyHidden>
          {same ? `${item.name}, ${it.sameTimeOther}` : item.name}
        </VisuallyHidden>
      </div>
    );
  }
  // In the order of what is written, so voice commands find it.
  const spoken = `${item.title} ${item.laneTime}, ${formatDayNumber(day.start)}`;
  return (
    <Tooltip
      variant="impegno"
      label={item.title}
      detail={balloonDetail(item, day, null)}
    >
      <a
        {...blockProps(item as CalItem & { open: Openable })}
        className={cx(
          "corsie__scheda",
          item.colorClass,
          same && "corsie__scheda--stessa-ora",
        )}
        aria-label={
          same
            ? `${spoken}, ${t(it.sameTimeWith, { title: same.open?.title ?? same.title })}`
            : spoken
        }
      >
        {lines}
      </a>
    </Tooltip>
  );
}

/** The lanes of the computer (§5): one row for each person, seven days. */
export function LanesTable({
  days,
  rows,
  todayKey,
  caption,
  loading,
  blockProps,
}: {
  days: readonly CalendarDay[];
  rows: readonly LaneRow[];
  todayKey: string;
  caption: string;
  loading: boolean;
  blockProps: BlockPropsOf;
}) {
  const table = (
    <div className="corsie corsie--blocchi">
      <table className="corsie__tabella">
        <caption className="visivamente-nascosto">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="corsie__angolo">
              <VisuallyHidden>{it.person}</VisuallyHidden>
            </th>
            {days.map((day) => {
              const today = day.key === todayKey;
              return (
                <th
                  key={day.key}
                  scope="col"
                  className={cx("corsie__giorno", today && "is-oggi")}
                  aria-current={today ? "date" : undefined}
                >
                  <span className="corsie__giorno-riga">
                    <span className="corsie__giorno-nome">
                      {formatShortWeekday(day.start).toLowerCase()}
                    </span>{" "}
                    <span className="corsie__giorno-numero">
                      {Number(day.key.slice(8, 10))}
                    </span>
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.person.id} className="corsie__riga">
              <th scope="row" className="corsie__persona">
                <span className="corsie__persona-riga">
                  <Avatar
                    name={row.person.name}
                    color={row.person.color}
                    initials={row.person.initials}
                    size="pila"
                    nameShown
                  />
                  <span className="corsie__persona-nome">
                    {row.person.name}
                  </span>
                </span>
              </th>
              {days.map((day, index) => (
                <td
                  key={day.key}
                  className={cx(
                    "corsie__cella",
                    day.key === todayKey && "is-oggi",
                  )}
                >
                  <div className="corsie__schede">
                    {loading && index < 3 ? (
                      <Skeleton shape="riga" />
                    ) : (
                      row.cells[index]?.map((item) => (
                        <Card
                          key={item.key}
                          item={item}
                          day={day}
                          same={sameTimeAs(item, row.cells[index] ?? [])}
                          blockProps={blockProps}
                        />
                      ))
                    )}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return loading ? <SkeletonGroup>{table}</SkeletonGroup> : table;
}
