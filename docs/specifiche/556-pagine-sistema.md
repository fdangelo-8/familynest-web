# A23 · Pagine di sistema: dettagli del requisito (#556)

File di dettaglio citato dalla issue #556 con «§». Lo leggono sviluppatore e tester solo quando serve. Fonte: `docs/design/telefono/pagine-mancanti-p7/mn1-46 … mn1-49` e note; computer: `docs/design/computer/password-e-frase/06-il-link-non-vale-piu.png`, `docs/design/computer/pagine-senza-account/10, 12`.

## §1 Cosa esiste oggi su `main` (19/12) e cosa cambia

| File                                                                 | Oggi                                                                                     | Con A23                                                                                   |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `src/app/(app)/not-found.tsx`                                        | 404 dentro la cornice: icona bussola, «Questa pagina non c’è», «Torna a Oggi»            | Testi e forma di mn1-46, sempre dentro la cornice (§3)                                    |
| `src/app/(app)/[...rest]/page.tsx`                                   | Indirizzo sconosciuto: `requireNest()` poi `notFound()`                                  | Invariato                                                                                 |
| `src/app/(app)/error.tsx` + `ErrorMain`                              | Errore di pagina dentro la cornice (PageError dei Componenti 2.0)                        | Invariato (domanda 2)                                                                     |
| `src/app/global-error.tsx`                                           | Non esiste: un errore di un layout radice mostra la pagina di Next in inglese            | Nuovo: mn1-47 a pagina intera                                                             |
| `src/app/(pubblico)/error.tsx`, `src/app/onboarding/error.tsx`       | Non esistono                                                                             | Nuovi: mn1-47 a pagina intera                                                             |
| `src/app/(pubblico)/accesso/link-scaduto/page.tsx` + `ExpiredScreen` | Due varianti (`conferma`, `password`) con testi del Passo 5 («vale un'ora…»), tema notte | Tre varianti (`invito`, `password`, `conferma`) con forma e testi di mn1-49 / computer 06 |
| `src/app/(pubblico)/invito/[token]/route.ts` (A22)                   | Invito non valido: cancella il cookie, 303 a `/invito` che mostra `InviteEnded`          | Invito **scaduto**: tiene il cookie e porta a `/accesso/link-scaduto?tipo=invito` (A22)   |
| `src/proxy.ts`                                                       | Solo rinnovo della sessione, mai redirect                                                | Anche la manutenzione (§5), con `richiesta-condivisa`                                     |
| `src/app/(pubblico)/desideri/not-found.tsx`                          | 404 della lista pubblica                                                                 | Fuori perimetro (pagina «link spento» della lista, A15/#702)                              |

Le altre pagine con un errore proprio (Contatti, Documenti, Conti, Desideri, ecc.) usano gli stati d'errore della loro pagina: non cambiano.

## §2 Testi

Tutti in `messages/it.ts` dell'area (CA-i18n). `{app}` = `BRAND.full` (oggi «FamilyNest»), mai scritto a mano. `{ora}` = `formatTime` di `src/lib/datetime.ts` (fuso `Europe/Rome`, ora senza zero iniziale: «6:30», «15:52»). `{nome}` = nome di chi ha invitato, come salvato in `household_members.name`.

| Chiave (proposta)                     | Testo                                                                                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `notFound.eyebrow`                    | Pagina non trovata                                                                                                                            |
| `notFound.title`                      | Qui non c'è niente                                                                                                                            |
| `notFound.text`                       | L'indirizzo è sbagliato, oppure la pagina è stata spostata. Le tue cose sono al loro posto.                                                   |
| `notFound.action`                     | Torna a Oggi                                                                                                                                  |
| `notFound.browserTitle`               | Pagina non trovata                                                                                                                            |
| `error.eyebrow`                       | Errore                                                                                                                                        |
| `error.title`                         | Qualcosa non ha funzionato                                                                                                                    |
| `error.text`                          | È un problema nostro, non tuo. Riprova tra un momento.                                                                                        |
| `error.textSaved` (spento, domanda 3) | È un problema nostro, non tuo. Riprova tra un momento: quello che avevi scritto è salvato sul telefono.                                       |
| `error.help` (spento, domanda 3)      | Se continua, scrivici da Aiuto e contatti: ci serve l'ora, le {ora}.                                                                          |
| `error.action`                        | Riprova                                                                                                                                       |
| `maintenance.eyebrow`                 | Lavori in corso                                                                                                                               |
| `maintenance.title`                   | Torniamo tra poco                                                                                                                             |
| `maintenance.text`                    | Stiamo aggiornando {app}.                                                                                                                     |
| `maintenance.untilToday`              | Dovrebbe bastare fino alle {ora}.                                                                                                             |
| `maintenance.untilTomorrow`           | Dovrebbe bastare fino a domani alle {ora}. (non disegnato: domanda 5)                                                                         |
| `maintenance.offline` (spento)        | Intanto puoi leggere quello che è salvato sul telefono.                                                                                       |
| `maintenance.action` (spento)         | Apri quello che c'è                                                                                                                           |
| `expired.invite.eyebrow`              | Invito scaduto                                                                                                                                |
| `expired.invite.title`                | Questo invito non vale più                                                                                                                    |
| `expired.invite.text`                 | Gli inviti valgono 7 giorni e per una persona sola. Chiedine uno nuovo: avvisiamo {nome}, che te lo manda con un tocco.                       |
| `expired.invite.textDesktop`          | Stessa frase con «con un clic» al posto di «con un tocco», da 900 px in su (tavola computer 12)                                               |
| `expired.invite.textNoName`           | Gli inviti valgono 7 giorni e per una persona sola. (domanda 6)                                                                               |
| `expired.invite.action`               | Chiedi un link nuovo                                                                                                                          |
| `expired.invite.secondary`            | Ho già un account: entra                                                                                                                      |
| `expired.password.eyebrow`            | Link scaduto                                                                                                                                  |
| `expired.password.title`              | Questo link non vale più                                                                                                                      |
| `expired.password.text`               | Il link per la password vale {durata} e si usa una volta sola. Te ne mandiamo subito uno nuovo, allo stesso indirizzo.                        |
| `expired.password.action`             | Mandami un link nuovo                                                                                                                         |
| `expired.password.secondary`          | Torna all'accesso                                                                                                                             |
| `expired.confirm.eyebrow`             | Link scaduto                                                                                                                                  |
| `expired.confirm.title`               | Questo link non vale più                                                                                                                      |
| `expired.confirm.text`                | Il link per confermare l'indirizzo vale {durata} e si usa una volta sola. Te ne mandiamo subito uno nuovo, allo stesso indirizzo. (domanda 4) |
| `expired.confirm.action`              | Mandami un link nuovo                                                                                                                         |
| `expired.confirm.secondary`           | Torna all'accesso                                                                                                                             |
| `expired.sent`                        | Richiesta mandata                                                                                                                             |
| `expired.noAddress.*`                 | Senza indirizzo ricordato (§4.3): i testi attuali di `ExpiredScreen` per `password` e `conferma`, invariati                                   |

`{durata}` viene da **una sola costante** in `src/lib/` uguale alla durata reale dei link di Supabase (`otp_expiry`, oggi 3600 s → «un'ora»). Domanda 4.

Il sopratitolo «Link scaduto» per password e conferma viene dalla nota della tavola mn1-49 («Link scaduto»); al computer la tavola 06 ha l'icona dell'orologio al posto del sopratitolo: la forma la decide il designer.

## §3 Dove si vede ogni pagina

| Pagina       | Quando                                                                                                | Cornice dell'app                                               | Stato HTTP          |
| ------------ | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------- |
| 404          | Indirizzo sconosciuto (dopo l'accesso) o `notFound()` di una pagina dell'app                          | Sì (barre visibili), domanda 1                                 | 404                 |
| Errore       | Un layout radice si rompe (`global-error`), oppure una pagina di `(pubblico)` o `onboarding` si rompe | No: pagina intera con marchio                                  | 500 (lo dà Next)    |
| Manutenzione | Manutenzione accesa (§5)                                                                              | No: pagina intera con marchio                                  | 503 + `Retry-After` |
| Link scaduto | `/accesso/link-scaduto?tipo=` con `invito`, `password` o `conferma`                                   | No: forma dell'accesso (telefono: colonna; computer: due metà) | 200                 |

Chi non ha fatto l'accesso e apre un indirizzo sconosciuto va oggi a `/accesso` (lo fa `requireNest()` nel catch-all): resta così.

## §4 Link scaduto: comportamento

### §4.1 Scelta della variante

- `tipo=invito` → variante invito; `tipo=password` → password; ogni altro valore o nessuno → conferma (come oggi).
- La variante invito legge il token **solo** dal cookie dell'invito (`INVITE_COOKIE_NAME`, HttpOnly), mai dall'indirizzo. Senza cookie, o se DB-8 risponde che l'invito non è «scaduto» (revocato, già usato, sconosciuto): testo `textNoName`, nessun nome, nessun «Chiedi un link nuovo», resta «Ho già un account: entra».
- Chi ha già fatto l'accesso: `redirectIfSignedIn()` come oggi, tranne la variante invito per chi non ha un Nest (domanda 7).

### §4.2 «Chiedi un link nuovo» (invito)

- POST a un'azione del server che chiama la funzione di DB-8 con il token del cookie.
- Esito «mandata» (anche quando DB-8 ha già avvisato e non avvisa di nuovo): il pulsante diventa «Richiesta mandata», disattivato per 60 secondi, poi torna «Chiedi un link nuovo» attivo. Un nuovo tocco rifà la richiesta.
- Esito d'errore tecnico (rete, 5xx): il pulsante torna attivo subito, compare il messaggio d'errore comune dei Componenti 2.0 per un'azione non riuscita (testo e posto dal designer). Nessun dettaglio tecnico.

### §4.3 «Mandami un link nuovo» (password e conferma)

- L'indirizzo **non** arriva dall'URL. Quando qualcuno chiede il link della password (`/accesso/password-dimenticata`) o crea l'account (conferma), il server salva l'indirizzo in un cookie HttpOnly, `Secure`, `SameSite=Lax`, durata 24 ore, nome senza riferimenti all'utente. Il cookie si cancella: quando il link nuovo parte, all'accesso riuscito, a ogni uscita (funzione unica di `src/lib/`, LEZIONI «Dati locali cancellati…»).
- Con il cookie: il tocco manda subito un nuovo link a quell'indirizzo (`resetPasswordForEmail` per la password, `resend({ type: "signup" })` per la conferma), poi «Richiesta mandata» per 60 secondi come §4.2. La risposta è la stessa anche se l'account non esiste o Supabase limita gli invii (nessuno scopre chi è iscritto).
- Senza cookie: testi attuali di `ExpiredScreen` (`noAddress`) e il pulsante porta a `/accesso/password-dimenticata` (password) o `/accesso` (conferma), come oggi.
- Errore tecnico: come §4.2.

## §5 Manutenzione: come si accende

- Variabile d'ambiente del server `MAINTENANCE_UNTIL`, data e ora ISO 8601 con fuso (es. `2027-01-10T06:30:00+01:00`). La imposta Francesco su Vercel; vuota o assente = manutenzione spenta. Mai un valore nel codice.
- Accesa: ogni richiesta che passa da `src/proxy.ts` (cioè tutto tranne file statici) riceve **503**, `Retry-After` (secondi fino a `MAINTENANCE_UNTIL`, minimo 60), `Cache-Control: no-store`. Le navigazioni di pagina mostrano la pagina di manutenzione (riscrittura interna verso `/manutenzione`); azioni del server e route API ricevono 503 senza corpo.
- La frase «Dovrebbe bastare…»: `untilToday` se `MAINTENANCE_UNTIL` è oggi (fuso `Europe/Rome`) e nel futuro; `untilTomorrow` se è domani; assente se è passata o più lontana. La pagina resta accesa finché la variabile c'è, anche dopo l'ora.
- Spenta: `/manutenzione` aperta a mano porta a `/oggi` (303).
- Test: un secondo server di Playwright avviato con `MAINTENANCE_UNTIL` su un'altra porta (modifica a `playwright.config.ts`, da chiedere al coordinatore).

## §6 Privacy e sicurezza

- Nessuna pagina mostra codici d'errore, `digest`, messaggi tecnici, id, token o indirizzi mail.
- Errori nei log: solo il tipo di pagina e il `digest`, mai URL con query, mail o token.
- Link scaduto: `noindex`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`. Il nome di chi ha invitato compare solo per un invito scaduto (pending con `expires_at` passato), solo il nome come salvato, nient'altro del Nest.
- Il token dell'invito non compare mai in URL, log, risposte della pagina o del client.
- Il cookie con l'indirizzo è un nuovo dato personale: giustificato dal pulsante «Mandami un link nuovo» (mn1-49: «il link nuovo arriva subito per mail»). Va controllato dall'agente `sicurezza` (pagina pubblica + login).

## §7 Test esistenti da aggiornare

Cercare in `tests/` «link-scaduto», «Questa pagina non c», «non vale più», «Il link per scegliere», «vale un'ora», `ExpiredScreen`, `InviteEnded`: tra gli altri `tests/e2e/conferma-link.spec.ts`, `accesso-password*.spec.ts`, `auth-confirm.spec.ts`, `accesso-recupero-bottone.spec.ts`, `tests/a11y/accesso-password.spec.ts`, `login.spec.ts`, `layout.spec.ts`, `invito-ingresso-visivo.spec.ts`, e i riferimenti visivi relativi (LEZIONI «Pagina ridisegnata…»).
