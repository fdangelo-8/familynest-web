/**
 * Texts of the Ricerca (#544, `docs/specifiche/544-ricerca.md` §4). Keys in
 * English, values in Italian. The words the search understands («questo
 * weekend», the months) are input to read, not texts shown: they stay in
 * `parse-query.ts`.
 */
export const it = {
  // Hidden title of the page, name of the palette, label and placeholder
  field: "Cerca in casa",
  back: "Indietro",
  clear: "Cancella il testo",
  // Sign of the key that closes the palette, and its foot
  escKey: "esc",
  foot: {
    scroll: "per scorrere",
    open: "per aprire",
    close: "per chiudere",
  },
  filters: {
    label: "Filtra i risultati",
    all: "Tutto",
    event: "Impegni",
    shopping_item: "Spesa",
    todo: "Da fare",
    deadline: "Scadenze",
    person: "Persone",
  },
  // Titles of the groups with «Tutto»
  groups: {
    event: "Impegni",
    deadline: "Scadenze",
    todo: "Da fare",
    shopping_item: "Spesa",
    person: "Persone",
    actions: "Azioni",
  },
  // Title of the group when its filter is chosen
  count: {
    event: { one: "{count} impegno", other: "{count} impegni" },
    deadline: { one: "{count} scadenza", other: "{count} scadenze" },
    todo: { one: "{count} cosa da fare", other: "{count} cose da fare" },
    shopping_item: { one: "{count} in spesa", other: "{count} in spesa" },
    person: { one: "{count} persona", other: "{count} persone" },
  },
  recents: {
    title: "Ricerche recenti",
    clear: "Cancella",
    clearName: "Cancella le ricerche recenti",
    cleared: "Ricerche recenti cancellate.",
  },
  window: "Cerchi negli ultimi 3 mesi.",
  finished: "finito",
  today: "Oggi",
  results: "Risultati",
  // Second line of the rows
  privateDeadline: "solo tu",
  urgent: ", urgente",
  privateSuffix: ", visibile solo a te",
  privateRead: "Visibile solo a te",
  assignee: ", tocca a {name}",
  todoCheck: "Segna come fatto: {title}",
  todoDone: "Fatto:",
  saveFailed:
    "Non siamo riusciti a salvare la modifica. Riprova tra qualche secondo.",
  empty: {
    title: "Niente con «{text}»",
    titleInFilter: "Niente in {filter} con «{text}»",
    text: "Abbiamo cercato tra impegni, cose da fare, spesa e persone, anche nei mesi passati.",
    addTodo: "Aggiungi «{text}» alle cose da fare",
    addEvent: "Aggiungi «{text}» come impegno",
  },
  error: "Non siamo riusciti a cercare. Controlla la connessione e riprova.",
  offline: "Sei offline: la ricerca riparte appena torna la connessione.",
  retry: "Riprova",
  // The hidden live region, said when the results arrive
  announce: {
    results: {
      one: "{count} risultato per «{text}»",
      other: "{count} risultati per «{text}»",
    },
    resultsInFilter: {
      one: "{count} risultato in {filter} per «{text}»",
      other: "{count} risultati in {filter} per «{text}»",
    },
    none: "Nessun risultato per «{text}»",
    noneInFilter: "Nessun risultato in {filter} per «{text}»",
  },
} as const;
