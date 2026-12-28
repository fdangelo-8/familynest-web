"use client";

import type { ReactNode } from "react";
import { AccessScene, type AccessPhrase } from "../AccessFrame/AccessFrame";
import { Alert } from "../Alert/Alert";
import { Brand } from "../Brand/Brand";
import { Button } from "../Button/Button";
import { cx } from "../cx";
import { Icon, type IconName } from "../Icon/Icon";

/** The main action of a system page: a link (`href`) or a button (`onClick`). */
export type SystemPageAction = {
  label: string;
  href?: string;
  onClick?: () => void;
  /** The request is running: spinner, same text, no second tap */
  loading?: boolean;
  /** Visible but inactive (`aria-disabled`, the focus stays): «Richiesta mandata» */
  inactive?: boolean;
  type?: "button" | "submit";
  form?: string;
};

/** The second action: always a link, underlined, under the main action. */
export type SystemPageLink = {
  label: string;
  href: string;
  /** `false` when the address changes something just by being asked for */
  prefetch?: false;
};

export type SystemPageProps = {
  /** Small line before the title (a `p`, not a heading) */
  eyebrow?: string;
  /** The only `h1` of the page */
  title: string;
  text: ReactNode;
  /** Small note under the text (the hour of the error, when it is on) */
  note?: string;
  primary?: SystemPageAction;
  secondary?: SystemPageLink;
  /** Error of the last request: `Alert` with `role="alert"` under the main action */
  alert?: string;
  /** Hidden sentence in a live region: the answer to the main action («Richiesta mandata…») */
  status?: string;
  /**
   * The mark above the group (default yes). No in the 404 inside the frame of
   * the app, where the bars already say where you are (decision D-A23-2).
   */
  brand?: boolean;
  /**
   * Two halves from 900 px wide and 600 px high (boards 06 and 12, expired
   * link): the scene of the access pages with this phrase on the left, the
   * group centred on the right, a clock (or `icon`) in place of the eyebrow.
   * Below that size the page is the same as without it.
   */
  halves?: {
    phrase: AccessPhrase;
    /** Icon in place of the eyebrow (default `clock`): `users` for «Sei già in un altro Nest» */
    icon?: IconName;
    /** Second action on the left of the group (default centred) */
    secondaryStart?: boolean;
  };
  className?: string;
  "data-testid"?: string;
};

/**
 * Page of the system (`.pagina-sistema`, A23 #556): 404, error, maintenance
 * and expired link, and «Senza rete». Mark in the corner, then a group that
 * always starts at the same height (242 px at 390 wide), whatever the text:
 * eyebrow, title, text, main action and a link. Renders the `main` (`id`
 * `contenuto`, focusable by code) and holds no state: the page decides.
 * A client component, like `Button` (whose link handles the click): a server
 * page passes it only plain data, the action with `onClick` comes from a
 * client page.
 */
export function SystemPage({
  eyebrow,
  title,
  text,
  note,
  primary,
  secondary,
  alert,
  status,
  brand = true,
  halves,
  className,
  "data-testid": testId,
}: SystemPageProps) {
  const page = (
    <main
      id="contenuto"
      tabIndex={-1}
      className={cx(
        "pagina-sistema",
        !brand && "pagina-sistema--cornice",
        halves && "pagina-sistema--meta",
        halves?.secondaryStart && "pagina-sistema--inizio",
        className,
      )}
      data-testid={testId}
    >
      {brand ? (
        <div className="pagina-sistema__marchio">
          <Brand mark="barra" />
        </div>
      ) : null}
      <div className="pagina-sistema__gruppo">
        {halves ? (
          <Icon
            name={halves.icon ?? "clock"}
            className="pagina-sistema__icona"
          />
        ) : null}
        {eyebrow ? <p className="pagina-sistema__sopra">{eyebrow}</p> : null}
        <h1 className="pagina-sistema__titolo">{title}</h1>
        <p className="pagina-sistema__testo">{text}</p>
        {note ? <p className="pagina-sistema__nota">{note}</p> : null}
        {primary || secondary ? (
          <div className="pagina-sistema__azioni">
            {primary ? (
              <Button
                full
                href={primary.href}
                onClick={primary.onClick}
                loading={primary.loading}
                inactive={primary.inactive}
                type={primary.type}
                form={primary.form}
              >
                {primary.label}
              </Button>
            ) : null}
            {alert ? (
              <div className="pagina-sistema__avviso">
                <Alert variant="errore">{alert}</Alert>
              </div>
            ) : null}
            {secondary ? (
              <Button
                variant="link"
                href={secondary.href}
                prefetch={secondary.prefetch}
                className="pagina-sistema__seconda"
              >
                {secondary.label}
              </Button>
            ) : null}
          </div>
        ) : null}
        {/* Always in the page, so the screen reader hears the change */}
        <p className="visivamente-nascosto" role="status">
          {status}
        </p>
      </div>
    </main>
  );

  if (!halves) return page;
  return (
    <div className="accesso-cornice">
      <AccessScene phrase={halves.phrase} />
      {page}
    </div>
  );
}
