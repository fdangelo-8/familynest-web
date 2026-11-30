"use client";

import { cx } from "@/components/ui/cx";
import type { DayModel } from "./model";
import { ItemView } from "./WeekRows";

/**
 * One day of the week list (#537, §2.2): its name and its line («oggi, resta
 * 1 impegno»), then its rows. A past day with events is closed in one line
 * and the name is a button that opens and closes it on the spot; a past day
 * without events is just the line. Today and the days to come are open.
 */
export function DaySection({
  model,
  open,
  alwaysOpen = false,
  onToggle,
}: {
  model: DayModel;
  /** A past day that the person opened */
  open: boolean;
  /** The day of the lanes: open even when it is past, no button */
  alwaysOpen?: boolean;
  onToggle: (dayKey: string) => void;
}) {
  const closedByChoice = model.closed && !alwaysOpen;
  const showRows = !closedByChoice || open;
  const bodyId = `giorno-righe-${model.key}`;
  const heading = (
    <>
      <span className="giorno-settimana__nome">{model.heading}</span>{" "}
      <span className="giorno-settimana__info">{model.info}</span>
    </>
  );
  return (
    <section
      className={cx(
        "giorno-settimana",
        model.isToday && "giorno-settimana--oggi",
      )}
      data-testid={`giorno-${model.key}`}
    >
      <h2
        className="giorno-settimana__testa"
        id={`giorno-${model.key}`}
        tabIndex={-1}
      >
        {model.expandable && closedByChoice ? (
          <button
            type="button"
            className="giorno-settimana__apri"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => onToggle(model.key)}
          >
            {heading}
          </button>
        ) : (
          heading
        )}
      </h2>
      {showRows && model.items.length > 0 ? (
        <div className="giorno-settimana__righe" id={bodyId}>
          {model.items.map((item) => (
            <ItemView key={item.key} item={item} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
