"use client";

import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { AvatarStack } from "@/components/ui/AvatarStack/AvatarStack";
import { Button } from "@/components/ui/Button/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import { Icon } from "@/components/ui/Icon/Icon";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { Skeleton } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import styles from "./gallery.module.css";

/**
 * Pieces of A3 · Impegno (#536, richiesta condivisa #808): the detail, the
 * box «Da verificare», the private event seen by its author and by someone
 * else, the skeleton and the delete dialog with a second choice. Same
 * structure and texts as the page will have. Shown only with
 * `?impegno-a3=1`, so the reference of the whole gallery does not change.
 * Headings are one level lower than on the page (the gallery has its own h1
 * and h2).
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

/** A «dato che si cambia» row as the detail builds it. */
function DetailRow({
  label,
  value,
  people,
  note = false,
  action,
  actionName,
  href,
  testId,
}: {
  label: string;
  value: string;
  people?: ReadonlyArray<{
    name: string;
    color: "pomodoro" | "glicine" | "salvia" | "cobalto";
  }>;
  note?: boolean;
  action?: string;
  actionName?: string;
  href?: string;
  testId?: string;
}) {
  return (
    <li className="riga-dato riga-dato--2" data-testid={testId}>
      <span className="riga-dato__testo">
        <span className="riga-dato__etichetta">{label}</span>
        <span
          className={
            people
              ? "riga-dato__valore riga-dato__valore--con-testa"
              : note
                ? "riga-dato__valore riga-dato__valore--nota"
                : "riga-dato__valore"
          }
        >
          {people?.map((person) => (
            <Avatar
              key={person.name}
              name={person.name}
              color={person.color}
              nameShown
            />
          ))}
          <span className="riga-dato__valore-testo">{value}</span>
        </span>
      </span>
      {action && href ? (
        <a
          className="btn-link"
          href={href}
          aria-label={actionName}
          target="_blank"
          rel="noopener noreferrer"
        >
          {action}
        </a>
      ) : action ? (
        <Button variant="link" onClick={() => {}} aria-label={actionName}>
          {action}
        </Button>
      ) : null}
    </li>
  );
}

const LAURA = { name: "Laura", color: "glicine" } as const;
const MARCO = { name: "Marco", color: "pomodoro" } as const;
const SOFIA = { name: "Sofia", color: "salvia" } as const;
const TOMMASO = { name: "Tommaso", color: "cobalto" } as const;

export function ImpegnoSection() {
  const [verifyGone, setVerifyGone] = useState(false);
  const [maskedOpen, setMaskedOpen] = useState(false);
  const [repeatedOpen, setRepeatedOpen] = useState(false);
  const [singleOpen, setSingleOpen] = useState(false);
  const [deleted, setDeleted] = useState<string | null>(null);

  const m = it.impegno;
  return (
    <Section id="impegno-a3" title="Impegno (A3 #536)">
      <Example caption="Dettaglio · con un figlio (cb1-01)">
        <div className="impegno" data-testid="ds-impegno-dettaglio">
          <h3 className="impegno__titolo">Nuoto Sofia</h3>
          <p className="impegno__quando">
            {t(m.whenTimed, {
              day: "Mercoledì 13 gennaio",
              from: "17:00",
              to: "18:30",
            })}
          </p>
          <h4 className="impegno__sezione">{m.sectionRides}</h4>
          <ul className="impegno__righe">
            <DetailRow
              label={m.rowCarry}
              value="Laura"
              people={[LAURA]}
              action={it.change}
              actionName={m.changeCarry}
            />
            <DetailRow
              label={m.rowPickup}
              value="Marco"
              people={[MARCO]}
              action={it.change}
              actionName={m.changePickup}
            />
          </ul>
          <h4 className="impegno__sezione">{m.sectionDetails}</h4>
          <ul className="impegno__righe">
            <DetailRow label={m.rowWho} value="Sofia" people={[SOFIA]} />
            <DetailRow
              label={m.rowWhere}
              value="Piscina comunale"
              action={m.directions}
              actionName={t(m.directionsFor, { place: "Piscina comunale" })}
              href="https://www.google.com/maps/search/?api=1&query=Piscina%20comunale"
            />
            <DetailRow
              label={m.rowNote}
              value="Portare cuffia e ciabatte"
              note
            />
            <DetailRow label={m.rowVisibility} value={m.visibilityHousehold} />
            <DetailRow
              label={m.rowRepeat}
              value="Ogni mercoledì, fino al 9 giugno"
            />
            <DetailRow
              label={m.rowReminder}
              value={t(m.reminderWithMe, {
                choice: "30 minuti",
                names: "Laura",
              })}
            />
          </ul>
          <Button
            variant="pericolo"
            className="impegno__elimina"
            onClick={() => {}}
          >
            {m.remove}
          </Button>
        </div>
      </Example>

      <Example caption="Dettaglio · da verificare, senza figli (mn1-26)">
        <div className="impegno" data-testid="ds-impegno-verifica">
          <h3 className="impegno__titolo">Pizza con i nonni</h3>
          <p className="impegno__quando">
            {t(m.whenAt, { day: "Sabato 21 novembre", time: "20:00" })}
          </p>
          <div
            className={
              verifyGone
                ? "verifica-impegno verifica-impegno--uscita"
                : "verifica-impegno"
            }
            data-testid="ds-impegno-riquadro"
          >
            <Icon name="circle-help" />
            <p className="verifica-impegno__testo">
              {t(m.verifyMany, {
                fields: `${m.verifyField.time} e ${m.verifyFieldNext.members}`,
              })}{" "}
              <button
                type="button"
                className="verifica-impegno__conferma"
                onClick={() => setVerifyGone(true)}
              >
                {m.verifyConfirm}
              </button>
            </p>
          </div>
          <h4 className="impegno__sezione">{m.sectionDetails}</h4>
          <ul className="impegno__righe">
            <DetailRow
              label={m.rowTime}
              value={t(m.verifyMark, { value: "20:00" })}
              action={it.change}
              actionName={m.changeTime}
            />
            <DetailRow
              label={m.rowWho}
              value={t(m.verifyMark, { value: m.everyone })}
              people={[MARCO, LAURA, SOFIA, TOMMASO]}
              action={it.change}
              actionName={m.changeWho}
            />
            <DetailRow label={m.rowVisibility} value={m.visibilityHousehold} />
            <DetailRow label={m.rowReminder} value="Un'ora prima" />
          </ul>
          <Button
            variant="pericolo"
            className="impegno__elimina"
            onClick={() => {}}
          >
            {m.remove}
          </Button>
        </div>
      </Example>

      <Example caption="Privato visto da chi l'ha creato (cb1-04)">
        <div className="impegno" data-testid="ds-impegno-privato">
          <h3 className="impegno__titolo">Call con Acme</h3>
          <p className="impegno__quando">
            {t(m.whenTimed, {
              day: "Giovedì 14 gennaio",
              from: "16:00",
              to: "17:00",
            })}
          </p>
          <ul className="impegno__righe">
            <DetailRow
              label={m.rowWhere}
              value="In videochiamata"
              action={m.openLink}
              actionName={m.openLinkName}
              href="https://example.com/"
            />
            <DetailRow
              label={m.rowVisibility}
              value={m.visibilityMe}
              action={it.change}
              actionName={m.changeVisibility}
            />
          </ul>
          <h4 className="impegno__sezione">{m.othersSee}</h4>
          <div className="impegno__anteprima">
            <div className="riga-impegno riga-impegno--occupato">
              <span className="riga-impegno__ora">16:00</span>
              <span className="riga-impegno__testo">
                <span className="riga-impegno__titolo">
                  {t(m.maskedTitle, { name: "Marco" })}{" "}
                  <Icon name="lock" size="s" />
                </span>
                <span className="riga-impegno__seconda">
                  {t(m.othersSeeUntil, { time: "17:00" })}
                </span>
              </span>
              <AvatarStack people={[{ name: "Marco", color: "pomodoro" }]} />
            </div>
          </div>
          <p className="impegno__didascalia">
            {t(m.othersSeeMany, { names: "Laura, Sofia e Tommaso" })}
          </p>
        </div>
      </Example>

      <Example caption="Privato visto da un altro · testo del foglio e della pagina (cb1-05)">
        <div className="impegno" data-testid="ds-impegno-occupato">
          <div className="impegno-occupato">
            <p className="impegno-occupato__testo">
              {t(m.maskedText, {
                day: "Giovedì 14",
                from: "16:00",
                to: "17:00",
                name: "Marco",
              })}
            </p>
            <p className="impegno-occupato__nota">{m.maskedSmall}</p>
          </div>
          <div className="impegno__occupato-azione">
            <Button full onClick={() => setMaskedOpen(true)}>
              Apri il foglio
            </Button>
          </div>
        </div>
        <Sheet
          open={maskedOpen}
          onClose={() => setMaskedOpen(false)}
          title={t(m.maskedTitle, { name: "Marco" })}
          footer={
            <div className="foglio__piede-riga">
              <Button full onClick={() => setMaskedOpen(false)}>
                {it.news.sheetGotIt}
              </Button>
            </div>
          }
        >
          <div className="impegno-occupato">
            <p className="impegno-occupato__testo">
              {t(m.maskedText, {
                day: "Giovedì 14",
                from: "16:00",
                to: "17:00",
                name: "Marco",
              })}
            </p>
            <p className="impegno-occupato__nota">{m.maskedSmall}</p>
          </div>
        </Sheet>
      </Example>

      <Example caption="Caricamento">
        <div
          className="impegno"
          aria-busy="true"
          data-testid="ds-impegno-scheletro"
        >
          <VisuallyHidden>{it.loading}</VisuallyHidden>
          <Skeleton className="impegno__scheletro-titolo" />
          <Skeleton className="impegno__scheletro-quando" />
          <div className="impegno__scheletro-righe">
            {[0, 1, 2].map((index) => (
              <div key={index} className="impegno__scheletro-riga">
                <Skeleton />
                <Skeleton />
              </div>
            ))}
          </div>
        </div>
      </Example>

      <Example caption="Eliminare · impegno che si ripete (cb1-03) e singolo, ConfirmDialog">
        <div className={styles.riga}>
          <Button
            variant="secondary"
            onClick={() => setRepeatedOpen(true)}
            data-testid="ds-impegno-elimina-serie"
          >
            Elimina Nuoto Sofia
          </Button>
          <Button
            variant="secondary"
            onClick={() => setSingleOpen(true)}
            data-testid="ds-impegno-elimina-singolo"
          >
            Elimina Pizza con i nonni
          </Button>
        </div>
        <p className="t-nota t-secondario" role="status">
          {deleted ? `Scelta: ${deleted}` : "Nessuna scelta"}
        </p>
        <ConfirmDialog
          open={repeatedOpen}
          onClose={() => setRepeatedOpen(false)}
          title={t(m.deleteTitle, { title: "Nuoto Sofia" })}
          text={[
            t(m.deleteRepeats, { rule: "ogni mercoledì" }),
            t(m.deleteSeesMany, { names: "Laura e Sofia" }),
            m.deleteUndo,
          ].join(" ")}
          actions={[
            {
              label: t(m.deleteOnlyDay, { day: "mercoledì 13" }),
              variant: "secondary",
              onClick: () => setDeleted("solo questo giorno"),
            },
            {
              label: m.deleteAllNext,
              variant: "pericolo-pieno",
              onClick: () => setDeleted("questo e tutti i prossimi"),
            },
          ]}
          data-testid="ds-impegno-dialogo-serie"
        />
        <ConfirmDialog
          open={singleOpen}
          onClose={() => setSingleOpen(false)}
          title={t(m.deleteTitle, { title: "Pizza con i nonni" })}
          text={[
            t(m.deleteSeesMany, { names: "Laura, Sofia e Tommaso" }),
            m.deleteUndo,
          ].join(" ")}
          actions={[
            {
              label: m.deleteOne,
              variant: "pericolo-pieno",
              onClick: () => setDeleted("elimina"),
            },
          ]}
          data-testid="ds-impegno-dialogo-singolo"
        />
      </Example>
    </Section>
  );
}
