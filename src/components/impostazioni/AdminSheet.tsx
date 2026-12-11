"use client";

import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Chip, ChipGroup } from "@/components/ui/Chip/Chip";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { it } from "./messages/it";
import type { Failure, Organizer, SaveResult } from "./model";

/**
 * The sheet «Chi organizza» (§3): a chip with the dot and the name of every
 * adult with an account, several can be chosen. Nobody chosen shows «Scegli
 * almeno una persona.» and writes nothing. The sheet stays open when the
 * saving fails.
 */
export function AdminSheet({
  people,
  couple,
  onSave,
  onClose,
}: {
  people: readonly Organizer[];
  /** Exactly two members, both adults with an account (decided by the server) */
  couple: boolean;
  onSave: (chosen: string[], requestId: string) => Promise<SaveResult>;
  onClose: () => void;
}) {
  // In a couple both organize and nobody can be taken out (the database would
  // refuse it): both are chosen and locked. Otherwise only who organizes is
  // chosen at the start.
  const [chosen, setChosen] = useState<string[]>(
    couple
      ? people.map((p) => p.id)
      : people.filter((p) => p.isAdmin).map((p) => p.id),
  );
  const [empty, setEmpty] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const saving = useRef(false);
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // Nobody chosen: the focus goes to the message, which is read aloud.
  useEffect(() => {
    if (empty) errorRef.current?.focus();
  }, [empty]);

  function toggle(id: string) {
    setEmpty(false);
    setChosen((current) =>
      current.includes(id)
        ? current.filter((other) => other !== id)
        : [...current, id],
    );
  }

  async function done() {
    if (saving.current) return;
    if (chosen.length === 0) {
      setEmpty(true);
      return;
    }
    setFailure(null);
    saving.current = true;
    setBusy(true);
    // A new id for every save; the same one only to retry the same choice
    // after a network error (the answer may have been lost on the way back).
    const key = [...chosen].sort().join(",");
    const requestId =
      attempt.current?.key === key ? attempt.current.id : crypto.randomUUID();
    attempt.current = { key, id: requestId };
    let result: SaveResult;
    try {
      result = await onSave(chosen, requestId);
    } catch {
      result = { ok: false, reason: "network" };
    }
    if (result.ok || result.reason !== "network") attempt.current = null;
    saving.current = false;
    setBusy(false);
    if (result.ok) setClosing(true);
    else setFailure(result.reason);
  }

  return (
    <Sheet
      open
      title={it.organizes}
      onClose={onClose}
      closeRequested={closing}
      action={{ label: it.done, onClick: () => void done(), busy }}
    >
      <div className="impostazioni-foglio">
        <p className="impostazioni-foglio__frase">
          {couple ? it.organizesCouple : it.organizesHint}
        </p>
        {failure ? (
          <Alert
            variant="errore"
            icon={failure === "network" ? "wifi-off" : "circle-alert"}
          >
            {failure === "network" ? it.saveFailedNetwork : it.saveFailedServer}
          </Alert>
        ) : null}
        {empty ? (
          <Alert variant="errore" alertRef={errorRef} tabIndex={-1}>
            {it.organizesNone}
          </Alert>
        ) : null}
        <ChipGroup aria-label={it.organizesGroup}>
          {people.map((person) => (
            <Chip
              key={person.id}
              person
              pressed={chosen.includes(person.id)}
              disabled={couple}
              leading={
                <Avatar
                  name={person.name}
                  color={person.color}
                  size="xs"
                  nameShown
                />
              }
              onClick={() => toggle(person.id)}
            >
              {person.name}
            </Chip>
          ))}
        </ChipGroup>
      </div>
    </Sheet>
  );
}
