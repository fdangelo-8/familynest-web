"use client";

import { useState, type ReactNode } from "react";
import { t } from "../../lib/i18n";
import { Avatar } from "../ui/Avatar/Avatar";
import { ChoiceGroup } from "../ui/ChoiceGroup/ChoiceGroup";
import { Chip, ChipGroup } from "../ui/Chip/Chip";
import { RadioChips } from "./RadioChips";
import { DateField, TextField } from "../ui/Field/Field";
import { List, ListRow } from "../ui/List/List";
import { Sheet, SheetFooter } from "../ui/Sheet/Sheet";
import { Toggle } from "../ui/Toggle/Toggle";
import { WeekdayPicker } from "../ui/WeekdayPicker/WeekdayPicker";
import { isoWeekdayOf } from "../evento-modulo/model";
import {
  NOTES_MAX,
  PLACE_MAX,
  REMINDER_CHOICES,
  dayMonthPlain,
  type Draft,
  type EventVisibilityChoice,
  type RepeatKind,
  type Rider,
} from "./event-model";
import { it } from "./messages/it";
import { meFirst, type NestPerson } from "./people";

/** The sheets that open over «Nuovo impegno»: one value each, «Annulla» / «Fatto». */

const text = it.event;

type InnerProps = {
  draft: Draft;
  people: readonly NestPerson[];
  meId: string | null;
  /** The values chosen, when «Fatto» is tapped */
  onApply: (patch: Partial<Draft>) => void;
  /** After the exit animation, however the sheet was closed */
  onClose: () => void;
};

/** Shell of the inner sheets: X, title, foot with «Annulla» and «Fatto». */
function InnerSheet({
  title,
  onClose,
  onDone,
  testId,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Returns false when the choice is not valid: the sheet stays open */
  onDone: () => boolean;
  testId: string;
  children: ReactNode;
}) {
  const [closing, setClosing] = useState(false);
  return (
    <Sheet
      open
      title={title}
      closeRequested={closing}
      onClose={onClose}
      footer={
        <SheetFooter
          cancelLabel={text.cancel}
          onCancel={() => setClosing(true)}
          action={{
            label: text.done,
            onClick: () => {
              if (onDone()) setClosing(true);
            },
          }}
        />
      }
      data-testid={testId}
    >
      <div className="sottofoglio">{children}</div>
    </Sheet>
  );
}

const REPEAT_CHOICES: ReadonlyArray<{ kind: RepeatKind; label: string }> = [
  { kind: "none", label: text.repeatNone },
  { kind: "daily", label: text.repeatDaily },
  { kind: "weekly", label: text.repeatWeekly },
  { kind: "biweekly", label: text.repeatBiweekly },
  { kind: "monthly", label: text.repeatMonthly },
  { kind: "yearly", label: text.repeatYearly },
];

/** «Si ripete»: the six repeats, the days, and until when. */
export function RepeatSheet({ draft, onApply, onClose }: InnerProps) {
  const start = isoWeekdayOf(draft.day);
  const [repeat, setRepeat] = useState<RepeatKind>(draft.repeat);
  const [weekdays, setWeekdays] = useState<number[]>(
    draft.weekdays.length > 0 ? draft.weekdays : [start],
  );
  const [always, setAlways] = useState(draft.until === null);
  const [until, setUntil] = useState(draft.until ?? "");
  const [error, setError] = useState<string | undefined>(undefined);
  const days = repeat === "weekly" || repeat === "biweekly";

  return (
    <InnerSheet
      title={text.repeatTitle}
      onClose={onClose}
      testId="aggiungi-si-ripete"
      onDone={() => {
        if (
          repeat !== "none" &&
          !always &&
          (until === "" || until < draft.day)
        ) {
          setError(t(text.untilTooEarly, { day: dayMonthPlain(draft.day) }));
          return false;
        }
        onApply({
          repeat,
          weekdays: days ? weekdays : [],
          until: repeat === "none" || always ? null : until,
        });
        return true;
      }}
    >
      <div className="sottofoglio__gruppo">
        <RadioChips label={text.repeatTitle}>
          {REPEAT_CHOICES.map((choice) => (
            <Chip
              key={choice.kind}
              radio
              pressed={repeat === choice.kind}
              onClick={() => setRepeat(choice.kind)}
            >
              {choice.label}
            </Chip>
          ))}
        </RadioChips>
      </div>
      {days ? (
        <WeekdayPicker
          className="sottofoglio__gruppo"
          label={text.repeatDays}
          value={weekdays}
          onChange={(next) =>
            // The day of «Giorno» always stays chosen.
            setWeekdays(next.includes(start) ? next : [...next, start].sort())
          }
        />
      ) : null}
      {repeat !== "none" ? (
        <div className="sottofoglio__gruppo">
          <p className="sottofoglio__etichetta" aria-hidden="true">
            {text.repeatUntil}
          </p>
          <RadioChips label={text.repeatUntil}>
            <Chip radio pressed={always} onClick={() => setAlways(true)}>
              {text.untilAlways}
            </Chip>
            <Chip radio pressed={!always} onClick={() => setAlways(false)}>
              {text.untilDate}
            </Chip>
          </RadioChips>
          {always ? null : (
            <DateField
              label={text.untilDateLabel}
              value={until}
              error={error}
              onChange={(event) => {
                setUntil(event.target.value);
                setError(undefined);
              }}
            />
          )}
        </div>
      ) : null}
    </InnerSheet>
  );
}

/** «Dove»: one line of text. */
export function PlaceSheet({ draft, onApply, onClose }: InnerProps) {
  const [place, setPlace] = useState(draft.place);
  return (
    <InnerSheet
      title={text.placeTitle}
      onClose={onClose}
      testId="aggiungi-dove"
      onDone={() => {
        onApply({ place });
        return true;
      }}
    >
      <TextField
        label={text.placeLabel}
        value={place}
        maxLength={PLACE_MAX}
        onChange={(event) => setPlace(event.target.value)}
      />
    </InnerSheet>
  );
}

/** «Note»: free text. */
export function NotesSheet({ draft, onApply, onClose }: InnerProps) {
  const [notes, setNotes] = useState(draft.notes);
  return (
    <InnerSheet
      title={text.notesTitle}
      onClose={onClose}
      testId="aggiungi-note"
      onDone={() => {
        onApply({ notes });
        return true;
      }}
    >
      <TextField
        multiline
        label={text.notesLabel}
        value={notes}
        maxLength={NOTES_MAX}
        onChange={(event) => setNotes(event.target.value)}
      />
    </InnerSheet>
  );
}

function PersonChip({
  person,
  pressed,
  radio,
  onClick,
}: {
  person: NestPerson;
  pressed: boolean;
  radio?: boolean;
  onClick: () => void;
}) {
  return (
    <Chip
      person
      radio={radio}
      pressed={pressed}
      onClick={onClick}
      leading={
        <Avatar
          name={person.name}
          color={person.color}
          initials={person.initials}
          size="s"
          nameShown
        />
      }
    >
      {person.name}
    </Chip>
  );
}

/** One group of «Chi porta e chi riprende»: the adults, «Da decidere», or nobody. */
function RiderGroup({
  label,
  adults,
  value,
  onChange,
}: {
  label: string;
  adults: readonly NestPerson[];
  value: Rider;
  onChange: (next: Rider) => void;
}) {
  return (
    <div className="sottofoglio__gruppo">
      <p className="sottofoglio__etichetta" aria-hidden="true">
        {label}
      </p>
      <RadioChips label={label}>
        {adults.map((person) => (
          <PersonChip
            key={person.id}
            radio
            person={person}
            pressed={value.id === person.id}
            // A second tap takes the choice away: «Nessuno»
            onClick={() =>
              onChange(
                value.id === person.id
                  ? { id: null, undecided: false }
                  : { id: person.id, undecided: false },
              )
            }
          />
        ))}
        <Chip
          radio
          pressed={value.undecided}
          onClick={() =>
            onChange(
              value.undecided
                ? { id: null, undecided: false }
                : { id: null, undecided: true },
            )
          }
        >
          {text.undecided}
        </Chip>
      </RadioChips>
    </div>
  );
}

/** «Chi porta e chi riprende»: the adults of the Nest, and the reminder switch. */
export function RidesSheet({
  draft,
  people,
  meId,
  onApply,
  onClose,
}: InnerProps) {
  const adults = meFirst(
    people.filter((person) => person.kind === "adult"),
    meId,
  );
  const [escort, setEscort] = useState(draft.escort);
  const [pickup, setPickup] = useState(draft.pickup);
  const [remind, setRemind] = useState(draft.remindRides);
  return (
    <InnerSheet
      title={text.ridesTitle}
      onClose={onClose}
      testId="aggiungi-chi-porta"
      onDone={() => {
        onApply({ escort, pickup, remindRides: remind });
        return true;
      }}
    >
      <RiderGroup
        label={text.ridesTakesGroup}
        adults={adults}
        value={escort}
        onChange={setEscort}
      />
      <RiderGroup
        label={text.ridesPicksGroup}
        adults={adults}
        value={pickup}
        onChange={setPickup}
      />
      <List flush>
        <ListRow
          icon="bell"
          title={text.ridesRemind}
          text={text.ridesRemindHint}
          trailing={
            <Toggle
              aria-label={text.ridesRemind}
              checked={remind}
              onChange={setRemind}
            />
          }
        />
      </List>
      {draft.repeat !== "none" ? (
        <p className="sottofoglio__nota">{text.ridesUsual}</p>
      ) : null}
    </InnerSheet>
  );
}

/** «Avviso»: when the reminder comes, or none. */
export function ReminderSheet({ draft, onApply, onClose }: InnerProps) {
  const [reminder, setReminder] = useState<number | null>(draft.reminder);
  return (
    <InnerSheet
      title={text.reminderTitle}
      onClose={onClose}
      testId="aggiungi-avviso"
      onDone={() => {
        onApply({ reminder });
        return true;
      }}
    >
      <RadioChips label={text.reminderTitle}>
        {REMINDER_CHOICES.map((choice) => (
          <Chip
            key={choice.label}
            radio
            pressed={reminder === choice.minutes}
            onClick={() => setReminder(choice.minutes)}
          >
            {choice.label}
          </Chip>
        ))}
      </RadioChips>
    </InnerSheet>
  );
}

/** «Chi lo vede»: three cards, and the other adults for «Solo alcune persone». */
export function VisibilitySheet({
  draft,
  people,
  meId,
  onApply,
  onClose,
}: InnerProps) {
  const others = people.filter(
    (person) => person.kind === "adult" && person.id !== meId,
  );
  const [value, setValue] = useState<EventVisibilityChoice>(draft.visibility);
  const [viewers, setViewers] = useState<string[]>(draft.viewerIds);
  const [error, setError] = useState<string | undefined>(undefined);
  const options = [
    {
      value: "household",
      title: text.visibilityAll,
      line: text.visibilityAllHint,
      icon: "users" as const,
    },
    {
      value: "busy",
      title: text.visibilityBusy,
      line: text.visibilityBusyHint,
      icon: "lock" as const,
    },
    ...(others.length > 0
      ? [
          {
            value: "selected",
            title: text.visibilitySome,
            line: text.visibilitySomeHint,
            icon: "users-group" as const,
          },
        ]
      : []),
  ];
  return (
    <InnerSheet
      title={text.visibilityTitle}
      onClose={onClose}
      testId="aggiungi-chi-lo-vede"
      onDone={() => {
        if (value === "selected" && viewers.length === 0) {
          setError(text.peopleMissing);
          return false;
        }
        onApply({
          visibility: value,
          viewerIds: value === "selected" ? viewers : [],
        });
        return true;
      }}
    >
      <ChoiceGroup
        label={text.visibilityTitle}
        value={value}
        options={options}
        onChange={(next) => {
          setValue(next as EventVisibilityChoice);
          setError(undefined);
        }}
      />
      {value === "selected" ? (
        <div className="sottofoglio__gruppo">
          <p className="sottofoglio__etichetta" aria-hidden="true">
            {text.visibilitySomeWho}
          </p>
          <ChipGroup aria-label={text.visibilitySomeWho}>
            {others.map((person) => (
              <PersonChip
                key={person.id}
                person={person}
                pressed={viewers.includes(person.id)}
                onClick={() => {
                  setError(undefined);
                  setViewers((current) =>
                    current.includes(person.id)
                      ? current.filter((id) => id !== person.id)
                      : [...current, person.id],
                  );
                }}
              />
            ))}
          </ChipGroup>
          {error ? (
            <p className="campo__errore" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </InnerSheet>
  );
}
