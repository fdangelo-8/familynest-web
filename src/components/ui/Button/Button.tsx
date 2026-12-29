import Link from "next/link";
import type { MouseEvent, ReactNode, Ref } from "react";
import { BrandMark, type BrandMarkName } from "../BrandMark/BrandMark";
import { cx } from "../cx";
import { Icon, type IconName } from "../Icon/Icon";
import { Spinner } from "../Spinner/Spinner";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "quieto"
  | "chiaro"
  | "tenue"
  | "tratteggiato"
  | "link"
  | "link-secondario"
  | "pericolo"
  | "pericolo-pieno";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  quieto: "btn-quieto",
  chiaro: "btn-chiaro",
  tenue: "btn-tenue",
  tratteggiato: "btn-tratteggiato",
  link: "btn-link",
  "link-secondario": "btn-link btn-link--secondario",
  pericolo: "btn-pericolo",
  "pericolo-pieno": "btn-pericolo-pieno",
};

export type ButtonProps = {
  variant?: ButtonVariant;
  /** Full width (`.btn--pieno`) */
  full?: boolean;
  /** Smaller button (`.btn--piccolo`) */
  small?: boolean;
  /**
   * On the brand night background (`.btn--su-notte`, only inside
   * `.tema-notte`): `primary` becomes light, `secondary` a thin light outline.
   * Other variants are unchanged.
   */
  onNight?: boolean;
  /** Primary button with the arrow box on the right (`.btn-primary--freccia`) */
  arrow?: boolean;
  /** Icon of the arrow box with `arrow` (default `arrow-right`) */
  arrowIcon?: IconName;
  /** Optional icon on the left */
  icon?: IconName;
  /**
   * Mark of a sign-in provider on the left (A20 #888): file of the app, 20 px,
   * decorative. Used by the secondary buttons «Continua con Apple» and
   * «Continua con Google»; takes the place of `icon`.
   */
  brandMark?: BrandMarkName;
  loading?: boolean;
  disabled?: boolean;
  /** Inactive but still focusable and announced (`aria-disabled`), e.g. while another action runs */
  inactive?: boolean;
  /** With `href` the button is a link */
  href?: string;
  /** `false` when opening `href` changes something (a route that deletes a cookie) */
  prefetch?: false;
  type?: "button" | "submit";
  /** `id` of a form the button submits, when it sits outside that form */
  form?: string;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  className?: string;
  /**
   * `id` of the text the button belongs to: when the visible name repeats
   * («Fatto», «Apri» on every row), the row's text explains it.
   */
  "aria-describedby"?: string;
  /**
   * Accessible name when the same visible word repeats («Modifica»): it must
   * start with the visible text («Modifica Nome»).
   */
  "aria-label"?: string;
  /** The button opens a dialog or a sheet (`aria-haspopup`) */
  "aria-haspopup"?: "dialog" | "menu" | true;
  /** Two-state button (`aria-pressed`), e.g. «Avvisami». Undefined = plain button */
  pressed?: boolean;
  /** Ref of the `<button>` (not used with `href`), to move the focus back to it */
  buttonRef?: Ref<HTMLButtonElement>;
  /** In a sheet or a dialog: the focus starts here (`data-autofocus`) */
  initialFocus?: boolean;
  /**
   * On a computer the key «N» presses this button (`data-tasto-nuovo`); the
   * value is its name in the list of «?» (A9 #542, as S7 of Casa)
   */
  newKeyLabel?: string;
  children: ReactNode;
  "data-testid"?: string;
};

export function Button({
  variant = "primary",
  full,
  small,
  onNight,
  arrow,
  arrowIcon = "arrow-right",
  icon,
  brandMark,
  loading = false,
  disabled = false,
  inactive: inactiveProp = false,
  href,
  prefetch,
  type = "button",
  form,
  onClick,
  className,
  "aria-describedby": describedBy,
  "aria-label": ariaLabel,
  "aria-haspopup": hasPopup,
  pressed,
  buttonRef,
  initialFocus,
  newKeyLabel,
  children,
  "data-testid": testId,
}: ButtonProps) {
  const inactive = disabled || loading || inactiveProp;
  const classes = cx(
    VARIANT_CLASS[variant],
    full && "btn--pieno",
    small && "btn--piccolo",
    onNight &&
      (variant === "primary" || variant === "secondary") &&
      "btn--su-notte",
    arrow && "btn-primary--freccia",
    brandMark === "apple" && "btn--marchio",
    loading && "is-caricamento",
    className,
  );

  const content = (
    <>
      {loading && !arrow ? (
        <Spinner />
      ) : brandMark ? (
        <BrandMark name={brandMark} />
      ) : icon ? (
        <Icon name={icon} />
      ) : null}
      <span className="btn__testo">{children}</span>
      {arrow ? (
        <span className="btn__icona-box">
          {loading ? <Spinner /> : <Icon name={arrowIcon} />}
        </span>
      ) : null}
    </>
  );

  const handleClick = (event: MouseEvent<HTMLElement>) => {
    if (inactive) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  if (href !== undefined) {
    return (
      <Link
        href={href}
        prefetch={prefetch}
        className={classes}
        aria-busy={loading || undefined}
        aria-disabled={inactive || undefined}
        aria-describedby={describedBy}
        aria-label={ariaLabel}
        aria-haspopup={hasPopup}
        aria-pressed={pressed}
        tabIndex={disabled ? -1 : undefined}
        onClick={handleClick}
        data-autofocus={initialFocus ? "" : undefined}
        data-testid={testId}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      ref={buttonRef}
      type={type}
      form={form}
      className={classes}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-disabled={loading || inactiveProp || undefined}
      aria-describedby={describedBy}
      aria-label={ariaLabel}
      aria-haspopup={hasPopup}
      aria-pressed={pressed}
      onClick={handleClick}
      data-autofocus={initialFocus ? "" : undefined}
      data-tasto-nuovo={newKeyLabel}
      data-testid={testId}
    >
      {content}
    </button>
  );
}
