"use client";

import { useState, type ReactNode } from "react";
import {
  BarActionProvider,
  BarSubtitle,
} from "@/components/ui/AppFrame/BarAction";
import { DesktopBar } from "@/components/ui/AppFrame/DesktopBar";
import { NestProvider } from "@/components/ui/AppFrame/NestProvider";
import { NotificationCountProvider } from "@/components/ui/AppFrame/NotificationCount";
import { Button } from "@/components/ui/Button/Button";
import {
  ColorChoice,
  type ChoosableColor,
  type TakenColor,
} from "@/components/ui/ColorChoice/ColorChoice";
import { TextField } from "@/components/ui/Field/Field";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { AddMemberSheet } from "@/components/ui/MemberSheet/AddMemberSheet";
import { Sheet, SheetFooterGroups } from "@/components/ui/Sheet/Sheet";
import styles from "./gallery.module.css";

/**
 * Pieces shared by «Il tuo Nest» (#618): subtitle of the bar, window of the
 * computer, row with the circle, group title, box, sheet «Aggiungi una
 * persona o un animale». Same structure and texts as the page (A13).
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

const TAKEN: ReadonlyArray<TakenColor> = [
  { color: "pomodoro", by: "Marco" },
  { color: "glicine", by: "Laura" },
];

type Opened = "figlio" | "animale" | null;

export function IlTuoNestSection() {
  const [invite, setInvite] = useState(false);
  const [add, setAdd] = useState<Opened>(null);
  const [color, setColor] = useState<ChoosableColor>("glicine");

  return (
    <Section id="il-tuo-nest" title="Il tuo Nest (#618)">
      <Example caption="BarSubtitle · barra da computer" wide>
        <div data-testid="ds-barra-sottotitolo">
          <NestProvider
            nestName={null}
            members={[{ name: "Marco", color: "pomodoro" }]}
            me={{ name: "Marco", color: "pomodoro" }}
            startLens="io"
            defaultVisibility="household"
          >
            <NotificationCountProvider initialCount={0}>
              <BarActionProvider>
                <DesktopBar pathname="/nest" />
                <BarSubtitle>
                  Casa Bianchi · 4 persone, 2 animali, 1 invito in attesa
                </BarSubtitle>
              </BarActionProvider>
            </NotificationCountProvider>
          </NestProvider>
        </div>
      </Example>

      <Example caption="Sheet · layout finestra">
        <Button
          variant="secondary"
          aria-haspopup="dialog"
          data-testid="ds-finestra-invito"
          onClick={() => setInvite(true)}
        >
          Apri la finestra
        </Button>
        <Sheet
          open={invite}
          onClose={() => setInvite(false)}
          layout="finestra"
          title="Chi vuoi invitare?"
          footer={
            <SheetFooterGroups
              start={<Button variant="link">Copia il link</Button>}
            >
              <Button variant="secondary" onClick={() => setInvite(false)}>
                Annulla
              </Button>
              <Button>Manda l&apos;invito</Button>
            </SheetFooterGroups>
          }
        >
          <p className="t-corpo t-secondario">
            Riceve un link, sceglie come entrare ed è in casa. Non serve che
            abbia già l&apos;app.
          </p>
          <TextField label="Come si chiama" defaultValue="Laura" />
          <div className="campo">
            <span className="campo__etichetta">Il suo colore</span>
            <ColorChoice
              aria-label="Il suo colore"
              alignStart
              value={color}
              onChange={setColor}
              taken={TAKEN}
            />
            <p className="campo__aiuto">
              Il link vale 7 giorni e per una persona sola.
            </p>
          </div>
        </Sheet>
      </Example>

      <Example caption="ListRow · avatar">
        <List flush data-testid="ds-riga-persona">
          <ListRow
            href="#"
            avatar={{ name: "Sofia", color: "salvia" }}
            title="Sofia"
            text="9 anni"
            arrow
          />
        </List>
      </Example>

      <Example caption="titolo-gruppo · con il +">
        <div className="titolo-gruppo" data-testid="ds-titolo-gruppo">
          <h2 className="titolo-gruppo__titolo">
            Persone <span className="titolo-gruppo__conto">4</span>
          </h2>
          <button
            type="button"
            className="btn-icona btn-icona--pieno"
            aria-label="Invita una persona"
          >
            <Icon name="plus" size="l" />
          </button>
        </div>
      </Example>

      <Example caption="titolo-gruppo · senza il +">
        <div className="titolo-gruppo" data-testid="ds-titolo-gruppo-semplice">
          <h2 className="titolo-gruppo__titolo">
            Animali <span className="titolo-gruppo__conto">2</span>
          </h2>
        </div>
      </Example>

      <Example caption="riquadro-nest · solo tu">
        <div className="riquadro-nest" data-testid="ds-riquadro-nest">
          <Icon name="users" size="l" />
          <h3 className="riquadro-nest__titolo">Per ora ci sei solo tu</h3>
          <p className="riquadro-nest__testo">
            Invita chi vive con te: riceve un link ed entra. I figli e gli
            animali si aggiungono senza invito, li gestite voi.
          </p>
        </div>
      </Example>

      <Example caption="AddMemberSheet · figlia, animale">
        <div className={styles.riga}>
          <Button
            variant="secondary"
            aria-haspopup="dialog"
            data-testid="ds-aggiungi-figlio"
            onClick={() => setAdd("figlio")}
          >
            Aggiungi Sofia
          </Button>
          <Button
            variant="secondary"
            aria-haspopup="dialog"
            data-testid="ds-aggiungi-animale-errore"
            onClick={() => setAdd("animale")}
          >
            Aggiungi un animale
          </Button>
        </div>
        <AddMemberSheet
          open={add !== null}
          onClose={() => setAdd(null)}
          defaultKind={add === "animale" ? "pet" : "child"}
          taken={TAKEN}
          initialValues={
            add === "animale"
              ? { color: "zafferano", species: "dog" }
              : { name: "Sofia", birthDate: "2017-05-14", color: "salvia" }
          }
          onSave={() => Promise.resolve({ ok: true })}
        />
      </Example>

      <Example caption="Icone nuove" wide>
        <div className={styles.riga} data-testid="ds-icone-il-tuo-nest">
          {(
            [
              "dog",
              "cat",
              "message-circle",
              "message-square",
              "mail",
              "flag",
            ] as const
          ).map((name) => (
            <Icon key={name} name={name} size="l" />
          ))}
        </div>
      </Example>
    </Section>
  );
}
