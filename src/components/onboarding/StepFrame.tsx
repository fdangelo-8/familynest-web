import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import {
  AccessFrame,
  type AccessPhrase,
} from "@/components/ui/AccessFrame/AccessFrame";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon/Icon";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { Steps } from "./Steps";

const text = it.onboarding;

export type StepFrameProps = {
  /** Phrase of the scene on the left half of a computer */
  phrase: AccessPhrase;
  current: number;
  total: number;
  /** Back control of the phone bar */
  back?: ReactNode;
  /** «Più tardi» on the right of the phone bar (step 3) */
  later?: ReactNode;
  /** Step 4: the toast sits above its sticky footer */
  invite?: boolean;
  busy?: boolean;
  /** `giorno`: the scene of the left half turns to day (invitation, A22) */
  sceneTime?: "sera" | "giorno";
  children: ReactNode;
};

/** Arrow «Indietro» of the phone bar, as a link. */
export function BackArrow({
  href,
  disabled,
}: {
  href: string;
  /** While the step saves: visible, announced as disabled, goes nowhere */
  disabled?: boolean;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="btn-icona btn-icona--nudo"
      aria-label={text.back}
      aria-disabled={disabled || undefined}
      onClick={
        disabled
          ? (event: MouseEvent<HTMLAnchorElement>) => event.preventDefault()
          : undefined
      }
    >
      <Icon name="arrow-left" />
    </Link>
  );
}

/** «Passo 2 di 4»: the steps are informative and never take the focus. */
export function stepLabel(current: number, total: number): string {
  return t(text.stepLabel, { current, total });
}

/**
 * The frame shared by the four steps of the first start (A21 #554 §2, §10): on
 * a phone a white page with the bar (arrow, steps, «Più tardi»), on a computer
 * two halves with the steps still at the top of the right one. One `<main>`.
 */
export function StepFrame({
  phrase,
  current,
  total,
  back,
  later,
  invite,
  busy,
  sceneTime,
  children,
}: StepFrameProps) {
  const empty = <span className="barra__vuoto" aria-hidden="true" />;
  return (
    <main id="contenuto" tabIndex={-1}>
      <AccessFrame
        phrase={phrase}
        sceneTime={sceneTime}
        back={
          <div
            className={cx(
              "passo-avvio__barra",
              Boolean(later) && "passo-avvio__barra--dopo",
            )}
          >
            {back ?? empty}
            <Steps current={current} total={total} centered />
            {later ?? empty}
          </div>
        }
      >
        <div
          className={cx("passo-avvio", invite && "passo-avvio--invito")}
          aria-busy={busy || undefined}
        >
          <div className="passo-avvio__tacche-computer">
            <Steps current={current} total={total} />
          </div>
          {children}
        </div>
      </AccessFrame>
    </main>
  );
}

/** «Sopratitolo», the only `h1` of the step and the text under it. */
export function StepHeading({
  above,
  title,
  text: body,
  note,
  titleRef,
}: {
  above: string;
  title: string;
  text?: string;
  /** Small line under the text («Il link vale 7 giorni.») */
  note?: string;
  titleRef?: React.Ref<HTMLHeadingElement>;
}) {
  return (
    <>
      <p className="passo-avvio__sopra">{above}</p>
      <h1
        ref={titleRef}
        tabIndex={titleRef ? -1 : undefined}
        className="passo-avvio__titolo"
      >
        {title}
      </h1>
      {body ? <p className="passo-avvio__testo">{body}</p> : null}
      {note ? <p className="passo-avvio__piccolo">{note}</p> : null}
    </>
  );
}

/** The footer: sticky at the bottom of a phone, in the flow on a computer. */
export function StepFooter({ children }: { children: ReactNode }) {
  return (
    <div className="accesso-pagina__piede passo-avvio__piede">{children}</div>
  );
}
