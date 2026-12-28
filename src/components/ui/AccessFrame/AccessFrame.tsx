import type { ReactNode } from "react";
import { Brand } from "../Brand/Brand";
import { TodayScene } from "../TodayScene/TodayScene";
import { cx } from "../cx";

export type AccessPhrase = {
  /**
   * The phrase of the scene. An array is one line each, as the text says
   * («La casa,» / «in un posto solo.»); a string is one block.
   */
  title: string | ReadonlyArray<string>;
  /** Line under the phrase («Marco ti aspetta in Casa Bianchi.» has none) */
  lead?: string;
};

export type AccessFrameProps = {
  phrase: AccessPhrase;
  /**
   * Only `/accesso` is `"entrata"` (night head with the phrase as the `h1`,
   * white sheet that rises, on the phone). Every other page is `"pagina"`.
   */
  variant?: "entrata" | "pagina";
  /**
   * Back arrow, close X or nothing, in the bar of the white page (phone only).
   * The caller passes an `IconButton` or a link.
   */
  back?: ReactNode;
  /**
   * First time on this device (`variant="entrata"` only): the mark draws
   * itself, the phrase rises line by line and the sheet comes in. The page
   * decides; a touch or a key takes it off. Default false.
   */
  animated?: boolean;
  /**
   * Tag of the phone phrase of `variant="entrata"`: `h1` on the page; `p` only
   * where the page already has its own `h1` (the gallery).
   */
  phraseAs?: "h1" | "p";
  /** `giorno`: the scene of the left half turns to day («Pronto», A21 #554) */
  sceneTime?: "sera" | "giorno";
  /** The group of the right half (and the sheet of the phone) */
  children: ReactNode;
  "data-testid"?: string;
};

function lines(title: AccessPhrase["title"]): ReadonlyArray<string> {
  return typeof title === "string" ? [title] : title;
}

/**
 * The left half of the frame: the scene with the mark and the phrase,
 * `aria-hidden`, drawn only from 900 px wide and 600 px high. Used by
 * `AccessFrame` and by the split form of `SystemPage` (A23 #556): it goes as
 * first child of `.accesso-cornice`.
 */
export function AccessScene({
  phrase,
  time,
}: {
  phrase: AccessPhrase;
  time?: "sera" | "giorno";
}) {
  return (
    <div className="accesso-cornice__scena" aria-hidden="true">
      <TodayScene shape="accesso" time={time} />
      <div className="accesso-cornice__testo">
        <span className="accesso-cornice__marchio">
          <Brand mark="accesso" />
        </span>
        <p className="accesso-cornice__frase">
          {lines(phrase.title).map((part) => (
            <span key={part}>{part}</span>
          ))}
        </p>
        {phrase.lead ? (
          <p className="accesso-cornice__riga">{phrase.lead}</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Frame of the access pages (A20 #888, `.accesso-cornice`; used by A20, A21,
 * A22 and A23). From 900 px wide and 600 px high: two halves, the scene with
 * the phrase on the left (`aria-hidden`, fixed while the right half scrolls)
 * and the group on the right. Below that: the phone form, where the scene is
 * not drawn. It renders no `h1` for the group: the page puts its own, and
 * with `variant="entrata"` the phone `h1` is the phrase.
 */
export function AccessFrame({
  phrase,
  variant = "pagina",
  back,
  animated = false,
  phraseAs: Phrase = "h1",
  sceneTime,
  children,
  "data-testid": testId,
}: AccessFrameProps) {
  const entrance = variant === "entrata";
  const parts = lines(phrase.title);
  return (
    <div
      className={cx(
        "accesso-cornice",
        entrance ? "accesso-cornice--entrata" : "accesso-cornice--pagina",
        entrance && animated && "accesso-cornice--animata",
      )}
      data-testid={testId}
    >
      <AccessScene phrase={phrase} time={sceneTime} />
      <div className="accesso-cornice__modulo">
        {entrance ? (
          <div className="entrata__testa tema-notte">
            <span className="entrata__marchio">
              <Brand mark="accesso" draw />
            </span>
            <Phrase className="entrata__frase">
              {parts.map((part) => (
                <span key={part}>{part}</span>
              ))}
            </Phrase>
          </div>
        ) : (
          // Always there on the phone, empty without `back`: it gives the
          // space on top and the safe area to the pages with no arrow.
          <div className="accesso-pagina__barra">{back}</div>
        )}
        <div
          className={cx(
            "accesso-cornice__gruppo",
            entrance && "entrata__foglio",
            !entrance && "accesso-pagina__gruppo",
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
