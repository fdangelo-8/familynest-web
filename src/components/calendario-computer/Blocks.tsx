"use client";

import Link from "next/link";
import { it as queueIt } from "@/components/offline/messages/it";
import { cx } from "@/components/ui/cx";
import { Tooltip } from "@/components/ui/Tooltip/Tooltip";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { formatDayNumber, type CalendarDay } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import type { BlockPropsOf } from "./hooks";
import { it } from "./messages/it";
import {
  layoutColumn,
  placeClasses,
  type CalItem,
  type Openable,
} from "./model";

/**
 * From this length (two hours) a block holds, under its time and title, the
 * line of an event that waits, even when it wraps.
 */
const PENDING_LINE_QUARTERS = 8;

/** Second line of the balloon: `Giovedì 10, 18:00–19:00 · alla stessa ora di «…»`. */
export function balloonDetail(
  item: CalItem,
  day: CalendarDay,
  same: CalItem | null,
): string {
  const params = { day: formatDayNumber(day.start), time: item.range };
  if (!same) return t(it.detail, params);
  // A private one never gets the title of another event next to it.
  if (item.kind === "busy") return t(it.detailSameTimeOther, params);
  return t(it.detailSameTime, {
    ...params,
    title: same.open?.title ?? same.title,
  });
}

/**
 * The blocks of one column of the hours (week and day on the computer):
 * blocks, small blocks of the trips, «Occupato», «altri N»; each block in
 * conflict has its own red edge.
 */
export function ColumnBlocks({
  items,
  slots,
  day,
  blockProps,
}: {
  items: readonly CalItem[];
  slots: number;
  day: CalendarDay;
  blockProps: BlockPropsOf;
}) {
  return (
    <>
      {layoutColumn(items, slots, day.key).map((placed) => {
        const part = placed.n > 1 ? `parte-${placed.n}-${placed.p}` : undefined;
        if (placed.kind === "more") {
          return (
            <Link
              key={placed.key}
              href={`/calendario/giorno?giorno=${placed.dayKey}`}
              className={cx(
                "blocco-orario__altri col-1 largo-1",
                placeClasses(placed.from, placed.from + 4),
                part,
                placed.same && "blocco-orario__altri--stessa-ora",
              )}
              aria-label={
                placed.same
                  ? t(it.othersSameTime, { n: placed.count })
                  : undefined
              }
            >
              {t(it.others, { n: placed.count })}
            </Link>
          );
        }
        const { item, n, same } = placed;
        const narrow = n > 1;
        const trip = item.kind === "viaggio" && !narrow;
        const classes = cx(
          "blocco-orario blocco-orario--giorno blocco-orario--settimana col-1 largo-1",
          item.colorClass,
          placeClasses(item.from, item.to),
          part,
          narrow && "blocco-orario--affiancato",
          item.kind === "busy" && "blocco-orario--neutro",
          item.kind === "viaggio" && "blocco-orario--corsa",
          same && "blocco-orario--stessa-ora",
        );
        // A trip across the column is one flow: «18:30 Riprendi · …» (mockup).
        const content = trip ? (
          <span className="blocco-orario__corsa">
            <span className="blocco-orario__ora">{item.time}</span>{" "}
            <span className="blocco-orario__titolo">{item.title}</span>
          </span>
        ) : item.kind === "busy" && !narrow ? (
          <>
            <span className="blocco-orario__titolo">{item.title}</span>
            <span className="blocco-orario__ora">{item.range}</span>
          </>
        ) : (
          <>
            <span className="blocco-orario__ora">
              {narrow ? item.time : item.range}
            </span>{" "}
            <span className="blocco-orario__titolo">{item.title}</span>
            {/* Still on the phone (#1199): one more line where it fits,
                else it is only in the name. */}
            {item.pendingId !== undefined &&
            !narrow &&
            item.to - item.from >= PENDING_LINE_QUARTERS ? (
              <>
                {" "}
                <span className="blocco-orario__ora blocco-orario__ora--frase">
                  {queueIt.pendingLine}
                </span>
              </>
            ) : null}
          </>
        );
        if (!item.open) {
          const still = (
            <div
              key={item.key}
              className={classes}
              data-in-attesa={item.pendingId}
            >
              <span aria-hidden="true" className="blocco-orario__fermo">
                {content}
              </span>
              <VisuallyHidden>
                {same ? `${item.name}, ${it.sameTimeOther}` : item.name}
              </VisuallyHidden>
            </div>
          );
          // Cut off in half a column: the balloon says the rest (mouse only,
          // there is nothing to open so it takes no focus).
          return item.kind === "busy" && narrow ? (
            <Tooltip
              key={item.key}
              variant="impegno"
              label={item.title}
              detail={balloonDetail(item, day, same)}
            >
              {still}
            </Tooltip>
          ) : (
            still
          );
        }
        // The name follows the order of what is written (voice commands); in
        // half a column the «·» of a trip is read as a comma.
        const when = narrow || item.kind === "viaggio" ? item.time : item.range;
        const what =
          narrow && item.kind === "viaggio"
            ? item.title.replace(" · ", ", ")
            : item.title;
        const spoken = `${when} ${what}, ${formatDayNumber(day.start)}`;
        const link = (
          <a
            {...blockProps(item as CalItem & { open: Openable })}
            className={classes}
            aria-label={
              same
                ? `${spoken}, ${t(it.sameTimeWith, { title: same.open?.title ?? same.title })}`
                : spoken
            }
          >
            {content}
          </a>
        );
        return narrow ? (
          <Tooltip
            key={item.key}
            variant="impegno"
            label={item.title}
            detail={balloonDetail(item, day, same)}
          >
            {link}
          </Tooltip>
        ) : (
          <span key={item.key} className="fumetto-ancora--impegno">
            {link}
          </span>
        );
      })}
    </>
  );
}
