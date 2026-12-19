"use client";

import { useState, type ReactNode } from "react";
import { SettingsNav } from "@/components/impostazioni/SettingsNav";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { NewsSheetView } from "@/components/ui/NewsSheet/NewsSheet";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { plural } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import type { NewsRelease } from "@/lib/news";
import styles from "./gallery.module.css";

/**
 * Pieces shared by the news (B5 #564, #781): `ListRow tag`, the `tag` of the
 * entries of the computer list, `Sheet slowEntrance`, the 32 px icon, the
 * icons `megaphone` and `lightbulb`, and the sheet «Che cosa c'è di nuovo».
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

/** A release with three rows and one thanks, as the sheet shows it. */
const RELEASE: NewsRelease = {
  id: "00000000-0000-4000-8000-000000000001",
  publishedAt: "2026-11-20T09:00:00.000Z",
  kind: "major",
  title: "Ricette e animali",
  body: "Arrivano le ricette e gli animali di casa.",
  headline: "Ricette e animali",
  tryPath: "/spazi",
  credit: { kind: "none" },
  highlights: [
    {
      icon: "chef-hat",
      title: "Ricette",
      line: "Salva le ricette di casa e aggiungi gli ingredienti alla spesa.",
      credit: { kind: "name", name: "Laura" },
      creditTopic: "le ricette",
    },
    {
      icon: "paw-print",
      title: "Animali",
      line: "Biscotto e Miele hanno la loro scheda.",
      credit: { kind: "none" },
      creditTopic: null,
    },
    {
      icon: "megaphone",
      title: "Tutto il resto",
      line: "Tante piccole correzioni.",
      credit: { kind: "none" },
      creditTopic: null,
    },
  ],
};

export function NewsSection() {
  const [slow, setSlow] = useState(false);
  const [news, setNews] = useState(false);
  const [closeRequested, setCloseRequested] = useState(false);

  return (
    <Section id="novita" title="Novità (B5 #564)">
      <Example caption="ListRow tag · «1 nuova» e «3 nuove»">
        <div data-testid="ds-novita-riga">
          <List flush>
            <ListRow
              href="#novita"
              icon="megaphone"
              title={it.news.title}
              text="Ricette e animali"
              tag={plural(it.news.tag, 1)}
              arrow
            />
            <ListRow
              href="#novita"
              icon="megaphone"
              title={it.news.title}
              text="Ricette e animali"
              tag={plural(it.news.tag, 3)}
              arrow
            />
          </List>
        </div>
      </Example>
      <Example caption="Voce di .elenco-impostazioni con tag" wide>
        <div data-testid="ds-novita-voce">
          <SettingsNav
            items={[
              {
                href: "/design-system#novita",
                icon: "megaphone",
                title: it.news.title,
                line: "Ricette e animali",
                tag: plural(it.news.tag, 2),
              },
            ]}
          />
        </div>
      </Example>
      <Example caption="Icone megaphone, lightbulb, .icona--xl">
        <div className={styles.riga} data-testid="ds-novita-icone">
          <Icon name="megaphone" />
          <Icon name="lightbulb" />
          <Icon name="megaphone" size="l" />
          <Icon name="lightbulb" size="l" />
          <Icon name="megaphone" size="xl" />
        </div>
        <List flush>
          <ListRow
            href="#novita"
            icon="lightbulb"
            title={it.news.suggest}
            text={it.news.suggestText}
            arrow
          />
        </List>
      </Example>
      <Example caption="Pagina: uscite, avviso, vuoto, scheletro (#801)" wide>
        <div data-testid="ds-novita-pagina">
          <Alert
            variant="errore"
            icon="wifi-off"
            role="status"
            className="novita-avviso"
          >
            {it.news.offline}{" "}
            <button type="button" className="btn-link">
              {it.news.retry}
            </button>
          </Alert>
          <ol className="novita-uscite">
            <li>
              <h2 className="novita-uscita__mese">Novembre 2026 · nuova</h2>
              <div className="novita-uscita">
                <h3 className="novita-uscita__titolo" id="ds-novita-titolo">
                  Ricette e animali
                </h3>
                <p className="novita-uscita__testo">
                  Arrivano le ricette e gli animali di casa.
                </p>
                <p className="novita-uscita__grazie">
                  {it.news.creditNamed.replace("{name}", "Laura")}
                </p>
                <div className="novita-uscita__prova">
                  <Button
                    variant="tenue"
                    href="#novita"
                    aria-describedby="ds-novita-titolo"
                  >
                    {it.news.tryNow}
                  </Button>
                </div>
              </div>
            </li>
            <li>
              <h2 className="novita-uscita__mese">Ottobre 2026</h2>
              <div className="novita-uscita">
                <h3 className="novita-uscita__titolo">Calendario condiviso</h3>
                <p className="novita-uscita__testo">
                  Tutti vedono gli impegni di casa.
                </p>
                <p className="novita-uscita__grazie">{it.news.creditFamily}</p>
              </div>
            </li>
          </ol>
          <div className="novita-suggerisci">
            <List flush>
              <ListRow
                href="#novita"
                icon="lightbulb"
                title={it.news.suggest}
                text={it.news.suggestText}
                arrow
              />
            </List>
          </div>
          <div className="novita-vuoto">
            <Icon name="megaphone" size="xl" className="novita-vuoto__icona" />
            <h2 className="novita-vuoto__titolo">{it.news.emptyTitle}</h2>
            <p className="novita-vuoto__frase">{it.news.emptyText}</p>
          </div>
          <ol className="novita-uscite" aria-busy="true">
            <li aria-hidden="true">
              <div className="skeleton novita-scheletro__mese" />
              <div className="novita-scheletro__riquadro">
                <div className="skeleton novita-scheletro__titolo" />
                <div className="skeleton novita-scheletro__testo" />
                <div className="skeleton novita-scheletro__testo novita-scheletro__testo--corto" />
                <div className="skeleton novita-scheletro__prova" />
              </div>
            </li>
          </ol>
        </div>
      </Example>
      <Example caption="Sheet slowEntrance (420 ms)">
        <Button
          variant="secondary"
          onClick={() => setSlow(true)}
          data-testid="ds-novita-lento-apri"
        >
          Apri il foglio lento
        </Button>
        <Sheet
          open={slow}
          onClose={() => setSlow(false)}
          title="Foglio lento"
          slowEntrance
          data-testid="ds-novita-lento"
        >
          <p className="t-corpo">Il foglio compare da solo, più calmo.</p>
        </Sheet>
      </Example>
      <Example caption="Foglio «Che cosa c'è di nuovo»">
        <Button
          variant="secondary"
          onClick={() => {
            setCloseRequested(false);
            setNews(true);
          }}
          data-testid="ds-novita-foglio-apri"
        >
          Apri «{it.news.sheetTitle}»
        </Button>
        {news ? (
          <NewsSheetView
            release={RELEASE}
            onClose={() => setNews(false)}
            closeRequested={closeRequested}
            onGotIt={() => setCloseRequested(true)}
            onAll={() => setNews(false)}
          />
        ) : null}
      </Example>
    </Section>
  );
}
