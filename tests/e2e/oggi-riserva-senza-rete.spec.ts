import { expect, open, test } from "../fixtures/oggi";

// The fallback read of the shopping list of Oggi (#1322): every 4 s while the
// realtime channel does not work, but never without a connection. The clock is
// stopped by `open`, so only `runFor` makes the 4 s pass.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test("CA-1…CA-4 (#1322): senza rete la lettura di riserva della spesa non parte, e riprende quando la rete torna", async ({
  page,
  baseURL,
  casa,
}) => {
  // The realtime socket is closed as soon as it opens: only the fallback read
  // of the page is left.
  await page.routeWebSocket(/\/realtime\/v1\/websocket/, (socket) => {
    void socket.close();
  });
  let reads = 0;
  page.on("request", (request) => {
    if (
      request.method() === "GET" &&
      request.url().includes("/rest/v1/shopping_items")
    ) {
      reads += 1;
    }
  });
  await open(page, baseURL, casa, "Marco", { lens: "io" });
  await page.waitForLoadState("networkidle");
  const offline = page.getByRole("status").filter({ hasText: "Senza rete." });

  // With a connection the fallback read is there (CA-3).
  const first = reads;
  await page.clock.runFor(4000);
  await expect.poll(() => reads).toBe(first + 1);
  await page.waitForLoadState("networkidle");

  await page.context().setOffline(true);
  await expect(offline).toBeVisible();
  const cut = reads;
  await page.clock.runFor(10_000);
  expect(reads).toBe(cut);

  // Back online one read starts at once, with the clock still stopped (CA-2).
  await page.context().setOffline(false);
  await expect(offline).toHaveCount(0);
  await expect.poll(() => reads).toBe(cut + 1);
  await page.waitForLoadState("networkidle");
  expect(reads).toBe(cut + 1);

  // And the fallback read goes on as before (CA-3).
  await page.clock.runFor(4000);
  await expect.poll(() => reads).toBe(cut + 2);
});
