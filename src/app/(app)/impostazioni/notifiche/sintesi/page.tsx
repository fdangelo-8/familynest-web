import type { Metadata } from "next";
import { DigestView } from "@/components/impostazioni/DigestView";
import { SettingsError } from "@/components/impostazioni/SettingsError";
import {
  readNotificationValues,
  readProfile,
} from "@/components/impostazioni/data";
import { it } from "@/components/impostazioni/messages/it";
import { pageTitle } from "@/lib/brand";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  title: pageTitle(it.title, it.digestTitle),
};

export default async function Page() {
  const frame = await requireNest();
  if (frame.failed) return null;

  const [values, profile] = await Promise.all([
    readNotificationValues(),
    readProfile(),
  ]);
  if (!values || !profile) return <SettingsError title={it.digestTitle} />;

  return (
    <DigestView
      values={values}
      time={profile.morningTime}
      days={profile.morningDays}
    />
  );
}
