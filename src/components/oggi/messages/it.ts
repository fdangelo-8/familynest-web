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
  // ↑ ↓ with the focus in the panel of an event (#1024): their rows in «?»
  shortcutPrevious: "Oggi: impegno precedente",
  shortcutNext: "Oggi: impegno successivo",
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
  offlineLead: "Senza rete.",
  offlineText:
    "Vedi le cose com'erano alle {time}; quello che aggiungi parte appena torna.",
  // The computer in the page «Senza rete», from the copy of the phone
  // (`computer/oggi/07`, `offline.todayDesktop` of #691 §4.1).
  offlineTextCopyDesktop:
    "Vedi Oggi com'era alle {time}; quello che aggiungi parte appena torna.",
  // Where the device keeps no queue: browser tab, shared phone (#1199).
  offlineTextNoQueue:
    "Vedi le cose com'erano alle {time}; per aggiungere aspetta che torni.",
  slowText: "Aggiorno… Intanto vedi le cose com'erano alle {time}.",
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
  starterEndPhone: "Tutto pronto. Questa lista sparisce da sola domani.",
  starterEndComputer: "Tutto pronto. Questo riquadro sparisce da solo domani.",
  starterDone: ", fatto",
  starterTodo: ", da fare",
  providerGoogle: "Google",
  providerOutlook: "Outlook",
  providerICloud: "iCloud",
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

  // The boxes of the house (A1b, §5)
  tileMine: "Le mie cose",
  tileHouse: "Da fare in casa",
  tileShopping: "Spesa",
  tileDeadlines: "Scadenze",
  tileTodoCount: "{count} da fare",
  tileAdd: "Aggiungi a {title}",
  tileCountOnly: "{title} · {count}",
  tileMore: {
    one: "Un'altra cosa",
    other: "Altre {count} cose",
  },
  checkTodo: "Segna fatto: {title}",
  checkShopping: "Prendi: {name}",
  toastDone: "Fatto:",
  toastTaken: "Preso:",
  toastEnd: ".",
  checkFailed: "Non riusciamo a segnarlo. Riprova.",
  deadlineMonthly: "Ogni mese",
  deadlineEvery3Months: "Ogni 3 mesi",
  deadlineEvery6Months: "Ogni 6 mesi",
  deadlineYearly: "Ogni anno",
  deadlineEveryDays: {
    one: "Ogni giorno",
    other: "Ogni {count} giorni",
  },
  customize: "Personalizza Oggi",

  // «Personalizza Oggi» (A1b, §6)
  customizeTitle: "Personalizza Oggi",
  customizeText:
    "Scegli che cosa vedi in Oggi e in che ordine. Vale solo per te.",
  customizeBrowserTitle: "Personalizza Oggi",
  backToToday: "Torna a Oggi",
  groupIn: "In Oggi",
  groupOut: "Non in Oggi",
  dayAlways: "Sempre in cima",
  tileHintMine: "Le cose da fare che toccano a te",
  tileHintShopping: "Le prime tre cose",
  tileHintDeadlines: "Le prossime due",
  sizeExpanded: "Esteso",
  sizeCountOnly: "Solo il conto",
  sizeOf: "Misura di {title}: {size}",
  moveHandle: "Sposta {title}",
  moveHelp:
    "Spazio per prendere, frecce per spostare, Spazio per lasciare, Esc per annullare",
  moveTaken: "{title} preso, posto {place} di {total}",
  moveTo: "{title} al posto {place} di {total}",
  moveDropped: "{title} lasciato al posto {place} di {total}",
  moveCancelled: "Spostamento annullato",
  addToToday: "Aggiungi {title} a Oggi",
  sheetInToday: "In Oggi",
  sheetSize: "Misura",
  sheetExpandedLine: "Il titolo e {rows}.",
  sheetCountLine: "Una riga: «{title} · {count}».",
  sheetRowsMine: "le prime tre cose da fare",
  sheetRowsShopping: "le prime tre cose",
  sheetRowsDeadlines: "le prossime due scadenze",
  sheetCancel: "Annulla",
  sheetSave: "Salva",
  customizeSaveFailed:
    "Non riusciamo a salvare. Controlla la connessione e riprova.",
};
