"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { BarActionProvider } from "@/components/ui/AppFrame/BarAction";
import { BottomNavView } from "@/components/ui/AppFrame/BottomNav";
import { DesktopBar } from "@/components/ui/AppFrame/DesktopBar";
import { NestProvider } from "@/components/ui/AppFrame/NestProvider";
import { NotificationCountProvider } from "@/components/ui/AppFrame/NotificationCount";
import { PhoneHeader } from "@/components/ui/AppFrame/PhoneHeader";
import { Shell } from "@/components/ui/AppFrame/Shell";
import { SideNav } from "@/components/ui/AppFrame/SideNav";
import { Brand } from "@/components/ui/Brand/Brand";
import { Button } from "@/components/ui/Button/Button";
import { Lens } from "@/components/ui/Lens/Lens";
import { Panel } from "@/components/ui/Panel/Panel";
import { Tooltip } from "@/components/ui/Tooltip/Tooltip";
import styles from "./gallery.module.css";

/**
 * Examples of the new frame (F5 #506), shown only with `?guscio=1` so the
 * reference of the whole gallery does not change. The page is drawn inside a
 * real `Shell` with the real `SideNav`, so the panel can be measured beside
 * the content: the sidebar goes to icons and the content gets narrower.
 */
export function ShellDemo() {
  // `?guscio=1&rotta=/calendario` shows the bars as they are on that route.
  const route = useSyncExternalStore(
    subscribeNever,
    () => new URLSearchParams(window.location.search).get("rotta") ?? "/spazi",
    () => "/spazi",
  );
  // `?guscio=1&giorno=1` puts the frame of the Giorno page (`.giorno`) in the
  // shell, to measure that only the area of the hours scrolls (#748).
  const dayFrame = useSyncExternalStore(
    subscribeNever,
    () => new URLSearchParams(window.location.search).get("giorno") === "1",
    () => false,
  );
  return (
    <NestProvider
      nestName={null}
      members={[
        { name: "Marco", color: "pomodoro" },
        { name: "Laura", color: "glicine" },
        { name: "Sofia", color: "salvia" },
      ]}
      me={{ name: "Marco", color: "pomodoro" }}
      startLens="io"
      defaultVisibility="household"
    >
      <NotificationCountProvider initialCount={2}>
        <BarActionProvider>
          <Shell sidebar={<SideNav pathname={route} />}>
            <PhoneHeader pathname={route} />
            <DesktopBar pathname={route} />
            {dayFrame ? (
              <DayFrameExample />
            ) : (
              <main
                id="contenuto"
                tabIndex={-1}
                className={styles.pagina}
                data-testid="guscio-contenuto"
              >
                <h1 className="t-titolo-pagina">Guscio</h1>
                <BottomBarExamples />
                <LensAndMarkExamples />
                <PanelExample />
                <TooltipExample />
              </main>
            )}
            <BottomNavView pathname={route} />
          </Shell>
        </BarActionProvider>
      </NotificationCountProvider>
    </NestProvider>
  );
}

// The address never changes while the page is open.
function subscribeNever() {
  return () => {};
}

/**
 * The frame of the Giorno page: `.giorno` as the only child of `main`, with the
 * area of the hours that must scroll by itself (the page does not).
 */
function DayFrameExample() {
  const hours = Array.from({ length: 15 }, (_, index) => `${8 + index}:00`);
  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina-desktop"
      data-testid="guscio-contenuto"
    >
      <div className="giorno" data-testid="giorno-cornice">
        <h1 className="t-titolo-pagina">Mercoledì 9</h1>
        <div
          className="vista-giorno vista-giorno--giorno"
          role="region"
          aria-label="Ore del giorno"
          tabIndex={0}
          data-testid="giorno-cornice-area"
        >
          <div className="giorno-persone giorno-persone--giorno persone-1">
            <div className="giorno-persone__corpo">
              <div className="colonna-ore" aria-hidden="true">
                {hours.map((hour) => (
                  <span key={hour} className="colonna-ore__ora">
                    {hour}
                  </span>
                ))}
              </div>
              <div className="area-orari ore-15">
                <ol>
                  <li>
                    <a
                      className="blocco-orario blocco-orario--giorno membro-pomodoro da-9-00 per-1 col-1 largo-1"
                      href="#contenuto"
                    >
                      <span className="blocco-orario__titolo">Palestra</span>
                    </a>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function Frame({
  caption,
  children,
}: {
  caption: string;
  children: ReactNode;
}) {
  return (
    <figure className={styles.esempio}>
      <figcaption className={styles.didascalia}>{caption}</figcaption>
      <div className={styles.guscioProva}>{children}</div>
    </figure>
  );
}

function BottomBarExamples() {
  return (
    <section className={styles.sezione} id="barra-basso">
      <h2 className={styles.titolo}>Barra in basso</h2>
      <div className={styles.esempi}>
        <Frame caption="barra-basso · Oggi scelta">
          <BottomNavView pathname="/oggi" />
        </Frame>
        <Frame caption="barra-basso · Spazi con novità">
          <BottomNavView pathname="/spazi" spacesNews />
        </Frame>
      </div>
    </section>
  );
}

function LensAndMarkExamples() {
  return (
    <section className={styles.sezione} id="lente-marchio">
      <h2 className={styles.titolo}>Lente e marchio del guscio</h2>
      <div className={styles.esempi}>
        <Frame caption='lente · variant="barra", solo le due voci'>
          <Lens variant="barra" />
        </Frame>
        <Frame caption="marchio · mark, il segno prima delle parole">
          <Brand mark="barra" />
        </Frame>
      </div>
    </section>
  );
}

function PanelExample() {
  const [open, setOpen] = useState(false);
  // The panel gives the focus back to the control that opened it (§7).
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <section className={styles.sezione} id="pannello">
      <h2 className={styles.titolo}>Pannello</h2>
      <div className={styles.esempi}>
        <figure className={styles.esempio}>
          <figcaption className={styles.didascalia}>
            pannello · si apre a destra, la barra va a icone
          </figcaption>
          <Button
            variant="secondary"
            buttonRef={opener}
            aria-haspopup="dialog"
            data-testid="pannello-apri"
            onClick={() => setOpen(true)}
          >
            Apri il pannello
          </Button>
        </figure>
      </div>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title="Dettaglio di prova"
        data-testid="pannello-prova"
        footerStart={<Button variant="pericolo">Elimina</Button>}
        footerEnd={
          <>
            <Button variant="quieto" onClick={() => setOpen(false)}>
              Annulla
            </Button>
            <Button onClick={() => setOpen(false)}>Salva</Button>
          </>
        }
      >
        <p>Il contenuto del pannello scorre, la testata e il piede restano.</p>
      </Panel>
    </section>
  );
}

function TooltipExample() {
  return (
    <section className={styles.sezione} id="fumetto">
      <h2 className={styles.titolo}>Fumetto delle icone</h2>
      <div className={styles.esempi}>
        <figure className={styles.esempio}>
          <figcaption className={styles.didascalia}>
            fumetto · mouse e fuoco da tastiera, Esc lo nasconde
          </figcaption>
          <Tooltip label="Nome della voce">
            <Button variant="secondary" data-testid="fumetto-prova">
              Voce
            </Button>
          </Tooltip>
        </figure>
      </div>
    </section>
  );
}
