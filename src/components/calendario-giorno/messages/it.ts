/**
 * Texts of Calendario · Giorno (#538, §5 of the graphic specification). Keys
 * in English, values in Italian. The texts shared with the week (`allDay`,
 * `until`, `untilDay`…) are in `settimana/messages`, the filter texts in
 * `calendario-filtro`, the sentence of the trip in the base messages
 * (`calendarTrip`).
 */
export const it = {
  previousDay: "Giorno precedente",
  nextDay: "Giorno successivo",
  // The word after the date
  metaToday: "oggi",
  metaTomorrow: "domani",
  metaYesterday: "ieri",
  metaTodaySaved: "oggi, salvato alle {time}",
  // The area of the hours
  regionLabel: "Chi è dove, dalle 8:00 alle 23:00",
  // The announcement after a change of day: `{day}, {count}`
  announcement: "{day}, {count}",
  announcementCount: {
    one: "1 impegno",
    other: "{count} impegni",
  },
  announcementNone: "nessun impegno",
  // Blocks
  withPlace: "{time} · {place}",
  tripCarry: "Porta",
  tripCarryMe: "Porti",
  tripPickup: "Riprende",
  tripPickupMe: "Riprendi",
  // The name of a small block: `{label}, {title}, {time}`
  tripName: "{label}, {title}, {time}",
  // «Liberi insieme», second line
  togetherAll: "Dalle {time}, tutti e {n}",
  togetherNames: "Dalle {time}, {who}",
  togetherName: "Liberi insieme, {text}",
  // Names read by a screen reader
  ownerYou: "tu",
  sameTimeName: "alla stessa ora",
  sameTimeGroup: "Alla stessa ora: {titles}",
  busyColumnName: "Occupato, {name}",
  nowName: "Adesso, {time}",
  // States
  dayFailed:
    "Non riusciamo a caricare questo giorno. Controlla la connessione e riprova.",
  emptyTitle: "Una giornata tutta libera",
  emptyText:
    "{text} Se hai qualcosa in programma, aggiungilo con il + qui sopra.",
  noOneHas: "Nessuno ha impegni {when}.",
  noOneHad: "Nessuno aveva impegni {when}.",
  whenToday: "oggi",
  whenTomorrow: "domani",
  whenYesterday: "ieri",
  // The free day with a filter (`un-giorno-libero`)
  freeDayTitle: "{day} libero, per {who}",
  freeDayTitleFeminine: "{day} libera, per {who}",
  freeDayText: "Nessun impegno per {who}. {others}",
  othersHave: "Gli altri hanno {count}.",
  othersNothing: "{names} non hanno niente in programma.",
  otherNothing: "{name} non ha niente in programma.",
  othersNothingMany: "Gli altri non hanno niente in programma.",
};
