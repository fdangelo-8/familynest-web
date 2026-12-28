/**
 * «Questo telefono non è solo mio» (#553 C2, CA-S6). With the cookie
 * `fn-telefono-condiviso=1` every cookie of the session is written without an
 * expiry (it ends with the browser session) and the device keeps no local copy
 * of the family data. Only the exact value `1` counts: anything else, an empty
 * string included, is a personal device.
 *
 * No `server-only` here: the same functions run in the browser client, in the
 * server client, in the proxy and in the routes that write the cookies.
 */

export const SHARED_DEVICE_COOKIE = "fn-telefono-condiviso";

/** The only value that turns the shared mode on. */
export const SHARED_DEVICE_VALUE = "1";

/** True only for the exact value `1`. */
export function isSharedDeviceValue(raw: string | null | undefined): boolean {
  return raw === SHARED_DEVICE_VALUE;
}

type CookieReader = { get(name: string): { value: string } | undefined };

/**
 * True when this device is marked as shared. In the browser it reads
 * `document.cookie`; on the server pass the cookie store (`cookies()` or
 * `request.cookies`). Never throws.
 */
export function isSharedDevice(store?: CookieReader): boolean {
  try {
    if (store)
      return isSharedDeviceValue(store.get(SHARED_DEVICE_COOKIE)?.value);
    if (typeof document === "undefined") return false;
    for (const part of document.cookie.split(";")) {
      const index = part.indexOf("=");
      if (index < 0) continue;
      if (part.slice(0, index).trim() !== SHARED_DEVICE_COOKIE) continue;
      return isSharedDeviceValue(part.slice(index + 1).trim());
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Writes the choice of the sign-in page, before the session is created, so the
 * cookies of the session are already born right. Browser only. On: a session
 * cookie (no expiry); off: the cookie is removed.
 */
export function writeSharedDeviceChoice(shared: boolean): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  const value = shared ? SHARED_DEVICE_VALUE : "";
  const expiry = shared ? "" : "; Max-Age=0";
  document.cookie = `${SHARED_DEVICE_COOKIE}=${value}; Path=/; SameSite=Lax${secure}${expiry}`;
}

type WithExpiry = { maxAge?: number; expires?: Date | string | number };

/**
 * Options of a cookie of the path: on a shared device the lifetime is removed,
 * so the cookie ends with the browser session. A cookie that is being deleted
 * (`maxAge` 0 or `expires` in the past) is left alone, otherwise it would stay.
 */
export function cookieOptionsFor<T extends WithExpiry>(
  options: T,
  shared: boolean,
): T {
  if (!shared) return options;
  if (options.maxAge === 0) return options;
  if (options.expires !== undefined) {
    const time = new Date(options.expires).getTime();
    if (!Number.isNaN(time) && time <= Date.now()) return options;
  }
  const { maxAge, expires, ...rest } = options;
  void maxAge;
  void expires;
  return rest as T;
}
