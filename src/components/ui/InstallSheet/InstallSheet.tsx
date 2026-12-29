"use client";

import { useState } from "react";
import { BRAND, brandText } from "@/lib/brand";
import { it } from "@/components/install/messages/it";
import { BrandSign } from "../Brand/Brand";
import { Button } from "../Button/Button";
import { Icon } from "../Icon/Icon";
import { Sheet, SheetFooter } from "../Sheet/Sheet";

export type InstallSheetProps = {
  open: boolean;
  /** `android`: the browser has its own window; `ios`: two taps by hand */
  variant: "android" | "ios";
  /** X, Esc, veil, «Non adesso» and «Ho capito»: the invite comes back later */
  onClose: () => void;
  /** «Aggiungi alla Home»; the sheet is locked and busy while it runs */
  onAdd?: () => Promise<void>;
  /** The parent wants the sheet to leave with its exit animation */
  closeRequested?: boolean;
};

/** The sign of `Brand`, with the colours of the real icon in both looks. */
function AppIcon() {
  return (
    <span className="invito-icona__icona" aria-hidden="true">
      <BrandSign />
    </span>
  );
}

/**
 * «Tieni FamilyNest sulla Home» (#148, `mn1-41` and `mn1-42`): the small sheet
 * that offers to add the icon. Who sees it and when is decided by the caller.
 */
export function InstallSheet({
  open,
  variant,
  onClose,
  onAdd,
  closeRequested,
}: InstallSheetProps) {
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const texts = it.invite;

  const add = () => {
    setBusy(true);
    void onAdd?.().finally(() => setBusy(false));
  };

  return (
    <Sheet
      open={open}
      onClose={() => {
        setLeaving(false);
        onClose();
      }}
      title={brandText(texts.title)}
      locked={busy}
      closeRequested={leaving || closeRequested}
      data-testid="invito-icona"
      footer={
        variant === "android" ? (
          <SheetFooter
            onCancel={() => setLeaving(true)}
            cancelLabel={texts.android.later}
            cancelInactive={busy}
            action={{ label: texts.android.add, onClick: add, loading: busy }}
          />
        ) : (
          <Button full onClick={() => setLeaving(true)}>
            {texts.ios.done}
          </Button>
        )
      }
    >
      <InstallSheetBody variant={variant} />
    </Sheet>
  );
}

/** The body of the sheet; the gallery draws it too. */
export function InstallSheetBody({ variant }: { variant: "android" | "ios" }) {
  const texts = it.invite;
  return (
    <div className="invito-icona">
      <div className="invito-icona__riquadro">
        <AppIcon />
        <div>
          <p className="invito-icona__nome">{BRAND.full}</p>
          <p className="invito-icona__riga">
            {variant === "android" ? texts.android.line : texts.ios.line}
          </p>
        </div>
      </div>
      {variant === "android" ? (
        <p className="invito-icona__testo">{texts.android.text}</p>
      ) : (
        // `role="list"`: without numbers Safari drops the role of the list.
        <ol className="invito-icona__passi" role="list">
          <li className="invito-icona__passo">
            <Icon name="share" size="l" />
            <span>{texts.ios.share}</span>
          </li>
          <li className="invito-icona__passo">
            <Icon name="circle-plus" size="l" />
            <span>{texts.ios.add}</span>
          </li>
        </ol>
      )}
    </div>
  );
}
