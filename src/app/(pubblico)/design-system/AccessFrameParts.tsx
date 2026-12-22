"use client";

import { useState, type ReactNode } from "react";
import { AccessFrame } from "@/components/ui/AccessFrame/AccessFrame";
import { Button } from "@/components/ui/Button/Button";
import { ConsentGroup } from "@/components/ui/ConsentGroup/ConsentGroup";
import { TextField } from "@/components/ui/Field/Field";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { LegalLine } from "@/components/ui/LegalLine/LegalLine";
import { List, ListRow } from "@/components/ui/List/List";
import { it } from "@/lib/i18n/messages/it";
import styles from "./gallery.module.css";

/**
 * Pieces shared by the access pages A20-A23 (#888): frame with the scene,
 * consents, legal line, waiting row and the marks of the providers. Same
 * structure and texts as the pages.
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

const PHRASE = {
  title: ["La casa,", "in un posto solo."],
} as const;

function Consents({ withLinks = true }: { withLinks?: boolean }) {
  const t = it.accesso;
  const [terms, setTerms] = useState(false);
  const [adult, setAdult] = useState(false);
  const [news, setNews] = useState(false);
  return (
    <ConsentGroup
      legend={t.consentsLegend}
      items={[
        {
          id: "ds-consenso-termini",
          checked: terms,
          onChange: setTerms,
          title: t.consentTerms,
          links: withLinks
            ? [
                { label: t.consentPrivacyLink, href: "/privacy" },
                { label: t.consentTermsLink, href: "/termini" },
              ]
            : undefined,
        },
        {
          id: "ds-consenso-adulto",
          checked: adult,
          onChange: setAdult,
          title: t.consentAdult,
          note: t.consentAdultNote,
        },
        {
          id: "ds-consenso-novita",
          checked: news,
          onChange: setNews,
          title: t.consentNews,
          note: t.consentNewsNote,
        },
      ]}
    />
  );
}

/**
 * The row «Manda di nuovo la mail», fixed in one state: no timer starts by
 * itself, so the gallery has the same height whenever it is captured.
 */
function WaitingRow({ waiting }: { waiting: boolean }) {
  const t = it.accesso;
  const suffix = waiting ? "" : "-pronta";
  return (
    <List flush>
      <ListRow
        icon="refresh-cw"
        title={t.resendTitle}
        text={waiting ? t.resendWait.replace("{seconds}", "40") : undefined}
        textId={`ds-attesa-nota${suffix}`}
        waiting={waiting}
        readyText={t.resendReady}
        onClick={() => {}}
        data-testid={`ds-riga-attesa${suffix}`}
      />
    </List>
  );
}

export function AccessFrameSection() {
  const t = it.accesso;
  // 0 = still, as the page shows it after the first time; each press of
  // «Rivedi l'entrata» mounts the frame again with the entrance running.
  const [run, setRun] = useState(0);
  return (
    <Section id="accesso-pezzi" title="Pezzi dell'accesso (#888)">
      <Example caption="AccessFrame · entrata" wide>
        <div data-testid="ds-accesso-cornice-entrata">
          <AccessFrame
            key={run}
            phrase={PHRASE}
            variant="entrata"
            phraseAs="p"
            animated={run > 0}
          >
            <TextField label="La tua mail" type="email" name="ds-mail" />
            <Button full>Entra</Button>
            <LegalLine />
          </AccessFrame>
        </div>
        <Button
          variant="secondary"
          onClick={() => setRun((n) => n + 1)}
          data-testid="ds-rivedi-entrata"
        >
          Rivedi l&apos;entrata
        </Button>
      </Example>
      <Example caption="AccessFrame · pagina" wide>
        <div data-testid="ds-accesso-cornice-pagina">
          <AccessFrame
            phrase={{ title: "Succede.", lead: "Scegli una nuova password." }}
            back={<IconButton icon="arrow-left" aria-label="Indietro" />}
          >
            <h2>Hai dimenticato la password?</h2>
          </AccessFrame>
        </div>
      </Example>
      <Example caption="AccessFrame · senza freccia" wide>
        <div data-testid="ds-accesso-cornice-senza-freccia">
          <AccessFrame phrase={PHRASE}>
            <h2>Ancora un passo</h2>
          </AccessFrame>
        </div>
      </Example>
      <Example caption="ConsentGroup · tre spunte">
        <div data-testid="ds-consensi">
          <Consents />
        </div>
      </Example>
      <Example caption="ConsentGroup · una riga">
        <div data-testid="ds-consenso-solo">
          <ConsentGroup
            items={[
              {
                id: "ds-telefono-condiviso",
                checked: false,
                onChange: () => {},
                title: t.sharedDevice,
                note: t.sharedDeviceNote,
              },
            ]}
          />
        </div>
      </Example>
      <Example caption="ListRow waiting">
        <div data-testid="ds-attesa">
          <WaitingRow waiting />
        </div>
      </Example>
      <Example caption="ListRow ready">
        <div data-testid="ds-attesa-pronta">
          <WaitingRow waiting={false} />
        </div>
      </Example>
      <Example caption="LegalLine">
        <div data-testid="ds-riga-legale">
          <LegalLine />
        </div>
      </Example>
      <Example caption="Button brandMark">
        <div className={styles.riga} data-testid="ds-marchi-fornitori">
          <Button variant="secondary" brandMark="apple">
            Continua con Apple
          </Button>
          <Button variant="secondary" brandMark="google">
            Continua con Google
          </Button>
        </div>
      </Example>
    </Section>
  );
}
