"use client";

import { useState } from "react";
import { takeAddText } from "../../lib/add-text-handoff";
import type { AddType } from "./detect-type";
import { EventSheet } from "./EventSheet";
import { ThingsSheet } from "./ThingsSheet";

/**
 * The entry of the Add sheet. Events open «Nuovo impegno» (A2, #535); Spesa,
 * Da fare, Scadenza and the edit of one of them stay in `ThingsSheet` until
 * A7, A8 and A9 move them.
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

  if (editId !== null || (type !== null && type !== "impegno")) {
    return (
      <ThingsSheet
        direct={direct}
        initialType={type === "impegno" ? null : type}
        startText={startText}
        editId={editId}
        editKind={editKind}
      />
    );
  }
  return <EventSheet direct={direct} day={day} startText={startText} />;
}
