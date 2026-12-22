"use client";

import { ItemView } from "@/components/settimana/WeekRows";
import type { DayModel } from "@/components/settimana/model";
import { formatDayNumber, type CalendarDay } from "@/lib/datetime";

/**
 * The chosen day under the grid: the head and its rows, the same of the day
 * of the week (`buildWeek`). The head of the day with the «+», the line of
 * information and the rows of the occasions and of the days without school
 * come with the second part of A6 (#539).
 */
export function ChosenDay({
  day,
  inMonth,
  model,
}: {
  day: CalendarDay;
  inMonth: boolean;
  /** The day with its rows, once the month is read */
  model: DayModel | null;
}) {
  return (
    <section className="sezione" data-testid="giorno-scelto">
      <div className="sezione__testa">
        <h2 className="sezione__titolo">
          {formatDayNumber(day.start, { withMonth: !inMonth })}
        </h2>
        {model ? <span className="sezione__info">{model.info}</span> : null}
      </div>
      {model && model.items.length > 0 ? (
        <div className="giorno-settimana__righe">
          {model.items.map((item) => (
            <ItemView key={item.key} item={item} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
