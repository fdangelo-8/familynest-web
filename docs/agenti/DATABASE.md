# Database: convenzioni e chi vede cosa

Fonte di verità: le migrazioni in `supabase/migrations/` (in ordine di nome) e i test pgTAP in `supabase/tests/`. Qui ci sono solo le regole che non si ricavano leggendo il codice. Processo (branch `db/*`, solo `architetto-dati`, CI): `docs/agenti/ARCHITETTURA.md` §6.

## Convenzioni

- **Scritture dirette sotto RLS** per luoghi, contatti, impegni e profilo, con permessi per colonna, come in `convenzioni-supabase`. Le funzioni `security definer` (con `search_path = ''`) servono dove la regola non si esprime con RLS: sfide, contatori, Oggi personale, consensi. Il client manda solo id; `create_event` è `security invoker`.
- **Chiavi senza ponti.** Nessuna chiave primaria composta che include `household_id` e un membro: PostgREST la prende per tabella ponte e gli embed di `households` → `household_members` diventano ambigui. Ogni tabella ha un `id` proprio e un `unique` sulle colonne.
- **Retry idempotenti.** Con `p_client_request_id` (colonna unica per autore) o con i passi delle sfide (`challenge_step_requests`), la funzione restituisce il risultato salvato prima di ogni controllo di stato.
- **Errori senza dettaglio.** Le funzioni che scrivono come proprietario rilanciano gli errori di classe 23 con `private.raise_without_detail`: il messaggio resta, il dettaglio con nomi e valori no. Il test di catalogo controlla ogni funzione `security definer` che scrive.
- **Codici FN.** Il requisito riserva il codice prima della migrazione. Presi: FN011 (Contatti), FN012 (Luoghi), FN013 (DB-11, PR #712), FN014 (DB-10, 200 chiusure per Nest), FN016 (DB-12, al massimo 6 persone in un turno), FN017 (DB-13, 50 liste da riusare per Nest e 100 cose per lista). Riservati: FN015 per B6 (limite di 5 proposte non lette).
- **Lucchetti in un solo ordine**, scritto nella migrazione `household_lock_order`. Una funzione che aggiorna un altro membro lo prende nello stesso ordine.
- **Enum solo in aggiunta.** I valori non si rinominano né si tolgono; il commento della migrazione lo dice.
- **Nessun file nel database.** Le foto restano sul telefono; l'esportazione dei dati è un file privato con scadenza.
- **Luoghi e indirizzi.** L'indirizzo di un luogo non entra mai in `events.location`, nell'outbox o nelle notifiche: il «Dove» dell'impegno è il nome del luogo. La categoria `school` non accetta indirizzi.
- **Prove dei consensi.** Si conserva solo l'impronta HMAC della mail, mai la mail in chiaro.
- **Lavori `pg_cron`.** Gli `run_*_job` per un Nest ricevono `p_household_id` (obbligatorio). Il lavoro globale gira solo dal job, via `private`. Un istante futuro dà `22023`.
- **Calendario scolastico** (DB-10). Il giorno senza scuola di un figlio ha una sola regola, `private.school_day_off`; ogni espansione degli impegni passa da `private.event_occurrences` e `private.event_occurrence_on`, che saltano quei giorni per `skip_school_days_off`. La fine di `recurrence_until_school_end` la calcola il database e la ricalcola quando cambiano figli, regione o calendari. I due flag vogliono una ripetizione e almeno un figlio tra i partecipanti: togliere l'ultimo figlio li spegne.
- **Correggere un anno scolastico ufficiale** (decisione del coordinatore su #520). Lo si elimina e lo si reinserisce, nella stessa migrazione: è il percorso che ricalcola «Fino a: Fine della scuola». Un `update` diretto di `ends_on` non lo ricalcola.
- **Liste da riusare** (DB-13). Le spunte valgono per un uso solo: il job delle 3:00 di Roma cancella l'uso del giorno prima con le sue spunte e lascia `last_used_on`. Il collegamento a un impegno lo vede solo chi vede l'impegno per intero; lo stesso vale per impegno e giorno di un uso, che non si leggono dalla tabella ma da `list_reusable_list_uses` (la lista e le spunte restano visibili a tutti gli adulti). Lo seguono la divisione di una serie e la copia di «Metti in calendario». Le liste pronte sono nostre: si scrivono solo con una migrazione, senza voci sanitarie.
- **Turni** (DB-12). Chi porta e chi riprende in un giorno ha una sola regola, `private.event_ride_on`: le espansioni (`private.event_occurrences`, `private.event_occurrence_on`) danno già i valori effettivi, quindi calendario, Oggi, riepilogo, promemoria e viaggi li ereditano. Il turno si conta per formula dalle occorrenze della regola (`private.ride_rotation_index`), non dalle righe: togliere una volta non fa scivolare il turno. Una scelta per una volta sola è una riga di `event_exceptions` con `*_from_series` falso; il turno non scrive nulla verso i calendari collegati.
- **Gli aiutanti** (DB-21) non leggono luoghi né gamification.
- **Test.** pgTAP per ogni criterio, con isolamento nei due versi e il caso anonimo. Una regola in due funzioni ha un test di equivalenza. Le modifiche a trigger e funzioni richiedono l'etichetta `suite-completa`.

## Tabelle recenti: chi le vede

| Tabella                                                         | Chi la vede                                     | Chi la scrive                                                                    |
| --------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------- |
| `places`                                                        | adulti con account del Nest                     | adulti del Nest, direttamente sotto RLS                                          |
| `occasions`, `occasion_members`                                 | adulti con account del Nest                     | solo la funzione `save_occasion`                                                 |
| `events.place_id`                                               | come l'impegno                                  | `create_event` e `update_event`, più il permesso di colonna                      |
| `contacts`; `child_teachers` (vista)                            | adulti con account del Nest                     | adulti del Nest, direttamente sotto RLS                                          |
| `today_tiles`, `today_card_dismissals`, `member_join_steps`     | solo il proprio adulto                          | funzioni `set_today_layout`, `dismiss_today_card`, `complete_join_step`; trigger |
| `profiles.today_background`, `profiles.today_background_tint`   | solo il proprio profilo                         | il proprio profilo, con permesso di colonna                                      |
| `events.client_request_id`                                      | solo chi vede l'impegno; il codice non si legge | `create_event`, una volta sola                                                   |
| `todo_thanks`                                                   | chi dà e chi riceve il grazie                   | `give_thanks`, `dismiss_thanks`                                                  |
| `household_tallies`, `household_milestones`                     | adulti del Nest, senza persone                  | solo trigger e job                                                               |
| `challenges`, `challenge_participants`                          | adulti del Nest                                 | funzioni di sfida e job                                                          |
| `challenge_step_requests`                                       | nessuno                                         | `record_challenge_step`                                                          |
| `balance_consents`                                              | adulti del Nest                                 | `answer_balance`, `turn_off_balance`                                             |
| `balance_area_owners`                                           | adulti del Nest, solo se tutti hanno detto sì   | `set_balance_area_owners`, `turn_off_balance`                                    |
| `household_resolutions`, `wellbeing_habits`                     | adulti del Nest                                 | funzioni dedicate; abitudini: gli adulti del Nest                                |
| `private.account_deletion_requests`, `private.consent_evidence` | nessun ruolo delle API                          | server e amministratore del database                                             |
| `public.data_exports`                                           | solo il proprietario                            | `start_data_export`, `finish_data_export`, `fail_data_export`                    |
| `private.account_job_runs`                                      | nessun ruolo delle API                          | job `account-jobs`                                                               |
| `school_calendar_years`, `school_calendar_periods`              | ufficiali: tutti; manuali: il Nest              | manuali: `save_manual_school_year`; ufficiali: amministratore                    |
| `child_school_day_times`, `child_profiles.school_region`        | adulti con account del Nest                     | `save_child_school_week`, `set_child_school_region`                              |
| `school_closures`, `school_closure_members`                     | adulti con account del Nest                     | `save_school_closure`; cancellazione diretta sotto RLS                           |
| `school_rides`, `typical_week_runs`                             | adulti con account del Nest                     | `save_school_rides`, `apply_typical_week`                                        |
| `events.recurrence_until_school_end`, `skip_school_days_off`    | come l'impegno                                  | `create_event`, `update_event`; la fine la calcola il database                   |
| `reusable_list_templates`, `reusable_list_template_items`       | ogni utente con login                           | solo migrazione                                                                  |
| `reusable_lists`, `reusable_list_items`                         | adulti con account del Nest                     | funzioni di DB-13; cancellazione diretta sotto RLS                               |
| `reusable_list_uses`, `reusable_list_checks`                    | adulti con account del Nest                     | funzioni di DB-13 e job delle 3:00                                               |
| `event_reusable_lists`                                          | chi vede l'impegno per intero                   | `set_event_reusable_list`; divisione della serie e «Metti in calendario»         |
| `event_ride_rotations`, `event_ride_rotation_members`           | adulti del Nest che vedono l'impegno per intero | `set_event_ride`; trigger su impegni e membri; divisione della serie             |
