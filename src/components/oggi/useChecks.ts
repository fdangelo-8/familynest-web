"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { haptic } from "@/lib/haptic";
import {
  hasPendingCheck,
  setPendingCheck,
  type CheckTable,
} from "@/lib/pending-checks";
import { it } from "./messages/it";
import {
  markKey,
  type CheckMark,
  type Mark,
  type TileModel,
  type TileRow,
} from "./tiles";

type CheckableTile = "my_things" | "shopping";

const TABLE: Readonly<Record<CheckableTile, CheckTable>> = {
  my_things: "todos",
  shopping: "shopping_items",
};

type Retry = { tile: CheckableTile; id: string; checked: boolean };

export type Checks = {
  /** The rows checked here, by `markKey` */
  marks: ReadonlyMap<string, Mark>;
  /** Taps the round box of a row: checks it, or puts it back if it is barred */
  toggle: (tile: TileModel, row: TileRow) => void;
  /** Forgets the marks whose write is over (the reading has the truth) */
  settle: () => void;
};

/**
 * The checks of the rows of Oggi (#534 §5, #925). The write starts at once
 * with the single writer (`setPendingCheck`): the database always ends with
 * the last choice, even if the page is left. Here only what the page shows:
 * the row barred while the message is open, gone when it closes, back if the
 * write is refused.
 *
 * Nothing is kept in the browser. A write that did not reach the server
 * (no connection) waits in memory and starts again on `online`, or at once if
 * `online` arrived while it was on its way. A new choice on a row always drops
 * the one that was waiting.
 */
export function useChecks({
  onGone,
}: {
  /** A row is about to leave: the page can move the focus */
  onGone: (key: string) => void;
}): Checks {
  const { showToast, hideToast } = useToast();
  const [marks, setMarksState] = useState<ReadonlyMap<string, Mark>>(new Map());
  const marksRef = useRef<ReadonlyMap<string, Mark>>(marks);
  const retries = useRef(new Map<string, Retry>());
  /** The last choice asked for each row (by `markKey`) */
  const wanted = useRef(new Map<string, boolean>());
  /** The row and place of each row checked here, to put it back if the undo fails */
  const lastBarred = useRef(new Map<string, Mark>());
  const toastKey = useRef<string | null>(null);
  /** How many times the network has come back while this page is open */
  const reconnections = useRef(0);
  const onGoneRef = useRef(onGone);

  useEffect(() => {
    onGoneRef.current = onGone;
  }, [onGone]);

  const setMark = useCallback(
    (key: string, value: Mark | { clear: true } | { mark: CheckMark }) => {
      const next = new Map(marksRef.current);
      if ("clear" in value) {
        next.delete(key);
      } else if ("row" in value) {
        next.set(key, value);
      } else {
        const current = next.get(key);
        if (current) next.set(key, { ...current, mark: value.mark });
      }
      marksRef.current = next;
      setMarksState(next);
    },
    [],
  );

  const send = useCallback(
    (tile: CheckableTile, id: string, checked: boolean) => {
      const key = markKey(tile, id);
      wanted.current.set(key, checked);
      // A choice that waits for the network is old from now on: if the network
      // comes back while this one is on its way, it must not leave again.
      retries.current.delete(key);
      const attempt = () => {
        const seen = reconnections.current;
        void setPendingCheck(TABLE[tile], id, checked).then((outcome) => {
          if (outcome === "superseded") return;
          // An older choice that answers late says nothing: only the last counts.
          if (wanted.current.get(key) !== checked) return;
          if (outcome === "ok") return;
          if (outcome === "network") {
            // The network came back while this request was on its way: its
            // `online` will not come again, so the choice is sent again now,
            // once for each time the network comes back.
            if (reconnections.current !== seen) attempt();
            // No answer: the choice waits in memory for the network.
            else retries.current.set(key, { tile, id, checked });
            return;
          }
          // Refused: the row goes back to how the database has it.
          if (checked) {
            setMark(key, { clear: true });
          } else {
            // The undo was refused: the database has the thing done. The row
            // goes out again with the place it had, with no reading needed.
            const last = lastBarred.current.get(key);
            if (last) setMark(key, { ...last, mark: "gone" });
          }
          showToast({ text: it.checkFailed, icon: null });
        });
      };
      attempt();
    },
    [setMark, showToast],
  );

  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  // The network is back: the choices that did not leave go now.
  useEffect(() => {
    const resend = () => {
      reconnections.current += 1;
      const waiting = [...retries.current.values()];
      retries.current.clear();
      for (const retry of waiting) {
        sendRef.current(retry.tile, retry.id, retry.checked);
      }
    };
    window.addEventListener("online", resend);
    return () => window.removeEventListener("online", resend);
  }, []);

  const toggle = useCallback(
    (tile: TileModel, row: TileRow) => {
      if (!tile.checkable) return;
      const kind = tile.key as CheckableTile;
      const key = markKey(kind, row.id);
      const current = marksRef.current.get(key);
      if (current?.mark === "gone") return;
      if (current?.mark === "barred") {
        // A second tap on the barred row is the same as «Annulla».
        setMark(key, { clear: true });
        send(kind, row.id, false);
        if (toastKey.current === key) hideToast();
        return;
      }
      const barred: Mark = {
        tile: kind,
        mark: "barred",
        row,
        index: Math.max(
          0,
          tile.rows.findIndex((item) => item.id === row.id),
        ),
      };
      lastBarred.current.set(key, barred);
      setMark(key, barred);
      haptic("leggera");
      send(kind, row.id, true);
      toastKey.current = key;
      showToast({
        text: kind === "my_things" ? it.toastDone : it.toastTaken,
        emphasis: row.title,
        after: it.toastEnd,
        onUndo: () => {
          setMark(key, { clear: true });
          send(kind, row.id, false);
        },
        onClose: () => {
          if (toastKey.current === key) toastKey.current = null;
          if (marksRef.current.get(key)?.mark === "barred") {
            onGoneRef.current(key);
            setMark(key, { mark: "gone" });
          }
        },
      });
    },
    [hideToast, send, setMark, showToast],
  );

  const settle = useCallback(() => {
    for (const [key, mark] of marksRef.current) {
      if (mark.mark !== "gone") continue;
      if (retries.current.has(key)) continue;
      if (hasPendingCheck(TABLE[mark.tile as CheckableTile], mark.row.id)) {
        continue;
      }
      setMark(key, { clear: true });
    }
  }, [setMark]);

  return { marks, toggle, settle };
}
