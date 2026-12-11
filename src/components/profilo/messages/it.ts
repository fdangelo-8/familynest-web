/**
 * Texts of «Il tuo profilo» (A17, #550). Keys in English, values in Italian.
 * Plain strings with `{name}` placeholders: no functions, no JSX.
 */
export const it = {
  subtitle: "Il tuo profilo",
  yourData: "I tuoi dati",
  yourSettings: "Le tue impostazioni",
  leave: "Uscire",
  labels: {
    name: "Nome",
    color: "Colore",
    mail: "Mail",
    password: "Password",
  },
  passwordChanged: "Cambiata il {date}",
  signInWith: "Accedi con {services}",
  notifications: "Notifiche",
  delivery: {
    each: "Una per una",
    mine_now: "Subito quello che tocca a te",
    digest_only: "Solo il riepilogo",
  },
  linkedCalendars: "Calendari collegati",
  exportData: "Esporta i miei dati",
  dataDownloaded: "Dati scaricati: trovi il file tra i download.",
  dataErrorNetwork:
    "Non siamo riusciti a preparare i tuoi dati. Controlla la connessione e riprova.",
  dataErrorServer:
    "Non siamo riusciti a preparare i tuoi dati per un problema nostro. Riprova tra qualche minuto.",
  backToToday: "Torna a Oggi",
  // Values of the profile that the file «I tuoi dati» still writes.
  fileLens: { io: "Io", nest: "Nest" },
  fileVisibility: {
    private: "Solo io",
    busy: "Occupato",
    household: "Tutto il Nest",
  },
  signOut: "Esci",
  signOutComputer: "Esci da questo computer",
  signOutText:
    "Su questo dispositivo dovrai accedere di nuovo. Le tue cose restano nel Nest.",
  signOutError:
    "Non siamo riusciti a farti uscire. Controlla la connessione e riprova.",
  deleteAccount: "Elimina l'account",
  offlineText: "Puoi guardare i tuoi dati; per cambiarli serve la connessione.",
  nameSheet: {
    title: "Il tuo nome",
    field: "Nome",
    save: "Salva",
    empty: "Scrivi il tuo nome.",
    errorNetwork:
      "Non siamo riusciti a salvare il nome. Controlla la connessione e riprova.",
    errorServer:
      "Non siamo riusciti a salvare il nome per un problema nostro. Riprova tra qualche minuto.",
  },
  colorSheet: {
    title: "Il tuo colore",
    group: "Il tuo colore",
    help: "I colori spenti sono già di qualcun altro.",
    taken: "Questo colore l'ha appena preso qualcun altro: scegline un altro.",
    errorNetwork:
      "Non siamo riusciti a cambiare il colore. Controlla la connessione e riprova.",
    errorServer:
      "Non siamo riusciti a cambiare il colore per un problema nostro. Riprova tra qualche minuto.",
  },
} as const;
