/**
 * Base messages shared by the whole app. Keys in English, values in Italian.
 * Plain strings and plural forms only: no functions, no JSX, no data access.
 */

import type { MessageTree } from "./types";

export const it = {
  loading: "Caricamento in corso",
  close: "Chiudi",
  back: "Indietro",
  cancel: "Annulla",
  retry: "Riprova",
  // The message at the bottom (#1202): heard by a screen reader, never seen
  toast: {
    keyHint: "Ci arrivi con Alt+Z.",
  },
  // Greeting of Oggi by moment of the day (`dayMoment` in `src/lib/datetime.ts`)
  greeting: {
    mattina: "Buongiorno",
    pomeriggio: "Buon pomeriggio",
    sera: "Buona sera",
    notte: "Buona notte",
  },
  // Basic components (#503)
  edit: "Modifica",
  change: "Cambia",
  open: "Apri",
  showPassword: "Mostra la password",
  offlineLead: "Sei offline.",
  // A control that cannot work without network (#691 §4.3)
  offline: {
    needsNetwork: "Serve la rete: riprova appena torna.",
  },
  // The phrase of the brand, in one place (#507): the access pages and the
  // long splash show it on two lines
  claim: {
    first: "La casa,",
    second: "in un posto solo.",
  },
  // Splash of the installed app (#507): the line after an update
  splash: {
    version: "Aggiornata alla versione {version}",
  },
  // Product name (#502): `{app}` is the name, `{nest}` is the home. The two
  // articles of «Il tuo {nest}» change here when the final name arrives.
  brand: {
    description: "{app} — l'organizer per la tua famiglia",
    yourNest: "Il tuo {nest}",
    yourNestLower: "il tuo {nest}",
    askNest: "Chiedi a {nest}",
    nestEnergy: "Energia di {nest}",
    titleSeparator: "·",
    enter: "Entra in {app}",
    createdWith: "Lista creata con {app}",
  },
  calendariCollegati: {
    title: "Calendari collegati",
    accountPageTitle: "Account collegato",
    // Only the example of the gallery of the design system reads these two.
    directionBoth:
      "Quello che crei su {provider} arriva qui, e puoi mandare su {provider} gli impegni di {app}.",
    directionIncoming:
      "Vedi i tuoi impegni{work}, ma {app} non scrive su {provider}.",
    intro:
      "Gli impegni che hai già su Google o Outlook compaiono nel calendario di casa, senza riscriverli. Li leggiamo soltanto.",
    connected: "Collegati",
    connectedCountSuffix: " account",
    connectAnother: "Collega un altro calendario",
    accountTitle: "{provider} di {name}",
    calendars: {
      zero: "Nessun calendario",
      one: "1 calendario",
      other: "{count} calendari",
    },
    accountLine: "{calendars} · {updated}",
    accountSubtitle: "{email} · {updated}",
    backToToday: "Torna a Oggi",
    updatedNow: "aggiornato adesso",
    updatedMinutes: {
      one: "aggiornato 1 minuto fa",
      other: "aggiornato {count} minuti fa",
    },
    updatedAt: "aggiornato {when}",
    neverUpdated: "in attesa del primo aggiornamento",
    todayAt: "oggi alle {time}",
    yesterdayAt: "ieri alle {time}",
    dateAt: "il {date} alle {time}",
    sinceToday: "dalle {time}",
    sinceYesterday: "da ieri alle {time}",
    sinceDate: "dal {date} alle {time}",
    sinceTodayShort: "alle {time}",
    lateTag: "In ritardo",
    lateLine: "{provider} non risponde: riproviamo ogni 15 minuti",
    lateLineUpdated:
      "{provider} non risponde: riproviamo ogni 15 minuti · ultimo aggiornamento {when}",
    lateNote:
      "Quando un calendario è in ritardo, nel calendario di casa compare una riga che lo dice: così nessuno si fida di un'ora vecchia.",
    // The rows of Settimana and Giorno (#1113): what follows «Google di Laura».
    homeDelays: {
      listLabel: "Calendari collegati in ritardo",
      late: "è in ritardo: impegni aggiornati {when}.",
      lateNever: "è in ritardo: gli impegni non sono ancora arrivati.",
      reconnect: "non si aggiorna più: impegni aggiornati {when}.",
      reconnectNever:
        "non si aggiorna più: gli impegni non sono ancora arrivati.",
    },
    reconnectTag: "Da ricollegare",
    reconnectLine: "Accesso scaduto",
    reconnectNotice:
      "{provider} di {name} non si aggiorna più: l'accesso è scaduto {when}. Gli impegni già arrivati restano.",
    reconnectAction: "Collega di nuovo",
    othersSection: "Come li vedono gli altri",
    withTitle: "Con il titolo",
    onlyBusy: "Solo come «occupato»",
    calendarOf: "«{calendar}» di {name}",
    othersNote: "Ognuno collega i suoi e decide come farli vedere.",
    emptyTitle: "Nessun calendario collegato",
    emptyText:
      "Se hai già gli impegni di lavoro su Google o Outlook, collegali: compaiono qui e gli altri sanno quando sei occupato.",
    emptyNote: "Si può fare anche dopo. Il resto funziona lo stesso.",
    googleService: "Google Calendar",
    outlookService: "Outlook",
    googleLine: "Calendario personale",
    outlookLine: "Lavoro e calendari condivisi",
    beforeTitle: "Collega {service}",
    beforeText: "Ti portiamo sulla pagina di {company} per l'accesso.",
    beforeLabel: "Prima di andare, che cosa succede",
    beforeReadTitle: "Leggiamo titolo, orario e luogo",
    beforeReadText: "Dei calendari che scegli tu, dopo",
    beforeNotReadTitle: "Non leggiamo invitati, note e allegati",
    beforeNotReadText: "E non scriviamo niente su {service}",
    beforeBusyTitle: "Parte come «solo occupato»",
    beforeBusyText: "Gli altri non vedono i titoli finché non lo decidi tu",
    beforeUnlinkTitle: "Lo scolleghi quando vuoi",
    beforeUnlinkText: "E gli impegni spariscono da qui",
    continueTo: "Continua su {company}",
    passwordNote: "La password la scrivi solo sulla pagina di {company}.",
    calendarsSection: "Quali calendari portare qui",
    seesBusy: "Gli altri vedono solo «occupato»",
    seesTitle: "Gli altri vedono il titolo",
    seesNothing: "Gli altri non lo vedono",
    notBrought: "Non portato",
    failing: "Non si sincronizza {since}",
    bring: "Porta {calendar}",
    chooseHint: "Sotto scegli come lo vedono gli altri.",
    howSeen: "Come si vede «{calendar}»",
    segmentTitle: "Con il titolo",
    segmentBusy: "Solo «occupato»",
    readSection: "Che cosa leggiamo",
    readLabel: "Leggiamo",
    readValue: "Titolo, orario, luogo",
    notReadLabel: "Non leggiamo",
    notReadValue: "Invitati, note, allegati",
    writeLabel: "Scriviamo",
    writeValue: "Niente: è in sola lettura",
    noCalendarsTitle: "Nessun calendario in questo account",
    noCalendarsText:
      "Crealo su {provider}: comparirà qui alla prossima sincronizzazione.",
    unlink: "Scollega l'account {provider}",
    unlinkTitle: "Scollegare «{email}»?",
    unlinkAction: "Scollega",
    unlinkError:
      "Non siamo riusciti a scollegare l'account. Controlla la connessione e riprova.",
    unlinkNothing: "Su {provider} non cambia niente.",
    unlinkWithCalendars:
      "Gli impegni di {names} spariscono da {app}. Su {provider} non cambia niente.",
    saveError:
      "Non siamo riusciti a salvare. Controlla la connessione e riprova.",
    offlineText:
      "Vedi i calendari aggiornati alle {time}; per collegarli o cambiarli serve la connessione.",
    toastLinked: "collegato. Scegli quali calendari portare qui.",
    toastRelinked: "ricollegato.",
    toastAlready: "è già collegato.",
    toastUnlinked: "scollegato.",
    toastCalendarOff: "non è più sincronizzato.",
    personalAccount: "Account personale",
    workAccount: "Account di lavoro",
    denied:
      "Collegamento con <b>{provider}</b> annullato: senza il tuo permesso non possiamo leggere il calendario.",
    noPermissionOutlook:
      "Questo account Outlook non ha un calendario che possiamo leggere. Prova con un altro account o chiedi all'ufficio informatico.",
    noPermissionGoogle:
      "<b>{provider}</b> ci ha dato l'accesso all'account ma non al calendario. Riprova e lascia la spunta su «Calendario».",
    limit:
      "Hai già collegato 5 account, il massimo. Scollegane uno per aggiungerne un altro.",
    failed:
      "Non siamo riusciti a collegare <b>{provider}</b>. Controlla la connessione e riprova.",
    adminApproval:
      "Il tuo account di lavoro non permette di collegare app esterne a {name}. Chiedi a chi gestisce gli account in ufficio di approvare {app}, oppure collega un altro calendario.",
    notConfigured:
      "Per ora non è possibile collegare Google, Outlook o iCloud: il servizio non è ancora attivo su {app}. Intanto puoi aggiungere gli impegni a mano.",
    outlookUnlinked:
      "{app} non può più usare il tuo account <b>Outlook</b>. Se vuoi, togli il permesso anche dalla pagina Microsoft delle app con accesso al tuo account.",
    // iCloud (#36): used by the page when it shows the third service. `intro`
    // and `emptyText` then take the place of the two texts above.
    icloud: {
      service: "iCloud",
      line: "Calendario di iPhone e Mac",
      intro:
        "Gli impegni che hai già su Google, Outlook o iCloud compaiono nel calendario di casa, senza riscriverli. Li leggiamo soltanto.",
      emptyText:
        "Se hai già gli impegni su Google, Outlook o iCloud, collegali: compaiono qui e gli altri sanno quando sei occupato.",
      connect: "Collega iCloud",
      reconnect: "Ricollega iCloud",
      sheetText:
        "Apple non ha un accesso con un tocco: per il calendario di iPhone e Mac serve una password per app. La crei tu su Apple, solo per {app}, e la puoi cancellare quando vuoi.",
      beforeLabel: "Prima di collegare, che cosa succede",
      beforeReadTitle: "Leggiamo titolo, orario e luogo",
      beforeReadText: "Dei calendari che scegli tu, dopo",
      beforeNotReadTitle: "Non salviamo invitati, note e allegati",
      beforeNotReadText: "E non scriviamo niente su iCloud",
      // Account page of an iCloud account, in place of «Non leggiamo».
      notReadLabel: "Non salviamo",
      beforePasswordTitle: "Usiamo la password solo per il calendario",
      beforePasswordText:
        "Vale anche per mail e contatti di iCloud, ma non li apriamo. La conserviamo cifrata e non la mostriamo più.",
      beforeUnlinkTitle: "Lo scolleghi quando vuoi",
      beforeUnlinkText:
        "Cancelliamo la password e gli impegni spariscono da qui",
      stepsLabel: "Come creare la password per app",
      stepOpenTitle: "Apri account.apple.com",
      stepOpenText: "E accedi con il tuo account Apple.",
      stepCreateTitle: "Vai su «Accesso e sicurezza»",
      stepCreateText:
        "Scegli «Password specifiche per le app» e creane una. Come nome scrivi {app}.",
      stepCopyTitle: "Copia la password e incollala qui",
      stepCopyText:
        "Sono 16 lettere divise da trattini. Apple te la mostra una volta sola.",
      guide: "Leggi la guida di Apple",
      guideUrl: "https://support.apple.com/it-it/102654",
      newTab: " (si apre in una nuova scheda)",
      emailLabel: "Mail del tuo account Apple",
      emailHelp: "La stessa con cui accedi a iPhone e Mac.",
      passwordLabel: "Password per app",
      passwordHelp:
        "Non la password del tuo account Apple: quella non te la chiediamo mai.",
      emailMissing: "Scrivi la mail del tuo account Apple.",
      emailInvalid:
        "Questa mail non sembra completa: controlla la @ e il punto.",
      passwordMissing: "Incolla la password per app che hai creato su Apple.",
      passwordInvalid:
        "La password per app ha 16 lettere, come abcd-efgh-ijkl-mnop. Copiala di nuovo da Apple.",
      refused:
        "Apple non ha accettato mail e password. Controlla la mail e crea una nuova password per app: la password del tuo account Apple qui non funziona.",
      unavailable: "iCloud non risponde. Riprova tra qualche minuto.",
      networkError:
        "Non siamo riusciti a collegare iCloud. Controlla la connessione e riprova.",
      tooMany: "Troppi tentativi. Riprova dalle {time}.",
      offline: "Sei offline: per collegare iCloud serve la connessione.",
      noCalendarsHelp:
        "Sul tuo iPhone accendi Calendari in Impostazioni › il tuo nome › iCloud: comparirà qui alla prossima sincronizzazione.",
      unlinkAction: "Scollega l'account iCloud",
      unlinkText:
        "Gli impegni di iCloud spariscono da {app} e cancelliamo la password per app. Su iCloud non cambia niente.",
      unlinked: "Se vuoi, cancella anche la password per app su Apple.",
      unlinkedLink: "Apri account.apple.com",
      unlinkedUrl: "https://account.apple.com/",
    },
  },
  memberSheet: {
    accountIsAdult: "Chi usa {app} con il suo account è sempre un adulto.",
  },
  onboarding: {
    adminApproval:
      "Il tuo account di lavoro non permette di collegare app esterne a {name}. Chiedi a chi gestisce gli account in ufficio di approvare {app}, oppure collega un altro calendario.",
    createFailedNetwork:
      "Non siamo riusciti a creare il tuo {nest}. Controlla la connessione e riprova.",
    createFailedServer:
      "Non siamo riusciti a creare il tuo {nest} per un problema nostro. Riprova tra qualche minuto.",
    // First start in four steps, waiting and «Pronto» (A21 #554)
    back: "Indietro",
    next: "Continua",
    retry: "Riprova",
    stepLabel: "Passo {current} di {total}",
    greeting: "Ciao {name}",
    greetingNoName: "Ciao",
    // Names written in a new Nest from the name of the account (#12 §4)
    names: {
      memberFallback: "Io",
      nestSurname: "Casa {surname}",
      nestFirstName: "Casa di {name}",
      nestFallback: "Casa mia",
    },
    loadError: "Controlla la connessione e riprova.",
    living: {
      title: "Chi vive con te?",
      note: "Scegli una risposta per continuare: potrai cambiarla dalle impostazioni.",
      solo: {
        title: "Per conto mio",
        line: "Per organizzare le tue giornate",
      },
      coppia: { title: "In coppia", line: "Voi due, sotto lo stesso tetto" },
      famiglia: {
        title: "In famiglia, con figli",
        line: "Con i profili dei figli, la scuola e la lista dei desideri",
      },
      coinquilini: {
        title: "Con coinquilini",
        line: "Spesa e cose da fare in comune",
      },
    },
    people: {
      title: "Chi c'è nel tuo {nest}?",
      familyAbove: "La tua famiglia",
      homeAbove: "La tua casa",
      intro:
        "{nest} è la tua casa su {app}: le persone e gli animali che vivono con te, fino a 10.",
      listName: "Persone del {nest}",
      you: "Tu",
      adultInvite: "Adulto · riceverà un invito",
      adult: "Adulto",
      child: "Figlio o figlia",
      pet: "Animale",
      dog: "Cane",
      cat: "Gatto",
      add: "Aggiungi",
      addLine: "una persona o un animale",
      addFull: "Aggiungi una persona o un animale",
      change: "Cambia",
      // Announced only to screen readers
      saved: "Modifiche salvate.",
      added: "{name} è nel {nest}.",
    },
    calendar: {
      title: "Porta qui il tuo calendario",
      above: "Le tue giornate",
      listName: "Calendari da collegare",
      google: "Google Calendar",
      googleLine: "Calendario personale",
      outlook: "Outlook",
      outlookLine: "Lavoro e calendari condivisi",
      /** Short name of the service, for the notices */
      providerNames: { google: "Google", outlook: "Outlook" },
      busyTitle: "Gli altri vedono solo che sei occupato",
      busyText: "Mai il titolo né il luogo degli impegni che arrivano da qui.",
      laterTitle: "Scegli dopo cosa tenere",
      laterText: "Da Impostazioni › Calendari collegati.",
      events: {
        zero: "Nessun impegno nelle prossime quattro settimane",
        one: "{count} impegno nelle prossime quattro settimane",
        other: "{count} impegni nelle prossime quattro settimane",
      },
      failed:
        "Non siamo riusciti a collegare {name}. Riprova o salta questo passo.",
      noPermission:
        "{name} ci ha dato l'accesso all'account ma non al calendario. Riprova e lascia la spunta su «Calendario».",
      notConfigured:
        "Per ora non è possibile collegare Google, Outlook o iCloud. Premi «Continua senza calendario»: potrai collegarlo più avanti da Calendari collegati.",
      offline:
        "Sei offline: per collegare un calendario serve la connessione. Puoi saltare questo passo e farlo dopo.",
      without: "Continua senza calendario",
      later: "Più tardi",
    },
    invite: {
      above: "Ultimo passo",
      title: "Invita {name}",
      text: "Appena entra, {name} vede il calendario e la spesa di casa.",
      validity: "Il link vale 7 giorni.",
      send: "Manda il link a {name}",
      sendShort: "Manda il link",
      sendAgain: "Manda di nuovo il link",
      later: "Lo faccio dopo",
      copy: "Copia il link",
      others: "Puoi invitare altre persone dopo, da «Il tuo {nest}».",
      messageLabel: "Il tuo messaggio",
      messageDefault:
        "Ho messo qui il calendario e la spesa di casa. Entra anche tu:",
      linkSign: "link dell'invito",
      messageNote:
        "Puoi cambiare le parole. Il link lo aggiungiamo noi, in fondo.",
      messageFull: "Hai scritto il massimo: 280 caratteri.",
      share: "Condividi",
      failedNetwork:
        "Non riusciamo a preparare l'invito per {name}. Controlla la connessione e riprova.",
      failedServer:
        "Non riusciamo a preparare l'invito per {name} per un problema nostro. Riprova tra qualche minuto.",
      copyFailed: "Non siamo riusciti a copiare il link. Riprova.",
      copied: "Link copiato. Mandalo a {name} dove preferisci.",
    },
    ready: {
      waiting: "Stiamo preparando la casa",
      pageTitle: "La casa è pronta",
      title: "{nest_name} è pronta.",
      titleNoSurname: "La tua casa è pronta.",
      imported: {
        one: "{count} impegno arrivato da {sources}",
        other: "{count} impegni arrivati da {sources}",
      },
      sourcesJoin: "{first} e {last}",
      inviteOne: "Invito mandato a {name}",
      inviteTwo: "Inviti mandati a {first} e {second}",
      inviteMany: "Inviti mandati a {count} persone",
      tip: "Prova a scrivere «spesa: latte e pane»",
      go: "Vai a Oggi",
      open: "Apri Oggi",
    },
    scene: {
      livingTitle: "Prima di tutto, la casa.",
      livingText:
        "Quattro passi, due minuti. Tutto si cambia dopo, dalle impostazioni.",
      peopleTitle: "{nest_name} prende forma.",
      peopleTitleNoSurname: "La tua casa prende forma.",
      peopleText:
        "Un colore e un'iniziale per ognuno: si riconoscono in ogni pagina.",
      calendarTitle: "Gli impegni che hai già.",
      calendarText: "Li vedi accanto a quelli di casa, senza ricopiarli.",
      inviteTitle: "Non da soli.",
      inviteText: "La casa funziona quando la vedono tutti gli adulti.",
      readyTitle: "Benvenuti a casa.",
      readyText: "Da adesso, la giornata di tutti in un colpo d'occhio.",
    },
  },
  profilo: {
    signOutTitle: "Uscire da {app}?",
  },
  // «Invito ricevuto» (A22 #555). `{name}` is who invited, `{house}` the Nest,
  // `{color}` a colour with its article («la menta»), `{nest}` the product word.
  invito: {
    welcomeTitle: "Invito",
    // The two lines of the phone title and of the phrase of the scene
    awaits: "{name} ti aspetta",
    awaitsUnknown: "Ti aspettano",
    inHouse: "in {house}",
    // Phrase of the scene on the left half of a computer
    inHouseSentence: "in {house}.",
    sceneLine: "Calendario, spesa e cose da fare di tutti: nello stesso posto.",
    enterHouse: "Entra in {house}",
    keptSeat:
      "{name} ti ha tenuto un posto. Scegli come entrare: ci vuole un minuto.",
    keptSeatUnknown:
      "Ti hanno tenuto un posto. Scegli come entrare: ci vuole un minuto.",
    messageFrom: "Messaggio di {name}:",
    enterWithMail: "Entra con la mail",
    enterWith: "Entra con {provider}",
    validDays: "Invito valido ancora {days} giorni.",
    validTomorrow: "Invito valido fino a domani alle {time}.",
    validToday: "Invito valido fino a oggi alle {time}.",
    stayInBrowser: "Non serve scaricare niente: puoi restare nel browser.",
    openOnPhone: "Preferisci il telefono? Apri lo stesso link da lì.",
    otherNest: {
      eyebrow: "Invito",
      title: "Sei già in un altro {nest}.",
      text: "Con un account per ora si sta in un solo {nest}. Il {nest} in cui sei resta com'è.",
      action: "Vai a Oggi",
    },
    color: {
      title: "Scegli il tuo colore",
      group: "Il tuo colore",
      picked: "{name} ha scelto per te {color}: puoi tenerlo o cambiarlo.",
      pickedFeminine:
        "{name} ha scelto per te {color}: puoi tenerla o cambiarla.",
      pickedUnknown: "È stato scelto per te {color}: puoi tenerlo o cambiarlo.",
      pickedUnknownFeminine:
        "È stata scelta per te {color}: puoi tenerla o cambiarla.",
      alreadyTaken:
        "{color} che ti avevano dato ora è di qualcun altro: scegline un altro.",
      hint: "I colori spenti sono già di qualcun altro.",
      required: "Scegli un colore per continuare.",
      justTaken: "{name} ha appena preso {color}. Scegli un altro colore.",
      justTakenUnknown:
        "Qualcuno ha appena preso questo colore. Scegline un altro.",
      network:
        "Non siamo riusciti ad andare avanti. Controlla la connessione e riprova.",
      server:
        "Non siamo riusciti ad andare avanti per un problema nostro. Riprova tra qualche minuto.",
      next: "Continua",
    },
  },
  accesso: {
    confirmLead: "Tocca il bottone per confermare la mail ed entrare in {app}.",
    termsSoon:
      "Qui leggerai le regole per usare {app}. Stiamo preparando questa pagina.",
    privacySoon:
      "Qui leggerai quali dati raccoglie {app}, perché e come li proteggiamo. Stiamo preparando questa pagina.",
    // Pieces of the access pages shared by A20-A23 (#888, specification 553 §9).
    legalRules: "Le regole del servizio sono nei ",
    legalTerms: "Termini d'uso",
    legalData: "Come trattiamo i tuoi dati è scritto nell'",
    legalPrivacy: "Informativa sulla privacy",
    consentsLegend: "Consensi",
    consentTerms:
      "Ho letto l'informativa sulla privacy e accetto i termini d'uso",
    consentPrivacyLink: "Informativa",
    consentTermsLink: "Termini",
    consentAdult: "Ho almeno 18 anni",
    consentAdultNote:
      "Gli account sono per gli adulti. I figli li aggiungi tu, senza account.",
    consentNews: "Mandatemi le novità dell'app per mail",
    consentNewsNote:
      "Facoltativo. Al massimo una al mese. Puoi smettere quando vuoi.",
    sharedDevice: "Questo telefono non è solo mio",
    sharedDeviceNote:
      "Non resti dentro a lungo: ti chiediamo di nuovo la password più spesso.",
    resendReady: "Puoi chiederla di nuovo.",
    resendTitle: "Manda di nuovo la mail",
    resendWait: "Puoi chiederla tra {seconds} secondi",
    resendWaitOne: "Puoi chiederla tra 1 secondo",
  },
  // Access pages (A20 #553): `/accesso`, «Crea il tuo account», the consents,
  // the password pages and the pages of the mail links. `{mail}` is the address
  // typed by the person, `<b>` = bold.
  accessoA20: {
    // Document titles
    titleSignUp: "Crea il tuo account",
    titleConsents: "Consensi",
    titleForgot: "Password dimenticata",
    titleNewPassword: "Nuova password",
    // Fields
    mail: "La tua mail",
    password: "Password",
    newPassword: "Nuova password",
    name: "Il tuo nome",
    passwordHint: "Almeno 8 caratteri",
    // Field errors
    mailEmptySignIn: "Scrivi la tua mail per entrare.",
    mailEmptySignUp: "Scrivi la tua mail per registrarti.",
    mailEmptyLink: "Scrivi la tua mail per ricevere il link.",
    mailInvalid: "Controlla la mail: dovrebbe essere come nome@esempio.it.",
    passwordEmptySignIn: "Scrivi la password per entrare.",
    passwordEmptySignUp: "Scegli una password per registrarti.",
    passwordEmptyNew: "Scrivi la nuova password.",
    passwordEmptyChoose: "Scrivi la password.",
    passwordShort: "Troppo corta: servono almeno 8 caratteri.",
    passwordLong: "La password è troppo lunga: al massimo 72 caratteri.",
    passwordWeak:
      "Questa password è troppo facile da indovinare: scegline una più lunga.",
    passwordSame: "È la password che usavi già: scegline una diversa.",
    nameEmpty: "Scrivi il tuo nome.",
    // Sign-in
    enterTitle: "Entra",
    enterLead: "Con la mail e la password, oppure con Apple o Google.",
    enter: "Entra",
    entering: "Accesso in corso",
    forgot: "Password dimenticata?",
    or: "oppure",
    continueWith: "Continua con {provider}",
    signingWith: "Accesso con {provider} in corso",
    firstTime: "Prima volta qui?",
    createAccount: "Crea un account",
    invited: "Hai ricevuto un invito?",
    openInvite: "Apri il link che ti hanno mandato",
    noAccount: "Non hai un account?",
    createOne: "Creane uno",
    credentials:
      "Mail o password non corrispondono. Riprova, oppure scegli una password nuova.",
    tooMany: "Troppi tentativi di fila. Aspetta qualche minuto e riprova.",
    signInFailed:
      "Non siamo riusciti a farti entrare. Controlla la connessione e riprova.",
    accountDeleted: "Il tuo account è stato eliminato.",
    // Crea il tuo account
    signUpTitle: "Crea il tuo account",
    signUpLead:
      "Ti mandiamo una mail per confermare l'indirizzo. Poi prepari la casa in quattro passi.",
    signUp: "Crea account",
    signingUp: "Creazione dell'account in corso",
    signUpBlocked: "Per continuare servono le prime due spunte.",
    signUpFailed:
      "Non siamo riusciti a creare l'account. Controlla la connessione e riprova.",
    toAccess: "Torna all'accesso",
    // Conferma la tua mail / Guarda la posta
    confirmTitle: "Conferma la tua mail",
    confirmText:
      "Ti abbiamo scritto a <b>{mail}</b>. Apri il link che trovi nella mail: torni qui e prepari la casa.",
    changeAddress: "Cambia indirizzo",
    spam: "Non la trovi? Guarda nella posta indesiderata.",
    resent: "Mail rimandata: usa quella più recente.",
    resendFailed:
      "Non siamo riusciti a mandare la mail. Controlla la connessione e riprova.",
    resending: "Invio della mail in corso",
    checkTitle: "Guarda la posta",
    checkText:
      "Se c'è un account con <b>{mail}</b>, ti abbiamo mandato il link per scegliere una nuova password.",
    linkResent: "Nuovo link mandato: usa quello più recente.",
    // Password dimenticata
    forgotTitle: "Hai dimenticato la password?",
    forgotLead:
      "Scrivi la mail del tuo account: ti mandiamo un link per sceglierne una nuova.",
    sendLink: "Mandami il link",
    sendingLink: "Invio del link in corso",
    linkFailed:
      "Non siamo riusciti a mandare il link. Controlla la connessione e riprova.",
    // Nuova password
    newTitle: "Scegli una nuova password",
    newLead: "Vale da subito, su tutti i tuoi dispositivi.",
    chooseTitle: "Scegli la tua password",
    chooseLead: "Può essere quella che hai scritto creando l'account.",
    savePassword: "Salva la password",
    saving: "Salvataggio in corso",
    saveFailed:
      "Non siamo riusciti a salvare la password. Controlla la connessione e riprova.",
    passwordSaved: "Nuova password salvata. Sei dentro come",
    // Consensi mancanti
    consentsTitle: "Ancora un passo",
    consentsLead:
      "Prima di entrare ci servono le prime due spunte. La terza è facoltativa.",
    continue: "Continua",
    signOut: "Esci",
    signingOut: "Uscita in corso",
    cleanupNote:
      "Se esci senza continuare, cancelliamo entro 7 giorni l'account e i dati ricevuti da Apple o Google.",
    versionChanged:
      "Le condizioni sono appena cambiate: leggile e conferma di nuovo.",
    consentsFailed:
      "Non siamo riusciti a salvare. Controlla la connessione e riprova.",
    // Scene of the computer (the second and third phrase)
    almostTitle: "Quasi fatto.",
    almostLead: "Scegline una che non usi altrove.",
    // Page of the link of the mail (confirmation and new password)
    titleConfirmLink: "Conferma dell'indirizzo",
    linkTitle: "Conferma il tuo indirizzo",
    linkButton: "Conferma l'indirizzo",
    linkBusy: "Conferma in corso",
    linkOther:
      "Se confermi, esci da questo account ed entri con quello della mail.",
    recoveryTitle: "Hai chiesto una nuova password",
    recoveryLead: "Tocca il bottone per sceglierla.",
    recoveryButton: "Scegli una nuova password",
    recoveryBusy: "Apertura in corso",
    recoveryOther:
      "Se continui, esci da questo account e scegli la password di quello della mail.",
    signedInAs: "In questo browser sei dentro con <b>{mail}</b>.",
    stayHere: "Resta con questo account",
    // Mail confermata, and the line of the account
    confirmedTitle: "Mail confermata",
    confirmedFailed:
      "Non riusciamo a caricare la pagina. Controlla la connessione e riprova.",
    forAccount: "Per l'account <b>{mail}</b>.",
    notYou: "Non sei tu? Esci",
    // «Password dimenticata», reached by a session that needs a link of the mail
    linkNeeded: "Per continuare serve un link ricevuto per mail: chiedilo qui.",
  },
  // System pages (A23 #556, shared part #868): 404, error, maintenance and the
  // expired link. `{app}` is the product name, `{ora}` an hour, `{nome}` the
  // person who invited, `{durata}` how long a link lasts.
  systemPages: {
    notFound: {
      eyebrow: "Pagina non trovata",
      title: "Qui non c'è niente",
      text: "L'indirizzo è sbagliato, oppure la pagina è stata spostata. Le tue cose sono al loro posto.",
      action: "Torna a Oggi",
      browserTitle: "Pagina non trovata",
    },
    error: {
      eyebrow: "Errore",
      title: "Qualcosa non ha funzionato",
      text: "È un problema nostro, non tuo. Riprova tra un momento.",
      action: "Riprova",
      browserTitle: "Errore",
    },
    maintenance: {
      eyebrow: "Lavori in corso",
      title: "Torniamo tra poco",
      text: "Stiamo aggiornando {app}.",
      untilToday: "Dovrebbe bastare fino alle {ora}.",
      untilTomorrow: "Dovrebbe bastare fino a domani alle {ora}.",
      browserTitle: "Lavori in corso",
    },
    expired: {
      invite: {
        eyebrow: "Invito scaduto",
        title: "Questo invito non vale più",
        text: "Gli inviti valgono 7 giorni e per una persona sola. Chiedine uno nuovo: avvisiamo {nome}, che te lo manda con un tocco.",
        textNoName: "Gli inviti valgono 7 giorni e per una persona sola.",
        textDesktop:
          "Gli inviti valgono 7 giorni e per una persona sola. Chiedine uno nuovo: avvisiamo {nome}, che te lo manda con un clic.",
        action: "Chiedi un link nuovo",
        secondary: "Ho già un account: entra",
        // Already signed in and without a Nest: no sign-in to go back to.
        secondarySignedIn: "Crea il tuo {nest}",
        browserTitle: "Invito scaduto",
        sentStatus: "Richiesta mandata: abbiamo avvisato {nome}.",
      },
      password: {
        eyebrow: "Link scaduto",
        title: "Questo link non vale più",
        text: "Il link per la password vale {durata} e si usa una volta sola. Te ne mandiamo subito uno nuovo, allo stesso indirizzo.",
        action: "Mandami un link nuovo",
        secondary: "Torna all'accesso",
        browserTitle: "Link scaduto",
      },
      confirm: {
        eyebrow: "Link scaduto",
        title: "Questo link non vale più",
        text: "Il link per confermare l'indirizzo vale {durata} e si usa una volta sola. Te ne mandiamo subito uno nuovo, allo stesso indirizzo.",
        action: "Mandami un link nuovo",
        secondary: "Torna all'accesso",
        browserTitle: "Link scaduto",
      },
      sent: "Richiesta mandata",
      sentStatus:
        "Richiesta mandata. Se l'indirizzo è giusto, il link nuovo arriva tra poco.",
      failed:
        "Non siamo riusciti a mandare la richiesta. Controlla la connessione e riprova.",
      tooMany: "Hai già chiesto un link nuovo da poco. Riprova tra un minuto.",
      // The browser does not remember the address: the texts of before (#556 §4.3).
      noAddress: {
        password: {
          text: "Il link per scegliere una nuova password vale {durata}, si usa una volta sola e funziona solo nel browser in cui l'hai chiesto. Chiedine uno nuovo e aprilo qui.",
          action: "Mandami un nuovo link",
        },
        confirm: {
          text: "I link nelle nostre mail valgono {durata}, si usano una volta sola e funzionano solo nel browser in cui li hai chiesti. Entra con mail e password: se l'indirizzo non è ancora confermato, potrai farti mandare una nuova mail da aprire qui.",
          action: "Entra con la password",
        },
      },
      // The left half from 900 px (boards 06 and 12): the phrases of A20.
      scene: {
        accessLead:
          "Calendario, spesa e cose da fare di tutti: nello stesso posto, per chi vive sotto lo stesso tetto.",
        lostTitle: "Succede.",
        lostLead:
          "Un link per mail, una password nuova, e sei di nuovo dentro.",
      },
    },
    // How long a link lasts, for `{durata}` (see `src/lib/auth/link-lifetime.ts`)
    lifetime: {
      minutes: {
        one: "un minuto",
        other: "{count} minuti",
      },
      hours: {
        one: "un'ora",
        other: "{count} ore",
      },
    },
  },
  fornitoreFinto: {
    request:
      "{app} chiede di leggere i tuoi calendari e di scrivere i loro impegni.",
  },
  // The Notifiche page (A10, #543; `<b>` = bold).
  notifiche: {
    // Summary «Da stamattina, in casa»
    summaryTitle: "Da stamattina, in casa",
    summaryUpdated: "{day}, aggiornato alle {time}",
    eventMoved: "Un impegno spostato: {title} alle {time}",
    eventsMoved: {
      one: "{count} impegno spostato",
      other: "{count} impegni spostati",
    },
    shoppingMore: {
      one: "{count} cosa in più nella spesa",
      other: "{count} cose in più nella spesa",
    },
    doneByMember: {
      one: "{count} cosa fatta da {name}",
      other: "{count} cose fatte da {name}",
    },
    occasionInDays: "Tra {days} giorni: {what}",
    occasionTomorrow: "Domani: {what}",
    occasionTodayLine: "Oggi: {what}",
    occasionBirthday: "compleanno di {who}",
    occasionAnniversary: "anniversario di {who}",
    occasionNameDay: "onomastico di {who}",
    summaryError:
      "Non riusciamo a caricare il riepilogo di oggi. Controlla la connessione e riprova.",
    // «Tocca a te»
    yourTurnTitle: "Tocca a te",
    yourTurnCount: {
      one: "Tocca a te, {count} cosa",
      other: "Tocca a te, {count} cose",
    },
    turnAnyoneAt: "Alle {time}, chi è libero",
    turnYoursAt: "Alle {time}, tocca a te",
    turnAnyoneToday: "Oggi, chi è libero",
    turnYoursToday: "Oggi, tocca a te",
    dueToday: "Scade oggi",
    dueTomorrow: "Scade domani",
    dueInDays: "Scade tra {days} giorni",
    dueYesterday: "Scaduto ieri",
    dueDaysAgo: "Scaduto da {days} giorni",
    expired: "Scaduta",
    assignedBy: "Da {name}",
    assignedByDue: "Da {name}, {when}",
    dueWithin: "entro {day}",
    // Days inside a sentence
    dayToday: "oggi",
    dayTomorrow: "domani",
    dayYesterday: "ieri",
    eventAt: "{day} alle {time}",
    eventAtPlace: "{day} alle {time}, {place}",
    rideEscortTitle: "Portare: {title}",
    ridePickupTitle: "Riprendere: {title}",
    rideRequestEscortTitle: "{name} ti chiede di portare: {title}",
    rideRequestPickupTitle: "{name} ti chiede di riprendere: {title}",
    birthdayTitle: "Compleanno di {name}",
    birthdayIn: "Compie {age} tra {days} giorni, {day}",
    birthdayTomorrowLine: "Compie {age} domani",
    birthdayTodayLine: "Compie {age} oggi",
    today: "Oggi",
    tomorrow: "Domani",
    doIt: "La faccio io",
    deadlineDone: "Fatta",
    moveDate: "Sposta la data",
    todoDone: "Fatto",
    open: "Apri",
    openEvent: "Vedi l'impegno",
    prepareList: "Prepara la lista",
    later: "Dopo",
    snoozed: "Te lo ricordiamo tra una settimana.",
    snoozeGone: "Questo avviso non si può più rimandare.",
    snoozeNetwork:
      "Non siamo riusciti a rimandare l'avviso. Controlla la connessione e riprova.",
    snoozeServer:
      "Non siamo riusciti a rimandare l'avviso per un problema nostro. Riprova tra qualche minuto.",
    // Confirmations and errors of the actions
    toastRecurring: "Fatta per oggi:",
    toastDeadline: "Fatta:",
    toastTodo: "Fatto:",
    alreadyRecurring: "era già fatta per oggi.",
    alreadyDeadline: "era già fatta.",
    alreadyTodo: "era già fatto.",
    failFeminineNetwork:
      "Non siamo riusciti a segnare come fatta «{title}». Controlla la connessione e riprova.",
    failFeminineServer:
      "Non siamo riusciti a segnare come fatta «{title}» per un problema nostro. Riprova tra qualche minuto.",
    failMasculineNetwork:
      "Non siamo riusciti a segnare come fatto «{title}». Controlla la connessione e riprova.",
    failMasculineServer:
      "Non siamo riusciti a segnare come fatto «{title}» per un problema nostro. Riprova tra qualche minuto.",
    goneDeadline:
      "Questa scadenza non c'è più. Forse l'ha eliminata chi l'aveva creata.",
    goneRecurring:
      "Questa cosa di ogni giorno non c'è più. Forse l'ha eliminata chi l'aveva creata.",
    goneTodo:
      "Questa cosa da fare non c'è più. Forse l'ha eliminata chi l'aveva creata.",
    undoNetwork:
      "Non siamo riusciti a salvare. Controlla la connessione e riprova.",
    undoServer:
      "Non siamo riusciti a salvare per un problema nostro. Riprova tra qualche minuto.",
    // «In casa»
    homeTitle: "In casa",
    homeUnread: {
      one: "{count} da leggere",
      other: "{count} da leggere",
    },
    homeUnreadName: "In casa, {unread}",
    unreadPrefix: "Da leggere. ",
    yesterdayAt: "Ieri, {time}",
    dayAt: "{day}, {time}",
    memberJoined:
      "<b>{name}</b> ha accettato l'invito: ora avete lo stesso calendario e le stesse liste.",
    invitationLinkRequested:
      "<b>{name}</b> chiede un link nuovo: il suo invito è scaduto.",
    eventMovedRow:
      "<b>{name}</b> ha spostato <b>{title}</b>: ora è {day} alle {time}.",
    shoppingAdded: {
      one: "<b>{name}</b> ha aggiunto {count} cosa alla spesa.",
      other: "<b>{name}</b> ha aggiunto {count} cose alla spesa.",
    },
    giftTaken: "<b>{giver}</b> regala <b>{item}</b> a {child}.",
    freeTogether: "{day} {names} siete <b>liberi insieme</b> dalle {time}.",
    you: "tu",
    overlapMine:
      "{day}, alla stessa ora: <b>{first}</b> e <b>{second}</b>. Sei in due posti insieme.",
    overlapOther:
      "{day}, alla stessa ora: <b>{first}</b> e <b>{second}</b>. Riguarda {name}.",
    childBirthdayFuture: "<b>{name}</b> compie {age} {when}.",
    childBirthdayPast: "<b>{name}</b> ha compiuto {age} {when}.",
    birthdayTodayRow: "Oggi <b>{name}</b> compie {age}.",
    occasionFuture: "{what} <b>{who}</b> è {when}.",
    occasionPast: "{what} <b>{who}</b> era {when}.",
    occasionTodayRow: "Oggi è {what} <b>{who}</b>.",
    occasionOtherFuture: "<b>{who}</b> è {when}.",
    occasionOtherPast: "<b>{who}</b> era {when}.",
    occasionOtherTodayRow: "Oggi è <b>{who}</b>.",
    // The word before «di» of each kind: «Il compleanno di», «L'anniversario di».
    rowBirthday: "Il compleanno di",
    rowAnniversary: "L'anniversario di",
    rowNameDay: "L'onomastico di",
    rowTodayBirthday: "il compleanno di",
    rowTodayAnniversary: "l'anniversario di",
    rowTodayNameDay: "l'onomastico di",
    yearsTogether: {
      one: "{count} anno insieme.",
      other: "{count} anni insieme.",
    },
    age: { one: "{count} anno", other: "{count} anni" },
    // Empty page, offline, foot of the computer
    emptyTitle: "Niente di nuovo",
    emptyText:
      "Qui arrivano gli avvisi degli impegni, le scadenze e quello che gli altri cambiano in casa.",
    offline: "Vedi le notifiche arrivate fino alle {time}.",
    markAll: "Segna tutte come lette",
    markAllDone: "Tutte le notifiche sono segnate come lette.",
    markAllNetwork:
      "Non siamo riusciti a segnare le notifiche come lette. Controlla la connessione e riprova.",
    markAllServer:
      "Non siamo riusciti a segnare le notifiche come lette per un problema nostro. Riprova tra qualche minuto.",
    errorExit: "Torna a Oggi",
  },
  memberColors: {
    pomodoro: "Corallo",
    glicine: "Glicine",
    salvia: "Menta",
    cobalto: "Blu",
    zafferano: "Ambra",
    lampone: "Sabbia",
    ceruleo: "Azzurro",
    peonia: "Rosa",
    basilico: "Ardesia",
    cannella: "Cannella",
  },
  // Grammatical gender of each colour name above, "m" or "f" (#598): the
  // invitation texts agree article and participle with it.
  memberColorGenders: {
    pomodoro: "m",
    glicine: "m",
    salvia: "f",
    cobalto: "m",
    zafferano: "f",
    lampone: "f",
    ceruleo: "m",
    peonia: "m", // «il rosa», come nella tavola 02 (#618)
    basilico: "f",
    cannella: "f",
  },
  // Choices and people components (F4b, #504). A group of its own, to keep
  // away from the open notification work that also edits this file.
  choicesPeople: {
    chooseOne: "Scegli una risposta.",
    add: "Aggiungi",
    touched: "Hai toccato: {name}",
    more: "+{count}",
    days: "Giorni",
    weekdays: {
      mon: { short: "Lun", full: "lunedì" },
      tue: { short: "Mar", full: "martedì" },
      wed: { short: "Mer", full: "mercoledì" },
      thu: { short: "Gio", full: "giovedì" },
      fri: { short: "Ven", full: "venerdì" },
      sat: { short: "Sab", full: "sabato" },
      sun: { short: "Dom", full: "domenica" },
    },
  },
  // Sheet «Aggiungi una persona o un animale» (`AddMemberSheet`, #618). The
  // texts shared with `MemberSheet` (name, date, colour, errors) are in
  // `src/lib/member-texts.ts`.
  addMember: {
    title: "Aggiungi una persona o un animale",
    save: "Aggiungi",
    speciesLabel: "Che animale è",
    species: {
      dog: "Cane",
      cat: "Gatto",
      other: "Un altro animale",
    },
  },
  // Casa 2.0 (#813): the entries of Casa on the computer. The line under each
  // title is written by the page that knows the numbers.
  casaFrame: {
    navLabel: "Sezioni di Casa",
    spesa: "Spesa",
    daFare: "Da fare",
    scadenze: "Scadenze",
    liste: "Liste da riusare",
    // No connection in Casa: the lead replaces «Sei offline.»
    offlineLead: "Sei senza rete.",
    offline:
      "Puoi continuare a spuntare e ad aggiungere: parte tutto appena torna la connessione.",
    // End of the line under a row that has not left yet, and the same text
    // alone (capital letter) when the line is empty
    pending: "in attesa di connessione",
    pendingAlone: "In attesa di connessione",
  },
  // The frame: navigation, bars, shortcuts (F5, #506). Keys of the shortcuts
  // are the letters themselves: they follow the language.
  shell: {
    skipToContent: "Vai al contenuto",
    mainNav: "Navigazione principale",
    homeNav: "Di casa",
    today: "Oggi",
    calendar: "Calendario",
    home: "Casa",
    spaces: "Spazi",
    spacesNews: "Spazi, ci sono novità",
    groupHome: "Di casa",
    shopping: "Spesa",
    recipes: "Ricette",
    animals: "Animali",
    yourNestHint: "Persone, piano, impostazioni",
    profileName: "{name}, Il tuo {nest}",
    search: "Cerca",
    notifications: "Notifiche",
    notificationsNew: {
      one: "Notifiche, {count} nuova",
      other: "Notifiche, {count} nuove",
    },
    newEvent: "Nuovo impegno",
    back: "Indietro",
    lensMe: "Lente: Io",
    lensNest: "Lente: {nest}",
    notificationSettings: "Impostazioni delle notifiche",
    profileTitle: "Il tuo profilo",
    settingsTitle: "Impostazioni",
    linkedCalendarsTitle: "Calendari collegati",
    membersTitle: "Chi c’è",
    wishlistsTitle: "Liste dei desideri",
    close: "Chiudi",
    // Keyboard shortcuts (§8)
    shortcutsTitle: "Scorciatoie da tastiera",
    shortcutsToggle: "Scorciatoie a una lettera",
    keyToday: "O",
    keyCalendar: "C",
    keyHome: "A",
    keySpaces: "S",
    keyNew: "N",
    keySearch: "/",
    keyAsk: "K",
    keyHelp: "?",
    keyEscape: "Esc",
    // Handled by `ToastProvider`, also with the one-letter shortcuts off
    keyToast: "Alt+Z",
    goToast: "Vai al messaggio in basso",
    goToday: "Vai a Oggi",
    goCalendar: "Vai a Calendario",
    goHome: "Vai a Casa",
    goSpaces: "Vai a Spazi",
    pressNew: "Nuovo impegno",
    openSearch: "Cerca",
    openAsk: "Chiedi a {nest}",
    showShortcuts: "Mostra questo elenco",
    closeLayer: "Chiudi quello che è aperto",
    // Example of the panel in the gallery
    panelClose: "Chiudi",
  },
  // Novità (B5 #564): the sheet of the first opening and the page.
  news: {
    title: "Novità",
    tag: { one: "{count} nuova", other: "{count} nuove" },
    monthNew: "{month} · nuova",
    tryNow: "Prova adesso",
    suggest: "Suggerisci una funzione",
    suggestText: "Le novità nascono anche dalle vostre proposte",
    emptyTitle: "Ancora nessuna novità",
    emptyText:
      "Qui trovi che cosa cambia nell'app, una volta al mese circa: una riga e il modo di provarlo. Niente pubblicità.",
    offline:
      "Non riusciamo a leggere le novità. Vedi quelle già scaricate; l'app funziona come sempre.",
    retry: "Riprova",
    sheetTitle: "Che cosa c'è di nuovo",
    sheetAll: "Tutte le novità",
    sheetGotIt: "Ho capito",
    thanks: "Grazie a {name}, che ha proposto {topic}.",
    // Thanks of a release on the page (B5 #564, #801)
    creditNamed: "Proposta da {name}. Grazie.",
    creditFamily: "Proposta da una famiglia. Grazie.",
  },
  // Proposte (B6 #565, #795): the vote, the steps of «A che punto è» and the
  // answers to a feature in preview. Only the shared pieces; the texts of the
  // page come with the page.
  proposals: {
    // «214 voti. Vota «{title}»»: starts with the number that is seen
    voteOne: "{count} voto. Vota «{title}»",
    voteOther: "{count} voti. Vota «{title}»",
    // Read after the label of a step not reached yet, not shown
    stepNotYet: ", non ancora",
    // Under the label of a step: the day and, if there is, the note
    stepDateNote: "{date} · «{note}»",
    previewNotice:
      "Anteprima. «{name}» è in prova da voi fino al {date}. Può cambiare.",
    previewGroup: "Com'è andata la prova",
    previewOk: "Va bene così",
    previewProblem: "C'è un problema",
    previewFailedNetwork:
      "Non siamo riusciti a salvare la risposta. Controlla la connessione e riprova.",
    previewFailedServer:
      "Non siamo riusciti a salvare la risposta per un problema nostro. Riprova tra qualche minuto.",
  },
  // The sentence of who takes someone to an event and who picks them up
  // (#537, §2.4): one place, used by the lists of the calendar. `One` is for
  // one person («la porta»), `Many` for more («li porta»); `Me` when the
  // reader is the one; `Past` when the leg is already done.
  calendarTrip: {
    escortOne: "la porta {name}",
    escortMany: "li porta {name}",
    escortMeOne: "la porti tu",
    escortMeMany: "li porti tu",
    escortPastOne: "l'ha portata {name}",
    escortPastMany: "li ha portati {name}",
    escortPastMeOne: "l'hai portata tu",
    escortPastMeMany: "li hai portati tu",
    pickupOne: "la riprende {name}",
    pickupMany: "li riprende {name}",
    pickupMeOne: "la riprendi tu",
    pickupMeMany: "li riprendi tu",
    pickupPastOne: "l'ha ripresa {name}",
    pickupPastMany: "li ha ripresi {name}",
    pickupPastMeOne: "l'hai ripresa tu",
    pickupPastMeMany: "li hai ripresi tu",
    escortUndecidedOne: "chi la porta è da decidere",
    escortUndecidedMany: "chi li porta è da decidere",
    pickupUndecidedOne: "chi la riprende è da decidere",
    pickupUndecidedMany: "chi li riprende è da decidere",
    bothUndecided: "andata e ritorno da decidere",
  },
  // Sheets, confirmations and date picker (F4c, #505). A group of its own, to
  // keep away from the open notification work that also edits this file.
  sheetsDates: {
    connect: "Collega",
    connected: "Collegato",
    connectService: "Collega {service}",
    retryService: "Riprova {service}",
    serviceConnected: "{service} collegato",
    connectFailed:
      "Non siamo riusciti a collegare {service}. Riprova, oppure continua senza.",
    previousMonth: "Mese precedente",
    nextMonth: "Mese successivo",
    today: "oggi",
    clearDate: "Togli la data",
    timeInvalid: "Scrivi un'ora da 00:00 a 23:59, per esempio 17:30.",
    actionFailed:
      "Non siamo riusciti a completare l'azione. Controlla la connessione e riprova.",
  },
  // A3 · Impegno (#536, richiesta condivisa #808): detail, edit, delete and
  // private events. Texts of `docs/specifiche/536-impegno.md` §1. `{names}` is a
  // list already joined with «e» (`joinNames`); days and times come formatted
  // from `src/lib/datetime.ts`. «Ho capito» is `news.sheetGotIt`, «Annulla» is
  // `cancel`, «Indietro» is `back`, «Modifica» is `edit`, «Cambia» is `change`.
  impegno: {
    // Sections and rows of the detail
    sectionRides: "Chi porta e chi riprende",
    sectionDetails: "Dettagli",
    rowCarry: "Lo porta",
    rowPickup: "Lo riprende",
    rowDay: "Giorno",
    rowTime: "Ora",
    rowWho: "Per chi",
    rowWhere: "Dove",
    rowNote: "Nota",
    rowVisibility: "Chi lo vede",
    rowRepeat: "Si ripete",
    rowReminder: "Avviso",
    rowOrigin: "Origine",
    undecided: "Da decidere",
    nobody: "Nessuno",
    everyone: "Tutti",
    // Accessible names of the actions: each starts with the visible word
    changeCarry: "Cambia chi lo porta",
    changePickup: "Cambia chi lo riprende",
    changeDay: "Cambia il giorno",
    changeTime: "Cambia l'ora",
    changeWho: "Cambia per chi",
    changePlace: "Cambia il luogo",
    changeVisibility: "Cambia chi lo vede",
    directions: "Indicazioni",
    directionsFor: "Indicazioni per {place}, si apre in un'altra scheda",
    openLink: "Apri",
    openLinkName: "Apri il collegamento, si apre in un'altra scheda",
    remove: "Elimina l'impegno",
    saved: "Modifiche salvate",
    // Under the title. `{day}` is «Mercoledì 13 gennaio»; `{from}` and `{to}`
    // are days («mercoledì 13 gennaio») for the event on more days.
    whenTimed: "{day}, dalle {from} alle {to}",
    whenAt: "{day}, alle {time}",
    whenAllDay: "{day}, tutto il giorno",
    whenAllDayMany: "Da {from} a {to}, tutto il giorno",
    // The same detail in the panel on the right (#1024, A4c #671): the day
    // under the head, the hours in the row «Quando», the foot of the panel.
    panelTitle: "Impegno",
    panelToday: "Oggi, {day}",
    panelTomorrow: "Domani, {day}",
    rowWhen: "Quando",
    whenAllDayShort: "Tutto il giorno",
    panelRemove: "Elimina",
    panelDone: "Fatto",
    // «Chi lo vede»
    visibilityHousehold: "Tutti in casa",
    visibilityMe: "Solo io",
    visibilitySome: "Solo alcune persone",
    visibilitySomeNamed: "Solo alcune persone: {names}",
    // «Si ripete»: the rule comes from `formatRecurrence`; the last day is
    // `{until}` = «al 9 giugno» or «all'8 dicembre»
    repeatUntil: "{rule}, fino {until}",
    repeatYearly: "Ogni anno",
    repeatBiweekly: "Ogni due settimane",
    // «Avviso»: `{choice}` is the label of the list of A2 («30 minuti»)
    reminderWithMe: "{choice} prima, a {names} e a te",
    reminderOthers: "{choice} prima, a {names}",
    reminderMe: "{choice} prima, a te",
    reminderRides:
      "{base}; la sera prima e un'ora prima a chi porta e chi riprende",
    // Title of a private event for those who cannot see it (open question 1
    // of #536: until Francesco decides, this one everywhere)
    maskedTitle: "Occupato · {name}",
    // Private event seen by its author (cb1-04)
    othersSee: "Che cosa vedono gli altri",
    othersSeeUntil: "Fino alle {time}",
    othersSeeMany:
      "{names} vedono solo l'orario e la parola «occupato». Titolo, luogo e note restano tuoi. Vale anche per le notifiche.",
    othersSeeOne:
      "{name} vede solo l'orario e la parola «occupato». Titolo, luogo e note restano tuoi. Vale anche per le notifiche.",
    // Private event seen by someone else (cb1-05); the button is `news.sheetGotIt`
    maskedText:
      "{day}, dalle {from} alle {to}. {name} ha scelto di non mostrare che cos'è: tu vedi solo che in quell'ora non c'è.",
    maskedSmall:
      "Se ti serve proprio quell'ora, chiediglielo: da qui non si può spostare né aprire.",
    // The same for whole days (#1072): one day, or from `{from}` to `{to}`
    maskedTextAllDay:
      "{day}, tutto il giorno. {name} ha scelto di non mostrare che cos'è: tu vedi solo che quel giorno non c'è.",
    maskedTextAllDayMany:
      "Da {from} a {to}, tutto il giorno. {name} ha scelto di non mostrare che cos'è: tu vedi solo che in quei giorni non c'è.",
    maskedSmallAllDay:
      "Se ti serve proprio quel giorno, chiediglielo: da qui non si può spostare né aprire.",
    maskedSmallAllDayMany:
      "Se ti serve proprio uno di quei giorni, chiediglielo: da qui non si può spostare né aprire.",
    // «Da verificare» (mn1-26). `{field}` is a name of `verifyField`;
    // `verifyOneFeminine` is for «L'ora». `{fields}` is «L'ora e «per chi»»:
    // the first name from `verifyField`, the next ones from `verifyFieldNext`.
    verifyOne: "{field} l'abbiamo dedotto dalla tua frase. Va bene?",
    verifyOneFeminine: "{field} l'abbiamo dedotta dalla tua frase. Va bene?",
    verifyMany: "{fields} li abbiamo dedotti dalla tua frase. Vanno bene?",
    verifyConfirm: "Sì, confermo",
    verifyMark: "{value} · da verificare",
    verifyField: {
      title: "Il titolo",
      day: "Il giorno",
      time: "L'ora",
      members: "«Per chi»",
      location: "Il luogo",
    },
    verifyFieldNext: {
      title: "il titolo",
      day: "il giorno",
      time: "l'ora",
      members: "«per chi»",
      location: "il luogo",
    },
    // After «Sì, confermo» (grafica §3)
    confirmed: "Confermato.",
    confirmFailed: "Non siamo riusciti a confermare. Riprova.",
    // Sheet «Modifica l'impegno»
    editTitle: "Modifica l'impegno",
    save: "Salva",
    saveFailed:
      "Non riusciamo a salvare le modifiche. Controlla la connessione e riprova.",
    changeOnProvider: "Si cambia su {provider}",
    // Dialog for saving a repeated event: the sentences come from
    // `src/lib/event-texts.ts`; here the title, the buttons and the names
    // added to «Hai cambiato …». The page picks one source for the title,
    // the delete toasts and the repeat rule (these keys or `event-texts.ts`).
    saveTitle: "Salvare le modifiche a «{title}»?",
    saveOnlyThis: "Salva solo questo",
    saveAllNext: "Salva tutti i prossimi",
    changedAllDay: "tutto il giorno",
    changedReminder: "l'avviso",
    changedViewers: "le persone che lo vedono",
    // Sheet «Chi porta e chi riprende» opened from the detail (ap1-39)
    ridesOnlyOnce: "Vale solo per {day}. Per tutte le volte usa «Modifica».",
    ridesDone: "Fatto",
    // Delete
    deleteTitle: "Eliminare «{title}»?",
    deleteRepeats: "Si ripete {rule}.",
    deleteSeesOne: "{name} non lo vedrà più.",
    deleteSeesMany: "{names} non lo vedranno più.",
    deleteGone: "Sparisce dal calendario.",
    deleteUndo: "Per qualche secondo potrai annullare.",
    deleteOnlyDay: "Solo {day}",
    deleteAllNext: "Questo e tutti i prossimi",
    deleteOne: "Elimina",
    deletedAll: "Eliminato: {title}.",
    deletedOne: "Eliminato {day}: {title}.",
    deletedFrom: "Eliminato da {day} in poi: {title}.",
    deleteFailed:
      "Non riusciamo a eliminare l'impegno. Controlla la connessione e riprova.",
    // Event that is gone
    goneTitle: "Questo impegno non c'è più",
    goneText: "Forse l'ha eliminato chi l'aveva creato.",
    goneAction: "Vai al calendario",
    // Detail: error page exit, and the texts that were written in the code
    backToday: "Torna a Oggi",
    repeatsPlain: "Si ripete.",
    repeatModified: "{rule}, questa volta con modifiche",
    // Labels of the reminder list of A2 (`reminderChoice`)
    reminder10: "10 minuti",
    reminder30: "30 minuti",
    reminder60: "Un'ora",
    reminder120: "Due ore",
    reminder1440: "Il giorno",
    reminderMinutes: "{minutes} minuti",
    originCalendar: "il calendario di origine",
    thisCalendar: "il calendario",
    privateAtSource:
      "Su {provider} questo impegno è privato: non si può mostrare a tutto {nest}.",
  },
  // Scadenze (A9, #542): the list, the sheet and the page of one
  deadlines: {
    title: "Scadenze",
    new: "Nuova scadenza",
    groupOverdue: "Scadute",
    groupSoon: "Entro un mese",
    groupLater: "Più avanti",
    overdueYesterday: "Scaduta ieri",
    overdueDays: "Scaduta da {count} giorni",
    today: "Oggi",
    tomorrow: "Domani",
    inDays: "Tra {count} giorni",
    detailOverdueYesterday: "scaduta ieri",
    detailOverdueDays: "scaduta da {count} giorni",
    detailToday: "oggi",
    detailTomorrow: "domani",
    detailInDays: "tra {count} giorni",
    private: "solo tu",
    aboutHidden: ", riguarda {name}",
    empty: "Nessuna scadenza",
    emptyText:
      "Documenti, bollo, assicurazioni, abbonamenti: aggiungili e vedi sempre quanto manca.",
    loadFailed:
      "Non riusciamo a caricare le scadenze. Controlla la connessione e riprova.",
    // The repetition, in a row of the list
    rowMonthly: "ogni mese",
    rowEvery3Months: "ogni 3 mesi",
    rowEvery6Months: "ogni 6 mesi",
    rowYearly: "ogni anno",
    rowEveryDay: "ogni giorno",
    rowEveryDays: "ogni {count} giorni",
    // The repetition, in «Torna» and «Si ripete»
    repeatNever: "Mai",
    repeatMonthly: "Ogni mese",
    repeatEvery3Months: "Ogni 3 mesi",
    repeatEvery6Months: "Ogni 6 mesi",
    repeatYearly: "Ogni anno",
    repeatEveryDay: "Ogni giorno",
    repeatEveryDays: "Ogni {count} giorni",
    daysBefore: "Ogni",
    daysAfter: "giorni",
    daysChoice: "Ogni … giorni",
    daysField: "Numero di giorni",
    daysError: "Scrivi un numero di giorni da 1 a 365.",
    sheetTitleNew: "Nuova scadenza",
    sheetTitleEdit: "Modifica scadenza",
    fieldWhat: "Che cosa scade",
    fieldWhen: "Quando",
    rowAbout: "Riguarda",
    rowRepeat: "Si ripete",
    rowReminder: "Avviso",
    rowTo: "A chi",
    rowSees: "Chi lo vede",
    rowBack: "Torna",
    rowNote: "Nota",
    aboutHome: "Tutta la casa",
    toAll: "Tutti gli adulti",
    toMe: "Solo tu",
    seesAll: "Tutti in casa",
    seesMe: "Solo io",
    seesAllText: "La vedono tutti gli adulti del {nest}.",
    seesMeText: "La vedi solo tu, e l'avviso arriva solo a te.",
    remind30: "30 giorni prima",
    remind7: "7 giorni prima",
    remind1: "1 giorno prima",
    remind0: "Il giorno stesso",
    reminder30Short: "30 giorni",
    reminder7Short: "7 giorni",
    reminder1Short: "1 giorno",
    reminderBefore: "{list} prima",
    reminderBeforeAndDay: "{list} prima e il giorno stesso",
    reminderDayOnly: "Il giorno stesso",
    reminderNone: "Nessun avviso",
    pickAbout: "Che cosa riguarda",
    pickReminder: "Quando ti avvisiamo",
    pickTo: "A chi arriva l'avviso",
    pickToHelp: "Se non scegli nessuno, l'avviso arriva a tutti gli adulti.",
    add: "Aggiungi",
    save: "Salva",
    done: "Fatto",
    saveFailed:
      "Non siamo riusciti a salvare. Controlla la connessione e riprova.",
    toastAdded: "Aggiunta. {title}, {day}.",
    toastSaved: "Modifiche salvate.",
    markDone: "Segna come sistemata",
    nextTitle: "La prossima: {day}",
    whyMonth: "Tra un mese da oggi, il giorno in cui l'hai sistemata",
    why3Months: "Tra 3 mesi da oggi, il giorno in cui l'hai sistemata",
    why6Months: "Tra 6 mesi da oggi, il giorno in cui l'hai sistemata",
    whyYear: "Tra un anno da oggi, il giorno in cui l'hai sistemata",
    whyOneDay: "Tra un giorno da oggi, il giorno in cui l'hai sistemata",
    whyDays: "Tra {count} giorni da oggi, il giorno in cui l'hai sistemata",
    whyShortMonth:
      "Tra un mese da oggi. {month} non ha il {day}: è l'ultimo giorno del mese",
    whyShort3Months:
      "Tra 3 mesi da oggi. {month} non ha il {day}: è l'ultimo giorno del mese",
    whyShort6Months:
      "Tra 6 mesi da oggi. {month} non ha il {day}: è l'ultimo giorno del mese",
    whyShortYear:
      "Tra un anno da oggi. {month} non ha il {day}: è l'ultimo giorno del mese",
    nextChosen: "Data scelta da te",
    nextChange: "Cambia data",
    nextDay: "Giorno",
    nextDayPast: "Scegli un giorno dopo oggi.",
    nextDayTooFar: "Scegli una data entro il 2100.",
    nextConfirm: "Conferma",
    confirmNext: "Conferma la prossima",
    toastDone: "Sistemata. La prossima è il {day}.",
    toastUndoFailed:
      "Non siamo riusciti ad annullare. La scadenza è rimasta al {day}.",
    remove: "Elimina la scadenza",
    removeFailed:
      "Non siamo riusciti a eliminare. Riprova tra qualche secondo.",
    toastRemoved: "Eliminato: {title}",
    goneTitle: "Questa cosa non c'è più",
    goneText: "Forse l'ha tolta qualcun altro.",
    backToList: "Torna alle scadenze",
    lockedBy: "Lo decide {name}, che l'ha creata.",
    lockedGone: "Chi l'ha creata non è più nel {nest}: resta così.",
  },
} satisfies MessageTree;
