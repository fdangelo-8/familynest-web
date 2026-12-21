/**
 * Texts of the list of the wish lists (`/liste-desideri`, A15 #548, part 1).
 * Keys in English, values in Italian. Plural forms for `plural()`.
 */
export const it = {
  title: "Liste dei desideri",
  intro:
    "Una lista per figlio: le idee regalo da passare a nonni, zii e amici.",
  loading: "Caricamento in corso",
  // The line under the name of a child
  ideas: { one: "{count} idea", other: "{count} idee" },
  noIdeas: "Ancora nessuna idea",
  reserved: { one: "{count} già prenotata", other: "{count} già prenotate" },
  sharedPhone: "condivisa con un link",
  sharedComputer: "link acceso",
  notShared: "non ancora condivisa",
  // «Le prossime occasioni»
  occasions: "Le prossime occasioni",
  occasionsNote:
    "Le occasioni vengono dai compleanni dei figli e dalle feste: non c'è niente da inserire.",
  christmas: "Natale",
  birthday: {
    one: "{name} compie {count} anno",
    other: "{name} compie {count} anni",
  },
  today: "Oggi",
  tomorrow: "Domani",
  inDays: "Tra {count} giorni",
  inWeeks: "Tra {count} settimane",
  inMonths: { one: "Tra {count} mese", other: "Tra {count} mesi" },
  // Nest without children
  noChildrenTitle: "Nessun figlio nel Nest",
  noChildrenText:
    "Le liste dei desideri sono per i figli. Aggiungi un figlio dal Nest.",
  noChildrenAction: "Vai al Nest",
  // Failure
  errorTitle: "Le liste non si sono caricate",
  errorText:
    "Controlla la connessione e riprova. Chi ha il link continua a vedere la lista e le prenotazioni restano.",
  retry: "Riprova",
  // No connection
  offlineLead: "Sei offline.",
  offlineText: "Vedi le liste com'erano; per cambiarle serve la connessione.",
};
