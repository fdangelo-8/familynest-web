# Lezioni apprese

Una riga per lezione: `errore → regola`. Imposte da controlli: `LEZIONI-archivio.md`.

## Database e Supabase

- `.select()` dopo una scrittura resta appeso → niente `.select()` dopo le scritture; rileggi con un'altra query.
- `ALTER TYPE ... ADD VALUE` con il suo insert, o DDL, estensioni e dati insieme → una migrazione per passo.
- Nomi di colonne supposti → verifica lo schema nelle migrazioni.
- Migrazione già unita → mai modificarla: correzioni in nuove migrazioni `db/*`; PR aperta prima del push.
- Deploy migrazioni fallito per credenziali → il coordinatore controlla il run `db` su `main` dopo ogni merge `db/*`; issue a Francesco.
- `security definer` che si fida del jsonb del client → fonte in tabella lato server; il client manda solo id; la funzione verifica appartenenza, finestra e stato.
- Realtime `DELETE` senza filtro né RLS → arriva a tutti con il solo `id`: la pagina ignora gli id sconosciuti.
- Scadenza dei dati in un trigger di scrittura → job `pg_cron`.
- `grant insert` su `id` → mai: lo genera il database; la coda offline usa un id temporaneo e riconcilia con una lettura.
- «Solo io» o «Occupato» modificabili da chi li vede → solo l'autore cambia persone e accompagnatore (`security definer` in `private`, trigger, test).
- Righe mascherate con tipi generati `string` → funzione unica in `src/lib/` con tipo a varianti (`isMasked`).
- RPC anonima «solo POST» che rifiuta solo `GET` → rifiuta ogni metodo diverso da `POST` prima di leggere; test per ciascuno.
- Serie divisa in più scritture → copie fantasma su errore a metà: una `security definer` in transazione, test con errore forzato.
- Limite per adulto controllato con un conteggio prima dell'insert → `pg_advisory_xact_lock` per membro prima di contare.
- Serie settimanale con solo il giorno cambiato → se la regola resta, sposta i giorni della serie di pari distanza.
- Test RLS in un solo verso → provali entrambi, anche da amministratore: `update`/`delete` danno 0 righe, `insert` con id altrui `42501`.
- Cancellazione account che lascia il registro Auth (mail, IP) → cancella le righe `auth` nella stessa transazione, o chiedi a Francesco.
- Lavoro su tutti i Nest esposto a chi chiama → `p_household_id` obbligatorio (`22023`); lavoro globale solo da `pg_cron`, via `private`.
- Regole di visibilità copiate in due funzioni → una sola fonte in `private`, o test di equivalenza.
- Ruolo e `private` in una `security invoker` → `service_role` bloccata: ruolo in un'istruzione a sé; pgTAP con chiave amministrativa.
- «Chi ha creato il Nest» → `joined_at = created_at`, mai `is_admin`: solo `create_household` crea un adulto con account in un passo.
- Chiave primaria composta con FK → PostgREST la legge come tabella ponte: serve `id` proprio e `unique`.
- Retry con `p_client_request_id` già registrato → risultato salvato prima di ogni controllo di stato.
- Codice FN nuovo → riservalo nel requisito prima della migrazione; elenco in `DATABASE.md`.
- Funzione nuova che prende lucchetti del nucleo → va aggiunta a `household_lock_order.test.sql`.
- Lista con limite ferma sui primi N file non lavorabili → cursore `p_after` su chiave ordinata (`collate "C"`), ordine nella firma.

## Sviluppo

- Middleware Edge che rompe i redirect → sessione controllata lato server nei layout e nelle route.
- Date nel giorno sbagliato → UTC nel salvataggio, `Europe/Rome` nella visualizzazione, con funzioni centralizzate.
- Azione su una serie che riapre la pagina su una sua volta → il giorno di inizio della volta (`toDayKey(startsAt)`), non della serie.
- Selettori di data nativi del browser → componente del design system.
- Sezione attiva per prefisso (`/casa/...`) → rotte attive per elenco esplicito delle pagine.
- Form con dati personali senza `method="post"` e `action`, o `name` sul campo → POST verso rotta con 303; campo senza `name`.
- `next` controllato come stringa grezza → normalizza con `new URL(raw, base)`, verifica l'origine sul `pathname` e restituisci quello.
- Cookie cancellati con `maxAge: 0` restano → `expires: new Date(0)` con lo stesso `path`; con scadenza, `maxAge` in secondi, almeno 1.
- `redirect()` in server action rifiutato dal client o preso da un `try` → la action restituisce la destinazione; nei `catch` prima `unstable_rethrow`.
- Guardia di sessione che mostra il contenuto su errore tecnico, o lettura parziale con `ok: true` → `{ ok: false, reason }` e «Riprova».
- Stessa parte d'interfaccia in due disposizioni con lo stesso `id` → un `id` per disposizione (`m-` o `d-`).
- «Vai al contenuto» con `next/link` che non sposta il focus → `<a href="#contenuto">` con `focus()` sul `main` (`tabIndex={-1}`).
- Classe, costante, percorso o testo condiviso cambiati → cerca in `src/`, `tests/` e PR aperte, anche le costanti locali dei test; aggiorna gli `switch`.
- Dati personali letti o restituiti oltre il necessario → si legge e restituisce solo ciò che la pagina mostra.
- Componente condiviso con elemento pronto → possiede avviso, azioni e caricamento; la pagina passa dati e callback.
- Contesto condiviso con un solo posto → due azioni insieme si sovrascrivono: un posto per variante; test di montaggio e smontaggio.
- Navigazione di sezione fuori dalla barra (`ListRow current`) → `aria-current="true"` per la sezione, `"page"` solo sull'indirizzo esatto.
- Azione inattiva come `Link` → `aria-disabled` e `preventDefault`; test: `click({ force: true })` con controllo positivo.
- Scorciatoia globale ignorata con il fuoco in un campo → la specifica dice dove vale; test da un elemento non campo.
- Errore di rete distinto dal `code` → decide lo `status`: `0` rete, il resto server; `23505` a parte.
- `aria-pressed`/`aria-busy` con un effect → prop del componente condiviso (`richiesta-condivisa`); ripiego `useLayoutEffect` con issue citata.
- Preferenza letta senza controllare `error` → controlla sempre; il predefinito più protettivo («Solo io») si vede prima di salvare.
- Dati locali cancellati solo da «Esci» del profilo → si cancellano in ogni uscita e alla pagina di accesso, con funzione in `src/lib/`.
- Regex `[^>]*` o `[\s\S]*?` su HTML esterno: tempo quadratico → `indexOf` e tetti di lunghezza; dopo un tag saltato riparti dopo il `>`.
- Accesso globale tolto → verifica pagina per pagina e a ogni larghezza che ne resti un altro.
- Layout radice con `cookies()` → pagine dinamiche; due layout radice → ricarica e toast persi: un layout, cookie nelle sezioni.
- Array o `it-IT` nei componenti o nei messaggi → solo chiavi di testo; liste nel codice; locale da `LOCALE_TAGS[DEFAULT_LOCALE]`.
- Cambio di voce a pannello aperto → `Link replace`, non `push`; chiusura con `router.back()`, `router.replace` solo se aperto dall'indirizzo; `history.replaceState(null, …)` aggiorna `useSearchParams`.
- PR grandi o file JSX riscritti per intero → pochi file per volta, modifiche mirate, commit frequenti.

## Processo

- Lista di issue o PR vuota per un istante → ricontrolla prima di creare issue.
- CI: esito solo sul commit pushato a run completati; run annullata non è fallimento: il coordinatore rilancia l'ultimo commit.
- Job rosso per infrastruttura (CodeQL 500; `db` con «porta 54322 già in uso») → non è del codice: rilancia una volta, poi segnala.
- Suite oltre il timeout senza test rossi → non è un esito: misura le ultime run, poi alza il timeout.
- Stack Supabase o disco pieno nel worktree (`node_modules`, `.next`, `test-results`) → `supabase stop --workdir`, cancella a fine lavoro.
- Requisito perso o criterio scostato in PR → il revisore confronta PR e issue; ogni elemento perso si decide per iscritto prima del test.
- Terzo esito visivo negativo per misure sulla stessa pagina → chiedi per iscritto a Francesco: A chiudi con richiesta condivisa, B altro giro.
- Analista: criterio oltre i limiti del database → controlla lunghezze e vincoli; checkout vecchio → `git fetch`, migrazioni da `origin/main`.
- `db` rosso per un test con data passata, correzione in attesa → PR minima di sblocco, unita per prima.
- Valore predefinito del database cambiato → cerca i valori vecchi in `tests/`, riferimenti visivi compresi, prima della PR.
- PR condivisa e `db/*` dipendenti → unisci in sequenza, rilancia la suite; se una migrazione cambia test esistenti, prima una `fix/` valida su entrambi i database.
- `db/*` che cambia cosa mostra una pagina → riferimenti visivi in una `fix/` unita subito dopo, o le altre PR cadono su baseline vecchie.
- Riga nuova in mezzo a una tabella condivisa (`registro.md`) → conflitto con la PR parallela: in coda, come sezione propria.
- Design approvato in ritardo o «da decidere» → un'issue per ogni punto, subito; prima rileggi i commenti di Francesco.
- File di corpo PR o issue chiamato `body.md` nello scratchpad → nome unico per agente e PR (`pr-<n>-<agente>.md`).
- `test` verde con parti `skipped` (senza `suite-completa`) → esito non valido: contano solo le sei parti in `success`; la CI non lo impedisce.
- Formattazione → `npx prettier --check`, non `prettier --write` sul progetto (salvo `db:types:local`); bozze con Write nello scratchpad.
- PR `shared/*` nata da una pagina → apri prima la sua issue, poi lancia lo sviluppatore (il «Closes #N» lo chiede `guard`).
- `npm run check` con pipe (`| tail`, `| head`) → nasconde il codice d'uscita e gli errori di formattazione: lancialo da solo.

## Test

- Falsi errori di insert in locale (pool saturo) → verifica sulla preview prima di dichiarare un bug.
- Selettori fragili (testi, classi, `.first()`, campi multipli) → ruolo e nome con `exact: true`, nel contenitore; nomi unici in galleria.
- Stili come stringhe (build minificata, commenti `/* */` con `#numero`) → normalizza e togli i commenti prima.
- Orologio fermo senza `pauseAt` → blocca il `goto`: usa `page.clock.pauseAt` e `runFor`, e riavvia dopo ogni navigazione.
- `height` che dipende da font o andata a capo in CI → escludila solo dove dipende dal testo.
- Riferimento oltre tolleranza o pagina nuova → la PR lo elenca; `visual-baseline` rigenera la sola spec; `update=changed` sotto il 2% nasconde la deriva: pagina ridisegnata o colori e sfondi condivisi → `update=all`.
- Box interno misurato (altezza, posizione) → verifica ciò che l'utente vede: testo intero e leggibile.
- Numero di CA nel nome del test → deve esistere nella issue e il test lo copre; un CA non coperto non si cita.
- Correzione approvata che cambia lo stile del mockup → il test elenca le differenze approvate, con la decisione; mai disattivarlo.
- Test con utente autenticato saltati in CI → verifica in locale e dillo nell'esito.
- Due tester con seed diversi sullo stesso Supabase locale → un seed per sessione.
- Test di UI: puntatore sopra un toast, `onMouseEnter` ferma il conto → `page.mouse.move(0, 0)` prima di screenshot o `clock.runFor`; `outline: none` → `:focus-within` se documentato; due `<main>` in streaming → aspetta l'h1, poi `getByRole("main")`.
- `boundingBox` letto una volta su un elemento che React sostituisce → `expect.poll` finché stabile; area di tocco → `elementFromPoint`.
- Utenti e dati condivisi tra test → ogni test crea e cancella il proprio utente nel `finally`; id fissi `SEED_HOME_A`/`SEED_HOME_B`; attesa del caricamento prima di un'assenza.
- `page.route` finto → solo la richiesta simulata (non prefetch né navigazione), 500 (riprova a 1, 2, 4 s), `unrouteAll()` nel `finally`.
- `page.route` soddisfatto ignora `setOffline` → il finto fa fallire le scritture quando `navigator.onLine` è falso.
- `toBeVisible` è vero anche con opacità 0 → prima dello screenshot aspetta `opacity` 1 e la fine delle animazioni.
- Screenshot a pagina intera → finestra alta fissa prima dello scatto, non ridimensionata durante: `100dvh` si taglia, i dialoghi vanno e vengono.
- Testo nascosto assoluto (`.visivamente-nascosto`) in un nome → spazio prima della virgola: nascondilo con `font-size: 0`; test con `toHaveAccessibleName` esatto.
- Riscrittura di test → ogni criterio precedente resta coperto: elenco dei CA prima e dopo.
- Didascalia del codice su più righe → una riga, max 40 caratteri.
- Data reale (anche pgTAP) o regex senza anno → data calcolata nel test, `pauseAt` o futura; anno facoltativo (a fine mese cade nel mese dopo); `now()` → relativa.
- `fit()` dello screenshot in una sola passata → ripeti finché l'altezza è stabile.
- Data nel testo o nello screenshot → `dateText` di `tests/fixtures/casa.ts`; `created_at` fissato nella fixture; mai «oggi».
- Fixture con ruolo amministrativo → la scrittura testata passa dalla sessione; admin solo per preparare.
- Privacy solo sul DOM → registra le risposte di rete (documento, fetch, xhr) e cerca nomi, date e id.
- Testo cercato in tutta la pagina con una palette aperta → controlla solo la superficie del test.
- E2E con utente senza Nest → il redirect annulla il `goto` (`ERR_ABORTED`): usa un utente con Nest; per l'onboarding, `withUser({})`.
- `test-mirato` con una lista lunga → gruppi di 4–5 spec, uno alla volta; run concorrenti sullo stesso branch si annullano.
- Pagina ridisegnata → aggiorna spec a11y e visive delle altre aree che la aprono, prima della suite.
- Test unitario con oggetto a mano → non prova il lettore reale: una spec E2E per ogni lettore.
- Test che legge il CSS da un'intestazione a fine file → prende le sezioni aggiunte dopo. Sezioni nuove prima dei blocchi testati, o il test si ferma alla successiva.
- Test instabile → prima la causa nel codice: può essere un difetto vero (in Oggi una spunta annullata tornava «fatta» al ritorno della rete). Poi: (a) aspetta la scrittura prima del controllo (es. `done_at` prima di «Fatto»); (b) sincronizzazione che riscrive il dato: aspetta la fine; (c) copia nascosta: `toHaveCount(1)`, poi `toBeVisible`.
- Misura su elemento che compare o si anima (`scrollWidth`, `boundingBox`) → prima `toBeVisible()`, poi `scrollWidth`, `boundingBox` o `evaluateAll`; se la pagina si allarga mentre l'elemento entra, il difetto è nell'app (`overflow-x: clip` sul contenitore), non nel test.
- Test che passa sempre → scegli un caso in cui la regola cambia l'esito (né l'ultimo elemento né quello attivo) e verifica che senza la correzione fallisca.

## Design

- Grafiche «fatte dall'AI» o testi generici → mockup alla lettera; testi di bottoni specifici («Aggiungi», non «Scrivi»).
- Galleria diversa dalla pagina → stessa struttura e testo; il tester visivo confronta con la pagina.
- Frase sul comportamento in guida senza controllo del CSS → verificala su `components.css` prima di approvare.
- Scorciatoia a una lettera → la decide il designer; in galleria, scenario `shortcut` a parte.
- Finestra grande con modulo lungo → testata fissa (`modale--impegno`), altrimenti «Salva» esce dallo schermo a 1280x800.
- Regola CSS sul figlio diretto della colonna, ma nel JSX sta in `.contenitore-selettore` → non scatta: scrivi sul wrapper, anche in media query.
- Controllo a fondo trasparente → `:hover` in `@media (hover: hover)`, `:active` nel CSS, test del computed style; classe «piena» riusata → variante con nome.
- Testo su accento al buio → token con contrasto ≥ 4,5:1, non `--color-inchiostro`; il designer corregge la specifica.
- Valore non approvato scritto nel codice o nei dati → resta vuoto finché approvato; un test lo verifica.
- Stessa variante in più specifiche → una descrizione nella skill `design-system`; le specifiche rimandano a quella.
