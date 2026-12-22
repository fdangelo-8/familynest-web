"use client";

import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Icon, type IconName } from "@/components/ui/Icon/Icon";
import { List, ListRow, ValueRow } from "@/components/ui/List/List";
import { Tag } from "@/components/ui/Tag/Tag";
import styles from "./gallery.module.css";

/**
 * Pieces shared by A15 · Liste desideri (#548), issue #865: the date column of
 * a row, the head of a person with the 56 px circle, the quiet label
 * «Prenotato», the still box with an icon, the value row with a help line and
 * an outside link «Apri», and the five new icons. Same structure and texts as
 * the pages (docs/specifiche/548-liste-desideri-grafica.md).
 */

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

const NEW_ICONS: readonly IconName[] = [
  "share",
  "book",
  "shirt",
  "volleyball",
  "star",
];

export function WishlistPartsSection() {
  return (
    <section id="liste-desideri" className={styles.sezione}>
      <h2 className={styles.titolo}>Liste desideri (#865)</h2>
      <div className={styles.esempi}>
        <Example caption="ListRow date · righe ferme" wide>
          <div data-testid="ds-riga-data">
            <List flush>
              <ListRow
                date={{ weekday: "ven", day: "24" }}
                title="Compleanno di Sofia"
              />
              <ListRow date={{ weekday: "gio", day: "25" }} title="Natale" />
            </List>
          </div>
        </Example>

        <Example caption="ListRow current · riga scelta" wide>
          <div data-testid="ds-riga-corrente">
            <List
              flush
              className="liste-desideri__figli liste-desideri__figli--colonna"
            >
              <ListRow
                href="#liste-desideri"
                avatar={{ name: "Bruna", color: "pomodoro" }}
                title="Bruna"
                text="3 idee · non ancora condivisa"
                arrow={false}
                current="true"
              />
              <ListRow
                href="#liste-desideri"
                avatar={{ name: "Dario", color: "pomodoro" }}
                title="Dario"
                text="Ancora nessuna idea"
                arrow={false}
              />
            </List>
          </div>
        </Example>

        <Example caption="testa-persona--media · pallino da 56">
          <div
            className="testa-persona testa-persona--media"
            data-testid="ds-testa-media"
          >
            <Avatar name="Sofia" color="pomodoro" size="xl" nameShown />
            <div className="testa-persona__testi">
              <p className="testa-persona__nome">Sofia</p>
              <p className="testa-persona__sotto">Idee per il compleanno</p>
            </div>
          </div>
        </Example>

        <Example caption="Tag quieta · «Prenotato»" wide>
          <div data-testid="ds-etichetta-quieta">
            <List flush>
              <ListRow
                icon="book"
                title="Il libro dei dinosauri"
                text="Con le figure grandi"
                tag="Prenotato"
                tagVariant="quieta"
                arrow
                href="#idea"
              />
            </List>
            <p className={styles.riga}>
              <Tag variant="quieta">Prenotato</Tag>
            </p>
          </div>
        </Example>

        <Example caption="riquadro-nest--icona · prenotata">
          <div
            className="riquadro-nest riquadro-nest--icona"
            data-testid="ds-riquadro-icona"
          >
            <Icon name="gift" size="l" />
            <p className="riquadro-nest__testo">
              Qualcuno ci sta già pensando. Per non rovinare la sorpresa, non
              vedi chi.
            </p>
          </div>
        </Example>

        <Example caption="ValueRow · aiuto e «Apri»" wide>
          <div data-testid="ds-valori-aiuto">
            <List flush>
              <ValueRow
                label="Solo per noi"
                value="Taglia 7 anni"
                help="Non si vede dal link."
              />
              <ValueRow
                label="Dove"
                value="Esselunga"
                action="open"
                openHref="https://www.esselunga.it/"
                openLabel="Apri Esselunga, si apre in una nuova scheda"
              />
            </List>
          </div>
        </Example>

        <Example caption="Icone nuove" wide>
          <div className={styles.riga} data-testid="ds-icone-desideri">
            {NEW_ICONS.map((name) => (
              <Icon key={name} name={name} size="l" />
            ))}
          </div>
        </Example>
      </div>
    </section>
  );
}
