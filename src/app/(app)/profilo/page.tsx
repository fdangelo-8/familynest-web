import type { Metadata } from "next";
import { ProfileError } from "@/components/profilo/ProfileError";
import {
  ProfileView,
  type ProfileViewProps,
} from "@/components/profilo/ProfileView";
import { ACCOUNT_PAGE, signInOf } from "@/components/profilo/model";
import { MEMBER_COLORS } from "@/components/ui/Avatar/Avatar";
import type { ChoosableColor } from "@/components/ui/ColorChoice/ColorChoice";
import { PLACEHOLDERS, hasAppRoute } from "@/lib/app-routes";
import { todayKeyInRome } from "@/lib/datetime";
import { requireNest, type NestFrameData } from "@/lib/nest-frame";
import {
  profileCalendarsInfo,
  readLinkedCalendars,
} from "@/lib/linked-calendars";
import { createClient } from "@/lib/supabase/server";
import { buildOutlook } from "./outlook";

export const metadata: Metadata = {
  // Neither the name nor the mail are in the title: it ends up in the history.
  title: PLACEHOLDERS["profilo"].browserTitle,
};

// Not imported from ColorChoice ("use client"): on the server that would be a
// client reference, not an array.
const isChoosable = (color: string): color is ChoosableColor =>
  color !== "insieme" &&
  (MEMBER_COLORS as ReadonlyArray<string>).includes(color);

type Loaded = { status: "error" } | { status: "ok"; props: ProfileViewProps };

/**
 * Reads the person (account, profile, member row) and what the dialog of the
 * deletion needs, always with the signed-in user's own session. Of the other
 * members only the colour leaves the server, plus the names of who stays in
 * the Nest for the text of the dialog; never mail, birth date or role. Any
 * read that fails is an error of the whole page: never a page with a piece
 * missing.
 */
async function load(frame: NestFrameData): Promise<Loaded> {
  if (frame.failed || !frame.nestName) return { status: "error" };
  const supabase = await createClient();

  const [userResult, householdResult] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("current_household_id"),
  ]);
  const { data: userData, error: userError } = userResult;
  if (userError || !userData.user) return { status: "error" };
  const user = userData.user;

  const { data: householdId, error: householdError } = householdResult;
  if (householdError || !householdId) return { status: "error" };

  const [profile, members, outcome, linked, preferences] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, password_changed_at")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("household_members")
      .select("id, name, color, kind, user_id, created_at")
      .eq("household_id", householdId),
    supabase.rpc("get_account_deletion_outcome"),
    readLinkedCalendars(supabase),
    supabase.rpc("get_notification_preferences"),
  ]);
  const outcomeRow = outcome.data?.[0];
  const preferencesRow = preferences.data?.[0];
  if (
    profile.error ||
    !profile.data ||
    members.error ||
    outcome.error ||
    !linked.ok ||
    !outcomeRow ||
    preferences.error ||
    !preferencesRow
  ) {
    return { status: "error" };
  }

  const me = members.data.find((m) => m.user_id === user.id);
  if (!me || !isChoosable(me.color)) return { status: "error" };

  const providers = (user.identities ?? []).map((i) => i.provider);
  const signIn = signInOf(providers);
  const accountName = (profile.data.display_name ?? "").trim();

  return {
    status: "ok",
    props: {
      name: accountName || me.name,
      memberName: me.name,
      color: me.color,
      taken: members.data
        .filter((m) => m.id !== me.id)
        .map((m) => m.color)
        .filter(isChoosable),
      mail: user.email ?? null,
      passwordChangedAt: signIn.withMail
        ? profile.data.password_changed_at
        : null,
      todayKey: todayKeyInRome(),
      signInText: signIn.text,
      accountPageExists: hasAppRoute(ACCOUNT_PAGE),
      delivery: preferencesRow.delivery_mode,
      calendarsInfo: profileCalendarsInfo(linked.summary),
      householdName: frame.nestName,
      outlook: buildOutlook(members.data, user.id, {
        deletes_household: outcomeRow.deletes_household,
        // The generated type says `string`, the database can send null.
        next_admin_member_id: outcomeRow.next_admin_member_id as string | null,
      }),
    },
  };
}

export default async function Page() {
  // Session and Nest check before anything else (the layout is not a guard).
  const frame = await requireNest();

  const loaded = await load(frame).catch((): Loaded => ({ status: "error" }));
  if (loaded.status === "error") return <ProfileError />;

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      <ProfileView {...loaded.props} />
    </main>
  );
}
