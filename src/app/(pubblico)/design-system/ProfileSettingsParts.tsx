"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { BarActionProvider } from "@/components/ui/AppFrame/BarAction";
import { DesktopBar } from "@/components/ui/AppFrame/DesktopBar";
import { NestProvider } from "@/components/ui/AppFrame/NestProvider";
import { NotificationCountProvider } from "@/components/ui/AppFrame/NotificationCount";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { Chip, ChipGroup } from "@/components/ui/Chip/Chip";
import { Icon, type IconName } from "@/components/ui/Icon/Icon";
import { List, ListRow, ValueRow } from "@/components/ui/List/List";
import { Toggle } from "@/components/ui/Toggle/Toggle";
import styles from "./gallery.module.css";

/**
 * Pieces shared by A17 · Profilo (#550) and A18 · Impostazioni (#551), issue
 * #751: the single «dato che si cambia» row, the button with its own name,
 * the busy row, switch and choice, the roving chip, the icons and the title
 * of the computer bar that is not read. Same structure and texts as the pages.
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

const NEW_ICONS: readonly IconName[] = [
  "smartphone",
  "inbox",
  "bell-off",
  "circle-check",
  "zap",
  "shield-check",
  "file-text",
  "shopping-cart",
  "trash-2",
];

const REPEATS = [
  ["mai", "Mai"],
  ["ogni-giorno", "Ogni giorno"],
  ["ogni-settimana", "Ogni settimana"],
] as const;

const LOOKS = [
  { value: "chiaro", title: "Chiaro", icon: "sun" },
  { value: "scuro", title: "Scuro", icon: "moon" },
  { value: "sistema", title: "Come il telefono", icon: "smartphone" },
] as const;

function BarExample({
  testId,
  pathname,
}: {
  testId: string;
  pathname: string;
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
            <DesktopBar pathname={pathname} />
          </BarActionProvider>
        </NotificationCountProvider>
      </NestProvider>
    </div>
  );
}

export function ProfileSettingsSection() {
  const [edits, setEdits] = useState(0);
  const [busyClicks, setBusyClicks] = useState(0);
  const [repeat, setRepeat] = useState("mai");
  const [look, setLook] = useState("sistema");
  const [evening, setEvening] = useState(true);
  const [night, setNight] = useState(false);
  const chips = useRef<Array<HTMLButtonElement | null>>([]);

  // Arrows, Home and End move the choice and the focus (WCAG 2.1.1).
  const onRovingKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = REPEATS.findIndex(([id]) => id === repeat);
    const last = REPEATS.length - 1;
    let next: number;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      next = current === last ? 0 : current + 1;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      next = current === 0 ? last : current - 1;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = last;
    } else {
      return;
    }
    event.preventDefault();
    const target = REPEATS[next];
    if (!target) return;
    setRepeat(target[0]);
    chips.current[next]?.focus();
  };

  return (
    <Section id="profilo-impostazioni" title="Profilo e Impostazioni (#751)">
      <Example caption="ValueRow · le forme della riga" wide>
        <div data-testid="ds-riga-dato">
          <List flush>
            <ValueRow
              label="Colore"
              value="Corallo"
              action="change"
              popup
              leading={<Avatar name="Marco" color="pomodoro" nameShown />}
              onEdit={() => setEdits((n) => n + 1)}
            />
            <ValueRow
              label="Indirizzo"
              value="marco.bianchi.con.un.indirizzo.molto.lungo@esempio.it"
            />
            <ValueRow
              label="Password"
              value="Impostata"
              action="change"
              editHref="/design-system"
            />
            <ValueRow label="Nota" />
          </List>
          <p className={styles.contatore}>Modifiche: {edits}</p>
        </div>
      </Example>

      <Example caption="Button · nome accessibile proprio">
        <div className={styles.riga} data-testid="ds-bottone-nome">
          <Button
            variant="link"
            aria-label="Modifica Soprannome"
            onClick={() => setEdits((n) => n + 1)}
          >
            Modifica
          </Button>
        </div>
      </Example>

      <Example caption="ListRow · azione in corso">
        <div data-testid="ds-riga-occupata">
          <List flush>
            <ListRow
              icon="file-text"
              title="Esporta i miei dati"
              text="Ti arrivano in un file"
              arrow
              busy
              onClick={() => setBusyClicks((n) => n + 1)}
            />
            <ListRow
              icon="shield-check"
              title="Privacy"
              text="Chi vede i tuoi impegni"
              arrow
              onClick={() => setBusyClicks((n) => n + 1)}
            />
          </List>
          <p className={styles.contatore}>Tocchi: {busyClicks}</p>
        </div>
      </Example>

      <Example caption="ListRow · riga con interruttore">
        <div data-testid="ds-riga-interruttore">
          <List flush>
            <ListRow
              icon="zap"
              title="Subito"
              text="Quello che tocca a te"
              textId="ds-riga-interruttore-testo"
              trailing={
                <Toggle
                  checked={evening}
                  onChange={setEvening}
                  busy
                  aria-label="Subito"
                  aria-describedby="ds-riga-interruttore-testo"
                />
              }
            />
            <ListRow
              icon="bell-off"
              title="Silenzio di notte"
              text="Dalle 22:00 alle 7:00"
              textId="ds-riga-interruttore-testo-2"
              trailing={
                <Toggle
                  checked={night}
                  onChange={setNight}
                  aria-label="Silenzio di notte"
                  aria-describedby="ds-riga-interruttore-testo-2"
                />
              }
            />
          </List>
        </div>
      </Example>

      <Example caption="ChoiceGroup · salvataggio in corso">
        <ChoiceGroup
          label="Aspetto"
          variant="cards"
          value={look}
          onChange={setLook}
          options={LOOKS}
          busy
          data-testid="ds-scelte-occupate"
        />
      </Example>

      <Example caption="Chip · radiogroup con tabindex">
        {/* The arrows are handled here, as the pages do: the group is the
            wrapper's only child, the keys bubble up from the chips. */}
        <div role="presentation" onKeyDown={onRovingKey}>
          <ChipGroup
            role="radiogroup"
            aria-label="Frequenza"
            data-testid="ds-pastiglie-radio-roving"
          >
            {REPEATS.map(([id, label], index) => (
              <Chip
                key={id}
                radio
                pressed={repeat === id}
                tabIndex={repeat === id ? 0 : -1}
                buttonRef={(node) => {
                  chips.current[index] = node;
                }}
                onClick={() => setRepeat(id)}
              >
                {label}
              </Chip>
            ))}
          </ChipGroup>
        </div>
      </Example>

      <Example caption="Icone nuove" wide>
        <div
          className={styles.riga}
          data-testid="ds-icone-profilo-impostazioni"
        >
          {NEW_ICONS.map((name) => (
            <Icon key={name} name={name} size="l" />
          ))}
        </div>
      </Example>

      <Example caption="Barra · pagina sotto Impostazioni" wide>
        <BarExample
          testId="ds-barra-impostazioni-aspetto"
          pathname="/impostazioni/aspetto"
        />
      </Example>
    </Section>
  );
}
