"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { it } from "@/lib/i18n/messages/it";
import { firstInitial } from "@/lib/member-initials";
import { memberColorClass } from "@/lib/member-colors";
import type { AvatarColor } from "../Avatar/Avatar";
import { cx } from "../cx";
import { Icon } from "../Icon/Icon";
import { Skeleton } from "../Skeleton/Skeleton";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";

export type PickerPerson = {
  id: string;
  name: string;
  color: AvatarColor;
  /** Two letters when someone shares the first one (`memberInitials`) */
  initials?: string;
};

export type PersonPickerProps = {
  /** Accessible name of the group («Per chi») */
  label: string;
  people: readonly PickerPerson[];
  /** Ids of the chosen people. More than one can be chosen together. */
  value: readonly string[];
  /** New chosen ids, in the order of `people` */
  onChange: (ids: string[]) => void;
  /** Six skeleton circles instead of the people */
  loading?: boolean;
  /** Error text under the circles, with a sign and words */
  error?: string;
  /**
   * `small`: circles of 28 px (default `normal`, 36 px). `small-flat`: the same
   * without the ring on the chosen circle. The touch area stays 44 px.
   */
  size?: "normal" | "small" | "small-flat";
  /** `id` of a hint outside the picker, added to the description of the group */
  "aria-describedby"?: string;
  className?: string;
  "data-testid"?: string;
  /** In a sheet: the focus starts on the chosen (or first) voice */
  initialFocus?: boolean;
  /**
   * Only one choice (`role="radiogroup"`, `aria-checked`, arrows): `value`
   * has at most one id (A9 #542)
   */
  single?: boolean;
  /**
   * With `single`: a first pill without a circle («Tutta la casa»), chosen
   * when `value` is empty
   */
  leading?: string;
};

const SKELETON_COUNT = 6;

/**
 * «Per chi»: a line of circles (36 px, touch area 44) with the initial of each
 * person, animals included (`.scelta-persone`). Not chosen: soft colour with
 * the initial in ink; chosen: the person's colour with an ink ring. The line
 * wraps, it never scrolls. Each circle is a toggle named after the person.
 */
export function PersonPicker({
  label,
  people,
  value,
  onChange,
  loading,
  error,
  size = "normal",
  "aria-describedby": describedBy,
  className,
  "data-testid": testId,
  initialFocus,
  single = false,
  leading,
}: PersonPickerProps) {
  const id = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const errorId = error ? `${id}-errore` : undefined;
  const description =
    [describedBy, errorId].filter(Boolean).join(" ") || undefined;

  // The voices of a single choice, in the order shown: "" is the pill.
  const voices = [
    ...(single && leading !== undefined ? [""] : []),
    ...people.map((person) => person.id),
  ];
  const chosen = value[0] ?? "";
  const focusIndex = Math.max(0, voices.indexOf(chosen));

  function onArrow(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = (index + step + voices.length) % voices.length;
    const voice = voices[next]!;
    onChange(voice === "" ? [] : [voice]);
    refs.current[next]?.focus();
  }

  const singleProps = (voice: string) => {
    const index = voices.indexOf(voice);
    return {
      ref: (node: HTMLButtonElement | null) => {
        refs.current[index] = node;
      },
      role: "radio",
      "aria-checked": voice === chosen,
      tabIndex: index === focusIndex ? 0 : -1,
      "data-autofocus": initialFocus && index === focusIndex ? "" : undefined,
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) =>
        onArrow(event, index),
      onClick: () => onChange(voice === "" ? [] : [voice]),
    } as const;
  };

  function toggle(personId: string) {
    const next = new Set(value);
    if (next.has(personId)) next.delete(personId);
    else next.add(personId);
    onChange(people.filter((person) => next.has(person.id)).map((p) => p.id));
  }

  return (
    <div className="scelta-campo">
      <div
        role={single ? "radiogroup" : "group"}
        aria-label={label}
        aria-busy={loading ? true : undefined}
        aria-describedby={description}
        className={cx(
          "scelta-persone",
          (size === "small" || size === "small-flat") &&
            "scelta-persone--piccola",
          size === "small-flat" && "scelta-persone--piatta",
          className,
        )}
        data-testid={testId}
      >
        {loading ? (
          <>
            {Array.from({ length: SKELETON_COUNT }, (_, index) => (
              <Skeleton key={index} shape="cerchio" />
            ))}
            <VisuallyHidden>{it.loading}</VisuallyHidden>
          </>
        ) : (
          <>
            {single && leading !== undefined ? (
              <button
                type="button"
                className="scelta-persone__testo"
                {...singleProps("")}
              >
                {leading}
              </button>
            ) : null}
            {people.map((person, index) => (
              <button
                key={person.id}
                type="button"
                className={cx(
                  "scelta-persone__pallino",
                  memberColorClass(person.color),
                )}
                aria-pressed={
                  single ? undefined : value.includes(person.id)
                }
                aria-label={person.name}
                // The letters are drawn by CSS (`::after`, from this
                // attribute), not written in the button: the name is the
                // person's name and two letters («Mi») are not a piece of it
                // (axe label-content-name-mismatch).
                data-initials={
                  person.initials?.trim() || firstInitial(person.name)
                }
                data-autofocus={
                  !single && initialFocus && index === 0 ? "" : undefined
                }
                onClick={() => toggle(person.id)}
                {...(single ? singleProps(person.id) : undefined)}
              />
            ))}
          </>
        )}
      </div>
      {error ? (
        <p className="campo__errore" id={errorId}>
          <Icon name="triangle-alert" size="s" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
