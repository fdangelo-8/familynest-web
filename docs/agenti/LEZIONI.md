# Lezioni apprese

Una riga per lezione: `errore → regola`. Lezioni imposte da hook, CI o test: `LEZIONI-archivio.md`.

## Database e Supabase

- `.select()` dopo una scrittura resta appeso → rileggi con un'altra query.
- Colonne supposte → verifica nelle migrazioni.
- Deploy migrazioni fallito → coordinatore: run `db` su `main`, issue a Francesco.
- `security definer` con dati dal client → fonte in tabella server; il client manda solo id; verifica appartenenza, finestra, stato.
- Realtime `DELETE` senza filtro né RLS → arriva a tutti col solo `id`: la pagina ignora gli id sconosciuti.
- `grant insert` su `id` → mai; coda offline: id temporaneo, riconciliato con una lettura.
- «Solo io» o «Occupato» modificabili da altri → solo l'autore cambia persone e accompagnatore (`private`, trigger, test).
- Righe mascherate tipizzate `string` → funzione unica in `src/lib/` con tipo a varianti (`isMasked`).
- RPC anonima «solo POST» → rifiuta gli altri metodi prima di leggere; test per ciascuno.
- Serie scritta in più passi → copie fantasma su errore: una `security definer` in transazione, test con errore forzato.
- Limite per adulto controllato prima dell'insert → `pg_advisory_xact_lock` per membro, poi conta.
- Serie settimanale, cambia solo il giorno → se la regola resta, sposta i giorni della serie di pari distanza.
- RLS provata in un verso → entrambi, anche da admin: `update`/`delete` 0 righe, `insert` con id altrui `42501`.
- Cancellazione account che lascia il registro Auth → cancella le righe `auth` nella stessa transazione, o chiedi a Francesco.
- Lavoro su tutti i Nest esposto al chiamante → `p_household_id` obbligatorio (`22023`); globale solo da `pg_cron`, via `private`.
- Regole di visibilità copiate in due funzioni → una sola fonte in `private`, o test di equivalenza.
- `security invoker` con ruolo e `private` blocca `service_role` → ruolo in un'istruzione a sé; pgTAP con chiave amministrativa.
- «Chi ha creato il Nest» → `joined_at = created_at`, mai `is_admin`: solo `create_household` crea l'adulto con account.
- PK composta con FK → per PostgREST è una tabella ponte: `id` proprio e `unique`.
- Retry con `p_client_request_id` già visto → risultato salvato prima di ogni controllo di stato.
- Codice FN nuovo → riservalo nel requisito prima della migrazione; elenco in `DATABASE.md`.
- Lista con limite ferma sui primi N file non lavorabili → cursore `p_after` su chiave ordinata (`collate "C"`).
- Valore nuovo di un enum rompe i tipi dell'app → prima della `db/*` una `shared/*` che li allarga.

## Sviluppo

- Date nel giorno sbagliato → salva in UTC, mostra in `Europe/Rome`, con funzioni centralizzate.
- Azione su una serie riapre la pagina su una sua volta → usa il giorno di inizio della volta (`toDayKey(startsAt)`).
- Sezione attiva per prefisso (`/casa/...`) → elenco esplicito di rotte; `aria-current="true"` per la sezione, `"page"` solo sull'indirizzo esatto.
- Form con dati personali senza `method="post"`/`action`, o `name` sul campo → POST verso rotta con 303; campo senza `name`.
- `next` controllato come stringa grezza → `new URL(raw, base)`, verifica origine sul `pathname` e restituisci quello.
- Cookie che resta (`maxAge: 0`) → `expires: new Date(0)`, stessi `path`, `HttpOnly`, `SameSite`; con scadenza, `maxAge` ≥ 1 s. Se lo cancella un'azione, il ridisegno di Next gareggia col rimando: usa una route che porta a destinazione.
- `redirect()` in server action rifiutato dal client o preso da un `try` → restituisci la destinazione; nei `catch` prima `unstable_rethrow`.
- Guardia di sessione che mostra il contenuto su errore tecnico, o lettura parziale con `ok: true` → `{ ok: false, reason }` e «Riprova».
- Preferenza letta senza controllare `error` → controllalo; il predefinito più protettivo («Solo io») si vede prima di salvare.
- Stesso `id` in due disposizioni → uno ciascuna (`m-`, `d-`).
- «Vai al contenuto» con `next/link` non sposta il focus → `<a href="#contenuto">`, `focus()` sul `main` (`tabIndex={-1}`).
- Cambia classe, costante, percorso, testo o default del database → cerca il vecchio in `src/`, `tests/`, documenti, skill, PR aperte.
- `role="status"` su un nodo che compare dopo → messaggio senza ruolo in `div.zona-toast`, sempre in pagina (`tests/fixtures/status.ts`).
- Voci in coda → in lista gli stessi giorni della pagina (mai numero fisso né nei dati letti); ancora annullabili, non chiudono uno stato del server (lista di partenza).
- Dati personali letti o restituiti in eccesso → solo ciò che la pagina mostra.
- Componente condiviso con elemento pronto → possiede avviso, azioni, caricamento; la pagina passa dati e callback.
- Contesto condiviso con un posto solo → due azioni si sovrascrivono: un posto per variante, test di montaggio e smontaggio.
- Azione inattiva come `Link` → `aria-disabled` e `preventDefault`; test: `click({ force: true })` con controllo positivo.
- Scorciatoia globale ignorata in un campo → la specifica dice dove vale; test da un elemento non campo.
- Rete → decide lo `status`, non il `code` (`0` rete, il resto server; `23505` a parte); senza rete stessi riscontri («Tolto.», errore); la rilettura periodica controlla visibilità e `navigator.onLine`.
- `aria-pressed`/`aria-busy` con un effect → prop del componente condiviso (`richiesta-condivisa`); ripiego `useLayoutEffect` con issue citata.
- Dati locali cancellati solo da «Esci» → a ogni uscita e all'accesso, con funzione in `src/lib/`.
- Regex `[^>]*` o `[\s\S]*?` su HTML esterno → quadratica: `indexOf` e tetti di lunghezza; dopo un tag saltato riparti dopo il `>`.
- Accesso globale tolto → ne resti un altro, in ogni pagina e larghezza.
- Layout radice con `cookies()` → pagine dinamiche; due layout radice → ricarica e toast persi: un layout, cookie nelle sezioni.
- Cambio voce a pannello aperto → `Link replace`; chiusura con `router.back()` (`router.replace` se aperto dall'indirizzo); `history.replaceState(null, …)` aggiorna `useSearchParams`.
- Errore che tiene aperto un riquadro → Esc chiude prima il riquadro, poi il foglio; l'errore lo apre senza bloccarlo.
- Scelta che cambia al solo fuoco → solo con clic o digitazione (WCAG 3.2.1).
- Richiesta che deve finire prima del cambio pagina → `fetch` perde il `Set-Cookie`: usa `navigator.sendBeacon`.
- Con `cacheComponents`, `notFound()` lascia lo stato 200 → testa lo stato HTTP.
- PR grandi o JSX riscritto per intero → pochi file, modifiche mirate, commit frequenti.
- Fuoco perso al re-render → rilettura in sottofondo: annota, disegna e ripristina in un passo (`flushSync` dopo un `await` o in un timer); invece di `requestAnimationFrame`, `focusRequest` passato a ogni montaggio (anche nei rami di errore).
- Riga con avatar → testo fuori da avatar ed etichetta; prova a 200%.
- Contorno di gruppo senza `role` né nome → `role="group"` e `aria-label` dalla specifica; test su ruolo e nome.
- Due `router.refresh()` ravvicinati possono ricaricare la pagina → una sola lettura, dopo la sincronizzazione.
- Blocco ad altezza fissa (griglia oraria) copre righe → limita le righe del titolo; prova un titolo lungo.
- Pagina leggera («Senza rete») che importa il client Supabase via un modulo → sposta il pezzo in un file a sé.

## Design

- Grafiche «fatte dall'AI», testi generici → mockup alla lettera; bottoni specifici («Aggiungi», non «Scrivi»).
- Finestra lunga → «Salva» esce dallo schermo: le finestre di `Sheet` hanno testata e piede fissi, quelle con colonna laterale no.
- `max()`/`min()`/`clamp()` con `var(--space-0)` (senza unità) scarta la regola; `0px` vietato (CA-10) → `calc((max(A, B) - B) / 2)`.
- Anello di fuoco su `::before` di riga senza padding orizzontale tocca il contenuto → `inset` negativo ai lati.
- Valore non approvato nel codice o nei dati → vuoto finché approvato; un test lo verifica.

## Processo

- Lista di issue o PR vuota → ricontrolla prima di creare issue.
- CI: esito solo sul commit pushato, a run completata; `test` verde con parti `skipped` non vale: servono le sei in `success`; run annullata: rilancia il coordinatore; `suite-completa` aggiunta senza nuovo push → rilancia l'ultima run della CI.
- CI rossa di infrastruttura (CodeQL 500, porta `db`, pool, «Data limit exceeded») → prova la preview, `rerun-failed-jobs` una volta, poi segnala. Timeout senza test rossi → misura le run e alzalo.
- CA che dipendono da una PR non unita → «Parte di #N», non «Closes».
- Disco pieno nel worktree → `supabase stop --workdir`; a fine lavoro cancella `node_modules`, `.next`, `test-results`.
- Criterio scostato (anche privacy) → decidilo per iscritto prima del test; il titolo del test dice la regola nuova.
- Terzo visivo negativo sulla stessa pagina → Francesco sceglie per iscritto: A chiudi con richiesta condivisa, B altro giro.
- Analista: criterio oltre i limiti del database → controlla lunghezze e vincoli; checkout vecchio → `git fetch`.
- `shared/*` con `db/*` dipendenti → unisci in sequenza e rilancia la suite; migrazione che cambia test: prima una `fix/`; aspetto cambiato: riferimenti visivi in una `fix/` subito dopo.
- Riga in tabella condivisa (`registro.md`) → conflitti: sezione propria in coda.
- Design approvato in ritardo o «da decidere» → subito un'issue per punto; rileggi i commenti di Francesco.
- `body.md` nello scratchpad → nome unico per agente e PR.
- Cookie tecnico nuovo → issue a `legale-privacy` per elenco cookie e registro (`docs/legale/`).
- CLI `supabase` aggiornata cambia `src/types/database.ts` → lasciala fuori, va con un `db/*` (senza `package.json`: chiedi al coordinatore).
- Passi nel pannello Supabase → la PR dice quando farli rispetto al merge.
- Mail del modello usata in più casi → ogni frase vera in tutti.

## Test

- Selettori fragili (testi, classi, `.first()`, campi multipli) → ruolo e nome con `exact: true`, nel contenitore del test; nomi unici in galleria.
- Stili come stringhe (build minificata, commenti `/* */`) → normalizza prima del confronto.
- Misure → testo intero e leggibile; escludi `height` solo dove dipende dal font; elemento che React sostituisce: `expect.poll`; area di tocco nel `::before`: `elementFromPoint`; sotto un piede `sticky`: `scrollIntoView` e confronta il fondo con la cima del piede (`toBeInViewport` non basta).
- Screenshot oltre tolleranza o pagina nuova → elencalo nella PR; `visual-baseline` sulla sola spec (`update=all` per colori condivisi o pagina ridisegnata). Pezzo piccolo (colori, iniziali, badge): scatto dell'elemento con `maxDiffPixels: 10` (a pagina intera passa sotto 40). Pagina intera: finestra alta fissa (`100dvh` si taglia), ripeti `fit()` finché l'altezza è stabile.
- Toast o `onMouseEnter` che ferma il conto → `page.mouse.move(0, 0)` prima dello scatto; `outline: none` → `:focus-within`.
- Riferimenti visivi orfani → mai cancellarli a mano: `visual-baseline` con `pulisci=true` e `commit=true`, poi controlla l'elenco delle cancellazioni; quelli delle spec con test saltati restano anche così.
- Salto per un servizio di prova assente → una sola funzione decide: in CI il test fallisce, non salta; il «non risponde» non si ricorda per sempre.
- CA nel nome del test → esiste nella issue ed è coperto, o non si cita; test riscritti: stessi CA coperti, elenco prima e dopo.
- Stile del mockup cambiato con approvazione → il test elenca differenze e decisione; mai disattivarlo.
- Copia nascosta o scheletro con un suo `main` (streaming, `loading.tsx`) → ruolo e nome; dopo `goto` o salvataggio aspetta un solo `main` o un elemento solo della pagina vera. Stile calcolato `""` = elemento staccato: `toHaveCSS` nel contenitore.
- Animazioni (`toBeVisible` vale a opacità 0) → `waitForAnimationsToEnd` prima di misure, screenshot, axe; pagina che si allarga entrando: `overflow-x: clip`.
- Axe o misure su `/accesso` durante l'entrata → `skipEntrance()` (`tests/fixtures/entrata-accesso.ts`); dei due `installApp` solo quello di `splash.ts` la segna vista.
- Senza rete → il service worker è bloccato nelle prove (`page.route` non lo vede); con `allow`, dopo `setOffline` aspetta che anche il worker veda la rete; lettura RPC nuova in `DAY_READ` (`tests/fixtures/device-data.ts`).
- `page.route` → simula solo la richiesta voluta (no prefetch, no navigazione); 500 riprova a 1, 2, 4 s; `unrouteAll()` nel `finally`; con `setOffline` le scritture falliscono se `navigator.onLine` è falso; coda offline che parte mentre la riempi: server finto 500; dopo un 3xx `route` non vede la pagina: intercetta la richiesta di partenza o ferma prima.
- Privacy solo sul DOM → cerca nomi, date e id nelle risposte di rete (documento, fetch, xhr); Chromium non dà i corpi letti a documento o `route` trattenuto: copiali mentre arrivano (`tests/fixtures/response-bodies.ts`).
- Dati condivisi tra test → utente proprio (usa e getta se in parallelo), cancellato nel `finally`; un seed per sessione; attendi il caricamento prima di un'assenza; admin solo per preparare, la scrittura testata passa dalla sessione.
- Controllo o clic troppo presto → `expect.poll` sui conteggi; `watchRealtime` prima di scrivere da fuori; aspetta che `data-attesa` lasci il modulo; `networkidle` a pagina caricata non attende (`waitForResponse`); `localStorage` si scrive dopo il titolo (effetti): aspetta la chiave.
- `.visivamente-nascosto` in un nome mette uno spazio prima della virgola → usa `font-size: 0`; `toHaveAccessibleName` esatto.
- Date nei test → calcolate o `pauseAt`, mai «oggi» (`today()` letto una volta per test); regex con anno facoltativo; conti alla rovescia: orologio fermo prima dell'azione, passo esatto; `db` rosso per data passata: PR minima, unita per prima.
- `goto` annullato dal redirect (`ERR_ABORTED`) → utente con Nest (`withUser({})`); prima di cancellare cookie o dati, o togliere la rete, `about:blank` (la pagina vecchia legge ancora).
- `test-mirato` con lista lunga → gruppi di 4–5 spec, uno alla volta.
- Porta 543xx scritta in un test → in CI è 243xx: indirizzi locali dalle variabili di `test.env`.
- Pagina ridisegnata → aggiorna spec a11y e visive delle altre aree che la aprono, prima della suite.
- Test che non prova nulla → deve fallire senza la correzione; un unitario con oggetto a mano non prova il lettore reale: una spec E2E per lettore.
- Test che legge il CSS fino a un'intestazione → sezioni nuove prima dei blocchi testati.
- Test instabile → prima la causa nel codice (può essere un difetto vero), poi aspetta la scrittura prima del controllo; sincronizzazione che riscrive il dato: aspetta la fine.
- Harness sotto `/privacy` lunga → scenario in cima al `body` (`prepend`), o il clic scorre.
