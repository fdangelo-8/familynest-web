import type { Metadata } from "next";
import { PrivacyView } from "@/components/impostazioni/PrivacyView";
import { SettingsError } from "@/components/impostazioni/SettingsError";
import {
  readMembers,
  readOutside,
  readProfile,
} from "@/components/impostazioni/data";
import { it } from "@/components/impostazioni/messages/it";
import { pageTitle } from "@/lib/brand";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  title: pageTitle(it.title, it.privacy),
};

export default async function Page() {
  const frame = await requireNest();
  if (frame.failed) return null;

  const [found, profile] = await Promise.all([readMembers(), readProfile()]);
  if (!found || !profile) return <SettingsError title={it.privacy} />;
  const outside = await readOutside(found.members, found.me.isAdmin);
  if (!outside) return <SettingsError title={it.privacy} />;

  return (
    <PrivacyView
      visibility={profile.visibility === "household" ? "household" : "busy"}
      linkChildren={outside.linkChildren}
      invited={outside.invited}
    />
  );
}
