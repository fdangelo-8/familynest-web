import type { Page, Request } from "@playwright/test";
import { expect, open, test } from "../fixtures/oggi";
import { gateReads } from "../fixtures/oggi-a1c";

// The fallback read of the shopping list of Oggi (#1322): every 4 s while the
// realtime channel does not work, but never without a connection. The clock is
// stopped by `open`, so only `runFor` makes the 4 s pass: any window of 4 s
// holds exactly one tick of one fallback timer.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const isShoppingRead = (request: Request) =>
  request.method() === "GET" &&
  request.url().includes("/rest/v1/shopping_items");

/** Counts the reads of the list that left the page and those still on the way. */
function watchShoppingReads(page: Page) {
  const pending = new Set<Request>();
  const reads = {
    count: 0,
    /**
     * Waits for the page to send what it has to send (a few turns of its event
     * loop, which the stopped clock does not freeze) and for every read of the
     * list to be over.
     */
    async settled() {
      await page.evaluate(async () => {
        for (let turn = 0; turn < 20; turn++) {
          await new Promise<void>((resolve) => {
            const channel = new MessageChannel();
            channel.port1.onmessage = () => resolve();
            channel.port2.postMessage(null);
          });
        }
      });
      await expect.poll(() => pending.size).toBe(0);
    },
  };
  page.on("request", (request) => {
    if (!isShoppingRead(request)) return;
    reads.count += 1;
    pending.add(request);
  });
  page.on("requestfinished", (request) => pending.delete(request));
  page.on("requestfailed", (request) => pending.delete(request));
  return reads;
}

const shoppingAnswer = (page: Page) =>
  page.waitForResponse((response) => isShoppingRead(response.request()));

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
  const reads = watchShoppingReads(page);
  await open(page, baseURL, casa, "Marco", { lens: "io" });
  // Stopping the clock can make one tick fire: it is over before counting.
  await reads.settled();
  const offline = page.getByRole("status").filter({ hasText: "Senza rete." });

  /** 4 s pass: exactly one fallback read leaves and is answered. */
  const oneTick = async () => {
    const before = reads.count;
    const answer = shoppingAnswer(page);
    await page.clock.runFor(4000);
    await answer;
    await reads.settled();
    expect(reads.count).toBe(before + 1);
  };

  // With a connection the fallback read is there (CA-3).
  await oneTick();

  await page.context().setOffline(true);
  await expect(offline).toBeVisible();
  const cut = reads.count;
  // TEMPORARY, reverted in the next commit: the fallback timer sees a
  // connection, as before the fix, to prove that the test fails without it.
  await page.evaluate(() =>
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => true,
    }),
  );
  await page.clock.runFor(10_000);
  await reads.settled();
  expect(reads.count).toBe(cut);

  // Back online one read starts at once, with the clock still stopped (CA-2).
  // The reads are held until the network is really back: the first request
  // after `setOffline(false)` can still fail in the emulation (#1085).
  const gate = await gateReads(page, "**/rest/v1/**");
  const answer = shoppingAnswer(page);
  await page.context().setOffline(false);
  await gate.requested;
  await expect(offline).toHaveCount(0);
  gate.release();
  await answer;
  await reads.settled();
  expect(reads.count).toBe(cut + 1);

  // No second fallback timer came with the return: each 4 s still bring one
  // read only (CA-2, CA-3).
  await oneTick();
  await oneTick();
});
