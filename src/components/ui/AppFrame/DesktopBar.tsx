"use client";

import Link from "next/link";
import { getBarConfig, getDesktopBarConfig } from "@/lib/app-routes";
import { it } from "@/lib/i18n/messages/it";
import { Icon } from "../Icon/Icon";
import { useIsDesktop } from "../overlay";
import {
  BAR_SUBTITLE_ID,
  BarActionSlot,
  BarPrimaryAction,
  BarSecondaryAction,
  useBarSubtitle,
  useHasShortcutAction,
} from "./BarAction";
import { BackLink, BarIconLink, NotificationsLink } from "./IconLinks";
import { useNotificationCount } from "./notification-count-context";
import { useFramePathname } from "./useFramePathname";

/**
 * Bar at the top of the computer (§6), in the area of the content, 72 px
 * high: the arrow «Indietro» on detail routes, the title of the route, then on
 * the right the field «Cerca» (it opens the search of today), the bell and,
 * where the route has it, «Nuovo impegno». Drawn only with the computer shape
 * (CSS). The title is a `p`: the pages write their own h1.
 */
export function DesktopBar({
  pathname: given,
  desktopAction: givenAction,
}: {
  pathname?: string;
  /** For the gallery: shows the action of the page as the route would (R2, #862) */
  desktopAction?: boolean;
}) {
  const framePathname = useFramePathname();
  // `pathname` is for the gallery, which shows the bar of a route.
  const pathname = given ?? framePathname;
  const config = getDesktopBarConfig(pathname);
  const phone = getBarConfig(pathname);
  const { count } = useNotificationCount();
  // The line after the title exists only with the computer shape (#618).
  const computerShape = useIsDesktop();
  const subtitle = useBarSubtitle();
  // R3 (#862): the primary action with the key «N» takes the place of
  // «Nuovo impegno», even on a route that has it.
  const hasShortcutAction = useHasShortcutAction();
  const showSubtitle = computerShape && Boolean(config.title) && subtitle;

  const titleNode =
    config.title && phone.kind !== "none" && phone.titleIsHeading ? (
      <>
        {/* Where the h1 of the page is in the phone header (Casa, Notifiche)
            the page hides its own below 1024 px: the bar carries it there,
            and from 1024 px a `p` takes its place. */}
        <h1 className="barra-alto__titolo barra-alto__titolo--stretto">
          {config.title}
        </h1>
        {/* The h1 of the page says the same, unseen: no double reading */}
        <p
          className="barra-alto__titolo barra-alto__titolo--largo"
          aria-hidden="true"
        >
          {config.title}
        </p>
      </>
    ) : config.title ? (
      <p
        className="barra-alto__titolo"
        aria-hidden={config.titleHidden ? "true" : undefined}
      >
        {config.title}
      </p>
    ) : null;

  return (
    <div className="barra-alto" data-testid="barra-alto">
      {config.back ? <BackLink fallback={config.back} /> : null}
      {showSubtitle ? (
        <div className="barra-alto__testa">
          {titleNode}
          {"text" in subtitle ? (
            <p className="barra-alto__sotto" id={BAR_SUBTITLE_ID}>
              {subtitle.text}
            </p>
          ) : (
            <span
              className="barra-alto__sotto barra-alto__sotto--scheletro skeleton"
              aria-hidden="true"
              data-testid="barra-alto-sotto-scheletro"
            />
          )}
        </div>
      ) : (
        titleNode
      )}
      <div className="barra-alto__azioni">
        {/* R2 (#862): the action of the page, from 1024 px, before «Cerca».
            Between 900 and 1023 px it is the one of `azione-stretta`. */}
        {config.desktopAction || givenAction ? (
          <span className="barra-alto__azione-larga">
            <BarSecondaryAction />
          </span>
        ) : null}
        <Link
          href="/ricerca"
          className="campo-cerca-barra"
          aria-keyshortcuts={it.shell.keySearch}
        >
          <Icon name="search" />
          <span className="campo-cerca-barra__testo">{it.shell.search}</span>
          <kbd className="tasto tasto--accanto" aria-hidden="true">
            {it.shell.keySearch}
          </kbd>
        </Link>
        <NotificationsLink
          bare
          newCount={count}
          current={pathname === "/notifiche"}
        />
        {phone.kind === "detail" ? (
          // Between 900 and 1023 px the pages still draw their phone layout,
          // whose action lives in the bar (pin, «Modifica il profilo»,
          // «Aggiungi un'idea»). From 1024 px the page has its own button.
          <span className="barra-alto__azione-stretta">
            {phone.link ? <BarIconLink {...phone.link} /> : <BarActionSlot />}
          </span>
        ) : null}
        {/* «Invita una persona» (#797): the page asks for it with the computer shape */}
        <BarPrimaryAction />
        {config.newEvent && !hasShortcutAction ? (
          <Link
            href="/aggiungi"
            className="btn-primary btn--piccolo pulsante-barra"
            aria-keyshortcuts={it.shell.keyNew}
            data-azione-barra=""
          >
            <Icon name="plus" size="s" />
            {it.shell.newEvent}
            <kbd className="tasto tasto--accanto" aria-hidden="true">
              {it.shell.keyNew}
            </kbd>
          </Link>
        ) : null}
      </div>
    </div>
  );
}
