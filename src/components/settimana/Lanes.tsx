"use client";

import { Avatar } from "@/components/ui/Avatar/Avatar";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon/Icon";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import {
  formatWeekdayShortLower,
  formatLongDay,
  startOfDay,
  type CalendarDay,
} from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { memberColorClass } from "@/lib/member-colors";
import { it } from "./messages/it";
import { BANDS, type Lane } from "./model";

/**
 * The week as lanes (#537, §3): one row for each person of the filter and, in
 * the last row, «Liberi insieme»; seven days, three bands each (morning,
 * afternoon, evening). A table: the days are buttons that choose the day
 * shown below, the people are the headers of the rows, and each cell says its
 * bands in words (the bars are only for the eyes).
 */
export function Lanes({
  days,
  lanes,
  tableCaption,
  selectedKey,
  onSelect,
}: {
  days: readonly CalendarDay[];
  lanes: readonly Lane[];
  /** Hidden caption of the table: `Chi è preso, settimana dal 7 al 13 giugno` */
  tableCaption: string;
  selectedKey: string;
  onSelect: (dayKey: string) => void;
}) {
  return (
    <div className="corsie" data-testid="corsie">
      <table className="corsie__tabella">
        <caption className="visivamente-nascosto">{tableCaption}</caption>
        <thead>
          <tr>
            <th scope="col" className="corsie__angolo">
              <VisuallyHidden>{it.lanesPersonColumn}</VisuallyHidden>
            </th>
            {days.map((day) => {
              const chosen = day.key === selectedKey;
              const short = formatWeekdayShortLower(day.key);
              const number = Number(day.key.slice(8, 10));
              return (
                <th
                  key={day.key}
                  scope="col"
                  className={cx("corsie__giorno", chosen && "is-scelto")}
                >
                  <button
                    type="button"
                    className="corsie__giorno-pulsante"
                    aria-pressed={chosen}
                    aria-label={t(it.lanesDayName, {
                      short,
                      number,
                      long: formatLongDay(startOfDay(day.key), {
                        capitalized: false,
                      }),
                    })}
                    onClick={() => onSelect(day.key)}
                  >
                    <span className="corsie__giorno-nome">{short}</span>{" "}
                    <span className="corsie__giorno-numero">{number}</span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {lanes.map((lane) => (
            <tr
              key={lane.kind === "person" ? lane.person.id : "insieme"}
              className={cx(
                "corsie__riga",
                lane.kind === "person"
                  ? memberColorClass(lane.person.color)
                  : "corsie__riga--insieme",
              )}
            >
              <th scope="row" className="corsie__persona">
                {lane.kind === "person" ? (
                  <>
                    <Avatar
                      name={lane.person.name}
                      color={lane.person.color}
                      initials={lane.person.initials}
                      size="m"
                      nameShown
                    />
                    <VisuallyHidden>{lane.person.name}</VisuallyHidden>
                  </>
                ) : (
                  <>
                    <Icon name="heart" size="l" />
                    <VisuallyHidden>{it.together}</VisuallyHidden>
                  </>
                )}
              </th>
              {lane.cells.map((cell, index) => {
                const day = days[index];
                return (
                  <td
                    key={day?.key ?? index}
                    className={cx(
                      "corsie__cella",
                      day?.key === selectedKey && "is-scelto",
                    )}
                  >
                    <span className="corsie__barre" aria-hidden="true">
                      {BANDS.map((band, bandIndex) => (
                        <span
                          key={band.id}
                          className={cx(
                            "corsie__barra",
                            cell.filled[bandIndex] && "is-piena",
                          )}
                        />
                      ))}
                    </span>
                    <VisuallyHidden>{cell.text}</VisuallyHidden>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="corsie__didascalia">{it.lanesCaption}</p>
    </div>
  );
}
