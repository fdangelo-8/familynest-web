"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { takeAddText } from "../../lib/add-text-handoff";
import { DeadlineSheet } from "../casa-scadenze/DeadlineSheet";
import type { AddType } from "./detect-type";
import { EventSheet } from "./EventSheet";
import { ThingsSheet } from "./ThingsSheet";

/**
 * The entry of the Add sheet. Events open «Nuovo impegno» (A2, #535),
 * deadlines open their own sheet (A9, #542); Spesa, Da fare and the edit of
 * one of them stay in `ThingsSheet` until A7 and A8 move them.
 */
export function AddSheet({
  direct = false,
  initialType = null,
  editId = null,
  editKind = null,
  day = null,
}: {
  direct?: boolean;
  initialType?: AddType | null;
  editId?: string | null;
  editKind?: "da-fare" | "scadenza" | "spesa" | null;
  day?: string | null;
}) {
  // Text left by the search: read once, when the sheet opens
  const [handoff] = useState(() => takeAddText());
  const type = initialType ?? handoff?.type ?? null;
  const startText = handoff?.text ?? null;
  const router = useRouter();
  // Set when the Add sheet of the other types hands over to «Scadenza»
  const [handed, setHanded] = useState<{
    editId: string | null;
    text: string | null;
  } | null>(() =>
    editId === null
      ? type === "scadenza"
        ? { editId: null, text: startText }
        : null
      : editKind === "scadenza"
        ? { editId, text: null }
        : null,
  );
  const saved = useRef(false);
  const [open, setOpen] = useState(true);

  function closeDeadline() {
    setOpen(false);
    if (saved.current) {
      // Saved: the toast must survive, so no page load.
      if (direct) router.replace("/oggi");
      else router.back();
    } else if (direct) {
      // A normal page load: a fresh Today, the focus starts at the top
      window.location.assign(new URL("/oggi", window.location.href).href);
    } else {
      router.back();
    }
  }

  if (handed) {
    return open ? (
      <DeadlineSheet
        editId={handed.editId}
        startText={handed.text}
        onSaved={() => {
          saved.current = true;
        }}
        onClose={closeDeadline}
      />
    ) : null;
  }
  if (editId !== null || (type !== null && type !== "impegno")) {
    return (
      <ThingsSheet
        direct={direct}
        initialType={type === "impegno" || type === "scadenza" ? null : type}
        startText={startText}
        editId={editId}
        editKind={editKind === "scadenza" ? null : editKind}
        onDeadline={setHanded}
      />
    );
  }
  return <EventSheet direct={direct} day={day} startText={startText} />;
}
