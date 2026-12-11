"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import {
  ColorChoice,
  chosenFirstOrder,
  type ChoosableColor,
} from "@/components/ui/ColorChoice/ColorChoice";
import { Icon } from "@/components/ui/Icon/Icon";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import type { Failure } from "./model";
import { it } from "./messages/it";
import { saveColor } from "./save";

/**
 * Sheet «Il tuo colore»: touching a free colour (or Enter or Space on it) saves
 * it at once and closes the sheet; the arrows only move the focus and the
 * choice. A colour taken meanwhile (`23505`) turns off and the sheet stays open.
 * While the save runs the touched colour has the ring and the others do not
 * answer.
 */
export function ColorSheet({
  current,
  taken: initialTaken,
  onClose,
  onSaved,
}: {
  current: ChoosableColor;
  /** Colours of the other members, without names */
  taken: ChoosableColor[];
  onClose: () => void;
  onSaved: (color: ChoosableColor) => void;
}) {
  const base = useId();
  const [shown, setShown] = useState<ChoosableColor>(current);
  const [takenColors, setTakenColors] =
    useState<ChoosableColor[]>(initialTaken);
  const [failure, setFailure] = useState<Failure | "taken" | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const savingRef = useRef(false);
  // Computed once when the sheet opens: the circles do not move under the finger.
  const [order] = useState(() =>
    chosenFirstOrder(
      current,
      initialTaken.map((color) => ({ color })),
    ),
  );
  const takenForGroup = useMemo(
    () => takenColors.map((color) => ({ color })),
    [takenColors],
  );

  // The arrows only move the focus and the choice; a touch, Enter or Space on
  // a colour saves it (WCAG 3.2.2: the sheet does not close on a move). The
  // group reports both the same way, so the arrow keys are marked on the way
  // in and the mark is cleared once the group has handled the key.
  const viaArrow = useRef(false);

  function onSelect(next: ChoosableColor) {
    if (viaArrow.current) {
      viaArrow.current = false;
      if (!savingRef.current) setShown(next);
      return;
    }
    void choose(next);
  }

  async function choose(next: ChoosableColor) {
    if (savingRef.current || next === current) return;
    savingRef.current = true;
    setSaving(true);
    setFailure(null);
    setShown(next);
    const result = await saveColor(next);
    savingRef.current = false;
    setSaving(false);
    if (result.ok) {
      onSaved(next);
      setLeaving(true);
      return;
    }
    setShown(current);
    if (result.reason === "taken") {
      setTakenColors((list) => (list.includes(next) ? list : [...list, next]));
    }
    setFailure(result.reason);
  }

  const helpId = `${base}-aiuto`;
  const errorId = `${base}-errore`;
  const describedBy = failure === "taken" ? `${helpId} ${errorId}` : helpId;

  return (
    <Sheet
      open
      onClose={onClose}
      title={it.colorSheet.title}
      locked={saving}
      closeRequested={leaving}
      data-testid="profilo-foglio-colore"
    >
      <div className="modulo-foglio">
        {failure === "network" || failure === "server" ? (
          <Alert
            variant="errore"
            icon={failure === "network" ? "wifi-off" : "circle-alert"}
          >
            {failure === "network"
              ? it.colorSheet.errorNetwork
              : it.colorSheet.errorServer}
          </Alert>
        ) : null}
        <div
          className={failure === "taken" ? "campo campo--errore" : "campo"}
          onKeyDownCapture={(event) => {
            if (event.key.startsWith("Arrow")) viaArrow.current = true;
          }}
          onKeyDown={() => {
            viaArrow.current = false;
          }}
        >
          <ColorChoice
            aria-label={it.colorSheet.group}
            alignStart
            value={shown}
            order={order}
            taken={takenForGroup}
            busy={saving}
            invalid={failure === "taken" ? true : undefined}
            describedBy={describedBy}
            idPrefix={`${base}-colore`}
            onChange={onSelect}
          />
          <p className="campo__aiuto" id={helpId}>
            {it.colorSheet.help}
          </p>
          {failure === "taken" ? (
            <p className="campo__errore" id={errorId} role="alert">
              <Icon name="circle-alert" size="s" />
              {it.colorSheet.taken}
            </p>
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}
