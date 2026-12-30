import Link from "next/link";
import {
  PROVIDER_ICON,
  PROVIDER_NAME,
  type ProviderKey,
} from "@/components/calendari-collegati/model";
import { updatedText } from "@/components/calendari-collegati/times";
import { Icon } from "@/components/ui/Icon/Icon";
import { brandText, messages } from "@/lib/brand";
import { toDayKey } from "@/lib/datetime";
import type { StaleAccount } from "./staleAccounts";

const texts = messages.calendariCollegati;

/** A service without a name and an icon here is not shown. */
function isKnown(provider: string): provider is ProviderKey {
  return Object.hasOwn(PROVIDER_NAME, provider);
}

function restOfSentence(account: StaleAccount, now: Date): string {
  const reconnect = account.status === "reconnect";
  if (account.lastSyncedAt === null) {
    return reconnect
      ? texts.homeDelays.reconnectNever
      : texts.homeDelays.lateNever;
  }
  return brandText(
    reconnect ? texts.homeDelays.reconnect : texts.homeDelays.late,
    { when: updatedText(account.lastSyncedAt, now) },
  );
}

/**
 * The rows «in ritardo» of Settimana and Giorno (#1113): one for each linked
 * account that is not updating. Nothing for a period already over.
 */
export function LinkedCalendarDelays({
  accounts,
  people,
  chosen,
  lastDayKey,
  nowMs,
}: {
  accounts: readonly StaleAccount[] | undefined;
  people: readonly { id: string; name: string }[];
  /** The people of the filter; empty means everybody */
  chosen: readonly string[];
  /** Last day of the period shown */
  lastDayKey: string;
  nowMs: number;
}) {
  if (!accounts || lastDayKey < toDayKey(nowMs)) return null;
  const now = new Date(nowMs);
  const rows = accounts.flatMap((account, index) => {
    const { provider } = account;
    const owner = people.find((person) => person.id === account.memberId);
    if (!owner || !isKnown(provider)) return [];
    if (chosen.length > 0 && !chosen.includes(owner.id)) return [];
    const content = (
      <>
        <Icon name={PROVIDER_ICON[provider]} size="l" />
        <span className="ritardi-calendari__testo">
          <b>
            {brandText(texts.accountTitle, {
              provider: PROVIDER_NAME[provider],
              name: owner.name,
            })}
          </b>{" "}
          {restOfSentence(account, now)}
        </span>
      </>
    );
    return [
      <li key={account.accountId ?? `${account.memberId}-${index}`}>
        {account.accountId === null ? (
          <div className="ritardi-calendari__riga">{content}</div>
        ) : (
          <Link
            href={`/calendari-collegati/account/${account.accountId}`}
            className="ritardi-calendari__riga ritardi-calendari__riga--link"
          >
            {content}
            <Icon name="chevron-right" className="ritardi-calendari__freccia" />
          </Link>
        )}
      </li>,
    ];
  });
  if (rows.length === 0) return null;
  return (
    <ul className="ritardi-calendari" aria-label={texts.homeDelays.listLabel}>
      {rows}
    </ul>
  );
}
