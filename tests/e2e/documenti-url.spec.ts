import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DOCUMENT_TOPIC_LABELS,
  documentFileName,
  getDocumentFileUrl,
} from "../../src/lib/documents";
import { EXPENSE_CATEGORY_LABELS } from "../../src/lib/expenses";

// Document files (#764): the name of a saved file, the labels, and the way
// `getDocumentFileUrl` tells «not found», network and server failures apart.
// The client is a stand-in: no database is needed.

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

type Row = { object_path: string; status: string } | null;

function fakeClient(options: {
  row?: Row;
  rowError?: { status: number };
  signed?: { url?: string; error?: { status?: number } };
  throws?: boolean;
}): SupabaseClient {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: async () => {
      if (options.throws) throw new Error("offline");
      return options.rowError
        ? {
            data: null,
            error: { message: "x" },
            status: options.rowError.status,
          }
        : { data: options.row ?? null, error: null, status: 200 };
    },
  };
  return {
    from: () => query,
    storage: {
      from: () => ({
        createSignedUrl: async () =>
          options.signed?.error
            ? { data: null, error: options.signed.error }
            : {
                data: {
                  signedUrl: options.signed?.url ?? "https://x/y?token=t",
                },
                error: null,
              },
      }),
    },
  } as unknown as SupabaseClient;
}

test.describe("getDocumentFileUrl", () => {
  const ready: Row = { object_path: "h/d", status: "ready" };

  test("un documento pronto dà l'indirizzo firmato", async () => {
    const result = await getDocumentFileUrl(fakeClient({ row: ready }), "d");
    expect(result).toEqual({ ok: true, url: "https://x/y?token=t" });
  });

  test("CA-18/CA-20: id sconosciuto, di altri o non finito dà not_found", async () => {
    expect(await getDocumentFileUrl(fakeClient({ row: null }), "d")).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(
      await getDocumentFileUrl(
        fakeClient({ row: { object_path: "h/d", status: "uploading" } }),
        "d",
      ),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(
      await getDocumentFileUrl(
        fakeClient({ row: ready, signed: { error: { status: 400 } } }),
        "d",
      ),
    ).toEqual({ ok: false, reason: "not_found" });
  });

  test("CA-21: rete (nessuno status) e server (500) sono distinti", async () => {
    expect(
      await getDocumentFileUrl(
        fakeClient({ row: ready, signed: { error: {} } }),
        "d",
      ),
    ).toEqual({ ok: false, reason: "network" });
    expect(await getDocumentFileUrl(fakeClient({ throws: true }), "d")).toEqual(
      { ok: false, reason: "network" },
    );
    expect(
      await getDocumentFileUrl(
        fakeClient({ row: ready, signed: { error: { status: 500 } } }),
        "d",
      ),
    ).toEqual({ ok: false, reason: "server" });
    expect(
      await getDocumentFileUrl(fakeClient({ rowError: { status: 500 } }), "d"),
    ).toEqual({ ok: false, reason: "server" });
    expect(
      await getDocumentFileUrl(fakeClient({ rowError: { status: 0 } }), "d"),
    ).toEqual({ ok: false, reason: "network" });
  });
});
