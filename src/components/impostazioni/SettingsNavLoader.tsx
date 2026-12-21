import { connection } from "next/server";
import { appearanceToMode } from "@/lib/appearance";
import { APP_VERSION } from "@/lib/app-version";
import { t } from "@/lib/i18n";
import { it as texts } from "@/lib/i18n/messages/it";
import { readNotificationValues, readProfile } from "./data";
import { it } from "./messages/it";
import { appearanceLabel } from "./model";
import { SettingsNav, type SettingsNavItem } from "./SettingsNav";

/** The entries of the list of a computer, with no line under them yet. */
export function settingsNavItems(
  lines: Partial<Record<"appearance" | "notifications", string>> = {},
): SettingsNavItem[] {
  return [
    {
      href: "/impostazioni/aspetto",
      icon: "palette",
      title: it.appearance,
      line: lines.appearance,
    },
    {
      href: "/impostazioni/notifiche",
      icon: "bell",
      title: it.notifications,
      line: lines.notifications,
    },
    {
      href: "/impostazioni/privacy",
      icon: "shield-check",
      title: it.privacy,
      line: it.privacyShort,
    },
    {
      href: "/impostazioni/novita",
      icon: "megaphone",
      title: texts.news.title,
      news: true,
    },
    // B6 (#565, #795): the pages below «Proposte» keep it chosen
    {
      href: "/impostazioni/proposte",
      icon: "lightbulb",
      title: texts.proposals.title,
    },
    {
      href: "/impostazioni/anteprima",
      icon: "star",
      title: texts.proposals.previewTitle,
    },
    {
      href: "/impostazioni/informazioni",
      icon: "info",
      title: it.about,
      line: t(it.version, { version: APP_VERSION }),
    },
  ];
}

/**
 * The list with the lines read from the profile and the preferences. A read
 * that fails only leaves out the line: the list stays.
 */
export async function SettingsNavLoader() {
  // The session read needs the clock: ask for a request-time render first.
  await connection();
  const [values, profile] = await Promise.all([
    readNotificationValues(),
    readProfile(),
  ]);
  return (
    <SettingsNav
      items={settingsNavItems({
        appearance: profile
          ? appearanceLabel(appearanceToMode(profile.appearance), "computer")
          : undefined,
        notifications: values
          ? t(it.digestLine, { time: values.evening_digest_time })
          : undefined,
      })}
    />
  );
}
