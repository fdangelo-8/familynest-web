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
  // The chosen day: the line under the title (also `today`, `noSchool` and the occasions)
  tomorrow: "domani",
  yesterday: "ieri",
  nothingPlanned: "niente in programma",
  // The notice of a day without school
  schoolOff: "Niente scuola per {children}.",
  schoolOffAlso: "Niente scuola per {children}, anche {day}.",
  schoolOffUntil: "Niente scuola per {children}, fino a {day}.",
  // The rows of the occasions
  birthdayOf: "Compleanno di {who}",
  anniversaryOf: "Anniversario di {who}",
  nameDayOf: "Onomastico di {who}",
  everyYear: "Ricorrenza · ogni anno",
  // States
  updateFailed: "Il mese non si aggiorna. Vedi i giorni com'erano alle {time}.",
  monthFailed:
    "Non riusciamo a caricare questo mese. Controlla la connessione e riprova.",
};
