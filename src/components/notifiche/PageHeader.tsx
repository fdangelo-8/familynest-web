import { it } from "@/lib/i18n/messages/it";

/**
 * The h1 of the page: seen on the phone; on a computer the title is the one of
 * the bar and the h1 stays for screen readers (`.notifiche__titolo`).
 */
export function PageHeader() {
  return (
    <h1 className="t-titolo-pagina notifiche__titolo">
      {it.shell.notifications}
    </h1>
  );
}
