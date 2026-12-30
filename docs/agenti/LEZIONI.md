# Lezioni apprese

Una riga per lezione: `errore → regola`. Lezioni imposte da hook, CI o test: `LEZIONI-archivio.md`.

## Database e Supabase

- `.select()` dopo una scrittura resta appeso → rileggi con un'altra query.
- Nomi di colonne supposti → verifica nelle migrazioni.
- Deploy migrazioni fallito → il coordinatore controlla il run `db` su `main`; issue a Francesco.
- `security definer` con dati dal client → fonte in tabella lato server; il client manda solo id; la funzione verifica appartenenza, finestra e stato.
- Realtime `DELETE` senza filtro né RLS → arriva a tutti con il solo `id`: la pagina ignora gli id sconosciuti.
- `grant insert` su `id` → mai; la coda offline usa un id temporaneo e riconcilia con una lettura.
- «Solo io» o «Occupato» modificabili da altri → solo l'autore cambia persone e accompagnatore (`private`, trigger, test).
- Righe mascherate con tipi generati `string` → funzione unica in `src/lib/` con tipo a varianti (`isMasked`).
- RPC anonima «solo POST» → rifiuta ogni altro metodo prima di leggere; test per ciascuno.
- Serie scritta in più passi → copie fantasma su errore: una `security definer` in transazione, test con errore forzato.
- Limite per adulto controllato prima dell'insert → `pg_advisory_xact_lock` per membro, prima del conteggio.
- Serie settimanale con solo il giorno cambiato → se la regola resta, sposta i giorni della serie di pari distanza.
- Test RLS in un solo verso → provali entrambi, anche da admin: `update`/`delete` danno 0 righe, `insert` con id altrui `42501`.
- Cancellazione account che lascia il registro Auth → cancella le righe `auth` nella stessa transazione, o chiedi a Francesco.
- Lavoro su tutti i Nest esposto a chi chiama → `p_household_id` obbligatorio (`22023`); lavoro globale solo da `pg_cron`, via `private`.
- Regole di visibilità copiate in due funzioni → una sola fonte in `private`, o test di equivalenza.
- `security invoker` con ruolo e `private` → `service_role` bloccata: ruolo in un'istruzione a sé; pgTAP con chiave amministrativa.
- «Chi ha creato il Nest» → `joined_at = created_at`, mai `is_admin`: solo `create_household` crea l'adulto con account.
- Chiave primaria composta con FK → PostgREST la legge come tabella ponte: serve `id` proprio e `unique`.
- Retry con `p_client_request_id` già visto → risultato salvato prima di ogni controllo di stato.
- Codice FN nuovo → riservalo nel requisito prima della migrazione; elenco in `DATABASE.md`.
- Lista con limite ferma sui primi N file non lavorabili → cursore `p_after` su chiave ordinata (`collate "C"`).
- Valore nuovo di un enum rompe `npm run check` dell'app → prima della PR `db/*`, una `shared/*` che allarga i tipi.

## Sviluppo

- Date nel giorno sbagliato → UTC nel salvataggio, `Europe/Rome` nella visualizzazione, con funzioni centralizzate.
- Azione su una serie riapre la pagina su una sua volta → usa il giorno di inizio della volta (`toDayKey(startsAt)`).
- Sezione attiva per prefisso (`/casa/...`) → rotte attive per elenco esplicito; `aria-current="true"` per la sezione, `"page"` solo sull'indirizzo esatto.
- Form con dati personali senza `method="post"`/`action`, o `name` sul campo → POST verso rotta con 303; campo senza `name`.
- `next` controllato come stringa grezza → normalizza con `new URL(raw, base)`, verifica l'origine sul `pathname` e restituisci quello.
- Cookie cancellati con `maxAge: 0` restano → `expires: new Date(0)` con stessi `path`, `HttpOnly`, `SameSite`; con scadenza, `maxAge` ≥ 1 s.
- `redirect()` in server action rifiutato dal client o preso da un `try` → la action restituisce la destinazione; nei `catch` prima `unstable_rethrow`.
- Azione che cancella un cookie → Next ridisegna e il rimando gareggia col client: lo cancella una route che porta a destinazione (#1213).
- Guardia di sessione che mostra il contenuto su errore tecnico, o lettura parziale con `ok: true` → `{ ok: false, reason }` e «Riprova».
- Stessa parte d'interfaccia in due disposizioni con lo stesso `id` → un `id` per disposizione (`m-` o `d-`).
- «Vai al contenuto» con `next/link` che non sposta il focus → `<a href="#contenuto">` con `focus()` sul `main` (`tabIndex={-1}`).
- Cambia classe, costante, percorso, testo o valore predefinito del database → cerca il vecchio in `src/`, `tests/` e PR aperte.
- `role="status"` su un nodo che compare dopo → `div.zona-toast` sta sempre nella pagina e il messaggio vi entra senza ruolo; nei test `tests/fixtures/status.ts` (#1202).
- Voci in attesa in una lista → gli stessi giorni della pagina (computer: «I prossimi giorni», 7); mai un numero fisso, mai nei dati letti (#1204).
- Stato chiuso dal server (lista di partenza) → non lo chiude una voce in coda, ancora annullabile.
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
- PR grandi o JSX riscritto per intero → pochi file, modifiche mirate, commit frequenti.
- Rilettura in sottofondo che sposta il fuoco → annotazione, disegno e ripristino in un solo passo con `flushSync` dopo un `await`.
- Riga con avatar e testo al 200% → il testo resta fuori dall'avatar e dall'etichetta; prova a 200%.
- Gruppo visivo (contorno) senza `role` né nome → `role="group"` e `aria-label` dalla specifica; test su ruolo e nome.
- Due `router.refresh()` ravvicinati → Next può ricaricare tutta la pagina: una sola lettura, dopo la sincronizzazione.
- Fuoco da ridare dopo un re-render con `requestAnimationFrame` → `focusRequest`, passato a ogni montaggio (anche nei rami di errore).
- Riga in più in un blocco ad altezza fissa (griglia oraria) coperta dal blocco dopo → limita le righe del titolo; prova con titolo lungo.
- Percorso senza rete di un'azione privo di un esito → dà gli stessi riscontri di quello con rete (es. «Tolto.», errore).
- Pagina leggera (es. «Senza rete») che importa un modulo col client Supabase → sposta il pezzo in un file a sé.

## Design

- Grafiche «fatte dall'AI» o testi generici → mockup alla lettera; testi di bottoni specifici («Aggiungi», non «Scrivi»).
- Modulo lungo in finestra → testata fissa (`modale--impegno`), o «Salva» esce dallo schermo a 1280x800.
- Valore non approvato nel codice o nei dati → resta vuoto finché approvato; un test lo verifica.

## Processo

- Lista di issue o PR vuota → ricontrolla prima di creare issue.
- CI: esito solo sul commit pushato, a run completata. Run annullata → il coordinatore rilancia. Rosso di infrastruttura (CodeQL 500, porta `db`, pool saturo, «Data limit exceeded») → verifica sulla preview, `rerun-failed-jobs` una volta, poi segnala. Timeout senza test rossi → misura le ultime run e alzalo.
- Disco pieno nel worktree → `supabase stop --workdir`; a fine lavoro cancella `node_modules`, `.next`, `test-results`.
- Criterio scostato (anche privacy) → decidilo per iscritto prima del test; il titolo del test dice la regola nuova.
- Terzo visivo negativo sulla stessa pagina → Francesco sceglie per iscritto: A chiudi con richiesta condivisa, B altro giro.
- Analista: criterio oltre i limiti del database → controlla lunghezze e vincoli; checkout vecchio → `git fetch`.
- PR condivisa con `db/*` dipendenti → unisci in sequenza e rilancia la suite; migrazione che cambia test → prima una `fix/`; aspetto cambiato → riferimenti visivi in una `fix/` subito dopo.
- Riga in una tabella condivisa (`registro.md`) → conflitti: in coda, come sezione propria.
- Design approvato in ritardo o «da decidere» → un'issue per ogni punto, subito; rileggi i commenti di Francesco.
- File di corpo PR o issue chiamato `body.md` nello scratchpad → nome unico per agente e PR.
- Cookie tecnico nuovo → issue a `legale-privacy` per elenco cookie e registro (`docs/legale/`).
- `test` verde con parti `skipped` → esito non valido: contano solo le sei parti in `success`.
- CLI `supabase` tra gli aggiornamenti → cambia `src/types/database.ts`: lasciala fuori, va con un branch `db/*` (senza `package.json`: chiedi al coordinatore).
- `suite-completa` aggiunta senza nuovo push → rilancia l'ultima run della CI.
- Passi nel pannello Supabase → la PR dice quando farli rispetto al merge.
- Mail che il modello usa in casi diversi → ogni frase vera in tutti i casi.

## Test

- Selettori fragili (testi, classi, `.first()`, campi multipli) → ruolo e nome con `exact: true`, nel contenitore del test; nomi unici in galleria.
- Stili come stringhe (build minificata, commenti `/* */`) → normalizza prima del confronto.
- Misura di altezza o posizione → verifica il testo intero e leggibile; `height` che dipende dal font si esclude solo lì; elemento che React sostituisce → `expect.poll` finché stabile; area di tocco nel `::before` → `elementFromPoint`.
- Riferimento oltre tolleranza o pagina nuova → elencalo nella PR; `visual-baseline` sulla sola spec; colori condivisi o pagina ridisegnata → `update=all`.
- Pezzo piccolo che cambia (colori, iniziali, badge) → scatto dell'elemento con `maxDiffPixels: 10`: sulla pagina intera una lettera (38–68 px, #957) può passare sotto 40.
- CA nel nome del test → esiste nella issue ed è coperto, o non si cita.
- Stile del mockup cambiato con approvazione → il test elenca differenze e decisione; mai disattivarlo.
- UI: toast o `onMouseEnter` che ferma il conto → `page.mouse.move(0, 0)` prima dello scatto; `outline: none` → `:focus-within`.
- Copia nascosta in streaming → la trovano CSS e `getByText`: cerca per ruolo e nome; dopo un `goto` aspetta titolo e un solo `main` (#1288, #1298).
- `localStorage` fotografato all'arrivo del titolo → gli effetti scrivono dopo: prima aspetta la chiave (#1298).
- Dati condivisi tra test → utente proprio (usa e getta se in parallelo), cancellato nel `finally`; un seed per sessione; attendi il caricamento prima di un'assenza.
- `page.route` finto → solo la richiesta simulata (no prefetch, no navigazione); 500 con riprova a 1, 2, 4 s; `unrouteAll()` nel `finally`; con `setOffline` falliscono le scritture se `navigator.onLine` è falso.
- `route` su una pagina raggiunta con un rimando (3xx) → non la vede: intercetta la richiesta di partenza o ferma la prova prima (#1214, CA-10).
- Documento o `route` trattenuto finché i corpi non sono letti → Chromium non li consegna: copia ogni corpo mentre arriva (`tests/fixtures/response-bodies.ts`).
- `toBeVisible` è vero anche a opacità 0 → per misure, screenshot e axe aspetta `opacity` 1 e la fine delle animazioni (`waitForAnimationsToEnd`); pagina che si allarga mentre entra → `overflow-x: clip`.
- Stile calcolato vuoto (`""`) → elemento staccato (es. scheletro di rotta tolto da React): selettore nel suo contenitore e `toHaveCSS`.
- Coda offline che parte da sola mentre il test la riempie → server finto 500: non parte nulla.
- Screenshot a pagina intera → finestra alta fissa prima dello scatto (`100dvh` si taglia); ripeti `fit()` finché l'altezza è stabile.
- Testo nascosto (`.visivamente-nascosto`) in un nome → spazio prima della virgola: usa `font-size: 0`; test con `toHaveAccessibleName` esatto.
- Riscrittura di test → elenco dei CA prima e dopo: ognuno resta coperto.
- Date nei test → data calcolata o `pauseAt`, mai «oggi»; regex con anno facoltativo; conto alla rovescia: ferma l'orologio prima dell'azione e avanza di un passo esatto; `db` rosso per una data passata → PR minima di sblocco, unita per prima.
- Fixture con ruolo amministrativo → la scrittura testata passa dalla sessione; admin solo per preparare.
- Fixture che aggiorna `provider`/`provider_id` di un'identità → rifiutato (#1291): inserisci e cancella (#1294).
- Privacy solo sul DOM → registra le risposte di rete (documento, fetch, xhr) e cerca nomi, date e id.
- `goto` annullato dal redirect (`ERR_ABORTED`) → utente con Nest (`withUser({})`); prima di cancellare cookie o dati del telefono, `page.goto("about:blank")`.
- `test-mirato` con lista lunga → gruppi di 4–5 spec, uno alla volta.
- Pagina ridisegnata → aggiorna spec a11y e visive delle altre aree che la aprono, prima della suite.
- Test unitario con oggetto a mano → non prova il lettore reale: una spec E2E per ogni lettore.
- Test che legge il CSS fino a un'intestazione → metti le sezioni nuove prima dei blocchi testati.
- Test instabile → prima la causa nel codice (può essere un difetto vero). Poi: (a) aspetta la scrittura prima del controllo; (b) sincronizzazione che riscrive il dato: aspetta la fine.
- Test che passa sempre → deve fallire senza la correzione.
- Harness dei componenti montato sotto `/privacy` diventata lunga → lo scenario va in cima al `body` (`prepend`), o il clic scorre e sposta le misure (#1235).
- Service worker: bloccato nelle prove (`page.route` non lo vede); con `allow`, dopo `setOffline` aspetta che anche il worker veda la rete.
- Messaggio sotto un piede `sticky` → `scrollIntoView`; `toBeInViewport` non basta: confronta il fondo del messaggio con la cima del piede.
- Attesa prima del controllo o del clic → `expect.poll` sui conteggi; realtime: `watchRealtime` prima di scrivere da fuori; modulo degli script: aspetta che `data-attesa` lasci il modulo.
