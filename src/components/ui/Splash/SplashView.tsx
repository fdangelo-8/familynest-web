import { APP_VERSION } from "@/lib/app-version";
import { it } from "@/lib/i18n/messages/it";
import { t } from "@/lib/i18n";
import type { SplashKind } from "@/lib/splash";
import { Brand } from "../Brand/Brand";
import { cx } from "../cx";

export type SplashViewProps = {
  /**
   * `breve` or `lunga`. Without it (the markup of the server, which does not
   * know yet) the page decides from `<html data-splash>` and the markup holds
   * every part, so the first frame is already right: the client takes away
   * what the splash of this launch does not use.
   */
  kind?: SplashKind;
  /** The line «Aggiornata alla versione …» (long splash after an update) */
  updated?: boolean;
  /** The splash is leaving because of a touch or a key (`.splash--salta`) */
  skipping?: boolean;
  onPointerDown?: () => void;
  rootRef?: React.Ref<HTMLDivElement>;
};

/**
 * The picture of the splash (#507 F6): the sign that draws itself, the name,
 * and in the long one the phrase on two lines. Only the name of the product:
 * no name of a person and no data of the Nest. It is decorative
 * (`aria-hidden`), takes no focus, and its movement is in `components.css`,
 * driven by `data-splash`.
 */
export function SplashView({
  kind,
  updated,
  skipping,
  onPointerDown,
  rootRef,
}: SplashViewProps) {
  const withPhrase = kind === undefined || kind === "lunga";
  const withVersion = kind === undefined || updated === true;
  return (
    <div
      ref={rootRef}
      className={cx(
        "splash",
        kind && `splash--${kind}`,
        updated && "splash--aggiornata",
        skipping && "splash--salta",
      )}
      data-testid="splash"
      data-splash={kind}
      aria-hidden="true"
      onPointerDown={onPointerDown}
    >
      <div className="splash__gruppo">
        <Brand mark="pila" />
        {withPhrase ? (
          <p className="splash__frase">
            <span className="splash__riga">{it.claim.first}</span>
            <span className="splash__riga">{it.claim.second}</span>
          </p>
        ) : null}
      </div>
      {withVersion ? (
        <p className="splash__versione" data-testid="splash-versione">
          {t(it.splash.version, { version: APP_VERSION })}
        </p>
      ) : null}
    </div>
  );
}
