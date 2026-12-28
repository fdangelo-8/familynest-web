"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AccessFrame } from "@/components/ui/AccessFrame/AccessFrame";
import { Button } from "@/components/ui/Button/Button";
import { cx } from "@/components/ui/cx";
import {
  HouseArch,
  type HouseArchPerson,
} from "@/components/ui/HouseArch/HouseArch";
import { Icon, type IconName } from "@/components/ui/Icon/Icon";
import { haptic } from "@/lib/haptic";
import { it } from "@/lib/i18n/messages/it";

const text = it.onboarding;

/** The same query as the two-halves frame of the access pages. */
const COMPUTER = "(min-width: 900px) and (min-height: 600px)";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export type ReadyFact = { icon: IconName; text: string };

/**
 * Last screen of the first start (A21 #554 §9). On a phone: night, the arch of
 * the house with everyone, the title and the facts come in one after the other;
 * a touch or a key goes to the end. On a computer: the scene turns to day and
 * the facts sit on paper. It reads and nothing else.
 */
export function ReadyScreen({
  title,
  people,
  facts,
}: {
  title: string;
  people: HouseArchPerson[];
  facts: ReadyFact[];
}) {
  const [skipped, setSkipped] = useState(false);
  const felt = useRef(false);
  const openRef = useRef<HTMLAnchorElement>(null);
  const stickers = Math.min(Math.max(people.length, 1), 10);

  // One tick when the title arrives, never on a computer.
  function feel() {
    if (felt.current || window.matchMedia(COMPUTER).matches) return;
    felt.current = true;
    haptic("conferma");
  }

  function skip() {
    setSkipped(true);
    feel();
  }

  useEffect(() => {
    if (window.matchMedia(COMPUTER).matches) {
      openRef.current?.focus();
      return;
    }
    // Without movement there is no «arrival» to wait for.
    if (window.matchMedia(REDUCED_MOTION).matches) feel();
    const onInput = () => skip();
    // Back with the browser button: the page is shown as it ended.
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) setSkipped(true);
    };
    window.addEventListener("pointerdown", onInput);
    window.addEventListener("keydown", onInput);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("pointerdown", onInput);
      window.removeEventListener("keydown", onInput);
      window.removeEventListener("pageshow", onShow);
    };
    // Set up once: the handlers only use refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className={cx(
        "pronto",
        `pronto--n${stickers}`,
        skipped && "pronto--saltato",
      )}
    >
      <AccessFrame
        phrase={{
          title: text.scene.readyTitle,
          lead: text.scene.readyText,
        }}
        sceneTime="giorno"
      >
        <div className="pronto__arco tema-notte">
          <HouseArch size="pronto" motion="pronto" people={people} />
        </div>
        <h1 className="pronto__titolo" onAnimationStart={feel}>
          {title}
        </h1>
        <ul className="fatti-pronto">
          {facts.map((fact) => (
            <li key={fact.text}>
              <Icon name={fact.icon} size="l" />
              {fact.text}
            </li>
          ))}
        </ul>
        <div className="pronto__piede" onFocus={skip}>
          <Button href="/oggi" full className="pronto__vai">
            {text.ready.go}
          </Button>
          <Link
            ref={openRef}
            href="/oggi"
            className="btn-primary btn--pieno pronto__apri"
          >
            {text.ready.open}
          </Link>
        </div>
      </AccessFrame>
    </main>
  );
}

/**
 * «Stiamo preparando la casa» (A21 #554 §7): shown while the page reads the
 * Nest and waits for the first synchronisation. The same on every width.
 */
export function ReadyLoading() {
  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="attesa-avvio tema-notte"
      aria-busy="true"
    >
      <HouseArch size="attesa" motion="attesa" />
      <p className="attesa-avvio__testo" role="status">
        {text.ready.waiting}
      </p>
    </main>
  );
}
