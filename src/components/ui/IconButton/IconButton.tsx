import type { MouseEvent, Ref } from "react";
import { cx } from "../cx";
import { Icon, type IconName } from "../Icon/Icon";

export type IconButtonProps = {
  icon: IconName;
  /** Required: the button has no visible text */
  "aria-label": string;
  /** Square 52 px on paper background (`.btn-icona--carta`) */
  paper?: boolean;
  /** Small 32 px, touch area stays 44 px (`.btn-icona--piccolo`) */
  small?: boolean;
  /** Shows the red dot (`.btn-icona__punto`) */
  dot?: boolean;
  disabled?: boolean;
  /** Inactive but still focusable and announced (e.g. while saving): no change of look */
  "aria-disabled"?: boolean;
  /** Toggle state, for example a pinned item */
  pressed?: boolean;
  /**
   * The button opens and closes a part of the page (`aria-expanded`). Only
   * with `icon="plus"` (and `.btn-icona--pieno`) the sign turns by 45 degrees
   * into a cross when open; with reduced motion it is swapped for a cross,
   * without movement (Casa 2.0 #813, S6). With any other icon only the
   * attribute changes and one icon is drawn. The name does not change.
   */
  expanded?: boolean;
  /** `id` of the part that `expanded` opens (`aria-controls`) */
  controls?: string;
  /** `id`s of the text that describes the button (a title, a notice) */
  "aria-describedby"?: string;
  /** The button opens a dialog or a sheet (`aria-haspopup`) */
  "aria-haspopup"?: "dialog" | "menu" | true;
  /** Ref of the `<button>`, to move the focus to it */
  buttonRef?: Ref<HTMLButtonElement>;
  type?: "button" | "submit";
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  "data-testid"?: string;
};

export function IconButton({
  icon,
  paper,
  small,
  dot,
  disabled,
  pressed,
  expanded,
  controls,
  type = "button",
  onClick,
  className,
  "aria-label": ariaLabel,
  "aria-disabled": ariaDisabled,
  "aria-haspopup": hasPopup,
  "aria-describedby": describedBy,
  buttonRef,
  "data-testid": testId,
}: IconButtonProps) {
  const turns = expanded !== undefined && icon === "plus";
  return (
    <button
      ref={buttonRef}
      type={type}
      className={cx(
        "btn-icona",
        paper && "btn-icona--carta",
        small && "btn-icona--piccolo",
        className,
      )}
      aria-label={ariaLabel}
      disabled={disabled}
      aria-disabled={ariaDisabled || undefined}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-haspopup={hasPopup}
      aria-describedby={describedBy}
      onClick={onClick}
      data-testid={testId}
    >
      <Icon name={icon} className={turns ? "icona--apri" : undefined} />
      {turns ? <Icon name="x" className="icona--chiudi" /> : null}
      {dot ? <span className="btn-icona__punto" aria-hidden="true" /> : null}
    </button>
  );
}
