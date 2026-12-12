"use client";

import { useState } from "react";
import { formatFieldDay } from "../../lib/datetime";
import { t } from "../../lib/i18n";
import { Button } from "../ui/Button/Button";
import { Chip } from "../ui/Chip/Chip";
import { RadioChips } from "./RadioChips";
import { DateField, FieldGroup, TextField, TimeField } from "../ui/Field/Field";
import { PersonPicker } from "../ui/PersonPicker/PersonPicker";
import { Tag } from "../ui/Tag/Tag";
import {
  TITLE_MAX,
  clockOf,
  everyoneText,
  minutesOf,
  shiftedEnd,
  type DeducedField,
  type Draft,
  type DraftErrors,
  type PhraseReading,
} from "./event-model";
import { it } from "./messages/it";
import { meFirst, type NestPerson } from "./people";

const text = it.event;

/**
 * «Controlla e aggiungi» (`mn1-25`): what was understood from the phrase, one
 * row each. What the phrase did not say is put in with the label «Da
 * verificare» and a sentence; touching the row confirms it.
 */
export function EventCheckStep({
  idPrefix,
  draft,
  reading,
  unverified,
  people,
  meId,
  todayKey,
  errors,
  onChange,
  onChangeDay,
  onConfirm,
}: {
  idPrefix: string;
  draft: Draft;
  reading: PhraseReading;
  /** The fields still to check */
  unverified: readonly DeducedField[];
  people: readonly NestPerson[];
  meId: string | null;
  todayKey: string;
  errors: DraftErrors;
  onChange: (patch: Partial<Draft>) => void;
  /** «Giorno» changed: the series moves with it */
  onChangeDay: (day: string) => void;
  onConfirm: (field: DeducedField) => void;
}) {
  const [editTitle, setEditTitle] = useState(false);
  const [editDay, setEditDay] = useState(false);
  const [editTime, setEditTime] = useState(false);
  const pending = (field: DeducedField) => unverified.includes(field);
  const dayNote = `${idPrefix}-giorno-perche`;
  const timeNote = `${idPrefix}-ora-perche`;
  const whoNote = `${idPrefix}-chi-perche`;
  // The label «Da verificare» and its sentence are the description of the group
  const dayTag = `${idPrefix}-giorno-da-verificare`;
  const timeTag = `${idPrefix}-ora-da-verificare`;
  const whoTag = `${idPrefix}-chi-da-verificare`;

  const timeText = draft.allDay ? text.allDay : `${draft.from}–${draft.to}`;
  const startMinutes = minutesOf(draft.from);

  function chooseOption(option: string) {
    onChange({
      allDay: false,
      from: option,
      to: shiftedEnd(draft.from, draft.to, option),
    });
    onConfirm("time");
  }

  return (
    <div className="nuovo-impegno" data-testid="aggiungi-controlla">
      {/* «Dato che si cambia»: the label above the value, «Cambia» on the right */}
      <div className="riga-dato riga-dato--a-filo">
        {editTitle ? (
          <div className="riga-dato__testo">
            <TextField
              id={`${idPrefix}-titolo`}
              label={text.checkWhat}
              value={draft.title}
              maxLength={TITLE_MAX}
              error={errors.title}
              onChange={(event) => onChange({ title: event.target.value })}
            />
          </div>
        ) : (
          <>
            <span className="riga-dato__testo">
              <span className="riga-dato__etichetta">{text.checkWhat}</span>
              <span
                className="riga-dato__valore"
                id={`${idPrefix}-titolo-valore`}
              >
                {draft.title}
              </span>
            </span>
            <Button
              variant="link"
              aria-describedby={`${idPrefix}-titolo-valore`}
              onClick={() => setEditTitle(true)}
            >
              {text.change}
            </Button>
          </>
        )}
      </div>

      <div className="riga-dato riga-dato--a-filo">
        {editDay ? (
          <div className="riga-dato__testo">
            <DateField
              id={`${idPrefix}-giorno`}
              label={text.dayLabel}
              value={draft.day}
              onChange={(event) => onChangeDay(event.target.value)}
            />
          </div>
        ) : (
          <>
            <span className="riga-dato__testo">
              <span className="riga-dato__etichetta">{text.checkWhen}</span>
              <span className="riga-dato__valore">
                {formatFieldDay(draft.day, todayKey)}
              </span>
              {pending("day") ? (
                <span id={dayTag}>
                  <Tag variant="allerta" small>
                    {text.checkVerify}
                  </Tag>
                </span>
              ) : null}
              {pending("day") ? (
                <span className="riga-dedotta__perche" id={dayNote}>
                  {text.checkDayGuess}
                </span>
              ) : null}
            </span>
            <Button
              variant="link"
              aria-describedby={
                pending("day") ? `${dayTag} ${dayNote}` : undefined
              }
              onClick={() => {
                setEditDay(true);
                onConfirm("day");
              }}
            >
              {text.change}
            </Button>
          </>
        )}
      </div>

      <div className="riga-dedotta">
        <span className="riga-dedotta__etichetta">{text.checkTime}</span>
        <div className="riga-dedotta__corpo">
          <div className="riga-dedotta__testa">
            <span
              className="riga-dedotta__valore"
              id={`${idPrefix}-ora-valore`}
            >
              {timeText}
            </span>
            {pending("time") ? (
              <span id={timeTag}>
                <Tag variant="allerta" small>
                  {text.checkVerify}
                </Tag>
              </span>
            ) : null}
            {pending("time") ? null : (
              <Button
                variant="link"
                aria-describedby={`${idPrefix}-ora-valore`}
                onClick={() => {
                  setEditTime(true);
                  onChange({ allDay: false });
                }}
                data-testid="aggiungi-cambia-ora"
              >
                {text.change}
              </Button>
            )}
          </div>
          {pending("time") ? (
            <>
              <p className="riga-dedotta__perche" id={timeNote}>
                {reading.band
                  ? t(text.checkTimeBand, {
                      word: reading.band.word,
                      time: reading.options[1] ?? draft.from,
                    })
                  : text.checkTimeAllDay}
              </p>
              <RadioChips
                label={text.checkTime}
                describedBy={`${timeTag} ${timeNote}`}
              >
                {reading.options.length > 0 ? (
                  reading.options.map((option) => (
                    <Chip
                      key={option}
                      radio
                      pressed={!draft.allDay && draft.from === option}
                      onClick={() => chooseOption(option)}
                    >
                      {option}
                    </Chip>
                  ))
                ) : (
                  <Chip
                    radio
                    pressed={draft.allDay}
                    onClick={() => {
                      onChange({ allDay: true });
                      onConfirm("time");
                    }}
                  >
                    {text.allDay}
                  </Chip>
                )}
                <Chip
                  action
                  onClick={() => {
                    setEditTime(true);
                    onChange({
                      allDay: false,
                      from: Number.isNaN(startMinutes)
                        ? clockOf(9 * 60)
                        : draft.from,
                    });
                    onConfirm("time");
                  }}
                  data-testid="aggiungi-altra-ora"
                >
                  {text.checkOtherTime}
                </Chip>
              </RadioChips>
            </>
          ) : null}
          {editTime && !draft.allDay ? (
            <FieldGroup columns>
              <TimeField
                id={`${idPrefix}-dalle`}
                label={text.fromLabel}
                value={draft.from}
                onChange={(event) =>
                  onChange({
                    from: event.target.value,
                    to: shiftedEnd(draft.from, draft.to, event.target.value),
                  })
                }
              />
              <TimeField
                id={`${idPrefix}-alle`}
                label={text.toLabel}
                value={draft.to}
                error={errors.time}
                onChange={(event) => onChange({ to: event.target.value })}
              />
            </FieldGroup>
          ) : null}
          {!editTime && errors.time ? (
            <p className="campo__errore" role="alert">
              {errors.time}
            </p>
          ) : null}
        </div>
      </div>

      <div className="riga-dedotta">
        <span className="riga-dedotta__etichetta">{text.checkWho}</span>
        <div className="riga-dedotta__corpo">
          {pending("members") ? (
            <div className="riga-dedotta__testa">
              <span id={whoTag}>
                <Tag variant="allerta" small>
                  {text.checkVerify}
                </Tag>
              </span>
            </div>
          ) : null}
          {pending("members") ? (
            <p className="riga-dedotta__perche" id={whoNote}>
              {t(text.checkWhoGuess, {
                count: everyoneText(reading.everyoneCount),
              })}
            </p>
          ) : null}
          <PersonPicker
            label={text.checkWho}
            size="small-flat"
            aria-describedby={
              pending("members") ? `${whoTag} ${whoNote}` : undefined
            }
            people={meFirst(people, meId)}
            value={draft.memberIds}
            error={errors.people}
            data-testid="aggiungi-controlla-per-chi"
            onChange={(ids) => {
              onChange({ memberIds: ids });
              onConfirm("members");
            }}
          />
        </div>
      </div>
    </div>
  );
}
