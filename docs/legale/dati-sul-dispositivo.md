# Dati sul dispositivo: cosa resta sul telefono e nel browser

**Stato:** BOZZA per Francesco (issue #1193). Non è ancora il testo definitivo e non cambia l'app: i testi di `/privacy` si aggiornano solo dopo la sua approvazione.

**Verificato su:** codice di `main` al commit `427f401b` (31/12/2026). Le voci sotto sono lette nel codice, non nel mockup. Se il codice cambia, cambia anche questa tabella (regola di coerenza della skill `legale-privacy`).

## 1. In breve

- L'app non usa cookie di pubblicità o di statistica, né strumenti di terzi. Tutto quello che salva sul dispositivo è tecnico: serve a far funzionare l'app o a ricordare una scelta della persona.
- I dati letti dal Nest e salvati sul dispositivo sono solo due: la **copia di Oggi** e la **coda degli impegni scritti senza rete**. Stanno nel database IndexedDB `familynest-device`, solo nell'app installata e solo se all'accesso la persona non ha acceso «Questo telefono non è solo mio».
- C'è un terzo caso che può contenere dati della famiglia: le **ricerche recenti** (§2.3). Sono testo libero scritto dalla persona, quindi possono contenere il nome di un figlio o il titolo di un impegno (per esempio «nuoto Sofia»). Restano anche nel browser normale, non solo nell'app installata, fino all'uscita.
- La pagina `/privacy` (versione di prova, PR #1235) descrive già quasi tutto, compreso l'id dell'account salvato accanto alla copia di Oggi (#1192). Ho trovato **sette imprecisioni**, elencate al §4, con il testo corretto al §5.
- Per nessuna voce serve il consenso, e quindi nemmeno il banner. Serve però informare, e l'informativa lo fa. Un punto resta un'interpretazione e lo segnalo al §6: la copia di Oggi.

## 2. Tabella voce per voce

Legenda della colonna «Consenso»: **No (art. 122)** vuol dire che vale l'esenzione dell'art. 122, comma 1, del Codice privacy per gli strumenti strettamente necessari a un servizio chiesto dalla persona. Il ragionamento è al §3.

### 2.1 Dati della famiglia (IndexedDB `familynest-device`)

| Voce                           | Cosa contiene                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Perché                                                            | Dove e quando si scrive                                                                                                                                                                                        | Durata                                                              | Quando si cancella                                                                                                                                                                                                                                                                                                                                                                                          | Consenso                            |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `snapshot` › voce `today`      | La copia di Oggi (formato `TodaySnapshotV1`): persone che compaiono nelle righe e chi usa l'app (nome, colore, iniziali, figli compresi); impegni di oggi e di domani con titolo, riga di dettaglio e persone, per le due lenti Io e Nest; riquadri Da fare, Spesa e Scadenze. Accanto, fuori dalla copia, l'id dell'account (`userId`, #1192). Dentro la copia anche l'id del Nest e del membro. Niente note, niente profilo dei figli, niente date di nascita, niente token | Mostrare Oggi quando manca la rete o la lettura è lenta           | Solo nell'app installata, solo senza «Questo telefono non è solo mio» (`canKeepLocalCopy()`), solo con una sessione salvata. Si riscrive dopo ogni lettura riuscita di Oggi (`src/components/oggi/useOggi.ts`) | Fino al primo tra mezzanotte (ora di Roma) e 12 ore dal salvataggio | Copia scaduta: non si mostra e si cancella alla lettura successiva, cioè alla prossima apertura dell'app. Sempre: «Esci», eliminazione dell'account, apertura di `/accesso`, accettazione di un invito, accensione di «Questo telefono non è solo mio», lettura che risponde «non autenticato» o «non membro», copia di un altro account o di un altro Nest (`clearDeviceData()`, `src/lib/device-data.ts`) | No (art. 122), con il dubbio del §6 |
| `queue` (una voce per impegno) | Gli impegni scritti senza rete: argomenti di `create_event` (titolo, orari, persone, visibilità, luogo, note, chi accompagna e chi riprende, promemoria), id del Nest e del membro, un codice casuale della richiesta, l'ora di creazione. Al massimo 50 voci. Niente token                                                                                                                                                                                                   | Inviare l'impegno che la persona ha salvato, appena torna la rete | Come sopra, quando la persona preme «Salva» senza rete (`src/components/aggiungi/EventSheet.tsx`)                                                                                                              | Fino all'invio, al massimo 7 giorni                                 | Inviata: subito. Rifiutata dal server, o tolta con «Annulla»: subito (nota sotto). Più di 7 giorni: al primo tentativo di invio, non a ogni apertura (nota sotto). Sempre: gli stessi casi della riga sopra                                                                                                                                                                                                 | No (art. 122)                       |

Nota sulla coda (`src/lib/offline-send.ts` e `src/lib/offline-queue.ts`):

- **Rifiutata dal server:** se il server risponde con un rifiuto che non è un problema di rete o di accesso, la voce si toglie subito (`removePending`) e la persona vede un messaggio con il titolo dell'impegno.
- **«Annulla»:** la voce si toglie subito (`undoQueued`, poi `cancel`). Se era già partita, si cancella anche l'impegno creato sul server.
- **Più di 7 giorni:** la pulizia sta in `flushQueue`, che parte solo da `DeviceDataWatch`, montato solo nell'area con account (`src/app/(app)/layout.tsx`). Parte quando l'app si carica con la rete oppure, se l'app era già aperta, quando torna in primo piano, quando torna la rete o quando cambia la coda. `flushQueue` toglie le voci scadute prima di controllare la connessione, quindi con l'app già aperta la pulizia gira anche senza rete. È la stessa regola della scheda T4 del registro: «si cancella al successivo tentativo di invio». Aprendo l'app senza rete compare `/senza-rete`, che non avvia la pulizia: la voce scaduta non parte, ma resta sul telefono finché l'app non si riapre con la rete o la persona esce. La copia di Oggi invece sì: `/senza-rete` la legge e toglie quella scaduta.

Il widget e la schermata di blocco (N4, #595) non esistono ancora. Quando arrivano, questa tabella va rifatta (§6).

### 2.2 Copia della pagina «Senza rete» (Cache Storage)

| Voce                  | Cosa contiene                                                                                                                                                 | Perché                                   | Dove e quando si scrive                                                                                                                                                                      | Durata                        | Quando si cancella                                                                                                               | Consenso      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `fn-shell-<versione>` | La pagina «Senza rete» e i file per disegnarla (stili, caratteri, `favicon.ico`), scaricati senza cookie. Nessun dato della famiglia, nessuna pagina dell'app | Mostrare una pagina quando manca la rete | In **ogni browser** che apre FamilyNest nella versione di produzione, tranne la lista desideri pubblica (`src/components/ui/RootDocument/AppInstallSetup.tsx`). Non solo nell'app installata | Fino alla versione successiva | Quando arriva una versione nuova dell'app; oppure cancellando i dati del sito dal browser. Non con «Esci»: non ha dati personali | No (art. 122) |

### 2.3 Memoria del browser che resta (`localStorage`)

| Chiave                                                            | Cosa contiene                                                                                                                                        | Perché                                            | Durata         | Quando si cancella                                                                                | Consenso                 |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------- | ------------------------ |
| `familynest:recent-searches:<id account>`                         | Le ultime 3 ricerche (fino a 100 caratteri l'una). L'id dell'account è nel nome della chiave, così un'altra persona sullo stesso browser non le vede | Riproporre le ricerche recenti                    | Finché si esce | «Esci», eliminazione dell'account, apertura di `/accesso` e gli altri casi di `clearDeviceData()` | No (art. 122)            |
| `casa.view`                                                       | La parola «persona» o «scadenza»                                                                                                                     | Ricordare la vista scelta in Casa · Da fare       | Finché si esce | Come sopra                                                                                        | No (art. 122)            |
| `familynest:news-cache`                                           | Una copia dei testi delle novità dell'app, uguali per tutti                                                                                          | Mostrare le novità senza rileggerle               | Finché si esce | Come sopra                                                                                        | No (art. 122)            |
| `single-letter-shortcuts`                                         | Il valore `off`, se la persona spegne le scorciatoie da tastiera                                                                                     | Ricordare una scelta                              | Senza scadenza | Riaccendendo le scorciatoie o cancellando i dati del sito                                         | No (art. 122)            |
| `toast-length`                                                    | Il valore `long`, se la persona chiede messaggi più lunghi (#1209)                                                                                   | Ricordare una scelta di accessibilità             | Senza scadenza | Spegnendo la scelta o cancellando i dati del sito                                                 | No (art. 122)            |
| `fn-accesso-entrata`                                              | Il valore `1`: l'animazione d'ingresso della pagina di accesso è già stata vista                                                                     | Non ripeterla                                     | Senza scadenza | Solo cancellando i dati del sito (resta di proposito anche dopo «Esci», #553)                     | No (art. 122)            |
| `fn-splash-v1`                                                    | Tre valori senza dati personali: ultima volta che l'app è andata in secondo piano, giorno dell'ultima schermata d'avvio lunga, versione              | Decidere quale schermata d'avvio mostrare         | Senza scadenza | Solo cancellando i dati del sito                                                                  | No (art. 122)            |
| `install-invite`                                                  | Numero di visite, ora dell'ultima, se è stato toccato «Non adesso» o se l'icona è stata aggiunta. Niente nomi né id                                  | Non riproporre troppo spesso «Tieni … sulla Home» | Senza scadenza | Solo cancellando i dati del sito                                                                  | No (art. 122), vedi nota |
| `familynest.wishlist.giver-key`, `familynest.wishlist.giver-name` | Sul dispositivo di **chi regala** (pagina pubblica `/desideri/<codice>`): un codice casuale e il nome che ha scritto                                 | Riproporre il nome e mostrare «Lo regali tu»      | Senza scadenza | Solo cancellando i dati del sito                                                                  | No (art. 122)            |

Nota su `install-invite`: si scrive in ogni pagina dell'area con account, in qualunque browser, anche prima di installare l'app (`src/app/(app)/layout.tsx`). È tecnico solo se resta legato all'invito a installare: non va mai usato per statistiche. Oggi è così.

### 2.4 Memoria della scheda (`sessionStorage`, sparisce chiudendo la scheda)

| Chiave                       | Cosa contiene                               | Perché                                                                          | Quando si cancella                                          | Consenso      |
| ---------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------- |
| `familynest.lens`            | «io» o «nest»                               | Tenere la lente scelta                                                          | Chiudendo la scheda e con `clearDeviceData()`               | No (art. 122) |
| `fn-accesso-mail`            | La mail scritta nella pagina di accesso     | Portarla nella pagina di iscrizione o di recupero senza metterla nell'indirizzo | Appena letta, chiudendo la scheda e con `clearDeviceData()` | No (art. 122) |
| `familynest.arrival-toast`   | Il tipo di messaggio da mostrare all'arrivo | Mostrare un messaggio dopo un cambio di pagina                                  | Appena letto, o chiudendo la scheda                         | No (art. 122) |
| `familynest:search-from-app` | Il valore `1`                               | Sapere che la ricerca è stata aperta dall'app                                   | Appena letto, o chiudendo la scheda                         | No (art. 122) |
| `fn-splash-launch`           | Il valore `1`                               | Mostrare la schermata d'avvio solo al primo caricamento                         | Chiudendo la scheda                                         | No (art. 122) |

### 2.5 Cookie

I cookie sono già elencati in `/privacy` (sezione «Cookie e memoria del dispositivo», sottosezione «Cookie»). Li ho confrontati con il codice e corrispondono, con un'eccezione (differenza 7 del §4): sessione `sb-…` (compreso il cookie `sb-…-code-verifier` dell'accesso con Google o Apple, coperto dal prefisso), `fn-telefono-condiviso`, `familynest_invito` (24 ore), `familynest_recupero` (15 minuti), `fn-dopo-conferma` (1 ora), `link_indirizzo_richiesto` (24 ore), `fn-calendar-oauth` (10 minuti) e `fn-calendar-link` (2 minuti), `familynest_aspetto` (un anno). La durata di 400 giorni della sessione è quella predefinita della libreria di Supabase: il codice dell'app non la imposta, quindi va ricontrollata se si cambia versione della libreria.

L'eccezione: `/privacy` dice che con «Questo telefono non è solo mio» la sessione finisce quando si chiude il browser. Il codice la chiude anche **12 ore dopo l'accesso**, se il browser resta aperto (`src/lib/auth/shared-session-limit.ts` e `src/lib/auth/enforce-shared-limit.ts`, che manda a `/auth/scaduta`). Le 12 ore si contano dall'ora dell'accesso scritta nel token verificato, non da un cookie. È una misura in più a favore della persona, ma l'informativa la deve dire, perché è un tempo di conservazione della sessione (art. 13, par. 2, lett. a GDPR).

Niente dati della famiglia nei cookie: il commento di `src/lib/device-store.ts` e la scheda T4 del registro lo dicono, e il codice lo rispetta.

### 2.6 Cosa resta solo in memoria (non è archiviazione)

Le spunte in attesa di Da fare e Spesa (`src/lib/pending-checks.ts`), il testo passato ad «Aggiungi» (`src/lib/add-text-handoff.ts`) e il Nest e il membro della coda (`src/lib/offline-identity.ts`) vivono solo nella memoria della pagina e spariscono quando la pagina si chiude. Non sono «archiviazione nel dispositivo» nel senso dell'art. 122 e non vanno in informativa.

## 3. Serve il consenso? Qualificazione giuridica

**Regola (obbligatoria).** L'art. 122, comma 1, del Codice privacy (d.lgs. 196/2003) chiede il consenso per archiviare informazioni nel dispositivo o accedervi, salvo che l'archiviazione sia strettamente necessaria al fornitore di un servizio esplicitamente richiesto dall'utente per erogare quel servizio. La regola vale per qualsiasi tecnica, non solo per i cookie: lo dicono le linee guida del Garante su cookie e altri strumenti di tracciamento del 10/06/2021 e le linee guida EDPB 2/2023 sull'ambito tecnico dell'art. 5, par. 3, della direttiva ePrivacy, che citano anche il deposito locale del browser. Quindi IndexedDB, `localStorage`, `sessionStorage` e Cache Storage rientrano nella regola, come i cookie.

**Esenzione.** Per capire cosa è «strettamente necessario» il riferimento europeo è il parere 04/2012 del Gruppo articolo 29 sull'esenzione dal consenso per l'uso di cookie (WP194): sono esenti, tra gli altri, gli strumenti che ricordano ciò che l'utente ha inserito o scelto, quelli di autenticazione per la durata della sessione e quelli che personalizzano l'interfaccia su scelta dell'utente.

**Applicazione a FamilyNest.**

| Gruppo                                                                                                    | Esito                                                                                                               |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Coda senza rete                                                                                           | Esente con certezza ragionevole: la persona preme «Salva» e chiede proprio che l'impegno parta appena torna la rete |
| Copia di Oggi                                                                                             | Esente secondo un'interpretazione ragionevole, non scontata (§6)                                                    |
| Pagina «Senza rete»                                                                                       | Esente: senza la copia il browser non ha niente da mostrare quando manca la rete. Nessun dato personale             |
| Preferenze (`casa.view`, lente, scorciatoie, `toast-length`, aspetto)                                     | Esenti: ricordano una scelta della persona (WP194, cookie di personalizzazione dell'interfaccia)                    |
| Segni tecnici (`fn-accesso-entrata`, `fn-splash-*`, `install-invite`, `arrival-toast`, `search-from-app`) | Esenti: fanno funzionare l'interfaccia, senza dati personali e senza uso statistico                                 |
| Ricerche recenti                                                                                          | Esenti: ricordano ciò che la persona ha scritto, per lei sola                                                       |
| Chi regala (lista desideri)                                                                               | Esente: serve a mostrare a chi regala la sua prenotazione, che ha chiesto lui                                       |

**Cosa resta obbligatorio anche senza consenso.** Informare. Lo chiedono l'art. 13 GDPR (finalità e periodo di conservazione, par. 1 lett. c e par. 2 lett. a) e le linee guida del Garante del 10/06/2021, che chiedono di dire nell'informativa quali strumenti tecnici si usano. Il banner non serve finché ci sono solo strumenti tecnici (stesse linee guida).

**Base giuridica per i dati personali dentro questi strumenti.** Art. 6, par. 1, lett. b) GDPR: esecuzione del servizio chiesto dall'adulto che usa l'app. È il trattamento T3 del registro, con la scheda T4 «Dati sul dispositivo» già scritta in `registro-trattamenti.md`. Nessun trattamento nuovo, nessun fornitore nuovo: i dati non lasciano il dispositivo.

## 4. Differenze tra `/privacy` e il codice

Il testo di `/privacy` è in `src/components/legale/messages/it.ts`, chiave `cookies`. È già corretto sui punti grossi. Restano queste sette differenze, nessuna grave.

| N.  | Dove                                            | Cosa dice oggi                                                           | Cosa fa il codice                                                                                                                  | Gravità                                                                   |
| --- | ----------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1   | «Memoria del browser», punto 3                  | Elenca scorciatoie, benvenuto e schermata d'avvio                        | Manca la scelta «messaggi più lunghi» (`toast-length`, #1209), che la scheda T4 del registro cita già                              | Bassa: preferenza senza dati personali                                    |
| 2   | «Sul tuo telefono», punto 1                     | «Se aggiungi l'app alla schermata Home, il telefono conta le tue visite» | Le visite si contano in ogni browser, anche sul computer e prima di installare: servono proprio a decidere quando proporre l'icona | Bassa, ma è una frase inesatta                                            |
| 3   | «Sul tuo telefono», punto 2                     | La copia della pagina «Senza rete» è descritta come cosa del telefono    | Si salva in ogni browser che apre l'app, anche sul computer                                                                        | Bassa: nessun dato personale                                              |
| 4   | «Sul tuo telefono», punto 3, impegni senza rete | «Gli impegni che scrivi senza rete»                                      | Dentro c'è tutto l'impegno, anche luogo, note, chi accompagna e chi riprende i figli, promemoria                                   | Media: le note e «chi riprende» dicono dove sarà un bambino. Meglio dirlo |
| 5   | «Sul tuo telefono», punto 3, copia di Oggi      | «Il codice del tuo account, per controllare che la copia sia tua»        | Ci sono anche il codice del Nest e del membro, nella copia e in ogni impegno in coda                                               | Bassa: identificativi tecnici, non accessi                                |
| 6   | «Sul tuo telefono», punto 3, impegni senza rete | «[…] si cancellano alla prima apertura dell'app» (dopo 7 giorni)         | La pulizia parte al primo tentativo di invio con la rete. Aprendo l'app senza rete compare `/senza-rete`, che non la avvia         | Media: una voce scaduta, con luogo e «chi riprende», resta oltre 7 giorni |
| 7   | «Cookie», punto 1, sessione                     | Con «Questo telefono non è solo mio» finisce «quando chiudi il browser»  | Finisce anche 12 ore dopo l'accesso, se il browser resta aperto                                                                    | Bassa: il codice protegge più di quanto dice il testo                     |

La differenza 6 tocca anche un'altra sezione di `/privacy`: in «Per quanto tempo li teniamo», il punto «Sul telefono» dice «gli impegni scritti senza rete fino a quando partono, al massimo 7 giorni». Per lo stesso motivo una voce scaduta può restare più di 7 giorni. La frase corretta è al §5.2.

La #1192 (id dell'account accanto alla copia di Oggi), segnalata nel commento della issue, è **già** scritta in `/privacy` e nella scheda T4 del registro. Non c'è niente da aggiungere.

## 5. Frasi proposte

Testo per lo sviluppatore, da usare **solo dopo l'approvazione di Francesco**. Cambiano solo i punti segnati; il resto della sezione resta com'è.

### 5.1 `/privacy`, «Cookie e memoria del dispositivo»

**«Memoria del browser», punto 3 (sostituisce l'attuale, differenza 1):**

> Se hai acceso o spento le scorciatoie da tastiera e se hai chiesto messaggi più lunghi, e due segni senza dati tuoi: che hai già visto la pagina di benvenuto e quando hai visto l'ultima volta la schermata d'avvio.

**«Memoria del browser», due punti nuovi in coda (differenze 2 e 3, spostati qui da «Sul tuo telefono»):**

> Quante volte apri {app} e se hai toccato «Non adesso» o hai aggiunto l'icona alla schermata Home, per non riproporti l'invito troppo spesso. Sono solo numeri e date: niente nome, niente dati tuoi, e non ci arrivano.

> Una copia della pagina «Senza rete» e dei file per disegnarla, per mostrarla quando manca la connessione. Dentro non c'è niente della tua famiglia. Si aggiorna a ogni nuova versione dell'app.

**«Sul tuo telefono, nell'app installata»:** si tolgono i punti 1 e 2 (spostati sopra). Il punto 3 diventa:

> Se usi {app} come app installata e all'accesso non hai acceso «Questo telefono non è solo mio», il telefono tiene due cose, per mostrarti la giornata e farti scrivere un impegno anche senza rete:
>
> - una copia di Oggi: gli impegni di oggi e di domani, le cose da fare, la spesa e le scadenze, con i nomi delle persone del {nest}, figli compresi, e i codici del tuo account e del tuo {nest}, per controllare che la copia sia tua. La copia vale fino a mezzanotte, e al massimo per 12 ore. Quando è scaduta non si vede più e si cancella la prima volta che riapri l'app;
> - gli impegni che scrivi senza rete, con tutto quello che hai scritto: titolo, orari, persone, luogo, note, chi accompagna e chi riprende, promemoria. Partono appena torna la rete. Se tocchi «Annulla», o se non possiamo salvarli, si cancellano subito. Se dopo 7 giorni non sono partiti, non partono più e si cancellano, al più tardi la prima volta che apri l'app con la rete.

I punti 4, 5, 6 e 7 restano uguali.

**«Cookie», punto 1, sessione (sostituisce l'attuale, differenza 7):**

> Sessione (<code>sb-…</code>): ti tiene dentro dopo l'accesso. Dura finché esci, al massimo 400 giorni. Se all'accesso accendi «Questo telefono non è solo mio», finisce quando chiudi il browser, e comunque 12 ore dopo l'accesso. Un cookie ricorda questa scelta (<code>fn-telefono-condiviso</code>).

### 5.2 `/privacy`, «Per quanto tempo li teniamo»

**Punto «Sul telefono» (sostituisce l'attuale, differenza 6):** oggi dice «al massimo 7 giorni» per gli impegni scritti senza rete, ma una voce scaduta può restare di più se l'app non si riapre con la rete.

> <b>Sul telefono:</b> la copia di Oggi fino a mezzanotte, al massimo 12 ore; gli impegni scritti senza rete, finché non partono. Dopo 7 giorni non partono più e si cancellano, al più tardi la prima volta che apri l'app con la rete. In ogni caso si cancellano quando esci.

### 5.3 Per `cookie.md` (quando si scrive)

`cookie.md` non esiste ancora (#1193, punto 2). Quando si scrive, può prendere le tabelle del §2 così come sono, con una colonna «Tipo» (cookie, IndexedDB, Cache Storage, `localStorage`, `sessionStorage`) e «nostro» per ogni riga: non ci sono strumenti di terzi. La frase d'apertura proposta:

> {app} usa solo strumenti tecnici, che salvano sul tuo dispositivo ciò che serve a far funzionare l'app o a ricordare una tua scelta. Non usiamo cookie o altri strumenti di pubblicità, di statistica o di terzi. Per questo non ti chiediamo il consenso e non vedi un banner (art. 122 del Codice privacy; linee guida del Garante del 10 giugno 2021).

## 6. Rischi e punti da verificare

1. **Copia di Oggi e consenso.** L'esenzione dell'art. 122 è un'interpretazione ragionevole, non una certezza: la persona non chiede la copia premendo un bottone, la riceve perché ha installato l'app. A favore: la copia serve solo alla funzione senza rete dell'app che ha scelto di installare, non lascia il telefono, dura al massimo 12 ore, contiene solo ciò che Oggi già le mostra e si spegne con «Questo telefono non è solo mio». **Consiglio una verifica professionale** prima del lancio, perché un errore qui vorrebbe dire uno strumento senza consenso su dati di minori. Se il professionista non è d'accordo, la soluzione più semplice è una scelta esplicita al primo avvio dell'app installata («Tieni Oggi sul telefono anche senza rete»), spenta finché la persona non la accende.
2. **Dove sarà un bambino.** La copia e la coda possono dire dove sarà un figlio e chi lo riprende, oggi e domani. Chi ha il telefono sbloccato può leggerle. Le misure ci sono (12 ore, 7 giorni, cancellazione a ogni uscita, niente token), ma IndexedDB nel browser non è cifrato dall'app: la protezione è il codice di blocco del telefono. Va nella DPIA quando si scrive (#1193, punto 4). La frase «Proteggi il telefono con un codice di blocco» in `/privacy` è la misura informativa giusta e va tenuta.
3. **Widget e schermata di blocco (N4, #595).** Mostrano dati fuori dall'app, anche a telefono bloccato. L'esenzione del punto 1 lì non regge allo stesso modo. Serve un nuovo controllo legale sulla PR del widget, e questa bozza va aggiornata.
4. **Chi regala.** Nome e codice di chi regala restano nel suo browser senza scadenza. È lecito (lo ha scritto lui, per sé, e l'informativa lo dice), ma una scadenza sarebbe più coerente con il principio di limitazione della conservazione (art. 5, par. 1, lett. e GDPR). **Consigliato, non obbligatorio:** per esempio cancellarli 30 giorni dopo l'occasione, come la prenotazione sul server.
5. **Durata della sessione (400 giorni).** Dipende dalla libreria di Supabase, non da una scelta scritta nel codice. **Consigliato:** fissarla nel codice, così l'informativa resta vera anche se la libreria cambia.

## 7. Domande per Francesco

1. Approvi le frasi del §5.1? Se sì, lo sviluppatore aggiorna `src/components/legale/messages/it.ts` in una PR a parte.
2. Vuoi far verificare a un professionista l'esenzione dal consenso per la copia di Oggi (§6, punto 1)? Se preferisci non aspettare, la scelta più prudente è chiedere il permesso al primo avvio dell'app installata.
3. Vuoi una scadenza per nome e codice di chi regala (§6, punto 4)? Proposta: 30 giorni dopo l'occasione.
4. Vuoi fissare nel codice la durata della sessione (§6, punto 5)? Se sì, va scritta in una issue per lo sviluppatore.
