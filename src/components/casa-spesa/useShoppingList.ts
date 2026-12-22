"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  notifyListsRefreshed,
  subscribeListsChanged,
} from "@/components/aggiungi/coordination";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import {
  createKeepaliveClient,
  getPendingCheck,
  setPendingCheck,
  subscribePendingChecks,
  type CheckOutcome,
} from "@/lib/pending-checks";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";
import {
  byCreation,
  byLastTaken,
  nameKey,
  thingsLabel,
  type ShoppingItem,
  type ShoppingMember,
} from "./model";

type Client = SupabaseClient<Database>;
type ItemRow = Pick<
  Database["public"]["Tables"]["shopping_items"]["Row"],
  | "id"
  | "name"
  | "quantity"
  | "checked_at"
  | "created_at"
  | "added_by_member_id"
>;

export type ListStatus = "loading" | "ready" | "error";

type Op =
  | { type: "add"; tempId: string; name: string; inserted: boolean }
  | {
      type: "check";
      id: string;
      checked: boolean;
      previousCheckedAt: string | null;
    }
  | { type: "clear"; token: number; items: ShoppingItem[] }
  | { type: "restore"; items: ShoppingItem[] };

type OpResult = "done" | "network";

const SAVE_FAILED =
  "Non siamo riusciti a salvare la modifica. Riprova tra qualche secondo.";
/** Without a working realtime channel the list is re-read this often. */
const FALLBACK_POLL_MS = 4000;
const REFETCH_DELAY_MS = 120;
const DEFAULT_SETTLE_MS = 600;

/** A failed request with no database code never reached the server. */
export function isNetworkError(error: { code?: string | null }): boolean {
  return !error.code;
}

export function readSettleMs(): number {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue("--durata-ampia")
    .trim();
  const value = parseFloat(raw);
  if (Number.isNaN(value)) return DEFAULT_SETTLE_MS;
  return raw.endsWith("ms") ? value : value * 1000;
}

function toItem(
  row: ItemRow,
  keys: Map<string, string>,
  assignees: ReadonlyMap<string, string[]>,
): ShoppingItem {
  return {
    assigneeIds: assignees.get(row.id) ?? [],
    key: keys.get(row.id) ?? row.id,
    id: row.id,
    name: row.name,
    quantity: row.quantity,
    checkedAt: row.checked_at,
    createdAt: row.created_at,
    authorId: row.added_by_member_id,
  };
}

export type Identity = { householdId: string; meMemberId: string | null };

/** Which Nest the signed-in user is in, and which member they are. */
export async function readIdentity(supabase: Client): Promise<Identity | null> {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) return null;
  const [household, member] = await Promise.all([
    supabase.rpc("current_household_id"),
    supabase
      .from("household_members")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  if (household.error || !household.data || member.error) return null;
  return { householdId: household.data, meMemberId: member.data?.id ?? null };
}

type ReadResult =
  | {
      kind: "ok";
      rows: ItemRow[];
      members: ShoppingMember[];
      assignees: Map<string, string[]>;
    }
  | { kind: "network" }
  | { kind: "error" };

async function readEverything(
  supabase: Client,
  householdId: string,
): Promise<ReadResult> {
  const [itemsResult, membersResult, assigneesResult] = await Promise.all([
    supabase
      .from("shopping_items")
      .select("id, name, quantity, checked_at, created_at, added_by_member_id")
      .eq("household_id", householdId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("household_members")
      .select("id, name, color, kind")
      .eq("household_id", householdId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("shopping_item_assignees")
      .select("shopping_item_id, member_id, created_at")
      .eq("household_id", householdId)
      .order("created_at", { ascending: true }),
  ]);
  const failure =
    itemsResult.error ?? membersResult.error ?? assigneesResult.error;
  if (failure) {
    return isNetworkError(failure) ? { kind: "network" } : { kind: "error" };
  }
  const members = membersResult.data ?? [];
  // The order of the people: when they were added, then the order of the Nest.
  const position = new Map(members.map((member, index) => [member.id, index]));
  const sorted = [...(assigneesResult.data ?? [])].sort(
    (a, b) =>
      (a.created_at < b.created_at
        ? -1
        : a.created_at > b.created_at
          ? 1
          : 0) ||
      (position.get(a.member_id) ?? 0) - (position.get(b.member_id) ?? 0),
  );
  const assignees = new Map<string, string[]>();
  for (const link of sorted) {
    const list = assignees.get(link.shopping_item_id) ?? [];
    list.push(link.member_id);
    assignees.set(link.shopping_item_id, list);
  }
  return {
    kind: "ok",
    rows: itemsResult.data ?? [],
    members,
    assignees,
  };
}

export type ShoppingList = {
  status: ListStatus;
  items: ShoppingItem[];
  members: ShoppingMember[];
  /** The member of the signed-in user */
  meMemberId: string | null;
  /** Keys of the rows that were just toggled and wait before changing list */
  settling: ReadonlySet<string>;
  /** The browser is offline or a request did not reach the server */
  offline: boolean;
  retrying: boolean;
  /** Text for the polite live region */
  announcement: string;
  addItem: (name: string) => void;
  toggleItem: (key: string) => void;
  tear: (fromKeyboard: boolean) => void;
  retry: () => void;
  /** After the next render, focuses the first of these selectors that exists */
  requestFocus: (selectors: string[], scope?: "column" | "page") => void;
};

/** The Spesa column inside the Casa page: focus is only handled in here. */
function columnOf(root: HTMLElement | null): HTMLElement | null {
  return root?.querySelector<HTMLElement>('[data-casa-column="spesa"]') ?? null;
}

/**
 * Reads the shopping list of the Nest, keeps it up to date (realtime) and
 * sends the changes. Changes show at once and wait in a queue (in memory)
 * while the connection is down.
 */
export function useShoppingList({
  rootRef,
  onAddRejected,
}: {
  /** The page element: focus requests look for their target inside it */
  rootRef: RefObject<HTMLElement | null>;
  /** The server refused a new thing: gives back its text for the field */
  onAddRejected: (name: string) => void;
}): ShoppingList {
  const { showToast } = useToast();
  const [status, setStatus] = useState<ListStatus>("loading");
  const [householdId, setHouseholdId] = useState<string | null>(null);
  const [meMemberId, setMeMemberId] = useState<string | null>(null);
  const identityRef = useRef<Identity | null>(null);
  const [items, setItemsState] = useState<ShoppingItem[]>([]);
  const [members, setMembers] = useState<ShoppingMember[]>([]);
  const [settling, setSettlingState] = useState<ReadonlySet<string>>(new Set());
  const [networkDown, setNetworkDown] = useState(false);
  const [browserOffline, setBrowserOffline] = useState(false);
  const [retrying, setRetrying] = useState(false);
  // Counts the retries of the first read (only this list is read again).
  const [attempt, setAttempt] = useState(0);
  const [realtimeOk, setRealtimeOk] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const clientRef = useRef<Client | null>(null);
  const itemsRef = useRef<ShoppingItem[]>([]);
  const settlingRef = useRef<Set<string>>(new Set());
  const settleTimers = useRef(new Map<string, number>());
  const queueRef = useRef<Op[]>([]);
  const inFlightRef = useRef<Op | null>(null);
  const processingRef = useRef(false);
  // Checks sent straight to the single writer (not through the queue).
  const directChecksRef = useRef(0);
  const idMapRef = useRef(new Map<string, string>());
  const mutationRef = useRef(0);
  const fetchSeqRef = useRef(0);
  const dirtyRef = useRef(false);
  const refetchTimer = useRef<number | undefined>(undefined);
  const tempCounter = useRef(0);
  const tearToken = useRef(0);
  const focusRequest = useRef<string[] | null>(null);
  const focusPage = useRef(false);
  const onAddRejectedRef = useRef(onAddRejected);

  useEffect(() => {
    onAddRejectedRef.current = onAddRejected;
  }, [onAddRejected]);

  const getClient = useCallback((): Client => {
    clientRef.current ??= createClient();
    return clientRef.current;
  }, []);

  const setItems = useCallback(
    (update: (current: ShoppingItem[]) => ShoppingItem[]) => {
      itemsRef.current = update(itemsRef.current);
      setItemsState(itemsRef.current);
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
  // "page" is for controls outside the columns (the filter chips).
  const requestFocus = useCallback(
    (selectors: string[], scope: "column" | "page" = "column") => {
      focusRequest.current = selectors;
      focusPage.current = scope === "page";
    },
    [],
  );

  // Moves the focus after the render that follows a change (rows change list).
  useLayoutEffect(() => {
    const selectors = focusRequest.current;
    const page = rootRef.current;
    const root = focusPage.current ? page : columnOf(page);
    if (!selectors || !root) return;
    for (const selector of selectors) {
      const target = root.querySelector<HTMLElement>(selector);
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
      rows: ItemRow[],
      nextMembers: ShoppingMember[],
      assignees: ReadonlyMap<string, string[]>,
    ) => {
      const keys = new Map<string, string>();
      for (const item of itemsRef.current) keys.set(item.id, item.key);
      // A check not yet confirmed wins over an older reading of the row.
      rows = rows.map((row) => {
        const wanted = getPendingCheck("shopping_items", row.id);
        if (wanted === undefined || wanted === (row.checked_at !== null)) {
          return row;
        }
        return {
          ...row,
          checked_at: wanted ? new Date().toISOString() : null,
        };
      });
      // Remember what had the focus: a change by someone else can remove it.
      const active = document.activeElement;
      // Only this column: Da fare rows carry the same data attributes.
      const root = columnOf(rootRef.current);
      if (root && active && root.contains(active)) {
        const row = active.closest<HTMLElement>("[data-item-key]");
        const chip = active.closest<HTMLElement>("[data-chip]");
        const headings = [
          '[data-focus="to-take-heading"]',
          '[data-focus="common-heading"]',
        ];
        if (active.closest(".strappo__lama")) {
          focusRequest.current = [
            ".strappo__lama",
            '[data-testid="spesa-presi"] h3',
            ...headings,
          ];
        } else if (row?.dataset.itemKey) {
          const inTaken = row.closest('[data-testid="spesa-presi"]');
          const control = active.closest("[data-edit-id]")
            ? "[data-edit-id]"
            : '[role="checkbox"]';
          focusRequest.current = [
            `[data-item-key="${CSS.escape(row.dataset.itemKey)}"] ${control}`,
            ...(inTaken ? ['[data-testid="spesa-presi"] h3'] : []),
            ...headings,
          ];
        } else if (chip?.dataset.chip) {
          focusRequest.current = [
            `[data-chip="${CSS.escape(chip.dataset.chip)}"]`,
            '[data-focus="common-heading"]',
            '[data-focus="to-take-heading"]',
          ];
        }
      }
      setItems(() => rows.map((row) => toItem(row, keys, assignees)));
      setMembers(nextMembers);
    },
    [rootRef, setItems],
  );

  const queueIsBusy = useCallback(
    () =>
      queueRef.current.length > 0 ||
      processingRef.current ||
      directChecksRef.current > 0,
    [],
  );

  const refetch = useCallback(async () => {
    if (queueIsBusy()) {
      dirtyRef.current = true;
      return;
    }
    const identity = identityRef.current;
    if (!identity) return;
    const supabase = getClient();
    const mutation = mutationRef.current;
    const seq = ++fetchSeqRef.current;
    const result = await readEverything(supabase, identity.householdId);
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
    applyRead(result.rows, result.members, result.assignees);
    notifyListsRefreshed("shopping");
  }, [applyRead, getClient, queueIsBusy]);

  const scheduleRefetch = useCallback(() => {
    window.clearTimeout(refetchTimer.current);
    refetchTimer.current = window.setTimeout(() => {
      void refetch();
    }, REFETCH_DELAY_MS);
  }, [refetch]);

  const resolveId = useCallback((id: string): string | null => {
    const mapped = idMapRef.current.get(id) ?? id;
    return mapped.startsWith("tmp-") ? null : mapped;
  }, []);

  /** Sends the check through the single writer; undoes the row if refused. */
  const writeCheck = useCallback(
    async (
      op: Extract<Op, { type: "check" }>,
      id: string,
    ): Promise<CheckOutcome> => {
      const outcome = await setPendingCheck("shopping_items", id, op.checked);
      if (outcome === "rejected") {
        // The row goes back at once: no waiting in the wrong list.
        for (const item of itemsRef.current) {
          if (item.id !== op.id && item.id !== id) continue;
          const timer = settleTimers.current.get(item.key);
          if (timer !== undefined) window.clearTimeout(timer);
          settleTimers.current.delete(item.key);
          setSettling((set) => set.delete(item.key));
        }
        setItems((current) =>
          current.map((item) =>
            item.id === op.id || item.id === id
              ? { ...item, checkedAt: op.previousCheckedAt }
              : item,
          ),
        );
        toastRejected();
        dirtyRef.current = true;
      }
      return outcome;
    },
    [setItems, setSettling, toastRejected],
  );

  /** Waits until none of these rows has a tick still on its way. */
  const waitForChecks = useCallback((ids: string[]): Promise<void> => {
    const waiting = () =>
      ids.some((id) => getPendingCheck("shopping_items", id) !== undefined);
    if (!waiting()) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const stop = subscribePendingChecks(() => {
        if (waiting()) return;
        stop();
        resolve();
      });
    });
  }, []);

  const runOp = useCallback(
    async (op: Op): Promise<OpResult> => {
      const supabase = getClient();

      if (op.type === "add") {
        if (!op.inserted) {
          const { error } = await supabase
            .from("shopping_items")
            .insert({ name: op.name });
          if (error) {
            if (isNetworkError(error)) return "network";
            setItems((current) => current.filter((i) => i.id !== op.tempId));
            if (error.code === "23505") {
              // Someone else added the same thing a moment ago.
              showToast({ lead: op.name, text: "è già in lista.", icon: null });
            } else {
              toastRejected();
              onAddRejectedRef.current(op.name);
            }
            dirtyRef.current = true;
            return "done";
          }
          op.inserted = true;
        }
        // The new row's id is the database's: read it back (no select after write).
        const identity = identityRef.current;
        if (!identity) return "done";
        const read = await readEverything(supabase, identity.householdId);
        if (read.kind === "network") return "network";
        if (read.kind === "error") return "done";
        const known = new Set(itemsRef.current.map((i) => i.id));
        const match = read.rows
          .filter(
            (row) =>
              !known.has(row.id) &&
              row.checked_at === null &&
              nameKey(row.name) === nameKey(op.name),
          )
          .sort((a, b) => (a.created_at < b.created_at ? -1 : 1))[0];
        if (match) {
          idMapRef.current.set(op.tempId, match.id);
          setItems((current) =>
            current.map((item) =>
              item.id === op.tempId
                ? { ...item, id: match.id, createdAt: match.created_at }
                : item,
            ),
          );
        }
        return "done";
      }

      if (op.type === "check") {
        const id = resolveId(op.id);
        if (!id) return "done";
        // Kept for a retry: if the row was toggled again meanwhile, the later
        // choice has its own write and this one is no longer wanted.
        const shown = itemsRef.current.find(
          (item) => item.id === op.id || item.id === id,
        );
        if (shown && (shown.checkedAt !== null) !== op.checked) return "done";
        const outcome = await writeCheck(op, id);
        return outcome === "network" ? "network" : "done";
      }

      if (op.type === "clear") {
        const ids = op.items
          .map((item) => resolveId(item.id))
          .filter((id): id is string => id !== null);
        if (ids.length === 0) return "done";
        // The ticks of these rows must have arrived: the function only takes
        // away rows that are already taken.
        await waitForChecks(ids);
        const { error } = await supabase.rpc("clear_checked_shopping_items", {
          item_ids: ids,
        });
        if (error) {
          if (isNetworkError(error)) return "network";
          setItems((current) => mergeBack(current, op.items));
          toastRejected();
          dirtyRef.current = true;
        }
        return "done";
      }

      // restore
      const ids = op.items
        .map((item) => resolveId(item.id))
        .filter((id): id is string => id !== null);
      if (ids.length === 0) return "done";
      await waitForChecks(ids);
      const { error } = await supabase.rpc("restore_shopping_items", {
        item_ids: ids,
      });
      if (error) {
        if (isNetworkError(error)) return "network";
        const keys = new Set(op.items.map((item) => item.key));
        setItems((current) => current.filter((item) => !keys.has(item.key)));
        toastRejected();
        dirtyRef.current = true;
      }
      return "done";
    },
    [
      getClient,
      resolveId,
      setItems,
      showToast,
      toastRejected,
      waitForChecks,
      writeCheck,
    ],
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
        inFlightRef.current = op;
        ran = true;
        const result = await runOp(op);
        inFlightRef.current = null;
        if (result === "network") {
          blocked = true;
          break;
        }
        queueRef.current.shift();
      }
    } finally {
      inFlightRef.current = null;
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
  }, [refetch, runOp]);

  const enqueue = useCallback(
    (op: Op) => {
      mutationRef.current += 1;
      queueRef.current.push(op);
      void processQueue();
    },
    [processQueue],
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
      setHouseholdId(identity.householdId);
      setMeMemberId(identity.meMemberId);
      applyRead(result.rows, result.members, result.assignees);
      setStatus("ready");
      setRetrying(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [applyRead, getClient, attempt]);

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

  // Realtime: other members' changes arrive without reloading.
  useEffect(() => {
    if (status !== "ready" || !householdId) return;
    const supabase = getClient();
    let closed = false;
    let channel: ReturnType<Client["channel"]> | null = null;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (closed) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`shopping-items-${householdId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "shopping_items",
            filter: `household_id=eq.${householdId}`,
          },
          scheduleRefetch,
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "shopping_items",
            filter: `household_id=eq.${householdId}`,
          },
          scheduleRefetch,
        )
        .on(
          // Deletions cannot be filtered by Nest: they arrive with the bare id,
          // also from other Nests. The unknown ids are ignored.
          "postgres_changes",
          { event: "DELETE", schema: "public", table: "shopping_items" },
          (payload) => {
            const id = (payload.old as { id?: string }).id;
            if (id && itemsRef.current.some((item) => item.id === id)) {
              scheduleRefetch();
            }
          },
        )
        .subscribe((state) => {
          const connected = state === "SUBSCRIBED";
          setRealtimeOk(connected);
          // Events missed while the channel was down are not sent again.
          if (connected) scheduleRefetch();
        });
    })();
    return () => {
      closed = true;
      window.clearTimeout(refetchTimer.current);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [getClient, householdId, scheduleRefetch, status]);

  // Back on screen (after a sleep timers and sockets may have been stopped).
  useEffect(() => {
    if (status !== "ready") return;
    const handleVisible = () => {
      if (document.visibilityState === "visible") scheduleRefetch();
    };
    document.addEventListener("visibilitychange", handleVisible);
    return () => {
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, [scheduleRefetch, status]);

  // Aggiungi added or took away things: read again without waiting for realtime.
  useEffect(() => {
    if (status !== "ready") return;
    return subscribeListsChanged("shopping", scheduleRefetch);
  }, [scheduleRefetch, status]);

  // Safety net: no realtime channel -> read again every few seconds.
  useEffect(() => {
    if (status !== "ready" || realtimeOk) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refetch();
    }, FALLBACK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [realtimeOk, refetch, status]);

  // While the connection is down the queue is tried again by itself.
  useEffect(() => {
    if (!networkDown) return;
    const timer = window.setInterval(() => {
      if (queueRef.current.length > 0) void processQueue();
      else void refetch();
    }, FALLBACK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [networkDown, processQueue, refetch]);

  // The page goes away (#995, CA-12 of #941): the last choice of the strappo
  // and of «Annulla» (still in the queue or on its way) is sent again with
  // `keepalive`, as the single writer does for the ticks. Only the final state
  // of each row is sent; repeating a request is harmless.
  useEffect(() => {
    const flush = () => {
      const finalState = new Map<string, "clear" | "restore">();
      for (const op of queueRef.current) {
        if (op.type !== "clear" && op.type !== "restore") continue;
        for (const item of op.items) {
          const id = resolveId(item.id);
          if (id) finalState.set(id, op.type === "clear" ? "clear" : "restore");
        }
      }
      if (finalState.size === 0) return;
      const pick = (kind: "clear" | "restore") =>
        [...finalState].filter(([, k]) => k === kind).map(([id]) => id);
      const clearIds = pick("clear");
      const restoreIds = pick("restore");
      const client = createKeepaliveClient();
      if (clearIds.length > 0) {
        void Promise.resolve(
          client.rpc("clear_checked_shopping_items", { item_ids: clearIds }),
        ).catch(() => undefined);
      }
      if (restoreIds.length > 0) {
        void Promise.resolve(
          client.rpc("restore_shopping_items", { item_ids: restoreIds }),
        ).catch(() => undefined);
      }
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [resolveId]);

  useEffect(() => {
    const timers = settleTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
    };
  }, []);

  const addItem = useCallback(
    (name: string) => {
      const existing = itemsRef.current.find(
        (item) =>
          item.checkedAt === null && nameKey(item.name) === nameKey(name),
      );
      if (existing) {
        showToast({ lead: existing.name, text: "è già in lista.", icon: null });
        return;
      }
      tempCounter.current += 1;
      const tempId = `tmp-${tempCounter.current}`;
      setItems((current) => [
        ...current,
        {
          key: tempId,
          id: tempId,
          name,
          quantity: null,
          checkedAt: null,
          createdAt: new Date().toISOString(),
          authorId: identityRef.current?.meMemberId ?? null,
          assigneeIds: [],
        },
      ]);
      setAnnouncement(`Aggiunto: ${name}`);
      enqueue({ type: "add", tempId, name, inserted: false });
    },
    [enqueue, setItems, showToast],
  );

  const toggleItem = useCallback(
    (key: string) => {
      const item = itemsRef.current.find((i) => i.key === key);
      if (!item) return;
      const checked = item.checkedAt === null;
      const rowHadFocus = columnOf(rootRef.current)
        ?.querySelector(`[data-item-key="${key}"] [role="checkbox"]`)
        ?.contains(document.activeElement);

      const running = settleTimers.current.get(key);
      if (running !== undefined) {
        // A second tap while waiting cancels the move.
        window.clearTimeout(running);
        settleTimers.current.delete(key);
        setSettling((set) => set.delete(key));
      } else {
        setSettling((set) => set.add(key));
        const timer = window.setTimeout(() => {
          settleTimers.current.delete(key);
          if (rowHadFocus) {
            requestFocus([`[data-item-key="${key}"] [role="checkbox"]`]);
          }
          setSettling((set) => set.delete(key));
        }, readSettleMs());
        settleTimers.current.set(key, timer);
      }

      setItems((current) =>
        current.map((i) =>
          i.key === key
            ? { ...i, checkedAt: checked ? new Date().toISOString() : null }
            : i,
        ),
      );
      const op: Extract<Op, { type: "check" }> = {
        type: "check",
        id: item.id,
        checked,
        previousCheckedAt: item.checkedAt,
      };
      const id = resolveId(item.id);
      const behindStrappo = queueRef.current.some(
        (queued) =>
          (queued.type === "clear" || queued.type === "restore") &&
          queued.items.some((taken) => taken.key === key),
      );
      if (!id || behindStrappo) {
        // Not inserted yet, or a strappo/restore of this row is still in the
        // queue: the check keeps its place in the queue, behind it.
        enqueue(op);
        return;
      }
      // The write starts at once, outside the queue: the single writer keeps
      // the last choice and sends it with keepalive if the page goes away.
      mutationRef.current += 1;
      directChecksRef.current += 1;
      void writeCheck(op, id).then((outcome) => {
        directChecksRef.current -= 1;
        if (outcome === "network") {
          // No connection: the queue sends it again when the network is back.
          enqueue(op);
        } else if (!queueIsBusy() && dirtyRef.current) {
          dirtyRef.current = false;
          void refetch();
        }
      });
    },
    [
      enqueue,
      queueIsBusy,
      refetch,
      requestFocus,
      resolveId,
      rootRef,
      setItems,
      setSettling,
      writeCheck,
    ],
  );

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

  const tear = useCallback(
    (fromKeyboard: boolean) => {
      // Only what the list shows as taken (and is really taken) goes away.
      const removed = itemsRef.current
        .filter(
          (item) =>
            item.checkedAt !== null && !settlingRef.current.has(item.key),
        )
        .sort(byLastTaken);
      if (removed.length === 0) return;
      const removedKeys = new Set(removed.map((item) => item.key));
      const token = ++tearToken.current;
      setItems((current) =>
        current.filter((item) => !removedKeys.has(item.key)),
      );
      enqueue({ type: "clear", token, items: removed });

      const undo = () => {
        const queue = queueRef.current;
        const index = queue.findIndex(
          (op) => op.type === "clear" && op.token === token,
        );
        if (index >= 0 && queue[index] !== inFlightRef.current) {
          // Not sent yet: nothing to take back from the server.
          queue.splice(index, 1);
          mutationRef.current += 1;
        } else {
          enqueue({ type: "restore", items: removed });
        }
        setItems((current) => mergeBack(current, removed));
        requestFocus([".strappo__lama"]);
      };

      showToast({
        lead: thingsLabel(removed.length),
        text:
          removed.length === 1 ? "tolta dalla lista." : "tolte dalla lista.",
        icon: "scissors",
        onUndo: undo,
      });

      if (fromKeyboard) {
        // The toast stays while it has the focus: the keyboard goes to "Annulla".
        window.setTimeout(() => {
          document.querySelector<HTMLElement>(".toast__azione")?.focus();
        }, 0);
      } else {
        requestFocus([
          '[data-focus="to-take-heading"]',
          '[data-focus="common-heading"]',
          ".campo-rapido__input",
        ]);
      }
    },
    [enqueue, requestFocus, setItems, showToast],
  );

  return {
    status,
    items,
    members,
    meMemberId,
    settling,
    offline: networkDown || browserOffline,
    retrying,
    announcement,
    addItem,
    toggleItem,
    tear,
    retry,
    requestFocus,
  };
}

/** Puts back items that are not in the list (by key), without duplicates. */
function mergeBack(
  current: ShoppingItem[],
  back: ShoppingItem[],
): ShoppingItem[] {
  const present = new Set(current.map((item) => item.key));
  const missing = back.filter((item) => !present.has(item.key));
  return missing.length === 0
    ? current
    : [...current, ...missing].sort(byCreation);
}
