"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button/Button";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { CheckRow } from "@/components/ui/List/CheckRow";
import { List } from "@/components/ui/List/List";
import { useRowPresence } from "@/components/ui/List/useRowPresence";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import styles from "./gallery.module.css";

/**
 * The fade of `CheckRow` with `useRowPresence` and the initial focus of
 * `ChoiceGroup` in a sheet (#1033). Shown only with `?righe-presenza=1`, so
 * the reference of the whole gallery does not change.
 */

type Thing = { id: string; name: string; taken: boolean };

const THINGS: Thing[] = [
  { id: "latte", name: "Latte", taken: false },
  { id: "pane", name: "Pane", taken: true },
  { id: "mele", name: "Mele", taken: false },
  { id: "uova", name: "Uova", taken: false },
];

const NEW_THING: Thing = { id: "burro", name: "Burro", taken: false };

const thingKey = (thing: Thing) => thing.id;

export function PresenceSection() {
  const [things, setThings] = useState(THINGS);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("all");
  const { rows, presenceOf, endPresence } = useRowPresence(things, thingKey);
  const remove = (id: string) =>
    setThings((current) => current.filter((thing) => thing.id !== id));

  return (
    <section id="righe-presenza" className={styles.sezione}>
      <h2 className={styles.titolo}>Righe in dissolvenza</h2>
      <div className={styles.esempi}>
        <figure className={styles.esempio}>
          <figcaption className={styles.didascalia}>
            CheckRow · esce e torna
          </figcaption>
          <div>
            <Button
              variant="link"
              onClick={() =>
                setThings((current) => current.filter((t) => !t.taken))
              }
            >
              Togli le cose prese
            </Button>
            <Button variant="link" onClick={() => remove("pane")}>
              Togli Pane
            </Button>
            <Button variant="link" onClick={() => remove("uova")}>
              Togli Uova
            </Button>
            <Button
              variant="link"
              onClick={() =>
                setThings((current) => [NEW_THING, ...current.slice(0, -1)])
              }
            >
              Nuova in cima, via l’ultima
            </Button>
            <Button variant="link" onClick={() => setThings(THINGS)}>
              Annulla
            </Button>
            <List flush>
              {rows.map((thing) => (
                <CheckRow
                  key={thing.id}
                  checked={thing.taken}
                  done={thing.taken}
                  onCheckedChange={(taken) =>
                    setThings((current) =>
                      current.map((t) =>
                        t.id === thing.id ? { ...t, taken } : t,
                      ),
                    )
                  }
                  checkLabel={`Segna come preso: ${thing.name}`}
                  title={thing.name}
                  presence={presenceOf(thing.id)}
                  onPresenceEnd={() => endPresence(thing.id)}
                  data-testid="ds-riga-presenza"
                />
              ))}
            </List>
          </div>
        </figure>
        <figure className={styles.esempio}>
          <figcaption className={styles.didascalia}>
            ChoiceGroup · fuoco iniziale
          </figcaption>
          <div>
            <Button variant="secondary" onClick={() => setOpen(true)}>
              Apri la scelta
            </Button>
            <Sheet
              open={open}
              title="Svuota la lista"
              onClose={() => setOpen(false)}
            >
              <ChoiceGroup
                label="Cosa vuoi togliere?"
                value={choice}
                onChange={setChoice}
                initialFocus
                options={[
                  { value: "taken", title: "Togli le cose prese" },
                  { value: "all", title: "Svuota tutta la lista" },
                ]}
              />
            </Sheet>
          </div>
        </figure>
      </div>
    </section>
  );
}
