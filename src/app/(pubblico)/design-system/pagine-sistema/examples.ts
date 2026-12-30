/** The examples of the gallery of the system pages (`/design-system/pagine-sistema/<name>`). */
export const SYSTEM_PAGE_EXAMPLES = [
  "404",
  "errore",
  "manutenzione",
  "link-scaduto",
  "link-scaduto-password",
  "link-scaduto-errore",
  "senza-rete",
  "senza-rete-installata",
] as const;

export type SystemPageExample = (typeof SYSTEM_PAGE_EXAMPLES)[number];

export function isSystemPageExample(value: string): value is SystemPageExample {
  return (SYSTEM_PAGE_EXAMPLES as readonly string[]).includes(value);
}
