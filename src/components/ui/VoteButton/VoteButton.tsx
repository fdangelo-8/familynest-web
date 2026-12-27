"use client";

import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { cx } from "../cx";
import { Icon } from "../Icon/Icon";

export type VoteButtonProps = {
  /** Number of votes, shown with the dot for thousands («1.234») */
  count: number;
  /** The reader has voted (`aria-pressed`) */
  voted: boolean;
  /** Title of the proposal: only for the accessible name */
  title: string;
  /**
   * Not available (`received`, `released`, `not_now`): the same look as the
   * voted or not voted button, no hover and no press (the vote here is first
   * of all a count).
   */
  disabled?: boolean;
  /** Saving in progress (`aria-busy`): other taps are ignored */
  busy?: boolean;
  /** Called on a tap; the page decides the new vote and saves it */
  onToggle: () => void;
  className?: string;
  "data-testid"?: string;
};

/** `1234` → `1.234`: the dot for thousands, from four digits too. */
export function formatVotes(count: number): string {
  const whole = Math.max(0, Math.trunc(Number.isFinite(count) ? count : 0));
  return String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Vote of a proposal (`.voto`, B6 #565 §3.1): arrow up over the number. The
 * accessible name starts with the visible number and does not change with the
 * state: `aria-pressed` says it.
 */
export function VoteButton({
  count,
  voted,
  title,
  disabled,
  busy,
  onToggle,
  className,
  "data-testid": testId,
}: VoteButtonProps) {
  const shown = formatVotes(count);
  const name = t(count === 1 ? it.proposals.voteOne : it.proposals.voteOther, {
    count: shown,
    title,
  });
  return (
    <button
      type="button"
      className={cx("voto", className)}
      aria-label={name}
      aria-pressed={voted}
      aria-busy={busy || undefined}
      disabled={disabled}
      onClick={() => {
        if (busy) return;
        onToggle();
      }}
      data-testid={testId}
    >
      <Icon name="chevron-up" />
      <span className="voto__numero">{shown}</span>
    </button>
  );
}
