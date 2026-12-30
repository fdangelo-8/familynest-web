# FamilyNest Web — Architettura del team di agenti

Versione approvata da Francesco il 21/10/2026. Copia operativa per gli agenti: in caso di dubbio vale questo file.

## 1. Principi

1. **Il mockup approvato è la fonte di verità.** Nessun agente reinterpreta valori, testi o layout. Le migliorie passano solo come proposte.
2. **Una responsabilità per agente.** Ogni risorsa ha un solo proprietario: il database all'architetto dati, i file condivisi al coordinatore.
3. **Regole imposte dal sistema, non solo scritte.** Hook, CI e protezione di `main` bloccano le azioni vietate anche se un agente le dimentica.
4. **Niente arriva a Francesco se non è verde.** Revisione, test funzionali, test visivi e build devono passare.
5. **Tutto è tracciato.** Lo stato vive su GitHub: etichette, PR e la issue "Stato del lavoro" (etichetta `stato`), aggiornata dal coordinatore e leggibile da Francesco anche dal telefono.
6. **Nel dubbio, ci si ferma.** Un agente che non sa decidere apre una domanda, non inventa.

**Gerarchia delle regole** (vince la più alta): decisioni esplicite di Francesco (comprese quelle scritte in `docs/mockup/DECISIONI.md`, da leggere sempre insieme al mockup) → questo documento → skill di progetto → istruzioni del singolo agente → skill esterne.

**Decide solo Francesco:** merge su `main`, proposte del designer, domande aperte bloccanti, cambi di perimetro funzionale.

## 2. Contesto tecnico

| Elemento         | Scelta                                                                                                                                                                                                                                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Repository       | `fdangelo-8/familynest-web`, branch principale `main`                                                                                                                                                                                                                                                                                                        |
| Framework        | Next.js App Router, TypeScript strict                                                                                                                                                                                                                                                                                                                        |
| Stile            | CSS proprio con variabili del design system; niente Tailwind, niente librerie UI                                                                                                                                                                                                                                                                             |
| Database e login | Supabase, progetto `yksosqvugiempsldejyt` (unico consentito)                                                                                                                                                                                                                                                                                                 |
| Hosting          | Vercel: anteprima sempre per `main`; per `feat/*` e `shared/*` solo se l'ultimo commit cambia file fuori da `tests/`, `docs/` e `*.md`; nessuna per gli altri branch (#141). Il piano gratuito conta anche le build ignorate nel limite di 100 deployment al giorno: i rami senza anteprima sono esclusi con `git.deploymentEnabled` in `vercel.json` (#183) |
| Test             | Playwright (e2e, visivi, a11y) + pgTAP per il database + controlli statici                                                                                                                                                                                                                                                                                   |
| Layout           | Un solo codice, tre forme: telefono (390 px), tablet e computer (1280 px). Soglie uniche 900 e 1280 px di larghezza; sotto 600 px di altezza sempre il telefono (D8).                                                                                                                                                                                        |
| Lingua           | Interfaccia in italiano; codice, commenti e nomi in inglese                                                                                                                                                                                                                                                                                                  |

**Vietato a tutti gli agenti:** push o merge su `main`; accesso ad altri progetti Supabase (in particolare `jjvnygockahhcrnkfped`) o ad altri repository; scrivere segreti ovunque; installare skill o pacchetti non previsti senza approvazione; disattivare o aggirare hook, test e CI.

### App negli store (decisione di Francesco del 25/11/2026, #397)

Strada A: la stessa app web va dentro un guscio Capacitor, con le parti native. Fonte: `docs/agenti/proposte/app-store-a-vs-b.md`.

- **Pagine:** restano web, servite da Vercel. Il guscio non contiene copie delle pagine.
- **Build iPhone:** prima con GitHub Actions, poi sul Mac di Francesco.
- **Corsia nativa N0–N5** (#591–#596): parte dopo F5 (#506). Lavora su file nuovi (`ios/`, `android/`, configurazione Capacitor) e su un solo modulo in `src/lib/`. Il prefisso di branch (proposto `nativo/*`) si attiva in una sessione `admin/*`.
- **Funzioni con equivalente nativo** (vibrazione, notifiche, sblocco, condivisione, widget): nessuna pagina chiama direttamente un'API del browser. Ognuna passa da una funzione unica in `src/lib/`, che sul web fa la cosa giusta (per esempio `src/lib/haptic.ts` per la vibrazione: sul web non fa nulla) e nel guscio chiama il plugin nativo. La funzione si chiede con `richiesta-condivisa`.
- **Navigazione:** il guscio apre solo il dominio dell'app.
- **Via intermedia:** una o due schermate (per esempio Oggi o Aggiungi) si riscrivono in nativo solo se i dati della beta lo chiedono. Lo decide Francesco con i numeri.
- **Requisiti degli store in ogni pagina:** cancellazione dell'account dall'app (A19, #552); accesso con Apple accanto a Google; nessun testo «per bambini» (FamilyNest è per genitori); per Plus, acquisti in app dello store, da decidere prima di Plus.
- **Prove:** Playwright non prova le funzioni native. Face ID, widget e notifiche si provano su iPhone con TestFlight, con una lista di prove scritta dal team.
- **Pacchetti:** `@capacitor/*` e i plugin si installano solo con approvazione (§2).
- **Ancora aperto per Francesco:** nome e dominio definitivi, logo, testi di informativa e termini (A24). L'iPad è una proposta («solo telefono» al lancio), non ancora decisa.

## 3. La squadra

Il coordinatore è la sessione principale avviata con `/sviluppa`: solo la sessione principale può lanciare gli altri agenti.

| Agente            | File                           | Responsabilità                                                             | Non può                                         | Modello             |
| ----------------- | ------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------------- | ------------------- |
| Coordinatore      | `.claude/commands/sviluppa.md` | Pianifica, assegna, gestisce stato, etichette, file condivisi e blocchi    | Scrivere codice delle pagine, fare merge        | sessione principale |
| Analista          | `analista`                     | Dal mockup al requisito con criteri di accettazione numerati               | Inventare funzioni assenti dal mockup           | Opus                |
| Designer          | `designer`                     | Stati mancanti, tutti i formati, testi, design system, proposte            | Applicare proposte non approvate                | Opus                |
| Architetto dati   | `architetto-dati`              | Migrazioni, RLS, test pgTAP, tipi generati                                 | Toccare il codice delle pagine                  | Opus                |
| Sviluppatore      | `sviluppatore`                 | Implementa una pagina nel suo worktree                                     | Toccare database e file condivisi non assegnati | Sonnet              |
| Revisore          | `revisore`                     | Qualità, coerenza, sicurezza, privacy                                      | Modificare codice                               | Opus                |
| Tester funzionale | `tester-funzionale`            | Un test Playwright per ogni criterio di accettazione                       | Modificare codice dell'app                      | Sonnet              |
| Tester visivo     | `tester-visivo`                | Confronto con mockup e specifica, accessibilità, screenshot di riferimento | Modificare codice dell'app                      | Sonnet              |
| Documentalista    | `documentalista`               | `LEZIONI.md`, `APP.md`, documentazione                                     | Toccare codice                                  | Haiku               |
| Stratega          | `stratega`                     | Mercato, concorrenti, posizionamento, marketing                            | Toccare il codice dell'app                      | Opus                |
| Sicurezza         | `sicurezza`                    | PR a rischio, audit, minacce nelle specifiche                              | Modificare file                                 | Opus                |
| Legale e privacy  | `legale-privacy`               | Documenti legali, GDPR e minori, controllo legale delle funzioni           | Scrivere fuori da `docs/`                       | Opus                |
| Contenuti SEO     | `contenuti-seo`                | Traffico organico: piano editoriale, articoli, GEO, blog di familynest.me  | Scrivere fuori da `docs/`, pubblicare           | Opus                |
| Social            | `social`                       | Post, caroselli, video brevi con voce, campagne dei rilasci, ascolto       | Scrivere fuori da `docs/`, pubblicare           | Opus                |
| Infrastruttura    | `infrastruttura`               | Carichi, database, backup, monitoraggio, email, costi, sicurezza infra     | Scrivere fuori da `docs/`, cambiare i pannelli  | Opus                |

**Regole comuni:** leggere questo file e `LEZIONI.md` all'avvio; lavorare solo sulla issue ricevuta; chiudere sempre con un esito scritto (`FATTO`, `DA CORREGGERE`, `BLOCCATO`); domanda nella issue invece di supposizioni.

## 4. Flusso di lavoro

Etichette di stato (una sola alla volta, le cambia solo il coordinatore):

`da-analizzare` → `in-specifica` → `da-sviluppare` → `in-sviluppo` → `in-revisione` → `in-test` → `pronta-per-francesco` → issue chiusa dal merge

Etichette aggiuntive: `bloccata`, `fondamenta`, `richiesta-db`, `richiesta-condivisa`, `proposta-design`, `allarme` (avviso aperto in automatico dal monitoraggio, §8; il coordinatore assegna la correzione e chiude la issue dopo la verifica).

| Passaggio                  | Riceve                          | Consegna                                                        |
| -------------------------- | ------------------------------- | --------------------------------------------------------------- |
| Analista + designer        | Mockup in `docs/mockup/`, issue | Requisito, criteri di accettazione, specifica grafica, proposte |
| Architetto dati            | Issue `richiesta-db`            | PR da branch `db/*`: migrazione, RLS, test pgTAP, tipi          |
| Sviluppatore               | Issue `da-sviluppare` completa  | PR da `feat/*` con `Closes #<issue>`                            |
| Revisore                   | PR                              | Commento con esito `APPROVATA` o lista numerata di problemi     |
| Tester funzionale + visivo | PR approvata                    | Test e screenshot nel branch, commento con esito                |
| Francesco                  | PR `pronta-per-francesco`       | Merge, oppure commento con correzioni                           |
| Documentalista             | Merge avvenuto                  | `LEZIONI.md` e `APP.md` aggiornati                              |

Revisione e test rimandano allo sviluppatore; al quarto rientro la pagina diventa `bloccata`.

## 5. Parallelismo e risorse condivise

- **Fondamenta in sequenza:** design system e stili globali, layout e navigazione, login e sessione, schema base. Nessuna pagina parte prima che le fondamenta siano unite su `main`.
- **Fino a 4 pagine in sviluppo** (da `da-sviluppare` a `in-test`) e in specifica al massimo 2-3 oltre quelle già in sviluppo, scelte tra le pagine più vicine allo sviluppo, se non toccano gli stessi file; fino a due lavori `shared/*` e un solo `db/*` alla volta (vedi sotto). Ognuna in un git worktree isolato e su branch `feat/<pagina>` (decisione di Francesco del 29/10, #82).
- Lo sviluppatore modifica solo `src/app/(app)/<pagina>/`, `src/components/<pagina>/` e i test della pagina.

| Risorsa                                                         | Proprietario                                              | Come si chiede              |
| --------------------------------------------------------------- | --------------------------------------------------------- | --------------------------- |
| Database (migrazioni, RLS, test pgTAP, `src/types/database.ts`) | Architetto dati, solo su branch `db/*`                    | Issue `richiesta-db`        |
| `src/app/globals.css`, `src/components/ui/`, layout, `src/lib/` | Coordinatore, che assegna una issue `richiesta-condivisa` | Issue `richiesta-condivisa` |
| Design system (`.claude/skills/design-system/`)                 | Designer                                                  | Commento nella issue        |
| `docs/agenti/LEZIONI.md`, `APP.md`                              | Documentalista                                            | —                           |
| Issue "Stato del lavoro"                                        | Coordinatore                                              | —                           |

**Regole del 10/12/2026 (decisione di Francesco):**

- **Lavori condivisi.** Fino a due `shared/*` alla volta, se non toccano gli stessi file. I file a cui si fanno solo aggiunte (`src/app/components.css`, `icon-paths.ts`, `registro.md` della skill) possono stare in entrambi, se ognuno aggiunge sezioni separate. Sempre un solo `db/*` alla volta.
- **Prova prima della consegna.** Lo sviluppatore esegue con `test-mirato` le specifiche toccate dalla sua modifica e consegna la PR solo se sono verdi, scrivendo l'esito nella PR (vedi §9).
- **Flusso leggero per i lavori piccoli** (testi, documentazione, correzioni piccole): un solo controllo, del revisore, al posto di revisore, sicurezza e due tester. La sicurezza resta per database, login, azioni del server, pagine pubbliche e configurazione. Il tester visivo solo se cambia l'interfaccia.
- **Modello del revisore.** Per i lavori semplici (testi, documentazione, correzioni piccole) il revisore può essere lanciato su Sonnet. Tester e documentalista sono già su modelli economici (tabella degli agenti, §3).
- **Specifiche in anticipo limitato.** Requisiti e specifiche solo per le pagine vicine allo sviluppo: al massimo 2-3 oltre la coda di sviluppo.
- **Il coordinatore** fa avanzare le PR in base agli esiti degli agenti, non a ogni singola notifica della CI.

**Regole del 21/12/2026 (decisioni di Francesco e del coordinatore):**

- **Perimetro della prima versione** (decisione di Francesco): la prima versione è la parte A del mockup, senza gli Animali (A25a/b/c). Restano rimandate a dopo: le pagine B (B1, B2, B3, B4, B6, B13a/b/c, B16, B22a/b/c/d) e le fondamenta F8 (push, #508) e F9 (mail, #509). Queste issue hanno l'etichetta `dopo-prima-versione` e non si avviano finché Francesco non lo dice. Il lavoro già pronto si unisce comunque: i pezzi di B6 nella PR #950 e la grafica in coda.
- **Test in sei parti.** Francesco ha approvato di dividere la suite CI in sei parti (modifica in corso su branch `admin/*`, in `.github/`).
- **Velocità:**
  - prima della consegna lo sviluppatore lancia `test-mirato` sulle spec toccate e su quelle della pagina, e consegna solo se è verde;
  - le pagine grandi si dividono in PR più piccole, una per blocco di criteri, ognuna testabile da sola;
  - i pezzi condivisi che servono a una sola pagina entrano nella PR della pagina, su branch `shared/<pagina>`, invece di una richiesta condivisa separata (come per A15, #964). Le richieste condivise separate restano per i pezzi usati da più pagine.

Una modifica condivisa alla volta per i file non in sola aggiunta. **Fase di build** (decisione di Francesco del 04/11, valida finché l'app non va in produzione): un branch si riallinea a `main` solo se ha un conflitto o se gli servono pezzi appena uniti. La suite completa gira una volta sola per pagina, quando la pagina è finita (etichetta `suite-completa`), e su `main` dopo ogni merge. Se `main` diventa rosso, la correzione viene prima di tutto. In produzione si torna alla regola piena: riallineamento dopo ogni merge condiviso e suite completa prima di ogni merge.

## 6. Database: come cambia senza dare password agli agenti

1. L'architetto dati scrive migrazione, policy RLS e test pgTAP su un branch `db/*` e apre una PR.
2. La CI (`db.yml`) avvia un Postgres Supabase locale, applica **tutte** le migrazioni da zero, esegue i test pgTAP e verifica che `src/types/database.ts` coincida con i tipi generati.
3. Al merge su `main`, la CI applica le migrazioni al progetto `yksosqvugiempsldejyt` usando il secret `SUPABASE_DB_URL`, che esiste solo su GitHub.

Nessun agente ha la password del database o un token Supabase personale. Il controllo di `guard.yml` rifiuta PR che toccano il database da branch diversi da `db/*`.

## 7. Skill

Tutte in `.claude/skills/`. Le skill di progetto vincono su quelle esterne (es. se una skill esterna suggerisce Tailwind, vale "niente Tailwind").

| Skill                                                                    | Origine                      | Usata da                                                       |
| ------------------------------------------------------------------------ | ---------------------------- | -------------------------------------------------------------- |
| design-system                                                            | Progetto, con `riferimento/` | Designer, sviluppatore, tester visivo, revisore                |
| convenzioni-supabase                                                     | Progetto                     | Architetto dati, revisore                                      |
| privacy-e-dati-minori                                                    | Progetto                     | Analista, architetto dati, revisore                            |
| flusso-git                                                               | Progetto                     | Tutti quelli che scrivono su git                               |
| definizione-di-fatto                                                     | Progetto                     | Tutti                                                          |
| test-playwright                                                          | Progetto                     | Tester                                                         |
| supabase-postgres-best-practices                                         | Supabase (ufficiale)         | Architetto dati, revisore                                      |
| vercel-react-best-practices                                              | Vercel (ufficiale)           | Sviluppatore, revisore                                         |
| emil-design-eng                                                          | Emil Kowalski (MIT)          | Designer, sviluppatore                                         |
| apple-design                                                             | Emil Kowalski (MIT)          | Designer                                                       |
| mobile-native                                                            | Emil Kowalski (MIT)          | Sviluppatore, tester visivo                                    |
| design-critique                                                          | Account di Francesco         | Designer                                                       |
| better-icons                                                             | Better Auth (MIT)            | Designer, solo proposte di icone in `docs/agenti/proposte/`    |
| ux-copy, accessibility-review, write-spec, code-review, testing-strategy | Account di Francesco         | Designer, tester visivo, analista, revisore, tester funzionale |

## 8. Guardrail automatici

| Livello              | Dove                                                                                                             | Cosa fa                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hook                 | `.claude/settings.json`, `.claude/hooks/`                                                                        | Bloccano: push/merge su `main`, force push, comandi distruttivi, altri progetti Supabase, operazioni Supabase remote, lettura e stampa di segreti, gestione del repo. Impongono chi scrive cosa: database solo `architetto-dati` su `db/*`; file condivisi solo su `shared/*`; configurazione agenti e CI solo su `admin/*`; revisore nessun file, tester solo `tests/`, analista e documentalista solo `docs/`, designer `docs/` e skill design-system. A fine lavoro eseguono `npm run check` e rimandano l'agente a correggere |
| Permessi             | `.claude/settings.json`                                                                                          | Comandi consentiti e negati                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| CI                   | `.github/workflows/ci.yml`, `db.yml`, `guard.yml`, `visual-baseline.yml`, `project-board.yml`, `test-mirato.yml` | Lint, tipi, build, test; database da zero e applicazione al merge; regole su branch, file e PR; screenshot di riferimento nello stesso container della CI; bacheca del project allineata alle etichette                                                                                                                                                                                                                                                                                                                           |
| Protezione di `main` | GitHub (ruleset `protezione-main`)                                                                               | Configurata ma **non applicata** finché il repo privato resta sul piano GitHub gratuito. Quindi: il coordinatore etichetta `pronta-per-francesco` solo PR con tutti i controlli verdi, e Francesco fa merge solo se vede tutto verde                                                                                                                                                                                                                                                                                              |

**Controllo dei lavori dell'account** (#660, approvato da Francesco il 30/12): il workflow `.github/workflows/account-jobs-health.yml` gira ogni ora al minuto 37, chiama la rotta protetta `POST /api/account-jobs-health` e, se la risposta non è 200, apre una issue con etichetta `allarme` (una sola alla volta). Procedura in `docs/infrastruttura/avvisi-lavori-account.md`.

Modifiche a `.claude/` (configurazione), `.github/` e `CLAUDE.md` si fanno solo in una sessione di manutenzione avviata da Francesco su un branch `admin/*`; `guard.yml` rifiuta le PR che le contengono da altri branch.

## 9. Test

| Tipo             | Chi               | Dove                                          | Quando                                       |
| ---------------- | ----------------- | --------------------------------------------- | -------------------------------------------- |
| Statici          | Sviluppatore      | `npm run check`, `npm run build`              | Hook a fine turno + CI                       |
| E2E              | Tester funzionale | `tests/e2e/<pagina>.spec.ts`                  | CI su `main` e sulle PR con `suite-completa` |
| RLS e isolamento | Architetto dati   | `supabase/tests/*.sql` (pgTAP)                | CI `db`                                      |
| Visivi           | Tester visivo     | `tests/visual/<pagina>.spec.ts` + riferimenti | CI su `main` e sulle PR con `suite-completa` |
| Accessibilità    | Tester visivo     | `tests/a11y/<pagina>.spec.ts`                 | CI su `main` e sulle PR con `suite-completa` |

Prima di rispondere FATTO lo sviluppatore lancia `test-mirato` sulle spec della sua pagina e scrive l'esito nella PR; il workflow non tocca `main` né il progetto remoto.

Utenti di test: almeno due nuclei familiari distinti, creati dallo script di seed. La suite completa gira su `main` dopo ogni merge e sulle PR con etichetta `suite-completa`, una volta per pagina finita; a ogni altro push girano solo `check` e `build`, e i tester usano `test-mirato` (decisioni di Francesco del 29/10, #83 e #97, e del 04/11).

## 10. Definizione di fatto e blocchi

Vedi la skill `definizione-di-fatto`. Una pagina si blocca per: più di 3 rientri, domanda aperta bloccante, errore tecnico ripetuto. Il coordinatore mette `bloccata`, scrive cosa è successo, cosa è stato provato e **una domanda a cui Francesco può rispondere in una riga**, poi passa ad altro.

## 11. Continuità

Lo stato vive in issue, etichette, PR e nella issue "Stato del lavoro", mai nella memoria di una sessione né in file da committare. Il coordinatore all'avvio rilegge tutto e riprende dal primo passaggio incompleto; un passaggio interrotto si rifà dall'ultimo commit. Un'attività programmata nel cloud lancia `/sviluppa` ogni 2-3 ore; se i limiti di utilizzo sono esauriti il giro si ferma e il successivo riprende.

## 12. Accesso a GitHub dagli agenti

Nelle sessioni di Claude Code GitHub GraphQL non è disponibile: i comandi `gh issue …`, `gh pr …`, `gh label …` falliscono (e gli hook li bloccano con un messaggio). Tutti gli agenti usano `node scripts/agenti/gh.mjs`, che passa dall'API REST e non ha comandi di merge, approvazione o cancellazione. Lo script è configurazione protetta (`scripts/agenti/`): si modifica solo su branch `admin/*`.
