"use client";

import type { Ref } from "react";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";
import type { ShareView } from "./model";

const TITLES: Record<ShareView["kind"], string> = {
  active: it.blockActive,
  none: it.blockNone,
  "no-birth": it.blockNone,
  expired: it.blockExpired,
  disabled: it.blockDisabled,
};

/**
 * The dark block of the sharing (#32 §3.3 and §6; designer §4): the state of
 * the link, its expiry and «Disattiva il link». It stays until the sheet of
 * the link of A15 part 4 takes its place, so that turning a link off remains
 * possible. «Condividi» is in the bar of the page, not here. Without a birth
 * date there is no link: it would have no expiry (decision D2).
 */
export function ShareBlock({
  view,
  onDisable,
  disableRef,
}: {
  view: ShareView;
  onDisable: () => void;
  disableRef: Ref<HTMLButtonElement>;
}) {
  return (
    <div className="scheda scheda--scura">
      <ul className="lista lista--notte">
        <li className="riga-lista riga-lista--notte">
          <span className="icona-riquadro icona-riquadro--scura">
            <Icon name="link" />
          </span>
          <span className="riga-lista__testo">
            <span className="riga-lista__titolo">{TITLES[view.kind]}</span>
            <span className="riga-lista__info">
              {view.kind === "active"
                ? view.taken
                : view.kind === "no-birth"
                  ? it.blockNoBirth
                  : view.kind === "expired"
                    ? t(it.blockExpiredText, { until: view.until })
                    : view.kind === "disabled"
                      ? it.blockDisabledText
                      : it.blockNoneText}
            </span>
          </span>
        </li>
        {view.kind === "active" ? (
          <li className="riga-lista riga-lista--notte">
            <span className="icona-riquadro icona-riquadro--scura">
              <Icon name="hourglass" />
            </span>
            <span className="riga-lista__testo">
              <span className="riga-lista__titolo">{view.until}</span>
              <span className="riga-lista__info">{it.blockDayAfter}</span>
            </span>
            <Button
              variant="link"
              aria-haspopup="dialog"
              buttonRef={disableRef}
              onClick={onDisable}
              data-testid="lista-disattiva"
            >
              {it.blockDisable}
            </Button>
          </li>
        ) : null}
      </ul>
    </div>
  );
}
