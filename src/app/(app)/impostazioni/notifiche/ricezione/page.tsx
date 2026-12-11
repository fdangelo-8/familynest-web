import type { Metadata } from "next";
import { ReceptionView } from "@/components/impostazioni/ReceptionView";
import { SettingsError } from "@/components/impostazioni/SettingsError";
import { readNotificationValues } from "@/components/impostazioni/data";
import { it } from "@/components/impostazioni/messages/it";
import { pageTitle } from "@/lib/brand";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  title: pageTitle(it.title, it.howToReceive),
};

export default async function Page() {
  const frame = await requireNest();
  if (frame.failed) return null;

  const values = await readNotificationValues();
  if (!values) return <SettingsError title={it.howToReceive} />;

  return (
    <ReceptionView
      mode={values.delivery_mode}
      eveningTime={values.evening_digest_time}
    />
  );
}
