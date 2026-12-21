/**
 * Texts of the profile of a child and of its sheet (A14, #547). Keys in
 * English, values in Italian. Plain strings with `{name}` placeholders: no
 * functions, no JSX. The names of the children are never in the keys.
 */
export const it = {
  edit: "Modifica",
  editAria: "Modifica il profilo di {name}",
  backToNest: "Il tuo {nest}",
  pageTitle: "Profilo di un figlio",
  chips: {
    events: "I suoi impegni",
    wishes: "I suoi desideri",
  },
  subtitle: "{age} · compie gli anni il {day}",
  sections: {
    school: "Scuola",
    sizes: "Taglie",
    notes: "Note",
  },
  rows: {
    school: "Scuola",
    classroom: "Classe",
    teachers: "Maestre",
    timetable: "Orario",
    clothes: "Vestiti",
    shoes: "Scarpe",
  },
  teachersMany: "{list} e {last}",
  teacherWithSubject: "{name} ({subject})",
  timetable: "{start}–{end}, {days}",
  sizesUpdated: "Aggiornate a {month}{year} da {author}.",
  sizesUpdatedNoAuthor: "Aggiornate a {month}{year}.",
  you: "te",
  empty: {
    title: "Completa il profilo di {name}",
    text: "Scuola, maestre, taglie: quello che serve sapere quando qualcuno chiede «che numero porta?».",
    addSchool: "Aggiungi la scuola",
    addSizes: "Aggiungi le taglie",
  },
  offlineText: "Puoi guardare il profilo; per cambiarlo serve la connessione.",
  notFound: {
    title: "Questa pagina non c’è",
    text: "Il link potrebbe essere vecchio o scritto male.",
  },
  backToToday: "Torna a Oggi",
  saved: "Modifiche salvate",
  removed: "non è più nel {nest}.",
  sheet: {
    title: "Modifica {name}",
    close: "Chiudi",
    save: "Salva",
    cancel: "Annulla",
    name: "Nome",
    color: "Colore",
    colorHelp:
      "I colori spenti sono già di qualcun altro. Il giallo non c'è: nell'app vuol dire «adesso».",
    birth: "Data di nascita",
    school: "Scuola",
    classroom: "Classe",
    timetable: "Orario",
    teachers: "Maestre",
    teacherName: "Nome",
    teacherSubject: "Materia",
    removeTeacher: "Togli questa maestra",
    addTeacher: "Aggiungi una maestra",
    clothes: "Vestiti",
    shoes: "Scarpe",
    notes: "Note",
    notesHelp:
      "Scrivi quello che serve a chi veste o accompagna {name}. Niente informazioni sanitarie: qui non servono.",
    remove: "Togli {name} dal {nest}",
  },
  errors: {
    teacherName: "Scrivi il nome della maestra.",
    exit: "Scegli anche l'ora d'uscita.",
    entry: "Scegli anche l'ora d'entrata.",
    order: "L'uscita deve essere dopo l'entrata.",
  },
  schedule: {
    title: "Orario",
    back: "Indietro",
    done: "Fatto",
    starts: "Entra alle",
    ends: "Esce alle",
    days: "Giorni",
    fiveDays: "Dal lunedì al venerdì",
    sixDays: "Dal lunedì al sabato",
    clear: "Togli l'orario",
  },
  confirm: {
    title: "Togliere {name} dal {nest}?",
    text: "Spariscono il suo profilo, la scuola, le maestre, le taglie, le note e la sua lista dei desideri. Impegni, cose da fare e scadenze restano, senza il suo nome.",
    action: "Togli {name}",
  },
  removeFailure: {
    network:
      "Non siamo riusciti a togliere {name}. Controlla la connessione e riprova.",
    server:
      "Non siamo riusciti a togliere {name} per un problema nostro. Riprova tra qualche minuto.",
  },
  saveFailure: {
    network:
      "Non siamo riusciti a salvare. Controlla la connessione e riprova.",
    server:
      "Non siamo riusciti a salvare per un problema nostro. Riprova tra qualche minuto.",
  },
  loading: "Caricamento in corso",
} as const;
