/**
 * Some browsers give a `localStorage` that throws when it is read (#1107).
 * `@supabase/auth-js` reads it without a `try` while the library loads
 * (`lib/locks.js`, after a write test that can still succeed), and every page
 * that imports the client would show the error page.
 *
 * So, only when reading throws, the storage is hidden while the library loads:
 * the library takes it as missing. `restoreStorage` puts it back, and the rest
 * of the app keeps its own `try`. The session is never there: it lives in the
 * cookies (`client.ts`).
 *
 * Every module that imports a Supabase package in the browser imports this one
 * first (it works when it is evaluated) and then calls `restoreStorage`.
 */

const nothing = () => {};

function hideBrokenStorage(): () => void {
  if (typeof window === "undefined") return nothing;
  try {
    window.localStorage.getItem("fn-storage-probe");
    return nothing;
  } catch {
    // Blocked: go on and hide it.
  }
  try {
    const original = Object.getOwnPropertyDescriptor(window, "localStorage");
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: undefined,
    });
    return () => {
      if (original) Object.defineProperty(window, "localStorage", original);
      else Reflect.deleteProperty(window, "localStorage");
    };
  } catch {
    // The browser does not let the property change: nothing more to do.
    return nothing;
  }
}

export const restoreStorage = hideBrokenStorage();
