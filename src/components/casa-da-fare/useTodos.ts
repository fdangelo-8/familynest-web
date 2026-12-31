"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isNetworkError,
  readIdentity,
  readSettleMs,
  type Identity,
} from "@/components/casa-spesa/useShoppingList";
import {
  notifyListsRefreshed,
  subscribeListsChanged,
} from "@/components/aggiungi/coordination";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { getWeekStart } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import {
  getPendingCheck,
  setPendingCheck,
  subscribePendingChecks,
  type CheckOutcome,
} from "@/lib/pending-checks";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";
import { it } from "./messages/it";
import type { PageTodo, TodoMember } from "./model";

type Client = SupabaseClient<Database>;
type TodoRow = Pick<
  Database["public"]["Tables"]["todos"]["Row"],
  | "id"
  | "title"
  | "for_member_id"
  | "due_date"
  | "is_private"
  | "done_at"
  | "done_by_member_id"
  | "created_at"
>;

export type TodosStatus = "loading" | "ready" | "error";

type DoneState = Pick<PageTodo, "doneAt" | "doneSortAt" | "doneById">;

type Op =
  | { type: "add"; tempId: string; title: string; inserted: boolean }
  | {
      type: "done";
      id: string;
      doneAt: string | null;
      previous: DoneState;
      /** The write already started by the single writer, if any */
      promise?: Promise<CheckOutcome>;
    };

type OpResult = "done" | "network";

const SAVE_FAILED = it.saveFailed;
/** While the connection is down the queue is tried again this often. */
const RETRY_MS = 4000;
/** How often "now" is read again (the day can change under an open page). */
const CLOCK_MS = 60 * 1000;

/** The title «Da fare»: the focus goes there when nothing is left to do. */
export const TITLE_FOCUS = '[data-focus="todo-heading"]';

function checkboxSelector(key: string): string {
  return `[data-item-key="${CSS.escape(key)}"] [role="checkbox"]`;
}

function toTodo(
  row: TodoRow,
  keys: Map<string, string>,
  assignees: ReadonlyMap<string, string[]>,
): PageTodo {
  const assigneeIds = assignees.get(row.id) ?? [];
  return {
    key: keys.get(row.id) ?? row.id,
    id: row.id,
    title: row.title,
    assigneeId: assigneeIds[0] ?? null,
    assigneeIds,
    forId: row.for_member_id,
    dueDate: row.due_date,
    isPrivate: row.is_private,
    doneAt: row.done_at,
    doneSortAt: row.done_at,
    doneById: row.done_by_member_id,
    createdAt: row.created_at,
  };
}

type TodoRows = {
  rows: TodoRow[];
  /** Todo id → the people who take care of it, in the order they were added */
  assignees: Map<string, string[]>;
};

type ReadResult =
  | ({ kind: "ok"; members: TodoMember[] } & TodoRows)
  | { kind: "network" }
  | { kind: "error" };

const TODO_COLUMNS =
  "id, title, for_member_id, due_date, is_private, done_at, done_by_member_id, created_at";

/**
 * The things still to do and the ones done since Monday of this week (the
 * ones done before are never read).
 */
async function readTodoRows(
  supabase: Client,
  householdId: string,
): Promise<
  ({ kind: "ok" } & TodoRows) | { kind: "network" } | { kind: "error" }
> {
  const weekStart = getWeekStart(new Date()).toISOString();
  // The people of each thing come with the thing (same filter): only the
  // links of the things that are read.
  const { data, error } = await supabase
    .from("todos")
    .select(`${TODO_COLUMNS}, todo_assignees(member_id, created_at)`)
    .eq("household_id", householdId)
    .or(`done_at.is.null,done_at.gte.${weekStart}`)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .order("created_at", {
      ascending: true,
      referencedTable: "todo_assignees",
    });
  if (error) {
    return isNetworkError(error) ? { kind: "network" } : { kind: "error" };
  }
  const assignees = new Map<string, string[]>();
  const rows: TodoRow[] = [];
  for (const { todo_assignees: links, ...row } of data ?? []) {
    rows.push(row);
    assignees.set(
      row.id,
      links.map((link) => link.member_id),
    );
  }
  return { kind: "ok", rows, assignees };
}

async function readEverything(
  supabase: Client,
  householdId: string,
): Promise<ReadResult> {
  const [todosResult, membersResult] = await Promise.all([
    readTodoRows(supabase, householdId),
    supabase
      .from("household_members")
      .select("id, name, color, kind")
      .eq("household_id", householdId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
  ]);
  if (todosResult.kind !== "ok") return todosResult;
  if (membersResult.error) {
    return isNetworkError(membersResult.error)
      ? { kind: "network" }
      : { kind: "error" };
  }
  return {
    kind: "ok",
    rows: todosResult.rows,
    assignees: todosResult.assignees,
    members: membersResult.data ?? [],
  };
}

export type Todos = {
  status: TodosStatus;
  todos: PageTodo[];
  members: TodoMember[];
  /** The member of the signed-in user */
  meMemberId: string | null;
  /** Keys of the rows that were just toggled and wait before changing group */
  settling: ReadonlySet<string>;
  /** Keys of the rows with a change that has not left yet */
  pending: ReadonlySet<string>;
  /** The Rome day and time the page works with */
  now: Date;
  /** The browser is offline or a request did not reach the server */
  offline: boolean;
  retrying: boolean;
  /** Text for the polite live region */
  announcement: string;
  /** Says a text in the polite live region (the change of view) */
  announce: (text: string) => void;
  addTodo: (title: string) => void;
  toggleTodo: (key: string) => void;
  retry: () => void;
  /** After the next render, focuses the first of these selectors that is on screen */
  requestFocus: (selectors: string[], scope?: "column" | "page") => void;
};

/** The Da fare column inside the Casa page: focus is only handled in here. */
function columnOf(root: HTMLElement | null): HTMLElement | null {
  return (
    root?.querySelector<HTMLElement>('[data-casa-column="da-fare"]') ?? null
  );
}

/**
 * Reads the things to do of the Nest and sends the changes. Changes show at
 * once and wait in a queue (in memory) while the connection is down. The list
 * is read when the page opens: what others change shows after a reload.
 */
export function useTodos({
  rootRef,
  onAddRejected,
}: {
  /** The page element: focus requests look for their target inside it */
  rootRef: RefObject<HTMLElement | null>;
  /** The server refused a new thing: gives back its text for the field */
  onAddRejected: (title: string) => void;
}): Todos {
  const { showToast, hideToast } = useToast();
  const [status, setStatus] = useState<TodosStatus>("loading");
  const [meMemberId, setMeMemberId] = useState<string | null>(null);
  const identityRef = useRef<Identity | null>(null);
  const [todos, setTodosState] = useState<PageTodo[]>([]);
  const [members, setMembers] = useState<TodoMember[]>([]);
  const [settling, setSettlingState] = useState<ReadonlySet<string>>(new Set());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [now, setNow] = useState(() => new Date());
  const [networkDown, setNetworkDown] = useState(false);
  const [browserOffline, setBrowserOffline] = useState(false);
  const [retrying, setRetrying] = useState(false);
  // Counts the retries of the first read (only this list is read again).
  const [attempt, setAttempt] = useState(0);
  const [announcement, setAnnouncement] = useState("");

  const clientRef = useRef<Client | null>(null);
  const todosRef = useRef<PageTodo[]>([]);
  const membersRef = useRef<TodoMember[]>([]);
  const settlingRef = useRef<Set<string>>(new Set());
  const settleStops = useRef(
    new Map<string, { kind: "done" | "undone"; stop: () => void }>(),
  );
  const queueRef = useRef<Op[]>([]);
  const processingRef = useRef(false);
  const idMapRef = useRef(new Map<string, string>());
  const mutationRef = useRef(0);
  const fetchSeqRef = useRef(0);
  const dirtyRef = useRef(false);
  const tempCounter = useRef(0);
  const focusRequest = useRef<string[] | null>(null);
  const focusPage = useRef(false);
  const onAddRejectedRef = useRef(onAddRejected);
  const toggleRef = useRef<(key: string) => void>(() => {});

  useEffect(() => {
    onAddRejectedRef.current = onAddRejected;
  }, [onAddRejected]);

  const getClient = useCallback((): Client => {
    clientRef.current ??= createClient();
    return clientRef.current;
  }, []);

  const setTodos = useCallback(
    (update: (current: PageTodo[]) => PageTodo[]) => {
      todosRef.current = update(todosRef.current);
      setTodosState(todosRef.current);
    },
    [],
  );

  const setSettling = useCallback((update: (set: Set<string>) => void) => {
    const next = new Set(settlingRef.current);
    update(next);
    settlingRef.current = next;
    setSettlingState(next);
  }, []);

  // Default scope is this column: Spesa and Da fare share temporary keys.
  // "page" is for controls outside the column (the title, the +).
  const requestFocus = useCallback(
    (selectors: string[], scope: "column" | "page" = "column") => {
      focusRequest.current = selectors;
      focusPage.current = scope === "page";
    },
    [],
  );

  // Moves the focus after the render that follows a change (rows change group).
  useLayoutEffect(() => {
    const selectors = focusRequest.current;
    const page = rootRef.current;
    const root = focusPage.current ? page : columnOf(page);
    if (!selectors || !root) return;
    for (const selector of selectors) {
      const target = Array.from(
        root.querySelectorAll<HTMLElement>(selector),
      ).find((element) => element.getClientRects().length > 0);
      if (target) {
        target.focus();
        break;
      }
    }
    focusRequest.current = null;
    focusPage.current = false;
  });

  const toastRejected = useCallback(() => {
    showToast({ text: SAVE_FAILED, icon: null });
  }, [showToast]);

  /** Server truth replaces the local list, keeping the React keys. */
  const applyRead = useCallback(
    (
      rows: TodoRow[],
      assignees: ReadonlyMap<string, string[]>,
      nextMembers: TodoMember[],
    ) => {
      const keys = new Map<string, string>();
      for (const todo of todosRef.current) keys.set(todo.id, todo.key);
      // A choice still on its way wins over what was read: the database
      // will end with it (the write may even come from the page before).
      const me = identityRef.current?.meMemberId ?? null;
      const settled = rows.map((row): TodoRow => {
        const wanted = getPendingCheck("todos", row.id);
        if (wanted === undefined || wanted === (row.done_at !== null)) {
          return row;
        }
        return wanted
          ? {
              ...row,
              done_at: new Date().toISOString(),
              done_by_member_id: me,
            }
          : { ...row, done_at: null };
      });
      const draw = () => {
        setTodos(() => settled.map((row) => toTodo(row, keys, assignees)));
        membersRef.current = nextMembers;
        setMembers(nextMembers);
        setNow(new Date());
      };
      // Remember what had the focus: a change by someone else can remove it.
      const active = document.activeElement;
      // Only this column: Spesa rows carry the same data attributes.
      const root = columnOf(rootRef.current);
      if (root && active && root.contains(active)) {
        const row = active.closest<HTMLElement>("[data-item-key]");
        if (row?.dataset.itemKey) {
          focusRequest.current = [
            checkboxSelector(row.dataset.itemKey),
            "[data-focus='todo-heading']",
          ];
          // Drawn now, not later: the request is served in this same step,
          // so it cannot pull back someone who has moved meanwhile (#1170).
          flushSync(draw);
          return;
        }
      }
      draw();
    },
    [rootRef, setTodos],
  );

  const queueIsBusy = useCallback(
    () => queueRef.current.length > 0 || processingRef.current,
    [],
  );

  const refetch = useCallback(async () => {
    if (queueIsBusy()) {
      dirtyRef.current = true;
      return;
    }
    const identity = identityRef.current;
    if (!identity) return;
    const mutation = mutationRef.current;
    const seq = ++fetchSeqRef.current;
    const result = await readEverything(getClient(), identity.householdId);
    if (seq !== fetchSeqRef.current) return;
    if (result.kind === "network") {
      setNetworkDown(true);
      return;
    }
    if (result.kind === "error") return;
    // Something changed while reading: this read is already old.
    if (mutation !== mutationRef.current || queueIsBusy()) {
      dirtyRef.current = true;
      return;
    }
    setNetworkDown(false);
    applyRead(result.rows, result.assignees, result.members);
    notifyListsRefreshed("todos");
  }, [applyRead, getClient, queueIsBusy]);

  /** Which rows have a change that waits in the queue. */
  const syncPending = useCallback(() => {
    const keys = new Set<string>();
    for (const op of queueRef.current) {
      const id = op.type === "add" ? op.tempId : op.id;
      for (const todo of todosRef.current) {
        if (todo.key === id || todo.id === id) keys.add(todo.key);
      }
    }
    setPending((current) =>
      current.size === keys.size && [...keys].every((key) => current.has(key))
        ? current
        : keys,
    );
  }, []);

  const resolveId = useCallback((id: string): string | null => {
    const mapped = idMapRef.current.get(id) ?? id;
    return mapped.startsWith("tmp-") ? null : mapped;
  }, []);

  /** A rejected change: the row goes back at once, no waiting in the wrong group. */
  const stopSettling = useCallback(
    (key: string) => {
      const running = settleStops.current.get(key);
      if (!running) return;
      running.stop();
      settleStops.current.delete(key);
      setSettling((set) => set.delete(key));
    },
    [setSettling],
  );

  const runOp = useCallback(
    async (op: Op): Promise<OpResult> => {
      const supabase = getClient();

      if (op.type === "add") {
        if (!op.inserted) {
          const { error } = await supabase
            .from("todos")
            .insert({ title: op.title });
          if (error) {
            if (isNetworkError(error)) return "network";
            setTodos((current) =>
              current.filter((todo) => todo.id !== op.tempId),
            );
            toastRejected();
            onAddRejectedRef.current(op.title);
            dirtyRef.current = true;
            return "done";
          }
          op.inserted = true;
        }
        // The new row's id is the database's: read it back (no select after write).
        const identity = identityRef.current;
        if (!identity) return "done";
        const read = await readTodoRows(supabase, identity.householdId);
        if (read.kind === "network") return "network";
        if (read.kind === "error") return "done";
        const known = new Set(todosRef.current.map((todo) => todo.id));
        const match = read.rows
          .filter(
            (row) =>
              !known.has(row.id) &&
              row.done_at === null &&
              row.title === op.title,
          )
          .sort((a, b) => (a.created_at < b.created_at ? -1 : 1))[0];
        if (match) {
          idMapRef.current.set(op.tempId, match.id);
          setTodos((current) =>
            current.map((todo) =>
              todo.id === op.tempId
                ? { ...todo, id: match.id, createdAt: match.created_at }
                : todo,
            ),
          );
        }
        return "done";
      }

      const id = resolveId(op.id);
      if (!id) return "done";
      let started = op.promise;
      op.promise = undefined;
      if (!started) {
        // A retry: a later choice on the same row already speaks for it.
        const later = queueRef.current
          .slice(1)
          .some((other) => other.type === "done" && resolveId(other.id) === id);
        if (later) return "done";
        started = setPendingCheck("todos", id, op.doneAt !== null);
      }
      const outcome = await started;
      if (outcome === "network") return "network";
      if (outcome === "rejected") {
        for (const todo of todosRef.current) {
          if (todo.id === op.id || todo.id === id) stopSettling(todo.key);
        }
        setTodos((current) =>
          current.map((todo) =>
            todo.id === op.id || todo.id === id
              ? { ...todo, ...op.previous }
              : todo,
          ),
        );
        toastRejected();
        dirtyRef.current = true;
      }
      return "done";
    },
    [getClient, resolveId, setTodos, stopSettling, toastRejected],
  );

  const processQueue = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    let blocked = false;
    let ran = false;
    try {
      for (;;) {
        const op = queueRef.current[0];
        if (!op) break;
        ran = true;
        const result = await runOp(op);
        if (result === "network") {
          blocked = true;
          break;
        }
        queueRef.current.shift();
        syncPending();
      }
    } finally {
      processingRef.current = false;
    }
    if (blocked) {
      setNetworkDown(true);
      return;
    }
    if (ran) setNetworkDown(false);
    if (dirtyRef.current) {
      dirtyRef.current = false;
      void refetch();
    }
  }, [refetch, runOp, syncPending]);

  const enqueue = useCallback(
    (op: Op) => {
      mutationRef.current += 1;
      if (op.type === "done") {
        // The write starts at once; the single writer keeps the last choice
        // and sends it with keepalive if the page goes away.
        const id = resolveId(op.id);
        if (id) op.promise = setPendingCheck("todos", id, op.doneAt !== null);
      }
      queueRef.current.push(op);
      syncPending();
      void processQueue();
    },
    [processQueue, resolveId, syncPending],
  );

  // First read.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const supabase = getClient();
      const identity = await readIdentity(supabase);
      if (cancelled) return;
      if (!identity) {
        setStatus("error");
        setRetrying(false);
        return;
      }
      const result = await readEverything(supabase, identity.householdId);
      if (cancelled) return;
      if (result.kind !== "ok") {
        setStatus("error");
        setRetrying(false);
        return;
      }
      identityRef.current = identity;
      setMeMemberId(identity.meMemberId);
      applyRead(result.rows, result.assignees, result.members);
      setStatus("ready");
      setRetrying(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [applyRead, getClient, attempt]);

  // A write of the single writer ended (maybe started by the page before):
  // read again so a refusal or an old reading is aligned with the database.
  useEffect(() => {
    if (status !== "ready") return;
    return subscribePendingChecks(() => void refetch());
  }, [refetch, status]);

  // Aggiungi saved, changed or removed a thing: read again.
  useEffect(
    () => subscribeListsChanged("todos", () => void refetch()),
    [refetch],
  );

  // Browser connection.
  useEffect(() => {
    const update = () => setBrowserOffline(!navigator.onLine);
    const handleOnline = () => {
      update();
      void processQueue();
      void refetch();
    };
    update();
    window.addEventListener("offline", update);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", update);
      window.removeEventListener("online", handleOnline);
    };
  }, [processQueue, refetch]);

  // While the connection is down the queue is tried again by itself.
  useEffect(() => {
    if (!networkDown) return;
    const timer = window.setInterval(() => {
      if (queueRef.current.length > 0) void processQueue();
      else void refetch();
    }, RETRY_MS);
    return () => window.clearInterval(timer);
  }, [networkDown, processQueue, refetch]);

  // The day can change while the page is open.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), CLOCK_MS);
    return () => window.clearInterval(timer);
  }, []);

  // The waits of the rows end with the page.
  useEffect(() => {
    const stops = settleStops.current;
    return () => {
      for (const running of stops.values()) running.stop();
    };
  }, []);

  const announce = useCallback((text: string) => setAnnouncement(text), []);

  const addTodo = useCallback(
    (title: string) => {
      tempCounter.current += 1;
      const tempId = `tmp-${tempCounter.current}`;
      setTodos((current) => [
        ...current,
        {
          key: tempId,
          id: tempId,
          title,
          assigneeId: null,
          assigneeIds: [],
          forId: null,
          dueDate: null,
          isPrivate: false,
          doneAt: null,
          doneSortAt: null,
          doneById: null,
          createdAt: new Date().toISOString(),
        },
      ]);
      setAnnouncement(t(it.added, { title }));
      enqueue({ type: "add", tempId, title, inserted: false });
    },
    [enqueue, setTodos],
  );

  const toggleTodo = useCallback(
    (key: string) => {
      const todo = todosRef.current.find((item) => item.key === key);
      if (!todo) return;
      const markDone = todo.doneAt === null;
      const waiting = settleStops.current.get(key);
      const previous: DoneState = {
        doneAt: todo.doneAt,
        doneSortAt: todo.doneSortAt,
        doneById: todo.doneById,
      };
      const doneAt = markDone ? new Date().toISOString() : null;

      /** The row has waited enough: it changes group and keeps the focus. */
      const settle = () => {
        settleStops.current.delete(key);
        const checkbox = columnOf(rootRef.current)?.querySelector(
          checkboxSelector(key),
        );
        if (checkbox?.contains(document.activeElement)) {
          // The last thing to do is done: the box of «Nothing to do» comes
          // and the focus goes to the title of the page.
          const lastOne = todosRef.current.every(
            (item) => item.doneAt !== null,
          );
          requestFocus(lastOne ? [TITLE_FOCUS] : [checkboxSelector(key)]);
        }
        // Drawn in this same step, as in `applyRead`: a read that arrives
        // before the render would replace the focus request (#1347).
        flushSync(() => setSettling((set) => set.delete(key)));
      };

      if (waiting) {
        // A second tap while waiting cancels the move (and the toast).
        waiting.stop();
        settleStops.current.delete(key);
        setSettling((set) => set.delete(key));
        if (waiting.kind === "done") hideToast();
      } else if (markDone) {
        setSettling((set) => set.add(key));
        // The row waits for its toast to close; the stop cancels the wait.
        let cancelled = false;
        settleStops.current.set(key, {
          kind: "done",
          stop: () => {
            cancelled = true;
          },
        });
        showToast({
          text: it.doneToast,
          emphasis: todo.title,
          after: it.doneToastEnd,
          onClose: () => {
            if (!cancelled) settle();
          },
          onUndo: () => {
            toggleRef.current(key);
            requestFocus([checkboxSelector(key)]);
          },
        });
      } else {
        setSettling((set) => set.add(key));
        const timer = window.setTimeout(settle, readSettleMs());
        settleStops.current.set(key, {
          kind: "undone",
          stop: () => window.clearTimeout(timer),
        });
      }

      setTodos((current) =>
        current.map((item) =>
          item.key === key
            ? markDone
              ? {
                  ...item,
                  doneAt,
                  doneSortAt: doneAt,
                  doneById: identityRef.current?.meMemberId ?? null,
                }
              : { ...item, doneAt: null }
            : item,
        ),
      );
      setNow(new Date());
      enqueue({ type: "done", id: todo.id, doneAt, previous });
    },
    [
      enqueue,
      hideToast,
      requestFocus,
      rootRef,
      setSettling,
      setTodos,
      showToast,
    ],
  );

  useEffect(() => {
    toggleRef.current = toggleTodo;
  }, [toggleTodo]);

  const retry = useCallback(() => {
    setRetrying(true);
    if (status === "error") {
      // The first read failed: read this list again, nothing else.
      setAttempt((n) => n + 1);
      return;
    }
    void (async () => {
      await processQueue();
      if (queueRef.current.length === 0) await refetch();
      setRetrying(false);
    })();
  }, [processQueue, refetch, status]);

  return {
    status,
    todos,
    members,
    meMemberId,
    settling,
    pending,
    now,
    offline: networkDown || browserOffline,
    retrying,
    announcement,
    announce,
    addTodo,
    toggleTodo,
    retry,
    requestFocus,
  };
}
