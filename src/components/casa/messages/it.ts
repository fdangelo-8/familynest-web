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
  // «La prossima tra 6 giorni»; `{when}` is «oggi», «domani» or «tra N giorni»
  nextDeadline: "La prossima {when}",
  // The error of one column: «Non riusciamo a caricare la spesa. …»
  loadError:
    "Non riusciamo a caricare {what}. Controlla la connessione e riprova.",
  whatSpesa: "la spesa",
  retry: "Riprova",
  backToday: "Torna a Oggi",
};
