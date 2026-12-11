import type { Metadata } from "next";
import { AppearanceView } from "@/components/impostazioni/AppearanceView";
import { SettingsError } from "@/components/impostazioni/SettingsError";
import { readMembers, readProfile } from "@/components/impostazioni/data";
import { it } from "@/components/impostazioni/messages/it";
import { pageTitle } from "@/lib/brand";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  title: pageTitle(it.title, it.appearance),
};

export default async function Page() {
  const frame = await requireNest();
  if (frame.failed) return null;

  const [found, profile] = await Promise.all([readMembers(), readProfile()]);
  if (!found || !profile) return <SettingsError title={it.appearance} />;

  // The note «può tenere il suo»: the first other adult with an account.
  const other = found.members.find(
    (m) => m.kind === "adult" && m.hasAccount && m.id !== found.me.id,
  );
  return (
    <AppearanceView
      appearance={profile.appearance}
      otherName={other ? other.name : null}
    />
  );
}
