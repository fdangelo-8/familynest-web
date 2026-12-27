import { expect, test } from "@playwright/test";
import {
  documentsSection,
  expensesSection,
  type DocumentRow,
  type ExpenseRow,
} from "../../src/app/(app)/profilo/dati/sections";

// The sections «documenti» (#764) and «spese» (#771) of the file «I tuoi dati»,
// built from rows already read: filters, fields, order and labels. No database
// is needed; the reading (and the `null` of the whole file) is in `build.ts`.

const ME = "member-me";
const OTHER = "member-other";
const names: Record<string, string> = { [ME]: "Marco", [OTHER]: "Rita" };
const nameOf = (id: string | null) => (id ? (names[id] ?? null) : null);

const documentRow = (over: Partial<DocumentRow> = {}): DocumentRow => ({
  title: "Polizza casa",
  topic: "home",
  is_private: false,
  mime_type: "application/pdf",
  size_bytes: 1234,
  page_count: 6,
  created_at: "2026-11-04T14:52:00+00:00",
  status: "ready",
  created_by_member_id: ME,
  ...over,
});

const expenseRow = (over: Partial<ExpenseRow> = {}): ExpenseRow => ({
  spent_on: "2026-11-04",
  amount_cents: 123456,
  description: "Pizza con i nonni",
  category: "groceries",
  paid_by_member_id: ME,
  is_private: false,
  settlement_id: null,
  created_at: "2026-11-04T14:52:00+00:00",
  created_by_member_id: ME,
  ...over,
});

test.describe("documenti", () => {
  test("CA-15 (#764): una lettura finita in errore dà null, mai un file parziale", () => {
    expect(
      documentsSection({ data: null, error: { message: "boom" } }, ME),
    ).toBeNull();
    // An error wins even if some rows came with it.
    expect(
      documentsSection({ data: [documentRow()], error: { message: "x" } }, ME),
    ).toBeNull();
    expect(documentsSection({ data: null, error: null }, ME)).toBeNull();
  });

  test("CA-13 (#764): senza righe la sezione è []", () => {
    expect(documentsSection({ data: [], error: null }, ME)).toEqual([]);
  });

  test("CA-12 (#764): solo i documenti pronti scritti da chi esporta, con i campi del file e nessun id", () => {
    const section = documentsSection(
      {
        data: [
          documentRow(),
          documentRow({
            title: "Referto privato",
            topic: "bills",
            is_private: true,
            mime_type: "image/jpeg",
            page_count: null,
            created_at: "2026-11-05T09:00:00+00:00",
          }),
          documentRow({ title: "A metà", status: "uploading" }),
          documentRow({
            title: "Libretto di Rita",
            created_by_member_id: OTHER,
          }),
          documentRow({ title: "Senza autore", created_by_member_id: null }),
        ],
        error: null,
      },
      ME,
    );
    expect(section?.map((d) => d.nome)).toEqual([
      "Polizza casa",
      "Referto privato",
    ]);
    expect(Object.keys(section?.[0] ?? {})).toEqual([
      "nome",
      "argomento",
      "solo_io",
      "tipo",
      "dimensione_byte",
      "pagine",
      "caricato_il",
    ]);
    expect(section?.[0]).toEqual({
      nome: "Polizza casa",
      argomento: "Casa",
      solo_io: false,
      tipo: "PDF",
      dimensione_byte: 1234,
      pagine: 6,
      caricato_il: "2026-11-04T15:52:00+01:00",
    });
    expect(section?.[1]).toMatchObject({
      argomento: "Bollette",
      solo_io: true,
      tipo: "immagine",
      pagine: null,
    });
  });

  test("le righe escono dalla più vecchia alla più nuova, qualunque sia l'ordine di lettura", () => {
    const section = documentsSection(
      {
        data: [
          documentRow({ title: "Nuovo", created_at: "2026-11-09T10:00:00Z" }),
          documentRow({ title: "Vecchio", created_at: "2026-11-01T10:00:00Z" }),
        ],
        error: null,
      },
      ME,
    );
    expect(section?.map((d) => d.nome)).toEqual(["Vecchio", "Nuovo"]);
  });

  test("le etichette dei sei argomenti", () => {
    const topics = [
      "home",
      "car",
      "school",
      "pets",
      "warranties",
      "bills",
    ] as const;
    const section = documentsSection(
      { data: topics.map((topic) => documentRow({ topic })), error: null },
      ME,
    );
    expect(section?.map((d) => d.argomento)).toEqual([
      "Casa",
      "Auto",
      "Scuola",
      "Animali",
      "Garanzie e istruzioni",
      "Bollette",
    ]);
  });
});

test.describe("spese", () => {
  test("CA-10 (#771): una lettura finita in errore dà null, mai un file parziale", () => {
    expect(
      expensesSection({ data: null, error: { message: "boom" } }, ME, nameOf),
    ).toBeNull();
    expect(
      expensesSection(
        { data: [expenseRow()], error: { message: "x" } },
        ME,
        nameOf,
      ),
    ).toBeNull();
    expect(expensesSection({ data: null, error: null }, ME, nameOf)).toBeNull();
  });

  test("CA-7 (#771): senza spese scritte da chi esporta la sezione è []", () => {
    expect(expensesSection({ data: [], error: null }, ME, nameOf)).toEqual([]);
    expect(
      expensesSection(
        { data: [expenseRow({ created_by_member_id: OTHER })], error: null },
        ME,
        nameOf,
      ),
    ).toEqual([]);
  });

  test("CA-1, CA-2 (#771): solo le spese di chi esporta, con le chiavi, i valori e saldata/solo_io", () => {
    const section = expensesSection(
      {
        data: [
          expenseRow(),
          expenseRow({
            spent_on: "2026-11-06",
            is_private: true,
            description: null,
          }),
          expenseRow({
            spent_on: "2026-11-08",
            settlement_id: "s1",
            description: "Saldata",
          }),
          expenseRow({
            spent_on: "2026-11-05",
            created_by_member_id: OTHER,
            description: "Spesa di Rita",
          }),
          expenseRow({ created_by_member_id: null, description: "Orfana" }),
        ],
        error: null,
      },
      ME,
      nameOf,
    );
    expect(section).toHaveLength(3);
    expect(section?.map((x) => x.saldata)).toEqual([false, false, true]);
    expect(section?.map((x) => x.solo_io)).toEqual([false, true, false]);
    expect(Object.keys(section?.[0] ?? {})).toEqual([
      "giorno",
      "importo_euro",
      "per_che_cosa",
      "categoria",
      "chi_ha_pagato",
      "solo_io",
      "saldata",
      "scritta_il",
    ]);
    expect(section?.[0]).toEqual({
      giorno: "2026-11-04",
      importo_euro: 1234.56,
      per_che_cosa: "Pizza con i nonni",
      categoria: "Spesa",
      chi_ha_pagato: "Marco",
      solo_io: false,
      saldata: false,
      scritta_il: "2026-11-04T15:52:00+01:00",
    });
    expect(JSON.stringify(section)).not.toContain("Spesa di Rita");
    expect(JSON.stringify(section)).not.toContain("Orfana");
  });

  test("CA-3 (#771): 1 centesimo e 10.000.000 centesimi, senza «Per che cosa»", () => {
    const section = expensesSection(
      {
        data: [
          expenseRow({ amount_cents: 1, description: null }),
          expenseRow({
            amount_cents: 10_000_000,
            description: null,
            spent_on: "2026-11-05",
          }),
        ],
        error: null,
      },
      ME,
      nameOf,
    );
    expect(section?.map((x) => x.importo_euro)).toEqual([0.01, 100000]);
    expect(section?.map((x) => x.per_che_cosa)).toEqual([null, null]);
  });

  test("CA-4 (#771): le sei categorie escono nell'ordine dei giorni, con le etichette italiane", () => {
    const categories = [
      ["other", "2026-11-06"],
      ["car", "2026-11-05"],
      ["pets", "2026-11-04"],
      ["children", "2026-11-03"],
      ["home", "2026-11-02"],
      ["groceries", "2026-11-01"],
    ] as const;
    const section = expensesSection(
      {
        data: categories.map(([category, spent_on]) =>
          expenseRow({ category, spent_on }),
        ),
        error: null,
      },
      ME,
      nameOf,
    );
    expect(section?.map((x) => x.categoria)).toEqual([
      "Spesa",
      "Casa",
      "Figli",
      "Animali",
      "Auto",
      "Altro",
    ]);
  });

  test("CA-5 (#771): a parità di giorno vale l'istante in cui le spese sono state scritte", () => {
    const section = expensesSection(
      {
        data: [
          expenseRow({ spent_on: "2026-11-10", description: "dieci" }),
          expenseRow({
            spent_on: "2026-11-02",
            description: "seconda",
            created_at: "2026-11-04T14:53:00+00:00",
          }),
          expenseRow({
            spent_on: "2026-11-02",
            description: "prima",
            created_at: "2026-11-04T14:52:00+00:00",
          }),
        ],
        error: null,
      },
      ME,
      nameOf,
    );
    expect(section?.map((x) => x.per_che_cosa)).toEqual([
      "prima",
      "seconda",
      "dieci",
    ]);
  });

  test("CA-6 (#771): chi ha pagato è il nome, e null se non è più nel Nest", () => {
    const rows = [
      expenseRow({ paid_by_member_id: OTHER }),
      expenseRow({ paid_by_member_id: null, spent_on: "2026-11-05" }),
    ];
    const section = expensesSection({ data: rows, error: null }, ME, nameOf);
    expect(section?.map((x) => x.chi_ha_pagato)).toEqual(["Rita", null]);
  });
});
