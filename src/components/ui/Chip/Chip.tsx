import type { ReactNode, Ref } from "react";
import { cx } from "../cx";
import { Icon, type IconName } from "../Icon/Icon";
import { ChipScroll } from "./ChipScroll";

export type ChipProps = {
  children: ReactNode;
  /** Pressed state. Several chips can be pressed together. Ignored with `action`. */
  pressed?: boolean;
  /**
   * Plain action button: looks like an unpressed chip and has no
   * `aria-pressed`. For a button whose name already says its state.
   */
  action?: boolean;
  /**
   * Single choice in a `ChipGroup` with `role="radiogroup"`: the chip is a
   * `role="radio"` with `aria-checked` (from `pressed`) and no `aria-pressed`.
   * Same look as a pressed chip. Ignored with `action`.
   */
  radio?: boolean;
  onClick?: () => void;
  /** Person chip (`.chip--persona`): put an `Avatar` as `leading` */
  person?: boolean;
  leading?: ReactNode;
  icon?: IconName;
  /** Optional count (`.chip__conteggio`) */
  count?: number;
  disabled?: boolean;
  /** Not a button, just a label with chip shape (`.chip--statico`) */
  static?: boolean;
  /**
   * Full accessible name, when the visible text is short («Lun» → «Lun,
   * lunedì»). It must start with the whole visible text.
   */
  "aria-label"?: string;
  /**
   * Roving tabindex of a `radiogroup`: `0` on the chosen radio, `-1` on the
   * others, so Tab reaches one radio and the arrows move the choice. Without
   * it nothing changes. Not used with `static`.
   */
  tabIndex?: 0 | -1;
  /** Ref of the `<button>` (not used with `static`), to move the focus to it */
  buttonRef?: Ref<HTMLButtonElement>;
  /** In a sheet: the focus starts on this chip (`data-autofocus`) */
  initialFocus?: boolean;
  className?: string;
  "data-testid"?: string;
};

export function Chip({
  children,
  pressed = false,
  action,
  radio,
  onClick,
  person,
  leading,
  icon,
  count,
  disabled,
  static: isStatic,
  "aria-label": ariaLabel,
  tabIndex,
  buttonRef,
  initialFocus,
  className,
  "data-testid": testId,
}: ChipProps) {
  const classes = cx(
    "chip",
    person && "chip--persona",
    isStatic && "chip--statico",
    className,
  );
  const content = (
    <>
      {leading}
      {icon ? <Icon name={icon} size="s" /> : null}
      {children}
      {count !== undefined ? (
        <span className="chip__conteggio">{count}</span>
      ) : null}
    </>
  );

  if (isStatic) {
    return (
      <span className={classes} data-testid={testId}>
        {content}
      </span>
    );
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className={classes}
      aria-label={ariaLabel}
      role={radio && !action ? "radio" : undefined}
      aria-checked={radio && !action ? pressed : undefined}
      aria-pressed={action || radio ? undefined : pressed}
      disabled={disabled}
      tabIndex={tabIndex}
      onClick={onClick}
      data-autofocus={initialFocus ? "" : undefined}
      data-testid={testId}
    >
      {content}
    </button>
  );
}

export type ChipGroupProps = {
  /** Accessible name of the group: this or `aria-labelledby` */
  "aria-label"?: string;
  /** `id` of the visible label of the group (`WeekdayPicker`) */
  "aria-labelledby"?: string;
  /** `id` of the hint or the error of the group */
  "aria-describedby"?: string;
  children: ReactNode;
  /** `radiogroup` for a single choice made of `Chip radio` (default `group`) */
  role?: "group" | "radiogroup";
  /**
   * Single line that scrolls sideways (`.gruppo-chip--scorre`). The last chip
   * fades while there is more on the right; the component does it by itself.
   */
  scroll?: boolean;
  className?: string;
  "data-testid"?: string;
};

export function ChipGroup({
  children,
  role = "group",
  scroll,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": labelledBy,
  "aria-describedby": describedBy,
  "data-testid": testId,
}: ChipGroupProps) {
  if (scroll) {
    return (
      <ChipScroll
        role={role}
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        className={className}
        data-testid={testId}
      >
        {children}
      </ChipScroll>
    );
  }
  return (
    <div
      role={role}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={cx("gruppo-chip", className)}
      data-testid={testId}
    >
      {children}
    </div>
  );
}
