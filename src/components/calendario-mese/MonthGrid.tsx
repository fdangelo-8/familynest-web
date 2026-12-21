"use client";

import type { KeyboardEvent } from "react";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon/Icon";
import { memberColorClass } from "@/lib/member-colors";
import { it } from "./messages/it";
import {
  MANY_PEOPLE,
  SHOWN_WHEN_MANY,
  cellLabel,
  type MonthCell,
} from "./model";

/** Monday to Sunday, for the heads of the columns (decorative: every day has its name). */
const WEEKDAY_SHORT = [
  "lun",
  "mar",
  "mer",
  "gio",
  "ven",
  "sab",
  "dom",
] as const;

/** Moves the focus inside the grid: arrows by a day or a week, Home and End to the edges of the row. */
function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const cells = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>("button"),
  );
  const index = cells.indexOf(document.activeElement as HTMLElement);
  if (index === -1) return;
  const rowStart = Math.floor(index / 7) * 7;
  let next = index;
  switch (event.key) {
    case "ArrowLeft":
      next = Math.max(index - 1, 0);
      break;
    case "ArrowRight":
      next = Math.min(index + 1, cells.length - 1);
      break;
    case "ArrowUp":
      if (index - 7 >= 0) next = index - 7;
      break;
    case "ArrowDown":
      if (index + 7 < cells.length) next = index + 7;
      break;
    case "Home":
      next = rowStart;
      break;
    case "End":
      next = Math.min(rowStart + 6, cells.length - 1);
      break;
    default:
      return;
  }
  event.preventDefault();
  cells[next]?.focus();
}

/**
 * The dots of a day, one for each person (decorative: the people are in the
 * name of the cell). From 6 people on, 4 colored dots and a grey one. The row
 * is always there, so nothing moves when the data arrive.
 */
function Dots({ cell }: { cell: MonthCell }) {
  const many = cell.people.length >= MANY_PEOPLE;
  const shown = many ? cell.people.slice(0, SHOWN_WHEN_MANY) : cell.people;
  return (
    <span className="griglia-mese__punti" aria-hidden="true">
      {cell.marked
        ? shown.map((member) => (
            <span
              key={member.id}
              className={cx(
                "griglia-mese__punto",
                memberColorClass(member.color),
              )}
            />
          ))
        : null}
      {cell.marked && many ? (
        <span className="griglia-mese__altri" data-testid="punti-altri" />
      ) : null}
    </span>
  );
}

/**
 * Grid of the month: a group of buttons, one for each day, in rows of seven.
 * The chosen day is the only stop of the Tab and the one pressed
 * (`aria-pressed`). The signs live inside the number and are decorative: all
 * of them are written in the name of the cell.
 */
export function MonthGrid({
  labelledBy,
  cells,
  meId,
  chosenKey,
  showChosen,
  onChoose,
}: {
  /** Id of the title of the page: the name of the group */
  labelledBy: string;
  cells: readonly MonthCell[];
  meId: string | null;
  chosenKey: string;
  /** The dark disc of the chosen day: not before the data arrive, unless a day was touched */
  showChosen: boolean;
  onChoose: (dayKey: string) => void;
}) {
  const rows: MonthCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    rows.push(cells.slice(index, index + 7));
  }
  return (
    <div
      className="griglia-mese"
      role="group"
      aria-labelledby={labelledBy}
      onKeyDown={handleKeyDown}
    >
      <div className="griglia-mese__riga">
        {WEEKDAY_SHORT.map((name) => (
          <span
            key={name}
            className="griglia-mese__intestazione"
            aria-hidden="true"
          >
            {name}
          </span>
        ))}
      </div>
      {rows.map((row) => (
        <div key={row[0]?.day.key} className="griglia-mese__riga">
          {row.map((cell) => {
            const isChosenDay = cell.day.key === chosenKey;
            const chosen = isChosenDay && showChosen;
            return (
              <button
                key={cell.day.key}
                type="button"
                className={cx(
                  "griglia-mese__cella",
                  !cell.inMonth && "griglia-mese__cella--fuori",
                  cell.isToday && "griglia-mese__cella--oggi",
                  cell.marked && cell.noSchool && "griglia-mese__cella--scuola",
                  cell.marked &&
                    cell.together &&
                    "griglia-mese__cella--insieme",
                  chosen && "griglia-mese__cella--selezionata",
                )}
                aria-pressed={chosen}
                aria-current={cell.isToday ? "date" : undefined}
                aria-label={cellLabel(cell, meId)}
                tabIndex={isChosenDay ? 0 : -1}
                onClick={() => onChoose(cell.day.key)}
              >
                <span className="griglia-mese__numero">
                  {cell.number}
                  {cell.marked && cell.occasions > 0 ? (
                    <Icon name="sparkle" className="griglia-mese__stellina" />
                  ) : null}
                  {cell.marked && cell.sameTime ? (
                    <span
                      className="griglia-mese__stessa-ora"
                      aria-hidden="true"
                    />
                  ) : null}
                </span>
                <Dots cell={cell} />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** The legend under the grid: what the three signs mean. */
export function MonthLegend() {
  return (
    <ul className="legenda-mese" aria-label={it.legendLabel}>
      <li className="legenda-mese__voce">
        <Icon
          name="sparkle"
          className="griglia-mese__stellina legenda-mese__segno"
        />
        {it.legendOccasion}
      </li>
      <li className="legenda-mese__voce">
        <span
          className="legenda-mese__segno legenda-mese__segno--scuola"
          aria-hidden="true"
        />
        {it.legendNoSchool}
      </li>
      <li className="legenda-mese__voce">
        <span
          className="legenda-mese__segno legenda-mese__segno--stessa-ora"
          aria-hidden="true"
        />
        {it.legendSameTime}
      </li>
    </ul>
  );
}
