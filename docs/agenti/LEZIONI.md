# Lezioni apprese

Una riga per lezione: `errore → regola`. Le lezioni già imposte da hook, CI, test o istruzioni sono in `docs/agenti/LEZIONI-archivio.md`.

## Database e Supabase

- `.select()` dopo una scrittura resta appeso; la rilettura con la stessa query dà il dato vecchio → niente `.select()` dopo le scritture; rileggi con una query diversa.
- `ALTER TYPE ... ADD VALUE` e l'insert che lo usa nella stessa migrazione; DDL, estensioni e dati insieme → una migrazione per passo.
- Nomi di colonne supposti → verifica lo schema reale nelle migrazioni.
- Migrazione già unita modificata → mai: correzioni in migrazioni nuove su un nuovo `db/*`; prima di ogni push controlla che la PR sia aperta.
- Deploy migrazioni fallito per credenziali → il coordinatore controlla il run `db` su `main` dopo ogni merge `db/*` e apre subito una issue bloccata per Francesco.
- `security definer` che si fida del jsonb del client → la fonte è una tabella lato server; il client manda solo id, la funzione verifica appartenenza, finestra e stato.
- Realtime `DELETE` senza filtro né RLS → arriva a tutti con il solo `id`: la pagina ignora gli id sconosciuti; la PR dice cosa arriva.
- Scadenza dei dati affidata a un trigger di scrittura → job `pg_cron`.
- `grant insert` su `id` → mai: lo genera il database; la coda offline usa un id temporaneo e riconcilia con una lettura separata.
- Impegni «Solo io» o «Occupato» modificabili da chi li vede → solo l'autore aggiunge persone e cambia l'accompagnatore (`security definer` in `private`, trigger, test per ruolo).
- Righe mascherate con tipi generati che dicono `string` → una funzione unica in `src/lib/` con tipo a varianti (`isMasked`).
- RPC anonima con blocco «solo POST» che rifiuta solo `GET` → rifiuta ogni metodo diverso da `POST` prima di leggere; test per ciascuno.
- Divisione di una serie in più scritture: errore a metà, copie fantasma → una funzione `security definer` in transazione; test con errore forzato.
- Limite per adulto controllato con un conteggio prima dell'insert → `pg_advisory_xact_lock` per membro prima di contare.
- Serie settimanale modificata solo sul giorno del modulo → se la regola resta, sposta i giorni della serie della stessa distanza; il giorno del modulo solo se la regola cambia.
- Test RLS in un solo verso → prova entrambi, anche con l'amministratore: `update`/`delete` con `returning` danno 0 righe, `insert` con id altrui dà `42501`.
- Cancellazione account che lascia il registro di Auth (mail, IP) → cancella le righe `auth` nella stessa transazione; se il ruolo non può, la domanda va a Francesco.
- Lavoro su tutti i Nest esposto a chi chiama → `p_household_id` obbligatorio (`22023`); il lavoro globale solo dal job `pg_cron`, via `private`.
- Regole di visibilità copiate in due funzioni → una sola fonte in `private`, o test di equivalenza.
- PR `db/*` che tocca trigger o funzioni → etichetta `suite-completa` prima del merge; la sola `check` non basta.
- Ruolo e chiamata a `private` in una sola espressione `security invoker` → `service_role` bloccata: il ruolo in un'istruzione a sé; pgTAP con la chiave amministrativa.
- «Chi ha creato il Nest» → `joined_at = created_at`: solo `create_household` crea un adulto con account in un passo. Mai `is_admin` come criterio; nuove funzioni con membri con account, stesso invariante.
- Chiave primaria composta con FK a `households` e `household_members` → PostgREST la legge come tabella ponte: embed ambigui, Nest non creabile → tabella con `id` proprio e `unique`.
- Retry con `p_client_request_id` già registrato → restituisci il risultato salvato prima di ogni controllo di stato.
- `security definer`, `service_role` o `pg_cron` che scrive (anche `run_scheduled_*`) → blocco `exception when integrity_constraint_violation` con `private.raise_without_detail(sqlstate, sqlerrm)`, controllato dal test di catalogo; niente `language sql`. Le scritture dirette sotto RLS non portano dettaglio.
- Due funzioni che prendono gli stessi lucchetti in ordine diverso → stallo: un solo ordine scritto nella migrazione, anche se la funzione aggiorna un altro membro.
- Codice FN nuovo → riservalo nel requisito prima della migrazione; elenco in `DATABASE.md`.

## Sviluppo

- Middleware Edge per l'auth che rompeva i redirect → sessione controllata lato server nei layout e nelle route.
- PR grandi o file JSX riscritti per intero → pochi file per volta, modifiche mirate, commit frequenti.
- Date nel giorno sbagliato → UTC nel salvataggio, `Europe/Rome` nella visualizzazione, con funzioni centralizzate.
- Selettori di data nativi del browser → componente del design system.
- Sezione attiva per prefisso (`/casa/...`) → rotte attive per elenco esplicito delle pagine esistenti.
- Form con dati personali senza `method="post"` e `action`, o con `name` sul campo → `method="post"` e `action` verso rotta POST con 303; campo senza `name`.
- `next` controllato sulla stringa grezza → normalizza con `new URL(raw, base)`, verifica l'origine, applica le regole al `pathname` e restituisci quello.
- Cookie cancellati con `maxAge: 0` restano vuoti → `expires: new Date(0)` con lo stesso `path`; se serve la scadenza, `maxAge` in secondi (almeno 1).
- `redirect()` in server action rifiutato dal client o preso da un `try` → la action restituisce la destinazione; dove serve `redirect()`, il `catch` chiama `unstable_rethrow(error)` per primo.
- Guardia di sessione che mostra il contenuto su errore tecnico → chiude con «Riprova».
- Stessa parte di interfaccia in due disposizioni con lo stesso `id` → un `id` per disposizione, con prefisso `m-` o `d-`.
- «Vai al contenuto» con `next/link` che non sposta il focus → `<a href="#contenuto">` con `focus()` sul `main` (`tabIndex={-1}`).
- Classe, costante, percorso o variante condivisa cambiati → cerca tutti gli usi in `src/`, `tests/`, link e PR aperte; aggiorna gli `switch` esaustivi nella stessa PR; per le costanti, nomi specifici.
- Dati personali letti o restituiti oltre il necessario → si legge e si restituisce solo ciò che la pagina mostra.
- Lettura in più parti che su errore parziale dà `ok: true` con un pezzo mancante → `{ ok: false, reason }` e «Riprova».
- Componente condiviso che riceve un elemento già pronto → il componente possiede avviso, azioni e caricamento; la pagina passa dati e callback.
- `aria-current="page"` su tutte le pagine di una sezione → `"true"` per la sezione, `"page"` solo sull'indirizzo esatto (`getNavAriaCurrent`).
- Costante di un modulo `"use client"` importata dal server → dal server solo `import type`.
- Scorciatoia globale ignorata con il fuoco in un campo → la specifica dice da quali elementi vale; test da un elemento che non è un campo.
- Errore di rete distinto dal `code` → si decide dallo `status`: `0` è rete, il resto è server; `23505` a parte.
- `aria-pressed`, `aria-busy` messi sul DOM con un effect → prop del componente condiviso via `richiesta-condivisa`; ripiego: `useLayoutEffect` con issue citata.
- Preferenza letta senza controllare `error` → controlla sempre; il predefinito è il più protettivo («Solo io») e si vede prima del salvataggio.
- Dati locali cancellati solo da «Esci» del profilo → si cancellano in ogni uscita e alla pagina di accesso, con una funzione in `src/lib/`.
- Valore non approvato scritto nel codice o nei dati → resta vuoto finché approvato; un test lo verifica.
- `VisuallyHidden` con spazi a inizio o fine → lo spazio lo mette la struttura; il test normalizza gli spazi.
- Regex `[^>]*` o `[\s\S]*?` su HTML esterno: tempo quadratico → `indexOf` e tetti di lunghezza; dopo un tag saltato riparti dopo il `>`.
- PR condivisa che toglie un accesso globale (es. il + in basso) → verifica pagina per pagina e a ogni larghezza che resti un altro accesso; la specifica non dica «già presente» senza controllo.
- Layout radice con `cookies()` → tutte le pagine diventano dinamiche; due layout radice → ogni passaggio ricarica la pagina e perde i toast → un solo layout radice; cookie nei layout di sezione.

## Processo

- Lista di issue o PR vuota per un istante → ricontrolla prima di creare issue nuove.
- «CI verde» dichiarato su un commit precedente, o `--watch` letto prima dei run del nuovo SHA → l'esito si dà solo sul commit pushato, con i run completati.
- Job CodeQL `analyze` rosso con 500 delle API GitHub al caricamento → non è della PR: rilancia una volta.
- Run annullata (concorrenza o nuovo push) → non è un fallimento: il coordinatore rilancia l'ultimo commit.
- Suite oltre il timeout, interrotta senza test rossi → non è un esito: misura le ultime run e alza il timeout prima di aggiungere pagine.
- Stack Supabase locale con cartella o project-id comuni → entrambi nel proprio worktree; si ferma con `supabase stop --workdir`.
- Disco pieno per `node_modules`, `.next`, `test-results` → alla fine si cancellano quelli del proprio worktree.
- Requisito di un'issue perso nel riepilogo del coordinatore → il revisore confronta la PR con l'issue originale; ogni elemento perso si decide per iscritto prima del test.
- Scostamento dal criterio deciso in PR → il coordinatore aggiorna il criterio nell'issue prima del test.
- Criterio con valori oltre i limiti del database → l'analista controlla lunghezze e vincoli.
- Analista che legge le migrazioni dal checkout locale → il checkout può essere vecchio: `git fetch` e leggi da `origin/main`.
- `db` rosso per un test con data passata, correzione in attesa → PR minima di sblocco, unita per prima.
- Valore predefinito del database cambiato → cerca i valori vecchi in tutta `tests/`, riferimenti visivi compresi, prima della PR.
- PR condivisa e PR database dipendenti → unisci in sequenza e rilancia la suite della seconda. Su `db/*` non si tocca `tests/`: se una migrazione cambia test esistenti, prima una `fix/` valida con entrambi i database.
- Design approvato in ritardo o stato «da decidere» → un'issue per ogni punto approvato, subito; prima rileggi i commenti di Francesco.
- Check che blocca un comando → nessun aggiramento: né variabili in linea, né script, né comandi fuori repo; le prove dopo l'aggiramento non valgono.
- Push da una copia locale vecchia → annulla il lavoro già unito di altri (riferimenti visivi, test) → `git pull --rebase origin <branch>` prima di ogni push (sul branch condiviso dei tester: `--no-rebase`); controlla il diff dei file che non sono tuoi.

## Test

- Falsi errori di insert in locale per saturazione del pool → verifica sulla preview prima di dichiarare un bug.
- Selettori fragili (testi, classi, `.first()`, nomi parziali, campi multipli) → ruolo e nome accessibile con `exact: true`, dentro il contenitore.
- Token o stili confrontati come stringhe → la build minifica: normalizza i valori prima del confronto.
- `page.clock.install()` senza fermare il tempo, o orologio fermato che blocca il `goto` → `page.clock.pauseAt` e `runFor`; dopo ogni navigazione fai ripartire e rifermare l'orologio.
- `height` che dipende da font o andata a capo in CI → escludila solo dove dipende dal testo.
- Riferimento visivo sotto tolleranza → resta valido. Se cambia (pagina nuova o oltre tolleranza), la PR elenca i riferimenti; il tester li rigenera con `visual-baseline` e controlla il pixel cambiato.
- Correzione approvata che cambia lo stile del mockup → il test elenca le differenze approvate, citando la decisione; mai disattivarlo.
- Test con utente autenticato saltati in CI → verifica in locale e dillo nell'esito; con le credenziali i riferimenti si generano subito.
- Due tester sullo stesso Supabase locale con seed diversi → un solo seed per sessione.
- Test che leggono il diff con `origin/main` in checkout superficiale → `git fetch --deepen=N`; se il diff non si calcola il test fallisce, mai con un `return`.
- Puntatore sopra un toast o un elemento (`onMouseEnter` ferma il conto) → `page.mouse.move(0, 0)` prima dello screenshot o di `clock.runFor`.
- `boundingBox` letto una volta su un elemento che React sostituisce → `expect.poll` finché stabile; area di tocco → `elementFromPoint` nei punti dell'area.
- Fuoco su un campo con `outline: none` → controlla il contenitore `:focus-within`, se documentato.
- Due `<main>` in streaming → aspetta l'h1, poi `getByRole("main")`.
- Test di isolamento che cercano per nome → id fissi `SEED_HOME_A`/`SEED_HOME_B`; attendi il caricamento prima di verificare un'assenza.
- Login su utenti condivisi in parallelo → ogni test crea e cancella il proprio utente nel `finally`.
- axe `label-content-name-mismatch` → il nome accessibile comincia con il testo visibile; i dettagli in `aria-describedby`.
- Clic o tasti prima dell'idratazione → `waitHydrated` (`tests/fixtures/esplora.ts`), mai attese a tempo; animazione o `force: true` → `waitForAnimationsToEnd` (`tests/fixtures/animations.ts`); navigazione trattenuta → `tests/fixtures/held-navigation.ts`.
- `page.route` finto → intercetta solo la richiesta da simulare (query dell'elenco, non prefetch né navigazione vera), rispondi 500 subito (il client riprova a 1, 2, 4 secondi), `page.unrouteAll()` nel `finally`.
- Didascalia nel font dei codici che va a capo → didascalie su una riga. In CI il font `monospace` cambia al primo disegno della pagina (prima più stretto, poi più largo): una didascalia di circa 50 caratteri a 390 px sta su una riga e poi va a capo, e la galleria cresce di 22 px dopo il primo screenshot (#730). Al massimo 40 caratteri.
- Test con data reale (anche pgTAP) → regex, `pauseAt` o data futura; mai una passata; finestra su `now()` → data relativa.
- Fixture con il ruolo amministrativo dove serve la sessione → la scrittura passa dalla sessione; il ruolo amministrativo solo per preparare, detto nel commento.
- Privacy controllata solo sul DOM → registra le risposte di rete (documento, fetch, xhr) e cerca nomi, date e id.
- Testo cercato in tutta la pagina con una palette aperta → controlla solo la superficie del test.
- Commenti CSS con «#numero» letti come colori → togli i `/* … */` prima di cercare colori.
- Adulti con account nelle fixture → `joined_at` successivo a `created_at` del database, altrimenti risultano «creatori» (`tests/fixtures/casa.ts`).
- E2E con utente senza Nest → il redirect a `/onboarding` annulla il `page.goto` seguente (`ERR_ABORTED`) → usa un utente con Nest; per l'onboarding, `withUser({})` e `toHaveURL(/onboarding/)` prima del `goto`.
- `test-mirato` con una lista lunga di spec → «workflow file issue»: gruppi di 4–5 spec, uno alla volta. Run concorrenti sullo stesso branch con le stesse spec si annullano.

## Design

- Grafiche «fatte dall'AI» o testi generici → mockup alla lettera; testi di bottoni specifici («Aggiungi», non «Scrivi»).
- Frase sul comportamento nella guida scritta senza controllare il CSS → verificala su `components.css` prima di approvare.
- Scorciatoia a una lettera senza spegnimento (WCAG 2.1.4) → lo decide il designer nella specifica.
- Esempio di galleria diverso dall'uso della pagina → stessa struttura e testo; il tester visivo confronta con la pagina.
