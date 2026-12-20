import { it } from "@/lib/i18n/messages/it";

/**
 * Line under a row of Casa when the row has not left yet (no connection):
 * « · in attesa di connessione» at the end, or «In attesa di connessione» alone
 * when the line was empty (#813, decision 93). Without `pending` the line is
 * returned as it is (an empty line stays `undefined`).
 */
export function withPendingInfo(
  info: string | undefined,
  pending: boolean,
): string | undefined {
  const text = info?.trim() ? info : undefined;
  if (!pending) return text;
  return text ? `${text} · ${it.casaFrame.pending}` : it.casaFrame.pendingAlone;
}
