"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { SlowNotice } from "@/components/ui/SlowNotice/SlowNotice";
import { TodaySkeleton } from "@/components/ui/Skeleton/TodaySkeleton";
import { SplashView } from "@/components/ui/Splash/SplashView";
import {
  TodayScene,
  type SceneMoment,
} from "@/components/ui/TodayScene/TodayScene";
import { SPLASH_DURATION, type SplashKind } from "@/lib/splash";
import styles from "./gallery.module.css";

// F6 (#507): the splash, the scene of Oggi, its skeleton and the slow notice.
// Shown only with ?scena-oggi=1, in a section of its own, so the reference of
// the whole gallery does not change. The texts of the sentences are the
// gallery's own: Oggi brings its own (A1c).

const MOMENTS: readonly SceneMoment[] = [
  "mattina",
  "pomeriggio",
  "sera",
  "notte",
];

function Example({
  caption,
  wide = false,
  children,
}: {
  caption: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <figure
      className={wide ? `${styles.esempio} ${styles.ampio}` : styles.esempio}
    >
      <figcaption className={styles.didascalia}>{caption}</figcaption>
      <div>{children}</div>
    </figure>
  );
}

/** The splash on top of the gallery for as long as it lasts; a touch skips it */
function SplashDemo({ kind, updated }: { kind: SplashKind; updated: boolean }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(
      () => setPlaying(false),
      SPLASH_DURATION[kind],
    );
    return () => window.clearTimeout(timer);
  }, [playing, kind]);
  return (
    <>
      <Button
        variant="secondary"
        small
        onClick={() => setPlaying(true)}
        aria-label={`Rivedi lo splash ${kind}${updated ? " dopo l'aggiornamento" : ""}`}
      >
        Rivedi
      </Button>
      {playing ? (
        <SplashView
          kind={kind}
          updated={updated}
          onPointerDown={() => setPlaying(false)}
        />
      ) : null}
    </>
  );
}

function ChangingScene() {
  const [moment, setMoment] = useState<SceneMoment>("sera");
  return (
    <div data-testid="ds-scena-cambio">
      <div className={styles.scenaTelefono}>
        <TodayScene shape="telefono" moment={moment} />
      </div>
      <div className={styles.riga}>
        <Button variant="secondary" small onClick={() => setMoment("sera")}>
          Sera
        </Button>
        <Button variant="secondary" small onClick={() => setMoment("notte")}>
          Notte
        </Button>
      </div>
    </div>
  );
}

function SlowExample() {
  const [visible, setVisible] = useState(true);
  return (
    <div>
      <SlowNotice visible={visible} data-testid="ds-rete-lenta">
        Aggiorno… Intanto vedi le cose com&apos;erano alle 15:52.
      </SlowNotice>
      <Button variant="secondary" small onClick={() => setVisible((v) => !v)}>
        {visible ? "Togli" : "Rimetti"}
      </Button>
    </div>
  );
}

export function SplashSceneSection() {
  return (
    <section id="splash-scena" className={styles.sezione}>
      <h2 className={styles.titolo}>Splash, scena di Oggi e rete (#507)</h2>
      <div className={styles.esempi}>
        {MOMENTS.map((moment) => (
          <Example key={moment} caption={`scena · telefono · ${moment}`}>
            <div
              className={styles.scenaTelefono}
              data-testid={`ds-scena-${moment}`}
            >
              <TodayScene shape="telefono" moment={moment} />
            </div>
          </Example>
        ))}
        <Example
          caption="scena · largo (tablet in verticale) · pomeriggio"
          wide
        >
          <div className={styles.scenaLarga} data-testid="ds-scena-largo">
            <TodayScene shape="largo" moment="pomeriggio" />
          </div>
        </Example>
        <Example caption="scena · cambio di momento in 600 ms">
          <ChangingScene />
        </Example>
        <Example caption="TodaySkeleton">
          <TodaySkeleton data-testid="ds-oggi-scheletro" />
        </Example>
        <Example caption="SlowNotice · rete lenta">
          <SlowExample />
        </Example>
        <Example caption="Alert offline · come lo usa Oggi">
          <Alert
            variant="offline"
            lead="Senza rete."
            data-testid="ds-senza-rete"
          >
            Vedi le cose com&apos;erano alle 15:52; quello che aggiungi parte
            appena torna.
          </Alert>
        </Example>
        <Example caption="splash · breve">
          <SplashDemo kind="breve" updated={false} />
        </Example>
        <Example caption="splash · lunga">
          <SplashDemo kind="lunga" updated={false} />
        </Example>
        <Example caption="splash · lunga dopo un aggiornamento">
          <SplashDemo kind="lunga" updated />
        </Example>
      </div>
    </section>
  );
}
