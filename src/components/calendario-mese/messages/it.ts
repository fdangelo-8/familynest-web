/**
 * Texts of Calendario · Mese (A6, #539). Keys in English, values in Italian.
 * The view switcher, the filter and the shared texts are in the messages of
 * the week (`settimana`) and of the filter (`calendario-filtro`).
 */
export const it = {
  previousMonth: "Mese precedente",
  nextMonth: "Mese successivo",
  // Heads of the columns, Monday to Sunday (decorative: every day has its name)
  weekdaysShort: {
    mon: "lun",
    tue: "mar",
    wed: "mer",
    thu: "gio",
    fri: "ven",
    sat: "sab",
    sun: "dom",
  },
  // The legend under the grid
  legendLabel: "Segni del mese",
  legendOccasion: "Ricorrenza",
  legendNoSchool: "Niente scuola",
  legendSameTime: "Alla stessa ora",
  // The name of a cell: `{number}, {long day}` then the parts that are there
  today: "oggi",
  noSchool: "niente scuola",
  occasionOne: "una ricorrenza",
  occasionMany: "{n} ricorrenze",
  noEvents: "nessun impegno",
  sameTime: "alla stessa ora",
  togetherEvening: "liberi insieme la sera",
  you: "tu",
  // States
  updateFailed: "Il mese non si aggiorna. Vedi i giorni com'erano alle {time}.",
  monthFailed:
    "Non riusciamo a caricare questo mese. Controlla la connessione e riprova.",
};
