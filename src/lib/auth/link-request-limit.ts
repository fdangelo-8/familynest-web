import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Limit of the requests of «Mandami un link nuovo» per IP of the client
// (#1087, part A). The count lives in the database
// (`consume_link_request_slot`), which stores only a keyed fingerprint of the
// IP and also decides the limit. The IP is a personal datum used only here:
// never log it, never return it, never put it in an error.

/** `limited`: over the limit. `error`: the limit could not be checked. */
export type LinkRequestSlot = "allowed" | "limited" | "error";

/**
 * The IP of the client, or an empty string (the database counts it under one
 * common key). On Vercel only the header the platform writes: a value sent by
 * the browser never chooses the key. Elsewhere (development and CI) the first
 * entry of `x-forwarded-for`, so the tests can act as different clients. Which
 * of the two is read is decided by the server, never by the request.
 */
function clientIp(headers: Headers): string {
  const value = process.env.VERCEL
    ? headers.get("x-real-ip")
    : headers.get("x-forwarded-for")?.split(",")[0];
  return value?.trim() ?? "";
}

/** Records one more request for the client of these headers, if allowed. */
export async function consumeLinkRequestSlot(
  headers: Headers,
): Promise<LinkRequestSlot> {
  try {
    const { data, error } = await createAdminClient().rpc(
      "consume_link_request_slot",
      { p_client_ip: clientIp(headers) },
    );
    if (error || typeof data !== "boolean") return "error";
    return data ? "allowed" : "limited";
  } catch {
    return "error";
  }
}
