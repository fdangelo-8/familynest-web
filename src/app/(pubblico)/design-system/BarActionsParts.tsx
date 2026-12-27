"use client";

import { useState } from "react";
import {
  BarAction,
  BarActionProvider,
} from "@/components/ui/AppFrame/BarAction";
import { DesktopBar } from "@/components/ui/AppFrame/DesktopBar";
import { NestProvider } from "@/components/ui/AppFrame/NestProvider";
import { NotificationCountProvider } from "@/components/ui/AppFrame/NotificationCount";
import { PhoneHeader } from "@/components/ui/AppFrame/PhoneHeader";
import { ShortcutsProvider } from "@/components/ui/AppFrame/Shortcuts";
import styles from "./gallery.module.css";

/**
 * Scenario of #862 (`?barra-azioni=1`): the computer bar of a route that has
 * «Nuovo impegno» (`/oggi`) with the secondary action «Condividi la lista» and
 * the primary action «Nuova idea» (key N) registered together, as A15 does.
 * The buttons below change what the page registers; the counters show what
 * the bar did. Behind the shortcuts of the shell (`ShortcutsProvider`).
 */
export function BarActionsSection() {
  const [secondary, setSecondary] = useState(true);
  const [primary, setPrimary] = useState(true);
  const [inactive, setInactive] = useState(false);
  const [asLink, setAsLink] = useState(false);
  const [secondaryLink, setSecondaryLink] = useState(false);
  const [secondaryInactive, setSecondaryInactive] = useState(false);
  const [pressedSecondary, setPressedSecondary] = useState(0);
  const [pressedPrimary, setPressedPrimary] = useState(0);
  return (
    <ShortcutsProvider>
      <section id="barra-azioni" className={styles.sezione}>
        <h2 className={styles.titolo}>Azioni nelle barre (#862)</h2>
        <div data-testid="ds-barra-scenario">
          <NestProvider
            nestName={null}
            members={[{ name: "Marco", color: "pomodoro" }]}
            me={{ name: "Marco", color: "pomodoro" }}
            startLens="io"
            defaultVisibility="household"
          >
            <NotificationCountProvider initialCount={0}>
              <BarActionProvider>
                <DesktopBar pathname="/oggi" desktopAction />
                <PhoneHeader pathname="/impegni/x" />
                {secondary && secondaryLink ? (
                  <BarAction
                    icon="link"
                    text="Condividi"
                    label="Condividi la lista"
                    aria-haspopup="dialog"
                    href="#condividi"
                    inactive={secondaryInactive}
                  />
                ) : null}
                {secondary && !secondaryLink ? (
                  <BarAction
                    icon="link"
                    text="Condividi"
                    label="Condividi la lista"
                    aria-haspopup="dialog"
                    onClick={() => setPressedSecondary((n) => n + 1)}
                  />
                ) : null}
                {primary && asLink ? (
                  <BarAction
                    variant="primary"
                    shortcut
                    icon="plus"
                    label="Nuova idea"
                    href="#nuova-idea"
                    inactive={inactive}
                  />
                ) : null}
                {primary && !asLink ? (
                  <BarAction
                    variant="primary"
                    shortcut
                    icon="plus"
                    label="Nuova idea"
                    aria-haspopup="dialog"
                    inactive={inactive}
                    onClick={() => setPressedPrimary((n) => n + 1)}
                  />
                ) : null}
              </BarActionProvider>
            </NotificationCountProvider>
          </NestProvider>
          <label>
            Campo di prova
            <input type="text" data-testid="ds-barra-campo" />
          </label>
          <button type="button" onClick={() => setSecondary((v) => !v)}>
            Mostra o nascondi la secondaria
          </button>
          <button type="button" onClick={() => setPrimary((v) => !v)}>
            Mostra o nascondi la primaria
          </button>
          <button type="button" onClick={() => setInactive((v) => !v)}>
            Rendi inattiva la primaria
          </button>
          <button type="button" onClick={() => setAsLink((v) => !v)}>
            Primaria come indirizzo
          </button>
          <button type="button" onClick={() => setSecondaryLink((v) => !v)}>
            Secondaria come indirizzo
          </button>
          <button type="button" onClick={() => setSecondaryInactive((v) => !v)}>
            Rendi inattiva la secondaria
          </button>
          <p data-testid="ds-barra-conti">
            Secondaria: {pressedSecondary} · Primaria: {pressedPrimary}
          </p>
        </div>
      </section>
    </ShortcutsProvider>
  );
}
