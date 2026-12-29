"use client";

import { useState, type ReactNode } from "react";
import { SchoolBand } from "@/components/calendario-computer/SchoolBand";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { Tooltip } from "@/components/ui/Tooltip/Tooltip";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import styles from "./gallery.module.css";

/**
 * Pieces of the calendar on the computer (A4c, #671, request #796): the
 * balloon of an «impegno», the toast with an action, the week block, the
 * weekend strip, the lanes made of blocks. Same structure and texts as the
 * page. Shown only with `?calendario-computer=1`, so the reference of the whole
 * gallery does not change. Headings are one level lower than on the page.
 */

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
    <section id={id} className={styles.sezione}>
      <h2 className={styles.titolo}>{title}</h2>
      <div className={styles.esempi}>{children}</div>
    </section>
  );
}

function Example({
  caption,
  children,
  wide = false,
}: {
  caption: string;
  children: ReactNode;
  wide?: boolean;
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

const WEEK_DAYS = [
  { short: "Lun", number: 8 },
  { short: "Mar", number: 9 },
  { short: "Mer", number: 10 },
  { short: "Gio", number: 11 },
  { short: "Ven", number: 12 },
];

const HOURS = Array.from({ length: 24 }, (_, i) => `${i}:00`);

function BalloonAndToast() {
  const toast = useToast();
  const [opened, setOpened] = useState(0);
  const [closed, setClosed] = useState(0);
  return (
    <>
      <Example caption="Tooltip variant=impegno">
        <Tooltip
          variant="impegno"
          label="Riunione di progetto"
          detail="Mercoledì 9, 9:30–11:00 · alla stessa ora di «Dentista»"
        >
          <Button variant="secondary" data-testid="fumetto-impegno-prova">
            Riunione di progetto
          </Button>
        </Tooltip>
      </Example>
      <Example caption="Tooltip impegno · area che scorre">
        <div className={styles.areaScorrevole} data-testid="area-scorrevole">
          {[1, 2, 3, 4, 5].map((n) => (
            <Button
              key={n}
              variant="secondary"
              data-testid={`area-scorrevole-${n}`}
            >
              {`Voce ${n}`}
            </Button>
          ))}
          <Tooltip
            variant="impegno"
            label="Nuoto Sofia"
            detail="Giovedì 10, 17:00–18:00"
          >
            <Button variant="secondary" data-testid="area-scorrevole-fine">
              Nuoto Sofia
            </Button>
          </Tooltip>
        </div>
      </Example>
      <Example caption="toast · con un'azione a testo libero">
        <div className={styles.riga}>
          <Button
            variant="secondary"
            data-testid="toast-azione-mostra"
            onClick={() =>
              toast.showToast({
                text: "Copiato. Incollalo dove vuoi.",
                action: {
                  label: "Apri WhatsApp",
                  onClick: () => setOpened((n) => n + 1),
                },
                onClose: () => setClosed((n) => n + 1),
              })
            }
          >
            Mostra toast con azione
          </Button>
          <span className={styles.contatore} data-testid="toast-azione-aperta">
            Aperto: {opened}
          </span>
          <span className={styles.contatore} data-testid="toast-azione-chiuso">
            Chiuso: {closed}
          </span>
        </div>
      </Example>
    </>
  );
}

const BLOCK =
  "blocco-orario blocco-orario--giorno blocco-orario--settimana col-1 largo-1";

const at = (hour: number, hours: number, quarters = 0) =>
  `posto ora-${hour} quarto-0 dura-${hours} dura-q-${quarters}`;

const WEEKEND = [
  {
    name: "Sabato 13",
    short: "sab",
    number: 13,
    count: 2,
    place: "prima",
  },
  {
    name: "Domenica 14",
    short: "dom",
    number: 14,
    count: 1,
    place: "seconda",
  },
];

function WeekGrid() {
  return (
    <div
      className="griglia-settimana griglia-settimana--computer griglia-settimana--strisce"
      data-testid="settimana-esempio"
    >
      <div className="griglia-settimana__teste">
        <div className="griglia-settimana__angolo" aria-hidden="true" />
        {WEEK_DAYS.map((day) => (
          <div
            key={day.short}
            className={`griglia-settimana__giorno${day.number === 10 ? " is-oggi" : ""}`}
          >
            <span className="griglia-settimana__nome">
              {day.short.toLowerCase()}
            </span>{" "}
            <span className="griglia-settimana__numero">{day.number}</span>
          </div>
        ))}
        {WEEKEND.map((day) => (
          <div
            key={day.short}
            className={`griglia-settimana__striscia-testa griglia-settimana__striscia-testa--${day.place}`}
            aria-hidden="true"
            data-testid="striscia-testa-esempio"
          >
            <span className="griglia-settimana__nome">{day.short}</span>
            <span className="griglia-settimana__numero">{day.number}</span>
          </div>
        ))}
      </div>
      <div className="griglia-settimana__ore">
        <div className="colonna-ore" aria-hidden="true">
          {HOURS.map((h) => (
            <span key={h} className="colonna-ore__ora">
              {h}
            </span>
          ))}
        </div>
        <div
          className="griglia-settimana__colonna ore-24 persone-1"
          data-testid="colonna-esempio"
        >
          <a
            className={`${BLOCK} membro-salvia ${at(9, 0, 1)}`}
            href="#calendario-computer"
            data-testid="blocco-15-minuti"
          >
            <span className="blocco-orario__ora">9:00–9:15</span>
            <span className="blocco-orario__titolo">Medico</span>
          </a>
        </div>
        <div className="griglia-settimana__colonna ore-24 persone-1">
          <a
            className={`${BLOCK} membro-glicine ${at(10, 1)}`}
            href="#calendario-computer"
            data-testid="blocco-titolo-lungo"
          >
            <span className="blocco-orario__ora">10:00–11:00</span>
            <span className="blocco-orario__titolo">
              Riunione di progetto con le famiglie della classe e le maestre
            </span>
          </a>
          <a
            className={`${BLOCK} blocco-orario--affiancato blocco-orario--stessa-ora membro-salvia parte-2-1 ${at(16, 1)}`}
            href="#calendario-computer"
          >
            <span className="blocco-orario__ora">16:00</span>
            <span className="blocco-orario__titolo">Riunione lunga</span>
          </a>
          <a
            className={`blocco-orario__altri col-1 largo-1 blocco-orario__altri--stessa-ora parte-2-2 ${at(16, 1)}`}
            href="#calendario-computer"
            aria-label="altri 2, alla stessa ora"
          >
            altri 2
          </a>
        </div>
        <div className="griglia-settimana__colonna is-oggi ore-24 persone-1">
          <a
            className={`${BLOCK} blocco-orario--affiancato blocco-orario--stessa-ora membro-pomodoro parte-2-1 ${at(11, 1)}`}
            href="#calendario-computer"
          >
            <span className="blocco-orario__ora">11:00</span>
            <span className="blocco-orario__titolo">Dentista</span>
          </a>
          <a
            className={`${BLOCK} blocco-orario--affiancato blocco-orario--stessa-ora membro-cobalto parte-2-2 ${at(11, 1)}`}
            href="#calendario-computer"
          >
            <span className="blocco-orario__ora">11:00</span>
            <span className="blocco-orario__titolo">
              Riunione di condominio
            </span>
          </a>
        </div>
        <div className="griglia-settimana__colonna ore-24 persone-1">
          <a
            className={`${BLOCK} membro-salvia ${at(14, 2)}`}
            href="#calendario-computer"
            aria-current="true"
            data-testid="blocco-aperto"
          >
            <span className="blocco-orario__ora">14:00–16:00</span>
            <span className="blocco-orario__titolo">Nuoto</span>
          </a>
        </div>
        <div className="griglia-settimana__colonna ore-24 persone-1" />
        {/* After Friday in the reading and Tab order; the place is in the CSS */}
        {WEEKEND.map((day) => (
          <button
            key={day.short}
            type="button"
            className={`griglia-settimana__striscia griglia-settimana__striscia--${day.place} ore-24`}
            data-testid="striscia-esempio"
          >
            <VisuallyHidden>{`${day.name}, ${day.count} ${day.count === 1 ? "impegno" : "impegni"}. Apri il fine settimana`}</VisuallyHidden>
            <span
              className={`griglia-settimana__segno griglia-settimana__segno--1 membro-pomodoro ${at(10, 1)}`}
              aria-hidden="true"
              data-testid="segno-esempio"
            />
            {day.count > 1 ? (
              <span
                className={`griglia-settimana__segno griglia-settimana__segno--1 membro-cobalto ${at(15, 1)}`}
                aria-hidden="true"
              />
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}

function School() {
  return (
    <div
      className="giorno-computer"
      data-testid="fascia-scuola-esempio"
      role="region"
      aria-label="Esempio della scuola nel Giorno"
      tabIndex={0}
    >
      <div className="giorno-computer__riga">
        <div className="giorno-computer__colonne">
          <div className="giorno-computer__colonna ore-24 persone-1">
            <SchoolBand
              name="Sofia"
              colorClass="membro-salvia"
              band={{ range: "8:30–16:30", from: 34, to: 66 }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function Lanes() {
  return (
    <div className="corsie corsie--blocchi" data-testid="corsie-esempio">
      <table className="corsie__tabella">
        <thead>
          <tr>
            <th scope="col" className="corsie__angolo">
              <VisuallyHidden>Persona</VisuallyHidden>
            </th>
            {WEEK_DAYS.concat([
              { short: "Sab", number: 13 },
              { short: "Dom", number: 14 },
            ]).map((day) => (
              <th
                key={day.short}
                scope="col"
                className={`corsie__giorno${day.number === 10 ? " is-oggi" : ""}`}
              >
                <span className="corsie__giorno-riga">
                  <span className="corsie__giorno-nome">
                    {day.short.toLowerCase()}
                  </span>{" "}
                  <span className="corsie__giorno-numero">{day.number}</span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[
            { name: "Marco", color: "pomodoro" as const },
            { name: "Laura", color: "glicine" as const },
          ].map((person, row) => (
            <tr key={person.name} className="corsie__riga">
              <th scope="row" className="corsie__persona">
                <span className="corsie__persona-riga">
                  <Avatar name={person.name} color={person.color} size="s" />
                  <span className="corsie__persona-nome">{person.name}</span>
                </span>
              </th>
              {[8, 9, 10, 11, 12, 13, 14].map((day) => (
                <td
                  key={day}
                  className={`corsie__cella${day === 10 ? " is-oggi" : ""}`}
                >
                  <div className="corsie__schede">
                    {day === 9 && row === 0 ? (
                      <button
                        type="button"
                        className={`corsie__scheda membro-${person.color}`}
                        data-testid="scheda-esempio"
                      >
                        <span className="corsie__scheda-titolo">
                          Riunione di progetto con le famiglie
                        </span>
                        <span className="corsie__scheda-ora">9:30</span>
                      </button>
                    ) : null}
                    {day === 11 && row === 0
                      ? [
                          { title: "Nuoto", time: "17:00" },
                          { title: "Dentista", time: "17:30" },
                        ].map((card) => (
                          <button
                            key={card.title}
                            type="button"
                            className={`corsie__scheda corsie__scheda--stessa-ora membro-${person.color}`}
                          >
                            <span className="corsie__scheda-titolo">
                              {card.title}
                            </span>
                            <span className="corsie__scheda-ora">
                              {card.time}
                            </span>
                          </button>
                        ))
                      : null}
                    {day === 10 && row === 1 ? (
                      <div
                        className="corsie__scheda corsie__scheda--occupato"
                        data-testid="scheda-occupato"
                      >
                        <span className="corsie__scheda-titolo">Occupato</span>
                        <span className="corsie__scheda-ora">9:30–11:00</span>
                      </div>
                    ) : null}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CalendarioComputerSection() {
  return (
    <Section
      id="calendario-computer"
      title="Calendario su computer (A4c, #796)"
    >
      <BalloonAndToast />
      <Example caption="settimana · blocchi e strisce" wide>
        <WeekGrid />
      </Example>
      <Example caption="corsie--blocchi" wide>
        <Lanes />
      </Example>
      <Example caption="fascia-scuola">
        <School />
      </Example>
    </Section>
  );
}
