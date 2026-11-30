import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { cx } from "@/components/ui/cx";
import { SectionSwitcher } from "@/components/ui/SegmentedControl/SectionSwitcher";
import { Skeleton } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { PersonFilter, type PersonFilterProps } from "./PersonFilter";

export type CasaSection = "spesa" | "da-fare" | "scadenze";

export type CasaColumnOffline = {
  /** The column has changes waiting for the connection */
  active: boolean;
  /** "Riprova" is running for this column */
  retrying?: boolean;
  /** Sends the queue of this column again */
  onRetry: () => void;
};

export type CasaColumn = {
  /** Offline state: the frame shows one alert for all the columns */
  offline?: CasaColumnOffline;
  /** Shown on the right of the column title (desktop), for example "4 aperti" */
  info?: string;
  /**
   * The column shows its own read error (with "Riprova"). When it goes away
   * and the focus was on "Riprova", the frame moves it to the column title.
   */
  failed?: boolean;
  /**
   * Selectors, inside this column, of the places that take the focus when the
   * offline alert goes away with the focus on "Riprova": the first one that
   * is on screen wins; without any, the column title.
   */
  focusTargets?: ReadonlyArray<string>;
  children: ReactNode;
};

type CasaFrameBaseProps = {
  nestName: string;
  /** The page that is open: it is the only column visible below 1024 px */
  current: CasaSection;
  /** Numbers in the mobile switcher; 0 or absent = no number */
  counts?: Partial<Record<CasaSection, number>>;
  /** Person filter: one state, rendered once per layout. Absent = no chips. */
  filter?: PersonFilterProps;
  /** The chips are not drawn on mobile (they stay in the desktop header) */
  hideFilterOnMobile?: boolean;
  /** Rendered after the columns, still inside `main` (live regions) */
  after?: ReactNode;
  /** The `main` of the page; the frame also reads it to move the focus */
  mainRef: RefObject<HTMLElement | null>;
};

export type CasaFrameProps = CasaFrameBaseProps &
  (
    | {
        /** The three columns, always all of them */
        columns: Record<CasaSection, CasaColumn>;
        loading?: false;
      }
    | {
        /** Shows the loading skeletons instead of the columns */
        loading: true;
        columns?: undefined;
      }
  );

const SECTIONS: ReadonlyArray<{
  key: CasaSection;
  title: string;
  href: string;
}> = [
  {
    key: "spesa",
    title: "Spesa",
    href: "/casa/spesa",
  },
  {
    key: "da-fare",
    title: "Da fare",
    href: "/casa/da-fare",
  },
  {
    key: "scadenze",
    title: "Scadenze",
    href: "/casa/scadenze",
  },
];

function Skeletons({ current }: { current: CasaSection }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <VisuallyHidden>Caricamento in corso</VisuallyHidden>
      <div className="casa-solo-mobile">
        {current === "scadenze" ? (
          <div className="gruppo-skeleton" aria-hidden="true">
            <Skeleton shape="grande" />
          </div>
        ) : (
          <>
            <div className="gruppo-skeleton" aria-hidden="true">
              <Skeleton shape="riga" />
            </div>
            <div className="gruppo-skeleton" aria-hidden="true">
              <Skeleton shape="testo-corto" />
              <Skeleton shape="grande" />
            </div>
          </>
        )}
      </div>
      <div className={cx("colonne", "colonne--tre", "casa-solo-desktop")}>
        {[0, 1, 2].map((column) => (
          <div key={column} className="gruppo-skeleton" aria-hidden="true">
            <Skeleton shape="riga" />
            <Skeleton shape="grande" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Frame shared by /casa/spesa, /casa/da-fare and /casa/scadenze: desktop
 * header (Nest name, "Casa", person filter), section switcher on mobile, one
 * offline alert, and the three columns. Below 1024 px only the column of the
 * current page is visible, without its head.
 */
export function CasaFrame({
  nestName,
  current,
  counts,
  columns,
  filter,
  hideFilterOnMobile = false,
  loading = false,
  after,
  mainRef,
}: CasaFrameProps) {
  // One alert for the page. On mobile it shows only if the column of the open
  // page is offline; on desktop if any column is.
  const offlineColumns = SECTIONS.map((section) => ({
    key: section.key,
    offline: columns?.[section.key]?.offline,
  })).filter((column) => column.offline?.active);
  const retrying = offlineColumns.some((column) => column.offline?.retrying);
  const offlineAlert =
    offlineColumns.length > 0 ? (
      <Alert
        variant="errore"
        icon="wifi-off"
        className={cx(
          !offlineColumns.some((column) => column.key === current) &&
            "casa-solo-desktop",
        )}
        action={
          <Button
            variant="link"
            loading={retrying}
            onClick={() =>
              offlineColumns.forEach((column) => column.offline?.onRetry())
            }
          >
            Riprova
          </Button>
        }
      >
        Sei offline: le cose che spunti partiranno appena torna la connessione.
      </Alert>
    ) : null;

  // Which alert has the focus: "offline" or "error:<column>". Cleared when the
  // focus leaves it for good (a click on something that cannot take the focus
  // sends it to the body without a `focusin`).
  const focusAlert = useRef<string | null>(null);
  useEffect(() => {
    const track = (event: FocusEvent) => {
      const alert =
        event.target instanceof Element
          ? event.target.closest(".avviso")
          : null;
      if (!alert) {
        focusAlert.current = null;
        return;
      }
      const column = alert.closest<HTMLElement>("[data-casa-column]");
      focusAlert.current = column
        ? `error:${column.dataset.casaColumn}`
        : "offline";
    };
    const leave = (event: FocusEvent) => {
      const target = event.target;
      if (event.relatedTarget !== null || !(target instanceof Element)) return;
      // An element that is removed from the page may also send a `focusout`:
      // only an element that is still there has lost the focus.
      queueMicrotask(() => {
        if (target.isConnected) focusAlert.current = null;
      });
    };
    document.addEventListener("focusin", track);
    document.addEventListener("focusout", leave);
    return () => {
      document.removeEventListener("focusin", track);
      document.removeEventListener("focusout", leave);
    };
  }, []);

  // What shows a "Riprova" now, to see which alert has just gone away.
  const offlineShown = offlineAlert !== null;
  const failedKeys = SECTIONS.filter(
    (section) => columns?.[section.key]?.failed,
  )
    .map((section) => section.key)
    .join(",");
  const currentTargets = columns?.[current]?.focusTargets?.join("|") ?? "";
  const before = useRef({ offline: false, failed: "" });
  useEffect(() => {
    // While the columns are not drawn nothing is compared.
    if (loading) return;
    const last = before.current;
    before.current = { offline: offlineShown, failed: failedKeys };
    const had = focusAlert.current;
    if (had === null) return;
    // The focus is moved only if the element that had it is gone.
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    const root = mainRef.current;
    if (!root) return;
    const visible = (selector: string, scope: Element) =>
      Array.from(scope.querySelectorAll<HTMLElement>(selector)).find(
        (element) => element.getClientRects().length > 0,
      );
    const column = (key: string) =>
      root.querySelector(`section[data-casa-column="${key}"]`);
    const stillFailed = failedKeys.split(",");
    const solved = last.failed
      .split(",")
      .find(
        (key) =>
          key !== "" && !stillFailed.includes(key) && had === `error:${key}`,
      );

    let target: HTMLElement | undefined;
    if (solved) {
      // The column error is gone: the focus goes to the title of the column.
      target = column(solved)?.querySelector<HTMLElement>("h2") ?? undefined;
      target?.setAttribute("tabindex", "-1");
    } else if (last.offline && !offlineShown && had === "offline") {
      // The offline alert is gone ("Riprova" with it): the focus goes to a
      // place of the open column. While any column is still offline the alert
      // stays, and so does the focus.
      const scope = column(current);
      if (scope) {
        for (const selector of currentTargets.split("|")) {
          if (selector === "") continue;
          target = visible(selector, scope);
          if (target) break;
        }
        if (!target) {
          target = scope.querySelector<HTMLElement>("h2") ?? undefined;
          target?.setAttribute("tabindex", "-1");
        }
      }
    }
    if (!target) return;
    focusAlert.current = null;
    target.focus();
  }, [offlineShown, failedKeys, currentTargets, current, loading, mainRef]);

  return (
    <main
      id="contenuto"
      tabIndex={-1}
      ref={mainRef}
      className="pagina pagina-desktop"
    >
      <div className="intestazione-desktop">
        {/* From 1024 px the title is the one of the top bar (C4 of the
            designer): the h1 stays for the name and the focus, unseen */}
        <div className="intestazione visivamente-nascosto">
          <p className="intestazione__sopra">{nestName}</p>
          <h1
            className="intestazione__titolo t-titolo-pagina"
            tabIndex={-1}
            data-focus="casa-title"
          >
            Casa
          </h1>
        </div>
        {filter ? <PersonFilter layout="desktop" {...filter} /> : null}
      </div>
      <div className="casa-solo-mobile contenitore-selettore">
        <SectionSwitcher
          aria-label="Sezione della casa"
          items={SECTIONS.map((section) => ({
            key: section.key,
            label: section.title,
            href: section.href,
            count: counts?.[section.key],
          }))}
          current={current}
        />
      </div>
      {offlineAlert}
      {filter && !loading && !hideFilterOnMobile ? (
        <PersonFilter layout="mobile" {...filter} />
      ) : null}
      {loading ? (
        <Skeletons current={current} />
      ) : (
        <div className="colonne colonne--tre">
          {SECTIONS.map((section) => {
            const column = columns?.[section.key];
            return (
              <section
                key={section.key}
                data-casa-column={section.key}
                className={cx(
                  "colonna",
                  section.key !== current && "casa-solo-desktop",
                )}
                aria-label={section.title}
              >
                <div className={cx("sezione__testa", "casa-testa-colonna")}>
                  <h2 className="sezione__titolo" tabIndex={-1}>
                    {section.title}
                  </h2>
                  {column?.info ? (
                    <span className="sezione__info">{column.info}</span>
                  ) : null}
                </div>
                {column?.children}
              </section>
            );
          })}
        </div>
      )}
      {after}
    </main>
  );
}
