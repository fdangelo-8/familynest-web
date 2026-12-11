"use client";

import { useId } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import type { IconName } from "@/components/ui/Icon/Icon";
import { ListRow } from "@/components/ui/List/List";
import { Toggle } from "@/components/ui/Toggle/Toggle";
import { useOnline } from "./hooks";
import { it } from "./messages/it";
import type { Failure } from "./model";

/** «Sei offline.»: stays on top of the content, with the line of these pages. */
export function OfflineNotice() {
  const online = useOnline();
  if (online) return null;
  return (
    <Alert variant="offline" className="impostazioni__avviso">
      {it.offlineLine}
    </Alert>
  );
}

/** The error of a saving that did not work, under the section it belongs to. */
export function SaveAlert({
  reason,
  network,
  server,
}: {
  reason: Failure;
  network: string;
  server: string;
}) {
  return (
    <Alert
      variant="errore"
      icon={reason === "network" ? "wifi-off" : "circle-alert"}
      className="impostazioni__avviso"
    >
      {reason === "network" ? network : server}
    </Alert>
  );
}

/**
 * A row with a switch that saves right away. The name of the switch is the
 * title of the row; the line under it describes the switch.
 */
export function SwitchRow({
  icon,
  title,
  line,
  checked,
  busy,
  onChange,
}: {
  icon: IconName;
  title: string;
  line?: string;
  checked: boolean;
  busy: boolean;
  onChange: (next: boolean) => void;
}) {
  const lineId = `${useId()}-riga`;
  return (
    <ListRow
      icon={icon}
      title={title}
      text={line}
      textId={line ? lineId : undefined}
      trailing={
        <Toggle
          checked={checked}
          busy={busy}
          aria-label={title}
          aria-describedby={line ? lineId : undefined}
          onChange={onChange}
        />
      }
    />
  );
}
