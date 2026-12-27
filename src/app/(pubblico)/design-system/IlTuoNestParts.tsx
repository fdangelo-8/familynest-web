"use client";

import { useState, type ReactNode } from "react";
import {
  BarAction,
  BarActionProvider,
  BarSubtitle,
} from "@/components/ui/AppFrame/BarAction";
import { DesktopBar } from "@/components/ui/AppFrame/DesktopBar";
import { PhoneHeader } from "@/components/ui/AppFrame/PhoneHeader";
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
import {
  AddMemberSheet,
  type AddMemberResult,
  type AddMemberValues,
} from "@/components/ui/MemberSheet/AddMemberSheet";
import { brandText, yourNest } from "@/lib/brand";
import { addDaysToDayKey, todayKeyInRome } from "@/lib/datetime";
import { Sheet, SheetFooterGroups } from "@/components/ui/Sheet/Sheet";
import { Tag } from "@/components/ui/Tag/Tag";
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

/** The tavola of the pet sheet: Corallo, Glicine, Menta and Blu are taken. */
const TAKEN_PET: ReadonlyArray<TakenColor> = [
  ...TAKEN,
  { color: "salvia", by: "Sofia" },
  { color: "cobalto", by: "Tommaso" },
];

/**
 * Over 120 characters: the line must wrap under the title, never be cut. It is
 * long enough to need two lines even at 900 px, once «Cerca» has shrunk to
 * its minimum (#876).
 */
const LONG_SUBTITLE =
  "Casa Bianchi con una riga molto lunga per provare che il testo non viene mai tagliato, nemmeno quando manca lo spazio qui, e che la barra cresce invece di coprire altro: la riga va sotto il titolo e prosegue a capo";

function BarExample({
  testId,
  text,
  invite = false,
}: {
  testId: string;
  /** `null`: the loading skeleton of the line (#876) */
  text: string | null;
  /** With the primary action «Invita una persona» (#797) */
  invite?: boolean;
}) {
  return (
    <div data-testid={testId}>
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
            {text === null ? (
              <BarSubtitle loading />
            ) : (
              <BarSubtitle>{text}</BarSubtitle>
            )}
            {invite ? (
              <BarAction
                variant="primary"
                icon="plus"
                label="Invita una persona"
                aria-haspopup="dialog"
                onClick={() => undefined}
              />
            ) : null}
          </BarActionProvider>
        </NotificationCountProvider>
      </NestProvider>
    </div>
  );
}

/**
 * The action of a page in the bars (#862): «Modifica» with text in the phone
 * header (C1), the same as a small secondary button before «Cerca» in the
 * computer bar (R2), or the primary action with the key «N» (R3).
 */
function ActionExample({
  testId,
  phone,
  primary,
}: {
  testId: string;
  phone?: boolean;
  primary?: boolean;
}) {
  return (
    <div data-testid={testId}>
      <NestProvider
        nestName={null}
        members={[{ name: "Marco", color: "pomodoro" }]}
        me={{ name: "Marco", color: "pomodoro" }}
        startLens="io"
        defaultVisibility="household"
      >
        <NotificationCountProvider initialCount={0}>
          <BarActionProvider>
            {phone ? (
              <PhoneHeader pathname="/impegni/x" />
            ) : (
              <DesktopBar pathname="/nest" desktopAction={!primary} />
            )}
            {primary ? (
              <BarAction
                variant="primary"
                icon="plus"
                label="Nuova idea"
                aria-haspopup="dialog"
                onClick={() => undefined}
              />
            ) : (
              <BarAction
                icon="pencil"
                text="Modifica"
                label="Modifica la scheda di Sofia"
                aria-haspopup="dialog"
                onClick={() => undefined}
              />
            )}
          </BarActionProvider>
        </NotificationCountProvider>
      </NestProvider>
    </div>
  );
}

type Opened = "figlio" | "animale" | "limitato" | "solo" | "futuro" | null;

/** Pause, to show a save that takes time. */
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function IlTuoNestSection() {
  const [invite, setInvite] = useState(false);
  const [add, setAdd] = useState<Opened>(null);
  // What the sheet reported, for the examples: how many times it saved and what.
  const [calls, setCalls] = useState(0);
  const [saved, setSaved] = useState(0);
  const [last, setLast] = useState("");
  // The name chosen in the example decides the answer of the save (demo only).
  const save = async (values: AddMemberValues): Promise<AddMemberResult> => {
    setCalls((n) => n + 1);
    setLast(JSON.stringify(values));
    if (values.name === "colore") return { ok: false, reason: "color-taken" };
    if (values.name === "completo") return { ok: false, reason: "full" };
    if (values.name === "rete") return { ok: false, reason: "network" };
    if (values.name === "server") return { ok: false, reason: "server" };
    if (values.name === "lento") await wait(1500);
    return { ok: true };
  };
  const [color, setColor] = useState<ChoosableColor>("glicine");

  return (
    <Section id="il-tuo-nest" title={`${yourNest()} (#618)`}>
      <Example caption="BarSubtitle · barra da computer" wide>
        <BarExample
          testId="ds-barra-sottotitolo"
          text="Casa Bianchi · 4 persone, 2 animali, 1 invito in attesa"
        />
      </Example>
      <Example caption="BarSubtitle · caricamento (#876)" wide>
        <BarExample testId="ds-barra-sottotitolo-caricamento" text={null} />
      </Example>
      <Example caption="BarAction · variant primary (A13, #797)" wide>
        <BarExample
          testId="ds-barra-invita"
          text="Casa Bianchi · 4 persone, 2 animali, 1 invito in attesa"
          invite
        />
      </Example>
      <Example caption="BarAction · testo, telefono (#862)">
        <ActionExample testId="ds-barra-testo-telefono" phone />
      </Example>
      <Example caption="BarAction · secondaria, computer (#862)" wide>
        <ActionExample testId="ds-barra-secondaria" />
      </Example>
      <Example caption="BarAction · primaria (#862)" wide>
        <ActionExample testId="ds-barra-primaria-n" primary />
      </Example>
      <Example caption="A13 · invito in attesa">
        <div className="nest" data-testid="ds-nest-a13">
          <section className="nest__gruppo">
            <div className="titolo-gruppo">
              <h3 className="titolo-gruppo__titolo">
                In attesa <span className="titolo-gruppo__conto">1</span>
              </h3>
            </div>
            <div className="nest__invito">
              <List flush>
                <ListRow
                  avatar={{ name: "Giorgia", color: "lampone" }}
                  title="Giorgia"
                  text="Invito mandato ieri · vale ancora 6 giorni"
                />
              </List>
              <div className="nest__invito-azioni">
                <Button variant="tenue">Manda di nuovo</Button>
                <Button variant="link">Annulla l&apos;invito</Button>
              </div>
              <p className="nest__nota">
                Finché Giorgia non entra non vede niente. Il suo colore, il
                rosa, è già tenuto da parte.
              </p>
            </div>
          </section>
          <section className="nest__gruppo">
            <div className="titolo-gruppo">
              <h3 className="titolo-gruppo__titolo">Animali</h3>
            </div>
            <p className="nest__vuoto">Nessun animale, per ora.</p>
          </section>
          <List flush className="nest__fondo">
            <ListRow
              href="#"
              icon="settings"
              title={brandText("Impostazioni del {nest}")}
              arrow
            />
          </List>
        </div>
      </Example>
      <Example caption="A13 · link nel messaggio">
        <div className="invito-messaggio" data-testid="ds-invito-messaggio">
          <TextField
            multiline
            className="campo--alto"
            label="Il tuo messaggio"
            defaultValue={brandText(
              "Ciao Giorgia, ti invito in casa nostra su {app}:",
            )}
          />
          <Tag small className="invito-messaggio__segno">
            <span aria-hidden="true">link dell&apos;invito</span>
          </Tag>
        </div>
        <div className="invito-foglio__piede">
          <Button full>Manda l&apos;invito</Button>
          <p className="invito-foglio__nota">
            Il link vale 7 giorni e per una persona sola.
          </p>
        </div>
      </Example>
      <Example caption="BarSubtitle · riga lunga" wide>
        <BarExample testId="ds-barra-sottotitolo-lungo" text={LONG_SUBTITLE} />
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
          <Button
            variant="secondary"
            aria-haspopup="dialog"
            data-testid="ds-aggiungi-limitato"
            onClick={() => setAdd("limitato")}
          >
            Aggiungi un figlio o un animale
          </Button>
          <Button
            variant="secondary"
            aria-haspopup="dialog"
            data-testid="ds-aggiungi-solo-animale"
            onClick={() => setAdd("solo")}
          >
            Aggiungi solo un animale
          </Button>
          <Button
            variant="secondary"
            aria-haspopup="dialog"
            data-testid="ds-aggiungi-futuro"
            onClick={() => setAdd("futuro")}
          >
            Aggiungi con data nel futuro
          </Button>
        </div>
        <output
          data-testid="ds-aggiungi-esito"
          data-calls={calls}
          data-saved={saved}
          data-last={last}
        >
          {`Salvataggi: ${saved}`}
        </output>
        <AddMemberSheet
          open={add !== null}
          onClose={() => setAdd(null)}
          kinds={
            add === "limitato"
              ? ["child", "pet"]
              : add === "solo"
                ? ["pet"]
                : undefined
          }
          title={
            add === "limitato" ? "Aggiungi un figlio o un animale" : undefined
          }
          defaultKind={
            add === "animale" || add === "limitato"
              ? "pet"
              : add === "solo"
                ? "adult"
                : "child"
          }
          taken={add === "animale" ? TAKEN_PET : TAKEN}
          initialNameError={add === "animale"}
          initialValues={
            add === "animale"
              ? { color: "zafferano", species: "dog" }
              : add === "figlio"
                ? { name: "Sofia", birthDate: "2017-05-14", color: "salvia" }
                : add === "futuro"
                  ? {
                      name: "Sofia",
                      birthDate: addDaysToDayKey(todayKeyInRome(), 1),
                    }
                  : undefined
          }
          onSave={save}
          onSaved={() => setSaved((n) => n + 1)}
        />
      </Example>

      <Example caption="titolo-gruppo · nome lungo">
        <div className="titolo-gruppo" data-testid="ds-titolo-gruppo-lungo">
          <h2 className="titolo-gruppo__titolo">
            Persone che vivono insieme nella stessa casa grande di campagna{" "}
            <span className="titolo-gruppo__conto">4</span>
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
