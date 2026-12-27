import { inspect } from "node:util";
import { expect, test } from "@playwright/test";
import { removeOrphanDocumentFiles } from "../../src/lib/storage-cleanup";

// The loop of the cleanup of the files of the documents (#846, CA-10…CA-17),
// with a fake client that records the calls. No database is needed. A «blocked»
// file makes every `remove` call that contains it answer with an error.
//
// These tests run on the desktop project only: they have no page and no
// viewport, so a second run on mobile would prove nothing more.

test.beforeEach(({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Prove del ciclo senza pagina: una sola volta, sul progetto desktop",
  );
});

type Client = Parameters<typeof removeOrphanDocumentFiles>[0];

const NEST = "nest-7f3a";
const pathAt = (index: number) =>
  `${NEST}/file-${String(index).padStart(3, "0")}`;
const paths = (count: number) =>
  Array.from({ length: count }, (_, index) => pathAt(index));

function fakeClient(options: {
  files: string[];
  blocked?: string[];
  listFails?: boolean;
  /** `remove` answers without error and removes nothing. */
  removesNothing?: boolean;
  onList?: () => void;
  onRemove?: () => void;
}) {
  const stored = [...options.files].sort();
  const blocked = new Set(options.blocked);
  const lists: (string | null)[] = [];
  const listed: string[] = [];
  const removes: string[][] = [];
  const client = {
    rpc: async (
      name: string,
      args: { p_limit: number; p_after?: string | null },
    ) => {
      expect(name).toBe("list_document_files_to_remove");
      expect(args.p_limit).toBe(100);
      const after = args.p_after ?? null;
      lists.push(after);
      options.onList?.();
      if (options.listFails) {
        return { data: null, error: { message: `failed near ${pathAt(0)}` } };
      }
      const data = stored
        .filter((path) => after === null || path > after)
        .slice(0, args.p_limit)
        .map((object_path) => ({ object_path }));
      listed.push(...data.map((row) => row.object_path));
      return { data, error: null };
    },
    storage: {
      from: (bucket: string) => {
        expect(bucket).toBe("documents");
        return {
          remove: async (asked: string[]) => {
            removes.push([...asked]);
            options.onRemove?.();
            const stuck = asked.find((path) => blocked.has(path));
            if (stuck) {
              return { data: null, error: { message: `cannot ${stuck}` } };
            }
            if (options.removesNothing) return { data: [], error: null };
            for (const path of asked) stored.splice(stored.indexOf(path), 1);
            return { data: asked.map((name) => ({ name })), error: null };
          },
        };
      },
    },
  };
  return {
    client: client as unknown as Client,
    stored,
    lists,
    listed,
    removes,
  };
}

const later = () => Date.now() + 60_000;

test("CA-10: con i primi 100 file bloccati gli altri 150 sono tolti, con il cursore sull'ultimo percorso", async () => {
  const fake = fakeClient({ files: paths(250), blocked: paths(100) });

  await removeOrphanDocumentFiles(fake.client, later());

  expect(fake.stored).toEqual(paths(100));
  // The fourth read is the empty one that ends the loop.
  expect(fake.lists).toEqual([null, pathAt(99), pathAt(199), pathAt(249)]);
});

test("CA-11 (errore): con un file bloccato in posizione 50 gli altri 99 sono tolti uno per uno e si passa alla pagina dopo", async () => {
  const fake = fakeClient({ files: paths(150), blocked: [pathAt(49)] });

  await removeOrphanDocumentFiles(fake.client, later());

  expect(fake.stored).toEqual([pathAt(49)]);
  // The page, then its 100 files one by one, then the next page.
  expect(fake.removes[0]).toEqual(paths(100));
  expect(fake.removes.slice(1, 101)).toEqual(paths(100).map((path) => [path]));
  expect(fake.removes[101]).toEqual(paths(150).slice(100));
  expect(fake.lists).toEqual([null, pathAt(99), pathAt(149)]);
});

test("CA-12: con 300 file tutti bloccati il ciclo termina da solo dopo 4 letture della lista", async () => {
  const fake = fakeClient({ files: paths(300), blocked: paths(300) });

  await removeOrphanDocumentFiles(fake.client, later());

  expect(fake.lists).toEqual([null, pathAt(99), pathAt(199), pathAt(299)]);
  // No path is given twice by the list.
  expect(fake.listed).toEqual(paths(300));
});

test("CA-13: se remove risponde senza errore con data vuota, si chiede comunque la pagina dopo", async () => {
  const fake = fakeClient({ files: paths(150), removesNothing: true });

  await removeOrphanDocumentFiles(fake.client, later());

  expect(fake.lists).toEqual([null, pathAt(99), pathAt(149)]);
  expect(fake.removes).toEqual([paths(100), paths(150).slice(100)]);
});

test("CA-14 (errore): se la lista risponde con un errore, remove non è mai chiamato e non parte nessuna eccezione", async () => {
  const fake = fakeClient({ files: paths(10), listFails: true });

  await removeOrphanDocumentFiles(fake.client, later());

  expect(fake.lists).toEqual([null]);
  expect(fake.removes).toEqual([]);
});

test("CA-15: oltre la scadenza non parte nessun'altra chiamata", async () => {
  // Time runs out during the first call.
  let clock = 0;
  const fake = fakeClient({
    files: paths(150),
    onList: () => (clock = 2_000),
  });

  await removeOrphanDocumentFiles(fake.client, 1_000, () => clock);

  expect(fake.lists).toEqual([null]);
  expect(fake.removes).toEqual([]);
});

test("CA-15: la scadenza ferma anche il ripasso uno per uno", async () => {
  // Every call to `remove` takes one tick: the page, then three single files.
  let clock = 0;
  const fake = fakeClient({
    files: paths(150),
    blocked: [pathAt(49)],
    onRemove: () => (clock += 1),
  });

  await removeOrphanDocumentFiles(fake.client, 4, () => clock);

  expect(fake.lists).toEqual([null]);
  expect(fake.removes).toEqual([
    paths(100),
    [pathAt(0)],
    [pathAt(1)],
    [pathAt(2)],
  ]);
});

test("CA-15: dopo una pagina tolta oltre la scadenza la lista non è richiesta", async () => {
  // Time runs out during the `remove` of the first page, which succeeds.
  let clock = 0;
  const fake = fakeClient({
    files: paths(150),
    onRemove: () => (clock = 2_000),
  });

  await removeOrphanDocumentFiles(fake.client, 1_000, () => clock);

  expect(fake.lists).toEqual([null]);
  expect(fake.removes).toEqual([paths(100)]);
});

test("CA-16 (stato vuoto): con la lista vuota si legge una volta sola e remove non parte", async () => {
  const fake = fakeClient({ files: [] });

  await removeOrphanDocumentFiles(fake.client, later());

  expect(fake.lists).toEqual([null]);
  expect(fake.removes).toEqual([]);
});

test("CA-17: nessun messaggio di console contiene un percorso dei file", async () => {
  const messages: string[] = [];
  const { log, warn, error } = console;
  const record = (...args: unknown[]) => {
    // `inspect`, not JSON: the message of an `Error` must be seen too, and
    // long arrays must not be cut.
    const whole = {
      depth: Infinity,
      maxArrayLength: Infinity,
      maxStringLength: Infinity,
    };
    messages.push(args.map((arg) => inspect(arg, whole)).join(" "));
  };
  Object.assign(console, { log: record, warn: record, error: record });
  try {
    const fake = fakeClient({ files: paths(250), blocked: paths(100) });
    await removeOrphanDocumentFiles(fake.client, later());
    await removeOrphanDocumentFiles(
      fakeClient({ files: paths(10), listFails: true }).client,
      later(),
    );
  } finally {
    Object.assign(console, { log, warn, error });
  }

  for (const piece of [NEST, "file-"]) {
    expect(messages.filter((message) => message.includes(piece))).toEqual([]);
  }
});
