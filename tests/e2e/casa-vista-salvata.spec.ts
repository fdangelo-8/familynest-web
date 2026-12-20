import { expect, test } from "@playwright/test";
import {
  CASA_VIEW_STORAGE_KEY,
  clearCasaView,
  readCasaView,
  writeCasaView,
} from "../../src/lib/casa-view";

// The view chosen in Casa · Da fare, kept on the device (#828). The column
// classes are not used by any page yet: the module is tested with a stubbed
// localStorage, and the clean-up through the sign-in page, which runs
// clearDeviceData.

function stubStorage(initial: Record<string, string>, broken = false) {
  const data = new Map(Object.entries(initial));
  const storage = {
    getItem: (k: string) => {
      if (broken) throw new Error("denied");
      return data.has(k) ? (data.get(k) ?? null) : null;
    },
    setItem: (k: string, v: string) => {
      if (broken) throw new Error("denied");
      data.set(k, v);
    },
    removeItem: (k: string) => {
      if (broken) throw new Error("denied");
      data.delete(k);
    },
  };
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: storage,
  };
  return data;
}

test.afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

test.describe("vista salvata di Casa", () => {
  test("CA-vista-1: il valore predefinito è persona", () => {
    stubStorage({});
    expect(readCasaView()).toBe("persona");
  });

  test("CA-vista-2: si salva e si rilegge solo persona o scadenza", () => {
    const data = stubStorage({});
    writeCasaView("scadenza");
    expect(data.get(CASA_VIEW_STORAGE_KEY)).toBe("scadenza");
    expect(readCasaView()).toBe("scadenza");
    writeCasaView("persona");
    expect(data.get(CASA_VIEW_STORAGE_KEY)).toBe("persona");
    expect(readCasaView()).toBe("persona");
  });

  test("CA-vista-3: un valore non riconosciuto torna a persona", () => {
    for (const bad of ["", "Scadenza", "casa", "{}", "undefined"]) {
      stubStorage({ [CASA_VIEW_STORAGE_KEY]: bad });
      expect(readCasaView()).toBe("persona");
    }
  });

  test("CA-vista-4: clearCasaView cancella la chiave", () => {
    const data = stubStorage({ [CASA_VIEW_STORAGE_KEY]: "scadenza" });
    clearCasaView();
    expect(data.has(CASA_VIEW_STORAGE_KEY)).toBe(false);
    expect(readCasaView()).toBe("persona");
  });

  test("CA-vista-5: senza archivio nessun errore", () => {
    stubStorage({}, true);
    expect(readCasaView()).toBe("persona");
    expect(() => writeCasaView("scadenza")).not.toThrow();
    expect(() => clearCasaView()).not.toThrow();
  });

  test("CA-vista-6: la pagina di accesso (clearDeviceData) cancella la vista salvata", async ({
    page,
  }) => {
    await page.addInitScript((key) => {
      window.localStorage.setItem(key, "scadenza");
    }, CASA_VIEW_STORAGE_KEY);
    await page.goto("/accesso");
    await expect
      .poll(() =>
        page.evaluate(
          (key) => window.localStorage.getItem(key),
          CASA_VIEW_STORAGE_KEY,
        ),
      )
      .toBeNull();
  });
});
