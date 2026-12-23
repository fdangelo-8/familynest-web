"use client";

import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Checkbox } from "@/components/ui/Checkbox/Checkbox";
import { Icon } from "@/components/ui/Icon/Icon";
import styles from "./gallery.module.css";

// A1b (#534, request #1002): the home tiles of Oggi and «Personalizza Oggi».
// Shown only with ?oggi-a1b=1, in a section of its own, so the reference of
// the whole gallery does not change. The texts are the ones of the page
// (docs/specifiche/534-oggi.md §5 and §6, docs/specifiche/534-oggi-grafica.md).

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

function PlusButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="riquadro-casa__aggiungi"
      aria-label={label}
    >
      <Icon name="plus" size="l" />
    </button>
  );
}

/** The text of a row is the link, as in the page. */
function RowText({ title, info }: { title: string; info?: string }) {
  return (
    <a className="riquadro-casa__testo" href="#oggi-a1b">
      <span className="riquadro-casa__riga-titolo">{title}</span>
      {info ? <span className="riquadro-casa__riga-info">{info}</span> : null}
    </a>
  );
}

type CheckRow = { id: string; title: string; info?: string; who: string };

/** Rows with the round box: a full box marks the row as done. */
function CheckRows({
  rows,
  initialDone,
  label,
}: {
  rows: CheckRow[];
  initialDone?: string;
  label: (title: string) => string;
}) {
  const [done, setDone] = useState<Record<string, boolean>>(
    initialDone ? { [initialDone]: true } : {},
  );
  return (
    <ul className="riquadro-casa__righe">
      {rows.map((row) => (
        <li
          key={row.id}
          className={done[row.id] ? "riquadro-casa__riga--fatta" : undefined}
        >
          <Checkbox
            variant="round"
            checked={done[row.id] === true}
            onChange={(value) =>
              setDone((current) => ({ ...current, [row.id]: value }))
            }
            aria-label={label(row.title)}
          />
          <RowText title={row.title} info={row.info} />
          <Avatar
            name={row.who}
            color={row.who === "Laura" ? "glicine" : "pomodoro"}
            size="pila"
          />
        </li>
      ))}
    </ul>
  );
}

const SHOPPING: CheckRow[] = [
  { id: "latte", title: "Latte intero", info: "2 bottiglie", who: "Laura" },
  { id: "pane", title: "Pane integrale", who: "Marco" },
  { id: "uova", title: "Uova", info: "Una confezione da 6", who: "Laura" },
];

const HOUSE_TODOS: CheckRow[] = [
  {
    id: "mensa",
    title: "Pagare la mensa",
    info: "Entro venerdì",
    who: "Laura",
  },
  {
    id: "idraulico",
    title: "Chiamare l'idraulico",
    info: "Entro venerdì",
    who: "Marco",
  },
];

function ShoppingTile() {
  return (
    <section
      className="riquadro-casa"
      aria-labelledby="ds-riquadro-spesa"
      data-testid="ds-riquadro-spesa"
    >
      <div className="riquadro-casa__testa">
        <h3 className="riquadro-casa__titolo" id="ds-riquadro-spesa">
          Spesa <span className="riquadro-casa__conto">6</span>
        </h3>
        <PlusButton label="Aggiungi alla spesa" />
      </div>
      <CheckRows
        rows={SHOPPING}
        initialDone="uova"
        label={(title) => `Segna «${title}» come preso`}
      />
      <a className="riquadro-casa__altre" href="#oggi-a1b">
        Altre 3 cose
      </a>
    </section>
  );
}

/** A tile without «Altre»: the last row enters the padding of the tile. */
function HouseTodosTile() {
  return (
    <section
      className="riquadro-casa"
      aria-labelledby="ds-riquadro-da-fare"
      data-testid="ds-riquadro-da-fare"
    >
      <div className="riquadro-casa__testa">
        <h3 className="riquadro-casa__titolo" id="ds-riquadro-da-fare">
          Da fare in casa{" "}
          <span className="riquadro-casa__conto">2 da fare</span>
        </h3>
        <PlusButton label="Aggiungi a Da fare in casa" />
      </div>
      <CheckRows
        rows={HOUSE_TODOS}
        label={(title) => `Segna fatto: ${title}`}
      />
    </section>
  );
}

function DeadlinesTile() {
  return (
    <section
      className="riquadro-casa"
      aria-labelledby="ds-riquadro-scadenze"
      data-testid="ds-riquadro-scadenze"
    >
      <div className="riquadro-casa__testa">
        <h3 className="riquadro-casa__titolo" id="ds-riquadro-scadenze">
          Scadenze <span className="riquadro-casa__conto">2</span>
        </h3>
        <PlusButton label="Aggiungi una scadenza" />
      </div>
      <ul className="riquadro-casa__righe">
        <li>
          <span className="riga-lista__data">
            <span className="riga-lista__data-giorno">mar</span>
            <span className="riga-lista__data-numero">24</span>
          </span>
          <RowText title="Antiparassitario di Biscotto" info="Ogni mese" />
          <Avatar name="Biscotto" color="zafferano" size="pila" />
          <Icon name="chevron-right" className="riga-lista__freccia" />
        </li>
        <li>
          <span className="riga-lista__data">
            <span className="riga-lista__data-giorno">lun</span>
            <span className="riga-lista__data-numero">30</span>
          </span>
          <RowText title="Bollo auto" />
          <Icon name="chevron-right" className="riga-lista__freccia" />
        </li>
      </ul>
    </section>
  );
}

function CountOnlyTile() {
  return (
    <section
      className="riquadro-casa riquadro-casa--solo-conto"
      aria-labelledby="ds-riquadro-conto"
      data-testid="ds-riquadro-solo-conto"
    >
      <a href="#oggi-a1b">
        <span className="riquadro-casa__titolo" id="ds-riquadro-conto">
          Scadenze · 2
        </span>
        <Icon name="chevron-right" className="riga-lista__freccia" />
      </a>
    </section>
  );
}

type PersonalizeRow = {
  id: string;
  title: string;
  info: string;
  size?: string;
};

const IN_TODAY: PersonalizeRow[] = [
  {
    id: "giornata",
    title: "La giornata",
    info: "Sempre in cima",
    size: "Esteso",
  },
  {
    id: "mie",
    title: "Le mie cose",
    info: "Le cose da fare che toccano a te",
    size: "Esteso",
  },
  { id: "spesa", title: "Spesa", info: "Le prime tre cose", size: "Esteso" },
  {
    id: "scadenze",
    title: "Scadenze",
    info: "Le prossime due",
    size: "Solo il conto",
  },
  { id: "stasera", title: "Stasera", info: "Il pasto di oggi", size: "Esteso" },
];

const NOT_IN_TODAY: PersonalizeRow[] = [
  { id: "animali", title: "Animali", info: "Cibo e passeggiate di oggi" },
  { id: "compleanni", title: "Compleanni", info: "Il prossimo" },
  {
    id: "insieme",
    title: "Tempo insieme",
    info: "Quando siete liberi insieme",
  },
];

function PersonalizeGroups() {
  const describedBy = "ds-personalizza-aiuto";
  return (
    <div>
      <p id={describedBy} hidden>
        Spazio per prendere, frecce per spostare, Spazio per lasciare, Esc per
        annullare
      </p>
      <section
        className="gruppo-personalizza"
        aria-labelledby="ds-in-oggi"
        data-testid="ds-gruppo-in-oggi"
      >
        <h3 className="gruppo-personalizza__titolo" id="ds-in-oggi">
          In Oggi <span className="gruppo-personalizza__conto">5</span>
        </h3>
        <ul className="gruppo-personalizza__righe">
          {IN_TODAY.map((row) => (
            <li
              key={row.id}
              className={
                row.id === "spesa"
                  ? "riga-personalizza riga-personalizza--presa"
                  : "riga-personalizza"
              }
              data-testid={`ds-personalizza-${row.id}`}
            >
              <button
                type="button"
                className="riga-personalizza__maniglia"
                aria-label={`Sposta ${row.title}`}
                aria-describedby={describedBy}
              >
                <Icon name="grip-vertical" size="l" />
              </button>
              <span className="riga-personalizza__testo">
                <span className="riga-personalizza__titolo">{row.title}</span>
                <span className="riga-personalizza__info">{row.info}</span>
              </span>
              <button
                type="button"
                className="riga-personalizza__misura"
                aria-label={`Misura di ${row.title}: ${row.size}`}
              >
                {row.size}
                <Icon name="chevron-right" />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section
        className="gruppo-personalizza"
        aria-labelledby="ds-non-in-oggi"
        data-testid="ds-gruppo-non-in-oggi"
      >
        <h3 className="gruppo-personalizza__titolo" id="ds-non-in-oggi">
          Non in Oggi <span className="gruppo-personalizza__conto">3</span>
        </h3>
        <ul className="gruppo-personalizza__righe">
          {NOT_IN_TODAY.map((row) => (
            <li className="riga-personalizza" key={row.id}>
              <button
                type="button"
                className="riga-personalizza__aggiungi"
                aria-label={`Metti ${row.title} in Oggi`}
              >
                <Icon name="plus" size="l" />
              </button>
              <span className="riga-personalizza__testo">
                <span className="riga-personalizza__titolo">{row.title}</span>
                <span className="riga-personalizza__info">{row.info}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function OggiA1bSection() {
  return (
    <section id="oggi-a1b" className={styles.sezione}>
      <h2 className={styles.titolo}>
        Oggi: riquadri di casa e Personalizza (#1002)
      </h2>
      <div className={styles.esempi}>
        <Example caption="riquadri-casa · i riquadri di Oggi">
          <div className="riquadri-casa">
            <ShoppingTile />
            <HouseTodosTile />
            <DeadlinesTile />
            <CountOnlyTile />
          </div>
        </Example>
        <Example caption="gruppo-personalizza e riga-personalizza · riga presa">
          <PersonalizeGroups />
        </Example>
      </div>
    </section>
  );
}
