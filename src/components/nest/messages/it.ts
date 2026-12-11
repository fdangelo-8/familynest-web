/**
 * Texts of «Il tuo Nest» (`/nest`), of the invitation and of the sheet «Aggiungi
 * un figlio o un animale» (A13, #546). Keys in English, values in Italian.
 * `{app}` and `{nest}` are filled by `brandText`.
 */
export const it = {
  browserTitle: "Il tuo {nest}",
  // Groups
  people: "Persone",
  waiting: "In attesa",
  animals: "Animali",
  noAnimals: "Nessun animale, per ora.",
  you: "Tu",
  // Lines under the names
  petDog: "Cane",
  petCat: "Gatto",
  petOther: "Animale",
  petLine: "{species} · {age}",
  // The two + buttons and the buttons of the other states
  inviteSomeone: "Invita una persona",
  addChildOrPet: "Aggiungi un figlio o un animale",
  // Invitations in «In attesa»
  inviteNotSent: "Invito non ancora mandato",
  inviteExpired: "Invito scaduto",
  inviteWaiting: "Invito in attesa",
  inviteSent: "Invito mandato {day} · {validity}",
  sendAgain: "Manda di nuovo",
  sendFirst: "Manda l'invito",
  sendAgainTo: "Manda di nuovo l'invito a {name}",
  sendFirstTo: "Manda l'invito a {name}",
  cancelInvite: "Annulla l'invito",
  cancelInviteTo: "Annulla l'invito a {name}",
  inviteNote:
    "Finché {name} non entra non vede niente. Il suo colore, {color}, è già tenuto da parte.",
  cancelTitle: "Annullare l'invito a {name}?",
  cancelText: "Il link smette di funzionare e {color} torna libero.",
  cancelled: "Invito annullato.",
  cancelFailedNetwork:
    "Non siamo riusciti ad annullare l'invito. Controlla la connessione e riprova.",
  cancelFailedServer:
    "Non siamo riusciti ad annullare l'invito per un problema nostro. Riprova tra qualche minuto.",
  // The line of the Nest (computer bar)
  barAlone: "{house} · per ora ci sei solo tu",
  barCouple: "{first} e {second} · in due",
  barCounts: "{house} · {parts}",
  countsSeparator: ", ",
  countPeople: { one: "{count} persona", other: "{count} persone" },
  countAnimals: { one: "{count} animale", other: "{count} animali" },
  countInvites: {
    one: "{count} invito in attesa",
    other: "{count} inviti in attesa",
  },
  // «Solo tu» and «In coppia»
  aloneTitle: "Per ora ci sei solo tu",
  aloneText:
    "Invita chi vive con te: riceve un link ed entra. I figli e gli animali si aggiungono senza invito, li gestite voi.",
  coupleEqual: "In due siete alla pari: ognuno può cambiare le impostazioni.",
  growTitle: "Se la famiglia cresce",
  growText:
    "Aggiungi un figlio o un animale: compaiono chi porta e chi riprende, la scuola, le liste dei desideri. Non si perde niente di quello che avete già.",
  // Rows at the bottom
  proposals: "Propositi di casa",
  settings: "Impostazioni del {nest}",
  settingsLine: "Chi organizza, aspetto, notifiche, privacy",
  // Offline and loading
  offlineText:
    "Vedi il {nest} com'era all'ultimo aggiornamento; inviti e modifiche partono quando torna la connessione.",
  loading: "Caricamento in corso",
  // Added member
  added: "Aggiunto.",
  // Sheet «Chi vuoi invitare?»
  inviteSheetTitle: "Invita una persona",
  inviteHeading: "Chi vuoi invitare?",
  inviteLead:
    "Riceve un link, sceglie come entrare ed è in casa. Non serve che abbia già l'app.",
  nameLabel: "Come si chiama",
  colorLabel: "Il suo colore",
  colorHelp: "Potrà cambiarlo quando entra, tra quelli liberi.",
  linkValid: "Il link vale 7 giorni e per una persona sola.",
  send: "Manda l'invito",
  copyLink: "Copia il link",
  cancel: "Annulla",
  prepareFailedNetwork:
    "Non siamo riusciti a preparare l'invito. Controlla la connessione e riprova.",
  prepareFailedServer:
    "Non siamo riusciti a preparare l'invito per un problema nostro. Riprova tra qualche minuto.",
  // Sheet «Manda l'invito a <nome>»
  sendTitle: "Manda l'invito a {name}",
  messageLabel: "Il tuo messaggio",
  messageDefault:
    "Ciao {name}, ti invito in casa nostra su {app}: calendario, spesa e cose da fare in un posto solo. Entra da qui:",
  messageLinkTag: "link dell'invito",
  messageHelp: "Il link dell'invito si aggiunge da solo in fondo.",
  whatsapp: "WhatsApp",
  messages: "Messaggi",
  mail: "Mail",
  linkCopied: "Link copiato. Mandalo a {name} dove preferisci.",
  linkNotCopied: "Non siamo riusciti a copiare il link. Riprova.",
};
