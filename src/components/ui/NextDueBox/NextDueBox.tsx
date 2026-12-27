"use client";

import { useEffect, useId, useRef, useState, type Ref } from "react";
import { LAST_DEADLINE_DAY, lowerFieldDay } from "@/lib/deadline-recurrence";
import { isValidDayKey } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { Button } from "../Button/Button";
import { DateField } from "../Field/Field";

const text = it.deadlines;

/**
 * «La prossima: venerdì 18 dicembre» (`.riquadro-prossima`, A9 #542): the
 * proposed day, why it is that one and «Cambia data». The box owns the field,
 * its error and the focus; the page passes the day, the explanation and
 * `onChange`. Nothing is written here.
 */
export function NextDueBox({
  day,
  why,
  todayKey,
  onChange,
  onEditingChange,
  headingRef,
}: {
  /** Proposed day, `YYYY-MM-DD` */
  day: string;
  why: string;
  todayKey: string;
  /** A day chosen with «Cambia data», already checked */
  onChange: (day: string) => void;
  /** The field is open (the page holds its confirmation meanwhile) */
  onEditingChange: (editing: boolean) => void;
  /** The title (`tabIndex={-1}`), for the focus of the page */
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  const id = useId();
  const titleId = `${id}-titolo`;
  const fieldId = `${id}-giorno`;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(day);
  const [error, setError] = useState<string | undefined>(undefined);
  const [spoken, setSpoken] = useState("");
  const changeRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const title = t(text.nextTitle, { day: lowerFieldDay(day, todayKey) });

  // Into the field when it opens, back on «Cambia data» when it closes.
  useEffect(() => {
    if (editing) document.getElementById(fieldId)?.focus();
    else if (wasEditing.current) changeRef.current?.focus();
    wasEditing.current = editing;
  }, [editing, fieldId]);

  const toggle = (next: boolean) => {
    setEditing(next);
    onEditingChange(next);
  };

  const confirm = () => {
    const problem =
      isValidDayKey(draft) && draft > LAST_DEADLINE_DAY
        ? text.nextDayTooFar
        : !isValidDayKey(draft) || draft <= todayKey
          ? text.nextDayPast
          : undefined;
    setError(problem);
    if (problem) {
      document.getElementById(fieldId)?.focus();
      return;
    }
    onChange(draft);
    setSpoken(t(text.nextTitle, { day: lowerFieldDay(draft, todayKey) }));
    toggle(false);
  };

  return (
    <section
      className="riquadro-prossima"
      aria-labelledby={titleId}
      data-testid="riquadro-prossima"
    >
      <h2
        className="riquadro-prossima__titolo"
        id={titleId}
        tabIndex={-1}
        ref={headingRef}
      >
        {title}
      </h2>
      {editing ? (
        <div className="riquadro-prossima__modifica">
          <DateField
            id={fieldId}
            label={text.nextDay}
            value={draft}
            error={error}
            onChange={(event) => {
              setDraft(event.target.value);
              setError(undefined);
            }}
          />
          <div className="riquadro-prossima__azioni">
            <Button
              variant="link"
              onClick={() => {
                setError(undefined);
                toggle(false);
              }}
            >
              {it.cancel}
            </Button>
            <Button onClick={confirm}>{text.nextConfirm}</Button>
          </div>
        </div>
      ) : (
        <>
          <p className="riquadro-prossima__perche">{why}</p>
          <Button
            variant="link"
            className="riquadro-prossima__cambia"
            buttonRef={changeRef}
            onClick={() => {
              setDraft(day);
              setError(undefined);
              toggle(true);
            }}
          >
            {text.nextChange}
          </Button>
        </>
      )}
      <p className="visivamente-nascosto" aria-live="polite">
        {spoken}
      </p>
    </section>
  );
}
