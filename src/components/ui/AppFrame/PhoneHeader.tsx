"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getBarConfig } from "@/lib/app-routes";
import { useInstalledApp } from "@/lib/use-installed-app";
import { cx } from "../cx";
import { Lens } from "../Lens/Lens";
import { BarActionSlot } from "./BarAction";
import {
  BackLink,
  BarIconLink,
  NotificationsLink,
  SearchLink,
} from "./IconLinks";
import { useNotificationCount } from "./NotificationCount";
import { useFramePathname } from "./useFramePathname";

/** Scroll after which the bar of the header on the scene appears (A1c). */
const SCENE_COLLAPSE_AFTER = 120;

function subscribeScroll(notify: () => void): () => void {
  window.addEventListener("scroll", notify, { passive: true });
  return () => window.removeEventListener("scroll", notify);
}

/**
 * Header of the phone (§4), drawn only with the phone shape (CSS). The shape
 * follows the route: a section (Oggi, Calendario, Casa, Spazi) has the lens or
 * the title and the bare «Cerca» and «Notifiche»; a detail has the arrow
 * «Indietro» and the page's own action. When the header of a section scrolls
 * out of the screen, a white bar of 56 px with the same controls stays on top
 * (`og1-03`); back at the top it goes away.
 *
 * In the installed app the header of Oggi stands on the scene (A1c, #1007):
 * the controls on white discs, and the bar after 120 px of scrolling. `scene`
 * is true when the page under it can draw the scene.
 */
export function PhoneHeader({
  pathname: given,
  scene = false,
}: {
  pathname?: string;
  scene?: boolean;
}) {
  const framePathname = useFramePathname();
  // `pathname` is for the gallery, which shows the header of a route.
  const pathname = given ?? framePathname;
  const config = getBarConfig(pathname);
  const { count } = useNotificationCount();
  // A ref read by an effect, not state set by a ref callback: that would be an
  // update while the frame hydrates.
  const header = useRef<HTMLElement | null>(null);
  const isSection = config.kind === "section";
  const [scrolledAway, setScrolledAway] = useState(false);

  useEffect(() => {
    const element = header.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      setScrolledAway(
        !entry.isIntersecting && entry.boundingClientRect.bottom <= 0,
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [isSection, pathname]);

  const installed = useInstalledApp();
  const onScene = scene && installed && pathname === "/oggi";
  const pastScene = useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY >= SCENE_COLLAPSE_AFTER,
    () => false,
  );

  if (config.kind === "none") return null;

  if (config.kind === "section") {
    const collapsed = onScene ? pastScene : scrolledAway;
    const title = config.title ? (
      config.titleIsHeading ? (
        <h1 className="testata__titolo">{config.title}</h1>
      ) : (
        <p className="testata__titolo">{config.title}</p>
      )
    ) : null;
    const controls = (
      <div className="testata__azioni">
        <SearchLink bare />
        <NotificationsLink bare newCount={count} />
      </div>
    );
    return (
      <>
        <header
          className={cx(
            "testata testata--sezione",
            !config.title && "testata--lente",
            onScene && "testata--scena",
          )}
          data-testid="testata"
          ref={header}
          inert={collapsed}
        >
          {/* DOM order is the order of Tab: title or lens, the lens of a
              titled section, then «Cerca» and «Notifiche» */}
          <div className="testata__sinistra">
            {title ?? (config.lens ? <Lens variant="barra" /> : null)}
          </div>
          {title && config.lens ? (
            <div className="testata__lente">
              <Lens variant="barra" />
            </div>
          ) : null}
          {controls}
        </header>
        {collapsed ? (
          <div
            className={cx(
              "testata-raccolta",
              !config.title && "testata-raccolta--lente",
              onScene && "testata-raccolta--scena",
            )}
            data-testid="testata-raccolta"
          >
            {config.title ? (
              <p className="testata-raccolta__titolo">{config.title}</p>
            ) : (
              <Lens variant="barra" />
            )}
            <div className="testata__azioni">
              <SearchLink bare />
              <NotificationsLink bare newCount={count} />
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <header className="testata testata--dettaglio" data-testid="testata">
      <BackLink fallback={config.fallback} />
      <div className="testata__centro">
        {config.title ? (
          config.titleIsHeading ? (
            <h1 className="testata__titolo-centro">{config.title}</h1>
          ) : (
            <p className="testata__titolo-centro">{config.title}</p>
          )
        ) : null}
      </div>
      {config.link ? <BarIconLink {...config.link} /> : <BarActionSlot />}
    </header>
  );
}
