/**
 * Texts of Calendario · Settimana (#537, §2 and §3). Keys in English, values
 * in Italian. The sentence of the trip is in the base messages
 * (`calendarTrip`), the filter texts in `calendario-filtro`.
 */
export const it = {
  viewLabel: "Vista del calendario",
  viewDay: "Giorno",
  viewWeek: "Settimana",
  viewMonth: "Mese",
  previousWeek: "Settimana precedente",
  nextWeek: "Settimana successiva",
  sendWeek: "Manda la settimana",
  // The announcement after a change of week: `{range}, {count} impegni`
  announcement: "{week}, {count}",
  announcementCount: {
    one: "1 impegno",
    other: "{count} impegni",
  },
  announcementNone: "nessun impegno",
  // Rows
  allDay: "Tutto il giorno",
  you: "Tu",
  until: "Fino alle {time}",
  untilWho: "{who}, fino alle {time}",
  untilDay: "Fino a {day} alle {time}",
  untilDayWho: "{who}, fino a {day} alle {time}",
  together: "Liberi insieme",
  nowLabel: "Adesso, {time}",
  sameTime: "Alla stessa ora",
  sameTimeGroup: "Alla stessa ora: {titles}",
  // The line of a day, after its name (§2.2)
  dayPast: {
    one: "1 impegno, finito",
    other: "{count} impegni, finiti",
  },
  dayNothing: "niente in programma",
  dayTodayLeft: {
    one: "oggi, resta 1 impegno",
    other: "oggi, restano {count} impegni",
  },
  dayTodayDone: "oggi, nient'altro in programma",
  dayTodayEmpty: "oggi, niente in programma",
  dayFuture: {
    one: "1 impegno",
    other: "{count} impegni",
  },
  // Lanes (§3)
  lanesCaption:
    "In ogni giorno: mattina, pomeriggio, sera. L'ultima riga è «Liberi insieme».",
  lanesTableCaption: "Chi è preso, {week}",
  lanesPersonColumn: "Persona",
  bandMorning: "mattina",
  bandAfternoon: "pomeriggio",
  bandEvening: "sera",
  bandsFree: "libero",
  togetherEvening: "la sera",
  togetherNo: "no",
  lanesDayName: "{short} {number}, {long}",
  // States
  emptyTitle: "Una settimana tutta libera",
  emptyText:
    "In calendario non c'è niente {range}. Se parti o hai qualcosa in programma, aggiungilo con il + qui sopra.",
  daySaved: "oggi, salvato alle {time}",
  addEvent: "Aggiungi un impegno",
  updateFailed:
    "Non riusciamo ad aggiornare il calendario. Vedi gli impegni salvati alle {time}.",
  weekFailed:
    "Non riusciamo a caricare questa settimana. Controlla la connessione e riprova.",
};
