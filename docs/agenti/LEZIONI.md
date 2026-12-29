# Lezioni apprese

Una riga per lezione: `errore → regola`. Lezioni imposte da hook, CI o test: `LEZIONI-archivio.md`.

## Database e Supabase

- `.select()` dopo una scrittura resta appeso → niente `.select()` dopo le scritture; rileggi con un'altra query.
- `ALTER TYPE ... ADD VALUE` con il suo insert, o DDL, estensioni e dati insieme → una migrazione per passo.
- Nomi di colonne supposti → verifica lo schema nelle migrazioni.
- Migrazione già unita → mai modificarla: correzioni in nuove migrazioni `db/*`; PR aperta prima del push.
- Deploy migrazioni fallito → il coordinatore controlla il run `db` su `main` dopo ogni merge; issue a Francesco.
- `security definer` che si fida del jsonb del client → fonte lato server in tabella; il client manda solo id; la funzione verifica appartenenza, finestra e stato.
- Realtime `DELETE` senza filtro né RLS → arriva a tutti con il solo `id`: la pagina ignora gli id sconosciuti.
- `grant insert` su `id` → mai: lo genera il database; la coda offline usa un id temporaneo e riconcilia con una lettura.
- «Solo io» o «Occupato» modificabili da chi li vede → solo l'autore cambia persone e accompagnatore (`private`, trigger, test).
- Righe mascherate con tipi generati `string` → funzione unica in `src/lib/` con tipo a varianti (`isMasked`).
- RPC anonima «solo POST» che rifiuta solo `GET` → rifiuta ogni metodo diverso da `POST` prima di leggere; test per ciascuno.
- Serie divisa in più scritture → copie fantasma su errore a metà: una `security definer` in transazione, test con errore forzato.
- Limite per adulto controllato con un conteggio prima dell'insert → `pg_advisory_xact_lock` per membro prima di contare.
- Serie settimanale con solo il giorno cambiato → se la regola resta, sposta i giorni della serie di pari distanza.
- Test RLS in un solo verso → provali entrambi, anche da admin: `update`/`delete` danno 0 righe, `insert` con id altrui `42501`.
- Cancellazione account che lascia il registro Auth → cancella le righe `auth` nella stessa transazione, o chiedi a Francesco.
- Lavoro su tutti i Nest esposto a chi chiama → `p_household_id` obbligatorio (`22023`); lavoro globale solo da `pg_cron`, via `private`.
- Regole di visibilità copiate in due funzioni → una sola fonte in `private`, o test di equivalenza.
- Ruolo e `private` in una `security invoker` → `service_role` bloccata: ruolo in un'istruzione a sé; pgTAP con chiave amministrativa.
- «Chi ha creato il Nest» → `joined_at = created_at`, mai `is_admin`: solo `create_household` crea un adulto con account in un passo.
- Chiave primaria composta con FK → PostgREST la legge come tabella ponte: serve `id` proprio e `unique`.
- Retry con `p_client_request_id` già visto → risultato salvato prima di ogni controllo di stato.
- Codice FN nuovo → riservalo nel requisito prima della migrazione; elenco in `DATABASE.md`.
- Lista con limite ferma sui primi N file non lavorabili → cursore `p_after` su chiave ordinata (`collate "C"`).

## Sviluppo

- Middleware Edge che rompe i redirect → sessione controllata lato server nei layout e nelle route.
- Date nel giorno sbagliato → UTC nel salvataggio, `Europe/Rome` nella visualizzazione, con funzioni centralizzate.
- Azione su una serie che riapre la pagina su una sua volta → il giorno di inizio della volta (`toDayKey(startsAt)`), non della serie.
- Selettori di data nativi del browser → componente del design system.
- Sezione attiva per prefisso (`/casa/...`) → rotte attive per elenco esplicito; `aria-current="true"` per la sezione, `"page"` solo sull'indirizzo esatto.
- Form con dati personali senza `method="post"` e `action`, o `name` sul campo → POST verso rotta con 303; campo senza `name`.
- `next` controllato come stringa grezza → normalizza con `new URL(raw, base)`, verifica l'origine sul `pathname` e restituisci quello.
- Cookie cancellati con `maxAge: 0` restano → `expires: new Date(0)` con stessi `path`, `HttpOnly`, `SameSite`; con scadenza, `maxAge` ≥ 1 s.
- `redirect()` in server action rifiutato dal client o preso da un `try` → la action restituisce la destinazione; nei `catch` prima `unstable_rethrow`.
- Guardia di sessione che mostra il contenuto su errore tecnico, o lettura parziale con `ok: true` → `{ ok: false, reason }` e «Riprova».
- Stessa parte d'interfaccia in due disposizioni con lo stesso `id` → un `id` per disposizione (`m-` o `d-`).
- «Vai al contenuto» con `next/link` che non sposta il focus → `<a href="#contenuto">` con `focus()` sul `main` (`tabIndex={-1}`).
- Classe, costante, percorso o testo condiviso cambiati → cerca in `src/`, `tests/` (anche costanti locali) e PR aperte.
- Stato di una vista che cambia («non c'è più» → «Occupato») → cerca nei test i CA col vecchio stato prima della suite.
- Dati personali letti o restituiti oltre il necessario → si legge solo ciò che la pagina mostra.
- Componente condiviso con elemento pronto → possiede avviso, azioni e caricamento; la pagina passa dati e callback.
- Contesto condiviso con un solo posto → due azioni si sovrascrivono: un posto per variante, test di montaggio e smontaggio.
- Azione inattiva come `Link` → `aria-disabled` e `preventDefault`; test: `click({ force: true })` con controllo positivo.
- Scorciatoia globale ignorata con il fuoco in un campo → la specifica dice dove vale; test da un elemento non campo.
- Errore di rete distinto dal `code` → decide lo `status`: `0` rete, il resto server; `23505` a parte.
- `aria-pressed`/`aria-busy` con un effect → prop del componente condiviso (`richiesta-condivisa`); ripiego `useLayoutEffect` con issue citata.
- Preferenza letta senza controllare `error` → controlla sempre; il predefinito più protettivo («Solo io») si vede prima di salvare.
- Dati locali cancellati solo da «Esci» → si cancellano in ogni uscita e alla pagina di accesso, con funzione in `src/lib/`.
- Regex `[^>]*` o `[\s\S]*?` su HTML esterno: tempo quadratico → `indexOf` e tetti di lunghezza; dopo un tag saltato riparti dopo il `>`.
- Accesso globale tolto → verifica pagina per pagina e a ogni larghezza che ne resti un altro.
- Layout radice con `cookies()` → pagine dinamiche; due layout radice → ricarica e toast persi: un layout, cookie nelle sezioni.
- Cambio voce a pannello aperto → `Link replace`; chiusura con `router.back()`, `router.replace` solo se aperto dall'indirizzo; `history.replaceState(null, …)` aggiorna `useSearchParams`.
- Errore che tiene aperto un riquadro → Esc chiude prima il riquadro, poi il foglio; l'errore lo apre senza bloccarlo.
- Campo che cambia la scelta al solo fuoco → la scelta cambia solo con clic o digitazione (WCAG 3.2.1).
- Richiesta che deve finire prima del cambio pagina → `fetch` perde il `Set-Cookie`: usa `navigator.sendBeacon`.
- Con `cacheComponents`, `notFound()` lascia lo stato 200 → testa lo stato HTTP.
- PR grandi o file JSX riscritti per intero → pochi file per volta, modifiche mirate, commit frequenti.
- Frase italiana in un commento del codice → CA-24 di `oggi-a1c-scena` la cerca nei sorgenti (#1173): commenti in inglese.
- Rilettura in sottofondo che sposta il fuoco → annotazione, disegno e ripristino in un solo passo con `flushSync` dopo un `await` (#1169, #1177, #1180).
- Riga con avatar e testo al 200% → il testo resta fuori dall'avatar e dall'etichetta; prova a 200% (#1067).
- Gruppo visivo (contorno che raccoglie righe o persone) senza `role` né nome → `role="group"` e `aria-label` con il testo della specifica; test con ruolo e nome esatto (#1189).

## Design

- Grafiche «fatte dall'AI» o testi generici → mockup alla lettera; testi di bottoni specifici («Aggiungi», non «Scrivi»).
- Galleria diversa dalla pagina → stessa struttura e testo; il tester visivo confronta con la pagina.
- Frase sul comportamento in guida senza controllo del CSS → verificala su `components.css` prima di approvare.
- Scorciatoie a una lettera → la decide il designer; in galleria, scenario `shortcut` a parte.
- Finestra grande con modulo lungo → testata fissa (`modale--impegno`), altrimenti «Salva» esce dallo schermo a 1280x800.
- Regola CSS sul figlio diretto, ma nel JSX il figlio sta in `.contenitore-selettore` → non scatta: scrivi sul wrapper, anche in media query.
- Controllo a fondo trasparente → `:hover` in `@media (hover: hover)`, `:active` nel CSS; classe «piena» riusata → variante con nome.
- Testo su accento al buio → token con contrasto ≥ 4,5:1, non `--color-inchiostro`; il designer corregge la specifica.
- Valore non approvato scritto nel codice o nei dati → resta vuoto finché approvato; un test lo verifica.
- Stessa variante in più specifiche → una descrizione nella skill `design-system`; le specifiche rimandano a quella.
- Pagine di sistema: il padding di 4 px di `.btn-link` sposta il testo → `padding-inline-start: var(--space-0)`; misura la x.

## Processo

- Lista di issue o PR vuota per un istante → ricontrolla prima di creare issue.
- CI: esito solo sul commit pushato, a run completati; run annullata non è fallimento: il coordinatore rilancia.
- Job rosso per infrastruttura (CodeQL 500; `db` con «porta 54322 già in uso»; pool saturo in locale) → non è del codice: verifica sulla preview, rilancia una volta, poi segnala.
- Suite oltre il timeout senza test rossi → non è un esito: misura le ultime run, poi alza il timeout.
- Stack Supabase o disco pieno nel worktree (`node_modules`, `.next`, `test-results`) → `supabase stop --workdir`, cancella a fine lavoro.
- Requisito perso o criterio scostato (anche privacy) → ogni scostamento si decide per iscritto prima del test; il titolo del test dice la regola nuova.
- Terzo esito visivo negativo sulla stessa pagina → chiedi per iscritto a Francesco: A chiudi con richiesta condivisa, B altro giro.
- Analista: criterio oltre i limiti del database → controlla lunghezze e vincoli; checkout vecchio → `git fetch`.
- `db` rosso per un test con data passata, correzione in attesa → PR minima di sblocco, unita per prima.
- Valore predefinito del database cambiato → cerca i valori vecchi in `tests/`, riferimenti visivi compresi.
- PR condivisa e `db/*` dipendenti → unisci in sequenza e rilancia la suite; se la migrazione cambia test esistenti, prima una `fix/`.
- `db/*` che cambia cosa mostra una pagina → riferimenti visivi in una `fix/` unita subito dopo, o le altre PR cadono su baseline vecchie.
- Riga nuova in mezzo a una tabella condivisa (`registro.md`) → conflitto con la PR parallela: in coda, come sezione propria.
- Design approvato in ritardo o «da decidere» → un'issue per ogni punto, subito; rileggi i commenti di Francesco.
- File di corpo PR o issue chiamato `body.md` nello scratchpad → nome unico per agente e PR.
- `test` verde con parti `skipped` → esito non valido: contano solo le sei parti in `success`; la CI non lo impedisce.
- Cookie tecnico nuovo → issue a `legale-privacy` per elenco cookie e registro (`docs/legale/`).
- CSS condiviso o modulo usato dalle prove a11y, anche «solo visivo» → etichetta `suite-completa` prima del merge; `test-mirato` non basta (#1160 ha rotto `main`, corretta in #1179).

## Test

- Selettori fragili (testi, classi, `.first()`, campi multipli) → ruolo e nome con `exact: true`, nel contenitore; nomi unici in galleria.
- Stili come stringhe (build minificata, commenti `/* */`) → normalizza prima del confronto.
- Orologio fermo → `page.clock.pauseAt` e `runFor`, anche dopo un dialogo con `setTimeout`; riavvia dopo ogni navigazione.
- `height` che dipende da font o andata a capo in CI → escludila solo dove dipende dal testo.
- Riferimento oltre tolleranza o pagina nuova → la PR lo elenca; `visual-baseline` rigenera la sola spec; colori condivisi o pagina ridisegnata → `update=all`; `update=changed` sotto il 2% nasconde la deriva.
- Box interno misurato (altezza, posizione) → verifica ciò che l'utente vede: testo intero e leggibile.
- Numero di CA nel nome del test → deve esistere nella issue e il test lo copre; un CA non coperto non si cita.
- Correzione approvata che cambia lo stile del mockup → il test elenca le differenze approvate, con la decisione; mai disattivarlo.
- Test di UI: puntatore su un toast o `onMouseEnter` che ferma il conto → `page.mouse.move(0, 0)` prima dello scatto; `outline: none` → `:focus-within`; due `<main>` in streaming → aspetta l'h1.
- `boundingBox` letto una volta su un elemento che React sostituisce → `expect.poll` finché stabile. Area di tocco di 44 px fatta con `::before` → `elementFromPoint`, non `boundingBox` (`tests/fixtures/area-tocco.ts`, in arrivo con #1162).
- Dati condivisi tra test → ogni test crea e cancella il proprio utente nel `finally`; un seed per sessione; id fissi `SEED_HOME_A`/`SEED_HOME_B`; attesa del caricamento prima di un'assenza; due test sullo stesso utente del seed in parallelo → uno usa un utente usa e getta (#1195).
- `page.route` finto → solo la richiesta simulata (non prefetch né navigazione), 500 con riprova a 1, 2, 4 s, `unrouteAll()` nel `finally`; con `setOffline` fai fallire le scritture quando `navigator.onLine` è falso.
- `toBeVisible` è vero anche con opacità 0 → prima dello screenshot aspetta `opacity` 1 e la fine delle animazioni.
- Screenshot a pagina intera → finestra alta fissa prima dello scatto (`100dvh` si taglia); ripeti `fit()` finché l'altezza è stabile.
- Testo nascosto (`.visivamente-nascosto`) in un nome → spazio prima della virgola: usa `font-size: 0`; test con `toHaveAccessibleName` esatto.
- Riscrittura di test → ogni criterio precedente resta coperto: elenco dei CA prima e dopo.
- Didascalia del codice su più righe → una riga, max 40 caratteri.
- Date nei test → data calcolata o `pauseAt`, mai «oggi»; `dateText` di `tests/fixtures/casa.ts`; regex con anno facoltativo.
- Fixture con ruolo amministrativo → la scrittura testata passa dalla sessione; admin solo per preparare.
- Privacy solo sul DOM → registra le risposte di rete (documento, fetch, xhr) e cerca nomi, date e id.
- Testo cercato in tutta la pagina con una palette aperta → controlla solo la superficie del test.
- E2E con utente senza Nest → il redirect annulla il `goto` (`ERR_ABORTED`): usa un utente con Nest; per l'onboarding, `withUser({})`; cookie cancellati a sessione aperta → prima `page.goto("about:blank")` (#1195).
- `test-mirato` con lista lunga → gruppi di 4–5 spec, uno alla volta.
- Pagina ridisegnata → aggiorna spec a11y e visive delle altre aree che la aprono, prima della suite.
- Test unitario con oggetto a mano → non prova il lettore reale: una spec E2E per ogni lettore.
- Test che legge il CSS fino a un'intestazione → metti le sezioni nuove prima dei blocchi testati.
- Test instabile → prima la causa nel codice (può essere un difetto vero). Poi: (a) aspetta la scrittura prima del controllo; (b) sincronizzazione che riscrive il dato: aspetta la fine; (c) copia nascosta: `toHaveCount(1)`, poi `toBeVisible`.
- Misura su elemento che compare o si anima → prima `toBeVisible()`; se la pagina si allarga mentre entra, è l'app (`overflow-x: clip`).
- Test che passa sempre → verifica che fallisca senza la correzione.
- Messaggio sotto un piede `sticky` → `scrollIntoView` (centrato se il piede sta sopra la pagina); `toBeInViewport` non vede la copertura: confronta il fondo del messaggio con la cima del piede (#1089).
- Conteggio di richieste subito dopo un'azione → `expect.poll` o attesa della risposta prima di `toBe(n)`.
- Prova con realtime → aspetta `watchRealtime` (`expect.poll`) prima di scrivere da fuori (#1169).
- Clic su un modulo che gli script prendono in carico → prima aspetta che `data-attesa` lasci il modulo (`:not([data-attesa])`) (#1195).
