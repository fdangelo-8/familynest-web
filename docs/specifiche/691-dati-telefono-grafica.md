# #691 · F7b Dati sul telefono: copia di Oggi e coda senza rete · specifica grafica

Designer, 09/12/2026. Si legge con la issue #691 (requisito, CA-1…CA-24, domande 1–8) e con le specifiche già unite: `534-oggi-grafica.md` (§2 «Web da telefono», §3 stati, §4 testi), `507-splash-scena-grafica.md` (§5 scheletro, §6 avvisi di rete), `535-aggiungi-grafica.md` (§3, §4), `537-calendario-settimana-grafica.md` (§2, §3), `538-calendario-giorno-grafica.md`, `536-impegno-grafica.md` (stati senza rete). Qui c'è solo quello che le tavole e quelle specifiche non dicono. F7b è quasi tutta logica: le parti visibili sono pochi messaggi, la riga «In attesa di connessione» e la scelta di quale avviso mostrare. Nessun colore, token, icona o classe nuova.

## 1. Tavole che valgono

| Momento                                          | Tavola                                        | Nota                                                                                                               |
| ------------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Oggi dalla copia, senza rete (app installata)    | `telefono/ritocchi-p6/rt1-23`                 | Avviso bordato sotto i conti con l'ora della copia. È lo stato «Senza rete, con dati salvati» di 534 §3.           |
| Oggi dalla copia, rete lenta                     | `rt1-22`                                      | Riga `SlowNotice` di 507 §6 con l'ora della copia.                                                                 |
| Niente copia valida, senza rete (app installata) | `rt1-24`                                      | Pagina «Senza rete» di F7a, forma installata. F7b non la cambia.                                                   |
| Impegno salvato senza rete, riga in coda         | `telefono/decisioni-p8/ap1-43` (decisione 93) | Avviso bordato in cima, la riga ha «In attesa di connessione» al posto della seconda riga.                         |
| Scheda del browser senza rete                    | `computer/web-da-telefono/11` e `08`          | «Qui serve la connessione» (F7a). Nella scheda non c'è copia né coda: tutto quello che segue vale solo installata. |
| Computer, Oggi senza rete                        | `computer/oggi/07`                            | Avviso a fondo pieno con «Riprova», come disegnato (534 §3). Il testo cambia se non c'è la coda: §4, domanda 2.    |

## 2. Dove compare cosa

F7b fornisce i dati (copia e coda); le pagine li mostrano con i loro componenti. Riepilogo, perché tutte le pagine facciano la stessa cosa:

| Superficie                                 | Chi la disegna     | Cosa porta F7b                                                                                  |
| ------------------------------------------ | ------------------ | ----------------------------------------------------------------------------------------------- |
| Oggi dalla copia nella pagina «Senza rete» | A1 (#534)          | La copia valida e la sua ora (`savedAt`). Finché A1 non è unita resta la forma `rt1-24` di F7a. |
| Riga «In attesa di connessione»            | A1, A4, A5, A6     | `listPending("create_event")` ed evento `offline-queue-changed`. Aspetto unico: §3.3.           |
| Avviso bordato «Senza rete»                | ogni pagina        | Nessun dato nuovo; il testo cambia con `canKeepLocalCopy()` (§4.1).                             |
| Messaggio dopo «Salva» senza rete          | A2 (#535), punto 7 | Toast con «Annulla» (§4.2).                                                                     |
| Messaggi della coda (rifiutato, scaduto)   | guscio di `(app)`  | Toast globali, uno alla volta (§3.5).                                                           |
| Coda piena, telefono non adatto            | A2 (#535)          | Avviso d'errore dentro il foglio (§3.4).                                                        |

## 3. Stati

### 3.1 Copia di Oggi

| Stato                                                      | Cosa si vede                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Copia valida, senza rete                                   | `rt1-23`: Oggi completo dalla copia (scena, saluto con il nome, conti, giornata, riquadri come li mette A1), avviso bordato sotto i conti con l'ora `savedAt` in `Europe/Rome` («8:10»). Niente scheletro. L'indirizzo resta quello chiesto (F7a).                                                                                                                                                                                                                                                                                                                                    |
| Copia valida, rete lenta (oltre 2 s)                       | `rt1-22`: la copia subito, riga «Aggiorno…» di 507 §6 con l'ora della copia; all'arrivo dei dati la riga sfuma e le righe cambiano al loro posto, senza scheletro e senza spostare la pagina.                                                                                                                                                                                                                                                                                                                                                                                         |
| Copia valida, aggiornamento non riuscito con la rete       | `og1-13` di 534 (avviso d'errore pieno con «Riprova»), con l'ora della copia.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Copia scaduta, di un altro giorno, di un altro Nest        | Per chi guarda è come «niente copia»: `rt1-24` senza rete, scheletro con la rete. La copia non si vede mai, nemmeno per un fotogramma: `readTodaySnapshot` decide prima del primo disegno del contenuto; fino ad allora resta quello che c'è (splash nell'app, scheletro di 507 §5).                                                                                                                                                                                                                                                                                                  |
| Copia valida su un indirizzo diverso da `/oggi`            | Default domanda 6: la pagina «Senza rete» mostra la forma `rt1-24` di F7a (la data e «Riprova»); con la barra in basso si va a Oggi, e lì si vede la copia. Nessun pulsante nuovo.                                                                                                                                                                                                                                                                                                                                                                                                    |
| Controlli di Oggi che senza rete non possono fare niente   | Regola di `web-da-telefono/08`: mai un pulsante che non risponde. Il + della giornata apre Aggiungi (la coda funziona). La spunta nei riquadri e «Personalizza» seguono 534: la spunta va nella coda delle spunte in memoria di oggi (534 §1 e «Spunta»), «Salva» di Personalizza è disabilitato con la riga d'aiuto (534 grafica §3 «Disabilitato»). Gli altri controlli che senza rete non vanno (per esempio la lente se la copia ne ha una sola) mostrano al tocco il toast generico «Serve la rete: riprova appena torna.» (§4.3). Mai disabilitati in grigio senza spiegazione. |
| Uscita, sessione scaduta, tolto dal Nest, invito accettato | Niente di nuovo da vedere: `clearDeviceData()` gira prima di qualsiasi disegno; si vede solo la pagina d'arrivo (`/accesso` o la cornice senza Nest). Nessun messaggio sulle cose cancellate (default domanda 4).                                                                                                                                                                                                                                                                                                                                                                     |

### 3.2 Avviso «Senza rete» sulle pagine

- **Telefono e tablet in verticale, app installata:** avviso **bordato** di 507 §6 (`.avviso--bordato` + `.avviso--offline`, prop `bordered` di `Alert`): fondo, filo e raggio come nella descrizione unica di `.avviso--bordato` in `.claude/skills/design-system/riferimento/componenti.md` («Pezzi condivisi di B6 · Proposte», `Alert bordered`), icona `wifi-off` 20 in `--color-inchiostro`, testo 400 `--text-corpo-*` `--color-inchiostro`, padding `--space-4`, `--space-3` tra icona e testo, senza «Riprova», senza lead. Posizione: Oggi sotto i conti (`rt1-23`); calendario sotto la testa del periodo, sopra le righe (`ap1-43`); Impegno sotto la testata (536, con il testo di §4.1).
- **Computer (da 900 px) e tablet in orizzontale:** su Oggi l'avviso a fondo pieno di `computer/oggi/07` sotto i conti, sopra «La giornata», come nella tavola, con «Riprova» `.lk2` in linea (534 §3). Sulle altre pagine del computer vale l'avviso che deciderà la loro specifica del computer (per il calendario A4c, #671; la 537 vale sotto i 900 px).
- **Impegno senza rete (al lancio):** la coda ha solo `create_event` (requisito, punto 6). Quindi «Modifica», «Cambia» ed «Elimina» non vanno in coda: al tocco mostrano il toast `offline.needsNetwork` (§4.3) e non cambiano niente. L'avviso non promette modifiche che non partono (§4.1, default domanda 8).
- Compare quando `navigator.onLine` diventa falso o una lettura risponde con stato 0; sparisce all'evento `online` dopo la prima lettura riuscita. Entrata e uscita in dissolvenza `--durata-rapida`; il contenuto sotto si sposta senza animazione. Con movimento ridotto la stessa dissolvenza (decisione del 13/11).
- Un solo avviso di rete per pagina: «Senza rete» vince su «Aggiorno…»; l'avviso d'errore di aggiornamento compare solo con la rete.

### 3.3 Riga «In attesa di connessione»

Da `ap1-43`, uguale in Oggi, Giorno, Settimana e nell'elenco del giorno del Mese:

- È una riga impegno 2.0 (537 §2) con i dati della voce in coda: ora, titolo, pallini delle persone scelte. La **seconda riga** (chi porta, luogo, «Fino alle…») è sostituita da «In attesa di connessione», 400 `--text-nota-*` `--color-inchiostro-2`, come la seconda riga delle righe salvate (`.riga-impegno__seconda`, #1217), nessuna icona (la PNG non ne ha).
- Si ordina con le altre per ora. Se l'ora è già passata segue la regola delle righe passate (ora e titolo `--color-inchiostro-2`, peso 400). Nei conti di Oggi («2 impegni», «restano 2 impegni») conta come le altre; nel Mese il punto del giorno compare come per un impegno salvato.
- **Non si tocca** (default domanda 3): non ha ancora un id sul server, quindi non apre il dettaglio. È un elemento statico: niente `<a>` né `<button>`, nessun fuoco, nessun fondo al passaggio del mouse, nessuna freccia. Per toglierla resta «Annulla» del toast.
- Quando la voce parte e riesce, la riga resta dov'è e la seconda riga torna quella vera (dati riletti); da quel momento si tocca come le altre. Nessun movimento, nessun toast (si vede), solo l'annuncio di §6.
- Mentre l'invio è in corso o si riprova dopo un 5xx la riga non cambia: niente rotelle né «sto salvando», per non far lampeggiare la pagina.
- Righe di persone tolte dal Nest nel frattempo: i pallini mostrano chi c'è ancora; se non resta nessuno, il pallino di chi l'ha scritto.

### 3.4 Aggiungi senza rete (A2, punto 7)

| Stato                                    | Cosa si vede                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Installata, «Salva» senza rete           | Nessun controllo dei sovrapposti, nessuna rotella (il salvataggio sul telefono è istantaneo). Il foglio scende come in «Salvato» di 535 (stesso movimento), si resta sulla pagina sotto (default domanda 2 della issue), toast scuro «Salvato sul telefono: parte appena torna la rete.» + «Annulla» per 6 secondi, come «Salvato» di 535 (nota P8), non i 5 del componente. Se la pagina sotto mostra quel giorno, la riga in coda c'è già quando il foglio ha finito di scendere.                                                                                                                                                                                                                                                                                                                  |
| «Annulla» del toast                      | La voce esce **subito** dalla coda, così nessun invio parte più, e la riga sparisce (dissolvenza `--durata-rapida`); toast «Tolto.» (535 §4, 3 secondi, senza azione). Se per quella voce c'è stato almeno un tentativo d'invio, riuscito, ancora in corso o con la risposta persa (CA-14), si aspetta l'esito di quel tentativo e si elimina l'impegno che ne è uscito, come «Annulla» in rete. Chi guarda vede sempre la riga sparire e «Tolto.». Se l'eliminazione non riesce valgono i testi «Non siamo riusciti ad annullare» già in `texts.ts`. Viene dalla nota di DB-24 nella #691 (PR #694): un invio vecchio con lo stesso `client_request_id` ricreerebbe l'impegno annullato. Servono i due test e2e chiesti lì: «Annulla» con un invio che arriva in ritardo, e due invii in parallelo. |     |
| Coda piena (51ª voce)                    | Il foglio **resta aperto** con i dati (un toast li farebbe perdere). In cima al corpo, sopra il Titolo, avviso d'errore di F4a (`.avviso--errore`, icona `triangle-alert` come in 535 `ap1-41`) con «Troppe cose in attesa: aspetta che torni la rete.», senza «Riprova». `role="alert"`, il fuoco va all'avviso. È lo stesso posto di «Non salvato» in 535 §3.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Scheda del browser, o telefono condiviso | Come «Coda piena», con «Sei senza rete: non è salvato.» (decisione del coordinatore del 09/12 nella #535). Il deposito resta vuoto.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Rete che torna con il foglio aperto      | L'avviso del foglio resta finché non si tocca di nuovo «Salva»; al tocco si salva in rete come sempre.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Computer installato                      | Stessi stati nella finestra di Aggiungi; il toast nella sua posizione del computer (F5).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

### 3.5 Esiti della coda

| Esito                                    | Cosa si vede                                                                                                                                                                                                    |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Riuscito                                 | La riga torna normale (§3.3). Nessun toast.                                                                                                                                                                     |
| Rete assente o 5xx                       | Nessun cambiamento: la riga resta «In attesa di connessione». Se la rete c'è ma il server risponde 5xx, l'avviso «Senza rete» sparisce (la rete c'è) e la riga resta in attesa: accettato, la frase resta vera. |
| Rifiutato dal server (`22023`, `23514`…) | La riga sparisce (dissolvenza `--durata-rapida`), toast senza icona «Non riusciamo a salvare «Dentista Tommaso». Riscrivilo da Aggiungi.» (testo della issue, confermato: domanda 4 della issue).               |
| Più vecchia di 7 giorni                  | Tolta all'apertura, prima del primo disegno: la riga non si vede mai. Toast senza icona «Un impegno salvato senza rete non è partito: riscrivilo.»                                                              |
| 401 o `42501`                            | `clearDeviceData()` e `/accesso`, senza toast (§3.1, domanda 4).                                                                                                                                                |
| Altro Nest o altra persona               | Voci cancellate senza nessun segno.                                                                                                                                                                             |

**Più messaggi insieme.** Il toast è uno solo alla volta e il nuovo sostituisce il vecchio (D-6). Perché nessun messaggio si perda: le voci dello stesso esito si raccolgono in un toast al plurale (§4.2); esiti diversi si mostrano uno dopo l'altro, il secondo all'`onClose` del primo, in quest'ordine: rifiutati, scaduti. Un toast nato da un'azione dell'utente («Salvato sul telefono…», «Tolto.») passa davanti e la fila riprende dopo.

**Se l'app non è visibile.** Gli invii partono solo con l'app visibile (requisito, punto 6); il caso resta solo per un invio che si chiude dopo che l'app è passata in secondo piano. Lì il toast compare alla prossima apertura, dopo lo splash.

## 4. Testi

Tutti in `messages/it.ts` (CA-i18n). Chiavi indicative, in inglese. Ore con le funzioni di `src/lib/` («8:10», `Europe/Rome`). Titoli tra «».

### 4.1 Avviso «Senza rete»

| Chiave                    | Dove                                            | Testo                                                                                                                                        |
| ------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `offline.today`           | Oggi, installata (`rt1-23`)                     | «Senza rete. Vedi le cose com'erano alle {time}; quello che aggiungi parte appena torna.»                                                    |
| `offline.todayDesktop`    | Oggi, computer installato (`07`)                | «Senza rete. Vedi Oggi com'era alle {time}; quello che aggiungi parte appena torna.» + «Riprova»                                             |
| `offline.calendar`        | Calendario, installata (`ap1-43`)               | «Senza rete. Quello che aggiungi resta sul telefono e parte appena torna.»                                                                   |
| `offline.todayNoQueue`    | Oggi, senza coda (browser o telefono condiviso) | «Senza rete. Vedi le cose com'erano alle {time}; per aggiungere aspetta che torni.» (computer: «Vedi Oggi com'era…» + «Riprova») — domanda 2 |
| `offline.calendarNoQueue` | Calendario, senza coda                          | «Senza rete. Per aggiungere aspetta che torni.» — domanda 2                                                                                  |
| `offline.event`           | Impegno, con o senza coda                       | «Senza rete. Vedi l'impegno com'era alle {time}; per cambiarlo aspetta che torni.» — domanda 8                                               |

`{time}` è `savedAt` della copia se la pagina viene dalla copia, altrimenti l'ora dell'ultima lettura riuscita della pagina aperta. Sull'Impegno, al lancio, il testo di 536 («…le modifiche partono appena torna») non si usa: vale `offline.event` (domanda 8).

### 4.2 Toast

| Chiave           | Testo                                                                                                                                                          |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `queue.saved`    | «Salvato sul telefono: parte appena torna la rete.» + «Annulla» (vince su «Aggiunto sul telefono…» di 535 §4: domanda 1)                                       |
| `queue.undone`   | «Tolto.» (già di A2)                                                                                                                                           |
| `queue.rejected` | one «Non riusciamo a salvare «{title}». Riscrivilo da Aggiungi.» · other «Non riusciamo a salvare {count} impegni scritti senza rete. Riscrivili da Aggiungi.» |
| `queue.expired`  | one «Un impegno salvato senza rete non è partito: riscrivilo.» · other «{count} impegni salvati senza rete non sono partiti: riscrivili.»                      |

### 4.3 Altri testi

| Chiave                 | Dove                                            | Testo                                                                           |
| ---------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------- |
| `queue.full`           | avviso nel foglio di Aggiungi                   | «Troppe cose in attesa: aspetta che torni la rete.»                             |
| `queue.notAllowed`     | avviso nel foglio, browser o telefono condiviso | «Sei senza rete: non è salvato.»                                                |
| `queue.pendingLine`    | seconda riga della riga in coda                 | «In attesa di connessione»                                                      |
| `offline.needsNetwork` | toast di un controllo che senza rete non va     | «Serve la rete: riprova appena torna.»                                          |
| `queue.sentAnnounce`   | annuncio nascosto (§6)                          | one «Salvato: «{title}».» · other «Salvati {count} impegni scritti senza rete.» |

Nessun testo con «sincronizzare», «coda», «offline», «cache»: si dice «senza rete», «sul telefono», «in attesa».

## 5. Telefono, computer, chiaro e scuro

| Forma                                        | Cosa cambia                                                                                                                                                                                                             |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Telefono 390, app installata o guscio nativo | Tutto quello sopra.                                                                                                                                                                                                     |
| Scheda del browser del telefono              | Niente copia né coda: pagina `11` di F7a dopo un ricaricamento; su una pagina già aperta l'avviso «senza coda» di §4.1; in Aggiungi «Sei senza rete: non è salvato.».                                                   |
| Tablet in verticale (768–899, alto ≥ 600)    | Come il telefono, nella colonna di 640 px (506 §1).                                                                                                                                                                     |
| Computer da 900 e tablet in orizzontale      | Solo se installata come app (`display-mode: standalone`) c'è copia e coda; Oggi usa l'avviso di `07`; il resto come il telefono, nelle disposizioni di 534/537/538. Nella scheda del browser vale la riga «senza coda». |
| Finestra alta meno di 600                    | Come il telefono (D8).                                                                                                                                                                                                  |

**Scuro** (D7, nel codice dal #634): nessuna regola propria, solo token semantici. L'avviso bordato ha il fondo della pagina (`--color-carta`, descrizione unica in `componenti.md`, `Alert bordered`) e si stacca solo con il filo, in chiaro e al buio; l'avviso del computer usa `--color-allerta-fondo` e `--color-allerta` scuri; il toast resta quello di F4a.

## 6. Accessibilità

**Contrasti** (WCAG 2.1, valori dei token):

| Testo o segno                                            | Fondo                   | Chiaro  | Scuro   |
| -------------------------------------------------------- | ----------------------- | ------- | ------- |
| Testo e icona dell'avviso bordato (`--color-inchiostro`) | `--color-carta`         | 15,76:1 | 15,82:1 |
| «In attesa di connessione» (`--color-inchiostro-2`)      | `--color-carta`         | 5,86:1  | 9,42:1  |
| «In attesa di connessione» dentro un riquadro            | `--color-superficie`    | 5,86:1  | 8,04:1  |
| Icona dell'avviso del computer (`--color-allerta`)       | `--color-allerta-fondo` | 5,78:1  | 7,58:1  |
| Testo dell'avviso del computer (`--color-inchiostro`)    | `--color-allerta-fondo` | 13,92:1 | 13,34:1 |
| Toast (`--color-latte`)                                  | `--color-notte`         | 15,11:1 | 15,11:1 |

Il filo dell'avviso bordato (`--color-filo-2` su `--color-carta`: 1,64:1 in chiaro, 2,08:1 al buio) va bene così: è una linea decorativa, non testo né confine di un controllo; l'avviso non si tocca e si legge da icona e testo (WCAG 1.4.11 non lo chiede).

**Ruoli e nomi:**

- Avviso bordato e avviso del computer: `role="status"` (non interrompe), nessun fuoco. L'icona `aria-hidden`.
- Avvisi nel foglio di Aggiungi: `role="alert"`, fuoco sull'avviso, «Salva» resta toccabile.
- Riga in coda: un solo testo letto in ordine, «17:00, Minibasket Tommaso, In attesa di connessione»; i pallini come nelle altre righe. Nessun ruolo interattivo.
- Toast: `role="status"` di `ToastProvider`; «Annulla» è un `<button>` con nome «Annulla», area 44 × 44 (`--size-tocco`).
- Quando una o più voci partono e riescono, un annuncio nascosto `aria-live="polite"` (`VisuallyHidden`) con `queue.sentAnnounce`, una volta per svuotamento: la riga cambia senza altri segni e chi usa il lettore di schermo non lo saprebbe.
- Dopo «Salva» senza rete il foglio si chiude e il fuoco torna al controllo che l'aveva aperto (il + o «Nuovo impegno»), come alla chiusura con la X.

**Aree di tocco:** nessun controllo nuovo. L'avviso bordato non ha azioni; il «Riprova» in linea del computer ha l'area di `.lk2`.

**Testo ingrandito al 200%:** l'avviso va a capo (griglia icona + `minmax(0, 1fr)`), la riga in coda va a capo come le altre, nessuna altezza fissa.

## 7. Pezzi condivisi

Nessun token, colore, icona o classe nuova. F7b usa solo ciò che c'è già o che è già definito:

| Pezzo                                                                           | Stato                                                                                                                           |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `.avviso--bordato` (prop `bordered` di `Alert`)                                 | Già nel codice (B6, #795) e descritto una volta sola in `componenti.md`; la parte `offline` (507, §6) la porta A1 (#534) o F7b. |
| `Alert` `errore`, `offline`; `Toast` con `onUndo` e `onClose`; `VisuallyHidden` | Già in `src/components/ui/`.                                                                                                    |
| Icone `wifi-off`, `refresh-cw`, `triangle-alert`                                | Già nello sprite.                                                                                                               |
| Riga impegno 2.0                                                                | Richiesta di A2/A4 (537 §2); la seconda riga accetta un testo al posto della meta.                                              |
| Testi di §4                                                                     | `messages/it.ts`, nella `richiesta-condivisa` di F7b.                                                                           |

## 8. Domande (ciascuna con il default)

1. **Testo del toast dopo «Salva» senza rete.** 535 §4 dice «Aggiunto sul telefono. Parte appena torna la rete.»; il requisito di A2 e di F7b (CA-22) dice «Salvato sul telefono: parte appena torna la rete.». _Default:_ vale quello del requisito, perché il pulsante si chiama «Salva» (stessa azione, stesso nome); la riga di 535 §4 si allinea quando A2 tocca Aggiungi.
2. **Avviso senza la coda.** `07` (computer) e `rt1-23` promettono «quello che aggiungi parte appena torna», ma nella scheda del browser la decisione del coordinatore del 09/12 (#535) è «non è salvato». _Default:_ dove `canKeepLocalCopy()` è falsa, la seconda metà diventa «per aggiungere aspetta che torni» (§4.1); il resto della tavola resta com'è.
3. **Riga in coda toccabile?** _Default:_ no, finché non è partita (non c'è un dettaglio da aprire). Alternativa: un foglio piccolo con «Togli» e «Modifica», da disegnare.
4. **Cose cancellate all'uscita o con la sessione scaduta.** Le voci in coda si cancellano senza essere inviate. _Default:_ nessun messaggio (il requisito non lo prevede e su un telefono condiviso non va detto niente). Se Francesco lo vuole: su `/accesso` una riga «Un impegno scritto senza rete non è partito: riscrivilo quando rientri.», senza titolo.
5. **Messaggi di perdita in un toast di 5 secondi.** Un impegno rifiutato o scaduto si perde, e il toast passa in fretta. _Default:_ toast, come chiede il requisito, con il raggruppamento di §3.5. Alternativa (da proposta, non in questa specifica): un avviso in cima a Oggi che resta finché non si chiude.
6. **Copia valida su un indirizzo diverso da `/oggi`.** _Default:_ forma `rt1-24` di F7a; la copia si vede andando a Oggi con la barra in basso.
7. **Annuncio quando le voci partono.** _Default:_ solo per il lettore di schermo (§6), nessun toast visibile.
8. **Modifiche all'Impegno senza rete.** La 536 (già unita) mette in coda «Modifica», «Cambia» ed «Elimina» e scrive «…le modifiche partono appena torna», ma al lancio la coda di F7b ha solo `create_event`. _Default:_ al lancio quei tre controlli mostrano al tocco «Serve la rete: riprova appena torna.» e l'avviso dice «Senza rete. Vedi l'impegno com'era alle {time}; per cambiarlo aspetta che torni.». La 536 si allinea quando A3 tocca l'Impegno; le modifiche in coda arriveranno con un tipo nuovo della coda.
