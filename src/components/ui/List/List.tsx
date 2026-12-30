import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { it } from "@/lib/i18n/messages/it";
import { Avatar, type AvatarColor } from "../Avatar/Avatar";
import { Button } from "../Button/Button";
import { cx } from "../cx";
import { Icon, type IconName } from "../Icon/Icon";
import { Spinner } from "../Spinner/Spinner";
import { Tag } from "../Tag/Tag";
import { WaitingAnnouncement } from "./WaitingAnnouncement";

export type ListProps = {
  children: ReactNode;
  /** On a dark background (`.lista--notte`) */
  night?: boolean;
  /**
   * Flush list (`.lista--flush`, Components 2.0): no card, no shadow, a thin
   * line between the rows.
   */
  flush?: boolean;
  /** Accessible name of the list («Persone del Nest») */
  "aria-label"?: string;
  /** `id` of the visible text that names the list */
  "aria-labelledby"?: string;
  /**
   * `false`, with `flush`: no line between the rows (`.lista--senza-filo`,
   * A12 #545). Only for still rows that explain and are not touched.
   */
  lines?: boolean;
  /**
   * `<ol>` in place of `<ul>`, same classes and rows (#36): only for a real
   * sequence of steps. No visible number.
   */
  ordered?: boolean;
  className?: string;
  "data-testid"?: string;
};

/** `<ul class="lista">` (or `<ol>`). Put `ListRow` children inside. */
export function List({
  children,
  night,
  flush,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  lines = true,
  ordered,
  className,
  "data-testid": testId,
}: ListProps) {
  const Element = ordered ? "ol" : "ul";
  return (
    <Element
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      className={cx(
        "lista",
        night && "lista--notte",
        flush && "lista--flush",
        flush && !lines && "lista--senza-filo",
        className,
      )}
      data-testid={testId}
    >
      {children}
    </Element>
  );
}

type ListRowBase = {
  /** Free content. Not used when `title` is given. */
  children?: ReactNode;
  /** Adds modifiers such as `riga-lista--fatto` */
  modifier?: string;
  night?: boolean;
  className?: string;
  "data-testid"?: string;
  /**
   * Row 2.0: title (600 when the row leads somewhere, 400 when it stays
   * still) and, under it, `text` in the secondary colour.
   */
  /**
   * A node when a part of the title is highlighted (`mark.evidenzia`, #544).
   * The name of a link row comes from its content.
   */
  title?: ReactNode;
  /**
   * A row that is over (an event already finished, #544): title at 400 in the
   * secondary colour (`.riga-lista--finita`).
   */
  finished?: boolean;
  /** A node when a part of the line has its own colour (`.riga-lista__allerta`) */
  text?: ReactNode;
  /** `id` of the line under the title, for an `aria-describedby` that points at it */
  textId?: string;
  /**
   * The name of the link is only the title (A15 #548 §10): the line under the
   * title and the `tag` stay on screen but are hidden from the name
   * (`aria-hidden`); the line is the description of the link (`textId`).
   * Only with `href`. No `aria-label`: the name still comes from the content.
   */
  nameFromTitle?: boolean;
  /** The link replaces the current history entry instead of adding one. Only with `href`. */
  replace?: boolean;
  /**
   * Text only for screen readers, written straight after the title, with its
   * own comma (», prenotata»). Used with `nameFromTitle`.
   */
  titleSuffix?: string;
  /** `danger`: title and icon in the alert colour («Togli Laura dal Nest») */
  tone?: "danger";
  /** Current value on the right, before the arrow (quick choice) */
  value?: string;
  /**
   * Alert label between the text and the arrow («2 nuove», B5 #564):
   * `Tag variant="allerta"`. It drops under the text in a narrow row.
   */
  tag?: string;
  /**
   * Look of the label of `tag`: `allerta` (default, red on tint) or `quieta`
   * (grey, for a state that is not an alert: «Prenotato», R6 #865)
   */
  tagVariant?: "allerta" | "quieta";
  /**
   * The action of the row is running (button rows): `aria-busy` and a spinner
   * in place of the arrow. The caller ignores a second tap.
   */
  busy?: boolean;
  /**
   * The row is the chosen one of a list of choices that are pages («Sofia»
   * in the two columns of the wish lists, A15 #548, #1016): a quiet
   * background (`.riga-lista--corrente`). `true` and `"page"` give
   * `aria-current="page"` (the row leads to the open address); `"true"` gives
   * `aria-current="true"` (chosen, but not the open page, or the idea open in
   * the panel). Without `href`, or with `false`, nothing.
   */
  current?: boolean | "page" | "true";
};

/** The circle of a person on the left of a row (#618): 40 px, the initial in 700. */
export type ListRowAvatar = {
  name: string;
  color: AvatarColor;
  /** Two letters when someone shares the first one (`memberInitials`) */
  initials?: string;
  /** Photo of an animal: shown with the thread of its colour */
  photoSrc?: string;
};

/** The date column on the left of a row (R4, #865): short weekday over the day number. */
export type ListRowDate = {
  /** Short weekday in lower case («ven», `formatWeekdayShortLower`) */
  weekday: string;
  /** Day of the month («24») */
  day: string;
};

/**
 * What stands on the left: a bare icon of 24 px, the circle of a person or the
 * date column, never together.
 */
type ListRowLead =
  | { icon?: IconName; avatar?: undefined; date?: undefined }
  | { avatar: ListRowAvatar; icon?: undefined; date?: undefined }
  | { date: ListRowDate; icon?: undefined; avatar?: undefined };

export type ListRowProps = ListRowBase &
  ListRowLead &
  (
    | {
        /** Whole row is one link */
        href: string;
        /**
         * Called before the navigation, which it can stop with
         * `preventDefault()` (#544).
         */
        onClick?: (event: MouseEvent<HTMLElement>) => void;
        /** Thin arrow B at the end (the row leads somewhere) */
        arrow?: boolean;
        /** Circle with a plus in place of the icon */
        add?: boolean;
        /**
         * Still things before the arrow (`.riga-lista__coda`, A9 #542): a
         * lock, a circle, all `aria-hidden`. Never a control inside a link.
         */
        trailing?: ReactNode;
        waiting?: undefined;
        readyText?: undefined;
        saving?: undefined;
        onSelect?: undefined;
        selected?: undefined;
        selectControls?: undefined;
        selectDescribedBy?: undefined;
        selectInactive?: undefined;
      }
    | {
        href?: undefined;
        /** Whole row is one button */
        onClick: (event: MouseEvent<HTMLElement>) => void;
        arrow?: boolean;
        add?: boolean;
        /** Same as for a link row: still things only, never a control */
        trailing?: ReactNode;
        /**
         * «Manda di nuovo la mail» (A20, #888): the action cannot be asked yet.
         * `true` = waiting (`aria-disabled`, not `disabled`, so the focus
         * reaches it and the note is read; the title is 400 and the note,
         * `text`, is linked with `aria-describedby`; no hover, no arrow);
         * `false` = ready again (600, no note). Leave it out for any other
         * row. `textId` is required while waiting.
         */
        waiting?: boolean;
        /**
         * Said once, in a hidden `role="status"`, when the row goes from
         * waiting to ready («Puoi chiederla di nuovo.»). The countdown is
         * never read.
         */
        readyText?: string;
        saving?: undefined;
        onSelect?: undefined;
        selected?: undefined;
        selectControls?: undefined;
        selectDescribedBy?: undefined;
        selectInactive?: undefined;
      }
    | {
        href?: undefined;
        onClick?: undefined;
        arrow?: undefined;
        add?: undefined;
        waiting?: undefined;
        readyText?: undefined;
        /**
         * A control on the right, for example a `Toggle`. Only on a row that
         * stays still: never an interactive element inside another.
         */
        trailing?: ReactNode;
        /** The control of the row is writing: `aria-busy` on the row */
        saving?: boolean;
        /**
         * The row can be chosen (A12 #545, P4): icon and text become a button
         * of their own (`.riga-lista__scegli`), beside the control and never
         * around it. No background for the chosen row: the part it commands
         * says which one it is.
         */
        onSelect?: () => void;
        /** `aria-pressed` of that button */
        selected?: boolean;
        /** `id` of the part the choice changes (`aria-controls`) */
        selectControls?: string;
        /** `id` of a text that describes the button */
        selectDescribedBy?: string;
        /** Without connection: `aria-disabled`, the tap does nothing */
        selectInactive?: boolean;
      }
  );

/**
 * `<li class="riga-lista">`. With `href` or `onClick` the whole row is a single
 * `<a>` or `<button>`. A row that holds a control (checkbox, switch) must not
 * be clickable: never put an interactive element inside another.
 */
export function ListRow({
  children,
  href,
  onClick,
  modifier,
  night,
  className,
  title,
  text,
  textId,
  icon,
  avatar,
  date,
  tone,
  value,
  tag,
  tagVariant = "allerta",
  arrow,
  add,
  trailing,
  busy,
  current,
  nameFromTitle,
  replace,
  titleSuffix,
  finished,
  waiting,
  readyText,
  saving,
  onSelect,
  selected,
  selectControls,
  selectDescribedBy,
  selectInactive,
  "data-testid": testId,
}: ListRowProps) {
  const interactive = href !== undefined || onClick !== undefined;
  const nameOnlyTitle = nameFromTitle === true && href !== undefined;
  const resend = waiting !== undefined;
  const rowClasses = cx(
    "riga-lista",
    night && "riga-lista--notte",
    waiting && "riga-lista--attesa",
    title !== undefined && "riga-lista--2",
    title !== undefined && avatar && "riga-lista--avatar",
    title !== undefined && date && "riga-lista--data",
    tone === "danger" && "riga-lista--pericolo",
    finished && "riga-lista--finita",
    modifier,
    className,
  );

  const main =
    title !== undefined ? (
      <>
        {add ? (
          <span className="riga-lista__piu" aria-hidden="true">
            <Icon name="plus" size="s" />
          </span>
        ) : date ? (
          <span className="riga-lista__data">
            <span className="riga-lista__data-giorno">{date.weekday}</span>
            <span className="riga-lista__data-numero">{date.day}</span>
          </span>
        ) : avatar ? (
          <Avatar
            name={avatar.name}
            color={avatar.color}
            initials={avatar.initials}
            size="riga"
            photoSrc={avatar.photoSrc}
            ring
            nameShown
          />
        ) : resend && busy ? (
          <Spinner />
        ) : icon ? (
          <Icon name={icon} size="l" className="riga-lista__icona" />
        ) : null}
        <span className="riga-lista__testo">
          <span className="riga-lista__titolo">
            {title}
            {titleSuffix ? (
              <span className="riga-lista__titolo-nascosto">{titleSuffix}</span>
            ) : null}
          </span>
          {text ? (
            <span
              className="riga-lista__info"
              id={textId}
              aria-hidden={nameOnlyTitle ? true : undefined}
            >
              {text}
            </span>
          ) : null}
        </span>
      </>
    ) : null;

  const content =
    title !== undefined ? (
      <>
        {onSelect && !interactive ? (
          <button
            type="button"
            className="riga-lista__scegli"
            aria-pressed={selected === true}
            aria-controls={selectControls}
            aria-describedby={selectDescribedBy}
            aria-disabled={selectInactive || undefined}
            onClick={selectInactive ? undefined : onSelect}
          >
            {main}
          </button>
        ) : (
          main
        )}
        {value ? <span className="riga-lista__valore">{value}</span> : null}
        {tag ? (
          <span
            className="riga-lista__etichetta"
            aria-hidden={nameOnlyTitle ? true : undefined}
          >
            <Tag variant={tagVariant}>{tag}</Tag>
          </span>
        ) : null}
        {interactive && trailing ? (
          <span className="riga-lista__coda">{trailing}</span>
        ) : null}
        {busy && !resend ? (
          <Spinner />
        ) : interactive && arrow && !waiting ? (
          <Icon name="chevron-right" className="riga-lista__freccia" />
        ) : null}
        {!interactive ? trailing : null}
      </>
    ) : (
      children
    );

  if (href !== undefined) {
    return (
      <li>
        <Link
          href={href}
          replace={replace}
          onClick={onClick}
          className={cx(
            rowClasses,
            "riga-lista--cliccabile",
            current && "riga-lista--corrente",
          )}
          aria-current={
            current === "true" ? "true" : current ? "page" : undefined
          }
          aria-describedby={nameOnlyTitle && text ? textId : undefined}
          data-testid={testId}
        >
          {content}
        </Link>
      </li>
    );
  }

  if (onClick) {
    return (
      <li>
        <button
          type="button"
          className={cx(rowClasses, "riga-lista--cliccabile")}
          aria-busy={busy || undefined}
          aria-disabled={waiting || undefined}
          aria-describedby={waiting ? textId : undefined}
          onClick={
            busy || waiting ? (event) => event.preventDefault() : onClick
          }
          data-testid={testId}
        >
          {content}
        </button>
        {resend && readyText ? (
          <WaitingAnnouncement waiting={waiting} text={readyText} />
        ) : null}
      </li>
    );
  }

  return (
    <li
      className={rowClasses}
      aria-busy={saving || undefined}
      data-testid={testId}
    >
      {content}
    </li>
  );
}

/**
 * «Dato che si cambia» (`.riga-dato`): label on top, value below and a
 * «Modifica» (or «Cambia») link on the right. The accessible name of the link
 * is the written action followed by the label («Modifica Nome»), built as one
 * string: it starts with the visible text. Without `onEdit` or `editHref` the
 * row only shows the value; without `value` it shows only the label. The
 * single version used by A17 (#550) and A18 (#551): row 2.0, `.riga-dato--2`.
 *
 * R8 (#865): `help` is a line under the value (`.riga-dato__aiuto`), and
 * `action="open"` shows «Apri» on the right as a link to an address outside
 * the app (`openHref`, only `http` and `https`): `target="_blank"`, `rel`
 * without referrer and `openLabel` as the accessible name, which starts with
 * the visible word («Apri Esselunga, si apre in una nuova scheda»).
 */
export function ValueRow({
  label,
  value,
  help,
  action = "edit",
  leading,
  trailing,
  popup,
  note = false,
  onEdit,
  editHref,
  openHref,
  openLabel,
  className,
  "data-testid": testId,
}: {
  label: string;
  value?: string;
  /** Line under the value, in the secondary colour («Non si vede dal link.») */
  help?: string;
  /** Written action: «Modifica» (default), «Cambia» or «Apri» (outside link) */
  action?: "edit" | "change" | "open";
  /** Small element before the value (an `Avatar` size `s`) */
  leading?: ReactNode;
  /** Small element after the value (a lock of 16 px, `aria-hidden`) */
  trailing?: ReactNode;
  /** The action opens a sheet (`aria-haspopup="dialog"`) */
  popup?: boolean;
  /** A written note: line breaks kept (`.riga-dato__valore--nota`) */
  note?: boolean;
  className?: string;
  "data-testid"?: string;
} & (
  | {
      onEdit: () => void;
      editHref?: undefined;
      openHref?: undefined;
      openLabel?: undefined;
    }
  | {
      editHref: string;
      onEdit?: undefined;
      openHref?: undefined;
      openLabel?: undefined;
    }
  | {
      /** With `action="open"` */
      openHref: string;
      openLabel: string;
      onEdit?: undefined;
      editHref?: undefined;
    }
  | {
      onEdit?: undefined;
      editHref?: undefined;
      openHref?: undefined;
      openLabel?: undefined;
    }
)) {
  const word =
    action === "change" ? it.change : action === "open" ? it.open : it.edit;
  const name = `${word} ${label}`;
  const canOpen =
    action === "open" &&
    openHref !== undefined &&
    /^https?:\/\//i.test(openHref);
  return (
    <li
      className={cx("riga-dato riga-dato--2", className)}
      data-testid={testId}
    >
      <span className="riga-dato__testo">
        <span className="riga-dato__etichetta">{label}</span>
        {value !== undefined ? (
          <span
            className={cx(
              "riga-dato__valore",
              (leading !== undefined || trailing !== undefined) &&
                "riga-dato__valore--con-testa",
              note && "riga-dato__valore--nota",
            )}
          >
            {leading}
            <span className="riga-dato__valore-testo">{value}</span>
            {trailing}
          </span>
        ) : null}
        {help ? <span className="riga-dato__aiuto">{help}</span> : null}
      </span>
      {canOpen ? (
        <a
          className="btn-link"
          href={openHref}
          target="_blank"
          rel="noopener noreferrer nofollow"
          aria-label={openLabel}
        >
          <span className="btn__testo">{word}</span>
        </a>
      ) : action === "open" ? null : editHref !== undefined ? (
        <Button variant="link" href={editHref} aria-label={name}>
          {word}
        </Button>
      ) : onEdit ? (
        <Button
          variant="link"
          onClick={onEdit}
          aria-label={name}
          aria-haspopup={popup ? "dialog" : undefined}
        >
          {word}
        </Button>
      ) : null}
    </li>
  );
}
