import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { TodayScene } from "@/components/ui/TodayScene/TodayScene";
import styles from "./gallery.module.css";

// A1a (#534, request #820): the pieces of Oggi without the scene. Shown only
// with ?oggi-a1a=1, in a section of its own, so the reference of the whole
// gallery does not change. The texts here are the gallery's own: the page
// brings its own (`src/components/oggi/messages/it.ts`).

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

function Rows({ prefix }: { prefix: string }) {
  return (
    <div>
      <div className="riga-impegno" data-testid={`${prefix}-riga-1`}>
        <span className="riga-impegno__ora">8:30</span>
        <span className="riga-impegno__testo">
          <span className="riga-impegno__titolo">Scuola Sofia</span>
          <span className="riga-impegno__seconda">La porta Laura</span>
        </span>
      </div>
      <div
        className="adesso"
        role="separator"
        aria-label="Adesso, 15:52"
        data-testid={`${prefix}-adesso`}
      >
        <span className="adesso__ora" aria-hidden="true">
          15:52
        </span>
      </div>
      <div className="riga-impegno">
        <span className="riga-impegno__ora">17:00</span>
        <span className="riga-impegno__testo">
          <span className="riga-impegno__titolo">Nuoto Sofia</span>
          <span className="riga-impegno__seconda">
            La porta Laura, la riprende Marco
          </span>
        </span>
      </div>
    </div>
  );
}

function DayHead({ meta }: { meta: string }) {
  return (
    <div className="testa-giornata">
      <div className="testa-giornata__testo">
        <h3 className="testa-giornata__titolo">La giornata</h3>
        <p className="testa-giornata__meta">{meta}</p>
      </div>
      <a
        href="#oggi-a1a"
        className="btn-icona btn-icona--pieno"
        aria-label="Nuovo impegno"
      >
        <Icon name="plus" size="l" />
      </a>
    </div>
  );
}

function Top({ name }: { name: string }) {
  return (
    <div className="cima-oggi">
      <p className="cima-oggi__data">Martedì 20 ottobre</p>
      <h3 className="cima-oggi__saluto">
        Buon pomeriggio, <b>{name}</b>
      </h3>
    </div>
  );
}

function Counts({
  zero = false,
  testId = "ds-conti",
}: {
  zero?: boolean;
  testId?: string;
}) {
  return (
    <ul className="conti" aria-label="Conti di oggi" data-testid={testId}>
      <li>
        <a
          className={`conti__conto${zero ? " conti__conto--zero" : ""}`}
          href="#oggi-a1a"
        >
          {zero ? null : <span className="conti__numero">3</span>}
          <span className="conti__etichetta">
            {zero ? "Nessun impegno" : "impegni"}
          </span>
        </a>
      </li>
      <li>
        <a className="conti__conto" href="#oggi-a1a">
          <span className="conti__numero">2</span>
          <span className="conti__etichetta">da fare</span>
        </a>
      </li>
      <li>
        <a className="conti__conto" href="#oggi-a1a">
          <span className="conti__numero">7</span>
          <span className="conti__etichetta">in spesa</span>
        </a>
      </li>
    </ul>
  );
}

export function OggiSection() {
  return (
    <section id="oggi-a1a" className={styles.sezione}>
      <h2 className={styles.titolo}>Oggi: cima, conti e giornata (#820)</h2>
      <div className={styles.esempi}>
        <Example caption="cima-oggi e conti · la forma senza scena">
          <Top name="Marco" />
          <Counts />
        </Example>
        <Example caption="conti · con zero la frase va in 600, senza numero">
          <Counts zero testId="ds-conti-zero" />
        </Example>
        <Example caption="testa-giornata, riga impegno e adesso">
          <DayHead meta="restano 2 impegni" />
          <Rows prefix="ds-oggi" />
        </Example>
        <Example caption="giornata-vuota · con azione">
          <section
            className="giornata-vuota"
            aria-labelledby="ds-giornata-libera"
            data-testid="ds-giornata-vuota"
          >
            <h3 className="giornata-vuota__titolo" id="ds-giornata-libera">
              Giornata libera, per ora
            </h3>
            <p className="giornata-vuota__testo">
              Collega il calendario o aggiungi un impegno.
            </p>
            <Button
              variant="quieto"
              href="#oggi-a1a"
              className="giornata-vuota__azione"
            >
              Aggiungi un impegno
            </Button>
          </section>
        </Example>
        <Example caption="giornata-vuota · senza azione (primo giorno)">
          <section
            className="giornata-vuota"
            aria-labelledby="ds-giornata-libera-sola"
          >
            <h3 className="giornata-vuota__titolo" id="ds-giornata-libera-sola">
              Giornata libera, per ora
            </h3>
          </section>
        </Example>
        <Example caption="domani · telefono">
          <section
            className="domani"
            aria-labelledby="ds-domani"
            data-testid="ds-domani"
          >
            <div className="domani__testa">
              <h3 className="domani__titolo" id="ds-domani">
                Domani
              </h3>
              <p className="domani__meta">2 impegni</p>
            </div>
            <div>
              <div className="riga-impegno">
                <span className="riga-impegno__ora">8:30</span>
                <span className="riga-impegno__testo">
                  <span className="riga-impegno__titolo">Scuola Sofia</span>
                  <span className="riga-impegno__seconda">La porta Marco</span>
                </span>
              </div>
              <div className="riga-impegno">
                <span className="riga-impegno__ora">18:00</span>
                <span className="riga-impegno__testo">
                  <span className="riga-impegno__titolo">Cena dai nonni</span>
                  <span className="riga-impegno__seconda">Tutti</span>
                </span>
              </div>
            </div>
            <a className="domani__link" href="#oggi-a1a">
              Vedi tutto domani
            </a>
          </section>
        </Example>
        <Example caption="prossimi-giorni · computer">
          <section
            className="prossimi-giorni"
            aria-labelledby="ds-prossimi"
            data-testid="ds-prossimi-giorni"
          >
            <h3 className="prossimi-giorni__testa" id="ds-prossimi">
              I prossimi giorni
            </h3>
            <div>
              <h4 className="prossimi-giorni__giorno">
                Giovedì 18 <span>domani</span>
              </h4>
              <div className="riga-impegno">
                <span className="riga-impegno__ora">17:00</span>
                <span className="riga-impegno__testo">
                  <span className="riga-impegno__titolo">Nuoto Sofia</span>
                  <span className="riga-impegno__seconda">La porta Laura</span>
                </span>
              </div>
            </div>
            <div>
              <h4 className="prossimi-giorni__giorno">Venerdì 19</h4>
              <p className="prossimi-giorni__vuoto">Niente in programma.</p>
            </div>
            <Button
              variant="quieto"
              href="#oggi-a1a"
              className="prossimi-giorni__azione"
            >
              Apri il calendario
            </Button>
          </section>
        </Example>
        <Example
          caption="fascia-oggi e colonne--oggi · la forma del computer"
          wide
        >
          <div data-testid="ds-fascia-oggi">
            <div className="fascia-oggi">
              <div>
                <Top name="Marco" />
                <Counts testId="ds-conti-fascia" />
              </div>
              <div className="fascia-oggi__scena" aria-hidden="true">
                <TodayScene shape="telefono" moment="pomeriggio" />
              </div>
            </div>
            <div
              className="colonne colonne--oggi"
              data-testid="ds-colonne-oggi"
            >
              <div>
                <DayHead meta="restano 2 impegni" />
                <Rows prefix="ds-colonne" />
              </div>
              <section className="domani" aria-label="Riquadro di casa">
                <div className="domani__testa">
                  <p className="domani__titolo">Da fare</p>
                  <p className="domani__meta">2</p>
                </div>
                <p className="domani__vuoto">Niente da fare per te.</p>
              </section>
              <section className="prossimi-giorni" aria-label="Prossimi giorni">
                <p className="prossimi-giorni__testa">I prossimi giorni</p>
                <div>
                  <p className="prossimi-giorni__giorno">
                    Giovedì 18 <span>domani</span>
                  </p>
                  <p className="prossimi-giorni__vuoto">Niente in programma.</p>
                </div>
              </section>
            </div>
          </div>
        </Example>
      </div>
    </section>
  );
}
