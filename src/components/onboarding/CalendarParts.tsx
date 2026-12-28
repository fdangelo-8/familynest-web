import type { AccessPhrase } from "@/components/ui/AccessFrame/AccessFrame";
import { Icon, type IconName } from "@/components/ui/Icon/Icon";
import { it } from "@/lib/i18n/messages/it";

const text = it.onboarding;

const PROMISES: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "eye-off",
    title: text.calendar.busyTitle,
    text: text.calendar.busyText,
  },
  {
    icon: "settings",
    title: text.calendar.laterTitle,
    text: text.calendar.laterText,
  },
];

export function calendarPhrase(): AccessPhrase {
  return { title: text.scene.calendarTitle, lead: text.scene.calendarText };
}

/** The two promises, shared by the step and its skeleton: still rows. */
export function CalendarPromises() {
  return (
    <ul className="passo-avvio__promesse">
      {PROMISES.map((item) => (
        <li key={item.title}>
          <Icon name={item.icon} size="l" />
          <span>
            <span className="passo-avvio__promessa-titolo">{item.title}</span>
            <span className="passo-avvio__promessa-testo">{item.text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
