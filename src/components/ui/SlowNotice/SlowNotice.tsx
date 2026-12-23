"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cx } from "../cx";
import { Icon } from "../Icon/Icon";

/** The fade-out: `--durata-salto` */
const LEAVE_MS = 150;

export type SlowNoticeProps = {
  /** The sentence, from the page (for Oggi: «Aggiorno… Intanto vedi …») */
  children: ReactNode;
  /**
   * `false` when the re-read is over: the line fades out in `--durata-salto`
   * and leaves the flow (the content below goes up with no animation).
   * Default true.
   */
  visible?: boolean;
  className?: string;
  "data-testid"?: string;
};

/**
 * «Rete lenta» (#507 F6, `rt1-22`): a line with an icon that turns slowly and
 * the text of the page, no background and no border. `role="status"`. With
 * reduced motion the icon is still.
 */
export function SlowNotice({
  children,
  visible = true,
  className,
  "data-testid": testId,
}: SlowNoticeProps) {
  const [present, setPresent] = useState(visible);
  if (visible && !present) setPresent(true);
  useEffect(() => {
    if (visible || !present) return;
    const timer = window.setTimeout(() => setPresent(false), LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [visible, present]);
  if (!present) return null;
  return (
    <div
      className={cx(
        "riga-aggiorno",
        !visible && "riga-aggiorno--esce",
        className,
      )}
      role="status"
      data-testid={testId}
    >
      <Icon name="refresh-cw" size="s" />
      <span>{children}</span>
    </div>
  );
}
