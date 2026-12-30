# Lezioni apprese

Una riga per lezione: `errore → regola`. Lezioni imposte da hook, CI o test: `LEZIONI-archivio.md`.

## Database e Supabase

- `.select()` dopo una scrittura resta appeso → rileggi con un'altra query.
- Nomi di colonne supposti → verifica nelle migrazioni.
- Deploy migrazioni fallito → coordinatore: run `db` su `main`, issue a Francesco.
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
- Valore nuovo di un enum rompe i tipi dell'app → prima della `db/*` una `shared/*` che li allarga.

## Sviluppo

- Date nel giorno sbagliato → UTC nel salvataggio, `Europe/Rome` nella visualizzazione, con funzioni centralizzate.
- Azione su una serie riapre la pagina su una sua volta → usa il giorno di inizio della volta (`toDayKey(startsAt)`).
- Sezione attiva per prefisso (`/casa/...`) → rotte attive per elenco esplicito; `aria-current="true"` per la sezione, `"page"` solo sull'indirizzo esatto.
- Form con dati personali senza `method="post"`/`action`, o `name` sul campo → POST verso rotta con 303; campo senza `name`.
- `next` controllato come stringa grezza → normalizza con `new URL(raw, base)`, verifica l'origine sul `pathname` e restituisci quello.
- Cookie cancellati con `maxAge: 0` restano → `expires: new Date(0)` con stessi `path`, `HttpOnly`, `SameSite`; con scadenza, `maxAge` ≥ 1 s.
- `redirect()` in server action rifiutato dal client o preso da un `try` → la action restituisce la destinazione; nei `catch` prima `unstable_rethrow`.
- Azione che cancella un cookie → Next ridisegna e il rimando gareggia col client: lo cancella una route che porta a destinazione.
- Guardia di sessione che mostra il contenuto su errore tecnico, o lettura parziale con `ok: true` → `{ ok: false, reason }` e «Riprova».
- Stesso `id` in due disposizioni → un `id` per ciascuna (`m-` o `d-`).
- «Vai al contenuto» con `next/link` che non sposta il focus → `<a href="#contenuto">` con `focus()` sul `main` (`tabIndex={-1}`).
- Cambia classe, costante, percorso, testo o valore predefinito del database → cerca il vecchio in `src/`, `tests/`, documenti, skill e PR aperte.
- `role="status"` su un nodo che compare dopo → il messaggio entra, senza ruolo, in `div.zona-toast`, sempre nella pagina; test: `tests/fixtures/status.ts`.
- Voci in attesa in una lista → gli stessi giorni della pagina; mai un numero fisso, mai nei dati letti.
- Stato chiuso dal server (lista di partenza) → non lo chiude una voce in coda, ancora annullabile.
- Dati personali letti o restituiti oltre il necessario → si legge solo ciò che la pagina mostra.
- Componente condiviso con elemento pronto → possiede avviso, azioni e caricamento; la pagina passa dati e callback.
- Contesto condiviso con un solo posto → due azioni si sovrascrivono: un posto per variante, test di montaggio e smontaggio.
- Azione inattiva come `Link` → `aria-disabled` e `preventDefault`; test: `click({ force: true })` con controllo positivo.
- Scorciatoia globale ignorata con il fuoco in un campo → la specifica dice dove vale; test da un elemento non campo.
- Errore di rete distinto dal `code` → decide lo `status`: `0` rete, il resto server; `23505` a parte.
- `aria-pressed`/`aria-busy` con un effect → prop del componente condiviso (`richiesta-condivisa`); ripiego `useLayoutEffect` con issue citata.
- Preferenza letta senza controllare `error` → controllalo; il predefinito più protettivo («Solo io») si vede prima di salvare.
- Dati locali cancellati solo da «Esci» → cancellali a ogni uscita e all'accesso, con funzione in `src/lib/`.
- Regex `[^>]*` o `[\s\S]*?` su HTML esterno → tempo quadratico: usa `indexOf` e tetti di lunghezza; dopo un tag saltato riparti dopo il `>`.
- Accesso globale tolto → verifica che ne resti un altro, in ogni pagina e larghezza.
- Layout radice con `cookies()` → pagine dinamiche; due layout radice → ricarica e toast persi: un layout, cookie nelle sezioni.
- Cambio voce a pannello aperto → `Link replace`; chiusura con `router.back()` (`router.replace` se aperto dall'indirizzo); `history.replaceState(null, …)` aggiorna `useSearchParams`.
- Errore che tiene aperto un riquadro → Esc chiude prima il riquadro, poi il foglio; l'errore lo apre senza bloccarlo.
- Campo che cambia la scelta al solo fuoco → la scelta cambia solo con clic o digitazione (WCAG 3.2.1).
- Richiesta che deve finire prima del cambio pagina → `fetch` perde il `Set-Cookie`: usa `navigator.sendBeacon`.
- Con `cacheComponents`, `notFound()` lascia lo stato 200 → testa lo stato HTTP.
- PR grandi o JSX riscritto per intero → pochi file, modifiche mirate, commit frequenti.
- Rilettura in sottofondo che sposta il fuoco → annotazione, disegno e ripristino in un solo passo con `flushSync` dopo un `await`.
- Riga con avatar al 200% → testo fuori da avatar ed etichetta; prova a 200%.
- Gruppo visivo (contorno) senza `role` né nome → `role="group"` e `aria-label` dalla specifica; test su ruolo e nome.
- Due `router.refresh()` ravvicinati → Next può ricaricare tutta la pagina: una sola lettura, dopo la sincronizzazione.
- Fuoco da ridare dopo un re-render con `requestAnimationFrame` → `focusRequest`, passato a ogni montaggio (anche nei rami di errore).
- Blocco ad altezza fissa (griglia oraria): le righe in più finiscono coperte → limita le righe del titolo; prova con titolo lungo.
- Azione senza rete senza un esito → stessi riscontri di quella con rete («Tolto.», errore).
- Rilettura periodica che controlla solo la visibilità → anche `navigator.onLine`.
- Pagina leggera (es. «Senza rete») che importa un modulo col client Supabase → sposta il pezzo in un file a sé.

## Design

- Grafiche «fatte dall'AI» o testi generici → mockup alla lettera; testi di bottoni specifici («Aggiungi», non «Scrivi»).
- Finestra lunga → «Salva» esce dallo schermo: le finestre di `Sheet` hanno testata e piede fissi, quelle con colonna laterale no.
- `max()`/`min()`/`clamp()` con `var(--space-0)` (senza unità) → regola scartata; `0px` è vietato (CA-10): `calc((max(A, B) - B) / 2)`.
- Anello di fuoco su `::before` di una riga senza padding orizzontale → tocca il contenuto: `inset` negativo ai lati.
- Valore non approvato nel codice o nei dati → resta vuoto finché approvato; un test lo verifica.

## Processo

- Lista di issue o PR vuota → ricontrolla prima di creare issue.
- CI: esito solo sul commit pushato, a run completata; run annullata → rilancia il coordinatore. Rosso di infrastruttura (CodeQL 500, porta `db`, pool, «Data limit exceeded») → prova la preview, `rerun-failed-jobs` una volta, poi segnala. Timeout senza test rossi → misura le run e alzalo.
- PR con CA che dipendono da una PR non unita → «Parte di #N», non «Closes».
- Disco pieno nel worktree → `supabase stop --workdir`; a fine lavoro cancella `node_modules`, `.next`, `test-results`.
- Criterio scostato (anche privacy) → decidilo per iscritto prima del test; il titolo del test dice la regola nuova.
- Terzo visivo negativo sulla stessa pagina → Francesco sceglie per iscritto: A chiudi con richiesta condivisa, B altro giro.
- Analista: criterio oltre i limiti del database → controlla lunghezze e vincoli; checkout vecchio → `git fetch`.
- `shared/*` con `db/*` dipendenti → unisci in sequenza e rilancia la suite; migrazione che cambia test → prima una `fix/`; aspetto cambiato → riferimenti visivi in una `fix/` subito dopo.
- Riga in tabella condivisa (`registro.md`) → conflitti: sezione propria in coda.
- Design approvato in ritardo o «da decidere» → un'issue per ogni punto, subito; rileggi i commenti di Francesco.
- File di corpo PR o issue chiamato `body.md` nello scratchpad → nome unico per agente e PR.
- Cookie tecnico nuovo → issue a `legale-privacy` per elenco cookie e registro (`docs/legale/`).
- `test` verde con parti `skipped` → non vale: servono le sei in `success`.
- Aggiornare la CLI `supabase` cambia `src/types/database.ts` → lasciala fuori, va con un `db/*` (senza `package.json`: chiedi al coordinatore).
- `suite-completa` aggiunta senza nuovo push → rilancia l'ultima run della CI.
- Passi nel pannello Supabase → la PR dice quando farli rispetto al merge.
- Mail che il modello usa in casi diversi → ogni frase vera in tutti i casi.

## Test

- Selettori fragili (testi, classi, `.first()`, campi multipli) → ruolo e nome con `exact: true`, nel contenitore del test; nomi unici in galleria.
- Stili come stringhe (build minificata, commenti `/* */`) → normalizza prima del confronto.
- Misura di altezza o posizione → testo intero e leggibile; `height` che dipende dal font si esclude solo lì; elemento che React sostituisce → `expect.poll`; area di tocco nel `::before` → `elementFromPoint`.
- Riferimento oltre tolleranza o pagina nuova → elencalo nella PR; `visual-baseline` sulla sola spec; colori condivisi o pagina ridisegnata → `update=all`.
- Pezzo piccolo che cambia (colori, iniziali, badge) → scatto dell'elemento con `maxDiffPixels: 10`: sulla pagina intera passa sotto 40.
- CA nel nome del test → esiste nella issue ed è coperto, o non si cita.
- Stile del mockup cambiato con approvazione → il test elenca differenze e decisione; mai disattivarlo.
- UI: toast o `onMouseEnter` che ferma il conto → `page.mouse.move(0, 0)` prima dello scatto; `outline: none` → `:focus-within`.
- Copia nascosta o scheletro con un suo `main` (streaming, `loading.tsx`) → ruolo e nome; dopo `goto` o salvataggio aspetta un solo `main` o un elemento solo della pagina vera. Stile calcolato `""`: elemento staccato, usa `toHaveCSS` nel contenitore.
- `localStorage` letto all'arrivo del titolo → gli effetti scrivono dopo: aspetta la chiave.
- Axe o misure su `/accesso` durante l'entrata → `skipEntrance()` (`tests/fixtures/entrata-accesso.ts`); dei due `installApp` solo quello di `splash.ts` la segna vista.
- Lettura RPC nuova nelle prove senza rete → aggiungila a `DAY_READ` (`tests/fixtures/device-data.ts`).
- Dati condivisi tra test → utente proprio (usa e getta se in parallelo), cancellato nel `finally`; un seed per sessione; attendi il caricamento prima di un'assenza.
- `page.route` finto → solo la richiesta simulata (no prefetch, no navigazione); 500 con riprova a 1, 2, 4 s; `unrouteAll()` nel `finally`; con `setOffline` falliscono le scritture se `navigator.onLine` è falso.
- `route` su una pagina raggiunta con un rimando (3xx) → non la vede: intercetta la richiesta di partenza o ferma la prova prima.
- Corpi letti a documento o `route` trattenuto → Chromium non li consegna: copiali mentre arrivano (`tests/fixtures/response-bodies.ts`).
- `toBeVisible` vale anche a opacità 0 → prima di misure, screenshot e axe aspetta `waitForAnimationsToEnd`; pagina che si allarga entrando → `overflow-x: clip`.
- Coda offline che parte mentre il test la riempie → server finto 500.
- Screenshot a pagina intera → finestra alta fissa prima dello scatto (`100dvh` si taglia); ripeti `fit()` finché l'altezza è stabile.
- Testo nascosto (`.visivamente-nascosto`) in un nome → spazio prima della virgola: usa `font-size: 0`; test con `toHaveAccessibleName` esatto.
- Riscrittura di test → elenco dei CA prima e dopo: ognuno resta coperto.
- Date nei test → calcolate o `pauseAt`, mai «oggi»; regex con anno facoltativo; conti alla rovescia: orologio fermo prima dell'azione, passo esatto; `db` rosso per data passata → PR minima, unita per prima.
- Fixture con ruolo amministrativo → la scrittura testata passa dalla sessione; admin solo per preparare.
- Privacy solo sul DOM → registra le risposte di rete (documento, fetch, xhr) e cerca nomi, date e id.
- `goto` annullato dal redirect (`ERR_ABORTED`) → utente con Nest (`withUser({})`); prima di cancellare cookie o dati, o di togliere la rete, `about:blank` (la pagina vecchia legge ancora).
- `test-mirato` con lista lunga → gruppi di 4–5 spec, uno alla volta.
- Pagina ridisegnata → aggiorna spec a11y e visive delle altre aree che la aprono, prima della suite.
- Test unitario con oggetto a mano → non prova il lettore reale: una spec E2E per ogni lettore.
- Test che legge il CSS fino a un'intestazione → metti le sezioni nuove prima dei blocchi testati.
- Test instabile → prima la causa nel codice (può essere un difetto vero). Poi: (a) aspetta la scrittura prima del controllo; (b) sincronizzazione che riscrive il dato: aspetta la fine.
- Test che passa sempre → deve fallire senza la correzione.
- Harness dei componenti sotto `/privacy` lunga → scenario in cima al `body` (`prepend`), o il clic scorre.
- Service worker: bloccato nelle prove (`page.route` non lo vede); con `allow`, dopo `setOffline` aspetta che anche il worker veda la rete.
- Messaggio sotto un piede `sticky` → `scrollIntoView`; `toBeInViewport` non basta: confronta il suo fondo con la cima del piede.
- Controllo o clic troppo presto → `expect.poll` sui conteggi; `watchRealtime` prima di scrivere da fuori; aspetta che `data-attesa` lasci il modulo; `networkidle` a pagina caricata non attende: `waitForResponse`.
