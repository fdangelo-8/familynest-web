"use client";

import Link from "next/link";
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { Avatar, type AvatarColor } from "../Avatar/Avatar";
import { Checkbox } from "../Checkbox/Checkbox";
import { cx } from "../cx";
import { Icon } from "../Icon/Icon";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";
import type { RowPresence } from "./useRowPresence";

export type CheckRowPerson = {
  name: string;
  color: AvatarColor;
  /** Two letters when someone shares the first one (`memberInitials`) */
  initials?: string;
};

/**
 * The title of the row. A node (highlighted words, #544) comes with
 * `titleText`, the plain text used for the accessible name.
 */
type CheckRowTitle =
  | { title: string; titleText?: undefined }
  | { title: ReactNode; titleText: string };

/**
 * What the title does: opens the edit (`onOpen`, a button), leads to a page
 * (`href`, a link), or nothing. Never both.
 */
type CheckRowAction =
  | {
      /**
       * The title opens the edit (`button.riga-lista__titolo`, with the tap
       * area on the column of the text). Without it and without `href` the
       * title is plain text (a thing not saved yet).
       */
      onOpen?: () => void;
      href?: undefined;
      onLinkClick?: undefined;
    }
  | {
      onOpen?: undefined;
      /** The title is a link (`a.riga-lista__titolo`), same tap area */
      href: string;
      onLinkClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
    };

export type CheckRowProps = CheckRowTitle & CheckRowAction & CheckRowBase;

type CheckRowBase = {
  /** The round tick on the left */
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Required: «Segna come fatto: Pagare la mensa» / «Rimetti da fare: …» */
  checkLabel: string;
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
  /**
   * Circles of the people on the right (28 px), side by side with a gap and
   * no overlap, in the order given; absent or empty = no circle. Decoration:
   * the names are in `hiddenText`.
   */
  people?: ReadonlyArray<CheckRowPerson>;
  /** Done: the title goes to 400 in the secondary colour */
  done?: boolean;
  /**
   * Fade out (`leaving`: the row is also inert) or fade in (`entering`), from
   * `useRowPresence`. `onPresenceEnd` is called when the fade has finished.
   */
  presence?: RowPresence;
  onPresenceEnd?: () => void;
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
  titleText,
  onOpen,
  href,
  onLinkClick,
  openLabel,
  info,
  infoTone,
  hiddenText,
  locked,
  people,
  done,
  presence,
  onPresenceEnd,
  itemKey,
  editId,
  className,
  "data-testid": testId,
}: CheckRowProps) {
  const rowRef = useRef<HTMLLIElement>(null);

  // A cancelled fade (an ancestor gets `display: none` half way) ends the
  // presence too, or the row would stay, inert. React has no
  // `onAnimationCancel`. The name is checked because going from one fade to
  // the other cancels the first one, which must not end the second.
  useEffect(() => {
    const row = rowRef.current;
    if (!row || !presence) return;
    const fade = presence === "leaving" ? "sparisce" : "appare";
    const onCancel = (event: AnimationEvent) => {
      if (event.target === row && event.animationName === fade) {
        onPresenceEnd?.();
      }
    };
    row.addEventListener("animationcancel", onCancel);
    return () => row.removeEventListener("animationcancel", onCancel);
  }, [presence, onPresenceEnd]);

  return (
    <li
      ref={rowRef}
      className={cx(
        "riga-lista",
        "riga-lista--2",
        "riga-lista--spunta",
        (onOpen || href !== undefined) && "riga-lista--modificabile",
        done && "riga-lista--fatto",
        presence === "leaving" && "riga-lista--esce",
        presence === "entering" && "riga-lista--torna",
        className,
      )}
      inert={presence === "leaving"}
      onAnimationEnd={(event) => {
        // The tick has its own animation inside the row: only the row counts.
        if (presence && event.target === event.currentTarget) {
          onPresenceEnd?.();
        }
      }}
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
        {href !== undefined ? (
          <Link
            href={href}
            className="riga-lista__titolo"
            aria-label={titleText}
            onClick={onLinkClick}
          >
            {title}
          </Link>
        ) : onOpen ? (
          <button
            type="button"
            className="riga-lista__titolo"
            data-edit-id={editId}
            aria-label={openLabel}
            onClick={onOpen}
          >
            {title}
          </button>
        ) : (
          <span className="riga-lista__titolo">{title}</span>
        )}
        {/* Outside the button: its aria-label would replace what is inside */}
        {hiddenText ? <VisuallyHidden>{hiddenText}</VisuallyHidden> : null}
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
      {locked || (people && people.length > 0) ? (
        <span className="riga-lista__coda">
          {locked ? (
            <span className="riga-lista__lucchetto" aria-hidden="true">
              <Icon name="lock" size="s" />
            </span>
          ) : null}
          {people?.map((person, index) => (
            <Avatar
              key={index}
              name={person.name}
              color={person.color}
              initials={person.initials}
              size="pila"
              nameShown
            />
          ))}
        </span>
      ) : null}
    </li>
  );
}
