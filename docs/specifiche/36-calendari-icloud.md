# Calendari collegati · iCloud: dettagli del requisito (#36)

Allegato della issue #36 (requisito del 29/12, dopo la decisione F2 = A di Francesco). La issue ha obiettivo, regole brevi, CA e domande. Qui ci sono testi, flusso del server, accesso ad Apple (CalDAV), dati e file da toccare. Base: la pagina di A12 (#545, `docs/specifiche/545-calendari-collegati.md`), in **sola lettura**. **(default)** = scelta dell'analista, modificabile da Francesco o dal designer.

## 1. Nomi

| Segnaposto di A12   | Per iCloud                                 |
| ------------------- | ------------------------------------------ |
| `{servizio}`        | «iCloud»                                   |
| `{marchio}`         | «iCloud»                                   |
| `{società}`         | «Apple»                                    |
| riga `ConnectRow`   | «iCloud» · «Calendario di iPhone e Mac»    |
| valore nel database | `icloud` (enum `public.calendar_provider`) |

Ordine dei servizi ovunque: Google Calendar, Outlook, iCloud.

## 2. Testi (default: il designer li conferma o li cambia nella specifica grafica)

Vanno in `messages/it.ts`.

### Testi di A12 che cambiano

| Dove                    | Oggi                                                                                                                     | Con iCloud                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Elenco, sotto il titolo | «Gli impegni che hai già su Google o Outlook compaiono nel calendario di casa, senza riscriverli. Li leggiamo soltanto.» | «Gli impegni che hai già su Google, Outlook o iCloud compaiono nel calendario di casa, senza riscriverli. Li leggiamo soltanto.» |
| Stato vuoto, testo      | «Se hai già gli impegni di lavoro su Google o Outlook, collegali: compaiono qui e gli altri sanno quando sei occupato.»  | «Se hai già gli impegni su Google, Outlook o iCloud, collegali: compaiono qui e gli altri sanno quando sei occupato.»            |
| Account, cosa leggiamo  | «Non leggiamo» · «Invitati, note, allegati»                                                                              | Solo account iCloud: «Non salviamo» · «Invitati, note, allegati»                                                                 |

### Foglio «Collega iCloud»

Sostituisce, solo per iCloud, il foglio «Prima di collegare» (per iCloud non c'è una pagina di Apple su cui andare).

| Parte     | Testo                                                                                                                                                                                                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Titolo    | «Collega iCloud» (con «Ricollega»: «Ricollega iCloud»)                                                                                                                                                                                                                                                       |
| Sotto     | «Apple non ha un accesso con un tocco: per il calendario di iPhone e Mac serve una password per app. La crei tu su Apple, solo per FamilyNest, e la puoi cancellare quando vuoi.»                                                                                                                            |
| Etichetta | «Prima di collegare, che cosa succede»                                                                                                                                                                                                                                                                       |
| Riga 1    | «Leggiamo titolo, orario e luogo» · «Dei calendari che scegli tu, dopo»                                                                                                                                                                                                                                      |
| Riga 2    | «Non salviamo invitati, note e allegati» · «E non scriviamo niente su iCloud»                                                                                                                                                                                                                                |
| Riga 3    | «Usiamo la password solo per il calendario» · «Vale anche per mail e contatti di iCloud, ma non li apriamo. La conserviamo cifrata e non la mostriamo più.»                                                                                                                                                  |
| Riga 4    | «Lo scolleghi quando vuoi» · «Cancelliamo la password e gli impegni spariscono da qui»                                                                                                                                                                                                                       |
| Passi     | 1 «Apri account.apple.com» · «E accedi con il tuo account Apple.»; 2 «Vai su «Accesso e sicurezza»» · «Scegli «Password specifiche per le app» e creane una. Come nome scrivi FamilyNest.»; 3 «Copia la password e incollala qui» · «Sono 16 lettere divise da trattini. Apple te la mostra una volta sola.» |
| Link      | «Leggi la guida di Apple» → `https://support.apple.com/it-it/102654`, nuova scheda, `rel="noopener noreferrer"`, testo nascosto « (si apre in una nuova scheda)»                                                                                                                                             |
| Campo 1   | etichetta «Mail del tuo account Apple»; aiuto «La stessa con cui accedi a iPhone e Mac.»                                                                                                                                                                                                                     |
| Campo 2   | etichetta «Password per app»; aiuto «Non la password del tuo account Apple: quella non te la chiediamo mai.»                                                                                                                                                                                                 |
| Pulsante  | «Collega iCloud» (con «Ricollega»: «Ricollega iCloud»)                                                                                                                                                                                                                                                       |

Le voci di Apple («Accesso e sicurezza», «Password specifiche per le app») e il link della guida vanno ricontrollati sul sito di Apple prima del merge.

### Errori del foglio

| Caso                                          | Dove                             | Testo                                                                                                                                              |
| --------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mail vuota                                    | sotto il campo                   | «Scrivi la mail del tuo account Apple.»                                                                                                            |
| Mail non valida o oltre 254 caratteri         | sotto il campo                   | «Questa mail non sembra completa: controlla la @ e il punto.»                                                                                      |
| Password vuota                                | sotto il campo                   | «Incolla la password per app che hai creato su Apple.»                                                                                             |
| Password non di 16 lettere dopo la pulizia    | sotto il campo                   | «La password per app ha 16 lettere, come abcd-efgh-ijkl-mnop. Copiala di nuovo da Apple.»                                                          |
| Apple rifiuta (esito `refused`)               | avviso `role="alert"` nel foglio | «Apple non ha accettato mail e password. Controlla la mail e crea una nuova password per app: la password del tuo account Apple qui non funziona.» |
| Apple non risponde (`unavailable`)            | avviso                           | «iCloud non risponde. Riprova tra qualche minuto.»                                                                                                 |
| Rete del telefono (fetch fallito, `status` 0) | avviso                           | «Non siamo riusciti a collegare iCloud. Controlla la connessione e riprova.»                                                                       |
| Troppi tentativi (`too_many`)                 | avviso                           | «Troppi tentativi. Riprova dalle {ora}.» con `{ora}` = `retry_after` in `Europe/Rome`, «HH:MM»                                                     |
| Limite di 5 account (`limit`)                 | avviso                           | testo `limit` di oggi                                                                                                                              |
| Non configurato (`not_configured`)            | avviso                           | testo `not_configured` di oggi                                                                                                                     |
| Errore del server (altro)                     | avviso                           | testo generico di oggi                                                                                                                             |

### Dopo «Scollega» (solo iCloud)

- Testo del dialogo: «Gli impegni di iCloud spariscono da FamilyNest e cancelliamo la password per app. Su iCloud non cambia niente.»
- Dopo la conferma, oltre al toast «iCloud scollegato.», un avviso informativo sull'elenco (come l'avviso Microsoft dopo Outlook): «Se vuoi, cancella anche la password per app su Apple.» con il link «Apri account.apple.com» → `https://account.apple.com/`, nuova scheda, `rel="noopener noreferrer"`.

## 3. Flusso del server

Rotta **`POST /calendari-collegati/collega/icloud`** (la rotta `[provider]` di oggi riconosce `icloud` e lo tratta a parte, o una rotta statica `collega/icloud` che vince su quella dinamica).

1. `Origin` diverso dal sito → 403. Metodi diversi da POST → 405. Risposte sempre `Cache-Control: no-store`.
2. Corpo non JSON (anche il modulo inviato prima dell'idratazione, che non ha campi con `name`) → **303** a `/calendari-collegati` (o all'onboarding se `destination=onboarding` nell'indirizzo della `action`), senza chiamare Apple e senza salvare.
3. Corpo JSON oltre 2 KB → 413 senza leggerlo.
4. Senza sessione → 401 JSON `{ outcome: "signed_out" }` (la pagina porta a `/accesso`).
5. Controlli di formato sul server (gli stessi del browser): mail `trim`, 3–254 caratteri, una `@` non in testa, almeno un punto dopo la `@`, nessuno spazio; password: si tolgono spazi e trattini, si porta in minuscolo, devono restare 16 lettere `a-z`; poi forma `xxxx-xxxx-xxxx-xxxx`. Errore → 422 `{ outcome: "invalid", fields: ["email"|"password"] }`, senza valori.
6. `isProviderConfigured("icloud")` falso (manca la chiave di cifratura e il finto è spento) → `not_configured`.
7. **Limite:** `begin_icloud_link_attempt(user_id)`. `allowed = false` → `too_many` con `retry_after`, senza chiamare Apple.
8. Chiamata ad Apple (§4) con tempo massimo **10 secondi**:
   - rete, tempo scaduto, 5xx, 429 → `end_icloud_link_attempt(..., 'unavailable')` (il tentativo si cancella e non conta) → `unavailable`;
   - 401/403 e ogni altra risposta inattesa, anche illeggibile (§4) → `end_…('refused')` (il tentativo resta e conta) → `refused`;
   - riuscita → legge l'id stabile dell'account (§4), `encryptCredentials("<mail>\n<password>")`, `save_calendar_account(user_id, 'icloud', id, mail, cifrato, is_fake)`, `end_…('linked')` (cancella tutti i tentativi dell'adulto), `refreshCalendarList` e prima sincronizzazione (come Google e Outlook), poi risposta `{ outcome: "linked", accountId }` (nuovo), `"relinked"` (era `reconnect`) o `"already_linked"` (era attivo; la password salvata si aggiorna comunque).
9. La pagina, con `linked`, va a `/calendari-collegati/account/<accountId>` e mostra il toast di oggi; con `relinked` / `already_linked` chiude il foglio, resta sull'elenco e mostra il toast di oggi con la mail. In onboarding: la riga iCloud passa a «Collegato» come per gli altri servizi.

Le risposte JSON non contengono mai mail o password; la pagina mostra la mail che ha già.

Mail e password non vanno in: indirizzi, query, cookie, `localStorage`, `sessionStorage`, cronologia, HTML, risposte, messaggi d'errore, `cause` e `stack` degli errori, log del server (nessun `console.*` con valori), analytics, registro del finto.

## 4. Accesso ad Apple (modulo `src/lib/calendar-sync/icloud-provider.ts`)

- Protocollo **CalDAV** su `https://caldav.icloud.com/`, autenticazione HTTP Basic con mail e password per app, solo HTTPS. Metodi usati: **solo `PROPFIND` e `REPORT`** (sola lettura, #545). Mai `PUT`, `DELETE`, `POST`, `MKCALENDAR`, `PROPPATCH`.
- Verifica e id dell'account: `PROPFIND /` → `current-user-principal`. L'id stabile (`provider_account_id`) è il percorso del principale (es. `/123456789/principal/`), non la mail: chi cambia la mail Apple resta lo stesso account.
- Calendari: `PROPFIND` su `calendar-home-set`, profondità 1. Si tengono solo le collezioni con `supported-calendar-component-set` che contiene `VEVENT`; le liste di Promemoria (solo `VTODO`) e la casella `inbox`/`outbox` no. Nome = `displayname`. Principale = quello di `schedule-default-calendar-URL`; se manca, il primo in ordine alfabetico. Sola lettura = `current-user-privilege-set` senza `write`.
- Eventi: `REPORT calendar-query` con `time-range` sulla finestra di oggi (`SYNC_WINDOW_PAST_DAYS`, `SYNC_WINDOW_FUTURE_MONTHS`) e `calendar-data` con `expand` sulla stessa finestra; se Apple restituisce una serie non espansa, il modulo la espande da sé (`RRULE` con `FREQ` DAILY/WEEKLY/MONTHLY/YEARLY, `INTERVAL`, `COUNT`, `UNTIL`, `BYDAY`; `EXDATE`; volte cambiate con `RECURRENCE-ID`). Ogni volta è un `ProviderEvent` con `occurrenceKey` = istante UTC della volta. Modifiche successive: `REPORT sync-collection` con il `sync-token` come `cursor`; token scaduto → lettura completa (`full: true`).
- Da `VEVENT` si leggono solo: `UID`, `SUMMARY`, `LOCATION`, `DTSTART`, `DTEND`/`DURATION` (con `TZID` convertito in istanti UTC; `VALUE=DATE` → tutto il giorno), `STATUS` (`CANCELLED` → annullato), `CLASS` (`PRIVATE` o `CONFIDENTIAL` → privato), `TRANSP` (`TRANSPARENT` → libero), `ETag` → `version`. `ATTENDEE` si guarda solo per sapere se la riga con la mail dell'account ha `PARTSTAT=DECLINED` (→ `declined`), poi si scarta. Mai tenuti: `DESCRIPTION`, `ATTENDEE`, `ORGANIZER`, `ATTACH`, `URL`, `VALARM`, `COLOR`.
- Errori: 401/403 → `ProviderAuthError`; rete, tempo scaduto (10 s), 5xx, 429 → `ProviderTemporaryError`. Durante il collegamento ogni altra risposta inattesa → `ProviderAuthError`, così conta per il limite: 2xx diverso da 207, XML illeggibile o con DOCTYPE, `current-user-principal` mancante, rimando fuori da iCloud o troppi rimandi, id troppo lungo, risposta oltre 10 MB. In sincronizzazione questi casi restano `ProviderTemporaryError`. I messaggi degli errori sono fissi e non contengono indirizzi, mail, password o intestazioni.
- Analisi di XML e ICS senza espressioni regolari con tempo quadratico (LEZIONI: `indexOf` e tetti di lunghezza); risposta oltre 10 MB → errore come sopra.
- Nessun pacchetto nuovo **(default)**: parser minimo di XML e ICS nel modulo.
- `canRevoke = false`: Apple non ha un servizio di revoca. Il trigger di oggi mette in coda solo `google`: per `icloud` nessuna riga.

## 5. Tipi e scelta del fornitore (`src/lib/calendar-sync/types.ts`, `providers.ts`)

- `ProviderId` = `"google" | "outlook" | "icloud"`; `PROVIDER_IDS` e `isProviderId` aggiornati. Cercare in `src/` e `tests/` ogni `"google" | "outlook"` locale (es. `src/components/onboarding/CalendarStep.tsx`, `src/components/calendari-collegati/model.ts`, `src/components/oggi/model.ts`) e allinearlo (LEZIONI).
- `CalendarProvider` diventa a varianti: `kind: "oauth"` (oggi) e `kind: "password"` con `verifyCredentials(email, appPassword) → ProviderAccount` e `openSession(credentials)`. La sincronizzazione passa la credenziale decifrata senza sapere che cosa contiene.
- `isProviderConfigured("icloud")`: vero se il finto è acceso, oppure se esiste la chiave di cifratura. Nessuna variabile d'ambiente nuova.
- `providerFor("icloud", true)` con il finto spento → `ProviderUnavailableError` (come oggi).

## 6. Fornitore finto, versione iCloud

- `setup` accetta `provider: "icloud"` con `appPassword` (la password giusta, forma canonica) oltre a mail e calendari (anche una lista di soli promemoria, `todoOnly: true`, che non deve comparire).
- `verifyCredentials` accetta solo la mail preparata e **esattamente** la password canonica: una password non normalizzata dal server viene rifiutata.
- `fail` per iCloud: `refuseFrom` (ora da cui rifiuta la credenziale), `unreachable`, `slowMs`.
- Registro: nuova azione `login` con `email` ed esito (`ok`, `refused`, `unavailable`), **mai** la password. Nessuna azione `revoke` per iCloud.
- Pagina finta di consenso: non serve per iCloud.

## 7. Dati

**Letti e scritti come A12:** `calendar_accounts` (`provider = 'icloud'`, `provider_account_id` = percorso del principale, `email` = mail Apple, `credentials_ciphertext` = mail e password per app cifrate), `external_calendars`, gli impegni importati, `household_member_calendars()`.

**Richiesta-db (da aprire):**

1. `alter type public.calendar_provider add value 'icloud'` in una migrazione a sé (un valore nuovo di enum non si usa nella stessa transazione).
2. Tabella `public.calendar_link_attempts`: `id uuid` pk, `household_id` (cascade), `member_id` con chiave composta verso `household_members (id, household_id, kind)` cascade, `created_at timestamptz default now()`. Nessuna mail, nessuna password, nessun fornitore. RLS attiva, nessuna policy e nessun permesso per `anon` e `authenticated`. Indice su `(member_id, created_at)`.
3. `public.begin_icloud_link_attempt(p_user_id uuid) returns table (attempt_id uuid, allowed boolean, retry_after timestamptz)`: `security definer`, `search_path = ''`, solo POST, eseguibile solo da `service_role`. `pg_advisory_xact_lock` per membro **prima** del conteggio; cancella le righe dell'adulto più vecchie di 15 minuti; con 5 o più righe negli ultimi 15 minuti → `allowed = false`, `retry_after` = `created_at` della quinta riga più recente + 15 minuti, nessuna riga nuova; altrimenti inserisce una riga e la restituisce. Utente senza Nest → `P0002`.
4. `public.end_icloud_link_attempt(p_user_id uuid, p_attempt_id uuid, p_outcome text)`: stesse regole di sicurezza; `refused` → niente; `unavailable` → cancella quella riga; `linked` → cancella tutte le righe dell'adulto; altro valore → `22023`.
5. `pg_cron` ogni 15 minuti: cancella le righe più vecchie di 15 minuti (nessuna riga vive oltre 30 minuti).
6. `save_calendar_account` e gli altri RPC dei calendari accettano `icloud` senza altre modifiche; il trigger della coda di revoca resta solo per `google` (nessuna modifica).
7. pgTAP: `authenticated` non legge né scrive `calendar_link_attempts` e non esegue le due funzioni; 6 chiamate di `begin` di fila → la sesta `allowed = false`; 8 chiamate concorrenti → al massimo 5 righe; `unavailable` non conta; `linked` azzera; cancellazione dell'adulto o del Nest cancella le righe; nessuna colonna di testo nella tabella.
8. Codice FN: nessuno.

## 8. Richiesta-condivisa (branch `shared/*`)

1. `src/lib/calendar-sync/icloud-provider.ts` (§4), con `fetch`, orologio e attesa iniettabili per le prove.
2. `types.ts`, `providers.ts`, `sync.ts` (credenziale a varianti, §5); `fake-provider.ts` e `src/app/api/calendar-sync/fake/route.ts` (§6).
3. `src/lib/calendar-sync/app-password.ts`: `normalizeAppPassword(raw) → string | null` e `isAppleEmail(raw) → string | null` (mail ripulita), usate da browser e server.
4. Icona del servizio iCloud in `icon-paths.ts` (solo aggiunta, nome `icloud`, linea come `google` e `outlook`: una nuvola, il designer decide).
5. Testi in `messages/it.ts` (§2).
6. Fixture `tests/fixtures/calendari-collegati.ts`: «iCloud finto standard» e utilità per il registro `login`; risposte registrate di Apple in `tests/fixtures/icloud/` (XML e ICS, dati inventati) per le prove del modulo.

La rotta `collega/icloud`, il foglio «Collega iCloud» e le righe nuove di elenco, foglio del + e onboarding sono lavoro della pagina.

## 9. Privacy

- Dati nuovi: la **mail Apple** (mostrata solo al suo adulto, come le mail di Google e Outlook) e la **password per app**, cifrata insieme alla mail con la chiave di oggi. La password vale anche per mail e contatti di iCloud: per questo trasparenza nel foglio, cifratura, limite di tentativi, sola lettura del solo calendario, cancellazione immediata allo scollegamento e nessuna copia altrove.
- La tabella dei tentativi contiene solo membro, Nest e ora, e vive al massimo 30 minuti.
- Nessun dato di minori. Nessun cookie nuovo.
- «I tuoi dati»: l'account iCloud compare come gli altri (servizio, mail, calendari, impostazioni), mai la credenziale.
- Informativa (`/privacy`, #147): aggiungere Apple tra i servizi collegabili e il consiglio di cancellare la password per app dopo lo scollegamento o l'eliminazione dell'account (issue a `legale-privacy`).
