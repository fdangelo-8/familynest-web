# Lezioni apprese

Una riga per lezione: `errore → regola`. Le lezioni già imposte da controlli sono in `docs/agenti/LEZIONI-archivio.md`.

## Database e Supabase

- `.select()` dopo una scrittura resta appeso → niente `.select()` dopo le scritture; rileggi con una query diversa.
- `ALTER TYPE ... ADD VALUE` e l'insert che lo usa nella stessa migrazione; DDL, estensioni e dati insieme → una migrazione per passo.
- Nomi di colonne supposti → verifica lo schema reale nelle migrazioni.
- Migrazione già unita → mai modificarla: correzioni in migrazioni nuove su `db/*`; prima del push, PR aperta.
- Deploy migrazioni fallito per credenziali → il coordinatore controlla il run `db` su `main` dopo ogni merge `db/*`; issue per Francesco.
- `security definer` che si fida del jsonb del client → la fonte è una tabella lato server; il client manda solo id, la funzione verifica appartenenza, finestra e stato.
- Realtime `DELETE` senza filtro né RLS → arriva a tutti con il solo `id`: la pagina ignora gli id sconosciuti.
- Scadenza dei dati affidata a un trigger di scrittura → job `pg_cron`.
- `grant insert` su `id` → mai: lo genera il database; la coda offline usa un id temporaneo e riconcilia con una lettura.
- «Solo io» o «Occupato» modificabili da chi li vede → solo l'autore cambia persone e accompagnatore (`security definer` in `private`, trigger, test per ruolo).
- Righe mascherate con tipi generati che dicono `string` → funzione unica in `src/lib/` con tipo a varianti (`isMasked`).
- RPC anonima «solo POST» che rifiuta solo `GET` → rifiuta ogni metodo diverso da `POST` prima di leggere; test per ciascuno.
- Serie divisa in più scritture → copie fantasma su errore a metà: una `security definer` in transazione, test con errore forzato.
- Limite per adulto controllato con un conteggio prima dell'insert → `pg_advisory_xact_lock` per membro prima di contare.
- Serie settimanale con solo il giorno cambiato nel modulo → se la regola resta, sposta i giorni della serie di pari distanza.
- Test RLS in un solo verso → provali entrambi, anche con l'amministratore: `update`/`delete` con `returning` danno 0 righe, `insert` con id altrui dà `42501`.
- Cancellazione account che lascia il registro Auth (mail, IP) → cancella le righe `auth` nella stessa transazione, o chiedi a Francesco.
- Lavoro su tutti i Nest esposto a chi chiama → `p_household_id` obbligatorio (`22023`); il lavoro globale solo dal job `pg_cron`, via `private`.
- Regole di visibilità copiate in due funzioni → una sola fonte in `private`, o test di equivalenza.
- Ruolo e chiamata a `private` in una espressione `security invoker` → `service_role` bloccata: ruolo in un'istruzione a sé; pgTAP con la chiave amministrativa.
- «Chi ha creato il Nest» → `joined_at = created_at`, mai `is_admin`: solo `create_household` crea un adulto con account in un passo.
- Chiave primaria composta con FK a `households` e `household_members` → PostgREST la legge come tabella ponte: tabella con `id` proprio e `unique`.
- Retry con `p_client_request_id` già registrato → restituisci il risultato salvato prima di ogni controllo di stato.
- Due funzioni con lucchetti in ordine diverso → stallo: un solo ordine nella migrazione, anche se la funzione aggiorna un altro membro.
- Codice FN nuovo → riservalo nel requisito prima della migrazione; elenco in `DATABASE.md`.
- Lista con limite che si ferma sui primi N file non lavorabili → cursore `p_after` su chiave ordinata (`collate "C"`), facoltativo, con l'ordine nella firma.

## Sviluppo

- Middleware Edge per l'auth che rompeva i redirect → sessione controllata lato server nei layout e nelle route.
- PR grandi o file JSX riscritti per intero → pochi file per volta, modifiche mirate, commit frequenti.
- Date nel giorno sbagliato → UTC nel salvataggio, `Europe/Rome` nella visualizzazione, con funzioni centralizzate.
- Azione su una serie che riapre la pagina su una sua volta → il giorno di inizio della volta (`toDayKey(startsAt)`), mai quello della serie.
- Selettori di data nativi del browser → componente del design system.
- Sezione attiva per prefisso (`/casa/...`) → rotte attive per elenco esplicito delle pagine esistenti.
- Form con dati personali senza `method="post"` e `action`, o `name` sul campo → POST verso rotta con 303; campo senza `name`.
- `next` controllato come stringa grezza → normalizza con `new URL(raw, base)`, verifica l'origine sul `pathname` e restituisci quello.
- Cookie cancellati con `maxAge: 0` restano vuoti → `expires: new Date(0)` con lo stesso `path`; con una scadenza, `maxAge` in secondi (almeno 1).
- `redirect()` in server action rifiutato dal client o preso da un `try` → la action restituisce la destinazione; nei `catch` `unstable_rethrow(error)` prima di tutto.
- Guardia di sessione che mostra il contenuto su errore tecnico → chiude con «Riprova».
- Stessa parte di interfaccia in due disposizioni con lo stesso `id` → un `id` per disposizione, con prefisso `m-` o `d-`.
- «Vai al contenuto» con `next/link` che non sposta il focus → `<a href="#contenuto">` con `focus()` sul `main` (`tabIndex={-1}`).
- Classe, costante, percorso, variante o testo visibile condiviso cambiati → cerca gli usi in `src/`, `tests/` e PR aperte, anche le costanti locali dei test (titolo 404, #893); aggiorna gli `switch` nella stessa PR.
- Dati personali letti o restituiti oltre il necessario → si legge e si restituisce solo ciò che la pagina mostra.
- Lettura in più parti con errore parziale che dà `ok: true` → `{ ok: false, reason }` e «Riprova».
- Componente condiviso con elemento pronto → possiede avviso, azioni e caricamento; la pagina passa dati e callback.
- Contesto condiviso con un solo posto → due azioni insieme si sovrascrivono: un posto per variante, test di montaggio e smontaggio.
- Azione inattiva come `Link` → `aria-disabled` e `preventDefault`; test: `click({ force: true })` con controllo positivo.
- `aria-current="page"` su tutte le pagine di una sezione → `"true"` per la sezione, `"page"` solo sull'indirizzo esatto (`getNavAriaCurrent`).
- Scorciatoia globale ignorata con il fuoco in un campo → la specifica dice da quali elementi vale; test da un elemento che non è un campo.
- Errore di rete distinto dal `code` → si decide dallo `status`: `0` è rete, il resto è server; `23505` a parte.
- `aria-pressed`, `aria-busy` messi sul DOM con un effect → prop del componente condiviso via `richiesta-condivisa`; ripiego: `useLayoutEffect` con issue citata.
- Preferenza letta senza controllare `error` → controlla sempre; il predefinito è il più protettivo («Solo io») e si vede prima del salvataggio.
- Dati locali cancellati solo da «Esci» del profilo → si cancellano in ogni uscita e alla pagina di accesso, con una funzione in `src/lib/`.
- Regex `[^>]*` o `[\s\S]*?` su HTML esterno: tempo quadratico → `indexOf` e tetti di lunghezza; dopo un tag saltato riparti dopo il `>`.
- Tolto un accesso globale (es. il + in basso) → verifica pagina per pagina e a ogni larghezza che ne resti un altro.
- Layout radice con `cookies()` → pagine dinamiche; due layout radice → ricarica e toast persi: un solo layout radice, cookie nei layout di sezione.

## Processo

- Lista di issue o PR vuota per un istante → ricontrolla prima di creare issue nuove.
- «CI verde» su un commit vecchio, o `--watch` letto prima dei run del nuovo SHA → l'esito si dà solo sul commit pushato, a run completati.
- PR con job `test` `skipped` (etichetta `suite-completa`) → esito non valido: conta solo i job `test` in `success`.
- Job rosso per infrastruttura (CodeQL 500; `db` con «porta 54322 già in uso» su GitHub) → non è del codice: rilancia una volta, poi segnala al coordinatore.
- Run annullata (concorrenza o nuovo push) → non è un fallimento: il coordinatore rilancia l'ultimo commit.
- Suite oltre il timeout, senza test rossi → non è un esito: misura le ultime run e alza il timeout prima di aggiungere pagine.
- Stack Supabase locale con cartella o project-id comuni → entrambi nel proprio worktree; si ferma con `supabase stop --workdir`.
- Disco pieno per `node_modules`, `.next`, `test-results` → alla fine si cancellano quelli del proprio worktree.
- Requisito perso nel riepilogo del coordinatore → il revisore confronta PR e issue; ogni elemento perso si decide per iscritto prima del test.
- Scostamento dal criterio deciso in PR → il coordinatore aggiorna il criterio nell'issue prima del test.
- Terzo esito visivo negativo sulla stessa pagina per misure → chiedi a Francesco per iscritto: A chiudi con richiesta condivisa, B altro giro.
- Criterio con valori oltre i limiti del database → l'analista controlla lunghezze e vincoli.
- Analista con checkout locale vecchio → `git fetch` e leggi le migrazioni da `origin/main`.
- `db` rosso per un test con data passata, correzione in attesa → PR minima di sblocco, unita per prima.
- Valore predefinito del database cambiato → cerca i valori vecchi in tutta `tests/`, riferimenti visivi compresi, prima della PR.
- PR condivisa e PR `db/*` dipendenti → unisci in sequenza e rilancia la suite. Su `db/*` non si tocca `tests/`: se una migrazione cambia test esistenti, prima una `fix/` valida su entrambi i database.
- `db/*` che cambia cosa mostra una pagina → riferimenti visivi in una `fix/` unita subito dopo, o le altre PR falliscono sulle baseline vecchie (#934 → #939 → #917, #849, #897).
- Design approvato in ritardo o stato «da decidere» → un'issue per ogni punto approvato, subito; prima rileggi i commenti di Francesco.
- Riga nuova in mezzo a una tabella condivisa (`registro.md`) → conflitto con la PR parallela: in coda, come sezione propria.
- File di corpo PR o issue nello scratchpad chiamato `body.md` → nome unico per agente e PR (es. `pr-<n>-<agente>.md`); un agente ha già sovrascritto il file di un altro (21/12).
- Comando vietato anche se vuoto o verso `/dev/null` (`python3`, `node -e`, heredoc, `>`, `>>`, `tee`) → non si apre mai: esito con `npx prettier --check`, correzioni con Edit (mai `prettier --write`), bozze con Write su un file nello scratchpad (21/12).

## Test

- Falsi errori di insert in locale per saturazione del pool → verifica sulla preview prima di dichiarare un bug.
- Selettori fragili (testi, classi, `.first()`, campi multipli) → ruolo e nome con `exact: true`, nel contenitore; nomi unici negli esempi della galleria.
- Token o stili confrontati come stringhe → la build minifica: normalizza i valori prima del confronto.
- Orologio fermo senza `pauseAt` → blocca il `goto`: usa `page.clock.pauseAt` e `runFor`, e riavvia dopo ogni navigazione.
- `height` che dipende da font o andata a capo in CI → escludila solo dove dipende dal testo.
- Riferimento oltre tolleranza o pagina nuova → la PR lo elenca; il tester rigenera con `visual-baseline` solo la spec toccata. Sotto il 2% `update=changed` nasconde la deriva.
- Test che misura un box interno (altezza, posizione) → verifica ciò che l'utente vede: testo intero e leggibile.
- Numero di CA nel nome del test → deve esistere nella issue e il test lo deve coprire; un CA non coperto non si cita.
- Correzione approvata che cambia lo stile del mockup → il test elenca le differenze approvate, citando la decisione; mai disattivarlo.
- Test con utente autenticato saltati in CI → verifica in locale e dillo nell'esito.
- Due tester sullo stesso Supabase locale con seed diversi → un solo seed per sessione.
- Puntatore sopra un toast o elemento (`onMouseEnter` ferma il conto) → `page.mouse.move(0, 0)` prima di screenshot o `clock.runFor`.
- `boundingBox` letto una volta su un elemento che React sostituisce → `expect.poll` finché stabile; area di tocco → `elementFromPoint`.
- Fuoco su un campo con `outline: none` → controlla il contenitore `:focus-within`, se documentato.
- Due `<main>` in streaming → aspetta l'h1, poi `getByRole("main")`.
- Test di isolamento che cercano per nome → id fissi `SEED_HOME_A`/`SEED_HOME_B`; attendi il caricamento prima di controllare un'assenza.
- Login su utenti condivisi in parallelo → ogni test crea e cancella il proprio utente nel `finally`.
- `page.route` finto → intercetta solo la richiesta simulata (non prefetch né navigazione), 500 (riprova a 1, 2, 4 s), `unrouteAll()` nel `finally`.
- Didascalia nel font dei codici su più righe → una riga, al massimo 40 caratteri: in CI il `monospace` cambia e la galleria cresce.
- Test con data reale (anche pgTAP) → regex, `pauseAt` o data futura; mai una passata; finestra su `now()` → data relativa.
- Regex di data senza anno o che non regge il cambio di mese → date calcolate nel test, anno facoltativo: a fine mese il giorno cade nel mese dopo (#919, #922).
- `fit()` dello screenshot in una sola passata → ripeti finché l'altezza è stabile (casa-spesa, #849).
- Data nel testo (toast, screenshot) → `dateText` di `tests/fixtures/casa.ts`; nello screenshot una data fissa, mai «oggi».
- Fixture con ruolo amministrativo → la scrittura testata passa dalla sessione (es. `update_event_visibility`); l'admin solo per preparare, detto nel commento.
- Privacy controllata solo sul DOM → registra le risposte di rete (documento, fetch, xhr) e cerca nomi, date e id.
- Testo cercato in tutta la pagina con una palette aperta → controlla solo la superficie del test.
- Commenti CSS con «#numero» letti come colori → togli i `/* … */` prima di cercare colori.
- E2E con utente senza Nest → il redirect annulla il `goto` (`ERR_ABORTED`): usa un utente con Nest; per l'onboarding, `withUser({})`.
- `test-mirato` con una lista lunga → «workflow file issue»: gruppi di 4–5 spec, uno alla volta; run concorrenti sullo stesso branch si annullano.
- Pagina ridisegnata → aggiorna anche le spec a11y e visive delle altre aree che la aprono, prima della suite completa.
- Test unitario con oggetto costruito a mano → non prova il lettore reale (es. `pickupMemberId`, letto da più pagine): una spec E2E per ogni lettore.
- Misura su elemento che compare dopo il flag client (`?flag=1`) → `expect(locator).toBeVisible()` prima di `scrollWidth`, `boundingBox` o `evaluateAll`: non aspettano (#943, #945).

## Design

- Grafiche «fatte dall'AI» o testi generici → mockup alla lettera; testi di bottoni specifici («Aggiungi», non «Scrivi»).
- Frase sul comportamento nella guida scritta senza controllare il CSS → verificala su `components.css` prima di approvare.
- Scorciatoia a una lettera senza spegnimento (WCAG 2.1.4) → lo decide il designer nella specifica.
- Esempio di galleria diverso dall'uso della pagina → stessa struttura e testo; il tester visivo confronta con la pagina.
- Finestra grande con modulo lungo → testata fissa (`modale--impegno`), altrimenti «Salva» esce dallo schermo a 1280x800.
- Regola CSS sul selettore figlio diretto della colonna, ma nel JSX sta dentro `.contenitore-selettore` → non scatta: scrivi sul wrapper, anche nella media query.
- Controllo a fondo trasparente → `:hover` in `@media (hover: hover)`, `:active` nel CSS, test del computed style; classe «piena» riusata → variante con nome.
- Testo su accento al buio → token dedicato con contrasto ≥ 4,5:1 (es. `--color-adesso-testo`), non `--color-inchiostro`; il designer corregge la specifica.
- Galleria con scorciatoia a lettera (N) → ruba la lettera alle altre spec: esempi con `shortcut` in uno scenario a parte.
- Valore non approvato scritto nel codice o nei dati → resta vuoto finché approvato; un test lo verifica.
