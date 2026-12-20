"use client";

import Link from "next/link";
import { it } from "@/lib/i18n/messages/it";
import { Checkbox } from "../Checkbox/Checkbox";
import { cx } from "../cx";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";

export type ConsentLink = { label: string; href: string };

export type ConsentItem = {
  /** Stable key; also the base of the `id`s of the box, the title and the note */
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Title of the tick, the `label` of the box */
  title: string;
  /** Line under the title («Facoltativo. Al massimo una al mese…») */
  note?: string;
  /**
   * Links under the title («Informativa» · «Termini»). They stay OUTSIDE the
   * `label` and open in a new tab: touching one never changes the tick.
   */
  links?: ReadonlyArray<ConsentLink>;
  disabled?: boolean;
};

export type ConsentGroupProps = {
  items: ReadonlyArray<ConsentItem>;
  /**
   * Hidden legend of the group. Without it the group is a plain `div` (one
   * row alone, like «Questo telefono non è solo mio»).
   */
  legend?: string;
  className?: string;
  "data-testid"?: string;
};

/**
 * Round ticks with a title, a note and links (A20 #888, `.consensi`): a
 * `fieldset` with a hidden «Consensi» legend (`legend` default), rows 24 px
 * apart. The box is `Checkbox variant="round"`; the title is its `label`; the
 * note is its description; the links sit under the title, outside the label.
 */
export function ConsentGroup({
  items,
  legend,
  className,
  "data-testid": testId,
}: ConsentGroupProps) {
  const rows = items.map((item) => {
    const titleId = `${item.id}-titolo`;
    const noteId = item.note ? `${item.id}-nota` : undefined;
    return (
      <div className="consenso" key={item.id}>
        <Checkbox
          variant="round"
          id={item.id}
          checked={item.checked}
          onChange={item.onChange}
          disabled={item.disabled}
          aria-label={item.title}
          aria-describedby={noteId}
          className="consenso__casella"
        />
        <div className="consenso__testo">
          <label className="consenso__titolo" htmlFor={item.id} id={titleId}>
            {item.title}
          </label>
          {item.note ? (
            <p className="consenso__nota" id={noteId}>
              {item.note}
            </p>
          ) : null}
          {item.links && item.links.length > 0 ? (
            <p className="consenso__link">
              {item.links.map((link, index) => (
                <span key={link.href}>
                  {index > 0 ? (
                    <span className="consenso__punto" aria-hidden="true">
                      {" · "}
                    </span>
                  ) : null}
                  <Link
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {link.label}
                  </Link>
                </span>
              ))}
            </p>
          ) : null}
        </div>
      </div>
    );
  });

  if (legend === undefined) {
    return (
      <div
        className={cx("consensi", className)}
        role="group"
        data-testid={testId}
      >
        {rows}
      </div>
    );
  }
  return (
    <fieldset className={cx("consensi", className)} data-testid={testId}>
      <legend>
        <VisuallyHidden>{legend || it.accesso.consentsLegend}</VisuallyHidden>
      </legend>
      {rows}
    </fieldset>
  );
}
