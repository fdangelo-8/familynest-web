import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { completeJoinStep } from "@/lib/join-steps";
import { readJoinedAdults } from "@/lib/welcome";
import {
  addDays,
  romeDay,
  romeInstant,
  test,
  expect,
  type CasaNest,
} from "../fixtures/casa";
import { createThrowawayUser } from "../fixtures/throwaway-user";
import type { ThrowawayUser } from "../fixtures/throwaway-user";

// Issue #794 (B3 #562): completeJoinStep (src/lib/join-steps.ts) and
// readJoinedAdults (src/lib/welcome.ts). Both are functions of the app called
// here with the session of a throwaway user, on a throwaway Nest. `joined_at`
// is moved with the administrative key only to prepare the data.

type Db = SupabaseClient<Database>;
const typed = (user: ThrowawayUser) => user.client as unknown as Db;

const COLORS: Record<string, Database["public"]["Enums"]["member_color"]> = {
  Elena: "lampone",
  Giulio: "peonia",
  Anna: "basilico",
  Bruno: "cannella",
  Carla: "ceruleo",
};

type Added = { memberId: string; user: ThrowawayUser };

/** Adds an adult with an account to the Nest, with or without the list. */
async function addAdult(
  nest: CasaNest,
  name: string,
  joinedAt: Date,
  options: { list: boolean },
  cleanups: (() => Promise<void>)[],
): Promise<Added> {
  const user = await createThrowawayUser(name);
  cleanups.push(() => user.remove());
  const { data, error } = await user.admin
    .from("household_members")
    .insert({
      household_id: nest.householdId,
      kind: "adult",
      name,
      // One colour per member in a Nest: Marco has «pomodoro».
      color: COLORS[name] ?? "lampone",
      user_id: user.id,
      joined_at: joinedAt.toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`Adulto di prova non aggiunto: ${name}`);
  if (options.list) {
    const { error: listError } = await user.admin
      .from("member_join_steps")
      .insert({ household_id: nest.householdId, member_id: data.id });
    if (listError) throw new Error("Lista di prova non creata");
  }
  return { memberId: data.id, user };
}

/** Marco joined a few days ago, so that everybody else joined after him. */
async function backdateMarco(nest: CasaNest) {
  const { error } = await nest.users
    .Marco!.admin.from("household_members")
    .update({
      joined_at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
    })
    .eq("id", nest.members.Marco!);
  if (error) throw new Error("Data di ingresso di Marco non spostata");
}

/** A client with the session of `user` that records the network responses. */
async function recordingClient(user: ThrowawayUser) {
  const { data } = await user.client.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sessione di prova mancante");
  const bodies: string[] = [];
  const client = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        headers: { Authorization: `Bearer ${token}` },
        fetch: async (input, init) => {
          const response = await fetch(input, init);
          // Only the data reads: the sign-in answer is about the reader.
          if (String(input).includes("/rest/v1/"))
            bodies.push(await response.clone().text());
          return response;
        },
      },
    },
  );
  return { client, bodies };
}

const stepsOf = async (user: ThrowawayUser) => {
  const { data, error } = await user.client.rpc("get_my_join_steps");
  if (error) throw new Error("Lettura della lista fallita");
  return data as { week_done: boolean; notifications_done: boolean }[];
};

test.describe("completeJoinStep (#794)", () => {
  test("CA-1: Elena con la lista, «week» segna il passo", async ({ casa }) => {
    const cleanups: (() => Promise<void>)[] = [];
    try {
      const elena = await addAdult(
        casa,
        "Elena",
        new Date(),
        { list: true },
        cleanups,
      );
      await completeJoinStep("week", typed(elena.user));
      const rows = await stepsOf(elena.user);
      expect(rows[0]?.week_done).toBe(true);
    } finally {
      for (const c of cleanups) await c();
    }
  });

  test("CA-2: due chiamate di «notifications» non cambiano il primo orario", async ({
    casa,
  }) => {
    const cleanups: (() => Promise<void>)[] = [];
    try {
      const elena = await addAdult(
        casa,
        "Elena",
        new Date(),
        { list: true },
        cleanups,
      );
      const readAt = async () => {
        const { data } = await elena.user.admin
          .from("member_join_steps")
          .select("notifications_at")
          .eq("member_id", elena.memberId)
          .single();
        return data?.notifications_at ?? null;
      };
      await completeJoinStep("notifications", typed(elena.user));
      const first = await readAt();
      expect(first).not.toBeNull();
      await completeJoinStep("notifications", typed(elena.user));
      expect(await readAt()).toBe(first);
      expect((await stepsOf(elena.user))[0]?.notifications_done).toBe(true);
    } finally {
      for (const c of cleanups) await c();
    }
  });

  test("CA-3: con un errore 500 non lancia, non scrive in console e chiama una volta", async () => {
    const consoleCalls: unknown[][] = [];
    const methods = ["error", "warn", "log"] as const;
    const originals = methods.map((m) => console[m]);
    methods.forEach((m) => {
      console[m] = (...args: unknown[]) => void consoleCalls.push(args);
    });
    let calls = 0;
    const failing = {
      rpc: () => {
        calls += 1;
        return Promise.resolve({
          data: null,
          error: { message: "boom", code: "500" },
          status: 500,
        });
      },
    } as unknown as Db;
    try {
      await expect(completeJoinStep("week", failing)).resolves.toBeUndefined();
      const throwing = {
        rpc: () => {
          calls += 1;
          return Promise.reject(new Error("offline"));
        },
      } as unknown as Db;
      await expect(completeJoinStep("week", throwing)).resolves.toBeUndefined();
    } finally {
      methods.forEach((m, i) => {
        console[m] = originals[i]!;
      });
    }
    expect(calls).toBe(2);
    expect(consoleCalls).toEqual([]);
  });

  test("CA-4: Marco senza lista non lancia e non crea righe", async ({
    casa,
  }) => {
    const marco = casa.users.Marco!;
    const count = async () => {
      const { count: n } = await marco.admin
        .from("member_join_steps")
        .select("id", { count: "exact", head: true })
        .eq("household_id", casa.householdId);
      return n ?? 0;
    };
    const before = await count();
    await expect(
      completeJoinStep("week", typed(marco)),
    ).resolves.toBeUndefined();
    expect(await count()).toBe(before);
  });

  test("CA-5: «calendar» non è accettato dal compilatore", () => {
    // @ts-expect-error `calendar` is not a step a page can complete
    const refused: Parameters<typeof completeJoinStep>[0] = "calendar";
    expect(refused).toBe("calendar");
  });
});

test.describe("readJoinedAdults (#794)", () => {
  test("CA-6 e CA-7: Marco vede Elena con tre campi e senza user_id; Elena non vede nessuno", async ({
    casa,
  }) => {
    const cleanups: (() => Promise<void>)[] = [];
    try {
      await backdateMarco(casa);
      const elena = await addAdult(
        casa,
        "Elena",
        new Date(),
        { list: true },
        cleanups,
      );
      const { client, bodies } = await recordingClient(casa.users.Marco!);
      const result = await readJoinedAdults(client);
      expect(result.status).toBe("ok");
      if (result.status !== "ok") return;
      expect(result.adults).toHaveLength(1);
      const [only] = result.adults;
      expect(Object.keys(only!).sort()).toEqual(["id", "joined_at", "name"]);
      expect(only!.id).toBe(elena.memberId);
      expect(only!.name).toBe("Elena");
      const wire = bodies.join("\n");
      expect(wire).not.toContain("user_id");
      expect(wire).not.toContain(elena.user.id);
      expect(wire).not.toContain(elena.user.email);

      const asElena = await readJoinedAdults(typed(elena.user));
      expect(asElena).toEqual({ status: "ok", adults: [] });
    } finally {
      for (const c of cleanups) await c();
    }
  });

  test("CA-8: finestra fino a fine giornata di Roma del giorno dopo", async ({
    casa,
  }) => {
    const cleanups: (() => Promise<void>)[] = [];
    try {
      await backdateMarco(casa);
      const today = romeDay();
      const old = await addAdult(
        casa,
        "Elena",
        romeInstant(addDays(today, -2), 23, 30),
        { list: true },
        cleanups,
      );
      const recent = await addAdult(
        casa,
        "Giulio",
        romeInstant(addDays(today, -1), 0, 30),
        { list: true },
        cleanups,
      );
      const result = await readJoinedAdults(typed(casa.users.Marco!));
      expect(result.status).toBe("ok");
      if (result.status !== "ok") return;
      const ids = result.adults.map((a) => a.id);
      expect(ids).toContain(recent.memberId);
      expect(ids).not.toContain(old.memberId);
    } finally {
      for (const c of cleanups) await c();
    }
  });

  test("CA-9: tre adulti di oggi, dal più recente", async ({ casa }) => {
    const cleanups: (() => Promise<void>)[] = [];
    try {
      await backdateMarco(casa);
      const base = Date.now() - 3 * 60 * 1000;
      const names = ["Anna", "Bruno", "Carla"];
      for (const [i, name] of names.entries()) {
        await addAdult(
          casa,
          name,
          new Date(base + i * 60 * 1000),
          { list: false },
          cleanups,
        );
      }
      const result = await readJoinedAdults(typed(casa.users.Marco!));
      expect(result.status).toBe("ok");
      if (result.status !== "ok") return;
      expect(result.adults.map((a) => a.name)).toEqual([
        "Carla",
        "Bruno",
        "Anna",
      ]);
    } finally {
      for (const c of cleanups) await c();
    }
  });

  test("CA-10: chi è uscito dal Nest non c'è", async ({ casa }) => {
    const cleanups: (() => Promise<void>)[] = [];
    try {
      await backdateMarco(casa);
      const elena = await addAdult(
        casa,
        "Elena",
        new Date(),
        { list: true },
        cleanups,
      );
      const { error } = await elena.user.admin
        .from("household_members")
        .delete()
        .eq("id", elena.memberId);
      expect(error).toBeNull();
      const result = await readJoinedAdults(typed(casa.users.Marco!));
      expect(result).toEqual({ status: "ok", adults: [] });
    } finally {
      for (const c of cleanups) await c();
    }
  });

  test("CA-11: con la lettura a 500 risponde error senza eccezione", async () => {
    const failing = {
      auth: {
        getUser: () =>
          Promise.resolve({ data: { user: { id: "u" } }, error: null }),
      },
      from: () => {
        throw new Error("500");
      },
    } as unknown as Db;
    await expect(readJoinedAdults(failing)).resolves.toEqual({
      status: "error",
    });
    const erroring = {
      auth: {
        getUser: () =>
          Promise.resolve({ data: { user: { id: "u" } }, error: null }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            limit: () =>
              Promise.resolve({ data: null, error: { message: "500" } }),
          }),
        }),
      }),
    } as unknown as Db;
    await expect(readJoinedAdults(erroring)).resolves.toEqual({
      status: "error",
    });
  });

  test("CA-12: Paolo di un altro Nest riceve un elenco vuoto, senza dati di quel Nest", async ({
    casa,
    bianchi,
  }) => {
    const cleanups: (() => Promise<void>)[] = [];
    try {
      const elena = await addAdult(
        casa,
        "Elena",
        new Date(),
        { list: true },
        cleanups,
      );
      const { client, bodies } = await recordingClient(bianchi.users.Paolo!);
      const result = await readJoinedAdults(client);
      expect(result).toEqual({ status: "ok", adults: [] });
      const wire = bodies.join("\n");
      expect(wire).not.toContain(elena.memberId);
      expect(wire).not.toContain(elena.user.id);
      expect(wire).not.toContain("Elena");
      expect(wire).not.toContain(casa.householdId);
    } finally {
      for (const c of cleanups) await c();
    }
  });
});
