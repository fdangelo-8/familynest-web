"use client";

import { Avatar, type AvatarColor } from "../Avatar/Avatar";
import { Checkbox } from "../Checkbox/Checkbox";
import { cx } from "../cx";
import { Icon } from "../Icon/Icon";

export type CheckRowPerson = {
  name: string;
  color: AvatarColor;
  /** Two letters when someone shares the first one (`memberInitials`) */
  initials?: string;
};

export type CheckRowProps = {
  /** The round tick on the left */
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Required: «Segna come fatto: Pagare la mensa» / «Rimetti da fare: …» */
  checkLabel: string;
  title: string;
  /**
   * The title opens the edit (`button.riga-lista__titolo`, with the tap area
   * on the column of the text). Without it the title is plain text (a thing
   * not saved yet).
   */
  onOpen?: () => void;
  /** Accessible name of the title button («Modifica: Pagare la mensa») */
  openLabel?: string;
  /** Line under the title, parts divided by « · » */
  info?: string;
  /** `allerta`: the line is red and 600 (only for what is late) */
  infoTone?: "allerta";
  /** Text read after the title and not drawn («, tocca a Laura») */
  hiddenText?: string;
  /** The padlock before the circle («solo tu») */
  locked?: boolean;
  /** Circle of the person on the right (28 px); absent = no circle */
  person?: CheckRowPerson;
  /** Done: the title goes to 400 in the secondary colour */
  done?: boolean;
  /** Placed on the `li` and on the title button, for pages and tests */
  itemKey?: string;
  editId?: string;
  className?: string;
  "data-testid"?: string;
};

/**
 * Row with a tick (`.riga-lista--spunta`, Casa 2.0 #813): tick, text and, on
 * the right, the padlock and the circle of the person. Put it in a
 * `List flush`. The row is never one big button: tick and title are two
 * controls, the circle is decoration (the name is in `hiddenText`).
 */
export function CheckRow({
  checked,
  onCheckedChange,
  checkLabel,
  title,
  onOpen,
  openLabel,
  info,
  infoTone,
  hiddenText,
  locked,
  person,
  done,
  itemKey,
  editId,
  className,
  "data-testid": testId,
}: CheckRowProps) {
  return (
    <li
      className={cx(
        "riga-lista",
        "riga-lista--2",
        "riga-lista--spunta",
        onOpen && "riga-lista--modificabile",
        done && "riga-lista--fatto",
        className,
      )}
      data-item-key={itemKey}
      data-testid={testId}
    >
      <Checkbox
        variant="round"
        checked={checked}
        onChange={onCheckedChange}
        aria-label={checkLabel}
      />
      <span className="riga-lista__testo">
        {onOpen ? (
          <button
            type="button"
            className="riga-lista__titolo"
            data-edit-id={editId}
            aria-label={openLabel}
            onClick={onOpen}
          >
            {title}
            {hiddenText ? (
              <span className="visivamente-nascosto">{hiddenText}</span>
            ) : null}
          </button>
        ) : (
          <span className="riga-lista__titolo">
            {title}
            {hiddenText ? (
              <span className="visivamente-nascosto">{hiddenText}</span>
            ) : null}
          </span>
        )}
        {info ? (
          <span
            className={cx(
              "riga-lista__info",
              infoTone === "allerta" && "riga-lista__info--allerta",
            )}
          >
            {info}
          </span>
        ) : null}
      </span>
      {locked || person ? (
        <span className="riga-lista__coda">
          {locked ? (
            <span className="riga-lista__lucchetto" aria-hidden="true">
              <Icon name="lock" size="s" />
            </span>
          ) : null}
          {person ? (
            <Avatar
              name={person.name}
              color={person.color}
              initials={person.initials}
              size="pila"
              nameShown
            />
          ) : null}
        </span>
      ) : null}
    </li>
  );
}
