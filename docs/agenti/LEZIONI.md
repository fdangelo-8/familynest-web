# Lezioni apprese

Una riga per lezione: `errore → regola`. Lezioni imposte da hook, CI o test: `LEZIONI-archivio.md`.

## Database e Supabase

- `.select()` dopo una scrittura resta appeso → rileggi con un'altra query.
- `ALTER TYPE ... ADD VALUE` con il suo insert, o DDL, estensioni e dati insieme → una migrazione per passo.
- Nomi di colonne supposti → verifica lo schema nelle migrazioni.
- Migrazione già unita → mai modificarla: correzioni in nuove migrazioni `db/*`; PR aperta prima del push.
- Deploy migrazioni fallito → il coordinatore controlla il run `db` su `main` dopo ogni merge; issue a Francesco.
- `security definer` con jsonb dal client → fonte lato server in tabella; il client manda solo id; la funzione verifica appartenenza, finestra e stato.
- Realtime `DELETE` senza filtro né RLS → arriva a tutti con il solo `id`: la pagina ignora gli id sconosciuti.
- `grant insert` su `id` → mai: lo genera il database; la coda offline usa un id temporaneo e riconcilia con una lettura.
- «Solo io» o «Occupato» modificabili da altri → solo l'autore cambia persone e accompagnatore (`private`, trigger, test).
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
- Azione su una serie riapre la pagina su una sua volta → usa il giorno di inizio della volta (`toDayKey(startsAt)`).
- Selettori di data nativi del browser → componente del design system.
- Sezione attiva per prefisso (`/casa/...`) → rotte attive per elenco esplicito; `aria-current="true"` per la sezione, `"page"` solo sull'indirizzo esatto.
- Form con dati personali senza `method="post"`/`action`, o `name` sul campo → POST verso rotta con 303; campo senza `name`.
- `next` controllato come stringa grezza → normalizza con `new URL(raw, base)`, verifica l'origine sul `pathname` e restituisci quello.
- Cookie cancellati con `maxAge: 0` restano → `expires: new Date(0)` con stessi `path`, `HttpOnly`, `SameSite`; con scadenza, `maxAge` ≥ 1 s.
- `redirect()` in server action rifiutato dal client o preso da un `try` → la action restituisce la destinazione; nei `catch` prima `unstable_rethrow`.
- Guardia di sessione che mostra il contenuto su errore tecnico, o lettura parziale con `ok: true` → `{ ok: false, reason }` e «Riprova».
- Stessa parte d'interfaccia in due disposizioni con lo stesso `id` → un `id` per disposizione (`m-` o `d-`).
- «Vai al contenuto» con `next/link` che non sposta il focus → `<a href="#contenuto">` con `focus()` sul `main` (`tabIndex={-1}`).
- Cambia una classe, costante, percorso, testo, stato di vista o valore predefinito del database → cerca il vecchio in `src/`, `tests/` (costanti locali, CA, riferimenti visivi) e PR aperte.
- Dati personali letti o restituiti oltre il necessario → si legge solo ciò che la pagina mostra.
- Componente condiviso con elemento pronto → possiede avviso, azioni e caricamento; la pagina passa dati e callback.
- Contesto condiviso con un solo posto → due azioni si sovrascrivono: un posto per variante, test di montaggio e smontaggio.
- Azione inattiva come `Link` → `aria-disabled` e `preventDefault`; test: `click({ force: true })` con controllo positivo.
- Scorciatoia globale ignorata con il fuoco in un campo → la specifica dice dove vale; test da un elemento non campo.
- Errore di rete distinto dal `code` → decide lo `status`: `0` rete, il resto server; `23505` a parte.
- `aria-pressed`/`aria-busy` con un effect → prop del componente condiviso (`richiesta-condivisa`); ripiego `useLayoutEffect` con issue citata.
- Preferenza letta senza controllare `error` → controlla sempre; il predefinito più protettivo («Solo io») si vede prima di salvare.
- Dati locali cancellati solo da «Esci» → si cancellano in ogni uscita e alla pagina di accesso, con funzione in `src/lib/`.
- Regex `[^>]*` o `[\s\S]*?` su HTML esterno → tempo quadratico: usa `indexOf` e tetti di lunghezza; dopo un tag saltato riparti dopo il `>`.
- Accesso globale tolto → verifica pagina per pagina e a ogni larghezza che ne resti un altro.
- Layout radice con `cookies()` → pagine dinamiche; due layout radice → ricarica e toast persi: un layout, cookie nelle sezioni.
- Cambio voce a pannello aperto → `Link replace`; chiusura con `router.back()` (`router.replace` se aperto dall'indirizzo); `history.replaceState(null, …)` aggiorna `useSearchParams`.
- Errore che tiene aperto un riquadro → Esc chiude prima il riquadro, poi il foglio; l'errore lo apre senza bloccarlo.
- Campo che cambia la scelta al solo fuoco → la scelta cambia solo con clic o digitazione (WCAG 3.2.1).
- Richiesta che deve finire prima del cambio pagina → `fetch` perde il `Set-Cookie`: usa `navigator.sendBeacon`.
- Con `cacheComponents`, `notFound()` lascia lo stato 200 → testa lo stato HTTP.
- PR grandi o file JSX riscritti per intero → pochi file per volta, modifiche mirate, commit frequenti.
- Rilettura in sottofondo che sposta il fuoco → annotazione, disegno e ripristino in un solo passo con `flushSync` dopo un `await`.
- Riga con avatar e testo al 200% → il testo resta fuori dall'avatar e dall'etichetta; prova a 200%.
- Gruppo visivo (contorno su righe o persone) senza `role` né nome → `role="group"` e `aria-label` dal testo della specifica; test su ruolo e nome.
- Due `router.refresh()` ravvicinati → Next può ricaricare tutta la pagina: una sola lettura, dopo la sincronizzazione.
- Fuoco da ridare dopo un re-render con `requestAnimationFrame` → `focusRequest`, passato a ogni montaggio (anche nei rami di errore).
- Riga in più in un blocco ad altezza fissa (griglia oraria) coperta dal blocco dopo → limita le righe del titolo; prova con titolo lungo e blocco subito dopo.
- Percorso senza rete di un'azione privo di un esito → dà gli stessi riscontri di quello con rete (es. «Tolto.», errore).

## Design

- Grafiche «fatte dall'AI» o testi generici → mockup alla lettera; testi di bottoni specifici («Aggiungi», non «Scrivi»).
- Galleria diversa dalla pagina → stessa struttura e testo; il tester visivo confronta con la pagina.
- Frase sul comportamento in guida senza controllo del CSS → verificala su `components.css` prima di approvare.
- Scorciatoie a una lettera → la decide il designer; in galleria, scenario `shortcut` a parte.
- Modulo lungo in finestra → testata fissa (`modale--impegno`), o «Salva» esce dallo schermo a 1280x800.
- Regola CSS sul figlio diretto, ma il JSX lo mette in `.contenitore-selettore` → non scatta: scrivi sul wrapper, anche in media query.
- Controllo a fondo trasparente → `:hover` in `@media (hover: hover)`, `:active` nel CSS; classe «piena» riusata → variante con nome.
- Testo su accento al buio → token con contrasto ≥ 4,5:1, non `--color-inchiostro`; il designer corregge la specifica.
- Valore non approvato scritto nel codice o nei dati → resta vuoto finché approvato; un test lo verifica.
- Stessa variante in più specifiche → una descrizione nella skill `design-system`; le specifiche la citano.
- Pagine di sistema: il padding di 4 px di `.btn-link` sposta il testo → `padding-inline-start: var(--space-0)`; misura la x.

## Processo

- Lista di issue o PR vuota per un istante → ricontrolla prima di creare issue.
- PR che chiude solo parte di una issue → il resto in una issue nuova e `Closes`: il guard non accetta `Refs`.
- CI: esito solo sul commit pushato e a run completata. Run annullata → il coordinatore rilancia; job rosso di infrastruttura (CodeQL 500, porta `db`, pool saturo) → verifica sulla preview, rilancia una volta, poi segnala; timeout senza test rossi → misura le ultime run e alzalo.
- Stack Supabase o disco pieno nel worktree (`node_modules`, `.next`, `test-results`) → `supabase stop --workdir`, cancella a fine lavoro.
- Criterio scostato (anche privacy) → decidilo per iscritto prima del test; il titolo del test dice la regola nuova.
- Terzo esito visivo negativo sulla stessa pagina → chiedi a Francesco per iscritto: A chiudi con richiesta condivisa, B altro giro.
- Analista: criterio oltre i limiti del database → controlla lunghezze e vincoli; checkout vecchio → `git fetch`.
- PR condivisa e `db/*` dipendenti → unisci in sequenza e rilancia la suite; migrazione che cambia test esistenti → prima una `fix/`; cambia cosa mostra una pagina → riferimenti visivi in una `fix/` subito dopo.
- Riga in una tabella condivisa (`registro.md`) → conflitto con la PR parallela: in coda, come sezione propria.
- Design approvato in ritardo o «da decidere» → un'issue per ogni punto, subito; rileggi i commenti di Francesco.
- File di corpo PR o issue chiamato `body.md` nello scratchpad → nome unico per agente e PR.
- `test` verde con parti `skipped` → esito non valido: contano solo le sei parti in `success`.
- Cookie tecnico nuovo → issue a `legale-privacy` per elenco cookie e registro (`docs/legale/`).
- CSS condiviso o modulo delle prove a11y, anche «solo visivo» → etichetta `suite-completa` prima del merge; `test-mirato` non basta.

## Test

- Selettori fragili (testi, classi, `.first()`, campi multipli, palette aperta) → ruolo e nome con `exact: true`, nel contenitore o superficie del test; nomi unici in galleria.
- Stili come stringhe (build minificata, commenti `/* */`) → normalizza prima del confronto.
- Orologio fermo → `page.clock.pauseAt` e `runFor`, anche dopo un dialogo con `setTimeout`; riavvia dopo ogni navigazione.
- Misura di altezza o posizione → verifica ciò che l'utente vede (testo intero, leggibile); `height` dipendente da font o a capo si esclude solo lì; elemento che React sostituisce → `expect.poll` finché stabile; area di tocco nel `::before` → `elementFromPoint`.
- Riferimento oltre tolleranza o pagina nuova → elencalo nella PR; `visual-baseline` sulla sola spec; colori condivisi o pagina ridisegnata → `update=all` (`changed` sotto il 2% nasconde la deriva).
- Numero di CA nel nome del test → deve esistere nella issue e il test lo copre; un CA non coperto non si cita.
- Correzione approvata che cambia lo stile del mockup → il test elenca le differenze approvate, con la decisione; mai disattivarlo.
- UI: toast o `onMouseEnter` che ferma il conto → `page.mouse.move(0, 0)` prima dello scatto; `outline: none` → `:focus-within`; `<main>` doppio in streaming → aspetta l'h1.
- Dati condivisi tra test → utente proprio (usa e getta se in parallelo), cancellato nel `finally`; un seed per sessione; `SEED_HOME_A`/`B` fissi; attendi il caricamento prima di un'assenza.
- `page.route` finto → solo la richiesta simulata (no prefetch, no navigazione); 500 con riprova a 1, 2, 4 s; `unrouteAll()` nel `finally`; con `setOffline` falliscono le scritture se `navigator.onLine` è falso.
- `toBeVisible` è vero anche a opacità 0 → per misure e screenshot aspetta anche `opacity` 1 e la fine delle animazioni; pagina che si allarga mentre entra → è l'app (`overflow-x: clip`).
- Screenshot a pagina intera → finestra alta fissa prima dello scatto (`100dvh` si taglia); ripeti `fit()` finché l'altezza è stabile.
- Testo nascosto (`.visivamente-nascosto`) in un nome → spazio prima della virgola: usa `font-size: 0`; test con `toHaveAccessibleName` esatto.
- Riscrittura di test → ogni criterio precedente resta coperto: elenco dei CA prima e dopo.
- Didascalia del codice su più righe → una riga, max 40 caratteri.
- Date nei test → data calcolata o `pauseAt`, mai «oggi»; regex con anno facoltativo; `db` rosso per una data passata → PR minima di sblocco, unita per prima.
- Fixture con ruolo amministrativo → la scrittura testata passa dalla sessione; admin solo per preparare.
- Privacy solo sul DOM → registra le risposte di rete (documento, fetch, xhr) e cerca nomi, date e id.
- `goto` annullato dal redirect (`ERR_ABORTED`) → utente con Nest (onboarding: `withUser({})`); prima di cancellare i cookie, `page.goto("about:blank")`.
- `test-mirato` con lista lunga → gruppi di 4–5 spec, uno alla volta.
- Pagina ridisegnata → aggiorna spec a11y e visive delle altre aree che la aprono, prima della suite.
- Test unitario con oggetto a mano → non prova il lettore reale: una spec E2E per ogni lettore.
- Test che legge il CSS fino a un'intestazione → metti le sezioni nuove prima dei blocchi testati.
- Test instabile → prima la causa nel codice (può essere un difetto vero). Poi: (a) aspetta la scrittura prima del controllo; (b) sincronizzazione che riscrive il dato: aspetta la fine; (c) copia nascosta: `toHaveCount(1)`, poi `toBeVisible`.
- Test che passa sempre → deve fallire senza la correzione.
- Messaggio sotto un piede `sticky` → `scrollIntoView` (centrato se il piede sta sopra); `toBeInViewport` non basta: confronta il fondo del messaggio con la cima del piede.
- Attesa prima del controllo o del clic → `expect.poll` sui conteggi; realtime: `watchRealtime` prima di scrivere da fuori; modulo degli script: aspetta che `data-attesa` lasci il modulo.
