import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import {
  DOCUMENT_TOPIC_LABELS,
  documentFileName,
  getDocumentFileUrl,
} from "../../src/lib/documents";
import { EXPENSE_CATEGORY_LABELS } from "../../src/lib/expenses";
import type { Database } from "../../src/types/database";

// Document files (#764): the name of a saved file, the labels, and the way
// `getDocumentFileUrl` tells «not found», network and server failures apart.
// The client is the real `createClient` of supabase-js with a `fetch` that is
// injected: the library builds the errors, no database is needed.

test("CA-22: il nome del file salvato ha il titolo e l'estensione del tipo", () => {
  expect(documentFileName("Polizza casa 2026.pdf", "application/pdf")).toBe(
    "Polizza casa 2026.pdf",
  );
  expect(documentFileName("Garanzia lavatrice", "image/jpeg")).toBe(
    "Garanzia lavatrice.jpg",
  );
  expect(documentFileName("Foto.PNG", "image/png")).toBe("Foto.PNG");
  expect(documentFileName("Contratto 3/2026", "application/pdf")).toBe(
    "Contratto 3-2026.pdf",
  );
  expect(documentFileName('a\\b:c*d?e"f<g>h|i', "image/webp")).toBe(
    "a-b-c-d-e-f-g-h-i.webp",
  );
});

test("le etichette degli argomenti e delle categorie sono in italiano e complete", () => {
  expect(Object.values(DOCUMENT_TOPIC_LABELS)).toEqual([
    "Casa",
    "Auto",
    "Scuola",
    "Animali",
    "Garanzie e istruzioni",
    "Bollette",
  ]);
  expect(Object.keys(EXPENSE_CATEGORY_LABELS).sort()).toEqual([
    "car",
    "children",
    "groceries",
    "home",
    "other",
    "pets",
  ]);
});

const BASE = "http://127.0.0.1:54321";

type Step =
  { kind: "json"; status: number; body: unknown } | { kind: "throws" };

const json = (status: number, body: unknown): Step => ({
  kind: "json",
  status,
  body,
});
const offline: Step = { kind: "throws" };

/** The row of the table `documents`, as PostgREST gives it. */
const READY = [{ object_path: "h/d", status: "ready" }];
const SIGNED = json(200, { signedURL: "/object/sign/documents/h/d?token=t" });

/**
 * A real client of supabase-js: only the network is replaced. `rest` answers the
 * reading of the row and `sign` the request for the signed address.
 */
function clientWith(steps: { rest: Step; sign?: Step }) {
  const answer = (step: Step | undefined): Response => {
    if (!step || step.kind === "throws") throw new TypeError("fetch failed");
    return new Response(JSON.stringify(step.body), {
      status: step.status,
      headers: { "content-type": "application/json" },
    });
  };
  const calls: string[] = [];
  const client = createClient<Database>(BASE, "anon-key-of-the-tests", {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { retry: false },
    global: {
      fetch: async (input) => {
        const url = typeof input === "string" ? input : (input as Request).url;
        calls.push(url);
        if (url.includes("/rest/v1/documents")) return answer(steps.rest);
        if (url.includes("/storage/v1/object/sign/")) {
          return answer(steps.sign);
        }
        throw new Error(`unexpected request: ${url}`);
      },
    },
  });
  return { client, calls };
}

test.describe("getDocumentFileUrl con un vero client", () => {
  test("un documento pronto dà l'indirizzo firmato", async () => {
    const { client } = clientWith({ rest: json(200, READY), sign: SIGNED });
    const result = await getDocumentFileUrl(client, "d");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.url).toContain("/object/sign/documents/h/d?token=t");
    }
  });

  test("CA-18, CA-20: id sconosciuto, di altri, non finito o non valido dà not_found", async () => {
    const notFound = { ok: false, reason: "not_found" };
    // No row (unknown id, another Nest, someone else's «Solo io»: the rules of
    // the database give back nothing).
    expect(
      await getDocumentFileUrl(clientWith({ rest: json(200, []) }).client, "d"),
    ).toEqual(notFound);
    // An upload that is not finished.
    expect(
      await getDocumentFileUrl(
        clientWith({
          rest: json(200, [{ object_path: "h/d", status: "uploading" }]),
        }).client,
        "d",
      ),
    ).toEqual(notFound);
    // The file is gone from Storage.
    expect(
      await getDocumentFileUrl(
        clientWith({
          rest: json(200, READY),
          sign: json(400, {
            statusCode: "404",
            error: "not_found",
            message: "Object not found",
          }),
        }).client,
        "d",
      ),
    ).toEqual(notFound);
    // An id that is not a uuid: PostgREST answers 400, the answer is the same.
    expect(
      await getDocumentFileUrl(
        clientWith({
          rest: json(400, {
            code: "22P02",
            message: 'invalid input syntax for type uuid: "x"',
          }),
        }).client,
        "x",
      ),
    ).toEqual(notFound);
  });

  test("CA-21: la rete che manca e il server che sbaglia sono distinti", async () => {
    // The request never arrives: `fetch` throws on the row, then on Storage.
    expect(
      await getDocumentFileUrl(clientWith({ rest: offline }).client, "d"),
    ).toEqual({ ok: false, reason: "network" });
    expect(
      await getDocumentFileUrl(
        clientWith({ rest: json(200, READY), sign: offline }).client,
        "d",
      ),
    ).toEqual({ ok: false, reason: "network" });
    // The server answers with an error.
    expect(
      await getDocumentFileUrl(
        clientWith({ rest: json(500, { message: "boom" }) }).client,
        "d",
      ),
    ).toEqual({ ok: false, reason: "server" });
    expect(
      await getDocumentFileUrl(
        clientWith({
          rest: json(200, READY),
          sign: json(500, { message: "boom" }),
        }).client,
        "d",
      ),
    ).toEqual({ ok: false, reason: "server" });
  });

  test("non chiede l'indirizzo di Storage se la riga non c'è", async () => {
    const { client, calls } = clientWith({ rest: json(200, []) });
    await getDocumentFileUrl(client, "d");
    expect(calls.some((url) => url.includes("/storage/"))).toBe(false);
  });
});
