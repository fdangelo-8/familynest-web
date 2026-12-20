"use client";

import { useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { TextField } from "@/components/ui/Field/Field";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { NAME_MAX_LENGTH, type Failure } from "./model";
import { it } from "./messages/it";
import { saveName } from "./save";

/**
 * Sheet «Il tuo nome»: the name of the account only (`profiles.display_name`).
 * The name in the Nest does not change. An empty name is refused here, with no
 * request; a failed save keeps the sheet open with the text as written.
 */
export function NameSheet({
  initial,
  onClose,
  onSaved,
}: {
  initial: string;
  onClose: () => void;
  /** The trimmed name that was saved */
  onSaved: (name: string) => void;
}) {
  const fieldId = useId();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const savingRef = useRef(false);

  async function submit() {
    if (savingRef.current) return;
    const name = value.trim();
    if (!name) {
      setError(it.nameSheet.empty);
      setFailure(null);
      document.getElementById(fieldId)?.focus();
      return;
    }
    setError(undefined);
    setFailure(null);
    savingRef.current = true;
    setSaving(true);
    const result = await saveName(name);
    savingRef.current = false;
    setSaving(false);
    if (!result.ok) {
      setFailure(result.reason);
      return;
    }
    onSaved(name);
    setLeaving(true);
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={it.nameSheet.title}
      locked={saving}
      closeRequested={leaving}
      action={{
        label: it.nameSheet.save,
        onClick: () => void submit(),
        busy: saving,
      }}
      data-testid="profilo-foglio-nome"
    >
      <form
        className="modulo-foglio"
        method="post"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {failure ? (
          <Alert
            variant="errore"
            icon={failure === "network" ? "wifi-off" : "circle-alert"}
          >
            {failure === "network"
              ? it.nameSheet.errorNetwork
              : it.nameSheet.errorServer}
          </Alert>
        ) : null}
        <TextField
          id={fieldId}
          label={it.nameSheet.field}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="off"
          data-autofocus=""
          value={value}
          error={error}
          onChange={(event) => setValue(event.target.value)}
        />
      </form>
    </Sheet>
  );
}
