"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { setAddText, type AddTextHandoff } from "@/lib/add-text-handoff";
import {
  addRecentSearch,
  cleanSearchText,
  clearRecentSearches,
  readRecentSearches,
  restoreRecentSearches,
} from "@/lib/recent-searches";
import { failureOf } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/client";
import { readDraft, releaseDraft, writeDraft } from "./draft";
import { it } from "./messages/it";
import {
  GROUP_ORDER,
  buildGroups,
  buildPersonRows,
  countRows,
  resultsAnnouncement,
  type FilterKey,
  type RowGroups,
  type RowModel,
} from "./model";
import { useSearch, type SearchPhase } from "./useSearch";
import { useSearchContext } from "./useSearchContext";

export type SurfaceMode = "page" | "palette";

/** Something the arrows can select in the palette. */
export type NavItem = { key: string; activate: () => void };

/**
 * Everything the search does, for the page (mobile) and for the palette
 * (desktop) alike (issue #40). The two shapes only differ in how they draw it
 * and how they leave.
 */
export function useSearchController({
  mode,
  onClose,
  addByReplace,
}: {
  mode: SurfaceMode;
  /** Leaves the search (the arrow, Esc, the veil) */
  onClose: () => void;
  /** Aggiungi takes the place of the search in the history (read when used) */
  addByReplace: () => boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { showToast } = useToast();
  const uid = useId();
  const context = useSearchContext();
  const { people, userId } = context;

  const [text, setTextState] = useState(() => readDraft());
  const [filter, setFilter] = useState<FilterKey>("all");
  const [recentsTick, setRecentsTick] = useState(0);
  const immediateRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const search = useSearch({
    text,
    people,
    ready: context.status !== "loading",
    immediateRef,
  });
  const { phase } = search;

  const setText = useCallback((value: string) => {
    writeDraft(value);
    setTextState(value);
  }, []);
  /** A recent search was chosen: no waiting. */
  const setTextNow = useCallback(
    (value: string) => {
      immediateRef.current = true;
      setText(value);
      inputRef.current?.focus();
    },
    [setText],
  );

  useEffect(() => () => releaseDraft(), []);

  // The field has the focus as the search opens.
  useEffect(() => {
    const field = inputRef.current;
    field?.focus();
    const frame = window.requestAnimationFrame(() => field?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, []);

  // Esc closes the search and does not empty the field. Not while Aggiungi,
  // opened from here, is over it.
  useEffect(() => {
    if (pathname !== "/ricerca") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"]:not(.palette)')) return;
      event.preventDefault();
      onCloseRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [pathname]);

  const peopleById = useMemo(
    () => new Map(people.map((person) => [person.id, person])),
    [people],
  );

  // The members found by name are in the browser already: no request.
  const persons = useMemo(() => buildPersonRows(people, text), [people, text]);
  const groups: RowGroups = useMemo(
    () =>
      buildGroups(search.hits, persons, {
        now: search.now,
        words: search.words,
        people: peopleById,
      }),
    [search.hits, search.now, search.words, persons, peopleById],
  );
  const counts = useMemo(() => countRows(groups), [groups]);

  const searchable = text.replace(/\s/g, "").length >= 2;
  const announcement =
    searchable && search.announcedText !== null
      ? resultsAnnouncement(
          cleanSearchText(search.announcedText),
          filter === "all" ? counts.all : counts[filter],
          filter,
        )
      : "";

  // ---- recent searches ----

  const recents = useMemo(
    () => (userId ? readRecentSearches(userId) : []),
    // `recentsTick` says the storage changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, recentsTick],
  );

  const remember = useCallback(() => {
    if (!userId) return;
    addRecentSearch(userId, text);
    setRecentsTick((value) => value + 1);
  }, [userId, text]);

  const clearRecents = useCallback(() => {
    if (!userId) return;
    const previous = clearRecentSearches(userId);
    setRecentsTick((value) => value + 1);
    inputRef.current?.focus();
    showToast({
      text: it.recents.cleared,
      withoutNav: mode === "page",
      onUndo: () => {
        restoreRecentSearches(userId, previous);
        setRecentsTick((value) => value + 1);
      },
    });
  }, [mode, showToast, userId]);

  // ---- leaving: a result, Aggiungi ----

  const open = useCallback(
    (row: RowModel) => {
      if (row.href === null) return;
      remember();
      router.replace(row.href);
    },
    [remember, router],
  );

  /** A click on a result: the plain click goes through here, a modified one opens a tab. */
  const onRowClick = useCallback(
    (row: RowModel, event: MouseEvent<HTMLElement>) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      open(row);
    },
    [open],
  );

  /** «Aggiungi …»: opens Aggiungi with the text and the type; nothing is saved. */
  const goAdd = useCallback(
    (type: AddTextHandoff["type"]) => {
      remember();
      setAddText({ text: cleanSearchText(text), type });
      if (addByReplace()) router.replace("/aggiungi");
      else router.push("/aggiungi");
    },
    [addByReplace, remember, router, text],
  );

  // ---- things to do ticked from the page (mobile) ----

  const [ticked, setTicked] = useState<{
    version: number;
    ids: ReadonlySet<string>;
  }>({ version: 0, ids: new Set() });
  const doneIds: ReadonlySet<string> =
    ticked.version === search.version ? ticked.ids : NO_IDS;
  const saving = useRef(new Set<string>());

  const changeTicked = useCallback(
    (id: string, done: boolean) => {
      setTicked((current) => {
        const ids = new Set(
          current.version === search.version ? current.ids : [],
        );
        if (done) ids.add(id);
        else ids.delete(id);
        return { version: search.version, ids };
      });
    },
    [search.version],
  );

  /** Ticks waiting for the connection, as in Casa · Da fare: latest wish per thing */
  const pending = useRef(new Map<string, boolean>());
  const changeTickedRef = useRef(changeTicked);
  useEffect(() => {
    changeTickedRef.current = changeTicked;
  });

  /** Writes the tick: «ok», «network» (it waits) or «server» (it was refused). */
  const writeDone = useCallback(async (id: string, done: boolean) => {
    const { error, status } = await createClient()
      .from("todos")
      .update({ done_at: done ? new Date().toISOString() : null })
      .eq("id", id);
    if (error === null) return "ok" as const;
    return failureOf(status);
  }, []);

  /** Sends a tick; the server refusing puts the box back and says so (false). */
  const sendDone = useCallback(
    async (id: string, done: boolean): Promise<boolean> => {
      const result = await writeDone(id, done);
      if (result === "ok") {
        pending.current.delete(id);
        return true;
      }
      if (result === "network") {
        pending.current.set(id, done);
        return true;
      }
      pending.current.delete(id);
      changeTickedRef.current(id, !done);
      showToast({ text: it.saveFailed, icon: null, withoutNav: true });
      return false;
    },
    [showToast, writeDone],
  );

  // The connection is back: what waited goes.
  useEffect(() => {
    const onOnline = () => {
      for (const [id, done] of [...pending.current]) void sendDone(id, done);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [sendDone]);

  const toggleTodo = useCallback(
    async (row: RowModel) => {
      const id = row.todoId;
      if (id === null || saving.current.has(id)) return;
      const markDone = !doneIds.has(id);
      saving.current.add(id);
      changeTicked(id, markDone);
      const kept = await sendDone(id, markDone);
      saving.current.delete(id);
      // Refused by the server: the box is back and the toast said so.
      if (!markDone || !kept) return;
      showToast({
        text: it.todoDone,
        emphasis: row.titleText,
        after: ".",
        withoutNav: true,
        onUndo: () => {
          void (async () => {
            changeTicked(id, false);
            await sendDone(id, false);
            window.requestAnimationFrame(() => {
              document
                .querySelector<HTMLElement>(
                  `[data-item-key="${row.key}"] [role="checkbox"]`,
                )
                ?.focus();
            });
          })();
        },
      });
    },
    [changeTicked, doneIds, sendDone, showToast],
  );

  // ---- keyboard selection in the palette ----

  const items: NavItem[] = useMemo(() => {
    if (mode !== "palette") return [];
    if (phase === "ready") {
      const list: NavItem[] = [];
      for (const kind of GROUP_ORDER) {
        for (const row of groups[kind]) {
          if (row.masked) continue;
          list.push({ key: row.key, activate: () => open(row) });
        }
      }
      // With or without results, the arrows reach the two «Aggiungi …».
      list.push(
        { key: "add-todo", activate: () => goAdd("da-fare") },
        { key: "add-event", activate: () => goAdd("impegno") },
      );
      return list;
    }
    // Offline keeps the recent searches under the notice.
    if (phase === "idle" || phase === "offline") {
      return recents.map((recent, index) => ({
        key: `recent-${index}`,
        activate: () => setTextNow(recent),
      }));
    }
    return [];
  }, [mode, phase, groups, recents, open, goAdd, setTextNow]);

  const scope = `${phase}:${search.version}`;
  const [selected, setSelected] = useState<{
    scope: string;
    key: string | null;
  }>({ scope: "", key: null });
  const defaultKey = phase === "ready" ? (items[0]?.key ?? null) : null;
  const activeKey = selected.scope === scope ? selected.key : defaultKey;
  const select = useCallback(
    (key: string | null) => setSelected({ scope, key }),
    [scope],
  );
  const move = useCallback(
    (delta: 1 | -1) => {
      if (items.length === 0) return;
      const index = items.findIndex((item) => item.key === activeKey);
      if (index < 0) {
        if (delta === 1) select(items[0]?.key ?? null);
        return;
      }
      const next = Math.min(items.length - 1, Math.max(0, index + delta));
      select(items[next]?.key ?? null);
    },
    [activeKey, items, select],
  );
  const activateSelected = useCallback((): boolean => {
    const item = items.find((candidate) => candidate.key === activeKey);
    if (!item) return false;
    item.activate();
    return true;
  }, [activeKey, items]);

  // The selected row stays in view.
  useEffect(() => {
    if (activeKey === null) return;
    document
      .getElementById(`${uid}-${activeKey}`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [activeKey, uid]);

  const itemId = useCallback((key: string) => `${uid}-${key}`, [uid]);

  const controller = {
    uid,
    people,
    peopleById,
    text,
    setText,
    setTextNow,
    filter,
    setFilter,
    phase: phase as SearchPhase,
    retrying: search.retrying,
    retry: search.retry,
    groups,
    counts,
    announcement,
    shownText: cleanSearchText(text),
    recents,
    clearRecents,
    remember,
    onRowClick,
    goAdd,
    doneIds,
    toggleTodo,
    items,
    activeKey,
    select,
    move,
    activateSelected,
    itemId,
  };
  // The field's ref travels apart: an object holding a ref cannot be read
  // while rendering.
  return { ctrl: controller, inputRef };
}

const NO_IDS: ReadonlySet<string> = new Set();

export type SearchController = ReturnType<typeof useSearchController>["ctrl"];
