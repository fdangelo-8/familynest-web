/**
 * Texts of Casa · Spesa (#540, specification §6). Keys in English, values in
 * Italian. The texts of the frame of Casa (entries, «Sei senza rete.», «in
 * attesa di connessione») are in the base messages (`casaFrame`).
 */
export const it = {
  title: "Spesa",
  // Read after the number in the title of the phone: «Spesa 3 da prendere»
  countHidden: " da prendere",
  // The count in the title on the computer
  countDesktop: "{count} da prendere",
  // The + and the field
  add: "Aggiungi alla spesa",
  addPlaceholderPhone: "Cosa manca?",
  // The announcement after an add: «Aggiunto: carta da forno, limoni»
  added: "Aggiunto: {names}",
  // The toast of a thing that is already there: «Latte è già in lista.»
  alreadyIn: "è già in lista.",
  // The most common things
  common: {
    label: "Le più comuni",
    thing1: "Latte",
    thing2: "Pane",
    thing3: "Uova",
    thing4: "Frutta",
    thing5: "Caffè",
    thing6: "Carta igienica",
    chip: "Aggiungi {name}",
    pet: "Crocchette per {name}",
  },
  // The row
  check: "Preso: {name}",
  uncheck: "Rimetti in lista: {name}",
  edit: "Modifica: {name}",
  // Read after the title, not seen: «, se ne occupa Laura»
  carers: {
    one: ", se ne occupa {names}",
    other: ", se ne occupano {names}",
  },
  // What waits for the connection (the rest is in `casaFrame`)
  pending: {
    taken: "Preso da te",
    takenInline: "preso da te",
  },
  // «Prese»
  taken: {
    title: "Prese",
    separator: " · ",
    read: {
      one: "Prese, {count} cosa",
      other: "Prese, {count} cose",
    },
    note: "Le cose prese spariscono dopo 12 ore.",
  },
  allTaken: "Tutto preso",
  // Empty list
  empty: {
    title: "La lista è vuota",
    text: "Scrivi la prima cosa che manca: la vedono tutti, subito.",
    titleDesktop: "La spesa è vuota",
    textDesktop:
      "Scrivi qui sopra la prima cosa. Con una virgola ne aggiungi più di una: «latte, pane, uova».",
  },
  // «Svuota» and its sheet
  clear: {
    open: "Svuota",
    title: "Svuota la lista",
    groupLabel: "Cosa vuoi togliere?",
    taken: "Togli le cose prese",
    takenLine: {
      one: "{count} cosa. Quelle da prendere restano.",
      other: "{count} cose. Quelle da prendere restano.",
    },
    all: "Svuota tutta la lista",
    // {total} things: {toTake} and {taken} are the two parts, already worded
    allLine: "{total} cose: {toTake} e {taken}.",
    allLineToTake: {
      one: "1 da prendere",
      other: "le {count} da prendere",
    },
    allLineTaken: {
      one: "1 presa",
      other: "le {count} prese",
    },
    allOnlyToTake: {
      one: "{count} cosa, da prendere.",
      other: "{count} cose, tutte da prendere.",
    },
    allOnlyTaken: {
      one: "{count} cosa, già presa.",
      other: "{count} cose, tutte prese.",
    },
    noneTaken: "Nessuna cosa presa.",
    needsNetwork: "Serve la connessione.",
  },
  // The confirmation of «Svuota tutta la lista»
  confirm: {
    title: "Svuotare tutta la lista?",
    one: {
      toTake: "Tolgo 1 cosa, ancora da prendere.",
      taken: "Tolgo 1 cosa, già presa.",
    },
    allToTake: "Tolgo {total} cose, tutte ancora da prendere.",
    allTaken: "Tolgo {total} cose, tutte già prese.",
    oneToTake: "Tolgo {total} cose, anche quella ancora da prendere.",
    some: "Tolgo {total} cose, anche le {toTake} ancora da prendere.",
    end: " Vale per tutti nel {nest}. Subito dopo puoi ancora annullare.",
    action: "Svuota tutto",
  },
  // The toasts (10 seconds, with «Annulla»)
  toast: {
    takenRemoved: {
      one: "{count} cosa tolta dalla lista.",
      other: "{count} cose tolte dalla lista.",
    },
    cleared: {
      one: "Lista svuotata: {count} cosa tolta.",
      other: "Lista svuotata: {count} cose tolte.",
    },
  },
  // The announcement after «Annulla»
  restored: {
    one: "Rimessa in lista: {count} cosa.",
    other: "Rimesse in lista: {count} cose.",
  },
  saveFailed:
    "Non siamo riusciti a salvare la modifica. Riprova tra qualche secondo.",
  // States
  loading: "Caricamento in corso",
  loadError:
    "Non riusciamo a caricare la spesa. Controlla la connessione e riprova.",
  retry: "Riprova",
};
