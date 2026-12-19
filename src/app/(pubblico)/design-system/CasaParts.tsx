"use client";

import { useRef, useState, type ReactNode } from "react";
import { ShortcutsProvider } from "@/components/ui/AppFrame/Shortcuts";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { CasaLayout } from "@/components/ui/CasaLayout/CasaLayout";
import { Icon } from "@/components/ui/Icon/Icon";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { List } from "@/components/ui/List/List";
import { CheckRow } from "@/components/ui/List/CheckRow";
import { QuickAddField } from "@/components/ui/QuickAddField/QuickAddField";
import { withPendingInfo } from "@/lib/casa-info";
import styles from "./gallery.module.css";

/**
 * Pieces of Casa 2.0 (#813, S1–S7) for A8 Da fare (#541), then A7 and A9: the
 * group title, the row with the tick, the circle of 28, the quick field in its
 * two forms, the + that turns into a cross, the frame of the computer and the
 * N key. Same structure and texts as the page of Da fare. Shown only with
 * `?casa-2-0=1`, so the reference of the whole gallery does not change.
 * Headings are one level lower than on the page.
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

const noop = () => undefined;

/** The + of the page: opens the phone field, turns into a cross. */
function PlusAndField() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    plus.current?.focus();
  };
  return (
    <div data-testid="ds-casa-piu">
      <div className="titolo-gruppo">
        <h3 className="titolo-gruppo__titolo">
          Da fare <span className="titolo-gruppo__conto">6</span>
        </h3>
        <IconButton
          icon="plus"
          className="btn-icona--pieno"
          aria-label="Aggiungi una cosa da fare"
          expanded={open}
          controls="ds-casa-campo"
          buttonRef={plus}
          onClick={() => {
            setOpen((value) => !value);
            if (!open) window.setTimeout(() => input.current?.focus(), 0);
          }}
          data-testid="ds-casa-piu-bottone"
        />
      </div>
      {open ? (
        <div id="ds-casa-campo">
          <QuickAddField
            layout="telefono"
            label="Aggiungi una cosa da fare"
            placeholder="Cosa c'è da fare?"
            value={text}
            onChange={setText}
            onSubmit={(value) => setAdded((list) => [...list, value])}
            inputRef={input}
            onEscape={close}
            data-testid="ds-casa-campo-telefono-aperto"
          />
        </div>
      ) : null}
      <p className={styles.contatore} data-testid="ds-casa-piu-aggiunte">
        Aggiunte: {added.length > 0 ? added.join(" | ") : "nessuna"}
      </p>
    </div>
  );
}

/** The computer field alone, with its own text: the first one marked with N. */
function LiveComputerField() {
  const [text, setText] = useState("");
  return (
    <QuickAddField
      layout="computer"
      label="Aggiungi una cosa da fare"
      shortcutHint="N"
      value={text}
      onChange={setText}
      onSubmit={noop}
      data-testid="ds-casa-campo-computer"
    />
  );
}

function ComputerColumn({
  offline,
  pending,
}: {
  offline?: boolean;
  pending?: boolean;
}) {
  const [text, setText] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  return (
    <>
      <div className="titolo-gruppo">
        <h3 className="titolo-gruppo__titolo">
          Da fare <span className="titolo-gruppo__conto">3 aperte</span>
        </h3>
      </div>
      <QuickAddField
        layout="computer"
        label="Aggiungi una cosa da fare"
        shortcutHint="N"
        value={text}
        onChange={setText}
        onSubmit={(value) => setAdded((list) => [...list, value])}
        data-testid={offline ? undefined : "ds-casa-campo-computer-cornice"}
      />
      <p
        className={styles.contatore}
        data-testid={
          offline ? "ds-casa-senza-rete-aggiunte" : "ds-casa-cornice-aggiunte"
        }
      >
        Aggiunte: {added.length > 0 ? added.join(" | ") : "nessuna"}
      </p>
      <section className="gruppo-righe">
        <h4 className="titoletto-gruppo">
          Laura<span aria-hidden="true"> · </span>1
          <span className="visivamente-nascosto"> da fare</span>
        </h4>
        <List flush>
          <CheckRow
            checked={false}
            onCheckedChange={noop}
            checkLabel="Segna come fatto: Portare i vetri alla campana"
            title="Portare i vetri alla campana"
            onOpen={noop}
            openLabel="Modifica: Portare i vetri alla campana"
            info={withPendingInfo("Sabato", Boolean(pending))}
          />
        </List>
      </section>
      <section className="gruppo-righe">
        <h4 className="titoletto-gruppo">Fatte questa settimana</h4>
        <List flush>
          <CheckRow
            checked
            done
            onCheckedChange={noop}
            checkLabel="Rimetti da fare: Pagare la mensa"
            title="Pagare la mensa"
            onOpen={noop}
            openLabel="Modifica: Pagare la mensa"
            info="Fatta da Laura, lunedì"
          />
        </List>
      </section>
    </>
  );
}

export function CasaSection() {
  const [checked, setChecked] = useState(false);
  return (
    <ShortcutsProvider>
      <Section id="casa-2-0" title="Casa 2.0 (#813)">
        <Example caption="titoletto-gruppo · «Laura · 3»">
          <section className="gruppo-righe" data-testid="ds-titoletto">
            <h3 className="titoletto-gruppo">
              Laura<span aria-hidden="true"> · </span>3
              <span className="visivamente-nascosto"> da fare</span>
            </h3>
          </section>
        </Example>

        <Example caption="Avatar size=pila · 28 px">
          <div data-testid="ds-avatar-pila">
            <Avatar name="Laura" color="glicine" size="pila" />
          </div>
        </Example>

        <Example caption="CheckRow · da fare, privata, scaduta, in attesa">
          <List flush data-testid="ds-casa-righe">
            <CheckRow
              checked={checked}
              onCheckedChange={setChecked}
              checkLabel={
                checked
                  ? "Rimetti da fare: Chiamare l'idraulico"
                  : "Segna come fatto: Chiamare l'idraulico"
              }
              title="Chiamare l'idraulico"
              onOpen={noop}
              openLabel="Modifica: Chiamare l'idraulico"
              info="Entro venerdì"
              hiddenText=", tocca a Marco"
              people={[{ name: "Marco", color: "pomodoro" }]}
              done={checked}
              data-testid="ds-casa-riga-principale"
            />
            <CheckRow
              checked={false}
              onCheckedChange={noop}
              checkLabel="Segna come fatto: Portare i vetri alla campana"
              title="Portare i vetri alla campana"
              onOpen={noop}
              openLabel="Modifica: Portare i vetri alla campana"
              info="Sabato"
              hiddenText=", toccano a Laura e Marco"
              people={[
                { name: "Laura", color: "glicine" },
                { name: "Marco", color: "pomodoro" },
              ]}
              data-testid="ds-casa-riga-due"
            />
            <CheckRow
              checked={false}
              onCheckedChange={noop}
              checkLabel="Segna come fatto: Rinnovare la tessera della biblioteca"
              title="Rinnovare la tessera della biblioteca"
              onOpen={noop}
              openLabel="Modifica: Rinnovare la tessera della biblioteca"
              locked
              info="Solo tu"
              people={[{ name: "Laura", color: "glicine" }]}
              data-testid="ds-casa-riga-privata"
            />
            <CheckRow
              checked={false}
              onCheckedChange={noop}
              checkLabel="Segna come fatto: Restituire la scala"
              title="Restituire la scala"
              onOpen={noop}
              openLabel="Modifica: Restituire la scala"
              info="Scaduta ieri"
              infoTone="allerta"
              people={[{ name: "Tommaso", color: "cobalto" }]}
              data-testid="ds-casa-riga-scaduta"
            />
            <CheckRow
              checked={false}
              onCheckedChange={noop}
              checkLabel="Segna come fatto: Comprare le pile"
              title="Comprare le pile"
              info={withPendingInfo(undefined, true)}
              data-testid="ds-casa-riga-attesa"
            />
            <CheckRow
              checked
              done
              onCheckedChange={noop}
              checkLabel="Rimetti da fare: Pagare la mensa"
              title="Pagare la mensa"
              onOpen={noop}
              openLabel="Modifica: Pagare la mensa"
              info="Fatta da Laura, lunedì"
              people={[{ name: "Laura", color: "glicine" }]}
              data-testid="ds-casa-riga-fatta"
            />
          </List>
        </Example>

        <Example caption="CheckRow · testo lungo che va a capo">
          <List flush>
            <CheckRow
              checked={false}
              onCheckedChange={noop}
              checkLabel="Segna come fatto: Prenotare la visita dal dentista per tutti e quattro prima della fine del mese"
              title="Prenotare la visita dal dentista per tutti e quattro prima della fine del mese"
              onOpen={noop}
              openLabel="Modifica: Prenotare la visita dal dentista per tutti e quattro prima della fine del mese"
              info="Per Tommaso · entro sabato"
              people={[{ name: "Sofia", color: "salvia" }]}
              data-testid="ds-casa-riga-lunga"
            />
          </List>
        </Example>

        <Example caption="QuickAddField · telefono (56, senza + dentro)">
          <QuickAddField
            layout="telefono"
            label="Aggiungi una cosa da fare"
            placeholder="Cosa c'è da fare?"
            value=""
            onChange={noop}
            onSubmit={noop}
            data-testid="ds-casa-campo-telefono"
          />
        </Example>

        <Example caption="QuickAddField · computer (48, + e tasto N)">
          <LiveComputerField />
        </Example>

        <Example caption="Il + pieno che ruota in × · campo del telefono">
          <PlusAndField />
        </Example>

        <Example caption="IconButton expanded · senza + (una sola icona)">
          <div data-testid="ds-casa-espanso-altro">
            <IconButton
              icon="chevron-down"
              aria-label="Mostra le cose fatte"
              expanded={false}
              onClick={noop}
            />
          </div>
        </Example>

        <Example caption="Icone nuove">
          <p data-testid="ds-casa-icone">
            <Icon name="list-checks" size="l" />{" "}
            <Icon name="alarm-clock" size="l" />
          </p>
        </Example>

        <Example caption="CasaLayout · computer, Da fare" wide>
          <div data-testid="ds-casa-cornice">
            <CasaLayout
              current="da-fare"
              entries={[
                { key: "spesa", href: "/casa/spesa", sub: "6 da prendere" },
                { key: "da-fare", href: "/casa/da-fare", sub: "3 aperte" },
                {
                  key: "scadenze",
                  href: "/casa/scadenze",
                  sub: "La prossima tra 6 giorni",
                },
                { key: "liste", href: "/casa/liste", sub: "5 liste" },
              ]}
            >
              <ComputerColumn />
            </CasaLayout>
          </div>
        </Example>

        <Example caption="CasaLayout · caricamento e senza rete" wide>
          <div data-testid="ds-casa-cornice-senza-rete">
            <CasaLayout
              current="da-fare"
              offline
              entries={[
                { key: "spesa", href: "/casa/spesa", sub: null },
                { key: "da-fare", href: "/casa/da-fare", sub: null },
                { key: "scadenze", href: "/casa/scadenze", sub: null },
              ]}
            >
              <ComputerColumn offline pending />
            </CasaLayout>
          </div>
        </Example>
      </Section>
    </ShortcutsProvider>
  );
}
