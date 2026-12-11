import type { Metadata } from "next";
import { NotificationsView } from "@/components/impostazioni/NotificationsView";
import { SettingsError } from "@/components/impostazioni/SettingsError";
import {
  readNotificationValues,
  readProfile,
} from "@/components/impostazioni/data";
import { it } from "@/components/impostazioni/messages/it";
import { pageTitle } from "@/lib/brand";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  title: pageTitle(it.title, it.notifications),
};

export default async function Page() {
  const frame = await requireNest();
  if (frame.failed) return null;

  const [values, profile] = await Promise.all([
    readNotificationValues(),
    readProfile(),
  ]);
  if (!values || !profile) return <SettingsError title={it.notifications} />;

  return (
    <NotificationsView
      values={values}
      morningTime={profile.morningTime}
      morningDays={profile.morningDays}
    />
  );
}
