"use client";

import { useRef, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { Tag } from "@/components/ui/Tag/Tag";
import { TodayNotice } from "@/components/ui/TodayNotice/TodayNotice";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import styles from "./gallery.module.css";

// B3 (#562, request #812): TodayNotice, «Per cominciare» of who joins and the
// empty «La giornata» of an empty home. Shown only with ?riquadri-benvenuto=1,
// in a section of its own, so the reference of the whole gallery does not
// change. The texts here are the gallery's own: the page brings its own.

function Example({
  caption,
  children,
}: {
  caption: string;
  children: ReactNode;
}) {
  return (
    <figure className={styles.esempio}>
      <figcaption className={styles.didascalia}>{caption}</figcaption>
      <div>{children}</div>
    </figure>
  );
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function BenvenutoSection() {
  const focusRef = useRef<HTMLHeadingElement>(null);
  const errorFocusRef = useRef<HTMLHeadingElement>(null);
  const slowFocusRef = useRef<HTMLHeadingElement>(null);
  const [saved, setSaved] = useState(0);
  const [failed, setFailed] = useState(false);
  const [closedCount, setClosedCount] = useState(0);
  return (
    <section id="riquadri-benvenuto" className={styles.sezione}>
      <h2 className={styles.titolo}>Benvenuto: riquadri e lista (#562)</h2>
      <div className={styles.esempi}>
        <Example caption="TodayNotice · «Sei in», con X; il fuoco va sul titolo">
          <div className="colonna" data-testid="ds-notice-chiudibile">
            <h3
              className="t-sezione"
              tabIndex={-1}
              ref={focusRef}
              data-testid="ds-notice-fuoco"
            >
              Marco
            </h3>
            <TodayNotice
              icon="house"
              label="Sei in Casa Bianchi"
              title="Ti hanno tenuto il posto"
              text="La casa è appena nata. Comincia tu da una cosa: un impegno, o la prima riga della spesa."
              onClose={() => pause(50)}
              onClosed={() => {
                setClosedCount((n) => n + 1);
                focusRef.current?.focus();
              }}
              data-testid="ds-notice-sei-in"
            />
            <p className="t-nota" data-testid="ds-notice-sotto">
              Questo testo sale al posto del riquadro
            </p>
            <span className="t-nota t-secondario" data-testid="ds-notice-n">
              Chiusi: {closedCount}
            </span>
          </div>
        </Example>
        <Example caption="TodayNotice · «In casa», con azione; la chiusura non salvata lo fa tornare">
          <div className="colonna" data-testid="ds-notice-errore">
            <h3
              className="t-sezione"
              tabIndex={-1}
              ref={errorFocusRef}
              data-testid="ds-notice-errore-fuoco"
            >
              Laura
            </h3>
            {failed ? (
              <Alert variant="errore">
                Non riusciamo a salvare. Controlla la connessione e riprova.
              </Alert>
            ) : null}
            <TodayNotice
              icon="user-plus"
              label="In casa"
              title="Laura è entrata in Casa Bianchi"
              text="Da adesso vede il calendario, la spesa e le cose da fare. I tuoi impegni «Solo io» restano tuoi."
              action={{ label: "Guarda chi c'è", href: "#riquadri-benvenuto" }}
              onClose={async () => {
                await pause(50);
                setFailed(true);
                return false;
              }}
              onClosed={() => errorFocusRef.current?.focus()}
              data-testid="ds-notice-in-casa"
            />
          </div>
        </Example>
        <Example caption="TodayNotice · salvataggio lento: il riquadro è già uscito e il fuoco già sul titolo">
          <div className="colonna" data-testid="ds-notice-lento">
            <h3
              className="t-sezione"
              tabIndex={-1}
              ref={slowFocusRef}
              data-testid="ds-notice-lento-fuoco"
            >
              Sofia
            </h3>
            <TodayNotice
              icon="house"
              label="Sei in Casa Bianchi"
              title="È ancora tutto da riempire"
              text="Comincia da un impegno o dalla prima riga della spesa."
              onClose={async () => {
                await pause(1500);
                setSaved((n) => n + 1);
              }}
              onClosed={() => slowFocusRef.current?.focus()}
              data-testid="ds-notice-lento-riquadro"
            />
            <span
              className="t-nota t-secondario"
              data-testid="ds-notice-salvati"
            >
              Salvati: {saved}
            </span>
          </div>
        </Example>
        <Example caption="TodayNotice · senza rete: X disattivata, spiegata dall'avviso">
          <div className="colonna" data-testid="ds-notice-offline">
            <Alert variant="offline" data-testid="ds-notice-avviso">
              Le modifiche partiranno appena torna la connessione.
            </Alert>
            <TodayNotice
              icon="house"
              label="Sei in Casa Bianchi"
              title="È ancora tutto da riempire"
              text="Comincia da un impegno o dalla prima riga della spesa."
              onClose={() => undefined}
              disabled
              disabledReasonId="ds-notice-avviso-id"
              data-testid="ds-notice-disattivato"
            />
            <span id="ds-notice-avviso-id" className="t-nota t-secondario">
              Serve la connessione per chiudere il riquadro.
            </span>
          </div>
        </Example>
        <Example caption="lista-ingresso · un passo su tre">
          <div data-testid="ds-lista-ingresso">
            <section
              className="lista-ingresso"
              aria-labelledby="ds-lista-ingresso-titolo"
            >
              <div className="lista-ingresso__testa">
                <h3
                  className="lista-ingresso__nome"
                  id="ds-lista-ingresso-titolo"
                >
                  Per cominciare
                </h3>
                <p className="lista-ingresso__meta">1 su 3</p>
              </div>
              <ul className="lista-ingresso__passi">
                <li>
                  <div className="lista-ingresso__passo lista-ingresso__passo--fatto">
                    <span className="lista-ingresso__tondo" aria-hidden="true">
                      <Icon name="check" size="s" />
                    </span>
                    <span className="lista-ingresso__testo">
                      <span className="lista-ingresso__titolo">
                        Porta qui il tuo calendario
                        <VisuallyHidden>, fatto</VisuallyHidden>
                      </span>
                      <span className="lista-ingresso__sotto">
                        Outlook, 12 impegni
                      </span>
                    </span>
                  </div>
                </li>
                <li>
                  <a
                    className="lista-ingresso__passo"
                    href="#riquadri-benvenuto"
                    aria-describedby="ds-passo-avvisi-sotto"
                  >
                    <span className="lista-ingresso__tondo" aria-hidden="true">
                      <Icon name="check" size="s" />
                    </span>
                    <span className="lista-ingresso__testo">
                      <span className="lista-ingresso__titolo">
                        Scegli quando avvisarti
                      </span>
                      <span
                        className="lista-ingresso__sotto"
                        id="ds-passo-avvisi-sotto"
                        aria-hidden="true"
                      >
                        Decidi quando ricevere i promemoria
                      </span>
                    </span>
                  </a>
                </li>
                <li>
                  <a
                    className="lista-ingresso__passo"
                    href="#riquadri-benvenuto"
                    aria-describedby="ds-passo-settimana-sotto"
                  >
                    <span className="lista-ingresso__tondo" aria-hidden="true">
                      <Icon name="check" size="s" />
                    </span>
                    <span className="lista-ingresso__testo">
                      <span className="lista-ingresso__titolo">
                        Guarda la settimana di tutti
                      </span>
                      <span
                        className="lista-ingresso__sotto"
                        id="ds-passo-settimana-sotto"
                        aria-hidden="true"
                      >
                        Il calendario della casa
                      </span>
                    </span>
                  </a>
                </li>
              </ul>
            </section>
          </div>
        </Example>
        <Example caption="lista-ingresso · tre su tre, con la frase finale">
          <div data-testid="ds-lista-ingresso-fine">
            <section
              className="lista-ingresso"
              aria-labelledby="ds-lista-ingresso-fine-titolo"
            >
              <div className="lista-ingresso__testa">
                <h3
                  className="lista-ingresso__nome"
                  id="ds-lista-ingresso-fine-titolo"
                >
                  Per cominciare
                </h3>
                <p className="lista-ingresso__meta">3 su 3</p>
              </div>
              <ul className="lista-ingresso__passi">
                {[
                  "Porta qui il tuo calendario",
                  "Scegli quando avvisarti",
                  "Guarda la settimana di tutti",
                ].map((title) => (
                  <li key={title}>
                    <div className="lista-ingresso__passo lista-ingresso__passo--fatto">
                      <span
                        className="lista-ingresso__tondo"
                        aria-hidden="true"
                      >
                        <Icon name="check" size="s" />
                      </span>
                      <span className="lista-ingresso__testo">
                        <span className="lista-ingresso__titolo">
                          {title}
                          <VisuallyHidden>, fatto</VisuallyHidden>
                        </span>
                        <span className="lista-ingresso__sotto">Fatto</span>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <p className="lista-ingresso__fine">
              Tutto pronto. Questo riquadro sparisce da solo domani.
            </p>
          </div>
        </Example>
        <Example caption="lista-ingresso · in attesa">
          <div data-testid="ds-lista-ingresso-attesa">
            <section
              className="lista-ingresso"
              aria-labelledby="ds-lista-ingresso-attesa-titolo"
            >
              <div className="lista-ingresso__testa">
                <h3
                  className="lista-ingresso__nome"
                  id="ds-lista-ingresso-attesa-titolo"
                >
                  Per cominciare
                </h3>
                <p className="lista-ingresso__meta">0 su 3</p>
              </div>
              <ul className="lista-ingresso__passi">
                <li>
                  <div className="lista-ingresso__passo lista-ingresso__passo--attesa">
                    <span
                      className="lista-ingresso__tondo"
                      aria-hidden="true"
                    />
                    <span className="lista-ingresso__testo">
                      <span className="lista-ingresso__titolo">
                        Porta qui il tuo calendario
                      </span>
                      <span className="lista-ingresso__sotto">
                        Si spunta da sola quando entra
                      </span>
                    </span>
                    <Tag className="lista-ingresso__etichetta">
                      Invito inviato
                    </Tag>
                  </div>
                </li>
              </ul>
            </section>
          </div>
        </Example>
        <Example caption="giornata-vuota--casa · il vuoto di «La giornata»">
          <section
            className="giornata-vuota--casa"
            aria-labelledby="ds-giornata-vuota-titolo"
            data-testid="ds-giornata-vuota-casa"
          >
            <Icon name="sun" size="l" className="giornata-vuota--casa__icona" />
            <h3
              className="giornata-vuota--casa__titolo"
              id="ds-giornata-vuota-titolo"
            >
              Oggi niente in calendario
            </h3>
            <p className="giornata-vuota--casa__testo">
              Aggiungi il primo impegno della casa.
            </p>
            <Button
              variant="secondary"
              href="#riquadri-benvenuto"
              className="giornata-vuota--casa__azione"
            >
              Aggiungi un impegno
            </Button>
          </section>
        </Example>
      </div>
    </section>
  );
}
