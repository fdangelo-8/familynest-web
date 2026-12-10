# #531 · DB-21 Aiutanti (nonni e babysitter) · dettagli del requisito

Dettagli della issue #531 (analista, 09/12/2026; v2 dopo le revisioni di sicurezza e privacy del 09/12; v3 del 10/12 con le decisioni di Francesco sulle domande 6 e 7 e le note del coordinatore, §11). Nella issue ci sono le regole che decidono i CA; qui le tabelle complete, l'elenco dei test pgTAP, i casi di calcolo della scadenza, l'ordine dei controlli delle RPC anonime, i privilegi, le notifiche, la pulizia, da dove viene ogni campo della pagina dell'aiutante, le esclusioni verso le altre funzioni e i requisiti da riportare nella issue della pagina e in B21. Se issue e file si contraddicono, vale la issue. Dove questo file decide qualcosa che il design non dice è segnato **(default)** e la domanda è nella issue.

Fonti: `docs/design/telefono/funzioni-fase-c/cc1-20`–`cc1-23`; `docs/design/computer/desideri-e-aiutanti-p12-16/05`–`08`, `11`–`13`; `docs/design/computer/pagine-senza-account/13`–`16`; `docs/design/telefono/web-da-telefono-e-senza-account-p12-16/04`; risposte 34, 51, 55, 56, 182, 190; revisione di sicurezza (commento 7569035149) e controllo legale e privacy (commento 7569047591) della issue #531; decisioni di Francesco del 10/12, «A a tutto» (commento 7582847877), scritte in `docs/mockup/DECISIONI.md` come **D9**; note del coordinatore (commenti 7575307224, 7575498595, 7575642795, 7575660829, 7577597311).

## 0. Tabelle e colonne (complete)

**`public.household_helpers`**: `id` uuid pk; `household_id` not null, fk `on delete cascade`, unico (`id`, `household_id`); `name` text not null, normalizzato, 1–40 (si scrive «Anna» o «Nonna Anna»); `relation` `helper_relation` not null; `expires_at` timestamptz **not null**; `last_seen_at` timestamptz null («Ultima visita», scritta solo da `get_helper_page`); `created_by_member_id` null, messo dal database, fk composta `on delete set null`; `created_at`, `updated_at` con trigger. Indici su `household_id`, `created_by_member_id`, `expires_at`. Nessun colore, nessuna mail, nessun telefono.

**`private.helper_links`** (mai esposta dalle API): `id`; `household_id` fk `on delete cascade`; `helper_id` null, fk composta `on delete set null (helper_id)` (il link chiuso sopravvive alla revoca per lo stato `revoked`); `token` text not null `default encode(extensions.gen_random_bytes(32), 'hex')`, check `^[0-9a-f]{64}$`, unico, mai mandato dall'app; `closed_at` null; `closed_reason` `renewed` | `revoked` (presente se e solo se `closed_at`; la rigenerazione usa `renewed`); `relay_requested_at` null; `created_at`. Indice unico parziale: **un solo link aperto per aiutante**. Link **attivo** = aperto, aiutante esistente, `now() < expires_at`. RLS attiva, nessun privilegio ai ruoli API.

**`private.helper_link_writes`** (registro del limite orario, **default**, §3): `id`; `link_id` fk verso `private.helper_links` `on delete cascade`; `created_at`. Indice su (`link_id`, `created_at`). Nessun dato personale. RLS attiva, nessun privilegio ai ruoli API.

**`public.event_helpers`**: `event_id`, `ride_leg`, `helper_id`, `household_id`, `created_at`. Pk (`event_id`, `ride_leg`): un aiutante per verso. Fk composte verso `events` e `household_helpers`, `on delete cascade`. Indici su `helper_id`, `household_id`. Vale per tutta la serie.

**`public.helper_responses`**: `event_id`, `occurrence_date date` (giorno `Europe/Rome` nella serie, come `event_exceptions`), `ride_leg`, `helper_id`, `household_id`, `response` not null, `change_count smallint not null default 1`, `responded_at`. Pk (`event_id`, `occurrence_date`, `ride_leg`); fk composta verso `event_helpers` e verso l'aiutante `on delete cascade` (se il verso passa a un altro, le risposte del primo spariscono).

**`household_members.emergency_phone`**: text null; solo adulti con account (check); formato di `child_teachers.phone` (1–20 caratteri, cifre, spazi, `. - / ( )`, `+` iniziale, 6–15 cifre), vuoto → null. Scritta solo da `set_my_emergency_phone`, sulla propria riga. Leggibile dagli adulti del Nest (domanda 9); nessuna funzione anonima esistente la restituisce.

**`notifications.helper_id`**: uuid null, fk composta verso `household_helpers` `on delete cascade`; vincolo `notifications_kind_fields` esteso ai 4 tipi nuovi (§5).

## 1. Da dove viene ogni campo della pagina dell'aiutante

| Sulla pagina (tavola 13, 14, 16)  | Campo di `get_helper_page`           | Origine                                                                                                     |
| --------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| «Ciao Anna»                       | `helper_name`                        | `household_helpers.name`                                                                                    |
| «Casa Bianchi ti chiede una mano» | `household_name`                     | `households.name`                                                                                           |
| «fino al 18 febbraio»             | `last_valid_day`                     | `(expires_at at time zone 'Europe/Rome')::date - 1`                                                         |
| «Gli impegni per te 2»            | `occurrences` (lunghezza)            | occorrenze affidate nei prossimi 7 giorni                                                                   |
| «gio 19», «16:30»                 | `starts_at`, `all_day`               | occorrenza (eccezione compresa)                                                                             |
| «Ritorno da scuola»               | `title`                              | occorrenza (eccezione compresa)                                                                             |
| «Sofia e Tommaso»                 | `children`                           | `household_members.name` dei partecipanti `kind = 'child'`, ordine di inserimento                           |
| «Scuola»                          | `location`                           | testo dell'occorrenza (`events.location` o eccezione), così com'è; mai `place_id` né dati di `places` (§11) |
| «hai detto sì», «Hai detto sì»    | `response`                           | `helper_responses.response`                                                                                 |
| «Marco», pallino, «Chiama»        | `emergency[].name`, `color`, `phone` | adulti con account e `emergency_phone`; **solo** con `status = 'active'`                                    |
| «Papà di Sofia e Tommaso»         | —                                    | non salvato **(default, domanda 3)**                                                                        |
| Pallino neutro «A»                | —                                    | colore fisso `--c-aiutante` (risposta 190), nessuna colonna                                                 |

Pagina «non più attiva» (tavola 04), link chiuso per **rinnovo o rigenerazione** o **scaduto**: `status 'closed'`, `household_name` («Casa Bianchi»), `adult_names` («Marco o Laura»), `can_relay` (pulsante «Avvisa Marco e Laura»).

Link chiuso per **revoca** (decisione di Francesco del 10/12, domanda 6, D9): `{"status": "revoked"}` e nient'altro; la pagina mostra solo «Questo link non è più attivo», senza nome della casa, senza nomi degli adulti e senza «Avvisa»; `request_helper_relay` non fa nulla.

## 2. Scadenza: casi di calcolo

`d` = oggi `Europe/Rome` (invito) oppure `max(oggi, ultimo giorno valido)` (rinnovo). `expires_at` = 00:00 `Europe/Rome` del giorno dopo l'ultimo giorno valido. La rigenerazione del link (`regenerate_helper_link`) **non** ricalcola nulla: stessa `expires_at`.

| Caso                                   | `d`                     | Durata        | Ultimo giorno valido                                                                                      |
| -------------------------------------- | ----------------------- | ------------- | --------------------------------------------------------------------------------------------------------- |
| Invito della tavola                    | 18/11                   | 3 mesi        | 18/02                                                                                                     |
| Rinnovo della tavola 07                | 18/02 (scadenza futura) | 3 mesi        | 18/05                                                                                                     |
| Fine mese                              | 31/01                   | 1 mese        | 28/02 (29/02 negli anni bisestili)                                                                        |
| Fino a giugno, prima                   | 10/03                   | fino a giugno | 30/06 stesso anno                                                                                         |
| Fino a giugno, il giorno stesso o dopo | 30/06 o 15/09           | fino a giugno | 30/06 dell'anno dopo                                                                                      |
| Rinnovo di un aiutante scaduto         | oggi                    | 1 mese        | oggi + 1 mese                                                                                             |
| Tetto                                  | qualunque               | qualunque     | se `expires_at > now() + 13 mesi` → `23514`, **nessun effetto** (link aperto, token e scadenza invariati) |
| Rigenerazione vicino al tetto          | —                       | —             | invariato, mai `23514`                                                                                    |

Nei test le date sono relative a `now()` o con anno futuro, mai passate (LEZIONI).

## 3. RPC anonime: esiti e ordine dei controlli

Regole comuni alle 3 RPC del 5.2:

- L'unico errore sollevato è il rifiuto dei metodi HTTP diversi da `POST` (come l'anteprima dell'invito). Ogni altro caso previsto restituisce un valore, mai un'eccezione: token e parametri non finiscono in messaggi d'errore né nei log del database.
- Parametri null, token di formato errato, id inesistenti: trattati come «sconosciuto» / `unavailable`, senza eccezioni di tipo o di vincolo (la funzione controlla prima di scrivere).
- Mai `auth.uid()`, `auth.jwt()`, `public.current_household_id()`, `private.is_household_member()` o altre funzioni che leggono la sessione: tutto si ricava dal token. Un utente con account (di qualunque Nest, anche dello stesso) ottiene esattamente la risposta di un anonimo.
- Controlli al momento della lettura (oltre ai trigger): l'impegno è del Nest del link, `visibility = 'household'`, non importato, l'occorrenza non è cancellata, la sua eccezione non mette per quel verso una persona né «Da decidere», e la riga di `event_helpers` è di quell'aiutante per quel verso. Una sola funzione `private` decide «occorrenza affidata a questo aiutante» e la usano sia `get_helper_page` sia `respond_helper_occurrence` (LEZIONI: una sola fonte).

### `respond_helper_occurrence` → `helper_response_outcome`

Tipo nuovo `public.helper_response_outcome`: `saved`, `unavailable`, `already_started`, `too_many_changes`, `rate_limited`.

| Ordine | Controllo                                                                                                                                                                  | Esito se fallisce                                                  |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 1      | metodo `POST` (o assente, SQL diretto)                                                                                                                                     | eccezione (unico caso)                                             |
| 2      | token di formato valido, link attivo (aperto, aiutante esistente, `now() < expires_at`)                                                                                    | `unavailable`                                                      |
| 3      | `pg_advisory_xact_lock` sul link (prima di ogni conteggio)                                                                                                                 | —                                                                  |
| 4      | occorrenza affidata a questo aiutante per quel verso (controlli al momento della lettura) e dentro la finestra della pagina (da adesso alle 00:00 del 7° giorno dopo oggi) | `unavailable`                                                      |
| 5      | occorrenza non iniziata (`now() < starts_at`; tutto il giorno: prima delle 00:00 `Europe/Rome` del giorno)                                                                 | `already_started`                                                  |
| 6      | risposta uguale a quella salvata                                                                                                                                           | `saved`, nessuna scrittura, nessuna notifica, non conta nei limiti |
| 7      | `change_count < 10` (la prima risposta vale 1)                                                                                                                             | `too_many_changes`                                                 |
| 8      | meno di 30 scritture del link negli ultimi 60 minuti                                                                                                                       | `rate_limited`                                                     |
| 9      | scrittura, registro della scrittura, notifiche                                                                                                                             | `saved`                                                            |

Token sconosciuto, link chiuso, scaduto, revocato e occorrenza non affidata danno **lo stesso esito** `unavailable`.

Registro per il limite orario **(default)**: `private.helper_link_writes` (§0), una riga per ogni scrittura salvata al passo 9; righe più vecchie di 1 ora cancellate dalla stessa RPC (per quel link) e dal job. L'architetto può scegliere un'altra forma se i test 12b restano uguali.

### `get_helper_page` → jsonb

Formato errato o link inesistente → `{"status":"unknown"}`; link chiuso per rinnovo o rigenerazione, o scaduto → `closed`; link chiuso per revoca → `{"status":"revoked"}` e nient'altro (§1, D9); attivo → `active`. Aggiorna `last_seen_at` solo con `active`, al massimo una volta al minuto.

### `request_helper_relay` → void

Mai un'eccezione (tranne il metodo). Ha effetto solo su un link `closed` con `can_relay` e una volta per link (`relay_requested_at`); con lock sul link prima di controllare, così due chiamate concorrenti danno una sola notifica. Su link attivo, sconosciuto o revocato non fa nulla e non lo dice.

## 4. Privilegi (migrazione delle policy e dei privilegi)

| Oggetto                                                                                                                                                      | Privilegi                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `household_helpers`, `event_helpers`, `helper_responses`                                                                                                     | `revoke all ... from public, anon, authenticated`; poi `grant select ... to authenticated` (policy del punto 4 della issue)           |
| `private.helper_links`, `private.helper_link_writes`                                                                                                         | `revoke all ... from public, anon, authenticated, service_role`; RLS attiva, nessuna policy                                           |
| RPC 5.1 (`create_helper`, `get_helper_link`, `renew_helper_access`, `regenerate_helper_link`, `revoke_helper`, `set_event_helper`, `set_my_emergency_phone`) | `revoke execute ... from public, anon`; `grant execute ... to authenticated`                                                          |
| RPC 5.2 (`get_helper_page`, `respond_helper_occurrence`, `request_helper_relay`)                                                                             | `revoke execute ... from public`; `grant execute ... to anon, authenticated`                                                          |
| Ogni nuova funzione `private` (link attivo, occorrenza affidata, calcolo della scadenza, trigger, notifiche, pulizia)                                        | `revoke execute ... from public, anon, authenticated`; la pulizia anche `from service_role` (la esegue solo il proprietario, dal job) |

Le funzioni trigger non hanno `grant` a nessuno. Se una funzione `private` deve essere chiamata da un'altra `security invoker`, vale la LEZIONE sul ruolo in un'istruzione a sé.

## 5. Notifiche

| Tipo                    | Quando                                                                                                                           | Campi                                                  | Interruttore                   |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------ |
| `helper_accepted`       | l'aiutante risponde «Ok, ci penso io» (esito `saved` con cambio)                                                                 | `helper_id`, `event_id`, `occurrence_date`, `ride_leg` | `rides` («Viaggi»)             |
| `helper_declined`       | l'aiutante risponde «Non posso»                                                                                                  | come sopra                                             | `rides`                        |
| `helper_expiring`       | job, ultimo giorno valido = oggi + 7                                                                                             | `helper_id`                                            | nessuno (sempre) **(default)** |
| `helper_link_requested` | «Avvisa Marco e Laura» da un link chiuso, solo per rinnovo, rigenerazione o scadenza (mai da revocato: l'aiutante esiste sempre) | `helper_id`                                            | nessuno (sempre) **(default)** |

- Destinatari: tutti gli adulti con account del Nest; `actor_member_id` null.
- A ogni cambio di risposta la notifica non letta precedente della stessa occorrenza e dello stesso adulto viene sostituita.
- `helper_expiring`: un indice unico per aiutante, destinatario e `expires_at` la rende idempotente; dopo un rinnovo arriva di nuovo alla nuova scadenza; una rigenerazione non la ripete.
- **Le notifiche che citano un aiutante spariscono con lui** (fk `notifications.helper_id` `on delete cascade`), sia alla revoca sia alla pulizia.
- Contenuto del push: nessun nome dei figli; il nome dell'aiutante e il titolo dell'impegno seguono le regole di «Nascondi il contenuto» di DB-2. Mai il token.

## 6. Pulizia e monitoraggio

- Funzione `private.purge_household_helpers(p_now timestamptz)`: cancella aiutanti scaduti da più di 30 giorni (con affidamenti, risposte e notifiche a cascata), link chiusi o scaduti da più di 30 giorni, righe di `private.helper_link_writes` più vecchie di 1 ora; se Francesco approva la domanda 8, anche le risposte di occorrenze passate da più di 30 giorni.
- Eseguibile solo dal proprietario (nessun `grant`, `service_role` compreso): la chiama solo il job `pg_cron`.
- **Monitoraggio (default):** la pulizia e la creazione di `helper_expiring` sono due passi nuovi di `private.run_scheduled_account_jobs()` (job orario `account-jobs`, #662), ognuno nel suo sotto-blocco con `raise warning` del solo SQLSTATE; i loro errori contano in `private.account_job_runs.errors` e quindi in `public.get_account_jobs_health()`. Entrambi i passi sono idempotenti: girare ogni ora invece che ogni giorno non cambia il risultato. Se l'architetto preferisce un job a sé, deve scrivere le sue righe nello stesso registro dei run, così il monitoraggio esistente lo vede.

## 7. Test pgTAP (`supabase/tests/helpers.test.sql`)

1. Tabelle, tipi e colonna esistono; RLS attiva su tutte le tabelle nuove (anche `private.helper_links` e `private.helper_link_writes`); `anon` senza privilegi su tabelle nuove.
   1b. **Privilegi** (§4): `anon` non esegue nessuna RPC del 5.1 (`42501`); `anon` e `authenticated` non eseguono nessuna nuova funzione `private` (`42501`); `service_role` non esegue la funzione di pulizia; `anon` e `authenticated` eseguono le 3 RPC del 5.2; `has_table_privilege` falso per insert, update, delete, truncate, references, trigger di `anon` e `authenticated` sulle tre tabelle `public`.
2. Un adulto di A crea, rinnova, rigenera e revoca un aiutante e affida un verso; un secondo adulto di A vede tutto.
3. Isolamento in entrambi i versi (A → B e B → A): 0 righe in `household_helpers`, `event_helpers`, `helper_responses`; ogni RPC di gestione con id dell'altro Nest → errore e nulla cambia; `set_event_helper` con aiutante di B su impegno di A, e viceversa → errore.
4. Insert, update e delete diretti di `authenticated` sulle tabelle nuove → `42501`, anche con l'amministratore; `select` su `private.helper_links` → `42501` per `anon` e `authenticated`.
5. Token: 64 caratteri esadecimali, diversi a ogni creazione, rinnovo e rigenerazione; `get_helper_link` restituisce il token del link aperto, null se l'aiutante è scaduto.
   5b. **Rigenerazione:** il vecchio token dà `closed`, il nuovo `active`; `expires_at` identica; con `expires_at` a 13 mesi meno un giorno da oggi la rigenerazione riesce; su aiutante scaduto restituisce null e nulla cambia.
6. Pagina: con token attivo, l'insieme delle chiavi del jsonb è esattamente quello della issue (anche dentro ogni occorrenza e ogni adulto); `children` contiene solo figli partecipanti; nessuna nota, data di nascita, contatto, maestra, profilo o animale, anche quando esistono nel Nest.
   6b. **Numeri solo con `active`:** con token `closed`, `revoked` e `unknown` il testo del jsonb non contiene nessun `emergency_phone` del Nest né la chiave `emergency`.
7. Finestra: occorrenza di oggi non ancora finita e del sesto giorno dopo oggi presenti; del settimo assente; occorrenza cancellata, o con eccezione che mette un adulto o «Da decidere» sul verso → assente. Impegni non affidati, «Solo io», «Occupato» → assenti.
   7b. **Controllo alla lettura:** con il ruolo amministrativo e i trigger disattivati solo per preparare (detto nel commento del test), si lascia una riga di `event_helpers` su un impegno «Solo io», su uno «Occupato», su uno importato e su uno con `visibility` diversa da `household`: nessuno compare in `get_helper_page` e `respond_helper_occurrence` su ognuno dà `unavailable` senza scrivere.
8. Revoca: il vecchio token dà esattamente `{"status":"revoked"}` (nessun'altra chiave: niente `household_name`, `adult_names`, `can_relay`, impegni né numeri); `respond_helper_occurrence` → `unavailable`; `request_helper_relay` non crea notifiche; gli impegni esistono con il verso vuoto; le notifiche con quel `helper_id` non esistono più.
9. Rinnovo: il vecchio token dà `closed`, il nuovo `active`; scadenze come la tabella del punto 2.
10. Scadenza: con `expires_at` nel passato → `closed`; rinnovo oltre il tetto di 13 mesi → `23514` e, dopo, stesso token attivo, stessa `expires_at`, nessun link nuovo.
11. Metodo HTTP: con `request.method` diverso da `POST` (`GET`, `PUT`, `DELETE`, `PATCH`, `HEAD`) ognuna delle 3 RPC anonime rifiuta prima di leggere (nessun `last_seen_at` aggiornato, nessuna scrittura); con `POST` e con metodo assente (SQL diretto) funziona.
    11b. **Sessione ignorata:** per ognuna delle 3 RPC, con lo stesso token, la risposta di `anon`, di un adulto con account del Nest B e di un adulto del Nest A è identica (stesso jsonb, stesso esito, stessi effetti).
12. Risposte (esiti §3): sì poi no → una riga con `no`, `saved`, una sola notifica non letta per adulto; stessa risposta ripetuta → `saved`, nessuna notifica nuova, `change_count` invariato; occorrenza iniziata → `already_started`; fuori finestra, non affidata, token sconosciuto, chiuso, revocato, di formato errato, parametri null → `unavailable` e nulla salvato; 11° cambio → `too_many_changes`. Nessuno di questi casi solleva un'eccezione.
    12b. **Limite orario:** 30 scritture salvate dello stesso link in meno di 60 minuti (su occorrenze diverse) → la 31ª dà `rate_limited`, nulla salvato, nessuna notifica; con `created_at` del registro spostato oltre 60 minuti la scrittura torna `saved`. Il conteggio avviene dopo `pg_advisory_xact_lock` sul link (verifica nel corpo della funzione o con due sessioni).
13. «Avvisa»: da un link chiuso per rinnovo o scadenza, la prima volta una notifica per ogni adulto con account; la seconda nessuna nuova; su token attivo, sconosciuto o revocato nessun effetto e nessun errore che lo distingua.
14. Limite: 5° aiutante del Nest → codice `FN` documentato; due creazioni concorrenti non superano 4 (lock).
15. Coerenza con DB-1: affidare un verso azzera persona e «Da decidere» di quel verso; scrivere una persona nel verso toglie l'aiutante; passare l'impegno a «Solo io», «Occupato» o «Solo alcune persone» toglie l'aiutante; impegno importato → errore.
16. `emergency_phone`: solo l'adulto stesso lo scrive; un adulto senza account, un figlio o un animale non possono averlo; formato errato → errore; non compare nell'anteprima dell'invito né nella lista desideri pubblica; **dopo `set_my_emergency_phone('')` l'adulto non compare in `emergency` alla chiamata successiva di `get_helper_page`**.
17. Cascate e pulizia: Nest cancellato → 0 righe ovunque; adulto creatore che cancella l'account → `created_by_member_id` null; aiutante scaduto da 31 giorni → cancellato dal job con affidamenti, risposte, link e notifiche, token `unknown`; da 29 giorni → resta. La funzione di pulizia chiamata da `anon`, `authenticated` o `service_role` → `42501`. Un errore forzato nel passo di pulizia conta in `account_job_runs.errors` (o nel registro scelto).
18. `helper_expiring` creata una sola volta a 7 giorni dall'ultimo giorno valido, anche se il job gira due volte.
19. Con `service_role` (chiave amministrativa) gli stessi trigger valgono (LEZIONI).
20. **Esclusioni (§11):** con un impegno affidato collegato a un luogo (`events.place_id` non null, luogo con indirizzo e note), il testo del jsonb di `get_helper_page` non contiene la chiave `place_id`, né l'id, l'indirizzo o le note del luogo; contiene solo il testo `location`. Nel Nest ci sono anche dati di DB-10, ricorrenze, liste da riusare, turni, traguardi e sfide (quelli già esistenti al momento dello sviluppo): nessun loro valore compare nella risposta di nessuna delle 3 RPC anonime. `dismiss_today_card` chiamata da `anon` → `42501`; nessuna funzione nuova di DB-21 crea righe in `today_card_dismissals` o schede di Oggi.

## 8. Per la issue della pagina dell'aiutante e per B21

Requisiti da copiare nelle issue di pagina quando il coordinatore le apre. Non sono lavoro di DB-21, ma ne sono condizione (revisioni del 09/12). S = punto della revisione di sicurezza, P = punto del controllo privacy.

### Pagina dell'aiutante (rotta pubblica)

- **S8 · HTML senza dati.** Come `/desideri/<codice>`: il documento servito con GET non contiene nomi, impegni, luoghi né numeri; titolo fisso, nessun tag `og:` né descrizione; i dati arrivano solo dalla chiamata POST fatta dal browser dopo il caricamento. Così le anteprime delle app di messaggistica e i filtri delle email non ricevono dati dei figli e non aggiornano «Ultima visita». CA proposto: «Dato un token attivo, quando si scarica la pagina con GET senza eseguire JavaScript, allora il corpo non contiene il nome dell'aiutante, del Nest, dei figli, i titoli, i luoghi né i numeri, e non ci sono meta `og:` o `description`.»
- **S9 · Intestazioni** in `next.config.ts`, come per `/desideri/:path*`: `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`; pagina dinamica, mai in cache condivise.
- **S10 · Token.** Formato controllato nel browser prima di ogni richiesta (formato errato → stato «sconosciuto» senza chiamata); mai nei log dell'app, negli analytics, nei messaggi d'errore, nelle notifiche o nelle mail; le pagine di errore e «non trovato» non lo ripetono. Nessun cookie diverso da quelli tecnici, nessun analytics che riceva il percorso (P-F).
- **S11 · Testo, non HTML.** Titolo, luogo e nomi mostrati solo come testo; il numero diventa un link `tel:` solo dal formato già validato; nessun altro link costruito dai dati.
- **P-B · Informativa.** CA: «Data la pagina dell'aiutante in qualunque stato (`active`, `closed`, `revoked`, `unknown`, caricamento ed errore), allora c'è un link visibile all'informativa privacy, sezione per gli aiutanti, che si apre senza account.» Il designer decide dove metterlo senza cambiare il resto della tavola. Il testo breve lo scrive l'agente `legale-privacy`: chi è il titolare; quali dati dell'aiutante ci sono (nome dato dalla famiglia, relazione, risposte, ora dell'ultima visita); chi li vede (solo gli adulti del Nest); quanto restano (fino alla revoca o 30 giorni dopo la scadenza); come esercitare i diritti, compresa l'opposizione (art. 21).
- **P-B · «Ultima visita» dichiarata.** Il testo dell'informativa sulla pagina dice che gli adulti del Nest vedono l'ora dell'ultima visita (solo l'ultima, mai IP, browser o posizione).
- **Revocato (D9, decisione del 10/12).** Lo stato `revoked` mostra solo «Questo link non è più attivo»: niente nome della casa, niente nomi degli adulti, niente «Avvisa» (oltre al link all'informativa di P-B). CA proposto: «Dato un link revocato, quando l'aiutante apre la pagina, allora vede "Questo link non è più attivo" e la pagina non contiene il nome del Nest, i nomi degli adulti né il pulsante "Avvisa".»

### B21 Aiutanti, gestione (#392) e affidamento (A2/A3)

- **S12 / P-C.1 · Cosa vedrà e link inoltrabile.** Quando crea un aiutante e quando affida un impegno, l'adulto vede cosa vedrà l'aiutante (titolo, orario, luogo, nomi dei figli, numeri per le emergenze) e che lo vede chiunque abbia il link. CA per B21: «Data l'anteprima "Che cosa vedrà", allora contiene una frase che dice che chi ha il link vede la pagina, anche se lo riceve inoltrato, e che il link si spegne in ogni momento.» Testo proposto dalla privacy: «Chi ha il link vede questa pagina: mandalo solo ad Anna. Puoi spegnerlo quando vuoi.»
- **P-C.3 (consigliato).** Nel foglio «Lo porta / Lo riprende», quando si sceglie un aiutante: «Anna vedrà titolo, orario e luogo come li hai scritti.» La frase «Non vede l'indirizzo della scuola» non va presentata come garanzia (l'adulto può scrivere un indirizzo nel luogo).
- **S13 / P-C.2 · Numero per le emergenze.** CA per B21: «Dato il campo del numero per le emergenze, allora accanto al campo c'è scritto che lo vedono tutti gli aiutanti con un link attivo, finché il link è attivo, e che si toglie in ogni momento.» Il campo non è obbligatorio per mandare l'invito; ognuno scrive solo il proprio. Se resta leggibile dagli altri adulti (domanda 9), anche questo va detto.
- **S4 · «Rigenera il link».** B21 offre un'azione che chiama `regenerate_helper_link` (non disegnata: il designer la mette nel menu dell'aiutante, accanto a «Manda di nuovo il link» **(default, domanda 10)**).
- **Raccomandazioni non bloccanti di sicurezza:** in futuro salvare solo l'impronta del token e generare un link nuovo a ogni invio; un limite di frequenza sulla rotta pubblica.

## 9. Documenti legali (li segnala la privacy, non sono lavoro di DB-21)

`informativa-privacy.md` (sezioni «Nonni e babysitter» e «Per gli aiutanti»), `registro-trattamenti.md`, `dpia.md` (rischio principale: link inoltrato che rivela dove e quando sono i figli; testo libero con dati di salute o di altri bambini; nome del Nest come cognome), `termini.md`, `fornitori.md` (log dell'hosting con il percorso del token: «mai in log» del requisito vale per i nostri log applicativi e il database), `violazioni.md`, esportazione A19 (aggiungere aiutanti ed `emergency_phone`). `DECISIONI.md`: voce D9 scritta il 10/12 (PR #700). Verifica professionale di un avvocato privacy sulla DPIA prima della produzione (non blocca DB-21).

## 10. Condizioni di D9 (domanda 7, decisa da Francesco il 10/12/2026)

Francesco ha approvato la pagina dell'aiutante come seconda eccezione a D2, con queste condizioni, riportate parola per parola in `docs/mockup/DECISIONI.md` (D9):

Codice casuale di almeno 128 bit (qui 256), mai un id, solo nel percorso dell'URL; scadenza sempre presente, al massimo 13 mesi; spegnimento in ogni momento; link nuovo a ogni rinnovo; solo i campi del 5.2 e solo gli impegni affidati dei prossimi 7 giorni; mai profili, età, scuola, maestre, contatti, note, dati sanitari (D1); `noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, solo `POST`; informativa raggiungibile dalla pagina; aiutante e link cancellati alla revoca o 30 giorni dopo la scadenza.

Dopo la decisione va aggiornata la frase «con un'unica eccezione» della skill `privacy-e-dati-minori` (chi gestisce le skill).

## 11. Esclusioni verso le altre funzioni (note del coordinatore, 10/12)

Vengono dalle analisi di DB-20 (#530), DB-11 (#521), DB-10 (#520), DB-13 (#523), DB-12 (#522) e dalla revisione di sicurezza di DB-22 (#708). Valgono per tutte le funzioni di DB-21 e per quelle che verranno dopo; test 20 del §7.

- **Luoghi (DB-20):** gli aiutanti non hanno accesso a `places`. `get_helper_page` restituisce solo il testo `location` dell'occorrenza (che con un luogo scelto è il suo nome, mai l'indirizzo); mai `events.place_id`, l'id, l'indirizzo o le note del luogo.
- **`place_id` e righe mascherate:** nessuna funzione nuova restituisce `place_id` insieme a una riga mascherata (impegno mostrato come «Occupato» o con i campi nascosti), né per gli aiutanti né per gli adulti.
- **Ricorrenze (DB-11):** gli aiutanti non hanno accesso a `occasions` (nome della tabella come la crea DB-11).
- **Dati di DB-10:** gli aiutanti non leggono calendario scolastico, chiusure, orari né viaggi.
- **Liste da riusare (DB-13):** gli aiutanti non le vedono.
- **Turni (DB-12):** gli aiutanti non leggono i turni di chi porta e chi riprende; entrano negli impegni solo tramite `event_helpers` (vedi «Dati e dipendenze» della issue).
- **Schede di Oggi (DB-5, DB-22):** `dismiss_today_card` e ogni scheda nuova di Oggi sono solo per gli adulti con account del Nest (oggi la funzione richiede una riga di `household_members` con `user_id` della sessione, ed è concessa solo ad `authenticated`). DB-21 non cambia questa regola: un aiutante, che non ha sessione né riga di membro, non può chiamarla né usarla per scoprire quali traguardi o sfide esistono nel Nest. DB-21 non crea schede di Oggi; se in futuro una scheda citerà gli aiutanti, la vedranno solo gli adulti.
- In pratica: l'aiutante legge e scrive **solo** con le 3 RPC del 5.2 (punto 0 della issue); nessuna policy di queste tabelle lo include e nessuna delle 3 RPC legge le tabelle sopra.
