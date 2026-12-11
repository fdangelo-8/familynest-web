import { expect, test } from "@playwright/test";
import { firstRow, isCouple } from "@/components/impostazioni/model";

test.describe("isCouple", () => {
  const adult = { kind: "adult", hasAccount: true };

  test("due adulti con account e nessun altro sono una coppia", () => {
    expect(isCouple([adult, adult])).toBe(true);
  });

  test("un animale, un figlio o un adulto senza account non è una coppia", () => {
    expect(isCouple([adult, adult, { kind: "pet", hasAccount: false }])).toBe(
      false,
    );
    expect(isCouple([adult, { kind: "child", hasAccount: false }])).toBe(false);
    expect(isCouple([adult, { kind: "adult", hasAccount: false }])).toBe(false);
    expect(isCouple([adult])).toBe(false);
  });
});

// A18 (#551), CA-29: «error or no row = error page». The read of the
// preferences runs on the server and cannot be made to answer 500 from the
// browser, so the rule that decides the error page is checked here, as a pure
// function used by `readNotificationValues` and so by every Notifiche page.

test.describe("firstRow (CA-29)", () => {
  test("un errore del server dà l'errore di pagina, anche con dati", () => {
    expect(firstRow({ code: "500" }, [{ rides: true }])).toBeNull();
    expect(firstRow(new Error("boom"), null)).toBeNull();
  });

  test("nessuna riga, risposta vuota o non una lista dà l'errore di pagina", () => {
    expect(firstRow(null, [])).toBeNull();
    expect(firstRow(null, null)).toBeNull();
    expect(firstRow(null, undefined)).toBeNull();
    expect(firstRow(null, {} as never)).toBeNull();
  });

  test("senza errore e con una riga, dà la prima riga", () => {
    expect(firstRow(null, [{ rides: true }, { rides: false }])).toEqual({
      rides: true,
    });
  });
});
