/**
 * Texts of Oggi (#534, A1a). Keys in English, values in Italian. Plural forms
 * are `{ zero?, one, other }` (`plural` of `@/lib/i18n`); `{name}` is a
 * placeholder. B3 (#562) adds its own keys at the bottom of this file.
 */
export const it = {
  loading: "Caricamento in corso",
  retry: "Riprova",
  greetingInvited: "Eccoti",
  newEvent: "Nuovo impegno",

  // Counts under the greeting (§3). The number is a separate element.
  countsLabel: "Conti di oggi",
  countEvents: {
    zero: "Nessun impegno",
    one: "impegno",
    other: "impegni",
  },
  countTodos: {
    zero: "Niente da fare",
    one: "da fare",
    other: "da fare",
  },
  countShopping: {
    zero: "Spesa vuota",
    one: "in spesa",
    other: "in spesa",
  },

  // La giornata (§4)
  dayName: "La giornata",
  dayCount: {
    one: "1 impegno",
    other: "{count} impegni",
  },
  dayLeft: {
    one: "resta 1 impegno",
    other: "restano {count} impegni",
  },
  allDay: "Tutto il giorno",
  you: "Tu",
  until: "Fino alle {time}",
  untilWho: "{who}, fino alle {time}",
  untilDay: "Fino a {day} alle {time}",
  untilDayWho: "{who}, fino a {day} alle {time}",
  together: "Liberi insieme",
  nowLabel: "Adesso, {time}",
  emptyTitle: "Oggi è una giornata libera",
  emptyText: "In calendario non c'è niente. Puoi guardare com'è domani.",
  emptyAction: "Guarda domani",
  firstDayTitle: "Giornata libera, per ora",
  firstDayText: "Gli impegni di oggi compaiono qui, in ordine di ora.",

  // Domani and I prossimi giorni (§4)
  tomorrow: "Domani",
  tomorrowFree: "Domani è libero",
  tomorrowAll: "Vedi tutto domani",
  upcomingTitle: "I prossimi giorni",
  upcomingFrom: "da domani",
  upcomingTomorrow: "domani",
  upcomingNothing: "Niente in programma nei prossimi giorni.",
  upcomingOpen: "Apri il calendario",

  // States (§7.1)
  updateFailed:
    "Non riusciamo ad aggiornare. Vedi le cose com'erano alle {time}.",
  errorTitle: "Non riusciamo a caricare la giornata",
  errorOffline:
    "Sembra che manchi la rete. Appena torna, la giornata compare da sola.",
  errorGeneric:
    "Riprova tra qualche istante. Se non passa, controlla la connessione.",

  // First day: the starter list (§7.3)
  starterTitle: "{count} cose per partire bene",
  starterThree: "Tre",
  starterFour: "Quattro",
  starterProgress: "{done} di {total}",
  starterCalendar: "Porta qui il tuo calendario",
  starterCalendarDone: "{provider} collegato",
  starterShopping: "Scrivi la prima cosa nella spesa",
  starterShoppingHint: "Prova con «spesa: latte e pane»",
  starterEvent: "Aggiungi un impegno di questa settimana",
  starterInvite: "{names} entra nel Nest",
  starterInviteMany: "{names} entrano nel Nest",
  starterInviteHint: "Si spunta da sola quando entra",
  starterInviteHintMany: "Si spunta da sola quando entrano",
  starterInviteSent: "Invito inviato",
  starterInviteSentMany: "Inviti inviati",
  starterDone: ", fatto",
  starterTodo: ", da fare",
  providerGoogle: "Google",
  providerOutlook: "Outlook",
  providerOther: "Il calendario",

  // Who joined with an invitation: the sentence under the counts (until B3)
  summaryLabel: "La casa in una frase",
  summaryFrom: "Da {name}",
  summaryTag: "Sintesi",
  summaryToday: "Oggi",
  summaryTomorrow: "Domani",
  summaryEvent: "{when} c'è <w>{title}</w> alle {time}",
  summaryShopping: "{lead} <w>{what}</w> dalla spesa",
  summaryLeadOne: "manca",
  summaryLeadMany: "mancano",
  summaryThingOne: "1 cosa",
  summaryThingMany: "{count} cose",
  summaryAnd: " e ",
  summaryFree: "{day} siete <f>liberi insieme</f>.",
  summaryNothing:
    "Per ora la casa è tranquilla: niente in programma e niente da comprare.",
  summaryWeek: "Vedi la settimana",
  summaryLinkCalendar: "Collega il calendario",
};
