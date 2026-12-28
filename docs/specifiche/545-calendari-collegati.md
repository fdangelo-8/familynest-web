# A12 · Calendari collegati: dettagli del requisito (#545)

Allegato della issue #545. La issue ha obiettivo, regole brevi, CA e domande. Qui ci sono regole complete, testi, formati, dati e file da toccare. Tavole: `docs/design/telefono/app-fase-b/cb1-38…42`, `scelte-p7/sc1-08, sc1-09, sc1-14`. Riga «Collega»: F4c, `docs/specifiche/505-fogli-conferme-data.md` §4 (`ConnectRow`, `ConnectList`). **(default)** = scelta dell'analista in attesa di Francesco (domande della issue).

## 1. Indirizzi

| Indirizzo                               | Tavola                 | Cosa è                                                                                                     |
| --------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `/calendari-collegati`                  | cb1-38, cb1-41, cb1-42 | Elenco dei miei account, «Come li vedono gli altri», avvisi; stato vuoto. Freccia indietro come oggi (506) |
| `/calendari-collegati/account/<id>`     | cb1-39                 | Un mio account. Freccia indietro → `/calendari-collegati`                                                  |
| foglio sopra la pagina, senza indirizzo | cb1-40                 | «Prima di collegare»                                                                                       |

`/calendari-collegati/collega/[provider]`, `/ritorno/[provider]`, `/sincronizza` restano (rotte del server). `<id>` è l'`id` di `calendar_accounts`. Un `<id>` non valido, cancellato, di un altro adulto o di un altro Nest dà la pagina «non trovata» dell'app (`not-found.tsx`), senza dire se l'account esiste.

## 2. Regole

### Elenco (cb1-38)

- Sezione «Collegati» con il numero dei **miei** account e il + («Collega un altro calendario»). Una riga per account, per `connected_at` poi `id`: segno del servizio, «{marchio} di {nome}», sotto «{n} calendari · aggiornato {quando}» ({n} = calendari accesi), freccia. Tutta la riga porta alla pagina dell'account.
- «Come li vedono gli altri» (righe ferme, non toccabili): «Con il titolo» elenca i calendari accesi in `household`, «Solo come «occupato»» quelli in `busy`, scritti «{calendario}» di {nome}, separati da «, ». Fonte: `household_member_calendars()` (R3), che dà i miei calendari accesi e quelli degli altri adulti con account, mai i «Solo io» degli altri. Prima i miei, poi gli altri, ognuno nell'ordine di R3 (membri per `created_at`, servizio, nome) **(default)**. Una riga vuota non c'è; con tutte e due vuote la sezione non c'è. I valori `private` e `selected` non vanno in nessuna riga.
- All'apertura gli account con `last_synced_at` più vecchio di 5 minuti (o mai sincronizzati), non in `reconnect`, si sincronizzano (`POST /sincronizza`, come oggi). Nessun avviso di avanzamento; al termine la pagina si aggiorna.

### Stato vuoto (cb1-41)

Senza miei account: segno calendario, «Nessun calendario collegato», testo, `ConnectList` con «Google Calendar» poi «Outlook», nota. Niente testo sotto il titolo, niente +, niente «Come li vedono gli altri».

### Collegare (cb1-40)

- «Collega» (pillola o tutta la riga, `ConnectRow`) o una riga del foglio del + aprono il foglio «Prima di collegare» di quel servizio. Il foglio del + si chiude prima.
- X, Esc o velo chiudono senza fare niente; il fuoco torna a chi l'ha aperto.
- «Continua su {società}» manda il modulo di oggi (`ConnectForm`, `POST /calendari-collegati/collega/<provider>`, `destination=page`): 303 alla pagina del servizio nella stessa finestra. In attesa: spinner nel pulsante, secondo tocco ignorato.
- Ritorno `linked` (account nuovo): `/calendari-collegati/account/<id nuovo>` senza parametri, toast di oggi. Il ritorno lascia oggi solo un cookie con servizio ed esito: la rotta del ritorno conosce l'id dell'account salvato e lo mette nell'indirizzo di arrivo (uuid di FamilyNest, non dato personale) **(default)**. Partenza dei calendari come oggi: acceso solo il principale, `busy`.
- Ritorno `already_linked` / `relinked`: elenco con il toast di oggi con la mail; nessun account doppio.
- Ritorno con errore: elenco con l'avviso di oggi per l'esito. Nello stato vuoto la riga di quel servizio è nello stato `error` di `ConnectRow` (pillola «Riprova», nome «Riprova {servizio}»); `ConnectList` riceve come `errorText` il testo di oggi dell'esito, non quello del primo avvio. Con account (elenco non vuoto) solo l'avviso.
- Limite di 5 account per adulto: esito `limit` di oggi.

### Pagina dell'account (cb1-39)

- Calendari in ordine `sortCalendars` (principale, accesi, spenti; alfabetico); l'ordine resta fermo finché la pagina è aperta (`mergeAccounts`).
- Interruttore: salva `is_enabled` al tocco; errore → torna com'era + errore di salvataggio. Spento → toast di oggi con «Annulla» (riaccende). Acceso → sincronizzazione dell'account.
- Blocco «Come si vede «{calendario}»»: vale per il **calendario scelto**. All'apertura è il primo acceso dell'elenco; un tocco sulla riga di un altro calendario acceso, fuori dall'interruttore, lo sceglie **(default)**. La riga scelta si riconosce (il designer decide come) e ha lo stato accessibile di scelta (`aria-pressed` o `aria-current`, il designer decide). Se il calendario scelto viene spento, il blocco passa al primo acceso; nessuno acceso → il blocco non c'è. Segmenti: tocco → salva `visibility` subito; errore → torna com'era + errore di salvataggio. Effetto sugli impegni già arrivati: trigger di oggi (tranne `visibility_overridden`).
- Calendario in `private` o `selected` (solo dati vecchi): nessun segmento premuto; sceglierne uno salva quello **(default)**.
- Avviso di `reconnect` anche in cima alla pagina dell'account.
- «Scollega»: pulsante e dialogo di oggi in fondo **(default)**. Dopo: elenco, toast di oggi, fuoco sul titolo; per Outlook l'avviso Microsoft di oggi.

### Errori di sincronizzazione (cb1-42)

- `temporary_error`: etichetta `Tag` variante `allerta` «In ritardo» sulla riga, subito (non più dopo 24 ore); nessun avviso. Nota sotto l'elenco se almeno un account è in ritardo.
- `reconnect`: etichetta «Da ricollegare», riga «Accesso scaduto», avviso in cima con «Collega di nuovo» = `ConnectForm` di quel servizio, diretto, senza il foglio «Prima di collegare».
- Calendario con `failing_since` (acceso): nella pagina dell'account la riga dice il testo di oggi «Non si sincronizza {dalle…}».

### Senza rete, caricamento, errore

- Offline (`navigator.onLine` falso): avviso offline di oggi; +, pillole, «Continua su …», «Collega di nuovo», interruttori, segmenti, «Scollega» inattivi.
- Caricamento: `loading.tsx` di oggi. Lettura fallita: `CalendarsError` con «Riprova».

### Computer e tablet

Da 900 px di larghezza e 600 di altezza (D8): barra laterale e contenuto del telefono in una colonna centrata (default 1 del piano). Foglio «Prima di collegare» e foglio del + diventano finestre (505 §2). Il permesso del servizio resta nella stessa finestra (non la finestrella sopra di `computer/accesso`: quella è del primo avvio).

## 3. Testi

Tutti in `messages/it.ts` (CA-i18n). `{servizio}` = «Google Calendar» o «Outlook»; `{marchio}` = «Google» o «Outlook»; `{società}` = «Google» o «Microsoft»; `{nome}` = `household_members.name`.

### Elenco

| Parte            | Testo                                                                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Titolo           | «Calendari collegati»                                                                                                                                    |
| Sotto il titolo  | «Gli impegni che hai già su Google o Outlook compaiono nel calendario di casa, senza riscriverli. Li leggiamo soltanto.»                                 |
| Sezione          | «Collegati» + numero                                                                                                                                     |
| +                | nome accessibile «Collega un altro calendario»                                                                                                           |
| Riga             | «{marchio} di {nome}» · «{n} calendari · aggiornato {quando}»                                                                                            |
| Sezione          | «Come li vedono gli altri»                                                                                                                               |
| Righe            | «Con il titolo»; «Solo come «occupato»»; sotto «{«calendario»} di {nome}» separati da «, »                                                               |
| Nota             | «Ognuno collega i suoi e decide come farli vedere.»                                                                                                      |
| In ritardo       | etichetta «In ritardo»; riga «{marchio} non risponde: riproviamo ogni 15 minuti · ultimo aggiornamento {quando2}» (senza « · ultimo…» se mai aggiornato) |
| Da ricollegare   | etichetta «Da ricollegare»; riga «Accesso scaduto»                                                                                                       |
| Avviso reconnect | «{marchio} di {nome} non si aggiorna più: l'accesso è scaduto {quando3}. Gli impegni già arrivati restano.» + link «Collega di nuovo»                    |
| Nota ritardo     | «Quando un calendario è in ritardo, nel calendario di casa compare una riga che lo dice: così nessuno si fida di un'ora vecchia.»                        |

### Stato vuoto e foglio del +

Titolo vuoto «Nessun calendario collegato»; testo «Se hai già gli impegni di lavoro su Google o Outlook, collegali: compaiono qui e gli altri sanno quando sei occupato.»; righe «Google Calendar» · «Calendario personale», «Outlook» · «Lavoro e calendari condivisi»; nota «Si può fare anche dopo. Il resto funziona lo stesso.». Foglio del +: titolo «Collega un altro calendario», stesse due righe. Pillole di F4c: «Collega» (nome «Collega {servizio}»), «Riprova» (nome «Riprova {servizio}»). Il testo di oggi con «iCloud» sparisce.

### Prima di collegare

| Parte     | Testo                                                                                  |
| --------- | -------------------------------------------------------------------------------------- |
| Chiudi    | X, nome «Chiudi»                                                                       |
| Titolo    | «Collega {servizio}»                                                                   |
| Sotto     | «Ti portiamo sulla pagina di {società} per l'accesso.»                                 |
| Etichetta | «Prima di andare, che cosa succede»                                                    |
| Riga 1    | «Leggiamo titolo, orario e luogo» · «Dei calendari che scegli tu, dopo»                |
| Riga 2    | «Non leggiamo invitati, note e allegati» · «E non scriviamo niente su {servizio}»      |
| Riga 3    | «Parte come «solo occupato»» · «Gli altri non vedono i titoli finché non lo decidi tu» |
| Riga 4    | «Lo scolleghi quando vuoi» · «E gli impegni spariscono da qui»                         |
| Pulsante  | «Continua su {società}» con segno `external-link`                                      |
| Sotto     | «La password la scrivi solo sulla pagina di {società}.»                                |

### Pagina dell'account

| Parte                              | Testo                                                                                                                                                                                                                                           |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Titolo                             | «{marchio} di {nome}»                                                                                                                                                                                                                           |
| Sotto                              | «{mail dell'account} · aggiornato {quando}»                                                                                                                                                                                                     |
| Sezione                            | «Quali calendari portare qui»                                                                                                                                                                                                                   |
| Riga acceso `busy` / `household`   | «Gli altri vedono solo «occupato»» / «Gli altri vedono il titolo»                                                                                                                                                                               |
| Riga acceso `private` o `selected` | «Gli altri non lo vedono» **(default)**                                                                                                                                                                                                         |
| Riga spenta                        | «Non portato»                                                                                                                                                                                                                                   |
| Interruttore                       | nome «Porta {calendario}»                                                                                                                                                                                                                       |
| Scelta                             | «Come si vede «{calendario}»»; segmenti «Con il titolo», «Solo «occupato»»                                                                                                                                                                      |
| Sezione                            | «Che cosa leggiamo»: «Leggiamo» · «Titolo, orario, luogo»; «Non leggiamo» · «Invitati, note, allegati»; «Scriviamo» · «Niente: è in sola lettura»                                                                                               |
| Senza calendari                    | riga di oggi «Nessun calendario in questo account» · «Crealo su {marchio}: comparirà qui alla prossima sincronizzazione.»                                                                                                                       |
| In fondo                           | «Scollega l'account {marchio}»; dialogo di oggi: «Scollegare «{mail}»?», testo `unlinkWithCalendars` (o «Su {marchio} non cambia niente.»), «Scollega», errore «Non siamo riusciti a scollegare l'account. Controlla la connessione e riprova.» |

«occupato» sempre al maschile **(default)**: cb1-39 dice «occupata» perché l'esempio è Laura, ma l'app non conosce il genere e non lo deve raccogliere.

### Testi di oggi che restano

Avvisi del ritorno (`denied`, `no_calendar_permission` per Google e per Outlook, `admin_approval`, `not_configured`, `limit`, generico), toast «{marchio} collegato. Scegli quali calendari portare qui.», «{mail} ricollegato.», «{mail} è già collegato.», «{marchio} scollegato.», «{calendario} non è più sincronizzato.» con «Annulla», avviso Microsoft dopo Outlook scollegato, avviso offline, «Non siamo riusciti a salvare. Controlla la connessione e riprova.», errore di pagina. Vanno in `messages/it.ts` se non ci sono.

## 4. Tempi (sempre `Europe/Rome`, `src/lib/datetime.ts` e `times.ts`, calcolati sul server)

`{quando}` da `calendar_accounts.last_synced_at`:

| Distanza                    | Testo                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------- |
| meno di 60 secondi          | «aggiornato adesso» **(default)**                                                   |
| 1 minuto (60–119 s)         | «aggiornato 1 minuto fa»                                                            |
| 2–59 minuti, per difetto    | «aggiornato {n} minuti fa»                                                          |
| da 60 minuti, stesso giorno | «aggiornato oggi alle 14:20»                                                        |
| giorno prima                | «aggiornato ieri alle 14:20»                                                        |
| prima                       | «aggiornato il 18 ottobre alle 14:20» (`atText`)                                    |
| mai                         | «in attesa del primo aggiornamento» al posto di «aggiornato {quando}» **(default)** |

`{quando2}` = `updatedText` («alle 14:20», «ieri alle 14:20», «il 18 ottobre alle 14:20»). `{quando3}` = `atText(failing_since)`. `{n} calendari` = `calendarCount` («1 calendario», «2 calendari»); 0 → «Nessun calendario» **(default)**.

## 5. Dati

**Letti.** `calendar_accounts` (solo i miei, RLS di oggi): `id, provider, email, status, failing_since, last_synced_at, connected_at, updated_at`. `external_calendars` (solo i miei): `id, account_id, name, is_primary, is_enabled, visibility, failing_since, last_synced_at`. `household_members.name` (il mio e quelli restituiti per R3). RPC `household_member_calendars()`: `member_id, provider, calendar_name, visibility`.

**Al browser** solo: per i miei account id, servizio, mail, stato, testi pronti; per i miei calendari id, nome, acceso, visibilità; per gli altri adulti solo nome e calendari di R3. Mai `member_id` o `user_id` degli altri, mai mail degli altri.

**Non si leggono più:** `direction`, `is_read_only`, `is_new_events_target`, `counts_for_free_time`, `weekdays_only`. I valori salvati di questi ultimi due restano e continuano a valere (oggi sono quelli di partenza per tutti).

**Scritti** (sessione dell'adulto, come oggi): `external_calendars.is_enabled`, `external_calendars.visibility` (`busy` | `household`), `delete` su `calendar_accounts`, `POST /sincronizza`. Effetti: trigger di oggi.

## 6. Sola lettura: cosa sparisce

| Cosa                                                                             | Dove oggi                                                                                                                                                      | Dopo                                                                                                                           |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| «Direzione»                                                                      | `CalendarSheet.tsx`                                                                                                                                            | via, con tutto il foglio del calendario                                                                                        |
| «Dove vanno i nuovi impegni»                                                     | `CalendarsView.tsx`, `TargetSheet.tsx`, `saveNewEventsCalendar`                                                                                                | via                                                                                                                            |
| «Anche su …»                                                                     | `src/components/impegni/EditEventSheet.tsx`, `EventDetailPage.tsx`, `also-on.ts`, `src/components/evento-modulo/EventFormFields.tsx`, testi `aggiungi.alsoOn*` | via (da Aggiungi l'ha già tolto A2, #535 punto 5)                                                                              |
| «Conta per «Liberi insieme»», «Solo giorni feriali», «Solo io» del calendario    | `CalendarSheet.tsx`                                                                                                                                            | via dalla schermata                                                                                                            |
| «Sincronizzazione in corso: n calendari su N», avviso «non risponde» dopo 24 ore | `CalendarsView.tsx`                                                                                                                                            | via (etichetta «In ritardo»)                                                                                                   |
| Permessi di scrittura                                                            | `google-provider.ts` (`calendar.events`), `outlook-provider.ts` (`Calendars.ReadWrite`)                                                                        | `calendar.events.readonly` (con `calendar.calendarlist.readonly`) e `Calendars.Read`; controllo dei permessi concessi adeguato |
| Invio ai servizi                                                                 | `calendar_outbox`, `set_event_also_on`, `set_new_events_calendar`, `processOutbox` in `sync.ts`                                                                | nessuna via dall'app (§7)                                                                                                      |

## 7. Richiesta-db (da aprire)

1. `external_calendars.direction`: predefinito `incoming`; righe esistenti a `incoming`; `is_new_events_target = false` ovunque; vincoli che non permettono `two_way` né `is_new_events_target = true`.
2. Togliere ad `authenticated` l'`update (direction)` su `external_calendars` e l'`execute` di `set_new_events_calendar(uuid)` e `set_event_also_on(uuid, boolean)` (oppure farle rifiutare con `42501`).
3. Svuotare `calendar_outbox`.
4. pgTAP: con la sessione di un adulto `update … set direction = 'two_way'` e le due RPC falliscono e la riga non cambia; un calendario nuovo nasce `incoming` e `busy`. Prima della PR cercare in `tests/` e `supabase/tests/` `two_way` e `is_new_events_target` (LEZIONI).
5. Niente tabelle o colonne nuove, niente codice FN.

Solo se Francesco sceglie l'alternativa della domanda 1: RPC che dia, per ogni account degli altri adulti con account del Nest, servizio, nome del membro, numero di calendari accesi, `last_synced_at`, `status`; mai mail, id dell'account o calendari «Solo io».

## 8. Richiesta-condivisa (o pezzi nella PR su `shared/calendari-collegati`, regola del 21/12)

1. Icone lineari dei servizi per `ConnectRow` e righe degli account: «G» di Google e finestra a quattro riquadri di Outlook (cb1-38, cb1-41), in `icon-paths.ts` (solo aggiunta), nomi `google` e `outlook` **(default)**.
2. `src/lib/calendar-sync/google-provider.ts`, `outlook-provider.ts`: permessi di sola lettura (§6).
3. Via «Anche su» da `src/components/impegni/` e `src/components/evento-modulo/`, con le prove di A3.
4. Testi in `messages/it.ts`.
5. Rotta del ritorno: per `linked` porta a `/calendari-collegati/account/<id>`.

Ci sono già: `ConnectRow`, `ConnectList`, `Tag` (`allerta`), `Toggle`, `SegmentedControl`, `Sheet`, `ConfirmDialog`, `Alert`, `Toast`, `EmptyState`, `PageError`, `ConnectForm`.

## 9. Prove da riscrivere

`tests/e2e/calendari-collegati*.spec.ts` (8 file), `tests/a11y/` e `tests/visual/calendari-collegati*.spec.ts`, fixture `tests/fixtures/calendari-collegati.ts`, prove di A3 su «Anche su». Ogni CA vecchio ancora valido (accesso, ritorno pulito, stesso account, limite 5, isolamento, scollega, sincronizzazione, Outlook, effetti sugli importati) resta coperto: elenco prima e dopo nella PR (LEZIONI).

## 10. Dati di prova

Nest A (`SEED_HOME_A`), Marco creato prima di Laura, tutti e due adulti con account. Laura: account Google finto `laura.bianchi@esempio.it` con «Lavoro» (acceso, `busy`, principale), «Personale» (acceso, `household`), «Festività in Italia» (spento). Marco: account Outlook finto con «Calendario» (acceso, `busy`) e «Privato» (acceso, `private`). Nest B (`SEED_HOME_B`): un adulto con un account Google finto e un calendario acceso. Orari relativi all'orologio fermato (`pauseAt`), mai date fisse passate.
