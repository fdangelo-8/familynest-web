/**
 * Texts of Casa · Da fare (#541, specification §6). Keys in English, values in
 * Italian. The texts of the frame of Casa (entries, «Sei senza rete.», «in
 * attesa di connessione») are in the base messages (`casaFrame`).
 */
export const it = {
  title: "Da fare",
  // The view selector
  view: {
    label: "Come vedi le cose da fare",
    byPerson: "Per persona",
    byDate: "Per scadenza",
    // The announcement after a change: «Per persona, 6 da fare»
    announce: "{view}, {count} da fare",
  },
  // Count in the title and in the entry of Casa (computer)
  countDesktop: {
    one: "1 aperta",
    other: "{count} aperte",
  },
  // The + and the field
  add: "Aggiungi una cosa da fare",
  addPlaceholderPhone: "Cosa c'è da fare?",
  added: "Aggiunto: {title}",
  // Groups
  group: {
    thisWeek: "Questa settimana",
    later: "Più avanti",
    anyone: "Di chi capita",
    done: "Fatte questa settimana",
    // Between the name and the number: seen, not read
    separator: " · ",
    // The title of a group as it is read: «Laura 3 da fare»
    read: "{name} {count} da fare",
  },
  // The line under the title of a row
  info: {
    forWho: "Per {name}",
    anyone: "chi la fa la spunta",
    private: "solo tu",
    overdue: "Scaduta {when}",
    doneByYou: "Fatta da te",
    doneByYouNow: "Fatta da te, adesso",
    doneNow: "Fatta adesso",
    doneToday: "Fatta da {name} alle {time}",
    doneTodayByYou: "Fatta da te alle {time}",
    doneTodayAlone: "Fatta alle {time}",
    doneDay: "Fatta da {name}, {day}",
    doneDayByYou: "Fatta da te, {day}",
    doneDayAlone: "Fatta {day}",
    yesterday: "ieri",
  },
  // Read after the title, not seen
  hidden: {
    oneCarer: ", tocca a {names}",
    manyCarers: ", toccano a {names}",
  },
  // The row
  check: "Segna come fatto: {title}",
  uncheck: "Rimetti da fare: {title}",
  edit: "Modifica: {title}",
  // The toast after a tick: «Fatto: Pagare la mensa.» + «Annulla»
  doneToast: "Fatto:",
  doneToastEnd: ".",
  saveFailed:
    "Non siamo riusciti a salvare la modifica. Riprova tra qualche secondo.",
  // Nothing to do
  empty: {
    title: "Niente da fare",
    closedMany: "Avete chiuso tutto.",
    closedOne: "Hai chiuso tutto.",
    howPhone: "Le cose nuove si aggiungono con il + qui sopra.",
    howDesktop: "Le cose nuove si aggiungono dal campo qui sopra.",
  },
  // States
  loading: "Caricamento in corso",
  loadError:
    "Non riusciamo a caricare le cose da fare. Controlla la connessione e riprova.",
  retry: "Riprova",
  // The entry of Casa (computer): when nothing is open
  navZero: "Niente da fare",
  // The old line under a row, still used by Oggi (`todoInfo`)
  oldInfo: {
    forWho: "Per {name}",
    private: "solo tu",
    doneBy: "Fatto da {name}, {when}",
    done: "Fatto {when}",
    today: "oggi",
    yesterday: "ieri",
  },
};
