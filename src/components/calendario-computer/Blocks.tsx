"use client";

import Link from "next/link";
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

/** Second line of the balloon: `Giovedì 10, 18:00–19:00 · alla stessa ora di «…»`. */
export function balloonDetail(
  item: CalItem,
  day: CalendarDay,
  same: CalItem | null,
): string {
  const params = { day: formatDayNumber(day.start), time: item.range };
  return same
    ? t(it.detailSameTime, {
        ...params,
        title: same.open?.title ?? same.title,
      })
    : t(it.detail, params);
}

/**
 * The blocks of one column of the hours (week and day on the computer):
 * blocks, small blocks of the trips, «Occupato», «altri N», the red contours.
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
  const layout = layoutColumn(items, slots, day.key);
  return (
    <>
      {layout.contours.map((contour) => (
        <div
          key={contour.key}
          className={cx(
            "sovrapposti sovrapposti--settimana col-1 largo-1",
            placeClasses(contour.from, contour.to),
          )}
          aria-hidden="true"
        />
      ))}
      {layout.placed.map((placed) => {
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
              )}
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
        );
        // A trip across the column is one flow: «18:30 Riprendi · …» (mockup).
        const content = trip ? (
          <span className="blocco-orario__corsa">
            <span className="blocco-orario__ora">{item.time}</span>{" "}
            <span className="blocco-orario__titolo">{item.title}</span>
          </span>
        ) : item.kind === "busy" ? (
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
          </>
        );
        if (!item.open) {
          return (
            <div key={item.key} className={classes}>
              <span aria-hidden="true" className="blocco-orario__fermo">
                {content}
              </span>
              <VisuallyHidden>{item.name}</VisuallyHidden>
            </div>
          );
        }
        // The name follows the order of what is written (voice commands). A
        // trip across the column is named by its sentence first («{titolo},
        // {giorno}, ora», spec §11); «·» is read as a comma in half a column.
        const when = narrow || item.kind === "viaggio" ? item.time : item.range;
        const what =
          item.kind === "viaggio"
            ? item.title.replace(" · ", ", ")
            : item.title;
        const spoken = trip
          ? item.name
          : `${when} ${what}, ${formatDayNumber(day.start)}`;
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
