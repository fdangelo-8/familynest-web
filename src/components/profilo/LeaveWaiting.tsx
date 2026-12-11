"use client";

import { List, ListRow } from "@/components/ui/List/List";
import { useShellLayout } from "@/lib/breakpoints";
import { it } from "./messages/it";

/**
 * «Esci» and «Elimina l'account» while the page loads: already there, same
 * place and same text as in `DangerZone`, but inactive (rows that stay still,
 * no button) until the page arrives.
 */
export function LeaveWaiting() {
  const computer = useShellLayout() !== "telefono";
  return (
    <List flush>
      <ListRow
        icon="log-out"
        title={computer ? it.signOutComputer : it.signOut}
      />
      <ListRow icon="trash-2" tone="danger" title={it.deleteAccount} />
    </List>
  );
}
