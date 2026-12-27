/**
 * The deadline whose page was opened last (A9, #542): the list gives the focus
 * back to its row once, when it shows again. Only in memory, only the id.
 */

let opened: string | null = null;

export function rememberOpenedDeadline(id: string): void {
  opened = id;
}

export function forgetOpenedDeadline(): void {
  opened = null;
}

export function takeOpenedDeadline(): string | null {
  const id = opened;
  opened = null;
  return id;
}
