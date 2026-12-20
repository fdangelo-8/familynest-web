# #555 · A22 Invito ricevuto: «Marco ti aspetta» e «Scegli il tuo colore» · requisito

Requisito dell'analista (20/12/2026). Lo raccoglie il designer insieme alla specifica grafica. Le sezioni sono citate con «§».

**Fonti.** Telefono: `docs/design/telefono/avvio/marco-ti-aspetta.png`, `scegli-il-tuo-colore.png` (Passo 5) e le tavole più recenti del web da telefono `docs/design/computer/pagine-senza-account/08-telefono-l-invito.png`, `09-telefono-il-tuo-colore.png` (Passo 11: valgono sul web). Computer: `pagine-senza-account/11-computer-l-invito.png`. Note di Fable in `avvio/note.md` e `pagine-senza-account/note.md`. Testi: `docs/strategia/testi-primo-avvio.md` §2. Risposte 18, 76, 79 e 144 di `decisioni-fable.md`; decisione 3 di #623 (pagine senza account: tema di sistema). Specifiche vicine: #546 A13 (`546-il-tuo-nest.md` §3: chi invita), #556 A23 (`556-pagine-sistema.md`: invito scaduto).

**Confine con A23 (deciso il 20/12, commento di #556).** `avvio/l-invito-e-scaduto.png` (Passo 5) è superata da mn1-49: la pagina dell'invito scaduto la costruisce A23 in `/accesso/link-scaduto?tipo=invito`. A22 ci porta le persone (§4). A22 e A23 si fanno in sequenza (stessa cartella `invito/`); A22 dopo A23, oppure A22 per primo con il ponte di §4.3.

**Cosa c'è già.** Le pagine esistono dal vecchio mockup 07 e 08: `src/app/(pubblico)/invito/[token]/route.ts`, `invito/page.tsx`, `invito/colore/page.tsx`, `invito/actions.ts`, `invito/chiudi/route.ts`, `src/components/invito/*`, `src/lib/invitations.ts`, `src/lib/invitation-preview*.ts`. A22 le ridisegna; il flusso (token in un cookie HttpOnly, accesso, colore, `accept_invitation_with_color`) resta.

## §1 Obiettivo e chi la usa

Chi riceve un link d'invito capisce in un colpo d'occhio chi lo aspetta e dove, entra con mail, Apple o Google, sceglie il suo colore ed è nel Nest. Lo usa un adulto **senza account o senza Nest**, invitato da chi organizza un Nest (A13). Nessun dato del Nest oltre a nome del Nest, nome e colore di chi invita e il suo messaggio.

## §2 Pagina «Marco ti aspetta» (`/invito`)

### §2.1 Telefono (390), tavole `08-telefono-l-invito` e `marco-ti-aspetta`

Dall'alto:

| Elemento                              | Contenuto                                                                                                                                                    | Regole                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scena                                 | Arco del marchio (tetto); sotto, il pallino di chi invita (iniziale, suo colore) e accanto un posto vuoto tratteggiato che «respira» (2,4 s, ciclo continuo) | Movimento ridotto: il posto vuoto resta fermo. Scena decorativa: `aria-hidden`; nessun nome nella scena. Senza chi invita (ha lasciato il Nest): solo il posto vuoto, al centro **(default)**                                                                                                                                                     |
| Titolo (h1, unico)                    | «{chi invita} ti aspetta in {Nest}», a capo prima di «in»                                                                                                    | Senza chi invita: «Ti aspettano in {Nest}» (come oggi, `claimLead`). `{Nest}` = `households.name` (1–60 caratteri), `{chi invita}` = `household_members.name` (1–40): mai tagliati, vanno a capo                                                                                                                                                  |
| Fumetto                               | Pallino di chi invita, sopra il nome, sotto il messaggio                                                                                                     | Solo se `invitations.message` non è vuoto **e** chi invita esiste. Messaggio su una riga logica (`oneLine`), massimo 280 caratteri (vincolo del database), mai tagliato. Senza messaggio il fumetto non c'è (domanda 1)                                                                                                                           |
| «Entra con la mail»                   | Pulsante pieno (chiaro sul fondo notte)                                                                                                                      | Porta a `/accesso`. Il cookie dell'invito resta: dopo l'accesso o la creazione dell'account `resolveDestination` porta a `/invito/colore` (comportamento di oggi)                                                                                                                                                                                 |
| «oppure»                              | Separatore con righe                                                                                                                                         | Decorativo                                                                                                                                                                                                                                                                                                                                        |
| «Entra con Apple», «Entra con Google» | Pulsanti a contorno, con i glifi                                                                                                                             | Avviano l'accesso del fornitore con `next=/invito/colore` (oggi `startOAuthSignIn`). Durante l'attesa: il pulsante toccato mostra il caricamento e il testo «Accesso con {Apple/Google} in corso», gli altri tre sono disattivati. Ritorno con errore o annullato: avviso in cima ai pulsanti con i testi di oggi (`accessErrorText`) e «Riprova» |
| Riga in fondo                         | «Invito valido ancora {N} giorni. Non serve scaricare niente: puoi restare nel browser.»                                                                     | Prima frase come oggi (`expiryLead`, giorni di calendario a Roma): N ≥ 2 → «ancora N giorni»; il giorno prima → «fino a domani alle H:MM»; l'ultimo giorno → «fino a oggi alle H:MM» (`formatTime`, fuso `Europe/Rome`). Seconda frase dalla tavola 08 (web)                                                                                      |
| Riga legale                           | «Continuando accetti i Termini d'uso e l'Informativa» con i link (oggi `LegalLine`)                                                                          | Non disegnata: resta finché A20 #553 non decide dove chi entra con Apple o Google dà i consensi (domanda 2)                                                                                                                                                                                                                                       |

Tema: fondo notte come l'accesso (nota di Fable: «il fondo notte resta su Accesso, Invito e Pronto»); in tema chiaro o scuro la scena resta notte. Misure e colori: specifica grafica.

### §2.2 Computer (≥ 900 px), tavola `11-computer-l-invito`

Due metà, come l'accesso.

- **Sinistra** (scena di giorno, decorativa): marchio, «{chi invita} ti aspetta in {Nest}.» (testo grande, **non** h1), sotto «Calendario, spesa e cose da fare di tutti: nello stesso posto.».
- **Destra**: h1 «Entra in {Nest}»; sotto «{chi invita} ti ha tenuto un posto. Scegli come entrare: ci vuole un minuto.» (senza chi invita: «Ti hanno tenuto un posto. Scegli come entrare: ci vuole un minuto.» **(default)**); il fumetto come §2.1; «Entra con la mail» pieno, «oppure», Apple, Google a contorno; riga in fondo «{validità} Preferisci il telefono? Apri lo stesso link da lì.»; riga legale come §2.1.
- Il testo «con la mail» e le azioni sono quelli del telefono: stesso comportamento.

### §2.3 Stati

| Stato                                                    | Cosa si vede                                                                                                                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Caricamento                                              | Scheletro della pagina (oggi `InviteSkeleton`, da rifare nella forma nuova): nessun nome                                                                                       |
| Errore tecnico (database o rete nel leggere l'invito)    | Pagina d'errore di oggi (`OnboardingError`) con «Riprova»; il cookie resta. Mai «scaduto» per un errore tecnico                                                                |
| Invito scaduto                                           | Non si vede qui: §4                                                                                                                                                            |
| Invito revocato, già usato, sconosciuto, o nessun cookie | Non si vede qui: §4                                                                                                                                                            |
| Persona con l'accesso fatto e **senza** Nest             | Va subito a `/invito/colore` **(default; domanda 3)**                                                                                                                          |
| Persona con l'accesso fatto, **già in questo** Nest      | Cookie cancellato, `/oggi` (oggi `/invito/chiudi?vai=oggi`)                                                                                                                    |
| Persona con l'accesso fatto, **in un altro** Nest        | Cookie cancellato, stato «Sei già in un altro Nest» di oggi (`InviteEnded` `other-nest`), invariato nei testi; forma della specifica grafica. Nessun dato del Nest dell'invito |

## §3 Pagina «Scegli il tuo colore» (`/invito/colore`)

Tavole `09-telefono-il-tuo-colore` (web) e `scegli-il-tuo-colore`. La vede chi ha fatto l'accesso, non ha un Nest e ha il cookie dell'invito.

### §3.1 Telefono

| Elemento         | Contenuto                                                                                                                                                                                                  | Regole                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Freccia indietro | Icona, nome accessibile «Indietro»                                                                                                                                                                         | Porta a `/invito` (che manda di nuovo qui chi ha l'accesso fatto: quindi, con il default della domanda 3, la freccia porta… di nuovo qui). **Default:** la freccia porta a `/invito?da=colore`, che in quel caso mostra la pagina di §2 senza rimandare; nessuna uscita dall'account (domanda 4)                                                                                                                      |
| Tacche           | Due tacche, la prima piena («colore» e «calendario»)                                                                                                                                                       | Nome accessibile «Passo 1 di 2» (componente `Steps`, `current=1 total=2`)                                                                                                                                                                                                                                                                                                                                             |
| Pallino grande   | Iniziale di chi entra (`invitee_name`), nel colore scelto                                                                                                                                                  | Cambia subito a ogni scelta. Decorativo (`aria-hidden`), il nome non è scritto sotto                                                                                                                                                                                                                                                                                                                                  |
| Titolo (h1)      | «Scegli il tuo colore»                                                                                                                                                                                     |                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Sottotitolo      | «{chi invita} ha scelto per te {il colore}: puoi {tenerlo o cambiarlo}.»                                                                                                                                   | `{il colore}` con articolo (`colorWithArticle`: il glicine, la menta, l'azzurro…); «tenerlo o cambiarlo» / «tenerla o cambiarla» secondo il genere del colore (`colorGender`). Senza chi invita: «È stato scelto per te il glicine: puoi tenerlo o cambiarlo.» / «È stata scelta per te la menta: puoi tenerla o cambiarla.» **(default)**. Il colore citato è quello dato nell'invito e non cambia mentre si sceglie |
| Colori           | I 10 colori, 4 per riga, **sempre nell'ordine di base** Corallo, Glicine, Menta, Blu, Rosa, Azzurro, Sabbia, Ardesia, Ambra, Cannella (`MEMBER_COLOR_CODES`, come A13). Nome del colore sotto ogni cerchio | All'apertura è scelto il colore dato nell'invito. I colori degli altri membri del Nest (adulti, figli, animali, altri invitati) sono spenti e non sceglibili; nome accessibile «{Colore} (già di {nome})» come oggi. Si sceglie con tocco, clic, frecce (componente `ColorChoice`). La tavola 09 ne mostra 8: valgono i 10 della tavola `scegli-il-tuo-colore` e di A13                                               |
| Nota             | «I colori spenti sono già di qualcun altro.»                                                                                                                                                               | Sempre, anche se nessun colore è spento                                                                                                                                                                                                                                                                                                                                                                               |
| «Continua»       | Pulsante pieno, fisso in fondo                                                                                                                                                                             | §3.3                                                                                                                                                                                                                                                                                                                                                                                                                  |

Non ci sono più (la tavola non li ha): il sopratitolo «Ciao {nome}», il nome sotto il pallino, «Per l'account {mail}» e «Non sei tu? Esci» (domanda 5).

### §3.2 Computer (≥ 900 px)

Non disegnata. **Default:** le due metà di §2.2, a sinistra la stessa scena (marchio e «{chi invita} ti aspetta in {Nest}.», niente altri nomi), a destra il contenuto del telefono; «Indietro» (link) e «Continua» nel piede. Misure dalla specifica grafica.

### §3.3 «Continua»

Chiama l'azione del server di oggi (`acceptInvitation`), che manda solo il colore; token dal cookie; `accept_invitation_with_color(p_token, p_color)`.

| Esito                                                | Cosa succede                                                                                                                                                                                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Riuscito                                             | Cookie cancellato; si va a `/onboarding/calendario` (passo 2 di 2). Il pulsante resta in caricamento fino al cambio di pagina                                                                                                                                |
| Nessun colore scelto (possibile dopo «colore preso») | Errore sotto i colori «Scegli un colore per continuare.», fuoco sul primo colore libero                                                                                                                                                                      |
| Colore preso nel frattempo (`23505`)                 | Avviso «{nome} ha appena preso {il colore}. Scegli un altro colore.» (senza nome: «Qualcuno ha appena preso questo colore. Scegline un altro.»); i colori presi si rileggono e si spengono; torna scelto il colore dell'invito se libero, altrimenti nessuno |
| Nest al completo                                     | Avviso con `HOUSEHOLD_FULL_MESSAGE`, «Continua» e colori disattivati                                                                                                                                                                                         |
| Rete                                                 | Avviso «Non siamo riusciti ad andare avanti. Controlla la connessione e riprova.» con «Riprova»                                                                                                                                                              |
| Server                                               | Avviso «Non siamo riusciti ad andare avanti per un problema nostro. Riprova tra qualche minuto.» con «Riprova»                                                                                                                                               |
| Invito non più valido nel frattempo                  | `/invito`, che smista (§4)                                                                                                                                                                                                                                   |
| Persona già in un Nest                               | Cookie cancellato, `/oggi`                                                                                                                                                                                                                                   |
| Sessione persa                                       | `/invito`                                                                                                                                                                                                                                                    |

Scegliere un colore non scrive niente: solo «Continua» scrive. Doppio tocco: una sola chiamata.

### §3.4 Accessi diretti

Come oggi (`invito/colore/page.tsx`): senza sessione → `/invito` (con cookie) o `/accesso`; già in un Nest → `/invito` (con cookie) o `/oggi`; senza cookie → `/onboarding`; invito non valido → §4.

### §3.5 Il passo dopo

In `/onboarding/calendario`, per chi è entrato con l'invito, le tacche diventano «Passo 2 di 2» (oggi 2 di 3: `steps = { current: 2, total: 3 }`). Riga da cambiare in `src/app/onboarding/calendario/page.tsx` nella PR di A22 (permesso del coordinatore: è un'altra area). Dopo il calendario: benvenuto del nuovo membro (#562), fuori perimetro.

## §4 Invito scaduto o non valido: dove si va

### §4.1 Regola

Ogni pagina o route di A22 che scopre che l'invito non si può usare porta a **`/accesso/link-scaduto?tipo=invito`** (A23). Nessuna pagina di A22 mostra più «Questo invito non vale più» (`InviteEnded` `expired` si toglie; resta solo `other-nest`).

| Caso                                                                       | Cookie                                                                            | Destinazione                                                                                               |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Invito **scaduto** (`pending`, `expires_at <= now()`, chi invita esiste)   | **Resta**, con il token, per 24 ore da ora (non legato alla scadenza dell'invito) | `/accesso/link-scaduto?tipo=invito`: A23 mostra il nome di chi invita e «Chiedi un link nuovo»             |
| Revocato, già usato, sconosciuto, token malformato, chi invita non c'è più | Cancellato                                                                        | `/accesso/link-scaduto?tipo=invito`: A23 mostra solo «Gli inviti valgono 7 giorni e per una persona sola.» |
| `/invito` senza cookie (e senza `?stato=altro-nest`)                       | —                                                                                 | `/accesso/link-scaduto?tipo=invito`                                                                        |

### §4.2 Dove si applica

- `src/app/(pubblico)/invito/[token]/route.ts`: 303 diretto alla destinazione, con `Cache-Control: no-store` e `Referrer-Policy: no-referrer`.
- `/invito`, `/invito/colore`, `acceptInvitation`: via `/invito/chiudi` (cancella il cookie) per i non validi; per lo scaduto redirect diretto (il cookie resta).
- `/invito/chiudi?vai=errore` porta a `/accesso/link-scaduto?tipo=invito`.

### §4.3 Ponte

Distinguere «scaduto» da «non valido» richiede la lettura di DB-8 (§7 R1). Finché non c'è, tutto va come «non valido» (cookie cancellato, stessa destinazione).

## §5 Privacy e sicurezza

- Il token non compare mai in indirizzi dopo `/invito/<token>`, log, risposte al browser, analytics, `next`.
- La pagina di §2, pubblica, riceve dal server solo: nome del Nest, nome, iniziale e colore di chi invita, messaggio, testo della validità. **Mai** nomi, iniziali o colori degli altri membri (la nota di Fable: «non mostriamo altri nomi né che cosa c'è in casa: solo chi invita»), né il nome dell'invitato, né date.
- La pagina di §3 (dopo l'accesso, senza Nest) riceve in più: nome dell'invitato, colore dell'invito, colori presi con il nome di chi li ha (per il nome accessibile). Nessuna data di nascita, nessun id.
- Tutte le pagine di A22: `noindex`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`; titolo del browser senza nomi (`pageTitle("Invito")`, `pageTitle("Scegli il tuo colore")`).
- Nessun nuovo dato personale. Il cookie del token per 24 ore dopo la scadenza serve solo ad A23 (giustificato da «Chiedi un link nuovo»).

## §6 Criteri di accettazione

Dati: ogni test crea un Nest usa e getta «Casa Bianchi» con Marco (organizza, `pomodoro`), un figlio Sofia (`salvia`), un animale Biscotto (`zafferano`) e l'invito di Laura (adulta senza account, `glicine`) fatto da Marco, con scadenza **relativa a oggi** (LEZIONI), e lo cancella alla fine. Utente V: account senza Nest. Nest B del seed: Paolo.

**Pagina «Marco ti aspetta» (telefono 390)**

- CA-i18n: tutti i testi di §2, §3 e §4 sono in `messages/it.ts`; nessun testo scritto nei componenti.
- CA-1: Dato l'invito di Laura con `expires_at` tra 6 giorni e 1 ora (Roma) e messaggio «Ho messo tutto qui: calendario, spesa, le cose dei bimbi. Entra anche tu!», quando un visitatore senza sessione apre `/invito/<token>`, allora arriva a `/invito` (l'URL non contiene il token), c'è un solo h1 «Marco ti aspetta in Casa Bianchi», il fumetto mostra «Marco» e il messaggio, e in fondo c'è «Invito valido ancora 6 giorni. Non serve scaricare niente: puoi restare nel browser.».
- CA-2: Dato CA-1, allora nell'ordine del DOM ci sono i pulsanti «Entra con la mail», «Entra con Apple», «Entra con Google», e tra il primo e il secondo il testo «oppure».
- CA-3: Dato CA-1, quando si tocca «Entra con la mail», allora l'URL è `/accesso` e il cookie `familynest_invito` c'è ancora con lo stesso valore.
- CA-4: Dato CA-3, quando V fa l'accesso con mail e password, allora arriva a `/invito/colore`.
- CA-5: Dato CA-1, quando si tocca «Entra con Google» (richiesta al fornitore intercettata), allora la richiesta di avvio porta `next=/invito/colore`, il pulsante mostra «Accesso con Google in corso» e gli altri tre pulsanti sono disattivati.
- CA-6: Dato `/invito?errore=google`, quando la pagina si apre, allora compare l'avviso con il testo d'errore di Google e «Riprova», sopra i pulsanti.
- CA-7: Dato l'invito senza messaggio, quando si apre `/invito`, allora il fumetto non c'è e il titolo resta «Marco ti aspetta in Casa Bianchi».
- CA-8: Dato l'invito il cui autore non è più nel Nest (`invited_by_member_id` nullo), quando si apre `/invito`, allora l'h1 è «Ti aspettano in Casa Bianchi», non c'è fumetto e la scena ha solo il posto vuoto.
- CA-9: Dato l'invito con `expires_at` domani alle 18:30 (Roma), quando si apre `/invito`, allora la riga inizia con «Invito valido fino a domani alle 18:30.»; con `expires_at` oggi alle 23:00 inizia con «Invito valido fino a oggi alle 23:00.».
- CA-10: Dato un Nest di 60 caratteri e un invitante di 40, quando si apre `/invito` a 390 px, allora l'h1 contiene i due nomi interi e la pagina non scorre in orizzontale.
- CA-11: Dato `prefers-reduced-motion: reduce`, quando si apre `/invito`, allora il posto vuoto non ha animazioni in corso (`getAnimations()` vuoto); senza la preferenza ne ha una.
- CA-12: Dato CA-1, allora il documento ha `noindex`, la risposta di `/invito` ha `Cache-Control` con `no-store`, e il titolo del browser non contiene «Marco», «Laura» né «Bianchi».

**Computer (1280)**

- CA-13: Dato CA-1 a 1280 px, allora l'unico h1 è «Entra in Casa Bianchi», si vedono «Marco ti ha tenuto un posto. Scegli come entrare: ci vuole un minuto.», «Marco ti aspetta in Casa Bianchi.» e «Calendario, spesa e cose da fare di tutti: nello stesso posto.», e la riga in fondo è «Invito valido ancora 6 giorni. Preferisci il telefono? Apri lo stesso link da lì.».

**Privacy e isolamento della pagina pubblica**

- CA-14: Dato CA-1, allora nessuna risposta di rete della pagina (documento, RSC, fetch) contiene «Sofia», «Biscotto», «Laura», il colore `salvia` o `zafferano`, né il token oltre alla prima richiesta `/invito/<token>`.
- CA-15: Dato Paolo (Nest B) con l'accesso fatto, quando apre il link dell'invito di Laura, allora non entra nel Nest di Marco (nessuna riga nuova in `household_members` per Paolo), il cookie è cancellato e vede «Sei già in un altro Nest»; nessuna risposta contiene «Casa Bianchi» né «Marco».
- CA-16: Dato Marco (stesso Nest) con l'accesso fatto, quando apre il link, allora arriva a `/oggi` e il cookie non c'è più.

**Scaduto e non valido**

- CA-17: Dato l'invito di Laura con `expires_at` di un'ora fa, quando si apre `/invito/<token>`, allora si arriva a `/accesso/link-scaduto?tipo=invito` e il cookie `familynest_invito` c'è, con il token e scadenza tra 23 e 24 ore.
- CA-18: Dato l'invito revocato (`status = 'revoked'`), già accettato, oppure un token di 64 caratteri esadecimali sconosciuto, oppure `abc`, quando si apre `/invito/<token>`, allora si arriva a `/accesso/link-scaduto?tipo=invito` e il cookie non c'è.
- CA-19: Dato un browser senza cookie, quando apre `/invito`, allora arriva a `/accesso/link-scaduto?tipo=invito`.
- CA-20: Dato il cookie di un invito che viene revocato dopo l'apertura, quando V tocca «Continua» su `/invito/colore`, allora arriva a `/accesso/link-scaduto?tipo=invito`, il cookie non c'è e V non è in nessun Nest.
- CA-21: Dato il codice, allora in `src/` nessun componente di A22 rende «Questo invito» seguito da «non vale più» (si cerca il testo in `src/components/invito/`).

**Errore e caricamento**

- CA-22: Dato `invitation_preview` che risponde 500 (`page.route` sul solo RPC), quando si apre `/invito`, allora compare la pagina d'errore con «Riprova», non compare «scaduto» né «non vale più», e il cookie resta.

**Pagina «Scegli il tuo colore» (telefono 390)**

- CA-23: Dato V con l'accesso fatto e il cookie dell'invito di Laura, quando apre `/invito/colore`, allora vede la freccia «Indietro», le tacche «Passo 1 di 2», un solo h1 «Scegli il tuo colore», il sottotitolo «Marco ha scelto per te il glicine: puoi tenerlo o cambiarlo.» e la nota «I colori spenti sono già di qualcun altro.».
- CA-24: Dato CA-23, allora i 10 colori hanno i nomi visibili, nell'ordine, Corallo, Glicine, Menta, Blu, Rosa, Azzurro, Sabbia, Ardesia, Ambra, Cannella; Glicine è scelto (`aria-checked="true"`); Corallo, Menta e Ambra sono disattivati con nome accessibile «Corallo (già di Marco)», «Menta (già di Sofia)», «Ambra (già di Biscotto)»; gli altri sono sceglibili.
- CA-25: Dato CA-23, quando V sceglie Azzurro, allora il pallino grande ha il colore azzurro, Azzurro è l'unico scelto, l'ordine dei colori non cambia e il sottotitolo dice ancora «il glicine».
- CA-26: Dato l'invito con il colore `salvia` libero e dato a Laura (Sofia con un altro colore), quando V apre `/invito/colore`, allora il sottotitolo è «Marco ha scelto per te la menta: puoi tenerla o cambiarla.».
- CA-27: Dato CA-25, quando V tocca «Continua», allora arriva a `/onboarding/calendario`, il cookie non c'è più, la riga di Laura in `household_members` ha `user_id` di V e colore `ceruleo`, e le righe di Marco, Sofia e Biscotto non sono cambiate.
- CA-28: Dato CA-27, allora `/onboarding/calendario` mostra «Passo 2 di 2».
- CA-29: Dato CA-23, quando un altro membro prende `ceruleo` prima che V tocchi «Continua» con Azzurro, allora compare «{nome} ha appena preso l'azzurro. Scegli un altro colore.», Azzurro è disattivato, Glicine è di nuovo scelto e V non è nel Nest.
- CA-30: Dato CA-23, quando l'azione risponde con errore di rete (connessione tolta), allora compare «Non siamo riusciti ad andare avanti. Controlla la connessione e riprova.» con «Riprova», e V non è nel Nest.
- CA-31: Dato il Nest con 10 membri al momento di «Continua», allora compare l'avviso del Nest al completo, «Continua» è disattivato e V non è nel Nest.
- CA-32: Dato CA-23, quando V tocca due volte di seguito «Continua», allora parte una sola chiamata all'azione.
- CA-33: Dato CA-23, quando V tocca «Indietro», allora vede la pagina di §2 (h1 «Marco ti aspetta in Casa Bianchi») senza essere rimandato a `/invito/colore`, e la sessione resta.
- CA-34: Dato CA-23, allora non compaiono «Ciao Laura», «Per l'account» né «Esci».
- CA-35: Dato V con l'accesso fatto e il cookie, quando apre `/invito`, allora arriva a `/invito/colore`.
- CA-36: Dato un visitatore senza sessione e senza cookie, quando apre `/invito/colore`, allora arriva a `/accesso`; dato V senza cookie, arriva a `/onboarding`.
- CA-37: Dato CA-23 a 1280 px, allora c'è un solo h1 «Scegli il tuo colore», «Indietro» e «Continua» funzionano come al telefono e a sinistra non compaiono nomi diversi da «Marco» e «Casa Bianchi».

**Comuni**

- CA-38: Dato `/invito` e `/invito/colore` a 390 e 1280 px, in tema chiaro e scuro, allora axe non trova violazioni serious o critical e c'è un solo h1.
- CA-39: Dato `/invito/colore`, quando si usa solo la tastiera, allora Tab raggiunge «Indietro», il gruppo dei colori (frecce per spostarsi, i colori spenti saltati) e «Continua», in quest'ordine.

## §7 Dati e dipendenze

**Letti:** `invitations` (`token`, `status`, `expires_at`, `message`, `invited_by_member_id`, `member_id`), `households.name`, `household_members` (`name`, `color` di chi invita, dell'invitato e, solo su §3, degli altri) — sempre tramite `invitation_preview` (anon e authenticated, solo POST). **Scritti:** solo `accept_invitation_with_color(p_token, p_color)` (invariata).

**Richiesta-db (da aggiungere a DB-8 #517, insieme ai punti di A23):**

- **R1** In `public.invitation_preview(p_token)`: nuovo valore `expired` di `invitation_preview_status` (migrazione a sé per `ALTER TYPE … ADD VALUE`, LEZIONI) per un invito `pending` con `expires_at <= now()`, invitato adulto senza account e chi invita ancora nel Nest. Con `expired` la riga porta **solo** `inviter_name`; tutte le altre colonne nulle. Revocato, accettato, sconosciuto, chi invita assente → `invalid` come oggi. Può essere la stessa lettura chiesta da A23 (punto 1 di #556): una sola fonte, a scelta dell'architetto.
- **R2** Nuova colonna in uscita `inviter_color public.member_color` (nulla se chi invita non c'è), per il pallino della scena e del fumetto. Oggi chi invita è solo nell'array `members` senza essere riconoscibile.
- **R3** (minimizzazione) `members` vuoto per chi chiama senza sessione: la pagina pubblica non deve più ricevere iniziali e colori degli altri. Resta pieno, con i nomi, per chi ha l'accesso fatto e nessun Nest (pagina del colore). Test pgTAP: anon → `members = '{}'`; utente senza Nest → pieno; utente di un altro Nest → `members` senza nomi (come oggi).
- **Test pgTAP:** `expired` con invito scaduto; `invalid` per revocato, accettato e scaduto senza chi invita; `inviter_color` uguale al colore di chi invita; nessun dato del Nest con `expired` oltre a `inviter_name`.
- Tipi in `src/types/database.ts` e `shapePreview` (`src/lib/invitation-preview-shape.ts`, file di `src/lib/`: lo aggiorna chi fa la `richiesta-condivisa` C1).

**Richiesta-condivisa:**

- **C1** `src/lib/invitation-preview-shape.ts` e `invitation-preview.ts`: tipo con `expired` (`{ status: "expired"; inviterName: string }`) e `inviterColor`; `src/lib/invitations.ts`: opzioni del cookie per un invito scaduto (24 ore da ora, `maxAge` in secondi), costante della destinazione `INVITE_ENDED_PATH = "/accesso/link-scaduto?tipo=invito"`.
- **C2** Scena «arco con posti» (pallino di chi invita e posto vuoto che respira, versione spenta per A23) se il designer la vuole nei componenti comuni: la usano A22 e A23.
- **C3** `messages/it.ts`: chiavi dell'area `invito` (CA-i18n).

**Altre pagine toccate:** `src/app/onboarding/calendario/page.tsx` (tacche 2 di 2, §3.5); test esistenti da aggiornare: `tests/e2e/invito-ingresso*.spec.ts`, `invito-condiviso.spec.ts`, `tests/a11y/invito-ingresso*.spec.ts`, `tests/visual/invito-ingresso.spec.ts` (e i riferimenti `07-*`, `08-*`), `onboarding-calendario` (`iniziale-invitato`), `tests/fixtures/invito-ingresso.ts` (ordine dei colori). Dipende da F5 #506, A23 #556 (pagina di arrivo) e DB-8 #517 (R1–R3; senza, vale il ponte di §4.3, ma CA-1, CA-8, CA-14, CA-17 richiedono R1–R3).

## §8 Domande aperte (nessuna bloccante)

1. **Il fumetto senza messaggio.** Oggi nessuna pagina salva `invitations.message` (A13 non salva il messaggio del foglio di invio), quindi il fumetto non comparirebbe mai. Default: si mostra solo se il messaggio c'è (test con messaggio messo dal test). Alternativa: un testo fisso attribuito a chi invita (sconsigliato: mette in bocca a Marco parole sue, e «le cose dei bimbi» è falso senza figli).
2. **Riga legale sotto i pulsanti.** Non disegnata, ma chi entra con Apple o Google qui crea l'account senza passare dai consensi di «Crea il tuo account» (risposta 144). Default: resta la riga «Continuando accetti…» finché A20 #553 non decide dove questi utenti danno i consensi.
3. **Chi ha già fatto l'accesso e non ha un Nest** apre `/invito`. Default: va dritto al colore (i pulsanti «Entra con…» non servono).
4. **Freccia indietro dal colore.** Con il default 3 tornerebbe al colore. Default: `/invito?da=colore` mostra la pagina dell'invito senza rimandare; nessuna uscita dall'account.
5. **«Non sei tu? Esci» tolto.** La tavola non l'ha; serviva a chi entra con l'account sbagliato. Default: si toglie come la tavola; chi ha sbagliato account esce dal profilo dopo. Alternativa: tenerlo come link piccolo sotto il sottotitolo.
6. **App negli store.** «Non serve scaricare niente: puoi restare nel browser.» non ha senso dentro l'app (Capacitor). Default: oggi la frase c'è sempre; quando esiste il modulo nativo di `src/lib/`, dentro l'app si toglie.
7. **Computer del colore** non disegnato: default due metà come la tavola 11 (§3.2).
8. **Senza chi invita** (§2.2, §3.1): testi «Ti hanno tenuto un posto…» e «È stato scelto per te…» sono miei, da confermare dal designer.
9. **Conferma della mail da un altro dispositivo.** Chi crea l'account con la mail e apre il link di conferma su un altro telefono non ha il cookie e finisce nel primo avvio (crea un Nest suo). Già così oggi; fuori perimetro di A22, da valutare in A20.
