import type { Metadata } from "next";
import { SettingsError } from "@/components/impostazioni/SettingsError";
import { SettingsHome } from "@/components/impostazioni/SettingsHome";
import {
  readMembers,
  readNotificationValues,
  readProfile,
} from "@/components/impostazioni/data";
import { it } from "@/components/impostazioni/messages/it";
import { isCouple, livesHereText } from "@/components/impostazioni/model";
import { APP_VERSION } from "@/lib/app-version";
import { pageTitle } from "@/lib/brand";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = { title: pageTitle(it.browserTitle) };

export default async function Page() {
  // Session and Nest check before anything else (the layout is not a guard).
  const frame = await requireNest();
  if (frame.failed || frame.nestName === null) return null;

  const [found, values, profile] = await Promise.all([
    readMembers(),
    readNotificationValues(),
    readProfile(),
  ]);
  if (!found || !values || !profile) {
    return <SettingsError title={it.title} />;
  }

  const { members, me } = found;
  const withAccount = members.filter((m) => m.kind === "adult" && m.hasAccount);
  const othersWithAccount = withAccount.some((m) => m.id !== me.id);
  const otherAdmin = members.some((m) => m.isAdmin && m.id !== me.id);

  return (
    <SettingsHome
      livesHere={livesHereText({
        adults: members.filter((m) => m.kind === "adult").length,
        children: members.filter((m) => m.kind === "child").length,
        pets: members.filter((m) => m.kind === "pet").length,
      })}
      adults={withAccount.map((m) => ({
        id: m.id,
        name: m.name,
        color: m.color,
        isAdmin: m.isAdmin,
      }))}
      canChange={me.isAdmin}
      appearance={profile.appearance}
      eveningTime={values.evening_digest_time}
      quiet={values.quiet_hours}
      version={APP_VERSION}
      nestName={frame.nestName}
      blocked={me.isAdmin && !otherAdmin && othersWithAccount}
      lastAdult={!othersWithAccount}
      couple={isCouple(members)}
    />
  );
}
