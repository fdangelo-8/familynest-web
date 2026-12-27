"use client";

import { useState } from "react";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";

/**
 * The hidden live region of the waiting row (`ListRow waiting`, #888): it says
 * `text` («Puoi chiederla di nuovo.») once, when `waiting` goes from true to
 * false. The countdown itself is never read. Nothing is said at the first
 * render.
 */
export function WaitingAnnouncement({
  waiting,
  text,
}: {
  waiting: boolean;
  text: string;
}) {
  const [previous, setPrevious] = useState(waiting);
  const [said, setSaid] = useState(false);
  if (previous !== waiting) {
    setPrevious(waiting);
    setSaid(previous && !waiting);
  }
  return (
    <span role="status" aria-live="polite">
      <VisuallyHidden>{said ? text : ""}</VisuallyHidden>
    </span>
  );
}
