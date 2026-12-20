"use client";

import { useEffect, useState, type ReactNode } from "react";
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

/** The row «Manda di nuovo la mail», with a countdown that really runs. */
function WaitingRow() {
  const t = it.accesso;
  const [left, setLeft] = useState(3);
  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);
  const waiting = left > 0;
  return (
    <List flush>
      <ListRow
        icon="refresh-cw"
        title={t.resendTitle}
        text={
          waiting
            ? left === 1
              ? t.resendWaitOne
              : t.resendWait.replace("{seconds}", String(left))
            : undefined
        }
        textId="ds-attesa-nota"
        waiting={waiting}
        readyText={t.resendReady}
        onClick={() => setLeft(3)}
        data-testid="ds-riga-attesa"
      />
    </List>
  );
}

export function AccessFrameSection() {
  const t = it.accesso;
  return (
    <Section id="accesso-pezzi" title="Pezzi dell'accesso (#888)">
      <Example caption="AccessFrame · entrata" wide>
        <div data-testid="ds-accesso-cornice-entrata">
          <AccessFrame phrase={PHRASE} variant="entrata" phraseAs="p">
            <TextField label="La tua mail" type="email" name="ds-mail" />
            <Button full>Entra</Button>
            <LegalLine />
          </AccessFrame>
        </div>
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
          <WaitingRow />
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
