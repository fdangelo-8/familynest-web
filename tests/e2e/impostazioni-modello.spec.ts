import { expect, test } from "@playwright/test";
import { firstRow } from "@/components/impostazioni/model";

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
