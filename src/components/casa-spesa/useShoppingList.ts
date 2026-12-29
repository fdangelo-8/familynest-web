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
import { plural, t } from "@/lib/i18n";
import { failureOf } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";
import { it } from "./messages/it";
import {
  byCreation,
  byLastTaken,
  nameKey,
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
  | { type: "clear"; token: number; items: ShoppingItem[]; ka: Keepalive }
  | { type: "restore"; items: ShoppingItem[]; ka: Keepalive };

type KeepaliveOutcome = "ok" | "network" | "rejected";

/**
 * The keepalive requests sent for ONE strappo or «Annulla» when the page goes
 * away (#995). The two functions are all or nothing and cannot be repeated (a
 * second call with a done id answers P0001), so the normal request of the op
 * never overtakes its keepalive and never sends the ids it already did.
 */
type Keepalive = {
  pending: Promise<void>[];
  outcomes: KeepaliveOutcome[];
  /** Ids the database has already done through a keepalive that answered ok */
  doneIds: Set<string>;
};

function newKeepalive(): Keepalive {
  return { pending: [], outcomes: [], doneIds: new Set() };
}

/** One keepalive per op; again only if none before it did something. */
function canSendKeepalive(ka: Keepalive): boolean {
  if (ka.pending.length > 0) return false;
  if (ka.outcomes.length === 0) return true;
  // A call that was refused changed nothing: it can be sent again.
  if (!ka.outcomes.includes("ok")) {
    ka.outcomes = [];
    return true;
  }
  return false;
}

async function settleKeepalive(ka: Keepalive): Promise<void> {
  while (ka.pending.length > 0) await Promise.all(ka.pending);
}

function sendKeepalive(
  op: Extract<Op, { type: "clear" | "restore" }>,
  ids: string[],
): void {
  const client = createKeepaliveClient();
  const name =
    op.type === "clear"
      ? "clear_checked_shopping_items"
      : "restore_shopping_items";
  const promise: Promise<void> = Promise.resolve(
    client.rpc(name, { item_ids: ids }),
  )
    .then(
      ({ error, status }): KeepaliveOutcome =>
        !error
          ? "ok"
          : failureOf(status) === "network"
            ? "network"
            : "rejected",
      (): KeepaliveOutcome => "network",
    )
    .then((outcome) => {
      op.ka.outcomes.push(outcome);
      if (outcome === "ok") for (const id of ids) op.ka.doneIds.add(id);
      op.ka.pending = op.ka.pending.filter((p) => p !== promise);
    });
  op.ka.pending.push(promise);
}

type OpResult = "done" | "network";

/** How long the toast of «Svuota» keeps its «Annulla» (decision of #540). */
const UNDO_MS = 10_000;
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

/** Marks the title «Spesa»: where the focus goes when its row is gone. */
export const TITLE_FOCUS = '[data-focus="spesa-heading"]';
/** Marks «Svuota»: where the focus goes back to after «Annulla». */
export const CLEAR_FOCUS = '[data-testid="spesa-svuota"]';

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
  /** Keys of the rows with a change that waits for the connection */
  pending: ReadonlySet<string>;
  /** Adds the things in order; a duplicate gets the toast and is skipped */
  addItems: (names: string[]) => void;
  toggleItem: (key: string) => void;
  /** «Togli le cose prese»: takes away these rows (the taken ones among them) */
  clearTaken: (keys: ReadonlyArray<string>) => void;
  /** «Svuota tutta la lista»: resolves when the function has answered */
  clearAll: () => Promise<void>;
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
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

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
      // A row that is fading out is inert: it cannot take the focus.
      if (target && !target.closest("[inert]")) {
        target.focus();
        break;
      }
    }
    focusRequest.current = null;
    focusPage.current = false;
  });

  const toastRejected = useCallback(() => {
    showToast({ text: it.saveFailed, icon: null });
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
      const draw = () => {
        setItems(() => rows.map((row) => toItem(row, keys, assignees)));
        setMembers(nextMembers);
      };
      // Remember what had the focus: a change by someone else can remove it.
      const active = document.activeElement;
      // Only this column: Da fare rows carry the same data attributes.
      const root = columnOf(rootRef.current);
      if (root && active && root.contains(active)) {
        // Others emptied the list: «Svuota» is leaving, as a row would.
        if (rows.length === 0 && active.matches(CLEAR_FOCUS)) {
          focusRequest.current = [TITLE_FOCUS];
          flushSync(draw);
          return;
        }
        const row = active.closest<HTMLElement>("[data-item-key]");
        // A row that others take away: the focus goes to the title.
        if (row?.dataset.itemKey) {
          const control = active.closest("[data-edit-id]")
            ? "[data-edit-id]"
            : '[role="checkbox"]';
          focusRequest.current = [
            `[data-item-key="${CSS.escape(row.dataset.itemKey)}"] ${control}`,
            TITLE_FOCUS,
          ];
          // Drawn now, not later: the request is served in this same step,
          // so it cannot pull back someone who has moved meanwhile (#1166).
          flushSync(draw);
          return;
        }
      }
      draw();
    },
    [rootRef, setItems],
  );

  /** Which rows have a change that still waits in the queue. */
  const syncPending = useCallback(() => {
    const keys = new Set<string>();
    for (const op of queueRef.current) {
      if (op.type === "add") {
        keys.add(op.tempId);
      } else if (op.type === "check") {
        for (const item of itemsRef.current) {
          if (item.id === op.id || item.key === op.id) keys.add(item.key);
        }
      }
    }
    setPending((current) =>
      current.size === keys.size && [...keys].every((key) => current.has(key))
        ? current
        : keys,
    );
  }, []);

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
              showToast({ lead: op.name, text: it.alreadyIn, icon: null });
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
        const all = op.items
          .map((item) => resolveId(item.id))
          .filter((id): id is string => id !== null);
        if (all.length === 0) return "done";
        // The ticks of these rows must have arrived: the function only takes
        // away rows that are already taken.
        await waitForChecks(all);
        // Never overtake the keepalive of this op; what it did is not sent.
        await settleKeepalive(op.ka);
        const ids = all.filter((id) => !op.ka.doneIds.has(id));
        if (ids.length === 0) return "done";
        const { error } = await supabase.rpc("clear_checked_shopping_items", {
          item_ids: ids,
        });
        if (error) {
          if (isNetworkError(error)) return "network";
          // Refused because the keepalive of this op arrived first: done.
          await settleKeepalive(op.ka);
          if (op.ka.doneIds.size > 0) {
            dirtyRef.current = true;
            return "done";
          }
          setItems((current) => mergeBack(current, op.items));
          toastRejected();
          dirtyRef.current = true;
        }
        // A keepalive of this op still on its way must answer before the next
        // op starts (an old clear must not overtake a later restore).
        await settleKeepalive(op.ka);
        return "done";
      }

      // restore
      const all = op.items
        .map((item) => resolveId(item.id))
        .filter((id): id is string => id !== null);
      if (all.length === 0) return "done";
      await waitForChecks(all);
      await settleKeepalive(op.ka);
      const ids = all.filter((id) => !op.ka.doneIds.has(id));
      if (ids.length === 0) return "done";
      const { error } = await supabase.rpc("restore_shopping_items", {
        item_ids: ids,
      });
      if (error) {
        if (isNetworkError(error)) return "network";
        await settleKeepalive(op.ka);
        if (op.ka.doneIds.size > 0) {
          dirtyRef.current = true;
          return "done";
        }
        const keys = new Set(op.items.map((item) => item.key));
        setItems((current) => current.filter((item) => !keys.has(item.key)));
        toastRejected();
        dirtyRef.current = true;
      }
      await settleKeepalive(op.ka);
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
        syncPending();
      }
    } finally {
      inFlightRef.current = null;
      processingRef.current = false;
      syncPending();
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
      queueRef.current.push(op);
      syncPending();
      void processQueue();
    },
    [processQueue, syncPending],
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

  // The page goes away (#995, CA-12 of #941): every strappo and every
  // «Annulla» still in the queue or on its way is sent again with `keepalive`,
  // ONE call per op (the functions are all or nothing and cannot be repeated:
  // a done or not yet taken id fails the whole call with P0001). Each op
  // remembers its keepalive (`Keepalive`): the normal request waits for it and
  // does not send what it already did, and an op with one on its way gets no
  // second one (`visibilitychange` and `pagehide` both fire).
  // - What a later op of the other kind covers is not sent (a strappo then
  //   «Annulla» of the same rows sends only the restore).
  // - Rows whose tick is still on its way go in a separate call of their own,
  //   so they cannot fail the others. The listeners are added at the first
  //   strappo, after those of `pending-checks`, so the tick leaves first.
  // Limits that remain: two requests of different ops can reach the server in
  // any order once the page is really gone (a strappo still in flight as a
  // normal request may arrive after the restore); a row whose tick is still on
  // its way can stay in «Presi»; ticks queued behind a restore (#995, case b)
  // are not sent on exit; a change of page inside the app removes the
  // listeners while the queue goes on.
  const flushOnExit = useCallback(() => {
    const ops = queueRef.current.filter(
      (op): op is Extract<Op, { type: "clear" | "restore" }> =>
        op.type === "clear" || op.type === "restore",
    );
    ops.forEach((op, index) => {
      if (!canSendKeepalive(op.ka)) return;
      const covered = new Set<string>();
      for (const later of ops.slice(index + 1)) {
        if (later.type === op.type) continue;
        for (const item of later.items) covered.add(item.key);
      }
      const ids = op.items
        .filter((item) => !covered.has(item.key))
        .map((item) => resolveId(item.id))
        .filter((id): id is string => id !== null);
      if (ids.length === 0) return;
      if (op.type === "restore") {
        sendKeepalive(op, ids);
        return;
      }
      const waiting = ids.filter(
        (id) => getPendingCheck("shopping_items", id) !== undefined,
      );
      const ready = ids.filter((id) => !waiting.includes(id));
      if (ready.length > 0) sendKeepalive(op, ready);
      if (waiting.length > 0) sendKeepalive(op, waiting);
    });
  }, [resolveId]);

  const exitCleanup = useRef<(() => void) | null>(null);
  const armExit = useCallback(() => {
    if (exitCleanup.current) return;
    const onHidden = () => {
      if (document.visibilityState === "hidden") flushOnExit();
    };
    window.addEventListener("pagehide", flushOnExit);
    document.addEventListener("visibilitychange", onHidden);
    exitCleanup.current = () => {
      window.removeEventListener("pagehide", flushOnExit);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [flushOnExit]);

  useEffect(() => {
    return () => {
      exitCleanup.current?.();
      exitCleanup.current = null;
    };
  }, []);

  useEffect(() => {
    const timers = settleTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
    };
  }, []);

  const addItems = useCallback(
    (names: string[]) => {
      const added: string[] = [];
      // The first thing that is already there (in the list or earlier in this
      // same submit) gets the toast; the others are skipped quietly.
      let duplicate: string | null = null;
      const seen = new Map<string, string>();
      for (const name of names) {
        const key = nameKey(name);
        const existing = itemsRef.current.find(
          (item) => item.checkedAt === null && nameKey(item.name) === key,
        );
        const repeated = seen.get(key);
        if (existing || repeated !== undefined) {
          duplicate ??= existing?.name ?? repeated ?? name;
          continue;
        }
        seen.set(key, name);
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
        added.push(name);
        enqueue({ type: "add", tempId, name, inserted: false });
      }
      if (duplicate !== null) {
        showToast({ lead: duplicate, text: it.alreadyIn, icon: null });
      }
      if (added.length > 0) {
        setAnnouncement(t(it.added, { names: added.join(", ") }));
      }
    },
    [enqueue, setItems, showToast],
  );

  const toggleItem = useCallback(
    (key: string) => {
      const item = itemsRef.current.find((i) => i.key === key);
      if (!item) return;
      const checked = item.checkedAt === null;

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
          const move = () => setSettling((set) => set.delete(key));
          // Asked now, not at the tap: who has moved meanwhile stays there
          // (#1175).
          const rowHasFocus = columnOf(rootRef.current)
            ?.querySelector(`[data-item-key="${CSS.escape(key)}"]`)
            ?.contains(document.activeElement);
          if (!rowHasFocus) {
            move();
            return;
          }
          // The last thing to take went to «Prese»: the focus goes to the title.
          const lastOne = !itemsRef.current.some(
            (i) => i.checkedAt === null && !settlingRef.current.has(i.key),
          );
          requestFocus([
            ...(checked && lastOne ? [TITLE_FOCUS] : []),
            `[data-item-key="${CSS.escape(key)}"] [role="checkbox"]`,
          ]);
          // Drawn in this same step, as in `applyRead`.
          flushSync(move);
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

  const clearTaken = useCallback(
    (keys: ReadonlyArray<string>) => {
      // Only what the sheet showed as taken (and is still taken) goes away.
      const wanted = new Set(keys);
      const removed = itemsRef.current
        .filter(
          (item) =>
            wanted.has(item.key) &&
            item.checkedAt !== null &&
            !settlingRef.current.has(item.key),
        )
        .sort(byLastTaken);
      if (removed.length === 0) return;
      const removedKeys = new Set(removed.map((item) => item.key));
      const token = ++tearToken.current;
      setItems((current) =>
        current.filter((item) => !removedKeys.has(item.key)),
      );
      armExit();
      enqueue({ type: "clear", token, items: removed, ka: newKeepalive() });

      const undo = () => {
        const queue = queueRef.current;
        const index = queue.findIndex(
          (op) => op.type === "clear" && op.token === token,
        );
        const queued = index >= 0 ? queue[index] : undefined;
        // A strappo already sent with keepalive (maybe done by the database)
        // counts as sent: the restore goes behind it.
        const departed =
          queued?.type === "clear" &&
          (queued.ka.pending.length > 0 || queued.ka.outcomes.length > 0);
        if (index >= 0 && queue[index] !== inFlightRef.current && !departed) {
          // Not sent yet: nothing to take back from the server.
          queue.splice(index, 1);
          mutationRef.current += 1;
        } else {
          enqueue({ type: "restore", items: removed, ka: newKeepalive() });
        }
        setItems((current) => mergeBack(current, removed));
        setAnnouncement(plural(it.restored, removed.length));
        requestFocus([CLEAR_FOCUS, TITLE_FOCUS]);
      };

      showToast({
        text: plural(it.toast.takenRemoved, removed.length),
        icon: null,
        duration: UNDO_MS,
        onUndo: undo,
      });
    },
    [armExit, enqueue, requestFocus, setItems, showToast],
  );

  /** Waits (a few seconds at most) until nothing of ours is still on its way. */
  const waitForIdleQueue = useCallback(async () => {
    for (let i = 0; i < 100 && queueIsBusy(); i += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    }
  }, [queueIsBusy]);

  const clearAll = useCallback(async () => {
    await waitForIdleQueue();
    const supabase = getClient();
    const { data, error } = await supabase.rpc("clear_shopping_list");
    if (error) {
      toastRejected();
      dirtyRef.current = true;
      void refetch();
      return;
    }
    // The server says what it took away, also what others added meanwhile.
    // The rows on screen keep their React key, so «Annulla» brings back the
    // same rows.
    const keys = new Map(itemsRef.current.map((item) => [item.id, item.key]));
    const removed: ShoppingItem[] = (data ?? []).map((row) =>
      toItem(row, keys, new Map()),
    );
    mutationRef.current += 1;
    for (const timer of settleTimers.current.values()) {
      window.clearTimeout(timer);
    }
    settleTimers.current.clear();
    setSettling((set) => set.clear());
    setItems(() => []);
    if (removed.length === 0) return;
    armExit();

    const undo = () => {
      enqueue({ type: "restore", items: removed, ka: newKeepalive() });
      setItems((current) => mergeBack(current, removed));
      setAnnouncement(plural(it.restored, removed.length));
      requestFocus([CLEAR_FOCUS, TITLE_FOCUS]);
    };
    showToast({
      text: plural(it.toast.cleared, removed.length),
      icon: null,
      duration: UNDO_MS,
      onUndo: undo,
    });
  }, [
    armExit,
    enqueue,
    getClient,
    refetch,
    requestFocus,
    setItems,
    setSettling,
    showToast,
    toastRejected,
    waitForIdleQueue,
  ]);

  return {
    status,
    items,
    members,
    meMemberId,
    settling,
    offline: networkDown || browserOffline,
    retrying,
    announcement,
    pending,
    addItems,
    toggleItem,
    clearTaken,
    clearAll,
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
