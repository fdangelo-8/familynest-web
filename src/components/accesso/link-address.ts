// The two calls of the browser to `/accesso/indirizzo` (#556 §4.3). Neither
// ever fails the action of the person: without the cookie «link scaduto» just
// leads to the form.

const ROUTE = "/accesso/indirizzo";
const TIMEOUT_MS = 5000;

/** Asks the server to remember the address the mail link was asked for. */
export async function rememberLinkAddress(
  kind: "password" | "conferma",
  email: string,
): Promise<void> {
  try {
    await fetch(ROUTE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, email }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // Offline or slow: nothing is remembered.
  }
}

/**
 * After a sign-in with the password the address is forgotten. A beacon (a POST
 * with no body): the page is about to be left and nothing waits for an answer.
 * If it gets lost, the cookie expires by itself after 24 hours.
 */
export function forgetLinkAddress(): void {
  navigator.sendBeacon(ROUTE);
}
