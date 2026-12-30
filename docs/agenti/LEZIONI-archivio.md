# Archivio delle lezioni

Lezioni già imposte da un controllo automatico (hook, CI, script, test) o dalle istruzioni fisse degli agenti in `.claude/agents/`. Il controllo le fa rispettare, quindi non servono più a ricordarle a chi scrive codice. Restano qui per tracciare da dove viene ogni regola. Se un controllo cambia, si aggiorna questo file e, se serve, si riporta la lezione in `docs/agenti/LEZIONI.md`.

Le lezioni unite in una regola di `LEZIONI.md` durante la compattazione sono nel file precedente: `git show 9836c50:docs/agenti/LEZIONI.md`.

## Database e Supabase

- `package.json` o lockfile fuori da `shared/*` (o `admin/*`) → guard rosso; anche le PR di sole dipendenze vogliono «Closes #N».
  > Imposta da: `.github/workflows/guard.yml`.
- Test pgTAP in `supabase/tests/` scritti dal tester o dal coordinatore → li scrive solo l'architetto dati nel branch `db/*`, perché gli hook lo impongono; il tester funzionale indica i casi mancanti nella PR, senza scriverli.
  > Imposta da: `.claude/hooks/guard-files.mjs` (`supabase/` si modifica solo da `architetto-dati` su `db/*`) e `.claude/agents/architetto-dati.md`.
- PR di sola documentazione bloccate perché la verifica `db` non partiva mai → la verifica `db` parte sempre; se la PR tocca solo `docs/**` o `*.md` salta i passi del database e finisce verde.
  > Imposta da: `.github/workflows/db.yml`.
- Policy RLS riscritte al volo per un bug → si cambiano solo con migrazione e test pgTAP.
  > Imposta da: ARCHITETTURA §6 (migrazioni su `db/*`) e `.github/workflows/db.yml` (pgTAP da zero).
- PR `db/*` con file fuori da `supabase/`, `src/types/database.ts` e `docs/` → guard rosso; i test e2e vanno nel branch della pagina.
  > Imposta da: `.github/workflows/guard.yml` (un branch `db/*` tocca solo quelle aree).
- `security definer`, `service_role` o `pg_cron` che scrive (anche `run_scheduled_*`) → blocco `exception when integrity_constraint_violation` con `private.raise_without_detail(sqlstate, sqlerrm)`; niente `language sql`. Le scritture dirette sotto RLS non portano dettaglio.
  > Imposta da: test di catalogo pgTAP (controllo dei blocchi di eccezione nelle funzioni che scrivono).
- Due funzioni con lucchetti in ordine diverso → stallo: un solo ordine nella migrazione, anche se la funzione aggiorna un altro membro.
  > Imposta da: `supabase/tests/household_lock_order.test.sql` in modo parziale: controlla nel sorgente la posizione dei lucchetti solo di `accept_invitation_with_color`, `delete_own_account`, `invite_adult` e `request_account_deletion`; le funzioni nuove vanno aggiunte (riga in `LEZIONI.md`).
- Scadenza dei dati in un trigger di scrittura → job `pg_cron`.
  > Imposta da: archiviata dal coordinatore il 27/12 per spazio, argomento raro.

## Sviluppo

- Da `feat/*` non si tocca `components.css` né file condivisi → scostamenti di misura in una richiesta condivisa (`richiesta-condivisa`), senza bloccare la PR.

  > Imposta da: `guard`, che su `feat/*` fa fallire la PR se tocca `src/app/components.css` (verificato su PR #740).

- «Nest» scritto a mano in un componente o in un messaggio (anche di conferma) → `BRAND.short`, `BRAND` o `brandText()` / `{nest}` da `src/lib/brand.ts`.
  > Imposta da: `tests/e2e/brand-static.spec.ts` (#502, CA-12 per i messaggi; #1035 ha corretto «Svuota tutto»).
- Campo con `autoFocus` (lista vuota) → il primo Tab salta «Vai al contenuto»: il fuoco iniziale vale finché il campo non si usa; il link non si ruba se ha già il fuoco.
  > Imposta da: `tests/e2e/casa-spesa.spec.ts` (CA-28, fuoco nel campo a lista vuota, riga 785) e `tests/e2e/correzioni-proposte.spec.ts` (CA-11 di #67, riga 501); correzione in #1035.
- Mai importare `package.json` nel codice del client → tutto il file finisce nel bundle; la versione è la costante `APP_VERSION` in `src/lib/app-version.ts`, senza import.
  > Imposta da: `tests/e2e/aspetto-pezzi.spec.ts` CA-16 (`APP_VERSION` uguale alla versione di `package.json`) e CA-17 (nei file mandati al browser non c'è il resto di `package.json`); correzione di #1017.
- `aria-current="page"` su tutte le pagine di una sezione → `"true"` per la sezione, `"page"` solo sull'indirizzo esatto (`getNavAriaCurrent`).
  > Imposta da: `tests/e2e/correzioni-proposte.spec.ts` e `tests/e2e/layout.spec.ts`: il controllo copre solo BottomNav e SideNav (`getNavAriaCurrent`); le altre navigazioni di sezione restano in `LEZIONI.md`.
- CSS module o `<style>` sotto `(app)` → niente; le classi di disposizione vanno nel blocco del designer di `components.css`, via `richiesta-condivisa`.
  > Imposta da: `.claude/agents/sviluppatore.md` (righe 43 e 58).
- Chiave salvata nuova con «familynest.» in `src/` → usa un nome senza il prodotto (es. `casa.view`).
  > Imposta da: brand-static (CI, CA-1).
- `VisuallyHidden` con spazi a inizio o fine → lo spazio lo mette la struttura; il test normalizza gli spazi.
  > Imposta da: test a11y e e2e che normalizzano gli spazi.
- Costante di un modulo `"use client"` importata dal server → dal server solo `import type`.
  > Imposta da: `npm run build` e test E2E sul rendering delle pagine.

## Processo

- PR condivisa o `db/*` che tocca CSS condiviso, trigger o funzioni → etichetta `suite-completa` prima del merge; `test-mirato` e `check` non bastano.
  > Imposta da: `.github/workflows/ci.yml` (la suite completa parte con l'etichetta `suite-completa`).
- `gh issue …` e `gh pr …` falliscono con «GitHub GraphQL is not available» → usare `node scripts/agenti/gh.mjs`, che usa l'API REST.
  > Imposta da: `.claude/hooks/guard-bash.mjs` (blocca `gh issue`, `gh pr`, `gh label`, `gh project`) e la skill `flusso-git`.
- Due tester in parallelo sulla stessa PR condividono branch locale e indice git: un commit ha cancellato per errore gli spec dell'altro → ogni tester committa solo i propri file con pathspec esplicito, fa `git pull --no-rebase` prima del push e controlla `git show --stat` del proprio commit.
  > Imposta da: `.claude/agents/tester-funzionale.md` (pull prima del commit, pathspec esplicito, nessun `git add -A`).
- Job di un workflow con lo stesso nome della suite completa (`test`): `pr-checks` tiene un solo controllo per nome, e il test mirato nascondeva una suite rossa → il job mirato ha un nome suo.
  > Imposta da: `.github/workflows/ci.yml` (job `test (parte N)` e riassuntivo `test`).
- Vercel conta anche le build ignorate nel limite di 100 deployment al giorno del piano gratuito → per i rami senza anteprima si usa `git.deploymentEnabled` in `vercel.json`.
  > Imposta da: `vercel.json`.
- Due `test-mirato` sullo stesso branch si annullano a vicenda (gruppo di concorrenza per ref) → si lanciano a turno, uno alla volta.
  > Imposta da: `.github/workflows/test-mirato.yml` (gruppo di concorrenza per branch e spec; due spec diverse non si annullano più).
- Branch temporaneo creato sul remoto (per un test o una prova) → gli agenti non possono cancellarlo: niente branch temporanei sul remoto, solo locali o il branch della propria PR.
  > Imposta da: `.claude/agents/tester-funzionale.md` («mai creare branch remoti temporanei»).
- PR di una fondamenta `shared/*` con `Refs #n` nel corpo, e guard rosso → il guard vuole `Closes #<n>` nel corpo di ogni PR, anche delle fondamenta; `Refs` non basta.
  > Imposta da: `.github/workflows/guard.yml` (la descrizione deve contenere `Closes #<numero>`).
- Sviluppatore che risponde FATTO senza aver eseguito i test della propria pagina → prima di FATTO lancia il workflow `test-mirato` sulle spec della pagina e scrive l'esito nella PR.
  > Imposta da: `.claude/agents/sviluppatore.md` (sezione «Test mirati prima di consegnare»).
- Test instabili che passano solo al secondo tentativo restano nascosti in CI → il tester li segnala con i numeri delle run e il coordinatore apre subito una issue.
  > Imposta da: `.claude/agents/tester-funzionale.md` (sezione «Regole», test instabili).
- Hook che blocca un comando, aggirato con uno script, `sed -i` o una copia del file, poi annullato → mai aggirare hook, CI o test, nemmeno per annullare: si usa lo strumento che l'hook indica oppure ci si ferma con `BLOCCATO` e si scrive l'esito.
  > Imposta da: `.claude/hooks/guard-bash.mjs` (blocca anche l'opzione git che salta i controlli) e la sezione «Controlli automatici» di tutti gli agenti.
- Suite divisa in più parti con controlli chiamati `test (1)`, `test (2)`, `test (3)`: la protezione di `main` chiede un controllo `test` → un job riassuntivo `test` sopra le parti, verde se sono verdi o saltate, rosso se una parte fallisce o viene annullata.
  > Imposta da: `.github/workflows/ci.yml` (job «Esito delle tre parti»).
- Protezione di `main` non applicata sul piano gratuito → nessun agente conta su GitHub per bloccare un merge; una PR è pronta solo con `pr-checks <n>` verde.
  > Imposta da: ARCHITETTURA §8 (ruleset `protezione-main` configurato ma non applicato).
- `.claude/worktrees/` non tracciati → non si committano né si «sistemano».
  > Imposta da: `.gitignore` (`.claude/worktrees/`).
- Push con `check` o `build` rotti dopo un push di soli test → prima di ogni push `npm run check` e `npm run build`.
  > Imposta da: skill `flusso-git` («Prima del push: anche npm run build») e hook a fine turno.
- Suite Playwright completa a ogni push, con i minuti esauriti → gira su `main` e sulle PR con `in-test` o `pronta-per-francesco`; un solo push per lavoro, dopo i controlli locali.
  > Imposta da: ARCHITETTURA §9 e i workflow CI (`ci.yml`, `test-mirato.yml`).
- `npm run check` nella copia principale con migliaia di errori dai worktree → `.claude/worktrees/**` è escluso da ESLint.
  > Imposta da: `eslint.config.mjs` (`.claude/worktrees/**`).
- Script o file condivisi (`scripts/`, `.env.example`, `package.json`) affidati all'architetto dati → solo su `shared/*`.
  > Imposta da: `.claude/hooks/guard-files.mjs` (file condivisi e configurazione solo su `shared/*`).
- Edit bloccato da un hook, aggirato con `sed -i` (tester, commit 710eabe, 3 righe corrette: resta errore) → solo Edit o Write; mai `sed -i`, script, `tee`, copie, nemmeno per annullare; altrimenti `BLOCCATO`. Dal 26/11 `sed -i`, `perl -i`, `ruby -i`, `awk -i inplace`, `ed`, `ex` e le redirezioni o `tee` verso file del repository sono bloccati su qualsiasi percorso, per tutti gli agenti (dopo tre casi del 25-26/11 su test e documentazione).
  > Imposta da: `.claude/hooks/guard-bash.mjs` (#627, limiti in #630). Dal 20/12 (approvato da Francesco) l'hook blocca anche gli script che scrivono file: `python -c`, `node -e` (e `ruby -e`, `perl -e`, `deno eval`, `bun -e`) o un heredoc verso l'interprete che usano `open(..., "w")`, `writeFile`, `write_text`, `shutil.copy` e simili. Vale anche per il codice passato con una pipe (`echo ... | python3`). Bloccati pure `cp`, `mv`, `install` e `rsync` con destinazione nel repository (esclusi `git mv`, `install -d`, e le destinazioni in `/tmp`, scratchpad e `/dev/null`; nelle sessioni `admin/*` la copia di file di configurazione resta ammessa). Restano permessi gli script che leggono o stampano e quelli lanciati da file (`node scripts/agenti/gh.mjs`).
- `git checkout` nella copia principale che cambia il branch agli altri → si lavora solo nel proprio worktree; per leggere un altro commit (revisore) usa `git show <ref>:<file>`.
  > Imposta da: ARCHITETTURA §5 (un git worktree per agente) e skill `flusso-git`.
- `main` rosso per ore dopo un merge → il coordinatore segue la CI di `main` fino all'esito, dopo ogni merge.
  > Imposta da: ARCHITETTURA §5 (se `main` diventa rosso, la correzione viene prima di tutto).
- Script o file temporanei in cartelle condivise tra agenti → ogni agente lavora nel proprio worktree, con file dal prefisso unico (numero di issue o PR).
  > Imposta da: ARCHITETTURA §5 (un git worktree isolato per agente).
- Sviluppo senza criteri di accettazione numerati → l'analista li scrive prima; senza, la PR fa più giri di correzioni.
  > Imposta da: ARCHITETTURA §4 (l'analista consegna requisito e criteri prima dello sviluppo).
- Skill esterne → copia fissa, letta tutta, senza script né login; licenza in `LICENZE-TERZE-PARTI.md`.
  > Imposta da: ARCHITETTURA §2 (nessun pacchetto o skill senza approvazione) e `.claude/skills/LICENZE-TERZE-PARTI.md`.
- Push da copia locale vecchia → annulla lavoro già unito → `git pull --rebase origin <branch>` prima del push (tester: `--no-rebase`).
  > Imposta da: skill `flusso-git`, sezione «Lavorare sul branch di un altro agente».
- Modifica con `sed -i`, `cat >>`, `tee`, redirezioni o script Python/Node → vietata anche sui test: solo Edit e Write.
  > Imposta da: `CLAUDE.md` (decisione di Francesco del 05/11) e hook in `.claude/settings.json` / `.claude/hooks/`.
- PR che chiude solo una parte di una issue → la CI vuole «Closes #N»: apri una issue per la parte, chiudila con «Closes»; la PR madre scrive «Refs #N».
  > Imposta da: `.github/workflows/guard.yml` (la descrizione di fix/, feat/, shared/, db/ deve contenere «Closes #N»).
- Comando bloccato da hook o modalità automatica (21–22/12: `cat >>` sul progetto, script Python vuoto) → non si riprova per altra via: solo Edit e Write, niente script che scrivono file né redirezioni. Permessi: script che leggono o stampano, scritture in /tmp, scratchpad o /dev/null.
  > Imposta da: `.claude/hooks/guard-bash.mjs` (redirezioni, `tee`, `cp`/`mv`, script che scrivono file).
- PR `shared/*` nata da una pagina → apri prima la sua issue, poi lancia lo sviluppatore (il «Closes #N» lo chiede `guard`).
  > Imposta da: `.github/workflows/guard.yml` (il «Closes #N» nel corpo); il passo «apri prima la issue» è procedura, non controllo.

## Test

- Porta del database locale occupata sul runner, con il controllo `db` rosso senza bug → `db.yml` riprova una volta dopo uno stop pulito; se il controllo cade per la porta, si rilancia prima di cercare un bug.
  > Imposta da: `.github/workflows/db.yml` (porte spostate a 243xx, #643; riprova una volta dopo `supabase stop`).
- Tracce con `if: failure()` → perse se il retry passa → `if: always()`.
  > Imposta da: `.github/workflows/ci.yml` (step di traccia con `if: always()`).
- `node --env-file` che non sovrascrive le variabili della shell → lo script di seed verifica che l'URL sia locale (`127.0.0.1` o `localhost`) prima di scrivere.
  > Imposta da: `scripts/seed-test-users.ts` (rifiuta un URL non locale).
- Script che scrive sul remoto e riconosce i test dalla mail → marca i dati (`app_metadata.familynest_test_user`) e cancella solo quelli.
  > Imposta da: `scripts/seed-test-users.ts` (`TEST_MARKER`, controlli prima di ogni scrittura).
- axe `label-content-name-mismatch` → il nome accessibile comincia con il testo visibile; i dettagli in `aria-describedby`.
  > Imposta da: test axe in CI (`tests/a11y/`).
- Saluto di Oggi cambiato → aggiorna `GREETING` in `tests/fixtures/oggi.ts` e i casi d'ora in `oggi-struttura.spec.ts`.
  > Imposta da: `tests/fixtures/oggi.ts` (il saluto è una regex) e `tests/e2e/oggi-struttura.spec.ts`: il test fallisce se non cambia.
- Test con utente autenticato saltati in CI → verifica in locale e dillo nell'esito.
  > Imposta da: archiviata dal coordinatore il 27/12 per spazio, argomento raro.

## Design

- Regole CSS nuove → nel punto indicato dalla specifica, in fondo al blocco «STATI AGGIUNTI DAL DESIGNER», tra i segnaposti; dove un test vieta i `px`, solo token.
  > Imposta da: `.claude/skills/design-system/riferimento/componenti.md` e `registro.md` (blocco «STATI AGGIUNTI»).
- Caricamento con lo stile del disabilitato → `aria-busy` e `aria-disabled`, ma stile di caricamento separato.
  > Imposta da: `.claude/skills/design-system/SKILL.md` (tabella degli stati, riga «Caricamento»).
- Figlio di griglia senza colonne definite → `grid-template-columns: minmax(0, 1fr)` nel contenitore.
  > Imposta da: `.claude/skills/design-system/SKILL.md` (colonne di griglia `minmax(0, 1fr)`).
- PR `shared/*` con prop nuove senza skill e galleria → aggiorna `componenti.md`, `registro.md` e la galleria con un esempio per prop.
  > Imposta da: `.claude/agents/sviluppatore.md:67`.
- Check che blocca un comando → nessun aggiramento: né variabili in linea, né script, né comandi fuori repo; le prove dopo l'aggiramento non valgono.
  > Imposta da: CLAUDE.md (decisione del 05/11) e hook in `.claude/settings.json`.
- Test che leggono il diff con `origin/main` in checkout superficiale → `git fetch --deepen=N`; se il diff non si calcola il test fallisce, mai con un `return`.
  > Imposta da: `tests/e2e/design-system.spec.ts` (CA-22).
- Adulti con account nelle fixture → `joined_at` successivo a `created_at` del database, altrimenti risultano «creatori» (`tests/fixtures/casa.ts`).
  > Imposta da: `tests/fixtures/casa.ts`.
- Clic o tasti prima dell'idratazione → `waitHydrated` (`tests/fixtures/esplora.ts`), mai attese a tempo; animazione o `force: true` → `waitForAnimationsToEnd` (`tests/fixtures/animations.ts`); navigazione trattenuta → `tests/fixtures/held-navigation.ts`.
  > Imposta da: fixture `tests/fixtures/esplora.ts`, `animations.ts`, `held-navigation.ts`.

## Spostate dalla compattazione del 28/12

- Formattazione: mai `prettier --write` → usa `npm run check`.
  > Imposta da: `npm run check` (lint, tipi e formattazione) in CI e nell'hook di fine turno.
- `npm run check` con pipe (`| tail`, `| head`) → nasconde il codice d'uscita: lancialo da solo.
  > Imposta da: hook di fine turno che esegue `npm run check` (ARCHITETTURA §8).
- Funzione nuova che prende lucchetti del nucleo → aggiungila a `supabase/tests/household_lock_order.test.sql`.
  > Imposta da: test pgTAP in CI `db`.
- Array o `it-IT` nei componenti o nei messaggi → solo chiavi di testo; liste nel codice; locale da `LOCALE_TAGS[DEFAULT_LOCALE]`.
  > Imposta da: `tests/fixtures/i18n-scan.ts` (CA-i18n).

## Spostate dalla compattazione del 29/12

- Frase italiana in un commento del codice → commenti in inglese.
  > Imposta da: `CLAUDE.md` («codice, commenti e nomi in inglese»).
- PR che chiude solo parte di una issue → il resto in una issue nuova e `Closes`: il guard non accetta `Refs`.
  > Imposta da: `.github/workflows/guard.yml` (la descrizione deve contenere `Closes #<numero>`).
- CSS condiviso o modulo delle prove a11y, anche «solo visivo» → etichetta `suite-completa` prima del merge; `test-mirato` non basta.
  > Imposta da: `.github/workflows/ci.yml` (suite Playwright solo con l'etichetta) e `.claude/commands/sviluppa.md`.
- Orologio fermo → `page.clock.pauseAt` e `runFor`, anche dopo un dialogo con `setTimeout`; riavvia dopo ogni navigazione.
  > Imposta da: `.claude/skills/test-playwright/SKILL.md` (orologio fissato con `page.clock`).
- Didascalia del codice su più righe → una riga, max 40 caratteri.
  > Imposta da: `.claude/skills/test-playwright/SKILL.md` (didascalie sotto i 40 caratteri).
- Frase sul comportamento in guida senza controllo del CSS → verificala su `components.css` prima di approvare.
  > Imposta da: `.claude/skills/design-system/` (SKILL e riferimento).
- Scorciatoie a una lettera → la decide il designer; in galleria, scenario `shortcut` a parte.
  > Imposta da: `.claude/skills/design-system/` (SKILL e riferimento).
- Regola CSS sul figlio diretto, ma il JSX lo mette in `.contenitore-selettore` → non scatta: scrivi sul wrapper, anche in media query.
  > Imposta da: `.claude/skills/design-system/` (riferimento).
- Controllo a fondo trasparente → `:hover` in `@media (hover: hover)`, `:active` nel CSS; classe «piena» riusata → variante con nome.
  > Imposta da: `.claude/skills/design-system/` (riferimento).
- Testo su accento al buio → token con contrasto ≥ 4,5:1, non `--color-inchiostro`; il designer corregge la specifica.
  > Imposta da: `.claude/skills/design-system/` (riferimento e SKILL).
- Stessa variante in più specifiche → una descrizione nella skill `design-system`; le specifiche la citano.
  > Imposta da: `.claude/skills/design-system/SKILL.md`.
- Pagine di sistema: il padding di 4 px di `.btn-link` sposta il testo → `padding-inline-start: var(--space-0)`; misura la x.
  > Imposta da: `.claude/skills/design-system/` (riferimento).

Versione di `LEZIONI.md` prima della compattazione del 29/12: `git show 07704115:docs/agenti/LEZIONI.md`.

## Spostate il 29/12 sera (limite di 14.000 caratteri)

- `ALTER TYPE ... ADD VALUE` con il suo insert, o DDL, estensioni e dati insieme → una migrazione per passo.
  > Imposta da: `.claude/skills/convenzioni-supabase/SKILL.md`.
- Migrazione già unita → mai modificarla: correzioni in nuove migrazioni `db/*`.
  > Imposta da: `.claude/agents/architetto-dati.md`.
- Tolleranza in percentuale su pagina intera (#955) → `maxDiffPixels: 40` in `playwright.config.ts`, mai `maxDiffPixelRatio`; eccezione solo su un scatto, con `// tolleranza: #<issue> <motivo>` sopra, massimo 200 px.
  > Imposta da: `tests/e2e/tolleranza-visiva-static.spec.ts`.

Le prossime non hanno un controllo che le imponga: sono spostate perché tra le più vecchie.

- Middleware Edge che rompe i redirect → sessione controllata lato server nei layout e nelle route.
- Selettori di data nativi del browser → componente del design system.
- Galleria diversa dalla pagina → stessa struttura e testo; il tester visivo confronta con la pagina.

## Spostate il 30/12

- Costante col nome del prodotto spostata di file → `brand-static` rosso: aggiorna l'elenco in `docs/specifiche/502-nome-prodotto.md` §3 e nel test.
  > Imposta da: `tests/e2e/brand-static.spec.ts` (CA-1 e CA-2 di #502).
- Fixture che aggiorna `provider`/`provider_id` di un'identità → rifiutato: inserisci e cancella (#1294).
  > Imposta da: protezione sul database delle identità dell'account (#1291).
