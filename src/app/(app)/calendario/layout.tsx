import type { ReactNode } from "react";
import { CalendarFilterProvider } from "@/components/calendario-filtro/CalendarFilter";

/**
 * The state of the calendar that lasts from a page to the next (#537, §6):
 * the people filter and the way of seeing the week. It lives in memory, here,
 * so it stays between Giorno, Settimana, Mese and the message of the week, and
 * it is lost when the page is loaded again. The layout reads nothing and is
 * not a guard: every page checks the session and the Nest by itself.
 */
export default function CalendarioLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <CalendarFilterProvider>{children}</CalendarFilterProvider>;
}
