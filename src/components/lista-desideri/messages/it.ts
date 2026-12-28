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
  fieldPriceSuffix: "€",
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
  // Sheet «Condividi» (A15 #548, part 4)
  sharingTitle: "Condividi la lista di {name}",
  sharingIntro:
    "Chi riceve il link la apre nel browser, senza account e senza app.",
  seenTitle: "Che cosa si vede",
  seenText: "Il nome «{name}», l'occasione «{occasion}» e le idee regalo",
  hiddenTitle: "Che cosa non si vede",
  hiddenText: "Cognome, età, scuola, taglie, chi siete voi, chi ha prenotato",
  linkTitle: "Link acceso",
  linkOn: "Chi lo ha può aprire la lista",
  linkOff: "Spento: nessuno può aprire la lista",
  linkNote:
    "Se spegni il link smette di funzionare per tutti, subito. Le prenotazioni restano.",
  copyLink: "Copia il link",
  sendLink: "Manda il link",
  mailLink: "Manda il link per mail",
  mailSubject: "La lista dei desideri di {name}",
  turnedOn: "Link acceso: chi lo ha può aprire la lista.",
  turnedOff: "Link spento.",
  linkCopied: "Link copiato.",
  onNetwork:
    "Non siamo riusciti ad accendere il link. Controlla la connessione e riprova.",
  onServer:
    "Non siamo riusciti ad accendere il link per un problema nostro. Riprova tra qualche minuto.",
  offNetwork:
    "Non siamo riusciti a spegnere il link. Controlla la connessione e riprova.",
  offServer:
    "Non siamo riusciti a spegnere il link per un problema nostro. Riprova tra qualche minuto.",
  // Sheet «Il link della lista» (no clipboard)
  copyTitle: "Il link della lista",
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
