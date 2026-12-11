import { it } from "@/components/impostazioni/messages/it";
import { SettingsLoading } from "@/components/impostazioni/SettingsLoading";

export default function Loading() {
  return (
    <SettingsLoading
      title={it.howToReceive}
      intro={it.receptionIntro}
      rows={4}
    />
  );
}
