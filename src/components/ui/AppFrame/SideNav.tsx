"use client";

import Link from "next/link";
import {
  NAV_ITEMS,
  getActiveNavItem,
  getNavAriaCurrent,
  hasAppRoute,
  PROFILE_HREF,
} from "@/lib/app-routes";
import { useShellLayout } from "@/lib/breakpoints";
import { brandText, yourNest } from "@/lib/brand";
import { it } from "@/lib/i18n/messages/it";
import { Avatar } from "../Avatar/Avatar";
import { Brand } from "../Brand/Brand";
import { Icon, type IconName } from "../Icon/Icon";
import { Lens, useLens } from "../Lens/Lens";
import { Tooltip } from "../Tooltip/Tooltip";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";
import { cx } from "../cx";
import { useNest } from "./NestProvider";
import { useNewsState } from "./news-state-context";
import { useShell } from "./Shell";
import { useFramePathname } from "./useFramePathname";

/** The shortcuts of «Di casa»: Ricette and Animali only when their route exists (§5). */
const HOME_SHORTCUTS: ReadonlyArray<{
  href: string;
  label: string;
  icon: IconName;
}> = [
  {
    href: "/casa/spesa",
    label: it.shell.shopping,
    icon: "shopping-basket",
  },
  { href: "/ricette", label: it.shell.recipes, icon: "utensils" },
  { href: "/animali", label: it.shell.animals, icon: "paw-print" },
];

/**
 * The lens as one box, in the narrow bar (§3 of the designer's answers): with
 * «Io» the circle of the person with the initial, with «Nest» the icon of two
 * people. A click goes to the other choice. The name comes from the content,
 * not from an `aria-label`: the initial is in `aria-hidden` (the avatar with
 * `nameShown`) and the hidden text is the name, so axe has no label to
 * compare with the visible letter.
 */
function LensBox() {
  const { me } = useNest();
  const [lens, setLens] = useLens();
  const next = lens === "io" ? "nest" : "io";
  const label = lens === "io" ? it.shell.lensMe : brandText(it.shell.lensNest);
  return (
    <Tooltip label={label}>
      <button
        type="button"
        className="voce-barra voce-barra--lente"
        onClick={() => setLens(next)}
      >
        {lens === "io" && me ? (
          <Avatar name={me.name} color={me.color} nameShown />
        ) : (
          <Icon name="users" />
        )}
        <VisuallyHidden>{label}</VisuallyHidden>
      </button>
    </Tooltip>
  );
}

/**
 * The sidebar of the computer (§5): full (248 px) from 1280 px, icons only
 * (72 px) from 900 to 1279 px and with a panel open. Drawn only with the
 * computer shape (CSS). The names of the entries stay in the links, visually
 * clipped in the narrow bar, so the accessible name is always the full one.
 * «Chiedi a Nest» is not drawn until B15 (#386) is merged (`ASSISTANT_AVAILABLE`).
 */
export function SideNav({
  spacesNews: givenNews,
  pathname: given,
}: {
  /** For the gallery; in the app the state of the news decides (B5 #564) */
  spacesNews?: boolean;
  /** For the gallery, which shows the bar on a route */
  pathname?: string;
}) {
  const framePathname = useFramePathname();
  const pathname = given ?? framePathname;
  const { me } = useNest();
  const news = useNewsState();
  const spacesNews = givenNews ?? (news !== null && news.newCount > 0);
  // The names are written in the bar when it is full: no balloon then.
  const layout = useShellLayout();
  const shell = useShell();
  const full = layout === "intera" && !shell?.panelOpen;
  const active = getActiveNavItem(pathname, "desktop");
  const homeShortcuts = HOME_SHORTCUTS.filter((entry) =>
    hasAppRoute(entry.href),
  );

  return (
    <div className="barra-laterale" data-testid="barra-laterale">
      {/* The mark is not a link and takes no focus (§5): the sign alone in the
          narrow bar, the sign and the words in the full one (CSS) */}
      <div className="barra-laterale__marchio">
        <Brand mark="barra" />
      </div>

      <div className="barra-laterale__lente">
        <Lens variant="barra" />
      </div>
      <div className="barra-laterale__lente-icone">
        <LensBox />
      </div>

      <nav className="barra-laterale__voci" aria-label={it.shell.mainNav}>
        {NAV_ITEMS.map((item) => {
          const news = item.id === "spazi" && spacesNews;
          return (
            <Tooltip key={item.id} label={item.label} suppressed={full}>
              <Link
                href={item.href}
                className={cx("voce-barra", active === item.id && "is-attiva")}
                aria-current={getNavAriaCurrent(pathname, "desktop", item.id)}
                aria-keyshortcuts={it.shell[item.shortcut]}
                aria-label={news ? it.shell.spacesNews : undefined}
              >
                <span className="voce-barra__icona">
                  <Icon name={item.icon} />
                  {news ? (
                    <span className="voce-barra__punto" aria-hidden="true" />
                  ) : null}
                </span>
                <span className="voce-barra__etichetta">{item.label}</span>
              </Link>
            </Tooltip>
          );
        })}
      </nav>

      {/* «Di casa» only in the full bar (C3 of the designer): the icon bar has
          no shortcuts, Spesa is reached from the entry Casa and with the key A */}
      {full ? (
        <>
          <p className="barra-laterale__titoletto">{it.shell.groupHome}</p>
          <nav className="barra-laterale__voci" aria-label={it.shell.homeNav}>
            {homeShortcuts.map((entry) => (
              <Tooltip key={entry.href} label={entry.label} suppressed={full}>
                <Link href={entry.href} className="voce-barra">
                  <span className="voce-barra__icona">
                    <Icon name={entry.icon} />
                  </span>
                  <span className="voce-barra__etichetta">{entry.label}</span>
                </Link>
              </Tooltip>
            ))}
          </nav>
        </>
      ) : null}

      <div className="barra-laterale__fondo">
        <Tooltip label={me ? me.name : yourNest()} suppressed={full}>
          <Link
            href={PROFILE_HREF}
            className="barra-laterale__profilo"
            aria-current={getNavAriaCurrent(pathname, "desktop", "profilo")}
          >
            {/* No `aria-label`: the name is «<name>, Il tuo Nest», read from
                the content. The initial of the circle is in `aria-hidden` and
                the comma is hidden text (§3 of the designer's answers) */}
            {me ? <Avatar name={me.name} color={me.color} nameShown /> : null}
            <span className="barra-laterale__profilo-testi">
              {me ? (
                <span className="barra-laterale__profilo-nome">
                  {me.name}
                  <VisuallyHidden>,</VisuallyHidden>
                </span>
              ) : null}{" "}
              <span className="barra-laterale__profilo-sotto">
                {yourNest()}
              </span>
            </span>
          </Link>
        </Tooltip>
      </div>
    </div>
  );
}
