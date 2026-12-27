"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { ItemView } from "@/components/settimana/WeekRows";
import { Alert } from "@/components/ui/Alert/Alert";
import { Icon } from "@/components/ui/Icon/Icon";
import { formatDayNumber, type CalendarDay } from "@/lib/datetime";
import { it as baseIt } from "@/lib/i18n/messages/it";
import { it } from "./messages/it";
import type { ChosenDayModel } from "./model";

/** A short fade when the chosen day changes (opacity only, also with reduced motion). */
function useDayFade(dayKey: string) {
  const ref = useRef<HTMLElement>(null);
  const shown = useRef(dayKey);
  useLayoutEffect(() => {
    if (shown.current === dayKey) return;
    shown.current = dayKey;
    const element = ref.current;
    if (!element) return;
    const style = getComputedStyle(element);
    // `--durata-rapida` is written in ms or in s, as the build leaves it.
    const value = style.getPropertyValue("--durata-rapida").trim();
    const duration = parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
    if (!(duration > 0)) return;
    element.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration,
      easing: style.getPropertyValue("--curva").trim() || "ease",
    });
  }, [dayKey]);
  return ref;
}

/**
 * The chosen day under the grid: its head with the «+», the notice of the day
 * without school, the occasions and the rows of the day of the week. Without
 * the data (a month that could not be read) there is only the title and «+».
 */
export function ChosenDay({
  day,
  inMonth,
  model,
}: {
  day: CalendarDay;
  inMonth: boolean;
  /** The day with its rows, once the month is read */
  model: ChosenDayModel | null;
}) {
  const ref = useDayFade(day.key);
  return (
    <section ref={ref} data-testid="giorno-scelto">
      <div className="testa-giornata">
        <div className="testa-giornata__testo">
          <h2 className="testa-giornata__titolo">
            {formatDayNumber(day.start, { withMonth: !inMonth })}
          </h2>
          {model ? <p className="testa-giornata__meta">{model.info}</p> : null}
        </div>
        <Link
          href={`/aggiungi?giorno=${day.key}`}
          className="btn-icona btn-icona--pieno"
          aria-label={baseIt.shell.newEvent}
        >
          <Icon name="plus" size="l" />
        </Link>
      </div>
      {model?.notice ? (
        <Alert variant="info" icon="graduation-cap" bordered>
          {model.notice}
        </Alert>
      ) : null}
      {model && model.occasions.length + model.items.length > 0 ? (
        <div className="giorno-settimana__righe">
          {model.occasions.map((occasion) => (
            <div
              key={occasion.key}
              className="riga-impegno riga-impegno--ricorrenza"
            >
              <span className="riga-impegno__icona">
                <Icon name="cake" size="l" />
              </span>
              <span className="riga-impegno__testo">
                <span className="riga-impegno__titolo">{occasion.title}</span>
                <span className="riga-impegno__seconda">{it.everyYear}</span>
              </span>
            </div>
          ))}
          {model.items.map((item) => (
            <ItemView key={item.key} item={item} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
