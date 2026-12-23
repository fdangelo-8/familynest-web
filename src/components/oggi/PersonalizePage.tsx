"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Icon } from "@/components/ui/Icon/Icon";
import { PageError } from "@/components/ui/PageError/PageError";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { useLens } from "@/components/ui/Lens/Lens";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { toDayKey } from "@/lib/datetime";
import { haptic } from "@/lib/haptic";
import { t } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { it } from "./messages/it";
import {
  inToday,
  layoutArgs,
  moveEntry,
  orderOf,
  outOfToday,
  placeText,
  setEnabled,
  setSize,
  sizeText,
  tileCount,
  TILE_HINT,
  TILE_TITLE,
} from "./personalize";
import {
  readPersonalize,
  type HomeTile,
  type LayoutEntry,
  type PersonalizeData,
  type TileSize,
} from "./read";
import { TileSheet } from "./TileSheet";

/**
 * «Personalizza Oggi» (`/oggi/personalizza`, #534 §6, A1b): which boxes are in
 * Oggi, in which order and how big, only for the person. Every release, every
 * «+» and every «Salva» sends the whole list at once (`set_today_layout`); if
 * it fails the page goes back to how it was and says so.
 */

type Loaded =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: PersonalizeData };

/** A row taken with the keys or the finger: the order before it was taken. */
type Grab = { tile: HomeTile; before: LayoutEntry[] };

const HELP_ID = "oggi-personalizza-aiuto";

/** Milliseconds of a duration token (`--durata-rapida`): 200. */
function readDuration(name: string, fallback: number): number {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  const value = parseFloat(raw);
  if (Number.isNaN(value)) return fallback;
  return raw.endsWith("ms") ? value : value * 1000;
}

function Loading() {
  return (
    <SkeletonGroup>
      <Skeleton shape="titolo" />
      <Skeleton shape="riga" />
      <Skeleton shape="riga" />
      <Skeleton shape="riga" />
      <Skeleton shape="riga" />
    </SkeletonGroup>
  );
}

/** `/oggi/personalizza`. */
export function PersonalizePage() {
  const [state, setState] = useState<Loaded>({ status: "loading" });
  const [retrying, setRetrying] = useState(false);
  // Counts the readings: «Riprova» reads again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await readPersonalize(
        createClient(),
        toDayKey(Date.now()),
      );
      if (cancelled) return;
      setState(
        result.ok
          ? { status: "ready", data: result.data }
          : { status: "error" },
      );
      setRetrying(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setRetrying(true);
    setAttempt((count) => count + 1);
  }, []);

  if (state.status === "error") {
    return (
      <main
        id="contenuto"
        tabIndex={-1}
        className="pagina pagina-desktop pagina-desktop--centrata"
      >
        <PageError
          headingLevel={1}
          onRetry={retry}
          retrying={retrying}
          exit={{ label: it.backToToday, href: "/oggi" }}
        />
      </main>
    );
  }

  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina-desktop pagina-desktop--centrata pagina--personalizza"
    >
      <div>
        <h1 className="impostazioni__titolo impostazioni__titolo--cima">
          {it.customizeTitle}
        </h1>
        <p className="impostazioni__frase">{it.customizeText}</p>
      </div>
      {state.status === "ready" ? <Ready data={state.data} /> : <Loading />}
    </main>
  );
}

function Ready({ data }: { data: PersonalizeData }) {
  const [lens] = useLens();
  const { showToast } = useToast();
  const [layout, setLayout] = useState<LayoutEntry[]>(data.layout);
  const [editing, setEditing] = useState<HomeTile | null>(null);
  const [grab, setGrab] = useState<Grab | null>(null);
  const [announcement, setAnnouncement] = useState("");

  // What the page shows now, what the server has, and the writing in turn.
  const shownRef = useRef<LayoutEntry[]>(data.layout);
  const confirmedRef = useRef<LayoutEntry[]>(data.layout);
  const grabRef = useRef<Grab | null>(null);
  const writing = useRef(false);
  const dirty = useRef(false);

  const show = useCallback((next: LayoutEntry[]) => {
    shownRef.current = next;
    setLayout(next);
  }, []);

  const flush = useCallback(async () => {
    if (writing.current) return;
    writing.current = true;
    while (dirty.current) {
      dirty.current = false;
      const sending = shownRef.current;
      let ok = false;
      try {
        const { error } = await createClient().rpc(
          "set_today_layout",
          layoutArgs(sending),
        );
        ok = !error;
      } catch {
        ok = false;
      }
      if (ok) {
        confirmedRef.current = sending;
      } else {
        // Back to how it was, and the message.
        dirty.current = false;
        show(confirmedRef.current);
        showToast({ text: it.customizeSaveFailed, icon: null });
      }
    }
    writing.current = false;
  }, [show, showToast]);

  const commit = useCallback(
    (next: LayoutEntry[]) => {
      show(next);
      dirty.current = true;
      void flush();
    },
    [flush, show],
  );

  // ---------- Moving a row (keys and finger)

  const listRef = useRef<HTMLUListElement>(null);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const handleRefs = useRef(new Map<string, HTMLButtonElement>());
  const refocus = useRef<string | null>(null);
  const tops = useRef(new Map<string, number>());

  const announce = useCallback((text: string) => setAnnouncement(text), []);

  const startGrab = useCallback(
    (tile: HomeTile) => {
      if (grabRef.current) return;
      const next: Grab = { tile, before: shownRef.current };
      grabRef.current = next;
      setGrab(next);
      haptic("leggera");
      const on = inToday(shownRef.current);
      const index = on.findIndex((entry) => entry.tile === tile);
      announce(placeText(it.moveTaken, TILE_TITLE[tile], index, on.length));
    },
    [announce],
  );

  const moveGrab = useCallback(
    (tile: HomeTile, toIndex: number) => {
      const next = moveEntry(shownRef.current, tile, toIndex);
      if (orderOf(next) !== orderOf(shownRef.current)) show(next);
    },
    [show],
  );

  const dropGrab = useCallback(() => {
    const current = grabRef.current;
    if (!current) return;
    grabRef.current = null;
    setGrab(null);
    haptic("leggera");
    const on = inToday(shownRef.current);
    const index = on.findIndex((entry) => entry.tile === current.tile);
    announce(
      placeText(it.moveDropped, TILE_TITLE[current.tile], index, on.length),
    );
    // A release that changed nothing writes nothing.
    if (orderOf(shownRef.current) !== orderOf(current.before)) {
      commit(shownRef.current);
    }
  }, [announce, commit]);

  const cancelGrab = useCallback(() => {
    const current = grabRef.current;
    if (!current) return;
    grabRef.current = null;
    setGrab(null);
    show(current.before);
    announce(it.moveCancelled);
  }, [announce, show]);

  const indexOf = (tile: HomeTile) =>
    inToday(shownRef.current).findIndex((entry) => entry.tile === tile);

  const onHandleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    tile: HomeTile,
  ) => {
    const current = grabRef.current;
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      refocus.current = tile;
      if (current) dropGrab();
      else startGrab(tile);
      return;
    }
    if (!current || current.tile !== tile) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      refocus.current = tile;
      cancelGrab();
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      refocus.current = tile;
      const from = indexOf(tile);
      const to = event.key === "ArrowUp" ? from - 1 : from + 1;
      moveGrab(tile, to);
      const total = inToday(shownRef.current).length;
      announce(placeText(it.moveTo, TILE_TITLE[tile], indexOf(tile), total));
    }
  };

  // Space acts on the key down; the click that follows on the key up is ignored.
  const onHandleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === " ") event.preventDefault();
  };

  const onPointerDown = (
    event: PointerEvent<HTMLButtonElement>,
    tile: HomeTile,
  ) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (grabRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    startGrab(tile);
  };

  const onPointerMove = (
    event: PointerEvent<HTMLButtonElement>,
    tile: HomeTile,
  ) => {
    const current = grabRef.current;
    const list = listRef.current;
    if (!current || current.tile !== tile || !list) return;
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    // Layout positions, not the ones shown by an animation in progress.
    const y = event.clientY - list.getBoundingClientRect().top;
    const on = inToday(shownRef.current);
    let target = on.length - 1;
    for (let index = 1; index < on.length; index++) {
      const entry = on[index];
      const row = entry ? rowRefs.current.get(entry.tile) : undefined;
      if (!row) continue;
      const top = row.offsetTop - list.offsetTop;
      if (y < top + row.offsetHeight) {
        target = index;
        break;
      }
    }
    moveGrab(tile, target);
  };

  const onPointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dropGrab();
  };

  // The rows that change place make room in `--durata-rapida` (200 ms) with
  // `--curva`; with reduced motion they change place at once.
  useLayoutEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const previous = tops.current;
    const next = new Map<string, number>();
    const duration = readDuration("--durata-rapida", 200);
    const easing =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--curva")
        .trim() || "ease-out";
    for (const [tile, row] of rowRefs.current) {
      const top = row.offsetTop;
      next.set(tile, top);
      const before = previous.get(tile);
      if (before === undefined || before === top || reduced.matches) continue;
      if (typeof row.animate !== "function") continue;
      row.animate(
        [{ translate: `0 ${before - top}px` }, { translate: "0 0" }],
        { duration, easing },
      );
    }
    tops.current = next;
  }, [layout]);

  // A row that moves in the list can lose the focus: it goes back to its handle.
  useLayoutEffect(() => {
    const tile = refocus.current;
    if (!tile) return;
    const handle = handleRefs.current.get(tile);
    if (handle && document.activeElement !== handle) handle.focus();
    if (!grabRef.current) refocus.current = null;
  }, [layout, grab]);

  // ---------- The rows

  const on = inToday(layout);
  const off = outOfToday(layout);
  const numbers = useMemo(
    () => ({
      todos: data.todos,
      shoppingCount: data.shoppingCount,
      deadlines: data.deadlines,
      lens,
      meId: data.meId,
    }),
    [data, lens],
  );
  const editingEntry = editing
    ? layout.find((entry) => entry.tile === editing)
    : undefined;

  return (
    <div>
      <p id={HELP_ID} hidden>
        {it.moveHelp}
      </p>
      <div
        className="visivamente-nascosto"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {announcement}
      </div>

      <section className="gruppo-personalizza" aria-labelledby="oggi-in-oggi">
        <h2 className="gruppo-personalizza__titolo" id="oggi-in-oggi">
          {it.groupIn}{" "}
          <span className="gruppo-personalizza__conto">{on.length}</span>
        </h2>
        <ul className="gruppo-personalizza__righe" ref={listRef}>
          {on.map((entry) => {
            if (entry.tile === "day") {
              return (
                <li className="riga-personalizza" key="day">
                  <span
                    className="riga-personalizza__maniglia"
                    aria-hidden="true"
                  />
                  <span className="riga-personalizza__testo">
                    <span className="riga-personalizza__titolo">
                      {it.dayName}
                    </span>
                    <span className="riga-personalizza__info">
                      {it.dayAlways}
                    </span>
                  </span>
                  <span className="riga-personalizza__misura">
                    {it.sizeExpanded}
                  </span>
                </li>
              );
            }
            const tile = entry.tile;
            const taken = grab?.tile === tile;
            return (
              <li
                key={tile}
                ref={(node) => {
                  if (node) rowRefs.current.set(tile, node);
                  else rowRefs.current.delete(tile);
                }}
                className={
                  taken
                    ? "riga-personalizza riga-personalizza--presa"
                    : "riga-personalizza"
                }
                onClick={() => setEditing(tile)}
              >
                <button
                  type="button"
                  className="riga-personalizza__maniglia"
                  aria-label={t(it.moveHandle, { title: TILE_TITLE[tile] })}
                  aria-describedby={HELP_ID}
                  ref={(node) => {
                    if (node) handleRefs.current.set(tile, node);
                    else handleRefs.current.delete(tile);
                  }}
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => onHandleKeyDown(event, tile)}
                  onKeyUp={onHandleKeyUp}
                  onPointerDown={(event) => onPointerDown(event, tile)}
                  onPointerMove={(event) => onPointerMove(event, tile)}
                  onPointerUp={onPointerEnd}
                  onPointerCancel={onPointerEnd}
                >
                  <Icon name="grip-vertical" size="l" />
                </button>
                <span className="riga-personalizza__testo">
                  <span className="riga-personalizza__titolo">
                    {TILE_TITLE[tile]}
                  </span>
                  <span className="riga-personalizza__info">
                    {TILE_HINT[tile]}
                  </span>
                </span>
                <button
                  type="button"
                  className="riga-personalizza__misura"
                  aria-label={t(it.sizeOf, {
                    title: TILE_TITLE[tile],
                    size: sizeText(entry.size),
                  })}
                  aria-haspopup="dialog"
                >
                  {sizeText(entry.size)}
                  <Icon name="chevron-right" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {off.length > 0 ? (
        <section
          className="gruppo-personalizza"
          aria-labelledby="oggi-non-in-oggi"
        >
          <h2 className="gruppo-personalizza__titolo" id="oggi-non-in-oggi">
            {it.groupOut}{" "}
            <span className="gruppo-personalizza__conto">{off.length}</span>
          </h2>
          <ul className="gruppo-personalizza__righe">
            {off.map((entry) => {
              const tile = entry.tile as HomeTile;
              return (
                <li className="riga-personalizza" key={tile}>
                  <button
                    type="button"
                    className="riga-personalizza__aggiungi"
                    aria-label={t(it.addToToday, { title: TILE_TITLE[tile] })}
                    onClick={() =>
                      commit(
                        setEnabled(shownRef.current, tile, true, "expanded"),
                      )
                    }
                  >
                    <Icon name="plus" size="l" />
                  </button>
                  <span className="riga-personalizza__testo">
                    <span className="riga-personalizza__titolo">
                      {TILE_TITLE[tile]}
                    </span>
                    <span className="riga-personalizza__info">
                      {TILE_HINT[tile]}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {editing && editingEntry ? (
        <TileSheet
          key={editing}
          entry={editingEntry}
          count={tileCount(editing, numbers)}
          onSave={(enabled: boolean, size: TileSize) => {
            const entry = shownRef.current.find(
              (item) => item.tile === editing,
            );
            if (!entry) return;
            // Only what changed goes out: nothing changed, nothing is sent.
            if (enabled === entry.enabled && size === entry.size) return;
            commit(
              enabled === entry.enabled
                ? setSize(shownRef.current, editing, size)
                : setEnabled(shownRef.current, editing, enabled, size),
            );
          }}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
