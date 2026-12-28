"use client";

import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import {
  ColorChoice,
  type ChoosableColor,
  type TakenColor,
} from "@/components/ui/ColorChoice/ColorChoice";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import {
  HouseArch,
  type HouseArchPerson,
} from "@/components/ui/HouseArch/HouseArch";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { Steps } from "@/components/onboarding/Steps";
import styles from "../gallery.module.css";

/**
 * Pieces shared for «Invito ricevuto» (A22 #555, shared request #879). Same
 * structure and texts as the pages. Fixed data, the same for tests and visual
 * references. The captions stay under 40 characters.
 */

const TAKEN: ReadonlyArray<TakenColor> = [
  { color: "pomodoro", by: "Marco" },
  { color: "glicine", by: "Laura" },
];

const READY_PEOPLE: ReadonlyArray<HouseArchPerson> = [
  { name: "Marco", color: "pomodoro", kind: "adult" },
  { name: "Laura", color: "glicine", kind: "adult", pending: true },
  { name: "Sofia", color: "salvia", kind: "child" },
  { name: "Tommaso", color: "cobalto", kind: "child" },
  { name: "Biscotto", color: "zafferano", kind: "pet" },
];

const TEN_PEOPLE: ReadonlyArray<HouseArchPerson> = [
  ...READY_PEOPLE,
  { name: "Anna", color: "peonia", kind: "adult" },
  { name: "Luca", color: "lampone", kind: "child" },
  { name: "Miele", color: "cannella", kind: "pet" },
  { name: "Nina", color: "ceruleo", kind: "pet" },
  { name: "Olmo", color: "basilico", kind: "child" },
];

const FIGURE_OPTIONS = [
  { value: "solo", title: "Per conto mio", figure: "solo" },
  { value: "coppia", title: "In coppia", figure: "coppia" },
  { value: "famiglia", title: "In famiglia, con figli", figure: "famiglia" },
  { value: "coinquilini", title: "Con coinquilini", figure: "coinquilini" },
] as const;

/** «Rivedi il movimento»: a new key draws the arch again. */
function RoofReplay({ people }: { people: ReadonlyArray<HouseArchPerson> }) {
  const [round, setRound] = useState(0);
  return (
    <div className={`tema-notte ${styles.notte}`}>
      <HouseArch key={round} size="pronto" motion="pronto" people={people} />
      <Button variant="link" onClick={() => setRound(round + 1)}>
        Rivedi il movimento
      </Button>
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={styles.sezione} data-testid={id}>
      <h2 className={styles.titolo}>{title}</h2>
      <div className={styles.esempi}>{children}</div>
    </section>
  );
}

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

function InviteMessage({ id }: { id: string }) {
  return (
    <figure className="messaggio-invito" data-testid={id}>
      <Avatar name="Marco" color="pomodoro" size="m" nameShown />
      <figcaption className="messaggio-invito__nome">Marco</figcaption>
      <blockquote className="messaggio-invito__testo">
        <VisuallyHidden>Messaggio di Marco: </VisuallyHidden>
        Ho messo tutto qui: calendario, spesa, le cose dei bimbi. Entra anche
        tu!
      </blockquote>
    </figure>
  );
}

export function InvitoRicevutoDemo() {
  const [color, setColor] = useState<ChoosableColor | null>("salvia");
  return (
    <main className={styles.pagina}>
      <h1 className="t-titolo-pagina">Invito ricevuto</h1>

      <Section id="ds-tetto" title="Tetto della casa">
        <Example caption="Una persona e un posto">
          <div className={`tema-notte ${styles.notte}`}>
            <HouseArch
              data-testid="ds-tetto-uno"
              people={[{ name: "Marco", color: "pomodoro" }]}
            />
          </div>
        </Example>
        <Example caption="Solo il posto, fermo">
          <div className={`tema-notte ${styles.notte}`}>
            <HouseArch data-testid="ds-tetto-fermo" breathing={false} />
          </div>
        </Example>
        <Example caption="Tetto · attesa">
          <div className={`tema-notte ${styles.notte}`}>
            <HouseArch size="attesa" motion="attesa" />
          </div>
        </Example>
        <Example caption="Tetto · Pronto">
          <RoofReplay people={READY_PEOPLE} />
        </Example>
        <Example caption="Tetto · Pronto, dieci persone">
          <RoofReplay people={TEN_PEOPLE} />
        </Example>
      </Section>

      <Section id="ds-scelta-disegno" title="Schede con il disegno">
        <Example caption="ChoiceGroup · senza scelta">
          <ChoiceGroup
            label="Chi vive con te? (senza scelta)"
            value={null}
            onChange={() => undefined}
            options={FIGURE_OPTIONS}
          />
        </Example>
        <Example caption="ChoiceGroup · famiglia scelta">
          <ChoiceGroup
            label="Chi vive con te? (famiglia)"
            value="famiglia"
            onChange={() => undefined}
            options={FIGURE_OPTIONS}
          />
        </Example>
      </Section>

      <Section id="ds-pulsanti-notte" title="Pulsanti sopra notte">
        <Example caption="Primario e secondario">
          <div className={`tema-notte ${styles.notte}`}>
            <div className={styles.colonna} data-testid="ds-notte-attivi">
              <Button onNight full>
                Entra con la mail
              </Button>
              <p className="oppure">oppure</p>
              <Button onNight full variant="secondary" icon="apple">
                Entra con Apple
              </Button>
              <Button onNight full variant="secondary">
                Entra con Google
              </Button>
            </div>
          </div>
        </Example>
        <Example caption="Disabilitati e in caricamento">
          <div className={`tema-notte ${styles.notte}`}>
            <div className={styles.colonna}>
              <Button onNight full disabled>
                Entra con la mail
              </Button>
              <Button onNight full variant="secondary" loading>
                Accesso con Apple in corso
              </Button>
            </div>
          </div>
        </Example>
      </Section>

      <Section id="ds-oppure" title="Separatore «oppure»">
        <Example caption="Su carta">
          <p className="oppure" data-testid="ds-oppure-carta">
            oppure
          </p>
        </Example>
      </Section>

      <Section id="ds-messaggio-invito" title="Messaggio di chi invita">
        <Example caption="Sopra notte">
          <div className={`tema-notte ${styles.notte}`}>
            <InviteMessage id="ds-messaggio-notte" />
          </div>
        </Example>
        <Example caption="Su carta (computer)">
          <InviteMessage id="ds-messaggio-carta" />
        </Example>
      </Section>

      <Section id="ds-colori-grandi" title="Scelta colore grande">
        <Example caption="Dieci colori, due spenti">
          <ColorChoice
            size="grande"
            aria-label="Il tuo colore"
            value={color}
            onChange={setColor}
            taken={TAKEN}
            data-testid="ds-colori-grandi-gruppo"
          />
        </Example>
      </Section>

      <Section id="ds-tacche-centro" title="Tacche centrate">
        <Example caption="Passo 1 di 2">
          <div data-testid="ds-tacche-centro-esempio">
            <Steps current={1} total={2} centered />
          </div>
        </Example>
      </Section>
    </main>
  );
}
