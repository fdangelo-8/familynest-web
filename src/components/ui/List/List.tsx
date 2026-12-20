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
  className?: string;
  "data-testid"?: string;
};

/** `<ul class="lista">`. Put `ListRow` children inside. */
export function List({
  children,
  night,
  flush,
  className,
  "data-testid": testId,
}: ListProps) {
  return (
    <ul
      className={cx(
        "lista",
        night && "lista--notte",
        flush && "lista--flush",
        className,
      )}
      data-testid={testId}
    >
      {children}
    </ul>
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
  title?: string;
  text?: string;
  /** `id` of the line under the title, for an `aria-describedby` that points at it */
  textId?: string;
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
   * The action of the row is running (button rows): `aria-busy` and a spinner
   * in place of the arrow. The caller ignores a second tap.
   */
  busy?: boolean;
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

/** What stands on the left: a bare icon of 24 px, or the circle of a person, never both. */
type ListRowLead =
  | { icon?: IconName; avatar?: undefined }
  | { avatar: ListRowAvatar; icon?: undefined };

export type ListRowProps = ListRowBase &
  ListRowLead &
  (
    | {
        /** Whole row is one link */
        href: string;
        onClick?: undefined;
        /** Thin arrow B at the end (the row leads somewhere) */
        arrow?: boolean;
        /** Circle with a plus in place of the icon */
        add?: boolean;
        trailing?: undefined;
        waiting?: undefined;
        readyText?: undefined;
      }
    | {
        href?: undefined;
        /** Whole row is one button */
        onClick: (event: MouseEvent<HTMLElement>) => void;
        arrow?: boolean;
        add?: boolean;
        trailing?: undefined;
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
  tone,
  value,
  tag,
  arrow,
  add,
  trailing,
  busy,
  waiting,
  readyText,
  "data-testid": testId,
}: ListRowProps) {
  const interactive = href !== undefined || onClick !== undefined;
  const resend = waiting !== undefined;
  const rowClasses = cx(
    "riga-lista",
    night && "riga-lista--notte",
    waiting && "riga-lista--attesa",
    title !== undefined && "riga-lista--2",
    title !== undefined && avatar && "riga-lista--avatar",
    tone === "danger" && "riga-lista--pericolo",
    modifier,
    className,
  );

  const content =
    title !== undefined ? (
      <>
        {add ? (
          <span className="riga-lista__piu" aria-hidden="true">
            <Icon name="plus" size="s" />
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
          <span className="riga-lista__titolo">{title}</span>
          {text ? (
            <span className="riga-lista__info" id={textId}>
              {text}
            </span>
          ) : null}
        </span>
        {value ? <span className="riga-lista__valore">{value}</span> : null}
        {tag ? (
          <span className="riga-lista__etichetta">
            <Tag variant="allerta">{tag}</Tag>
          </span>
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
          className={cx(rowClasses, "riga-lista--cliccabile")}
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
    <li className={rowClasses} data-testid={testId}>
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
 */
export function ValueRow({
  label,
  value,
  action = "edit",
  leading,
  popup,
  onEdit,
  editHref,
  className,
  "data-testid": testId,
}: {
  label: string;
  value?: string;
  /** Written action: «Modifica» (default) or «Cambia» */
  action?: "edit" | "change";
  /** Small element before the value (an `Avatar` size `s`) */
  leading?: ReactNode;
  /** The action opens a sheet (`aria-haspopup="dialog"`) */
  popup?: boolean;
  className?: string;
  "data-testid"?: string;
} & (
  | { onEdit: () => void; editHref?: undefined }
  | { editHref: string; onEdit?: undefined }
  | { onEdit?: undefined; editHref?: undefined }
)) {
  const word = action === "change" ? it.change : it.edit;
  const name = `${word} ${label}`;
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
              leading !== undefined && "riga-dato__valore--con-testa",
            )}
          >
            {leading}
            <span className="riga-dato__valore-testo">{value}</span>
          </span>
        ) : null}
      </span>
      {editHref !== undefined ? (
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
