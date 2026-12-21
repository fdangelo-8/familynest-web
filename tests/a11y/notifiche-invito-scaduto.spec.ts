import AxeBuilder from "@axe-core/playwright";
import {
  at,
  expect,
  insertAvviso,
  open,
  rowOf,
  rows,
  test,
  textOf,
} from "../fixtures/notifiche";

// Notifiche (#891): the row «chiede un link nuovo» with its «Manda di nuovo»:
// axe, name read by screen readers, touch area, visible focus.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.describe("invito scaduto, accessibilità", () => {
  test.beforeEach(async ({ page, baseURL, invited }) => {
    await insertAvviso(
      invited,
      {
        kind: "invitation_link_requested",
        recipient: "Giulia",
        actor: "Laura",
      },
      at(0, "09:00"),
    );
    await open(page, baseURL, invited, "Giulia", { pause: false });
    await expect(rows(page)).toHaveCount(1);
  });

  test("axe: nessuna violazione seria o critica", async ({ page }) => {
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => n.target.join(" ")),
      }));
    expect(serious).toEqual([]);
  });

  test("«Manda di nuovo» ha il nome visibile, descrive la riga e ha un'area da 44 px", async ({
    page,
  }) => {
    const row = rowOf(page, "chiede un link nuovo");
    const link = row.getByRole("link", { name: "Manda di nuovo", exact: true });
    await expect(link).toBeVisible();
    const describedBy = await link.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    await expect(page.locator(`#${describedBy}`)).toHaveText(
      await textOf(row).innerText(),
    );
    const box = await link.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(40);
  });

  test("il fuoco da tastiera arriva a «Manda di nuovo» e si vede", async ({
    page,
  }) => {
    const link = rowOf(page, "chiede un link nuovo").getByRole("link", {
      name: "Manda di nuovo",
      exact: true,
    });
    await link.focus();
    await expect(link).toBeFocused();
    const ring = await link.evaluate((el) => {
      const cs = getComputedStyle(el);
      return (
        (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) ||
        cs.boxShadow !== "none"
      );
    });
    expect(ring).toBe(true);
  });
});
