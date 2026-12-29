import type { Page } from "@playwright/test";

export type ReadBody = { url: string; body: string };

/**
 * Reads every document, fetch and XHR response of the page while the browser
 * still waits for it, so a full page load cannot take a body away (#1213).
 * Reading them afterwards does not work: once the next document has taken the
 * place of the page, the bodies of the old one are dropped (#1195), and while
 * the next document is held by a route they cannot be read at all.
 *
 * It uses the DevTools protocol (Chromium, as every project of the config):
 * the response is paused, its body copied, then it goes on unchanged.
 * Redirects (3xx) have no body and are skipped.
 */
export async function recordResponseBodies(page: Page) {
  const bodies: ReadBody[] = [];
  const errors: string[] = [];
  const session = await page.context().newCDPSession(page);
  session.on("Fetch.requestPaused", async (event) => {
    const { requestId, request, responseStatusCode: status = 0 } = event;
    let readError: unknown = null;
    // No status: the request failed, there is nothing to read.
    if (status > 0 && (status < 300 || status >= 400)) {
      try {
        const { body, base64Encoded } = await session.send(
          "Fetch.getResponseBody",
          { requestId },
        );
        bodies.push({
          url: request.url,
          body: base64Encoded
            ? Buffer.from(body, "base64").toString("utf8")
            : body,
        });
      } catch (error) {
        readError = error;
      }
    }
    try {
      await session.send("Fetch.continueRequest", { requestId });
      // The browser gets a response that was not read.
      if (readError) errors.push(`${request.url} ${String(readError)}`);
    } catch {
      // Cancelled meanwhile (the page was left): the browser got nothing.
    }
  });
  await session.send("Fetch.enable", {
    patterns: (["Document", "Fetch", "XHR"] as const).map((resourceType) => ({
      resourceType,
      requestStage: "Response" as const,
    })),
  });
  return { bodies, errors };
}
