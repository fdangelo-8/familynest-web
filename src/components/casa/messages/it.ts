/**
 * Texts of the page of Casa (`/casa/spesa`, `/casa/da-fare`, `/casa/scadenze`)
 * that are not in the lists: the title, the sections, the line under the
 * entries and the error of a column (#541). Keys in English, values in Italian.
 */
export const it = {
  title: "Casa",
  sectionsLabel: "Sezione della casa",
  sections: {
    spesa: "Spesa",
    "da-fare": "Da fare",
    scadenze: "Scadenze",
  },
  // «6 da prendere»
  toTake: "{count} da prendere",
  // The line under «Scadenze» (designer, #541): the overdue ones come first,
  // then the next one, else «Nessuna scadenza»
  overdueOne: "1 scaduta",
  overdueMany: "{count} scadute",
  nextToday: "La prossima è oggi",
  nextTomorrow: "La prossima è domani",
  // «La prossima tra 6 giorni»
  nextInDays: "La prossima tra {count} giorni",
  noDeadlines: "Nessuna scadenza",
  // The error of one column: «Non riusciamo a caricare la spesa. …»
  loadError:
    "Non riusciamo a caricare {what}. Controlla la connessione e riprova.",
  whatSpesa: "la spesa",
  retry: "Riprova",
  backToday: "Torna a Oggi",
};
