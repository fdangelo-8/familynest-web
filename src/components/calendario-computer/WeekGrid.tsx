"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { numberInWords } from "@/components/calendario-filtro/model";
import { it as dayIt } from "@/components/calendario-giorno/messages/it";
import { NowLine } from "@/components/calendario/NowLine";
import { it as weekIt } from "@/components/settimana/messages/it";
import {
  AvatarStack,
  type AvatarStackPerson,
} from "@/components/ui/AvatarStack/AvatarStack";
import { cx } from "@/components/ui/cx";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import {
  formatDayNumber,
  formatShortWeekday,
  formatTime,
  toTimeFieldValue,
  type CalendarDay,
} from "@/lib/datetime";
import type { FreeEvening } from "@/lib/calendar";
import { t } from "@/lib/i18n";
import { ColumnBlocks } from "./Blocks";
import type { BlockPropsOf } from "./hooks";
import { it } from "./messages/it";
import { freeFrom, placeClasses, type CalItem, type Openable } from "./model";

export const HOURS = Array.from({ length: 24 }, (_, index) => `${index}:00`);

export type WeekColumn = {
  day: CalendarDay;
  timed: CalItem[];
  allDay: CalItem[];
};

function quarterOf(value: Date): number {
  const [hours = 0, minutes = 0] = toTimeFieldValue(value)
    .split(":")
    .map(Number);
  return Math.floor((hours * 60 + minutes) / 15);
}

/** Hours since midnight, for the line of «adesso». */
export function hoursOfNow(nowMs: number): number {
  const [hours = 0, minutes = 0] = toTimeFieldValue(nowMs)
    .split(":")
    .map(Number);
  return hours + minutes / 60;
}

/**
 * First quarter at which the words of «Liberi insieme» are clear of the blocks
 * as they are drawn: with large text a block grows past its time, which only
 * the page can tell (spec §1.1).
 */
function useClearQuarter(base: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [clear, setClear] = useState(base);
  useLayoutEffect(() => {
    const node = ref.current;
    const column = node?.offsetParent;
    if (!node || !column) return;
    const blocks = [
      ...column.querySelectorAll(
        ".blocco-orario:not(.blocco-orario--insieme), .blocco-orario__altri",
      ),
    ];
    const measure = () => {
      const { top: origin, height } = column.getBoundingClientRect();
      const quarter = height / 96;
      const last = node.lastElementChild;
      if (!quarter || !last) return;
      const words =
        last.getBoundingClientRect().bottom - node.getBoundingClientRect().top;
      const boxes = blocks.map((block) => block.getBoundingClientRect());
      let from = base;
      for (;;) {
        const top = origin + from * quarter;
        const next = boxes.reduce(
          (found, box) =>
            box.top < top + words && box.bottom > top + 1
              ? Math.max(found, Math.ceil((box.bottom - origin) / quarter))
              : found,
          from,
        );
        if (next === from) break;
        from = next;
      }
      setClear(Math.min(from, 92));
    };
    // It reports once on observing, then at every change of size.
    const observer = new ResizeObserver(measure);
    for (const element of [column, node, ...blocks]) observer.observe(element);
    return () => observer.disconnect();
  });
  return { ref, from: Math.max(base, clear) };
}

export function Together({
  evening,
  all,
  below,
}: {
  evening: FreeEvening;
  /** One block across every column, all of adults (rule 7 of A5) */
  all?: { count: number; people: AvatarStackPerson[] };
  /** The blocks of the columns it sits in: it is drawn under them */
  below: readonly CalItem[];
}) {
  const { ref, from } = useClearQuarter(
    freeFrom(quarterOf(evening.start), below),
  );
  const to = Math.max(from + 4, quarterOf(evening.end) || 96);
  const time = formatTime(evening.start);
  return (
    <div
      ref={ref}
      className={cx(
        "blocco-orario blocco-orario--giorno blocco-orario--settimana blocco-orario--insieme col-1 largo-1",
        all && "persone-1",
        placeClasses(from, to),
      )}
    >
      {all ? (
        <>
          <span className="blocco-orario__titolo">{it.together}</span>
          <span className="blocco-orario__ora">
            {t(dayIt.togetherAll, { time, n: numberInWords(all.count) })}
          </span>
          <AvatarStack size="blocco" people={all.people} />
        </>
      ) : (
        <>
          <span className="blocco-orario__ora">{t(it.fromTime, { time })}</span>
          <span className="blocco-orario__titolo">{it.together}</span>
        </>
      )}
    </div>
  );
}

/** `lun 7` on one line, the number on a round disc (§4.1). */
function DayHead({ day, today }: { day: CalendarDay; today: boolean }) {
  return (
    <div
      className={cx("griglia-settimana__giorno", today && "is-oggi")}
      aria-current={today ? "date" : undefined}
    >
      <span className="griglia-settimana__nome">
        {formatShortWeekday(day.start).toLowerCase()}
      </span>{" "}
      <span className="griglia-settimana__numero">
        {Number(day.key.slice(8, 10))}
      </span>
    </div>
  );
}

/** The head of a weekend strip: decoration, the command is the body. */
function StripHead({
  column,
  today,
  onOpen,
  place,
}: {
  column: WeekColumn;
  today: boolean;
  onOpen: () => void;
  place: "prima" | "seconda";
}) {
  return (
    <div
      className={cx(
        "griglia-settimana__striscia-testa",
        `griglia-settimana__striscia-testa--${place}`,
        today && "is-oggi",
      )}
      aria-hidden="true"
      onClick={onOpen}
    >
      <span className="griglia-settimana__nome">
        {formatShortWeekday(column.day.start).toLowerCase()}
      </span>
      <span className="griglia-settimana__numero">
        {Number(column.day.key.slice(8, 10))}
      </span>
    </div>
  );
}

/** One «Tutto il giorno» entry: a link, or static while it waits (#1199). */
export function AllDayEntry({
  item,
  blockProps,
}: {
  item: CalItem;
  blockProps: BlockPropsOf;
}) {
  if (item.open) {
    return (
      <a
        {...blockProps(item as CalItem & { open: Openable })}
        className="griglia-settimana__intera-voce"
        aria-label={item.name}
      >
        {item.title}
      </a>
    );
  }
  if (item.pendingId === undefined) return null;
  return (
    <span
      className="griglia-settimana__intera-voce"
      data-in-attesa={item.pendingId}
    >
      <span aria-hidden="true">{item.title}</span>
      <VisuallyHidden>{item.name}</VisuallyHidden>
    </span>
  );
}

function AllDayCell({
  column,
  blockProps,
}: {
  column: WeekColumn;
  blockProps: BlockPropsOf;
}) {
  return (
    <div className="griglia-settimana__intera">
      {column.allDay.map((item) => (
        <AllDayEntry key={item.key} item={item} blockProps={blockProps} />
      ))}
    </div>
  );
}

/** The bars of a strip: one for each event with a time, at its height. */
function Marks({ items }: { items: readonly CalItem[] }) {
  const ends: number[] = [];
  return (
    <>
      {items
        .filter((item) => item.kind === "event")
        .map((item) => {
          let lane = ends.findIndex((end) => end <= item.from);
          if (lane === -1) lane = ends.length;
          ends[lane] = item.to;
          if (lane > 2) return null;
          return (
            <span
              key={item.key}
              className={cx(
                "griglia-settimana__segno",
                `griglia-settimana__segno--${lane + 1}`,
                item.colorClass,
                placeClasses(item.from, item.to),
              )}
              aria-hidden="true"
            />
          );
        })}
    </>
  );
}

function stripName(column: WeekColumn): string {
  const day = formatDayNumber(column.day.start);
  const count = new Set(
    [...column.timed, ...column.allDay]
      .filter((item) => item.open || item.pendingId !== undefined)
      .map((item) => item.pendingId ?? `${item.open?.id}|${item.open?.day}`),
  ).size;
  if (count === 0) return t(it.stripNone, { day });
  return count === 1
    ? t(it.stripOne, { day })
    : t(it.stripMany, { day, n: count });
}

export type WeekGridProps = {
  weekKey: string;
  columns: readonly WeekColumn[];
  evenings: ReadonlyMap<string, FreeEvening>;
  todayKey: string;
  nowMs: number;
  loading: boolean;
  /** Saturday and Sunday as strips */
  strips: boolean;
  onOpenWeekend: () => void;
  slots: number;
  blockProps: BlockPropsOf;
  /** Box in the middle of the area: the empty week */
  empty?: ReactNode;
};

/**
 * The week with the hours (§4): heads and «Tutto il giorno» stay, the 24 hours
 * scroll by themselves. A double click on an empty hour opens «Aggiungi» on
 * that day.
 */
export function WeekGrid({
  weekKey,
  columns,
  evenings,
  todayKey,
  nowMs,
  loading,
  strips,
  onOpenWeekend,
  slots,
  blockProps,
  empty,
}: WeekGridProps) {
  const router = useRouter();
  const areaRef = useRef<HTMLDivElement>(null);
  const shown = strips ? columns.slice(0, 5) : columns;
  const weekend = strips ? columns.slice(5) : [];
  const firstQuarter = columns
    .flatMap((column) => column.timed)
    .reduce((first, item) => Math.min(first, item.from), 96);
  const openingHour = firstQuarter === 96 ? 8 : Math.floor(firstQuarter / 4);

  // At each week, the first hour with something is at the top.
  useLayoutEffect(() => {
    const area = areaRef.current;
    const body = area?.querySelector<HTMLElement>(
      ".griglia-settimana__colonna",
    );
    if (area && body) {
      area.scrollTop = openingHour * (body.offsetHeight / 24);
    }
  }, [weekKey, loading, openingHour]);

  const hasAllDay = columns.some((column) => column.allDay.length > 0);

  const addOn = (day: CalendarDay) => (event: MouseEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return;
    router.push(`/aggiungi?giorno=${day.key}`);
  };

  const body = (
    <div
      className={cx(
        "griglia-settimana griglia-settimana--computer",
        strips && "griglia-settimana--strisce",
      )}
      data-testid="settimana-ore"
    >
      <div className="griglia-settimana__teste">
        <div className="griglia-settimana__angolo" aria-hidden="true" />
        {shown.map((column) => (
          <DayHead
            key={column.day.key}
            day={column.day}
            today={column.day.key === todayKey}
          />
        ))}
        {weekend.map((column, index) => (
          <StripHead
            key={column.day.key}
            column={column}
            today={column.day.key === todayKey}
            onOpen={onOpenWeekend}
            place={index === 0 ? "prima" : "seconda"}
          />
        ))}
        {hasAllDay ? (
          <>
            {/* Named for screen readers only, like the drawing */}
            <span className="griglia-settimana__intera-nome">
              <VisuallyHidden>{weekIt.allDay}</VisuallyHidden>
            </span>
            {shown.map((column) => (
              <AllDayCell
                key={column.day.key}
                column={column}
                blockProps={blockProps}
              />
            ))}
            {weekend.map((column) => (
              <div
                key={column.day.key}
                className="griglia-settimana__intera griglia-settimana__intera--striscia"
                aria-hidden="true"
              >
                {column.allDay.map((item) => (
                  <span
                    key={item.key}
                    className={cx("griglia-settimana__punto", item.colorClass)}
                  />
                ))}
              </div>
            ))}
          </>
        ) : null}
      </div>
      <div
        ref={areaRef}
        className="griglia-settimana__ore"
        role="region"
        aria-label={it.hoursRegion}
        tabIndex={0}
      >
        <div className="colonna-ore" aria-hidden="true">
          {HOURS.map((hour) => (
            <span key={hour} className="colonna-ore__ora">
              {hour}
            </span>
          ))}
        </div>
        {shown.map((column) => {
          const today = column.day.key === todayKey;
          const evening = evenings.get(column.day.key);
          return (
            <div
              key={column.day.key}
              className={cx(
                "griglia-settimana__colonna ore-24 persone-1",
                today && "is-oggi",
              )}
              data-testid={`colonna-${column.day.key}`}
              onDoubleClick={addOn(column.day)}
            >
              {loading ? (
                <>
                  <Skeleton
                    shape="blocco"
                    className="col-1 largo-1 posto ora-9 quarto-0 dura-1 dura-q-0"
                  />
                  <Skeleton
                    shape="blocco"
                    className="col-1 largo-1 posto ora-15 quarto-0 dura-1 dura-q-0"
                  />
                </>
              ) : (
                <>
                  {/* First, so a block grown by its text stays on top */}
                  {evening ? (
                    <Together evening={evening} below={column.timed} />
                  ) : null}
                  <ColumnBlocks
                    items={column.timed}
                    slots={slots}
                    day={column.day}
                    blockProps={blockProps}
                  />
                  {today ? (
                    <NowLine
                      hours={hoursOfNow(nowMs)}
                      label={t(weekIt.nowLabel, {
                        time: formatTime(nowMs),
                      })}
                    />
                  ) : null}
                </>
              )}
            </div>
          );
        })}
        {weekend.map((column, index) => (
          <button
            key={column.day.key}
            type="button"
            className={cx(
              "griglia-settimana__striscia ore-24",
              `griglia-settimana__striscia--${index === 0 ? "prima" : "seconda"}`,
            )}
            onClick={onOpenWeekend}
          >
            <VisuallyHidden>{stripName(column)}</VisuallyHidden>
            <Marks items={column.timed} />
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="calendario-computer__area">
      {loading ? (
        <SkeletonGroup className="calendario-computer__area">
          {body}
        </SkeletonGroup>
      ) : (
        body
      )}
      {empty}
    </div>
  );
}
