import { cookies } from "next/headers";
import { APPEARANCE_COOKIE, parseAppearance } from "@/lib/appearance";
import { RootDocument } from "./RootDocument";

/**
 * Document of the pages with an account (`(app)` and `onboarding`): the look
 * comes from the cookie `familynest_aspetto` (one of three words, anything
 * else is «sistema»), so the first paint is right with no script (#672).
 * The pages are already dynamic for the session. The layouts that use it
 * export `instant = false`: the cookie is read in the root layout, where
 * there is no `<Suspense>` to put around it.
 */
export async function AccountDocument({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const appearance = parseAppearance(cookieStore.get(APPEARANCE_COOKIE)?.value);
  return <RootDocument appearance={appearance}>{children}</RootDocument>;
}
