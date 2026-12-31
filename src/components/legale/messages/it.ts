/**
 * Privacy notice and terms of use, «versione di prova» (#147). The words are
 * the ones approved in the comment 8203270488 of the issue: they change only
 * with a new approval. Keys in English, values in Italian. The corrections of
 * #1351 (register §6 and #1229) wait for the approval in #1261.
 *
 * Inside a section the key says what the block is: `title` the `h2`, `sub…` an
 * `h3`, `p…` a paragraph, `list…` a bulleted list (an item with `text` and
 * `items` holds a list of its own).
 *
 * Tags: `<b>` bold, `<code>` technical name, `<terms>`, `<privacy>`,
 * `<holder>`, `<garante>`, `<google>`, `<apple>` links. `{app}` and `{nest}`
 * are the product name, the `…Cookie` parameters the names of the cookies.
 */
export const it = {
  backToAccess: "Torna all'accesso",
  updated: "Ultimo aggiornamento: 29 dicembre 2026",
  privacy: {
    title: "Informativa sulla privacy",
    notice:
      "<b>Versione di prova.</b> {app} è in prova e lo usano solo le persone invitate a provarlo. Questa informativa descrive quello che l'app fa oggi. Non riporta ancora nome, indirizzo e mail di chi gestisce il servizio: li aggiungiamo prima di aprire l'app a tutti, e te lo diciamo nell'app.",
    intro:
      "{app} è un organizer gratuito per la famiglia: calendario, liste e profili dei figli, condivisi solo con le persone del tuo {nest}. Qui ti spieghiamo in parole semplici quali dati trattiamo, perché, dove stanno e come puoi controllarli.",
    sections: {
      holder: {
        title: "Chi è il titolare",
        p1: "Il titolare del trattamento, cioè chi decide come e perché si usano i dati, è la persona che gestisce {app} durante la prova. In questa versione di prova non pubblichiamo ancora il suo nome e il suo indirizzo.",
        p2: "Per qualsiasi domanda sui tuoi dati, o per esercitare i tuoi diritti, scrivi a chi ti ha proposto di provare {app}: la tua richiesta arriva al titolare, che ti risponde. Prima del lancio qui ci sarà una mail dedicata.",
      },
      data: {
        title: "Quali dati trattiamo",
        sub1: "Il tuo account",
        list1: {
          i1: "La tua mail, il tuo nome e la password. La password non la conosciamo: è conservata solo in una forma trasformata che nessuno può rileggere.",
          i2: "Se entri con Google o con Apple, riceviamo da loro il tuo nome e la tua mail (con Apple puoi scegliere una mail nascosta). Non riceviamo la tua password Google o Apple.",
          i3: "I consensi che dai quando crei l'account: che hai letto l'informativa e accetti i termini, che hai almeno 18 anni e, se lo scegli, che vuoi ricevere le novità per mail. Per ognuno teniamo la scelta, la data e la versione dei testi.",
          i4: "Le tue scelte nell'app: colore, aspetto chiaro o scuro, vista iniziale, orario della sintesi del mattino, chi vede i tuoi impegni di solito, notifiche accese o spente, quando hai cambiato la password, quali novità dell'app hai già visto.",
        },
        sub2: "Il tuo {nest}",
        list2: {
          i1: "Nome del {nest}, chi ne fa parte e chi lo organizza.",
          i2: "Le persone che aggiungi: nome, colore, se è un adulto, un figlio o un animale e, se la inserisci, la data di nascita.",
          i3: "Gli inviti: il nome e il colore che scegli per chi inviti. Il messaggio che scrivi lo manda l'app che scegli, e noi non lo salviamo. Non ci serve la mail di chi inviti: il link lo mandi tu, per esempio con WhatsApp.",
        },
        sub3: "Quello che scrivi nell'app",
        list3: {
          i1: "Impegni, con luogo, note, chi accompagna e chi riprende, e con chi può vederli.",
          i2: "Spesa, cose da fare e scadenze.",
          i3: "Il profilo dei figli: scuola, classe, orario, nome, materia e telefono delle maestre, taglie e una nota breve.",
          i4: "La lista desideri: idee regalo con link, prezzo, nota e una copia ridotta della foto del prodotto. Per leggere nome, prezzo e foto, il nostro server apre la pagina del negozio che hai incollato: il negozio non riceve dati tuoi.",
        },
        sub4: "Dati tecnici",
        list4: {
          i1: "Indirizzo IP, tipo di browser, data e ora delle richieste: li registrano i nostri fornitori per far funzionare e proteggere il servizio.",
          i2: "Quando chiedi un link nuovo perché quello di conferma o di nuova password è scaduto, salviamo per poco tempo un'impronta del tuo indirizzo IP, calcolata con una chiave segreta, e l'ora della richiesta. L'IP vero non lo salviamo. Ci serve solo per fermare chi chiede troppi link dalla stessa connessione: al massimo 5 in 10 minuti.",
          i3: "Quando incolli il link di un negozio nella lista desideri, contiamo per 24 ore quante volte lo fai, con il codice del tuo account e l'ora, per limitare l'uso eccessivo. Non salviamo il link né il negozio.",
        },
        sub5: "Cosa non chiediamo",
        list5: {
          i1: "Dati sulla salute (tuoi o dei figli), documenti, codice fiscale, posizione. Ti chiediamo di non scriverli neanche nei campi liberi, come le note.",
        },
      },
      basis: {
        title: "Perché li usiamo e su quale base",
        list1: {
          i1: "<b>Per darti il servizio</b> che chiedi accettando i <terms>Termini d'uso</terms> (contratto, articolo 6, paragrafo 1, lettera b del GDPR): account, {nest}, contenuti, mail di conferma e di nuova password, inviti, notifiche nell'app, calendari collegati, copia dei tuoi dati.",
          i2: "<b>Per tenere sicuro il servizio e correggere i guasti</b> (legittimo interesse, lettera f): dati tecnici, compresa l'impronta dell'IP che usiamo per limitare le richieste di link nuovi, così nessuno può consumare le mail che servono a tutti per entrare, e il conteggio dei link dei negozi.",
          i3: "<b>Per poter dimostrare i consensi e le accettazioni</b> (legittimo interesse, lettera f, e articolo 7, paragrafo 1 del GDPR): la scelta, la data e la versione dei testi.",
          i4: "<b>Per mandarti le novità dell'app per mail</b>, solo se lo scegli (consenso, lettera a). È facoltativo, al massimo una mail al mese, e puoi ritirarlo quando vuoi senza conseguenze sul servizio. Oggi queste mail non partono ancora.",
          i5: "<b>Per rispettare la legge</b> (lettera c): quando una norma ci chiede di conservare o comunicare dati.",
        },
        p1: "Non usiamo i tuoi dati per la pubblicità, non li vendiamo, non li diamo ad altri per i loro scopi e non facciamo profilazione. Non usiamo strumenti di statistica di terze parti. Non prendiamo decisioni automatiche che ti riguardano.",
      },
      children: {
        title: "I dati dei figli",
        list1: {
          i1: "I figli (e gli animali) non hanno un account: li aggiunge e li gestisce un adulto del {nest}.",
          i2: "Li vedono solo le persone del tuo {nest}. L'unica eccezione la decidi tu: il link della lista desideri, che mostra solo quello che è scritto nella sezione qui sotto.",
          i3: "Inserisci i dati di un bambino solo se ne sei genitore o tutore, o con il loro permesso. Lo stesso vale per i dati di altri adulti, come il telefono di una maestra.",
          i4: "Puoi correggerli o cancellarli quando vuoi. Si cancellano anche con il {nest}.",
        },
      },
      gift: {
        title: "Se regali qualcosa da una lista desideri",
        p1: "Questa sezione è per chi apre il link di una lista desideri e non ha un account.",
        list1: {
          i1: "<b>Cosa vedi:</b> il nome del bambino, l'occasione con la data e le idee regalo, con foto, link e prezzo indicativo, e quali sono già prese. Non vedi età, cognome, taglie, numero di scarpe, scuola o altre persone. Il link scade il giorno dopo l'occasione, la famiglia può disattivarlo prima e non compare nei motori di ricerca.",
          i2: "<b>Chi decide sui dati:</b> il titolare è lo stesso di tutta l'app (vedi «<holder>Chi è il titolare</holder>»). In questa versione di prova, per domande o richieste scrivi alla famiglia che ti ha mandato il link: la richiesta arriva al titolare.",
          i3: "<b>Cosa raccogliamo:</b> se tocchi «Lo regalo io», il nome che scrivi (fino a 40 caratteri, basta il nome), l'idea che hai scelto e quando. Non ti chiediamo mail, telefono o account e non salviamo il tuo indirizzo IP nella prenotazione. I nostri fornitori registrano i dati tecnici, come per chiunque apre il sito.",
          i4: "<b>Perché e su quale base:</b> per far sapere alla famiglia chi regala cosa, evitare regali doppi e mostrarti «Lo regali tu». È un legittimo interesse della famiglia e tuo (articolo 6, paragrafo 1, lettera f del GDPR): il dato è minimo e dura poco. Puoi opporti.",
          i5: "<b>Chi vede il tuo nome:</b> solo gli adulti con un account nel {nest} del bambino, di solito i genitori, a volte anche un altro adulto invitato, come un nonno. Lo vedono nella lista, nell'avviso «Regalo preso» e nella copia dei dati che possono scaricare. Non lo vedono il bambino né gli altri che aprono il link.",
          i6: "<b>Per quanto tempo:</b> il nome e la prenotazione si cancellano nella notte fra il 30° e il 31° giorno dopo l'occasione, oppure prima, se la famiglia cancella l'idea, il profilo del bambino o il {nest}. Disattivare il link non li cancella. Se un adulto ha scaricato la copia dei suoi dati, quella copia sta sul suo dispositivo e non possiamo cancellarla noi.",
          i7: "<b>Sul tuo dispositivo:</b> il browser ricorda il nome che hai scritto e un codice casuale, per riproportelo e per mostrarti «Lo regali tu». Non sono cookie e non servono a seguirti. Non scadono da soli: li togli cancellando i dati del sito dal browser.",
          i8: "<b>I tuoi diritti:</b> puoi chiedere di vedere, correggere o cancellare il tuo nome, limitarne l'uso o opporti, e fare reclamo al <garante>Garante per la protezione dei dati personali</garante>. Non puoi togliere da solo la prenotazione: lo fanno gli adulti del {nest}, oppure noi su tua richiesta. Per trovarla possiamo chiederti il nome che hai lasciato e di chi era la lista. Rispondiamo entro un mese.",
          i9: "<b>È obbligatorio?</b> No, ma senza nome non puoi segnare il regalo.",
        },
      },
      calendars: {
        title: "Calendari collegati: Google, Outlook e iCloud",
        p1: "Puoi collegare Google Calendar, Outlook di Microsoft o iCloud di Apple. {app} legge e basta: non scrive, non cambia e non cancella niente nei tuoi calendari.",
        list1: {
          i1: "<b>Salviamo:</b> la mail dell'account collegato, i nomi dei calendari e, solo dei calendari che scegli, titolo, luogo, inizio e fine degli eventi, se sono segnati come liberi o privati e la tua risposta all'invito.",
          i2: "<b>Non salviamo:</b> descrizioni, partecipanti e le loro mail, organizzatore, allegati, link di videochiamata, promemoria.",
          i3: "<b>Google e Outlook:</b> chiediamo a Google o a Microsoft il permesso di vedere l'elenco dei tuoi calendari e di leggerne gli eventi. Le loro credenziali sono cifrate e la chiave non sta nel database.",
          i4: "<b>iCloud:</b> Apple non ha un collegamento con un tocco. Per iCloud ci dai la mail del tuo account Apple e una password per app, che crei tu su Apple solo per {app}. Le conserviamo cifrate, con la chiave fuori dal database, e le usiamo solo per leggere il calendario. Nessuno del {nest} vede la password, e non la mostriamo più. Su Apple una password per app vale anche per mail e contatti: {app} usa solo il calendario.",
          i5: "<b>Scollega:</b> cancelliamo l'account collegato, i suoi calendari e gli impegni importati. Per Google chiediamo anche a Google di revocare il permesso entro 24 ore. Per Outlook il permesso resta su Microsoft finché non lo revochi tu, dalle impostazioni del tuo account Microsoft. Per iCloud cancelliamo la mail e la password per app, ma su Apple la password resta finché non la cancelli tu: ti consigliamo di farlo su <apple>account.apple.com</apple>.",
        },
        p2: "L'uso e il trasferimento ad altre app delle informazioni ricevute dalle API di Google rispettano le <google>Norme sui dati utente dei servizi API di Google</google>, compresi i requisiti di Uso limitato. Usiamo questi dati solo per mostrarti il tuo calendario in {app}: mai per pubblicità, mai venduti, mai letti da persone, salvo tua richiesta, motivi di sicurezza od obbligo di legge. Per i dati di Outlook e di iCloud valgono le stesse regole.",
      },
      sharing: {
        title: "Quando i dati escono per una tua scelta",
        list1: {
          i1: "<b>Indicazioni:</b> se tocchi «Indicazioni» in un impegno, il testo del luogo va a Google Maps, che si apre. Da lì vale l'informativa di Google.",
          i2: "<b>Condivisione:</b> quando mandi un invito, il link della lista desideri o la tua settimana con WhatsApp, Messaggi o un'altra app, il testo lo manda la app che scegli. Da lì valgono le sue regole.",
        },
      },
      providers: {
        title: "Chi ci aiuta e dove stanno i dati",
        p1: "Usiamo questi fornitori, che trattano i dati per nostro conto e secondo le nostre istruzioni:",
        list1: {
          i1: "<b>Supabase:</b> database, accesso all'app e mail di conferma e di nuova password. Regione dei server: in verifica.",
          i2: "<b>Vercel:</b> ospita il sito e fa girare l'app, compresi i cookie di accesso. Regione delle funzioni: in verifica.",
        },
        p2: "Usiamo anche servizi di altri, che per i dati che trattano per conto loro seguono le proprie informative:",
        list2: {
          i1: "<b>Google:</b> per l'accesso, se lo scegli, e per Google Calendar, se lo colleghi.",
          i2: "<b>Apple:</b> per l'accesso, se lo scegli, e per il calendario iCloud, se lo colleghi.",
          i3: "<b>Microsoft:</b> per Outlook, se lo colleghi.",
        },
        p3: "Alcuni fornitori hanno sede negli Stati Uniti. Se i dati escono dall'Unione europea, succede con le garanzie del GDPR (decisione di adeguatezza o clausole contrattuali standard della Commissione europea). Stiamo verificando, fornitore per fornitore, quale delle due vale.",
        p4: "Comunichiamo dati alle autorità solo quando una legge ci obbliga, e solo quelli richiesti.",
      },
      cookies: {
        title: "Cookie e memoria del dispositivo",
        p1: "Usiamo solo strumenti tecnici, che servono a far funzionare l'app o a ricordare una tua scelta. Per questi non serve il consenso, e per questo non vedi un banner. Nessun cookie di pubblicità o di statistica, nostro o di altri. I caratteri arrivano dal nostro sito: il browser non contatta servizi esterni.",
        sub1: "Cookie",
        list1: {
          i1: "Sessione (<code>sb-…</code>): ti tiene dentro dopo l'accesso. Dura finché esci, al massimo 400 giorni. Se all'accesso accendi «Questo telefono non è solo mio», finisce quando chiudi il browser, e un cookie ricorda questa scelta (<code>fn-telefono-condiviso</code>).",
          i2: "Invito (<code>{inviteCookie}</code>): ricorda l'invito mentre lo accetti, al massimo 24 ore.",
          i3: "Nuova password (<code>{recoveryCookie}</code>): 15 minuti, mentre scegli la password nuova.",
          i4: "Dopo la conferma della mail (<code>fn-dopo-conferma</code>): ricorda il passo successivo, al massimo 1 ora.",
          i5: "Link scaduto (<code>link_indirizzo_richiesto</code>): ricorda la tua mail e il tipo di link, per mandarti un link nuovo se quello di prima è scaduto. Al massimo 24 ore, e si cancella appena lo usi.",
          i6: "Collegamento di un calendario (<code>fn-calendar-oauth</code> e <code>fn-calendar-link</code>): 10 minuti durante il collegamento e 2 minuti per l'esito, senza mail.",
          i7: "Aspetto (<code>{appearanceCookie}</code>): ricorda se hai scelto chiaro o scuro, per un anno.",
        },
        sub2: "Memoria del browser",
        list2: {
          i1: "Le tue ultime 3 ricerche, la vista scelta in Casa · Da fare e una copia dei testi delle novità dell'app: si cancellano quando esci.",
          i2: "La lente Io o {nest} e la mail che scrivi nella pagina di accesso: finché la scheda resta aperta.",
          i3: "Se hai acceso o spento le scorciatoie da tastiera, e due segni senza dati tuoi: che hai già visto la pagina di benvenuto e quando hai visto l'ultima volta la schermata d'avvio.",
          i4: "Il nome e il codice di chi regala da una lista desideri (vedi sopra).",
        },
        sub3: "Sul tuo telefono, nell'app installata",
        list3: {
          i1: "Se aggiungi {app} alla schermata Home, il telefono conta le tue visite e ricorda se hai toccato «Non adesso» o se hai aggiunto l'icona, per non riproporti l'invito troppo spesso. Non contiene il tuo nome né altri dati tuoi e non ci arriva.",
          i2: "Il browser tiene una copia della pagina «Senza rete» e dei file per disegnarla, per mostrarla quando manca la connessione. Dentro non c'è niente della tua famiglia.",
          i3: {
            text: "Se usi {app} come app installata e all'accesso non hai acceso «Questo telefono non è solo mio», il telefono tiene due cose, per mostrarti la giornata e farti scrivere un impegno anche senza rete:",
            items: {
              i1: "una copia di Oggi: gli impegni di oggi e di domani, le cose da fare, la spesa e le scadenze, con i nomi delle persone del {nest}, figli compresi, e il codice del tuo account, per controllare che la copia sia tua. La copia vale fino a mezzanotte, e al massimo per 12 ore. Quando è scaduta non si vede più e si cancella la prima volta che riapri l'app;",
              i2: "gli impegni che scrivi senza rete. Partono appena torna la rete. Se dopo 7 giorni non sono partiti, non partono più e si cancellano alla prima apertura dell'app.",
            },
          },
          i4: "Questi dati restano sul telefono. Non li mandiamo a nessuno e non contengono la password né i codici di accesso.",
          i5: "Si cancellano quando esci, quando elimini l'account, quando apri la pagina di accesso e quando accetti un invito. Se la sessione scade o non fai più parte del {nest}, si cancellano appena l'app se ne accorge, con la rete.",
          i6: "Se accendi «Questo telefono non è solo mio», sul telefono non resta niente di tutto questo. Nella scheda del browser non resta mai.",
          i7: "Chi ha in mano il tuo telefono sbloccato può aprire l'app e vedere la copia di Oggi. Proteggi il telefono con un codice di blocco.",
        },
      },
      retention: {
        title: "Per quanto tempo li teniamo",
        list1: {
          i1: "<b>Account:</b> finché non lo cancelli. Un account mai confermato si cancella dopo 7 giorni. Anche un account senza i consensi obbligatori e senza un {nest}, di solito creato con Google o Apple, si cancella dopo 7 giorni.",
          i2: "<b>Prova dei consensi:</b> finché hai l'account. Dopo la cancellazione, per 5 anni, teniamo solo un'impronta della tua mail, calcolata con una chiave segreta, con le scelte, le date e le versioni dei testi. Niente nome, niente mail leggibile, niente dati della famiglia.",
          i3: "<b>Contenuti del {nest}:</b> finché il {nest} esiste. Il {nest} si cancella con tutti i suoi dati quando esce l'ultimo adulto con un account.",
          i4: "<b>Calendari collegati:</b> finché non li scolleghi, insieme alle credenziali e, per iCloud, alla mail e alla password per app. Degli impegni importati si tengono solo quelli tra 30 giorni prima e 12 mesi dopo.",
          i5: "<b>Cose da fare fatte:</b> 90 giorni. <b>Cose prese della spesa:</b> 12 ore. <b>Cose tolte dalla spesa:</b> 10 minuti, per poterle recuperare. <b>Notifiche:</b> 30 giorni.",
          i6: "<b>Inviti:</b> valgono 7 giorni. Un invito revocato si cancella 30 giorni dopo.",
          i7: "<b>Lista desideri:</b> il nome di chi regala e i regali presi si cancellano 30 giorni dopo l'occasione.",
          i8: "<b>Impronta dell'IP per i link nuovi:</b> conta per 10 minuti e si cancella al più tardi entro un'ora e dieci minuti. <b>Conteggio dei link dei negozi:</b> 24 ore.",
          i9: "<b>Sul telefono:</b> la copia di Oggi fino a mezzanotte, al massimo 12 ore; gli impegni scritti senza rete fino a quando partono, al massimo 7 giorni. In ogni caso si cancellano quando esci.",
          i10: "<b>Copie di sicurezza:</b> in verifica. <b>Registri tecnici dei fornitori:</b> in verifica.",
        },
      },
      rights: {
        title: "I tuoi diritti",
        p1: "Puoi chiederci di vedere i tuoi dati, correggerli, cancellarli, limitarne l'uso, opporti al trattamento per legittimo interesse e riceverli in un formato leggibile da un computer. Se hai dato un consenso, puoi ritirarlo quando vuoi. Una copia di quello che hai inserito la scarichi da solo da Profilo › I tuoi dati.",
        p2: "Per il resto, in questa versione di prova, scrivi a chi ti ha proposto di provare {app}, dalla mail del tuo account. È gratis e ti rispondiamo entro un mese.",
        p3: "Se pensi che trattiamo i tuoi dati in modo scorretto, puoi fare reclamo al <garante>Garante per la protezione dei dati personali</garante>.",
      },
      deletion: {
        title: "Come cancellare l'account",
        p1: "Vai su Profilo › Elimina l'account. La cancellazione è immediata e non si può annullare:",
        list1: {
          i1: "esci dal {nest} e si cancellano il tuo account, le tue preferenze, i calendari collegati e le cose che vedevi solo tu;",
          i2: "quello che avevi condiviso con tutto il {nest} resta agli altri adulti, senza il tuo nome;",
          i3: "se eri l'ultimo adulto con un account, si cancella il {nest} con tutti i suoi dati, compresi quelli dei figli.",
        },
        p2: "Resta solo la prova dei consensi descritta sopra. Le copie di sicurezza si cancellano da sole alla loro scadenza. Se avevi collegato iCloud, cancella anche la password per app su <apple>account.apple.com</apple>. Se non riesci a entrare, scrivi a chi ti ha proposto di provare {app}.",
      },
      protection: {
        title: "Come proteggiamo i dati",
        list1: {
          i1: "Ogni {nest} è separato dagli altri: il database stesso impedisce a chi non ne fa parte di leggerne i dati.",
          i2: "Il sito usa solo connessioni cifrate. I link nelle nostre mail e gli inviti scadono.",
          i3: "Le credenziali dei calendari collegati, compresa la password per app di iCloud, sono cifrate.",
          i4: "Nei registri tecnici non scriviamo nomi dei figli, date di nascita, mail, password o testi che scrivi tu.",
        },
        p1: "Se succede qualcosa che mette a rischio i tuoi dati, ti avvisiamo come prevede la legge.",
      },
      changes: {
        title: "Modifiche a questa informativa",
        p1: "Se la cambiamo, aggiorniamo la data in cima. Se il cambiamento è importante, te lo diciamo nell'app prima che valga. Prima del lancio pubblicheremo una nuova versione con i dati del titolare e una mail di contatto.",
      },
      contacts: {
        title: "Contatti",
        p1: "In questa versione di prova, per domande sulla privacy e per i tuoi diritti scrivi a chi ti ha proposto di provare {app}. Prima del lancio qui ci sarà una mail dedicata.",
      },
    },
  },
  terms: {
    title: "Termini d'uso",
    notice:
      "<b>Versione di prova.</b> {app} è in prova e lo usano solo le persone invitate a provarlo. Questi termini valgono per la prova. Non riportano ancora nome, indirizzo e mail di chi offre il servizio: li aggiungiamo prima di aprire l'app a tutti, e te lo diciamo nell'app.",
    intro:
      "Questi termini sono l'accordo tra te e chi gestisce {app} durante la prova, cioè il titolare indicato nell'<privacy>Informativa sulla privacy</privacy>, per usare {app}. Creando un account li accetti. Per sapere come trattiamo i dati leggi l'<privacy>Informativa sulla privacy</privacy>.",
    sections: {
      service: {
        title: "Il servizio",
        p1: "{app} è un organizer per la famiglia: calendario, spesa, cose da fare, scadenze e profili dei figli, condivisi con le persone del tuo {nest}. È gratuito, senza pubblicità, ed è in fase di prova.",
      },
      users: {
        title: "Chi può usarlo",
        list1: {
          i1: "Per creare un account devi avere almeno 18 anni.",
          i2: "I figli non hanno un account: li aggiunge e li gestisce un adulto, che è responsabile dei loro dati.",
        },
      },
      account: {
        title: "Il tuo account",
        list1: {
          i1: "L'account è personale: non farlo usare ad altri.",
          i2: "Tieni segreta la password e al sicuro l'accesso alla tua mail o al tuo account Google o Apple. Rispondi di quello che succede con il tuo account.",
          i3: "Se pensi che qualcuno sia entrato al posto tuo, cambia la password e avvisa subito chi ti ha proposto di provare {app}.",
        },
      },
      licence: {
        title: "Il permesso di usare {app}",
        p1: "Ti diamo un permesso personale, gratuito, non esclusivo e revocabile di usare {app} per la tua famiglia, non per scopi commerciali. Non puoi copiare, rivendere o offrire ad altri il servizio, né cercare di ricavarne il codice, salvo quanto la legge ti permette.",
      },
      content: {
        title: "I tuoi contenuti",
        list1: {
          i1: "Quello che inserisci resta tuo. Ci permetti solo di conservarlo e di mostrarlo alle persone del tuo {nest}, per far funzionare l'app. Il permesso finisce quando cancelli il contenuto o l'account.",
          i2: "Inserisci dati veri, leciti e che hai il diritto di usare.",
          i3: "Per i dati di altre persone (figli, familiari, maestre, chi inviti) devi essere genitore o tutore, o avere il loro permesso.",
          i4: "Non inserire dati sulla salute, documenti o codici fiscali, neanche nei campi liberi.",
        },
      },
      sharing: {
        title: "Il {nest} e la condivisione",
        list1: {
          i1: "Quello che condividi con il {nest} lo vedono tutte le persone del {nest}. Ne rispondi tu, come chi lo pubblica.",
          i2: "Invita solo persone di cui ti fidi: vedranno quello che è condiviso, compresi i dati dei figli. Gli inviti scadono e si possono revocare.",
          i3: "Il link della lista desideri lo vede chiunque lo riceve: condividilo solo con chi conosci.",
        },
      },
      conduct: {
        title: "Regole di comportamento",
        p1: "Non puoi usare {app} per:",
        list1: {
          i1: "inserire contenuti illegali, offensivi, violenti o che violano i diritti di altri;",
          i2: "molestare, minacciare o ingannare altre persone, o fingerti qualcun altro;",
          i3: "mandare spam;",
          i4: "inserire o condividere contenuti che sfruttano o mettono in pericolo minori: li segnaliamo alle autorità;",
          i5: "provare ad accedere a {nest} o account non tuoi, o disturbare il servizio con programmi automatici o troppe richieste.",
        },
      },
      thirdParties: {
        title: "Servizi di altri",
        p1: "Puoi entrare con Google o Apple e collegare Google Calendar, Outlook o iCloud, che {app} legge soltanto. Per iCloud usi una password per app che crei tu su Apple: se scolleghi iCloud, cancellala anche su <apple>account.apple.com</apple>. Per quei servizi valgono anche i loro termini e non rispondiamo del loro funzionamento. Puoi scollegare un calendario quando vuoi.",
      },
      serviceChanges: {
        title: "Cambiamenti al servizio",
        list1: {
          i1: "Possiamo cambiare, aggiungere o togliere funzioni, anche con un aggiornamento. Se togliamo una funzione importante te lo diciamo prima.",
          i2: "Il servizio può fermarsi per manutenzione o guasti.",
          i3: "Se un giorno chiudessimo {app}, ti avvisiamo almeno 30 giorni prima, così puoi scaricare i tuoi dati.",
        },
      },
      suspension: {
        title: "Sospensione e chiusura dell'account",
        list1: {
          i1: "Puoi cancellare l'account quando vuoi da Profilo › Elimina l'account. Cosa succede ai dati è spiegato nell'<privacy>Informativa sulla privacy</privacy>.",
          i2: "Possiamo sospendere o chiudere un account che viola gravemente o più volte questi termini o la legge. Se possibile ti avvisiamo prima, ti spieghiamo il motivo e puoi risponderci.",
        },
      },
      suggestions: {
        title: "Suggerimenti",
        p1: "Se ci mandi idee o suggerimenti, possiamo usarli per migliorare {app}, senza obblighi e senza compenso.",
      },
      authorities: {
        title: "Richieste delle autorità",
        p1: "Se un'autorità ce lo chiede secondo la legge, possiamo dover comunicare dati o togliere contenuti. Se la legge lo permette, ti avvisiamo.",
      },
      liability: {
        title: "Responsabilità",
        list1: {
          i1: "{app} è offerto gratis e «così com'è», in fase di prova: possono esserci errori, interruzioni o perdite di dati. Non usarlo come unico posto per informazioni importanti.",
          i2: "Non rispondiamo dei danni dovuti al servizio, salvo i casi di dolo o colpa grave e quelli che la legge non permette di escludere. Restano sempre i tuoi diritti di consumatore.",
          i3: "Se violi questi termini o la legge e qualcuno chiede a noi di risponderne, ne rispondi tu, nei limiti della legge.",
        },
      },
      changes: {
        title: "Modifiche ai termini",
        p1: "Se cambiamo questi termini aggiorniamo la data in cima. Se il cambiamento è importante te lo diciamo nell'app prima che valga. Se non sei d'accordo puoi cancellare l'account. Prima del lancio pubblicheremo una nuova versione con i dati di chi offre il servizio.",
      },
      law: {
        title: "Legge applicabile",
        p1: "Valgono la legge italiana e il GDPR. Per le controversie con un consumatore è competente il giudice del luogo in cui il consumatore abita.",
      },
      contacts: {
        title: "Contatti",
        p1: "In questa versione di prova, per domande su questi termini scrivi a chi ti ha proposto di provare {app}. Prima del lancio qui ci sarà una mail dedicata.",
      },
    },
  },
};
