"use client";

import { useState, type ReactNode } from "react";
import { PreviewNotice } from "@/components/ui/PreviewNotice/PreviewNotice";
import {
  StatusSteps,
  type StatusStep,
} from "@/components/ui/StatusSteps/StatusSteps";
import { VoteButton } from "@/components/ui/VoteButton/VoteButton";
import type { AnswerPreviewResult } from "@/lib/preview-features";
import styles from "./gallery.module.css";

/**
 * Pieces shared by B6 · Proposte (#565), request #795: the vote, the steps of
 * «A che punto è», and the notice of a feature in preview with the two
 * answers. Same structure and texts as the page
 * (docs/specifiche/565-proposte-grafica.md §3.1, §3.2, §3.5).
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

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A vote that saves for a moment and then keeps the new state. */
function LiveVote() {
  const [voted, setVoted] = useState(false);
  const [busy, setBusy] = useState(false);
  const count = 214 + (voted ? 1 : 0);
  return (
    <div className={styles.riga} data-testid="ds-voto-vivo">
      <VoteButton
        count={count}
        voted={voted}
        title="La spesa divisa per negozio"
        busy={busy}
        onToggle={() => {
          setBusy(true);
          setVoted((value) => !value);
          void wait(400).then(() => setBusy(false));
        }}
      />
      <div>
        <p className="t-corpo-forte">La spesa divisa per negozio</p>
        <p className="t-corpo t-secondario">Nuova</p>
      </div>
    </div>
  );
}

const STEPS: readonly StatusStep[] = [
  { state: "reached", label: "Ricevuta", date: "12 agosto" },
  {
    state: "reached",
    label: "Letta dal team",
    date: "2 settembre",
    note: "Ci piace.",
  },
  { state: "pending", label: "In lavorazione" },
  {
    state: "pending",
    label: "Rilasciata",
    hint: "Ti avvisiamo quando arriva",
  },
];

const STEPS_NOT_NOW: readonly StatusStep[] = [
  { state: "reached", label: "Ricevuta", date: "12 agosto" },
  { state: "notNow", label: "Non per ora", date: "2 settembre" },
];

const saveOk = async (): Promise<AnswerPreviewResult> => {
  await wait(500);
  return { ok: true };
};

const saveFails = async (): Promise<AnswerPreviewResult> => {
  await wait(500);
  return { ok: false, reason: "network" };
};

export function ProposteSection() {
  return (
    <section id="proposte" className={styles.sezione}>
      <h2 className={styles.titolo}>Proposte (#795)</h2>
      <div className={styles.esempi}>
        <Example caption="VoteButton · riga dell'elenco" wide>
          <LiveVote />
        </Example>

        <Example caption="VoteButton · stati">
          <div className={styles.riga} data-testid="ds-voto-stati">
            <VoteButton
              count={214}
              voted={false}
              title="Il calendario dei compiti"
              onToggle={() => undefined}
            />
            <VoteButton
              count={1}
              voted
              title="Le ricette della settimana"
              onToggle={() => undefined}
            />
            <VoteButton
              count={1234}
              voted={false}
              title="Il giro dei nonni"
              onToggle={() => undefined}
            />
            <VoteButton
              count={12}
              voted
              disabled
              title="La lista dei regali"
              onToggle={() => undefined}
            />
            <VoteButton
              count={7}
              voted={false}
              disabled
              title="Le uscite in bici"
              onToggle={() => undefined}
            />
            <VoteButton
              count={8}
              voted
              busy
              title="Il diario di classe"
              onToggle={() => undefined}
            />
          </div>
        </Example>

        <Example caption="StatusSteps · A che punto è">
          <div data-testid="ds-tappe">
            <h3 id="ds-tappe-titolo" className="t-sezione">
              A che punto è
            </h3>
            <StatusSteps steps={STEPS} aria-labelledby="ds-tappe-titolo" />
          </div>
        </Example>

        <Example caption="StatusSteps · non per ora">
          <div data-testid="ds-tappe-non-per-ora">
            <h3 id="ds-tappe-nonora-titolo" className="t-sezione">
              Dove siamo arrivati
            </h3>
            <StatusSteps
              steps={STEPS_NOT_NOW}
              aria-labelledby="ds-tappe-nonora-titolo"
            />
          </div>
        </Example>

        <Example caption="PreviewNotice · senza risposta">
          <div data-testid="ds-prova">
            <PreviewNotice
              name="Spesa per negozio"
              endsOn="2026-11-30"
              answer={null}
              save={saveOk}
              now="2026-11-10"
            />
          </div>
        </Example>

        <Example caption="PreviewNotice · risposta data">
          <div data-testid="ds-prova-data">
            <PreviewNotice
              name="Lista del ritorno a scuola"
              endsOn="2026-11-30"
              answer="ok"
              save={saveOk}
              now="2026-11-10"
            />
          </div>
        </Example>

        <Example caption="PreviewNotice · salvataggio non riuscito">
          <div data-testid="ds-prova-errore">
            <PreviewNotice
              name="Cena a turno"
              endsOn="2026-11-30"
              answer={null}
              save={saveFails}
              now="2026-11-10"
            />
          </div>
        </Example>
      </div>
    </section>
  );
}
