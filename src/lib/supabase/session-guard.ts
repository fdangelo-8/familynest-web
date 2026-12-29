/**
 * The `fetch` of the browser client (#691, specification 534 §9.3): a read that
 * answers «not authenticated» or «not a member» clears the data kept on the
 * device before the answer reaches the page. A refused write never does: it can
 * be an ordinary refusal (the event of someone else).
 */

import { DEVICE_NAMES } from "@/lib/brand";
import { clearDeviceData } from "@/lib/device-data";

/** The frame of the app listens to it and goes to the sign-in page. */
export const SESSION_LOST_EVENT = DEVICE_NAMES.sessionLostEvent;

const READ_RPC = /\/rest\/v1\/rpc\/(list|get|search)_/;

export function isReadRequest(method: string, url: string): boolean {
  if (!url.includes("/rest/v1/")) return false;
  const verb = method.toUpperCase();
  return verb === "GET" || verb === "HEAD" || READ_RPC.test(url);
}

async function errorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.clone().json();
    const code = (body as { code?: unknown } | null)?.code;
    return typeof code === "string" ? code : null;
  } catch {
    return null;
  }
}

export async function guardedFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(input, init);
  if (response.ok) return response;
  const request = input instanceof Request ? input : null;
  const url = request ? request.url : String(input);
  const method = init?.method ?? request?.method ?? "GET";
  if (!isReadRequest(method, url)) return response;
  const code = await errorCode(response);
  const unauthenticated = response.status === 401 || code === "PGRST301";
  if (!unauthenticated && code !== "42501") return response;
  await clearDeviceData();
  if (unauthenticated) window.dispatchEvent(new Event(SESSION_LOST_EVENT));
  return response;
}
