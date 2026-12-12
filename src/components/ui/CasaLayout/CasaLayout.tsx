import Link from "next/link";
import type { ReactNode } from "react";
import { it } from "@/lib/i18n/messages/it";
import { Alert } from "../Alert/Alert";
import { cx } from "../cx";
import { Icon, type IconName } from "../Icon/Icon";
import { Skeleton } from "../Skeleton/Skeleton";

export type CasaEntryKey = "spesa" | "da-fare" | "scadenze" | "liste";

export type CasaEntry = {
  key: CasaEntryKey;
  href: string;
  /**
   * Line under the title («6 da prendere»). `null` while it loads: a bar of
   * skeleton is drawn in its place.
   */
  sub: string | null;
};

const ENTRIES: Record<CasaEntryKey, { title: string; icon: IconName }> = {
  spesa: { title: it.casaFrame.spesa, icon: "shopping-cart" },
  "da-fare": { title: it.casaFrame.daFare, icon: "list-checks" },
  scadenze: { title: it.casaFrame.scadenze, icon: "alarm-clock" },
  liste: { title: it.casaFrame.liste, icon: "copy" },
};

export type CasaLayoutProps = {
  /** The entries in the order shown. Liste only when its page exists. */
  entries: ReadonlyArray<CasaEntry>;
  /** `key` of the open page: `aria-current="page"` */
  current: CasaEntryKey;
  /**
   * No connection: `Alert variant="offline"` on top of the list column,
   * with «Sei senza rete.».
   */
  offline?: boolean;
  /** The list column: title, field, groups */
  children: ReactNode;
  className?: string;
  "data-testid"?: string;
};

/**
 * Frame of Casa 2.0 from 900 px (S5, #813): on the left the entries of Casa
 * in a menu «Sezioni di Casa», a thin line, on the right the list. Below
 * 900 px (or a short window) only the list is drawn: the phone uses
 * `SectionSwitcher` for the entries. For Spesa, Da fare, Scadenze and Liste.
 */
export function CasaLayout({
  entries,
  current,
  offline,
  children,
  className,
  "data-testid": testId,
}: CasaLayoutProps) {
  return (
    <div className={cx("casa-cornice", className)} data-testid={testId}>
      <nav className="casa-voci" aria-label={it.casaFrame.navLabel}>
        <ul className="casa-voci__lista">
          {entries.map((entry) => {
            const { title, icon } = ENTRIES[entry.key];
            return (
              <li key={entry.key}>
                <Link
                  href={entry.href}
                  className="casa-voce"
                  aria-current={entry.key === current ? "page" : undefined}
                >
                  <span className="casa-voce__icona">
                    <Icon name={icon} />
                  </span>
                  <span className="casa-voce__testo">
                    <span className="casa-voce__titolo">{title}</span>
                    {entry.sub === null ? (
                      <Skeleton
                        shape="testo-corto"
                        className="casa-voce__scheletro"
                      />
                    ) : (
                      <span className="casa-voce__sotto">{entry.sub}</span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="casa-cornice__filo" aria-hidden="true" />
      <div className="casa-cornice__lista">
        {offline ? (
          <Alert variant="offline" lead={it.casaFrame.offlineLead}>
            {it.casaFrame.offline}
          </Alert>
        ) : null}
        {children}
      </div>
    </div>
  );
}
