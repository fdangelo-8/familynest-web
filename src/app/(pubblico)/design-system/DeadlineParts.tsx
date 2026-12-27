"use client";

import { useState } from "react";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { NextDueBox } from "@/components/ui/NextDueBox/NextDueBox";
import { PageFooter } from "@/components/ui/PageFooter/PageFooter";
import { PersonPicker } from "@/components/ui/PersonPicker/PersonPicker";
import { RepeatField } from "@/components/ui/RepeatField/RepeatField";
import styles from "./gallery.module.css";

/**
 * The shared pieces of «Scadenze 2.0» (A9, #542). Shown only with
 * `?scadenze=1`, so the reference of the whole gallery does not change.
 */

const PEOPLE = [
  { id: "marco", name: "Marco", color: "pomodoro", initials: "M" },
  { id: "sofia", name: "Sofia", color: "salvia", initials: "S" },
] as const;

export function DeadlinePartsSection() {
  const [repeat, setRepeat] = useState("yearly");
  const [days, setDays] = useState("");
  const [about, setAbout] = useState<string[]>([]);
  const [day, setDay] = useState("2026-12-18");

  return (
    <section id="scadenze" className={styles.sezione}>
      <h2 className={styles.titolo}>Scadenze 2.0</h2>
      <div className={styles.esempi}>
        <figure className={styles.esempio}>
          <figcaption className={styles.didascalia}>
            ListRow · coda nella riga-collegamento, parte in allerta
          </figcaption>
          <List flush>
            <ListRow
              href="#scadenze"
              date={{ weekday: "lun", day: "30" }}
              title="Bollo auto"
              titleSuffix=", riguarda Sofia"
              text={
                <>
                  <span className="riga-lista__allerta">
                    Scaduta da 8 giorni
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span>ogni anno</span>
                </>
              }
              trailing={
                <>
                  <span className="riga-lista__lucchetto">
                    <Icon name="lock" size="s" />
                  </span>
                  <Avatar name="Sofia" color="salvia" size="pila" nameShown />
                </>
              }
              arrow
            />
          </List>
        </figure>
        <figure className={styles.esempio}>
          <figcaption className={styles.didascalia}>
            RepeatField variant=aperta
          </figcaption>
          <RepeatField
            variant="aperta"
            kind="deadline"
            value={repeat}
            onChange={(next) => {
              setRepeat(next);
              setDays("");
            }}
            days={days}
            onDaysChange={setDays}
          />
        </figure>
        <figure className={styles.esempio}>
          <figcaption className={styles.didascalia}>
            PersonPicker single · con «Tutta la casa»
          </figcaption>
          <PersonPicker
            single
            leading="Tutta la casa"
            label="Che cosa riguarda"
            people={PEOPLE}
            value={about}
            onChange={setAbout}
          />
        </figure>
        <figure className={styles.esempio}>
          <figcaption className={styles.didascalia}>NextDueBox</figcaption>
          <NextDueBox
            day={day}
            why="Tra un mese da oggi, il giorno in cui l'hai sistemata"
            todayKey="2026-11-18"
            onChange={setDay}
            onEditingChange={() => {}}
          />
        </figure>
        <figure className={styles.esempio}>
          <figcaption className={styles.didascalia}>
            PageFooter · due pulsanti
          </figcaption>
          <PageFooter two>
            <Button variant="secondary" full>
              Annulla
            </Button>
            <Button full>Conferma la prossima</Button>
          </PageFooter>
        </figure>
      </div>
    </section>
  );
}
