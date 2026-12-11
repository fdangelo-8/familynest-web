"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  removeMember,
  updateMember,
  type Failure,
} from "@/app/(app)/membri/[id]/actions";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar, type MemberColor } from "@/components/ui/Avatar/Avatar";
import type {
  ChoosableColor,
  TakenColor,
} from "@/components/ui/ColorChoice/ColorChoice";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import {
  MemberSheet,
  type MemberSaveResult,
  type MemberToEdit,
  type MemberValues,
} from "@/components/ui/MemberSheet/MemberSheet";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { formatAge } from "@/lib/datetime";
import { brandText } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";

export type MemberViewProps = {
  id: string;
  name: string;
  color: MemberColor;
  /** The viewer organizes: «Modifica nome e colore» and «Togli» are shown */
  canManage: boolean;
  /** Birth date of the pet (only when `canManage`) */
  birthDate: string | null;
  /** Colours of the OTHER members (only when `canManage`) */
  taken: ReadonlyArray<TakenColor>;
};

type Editable = {
  name: string;
  color: ChoosableColor;
  birthDate: string | null;
};

const failureIcon = (failure: Failure) =>
  failure === "network" ? ("wifi-off" as const) : ("circle-alert" as const);

/**
 * Page of an animal, as it was before its own page (A25a) arrives: head,
 * «Modifica nome e colore» and «Togli». Adults have `AdultView`.
 */
export function MemberView({
  id,
  name: initialName,
  color: initialColor,
  canManage,
  birthDate: initialBirthDate,
  taken,
}: MemberViewProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [current, setCurrent] = useState<Editable>({
    name: initialName,
    color: initialColor as ChoosableColor,
    birthDate: initialBirthDate,
  });
  const { name, color } = current;
  const [editing, setEditing] = useState<MemberToEdit | null>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const unchangedRef = useRef(false);
  const goneRef = useRef(false);

  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const removingRef = useRef(false);
  const [removalError, setRemovalError] = useState<Failure | null>(null);

  const subtitle = current.birthDate
    ? t(it.petAge, { age: formatAge(current.birthDate) })
    : it.petLabel;

  function openEdit() {
    setEditing({
      name,
      kind: "pet",
      color,
      birthDate: current.birthDate,
      hasAccount: false,
    });
  }

  async function onEditSave(values: MemberValues): Promise<MemberSaveResult> {
    const next: Editable = {
      name: values.name,
      color: values.color,
      birthDate: values.birthDate,
    };
    unchangedRef.current = false;
    goneRef.current = false;
    if (
      next.name === current.name &&
      next.color === current.color &&
      next.birthDate === current.birthDate
    ) {
      // Nothing changed: the sheet closes, nothing is written.
      unchangedRef.current = true;
      return { ok: true };
    }
    let result: Awaited<ReturnType<typeof updateMember>>;
    try {
      result = await updateMember(id, next);
    } catch {
      result = { ok: false, reason: "network" };
    }
    if (result.ok) return { ok: true };
    if (result.reason === "gone") {
      goneRef.current = true;
      return { ok: true };
    }
    return { ok: false, reason: result.reason };
  }

  function onEditSaved(values: MemberValues) {
    if (unchangedRef.current) return;
    if (goneRef.current) {
      // The page answers «Questa pagina non c'è».
      router.refresh();
      return;
    }
    const before = current;
    setCurrent({
      name: values.name,
      color: values.color,
      birthDate: values.birthDate,
    });
    router.refresh();
    showToast({
      text: it.saved,
      withoutNav: true,
      onUndo: () => void undoEdit(before),
    });
  }

  async function undoEdit(before: Editable) {
    const hadFocus = !!document.activeElement?.closest(".toast");
    let result: Awaited<ReturnType<typeof updateMember>>;
    try {
      result = await updateMember(id, before);
    } catch {
      result = { ok: false, reason: "network" };
    }
    if (result.ok) {
      setCurrent(before);
      router.refresh();
    } else if (result.reason === "gone") {
      router.refresh();
      return;
    } else {
      showToast({ text: it.undoFailed, icon: null, withoutNav: true });
    }
    if (hadFocus) editRef.current?.focus();
  }

  async function onRemove() {
    if (removingRef.current) return;
    removingRef.current = true;
    setRemoving(true);
    setRemovalError(null);

    let result: Awaited<ReturnType<typeof removeMember>>;
    try {
      result = await removeMember(id);
    } catch {
      result = { ok: false, reason: "network" };
    }
    if (!result.ok) {
      removingRef.current = false;
      setRemoving(false);
      setRemovalError(result.reason);
      return;
    }
    // The toast lives in the layout: it stays after the page changes.
    showToast({ lead: name, text: brandText(it.removed), withoutNav: true });
    // `replace`: going back never returns to the page of someone who is gone.
    router.replace("/nest");
  }

  return (
    <>
      <div className="profilo-testa profilo-testa--riga">
        <Avatar name={name} color={color} size="xl" nameShown />
        <div className="intestazione">
          <h1 className="t-titolo-pagina">{name}</h1>
          <p className="intestazione__sotto">{subtitle}</p>
        </div>
      </div>

      {canManage ? (
        <div className="sezione">
          <ul className="scheda lista">
            <li>
              <button
                ref={editRef}
                type="button"
                className="riga-lista riga-lista--cliccabile"
                aria-haspopup="dialog"
                onClick={openEdit}
              >
                <span className="icona-riquadro">
                  <Icon name="pencil" />
                </span>
                <span className="riga-lista__testo">
                  <span className="riga-lista__titolo">{it.editNameColor}</span>
                </span>
                <span className="riga-lista__valore riga-lista__valore--icona">
                  <Icon name="chevron-right" />
                </span>
              </button>
            </li>
          </ul>
        </div>
      ) : null}

      {canManage ? (
        <>
          <MemberSheet
            open={editing !== null}
            onClose={() => setEditing(null)}
            mode="edit"
            member={editing ?? undefined}
            taken={taken}
            onSave={onEditSave}
            onSaved={onEditSaved}
          />
          {removalError ? (
            <Alert variant="errore" icon={failureIcon(removalError)}>
              {t(
                removalError === "network"
                  ? it.removeFailedNetwork
                  : it.removeFailedServer,
                { name },
              )}
            </Alert>
          ) : null}
          <Button
            variant="pericolo"
            aria-haspopup="dialog"
            loading={removing}
            onClick={() => setConfirming(true)}
          >
            {brandText(it.removeButtonPet, { name })}
          </Button>
          <ConfirmDialog
            open={confirming}
            onClose={() => setConfirming(false)}
            title={brandText(it.removeTitle, { name })}
            text={t(it.removePetText, { name })}
            actions={[
              {
                label: t(it.removeAction, { name }),
                variant: "pericolo-pieno",
                onClick: () => void onRemove(),
              },
            ]}
          />
        </>
      ) : null}
    </>
  );
}
