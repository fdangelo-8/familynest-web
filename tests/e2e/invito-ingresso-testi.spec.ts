import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { ChoosableColor } from "../../src/components/ui/ColorChoice/ColorChoice";
import {
  claimLead,
  colorAlreadyTaken,
  colorPicked,
  expiryLead,
  oneLine,
} from "../../src/components/invito/invite-text";

// Pure texts of the invitation pages (#16, #555): no browser, no database.

test.describe("ingresso con invito: testi", () => {
  test("claim senza chi invita", () => {
    expect(claimLead("Marco")).toBe("Marco ti aspetta");
    expect(claimLead(null)).toBe("Ti aspettano");
  });

  test("scadenza: giorni, ultimo giorno e oggi, a Roma", () => {
    const now = new Date("2026-10-20T10:00:00Z");
    expect(expiryLead("2026-10-26T10:00:00Z", now)).toBe(
      "Invito valido ancora 6 giorni.",
    );
    expect(expiryLead("2026-10-21T10:00:00Z", now)).toBe(
      "Invito valido fino a domani alle 12:00.",
    );
    expect(expiryLead("2026-10-20T21:59:00Z", now)).toBe(
      "Invito valido fino a oggi alle 23:59.",
    );
  });

  test("messaggio su una riga e riga del colore", () => {
    expect(oneLine("Entra\nanche  tu!\r\n")).toBe("Entra anche  tu!");
    expect(colorPicked("Marco", "glicine")).toBe(
      "Marco ha scelto per te il glicine: puoi tenerlo o cambiarlo.",
    );
    expect(colorPicked("Marco", "salvia")).toBe(
      "Marco ha scelto per te la menta: puoi tenerla o cambiarla.",
    );
    expect(colorPicked(null, "zafferano")).toBe(
      "È stata scelta per te l'ambra: puoi tenerla o cambiarla.",
    );
    expect(colorAlreadyTaken("glicine")).toBe(
      "Il glicine che ti avevano dato ora è di qualcun altro: scegline un altro.",
    );
    expect(colorAlreadyTaken("zafferano")).toBe(
      "L'ambra che ti avevano dato ora è di qualcun altro: scegline un altro.",
    );
  });

  test("riga del colore: articolo e genere concordano con tutti i 10 colori (#598)", () => {
    const expected: Record<string, [string, "m" | "f"]> = {
      pomodoro: ["il corallo", "m"],
      glicine: ["il glicine", "m"],
      salvia: ["la menta", "f"],
      cobalto: ["il blu", "m"],
      zafferano: ["l'ambra", "f"],
      lampone: ["la sabbia", "f"],
      ceruleo: ["l'azzurro", "m"],
      peonia: ["il rosa", "m"],
      basilico: ["l'ardesia", "f"],
      cannella: ["la cannella", "f"],
    };
    expect(Object.keys(expected)).toHaveLength(10);
    for (const [color, [name, gender]] of Object.entries(expected)) {
      expect(colorPicked(null, color as ChoosableColor)).toBe(
        gender === "f"
          ? `È stata scelta per te ${name}: puoi tenerla o cambiarla.`
          : `È stato scelto per te ${name}: puoi tenerlo o cambiarlo.`,
      );
    }
  });

  test("la server action non importa valori da moduli client", () => {
    // ColorChoice is "use client": on the server a value imported from it is a
    // client reference, not an array (CHOOSABLE_COLORS.includes failed).
    const source = readFileSync("src/app/(pubblico)/invito/actions.ts", "utf8");
    expect(source).not.toMatch(/^import (?!type)[^;]*ColorChoice/m);
    expect(source).toMatch(/import type \{[^}]*\} from "[^"]*ColorChoice/);
    expect(source).not.toContain("CHOOSABLE_COLORS");
  });

  test("le pagine del membro non importano valori da moduli client", () => {
    for (const file of [
      "src/app/(app)/membri/[id]/page.tsx",
      "src/app/(app)/membri/[id]/actions.ts",
    ]) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/^import (?!type)[^;]*ColorChoice/m);
      expect(source, file).not.toContain("CHOOSABLE_COLORS");
    }
  });

  test("#555 CA-21: nessun componente dell'invito dice «Questo invito non vale più»", () => {
    for (const file of readdirSync("src/components/invito")) {
      const source = readFileSync(`src/components/invito/${file}`, "utf8");
      expect(source, file).not.toContain("Questo invito");
      expect(source, file).not.toContain("non vale più");
    }
  });
});
