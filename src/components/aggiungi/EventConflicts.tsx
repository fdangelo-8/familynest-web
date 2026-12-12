"use client";

import { useEffect, useRef } from "react";
import { t, toLower } from "../../lib/i18n";
import { AvatarStack } from "../ui/AvatarStack/AvatarStack";
import { Button } from "../ui/Button/Button";
import { Icon } from "../ui/Icon/Icon";
import { Sheet } from "../ui/Sheet/Sheet";
import type { ConflictCard } from "./event-model";
import { it } from "./messages/it";
import type { NestPerson } from "./people";

const text = it.event;

/**
 * The sheet that opens before saving when somebody is already busy
 * (`mn1-21`): one card for each overlapping occurrence, and two ways out.
 * Nothing is saved until «Salva lo stesso».
 */
export function ConflictSheet({
  title,
  eventTitle,
  ask,
  cards,
  people,
  onChangeTime,
  onSaveAnyway,
  onClose,
}: {
  title: string;
  /** The title of the event being saved: «Cambia l'orario del …» */
  eventTitle: string;
  ask: string;
  cards: readonly ConflictCard[];
  people: readonly NestPerson[];
  onChangeTime: () => void;
  onSaveAnyway: () => void;
  /** X, Esc or the veil: nothing is saved and nothing moves */
  onClose: () => void;
}) {
  const changeRef = useRef<HTMLButtonElement>(null);
  // The focus goes to «Cambia l'orario» once the sheet is drawn.
  useEffect(() => {
    const frame = requestAnimationFrame(() => changeRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const dots = (card: ConflictCard) =>
    card.memberIds
      .map((id) => people.find((person) => person.id === id))
      .concat(
        card.masked
          ? [people.find((person) => person.id === card.authorId)]
          : [],
      )
      .flatMap((person) =>
        person
          ? [
              {
                name: person.name,
                color: person.color,
                initials: person.initials,
              },
            ]
          : [],
      );

  return (
    <Sheet
      open
      title={title}
      titleAlign="start"
      onClose={onClose}
      footer={
        <div className="foglio__piede-riga foglio__piede-riga--centro">
          <Button
            variant="link"
            onClick={onSaveAnyway}
            data-testid="aggiungi-salva-lo-stesso"
          >
            {text.overlapSave}
          </Button>
        </div>
      }
      data-testid="aggiungi-sovrapposti"
    >
      <div className="nuovo-impegno">
        {cards.map((card) => (
          <div className="scheda-sovrapposta" key={card.key}>
            <div className="riga-impegno">
              <span className="riga-impegno__ora">{card.start}</span>
              <span className="riga-impegno__testo">
                <span className="riga-impegno__titolo">
                  {card.masked ? (
                    <>
                      {text.overlapMasked} <Icon name="lock" size="s" />
                    </>
                  ) : (
                    card.title
                  )}
                </span>
                <span className="riga-impegno__seconda">
                  {card.untilDay
                    ? t(text.overlapUntilDay, {
                        day: card.untilDay,
                        time: card.untilClock,
                      })
                    : t(text.overlapUntil, { time: card.untilClock })}
                </span>
              </span>
              <AvatarStack people={dots(card)} />
            </div>
          </div>
        ))}
        <p className="sovrapposti-frase">{ask}</p>
        <div className="sovrapposti-azioni">
          <Button
            variant="secondary"
            full
            buttonRef={changeRef}
            onClick={onChangeTime}
            data-testid="aggiungi-cambia-orario"
          >
            {eventTitle === ""
              ? text.overlapChange
              : t(text.overlapChangeOf, { title: toLower(eventTitle) })}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
