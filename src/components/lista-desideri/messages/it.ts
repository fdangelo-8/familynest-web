/**
 * Texts of the wish list of a child (`/figli/<id>/lista-desideri`, A15 #548,
 * part 2). Keys in English, values in Italian.
 */
export const it = {
  title: "I desideri di {name}",
  loading: "Caricamento in corso",
  // Bar and head
  share: "Condividi",
  shareComputer: "Condividi la lista",
  newIdea: "Nuova idea",
  // Pills and subtitles
  occasionGroup: "Occasione",
  pillChristmas: "Natale",
  pillBirthday: "Compleanno, {date}",
  pillNone: "Senza occasione",
  subBirthday: "Compleanno",
  // The ideas
  ideasTitle: "Idee regalo",
  add: "Aggiungi un'idea per {name}",
  addInactive: "Aggiungi un'idea",
  reservedTag: "Prenotato",
  ideaMine: "idea tua",
  ideaOf: "idea di {name}",
  separator: "\u00a0· ",
  noteReservedPhone:
    "«Prenotato» vuol dire che qualcuno ci sta già pensando. Tocca l'idea per vedere chi.",
  noteReservedComputer:
    "«Prenotato» vuol dire che qualcuno ci sta già pensando. Apri l'idea per vedere chi.",
  emptyPill: "Nessuna idea per questa occasione.",
  limit: "Puoi aggiungere fino a 50 idee.",
  // Empty list
  emptyTitle: "Ancora nessuna idea",
  emptyTextPhone:
    "Quando {name} dice «lo vorrei», scrivilo qui con il + qui sopra: basta il nome. Al momento del regalo la lista è già pronta da mandare ai nonni.",
  emptyTextComputer:
    "Quando {name} dice «lo vorrei», scrivilo qui con «Nuova idea»: basta il nome. Al momento del regalo la lista è già pronta da mandare ai nonni.",
  emptyNote: "La lista resta in casa finché non la condividi tu con un link.",
  // Failure
  errorTitle: "Le liste non si sono caricate",
  errorText:
    "Controlla la connessione e riprova. Chi ha il link continua a vedere la lista e le prenotazioni restano.",
  offlineLead: "Sei offline.",
  offlineText: "Vedi le liste com'erano; per cambiarle serve la connessione.",
  price: "circa\u00a0{amount}\u00a0€",
  childrenFailed:
    "Non riusciamo a caricare i figli. Controlla la connessione e riprova.",
  retry: "Riprova",
  // Sheet «Nuova idea»
  sheetTitle: "Nuova idea per {name}",
  fieldWhat: "Che cosa",
  fieldOccasion: "Occasione",
  fieldNote: "Nota",
  fieldNoteHelp: "La vede anche chi apre la lista dal link.",
  fieldPrivate: "Solo per noi",
  fieldPrivateHelp: "Taglia e numero di scarpe. Non si vede dal link.",
  fieldPrice: "Costa circa",
  fieldLink: "Dove si compra",
  submit: "Aggiungi",
  cancel: "Annulla",
  errorWhat: "Scrivi che cosa vorrebbe {name}.",
  errorPrice: "Scrivi solo il numero, per esempio 45 o 24,90.",
  errorLink:
    "Questo indirizzo non si apre: copialo dalla pagina del negozio e incollalo qui.",
  saveNetwork:
    "Non siamo riusciti a salvare. Controlla la connessione e riprova.",
  saveServer:
    "Non siamo riusciti a salvare per un problema nostro. Riprova tra qualche minuto.",
  added: "Idea aggiunta",
  // Block of the link (kept until A15 part 4)
  blockActive: "Condivisa con un link",
  blockNone: "Non ancora condivisa",
  blockExpired: "Il link è scaduto",
  blockDisabled: "Link disattivato",
  blockNoBirth: "Per condividere serve la data del compleanno.",
  blockNoneText:
    "Tocca «Condividi» per creare il link e mandarlo a nonni e parenti: vedono le idee e segnano cosa regalano.",
  blockExpiredText: "{until}. Condividi per crearne uno nuovo.",
  blockDisabledText:
    "Chi lo apre vede che la lista non è più attiva. Condividi per crearne uno nuovo.",
  blockDayAfter: "Il giorno dopo il compleanno",
  blockDisable: "Disattiva il link",
  activeUntil: "Attivo fino al {date}",
  endedUntil: "Era attivo fino al {date}",
  taken: {
    zero: "Ancora nessun regalo preso",
    one: "{count} regalo già preso",
    other: "{count} regali già presi",
  },
  // Sharing and turning the link off
  shareFailed:
    "Non siamo riusciti a creare il link. Controlla la connessione e riprova.",
  shareCopied: "Link copiato. Mandalo a nonni e parenti.",
  disabledToast:
    "Link disattivato. Chi lo apre vede che la lista non è più attiva.",
  disableTitle: "Disattivare il link?",
  disableText:
    "Chi ha il link non vedrà più la lista. I regali già presi restano segnati.",
  disableError:
    "Non siamo riusciti a disattivare il link. Controlla la connessione e riprova.",
  disableAction: "Disattiva",
  // Sheet «Copia il link»
  copyTitle: "Copia il link",
  copyDone: "Fatto",
  copyText: "Tieni premuto il link e copialo, poi mandalo a nonni e parenti.",
  copyField: "Link della lista",
  // Error of the whole page
  exitToday: "Torna a Oggi",
  // Read after the title of a reserved idea (name of the link: «…, prenotata»)
  reservedNameSuffix: ", prenotata",
  // The page of an idea (A15 #548, part 3)
  edit: "Modifica",
  ideaFor: "Per {name}",
  ideaForOccasion: "Per {name} · {occasion}",
  reservedBox:
    "Prenotato da {giver} il {date}, dal link. {who}: chi apre la lista legge soltanto «Già prenotato».",
  whoOne: "Lo vedi solo tu",
  whoMany: "Lo vedete solo tu e {names}",
  ideaSection: "L'idea",
  rowPrivate: "Solo per noi",
  rowPrivateHelp: "Non si vede dal link.",
  rowNote: "Nota",
  rowCost: "Costa",
  rowWhere: "Dove",
  openShop: "Apri {shop}, si apre in una nuova scheda",
  rowAdded: "Aggiunta",
  addedBy: "da {name}, il {date}",
  addedByMe: "da te, il {date}",
  addedOn: "il {date}",
  received: "Segna come ricevuto",
  remove: "Elimina l'idea",
  removeShort: "Elimina",
  removeNote:
    "Se elimini un'idea già prenotata, chi l'ha prenotata non riceve niente: avvisalo tu.",
  ideaErrorTitle: "L'idea non si è caricata",
  gone: "Questa idea non c'è più.",
  sheetEditTitle: "Modifica l'idea",
  save: "Salva",
  saved: "Modifiche salvate",
  receivedTitle: "Segnare «{title}» come ricevuto?",
  receivedText: "Sparisce dalla lista e dalla pagina condivisa.",
  receivedToast: "«{title}» è segnato come ricevuto.",
  removeTitle: "Eliminare «{title}»?",
  removeText: "Sparisce anche dalla pagina condivisa.",
  removeTextReserved:
    "Sparisce anche dalla pagina condivisa. {giver} aveva detto che la regalava.",
  removeToast: "«{title}» è stata eliminata.",
};
