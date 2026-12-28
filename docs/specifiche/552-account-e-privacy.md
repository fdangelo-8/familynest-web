# A19 #552 · Account e privacy: dettagli del requisito

Complemento della issue #552 (analista, 28/12/2026; aggiornato dopo i controlli legali del 28/12: commento 8146391520, C1–C5 e S1–S6; commento 8146615692, D1–D2; e dopo la nota del designer sulla doppia conferma della mail). Nella issue ci sono le regole principali e i CA; qui rotte, testi, varianti, contenuto dell'esportazione e file da toccare. Se issue e file si contraddicono, vale la issue.

**Fonti lette:** `docs/design/telefono/pagine-mancanti-p7/mn1-08`–`mn1-12` (Passo 7), `app-fase-b/cb1-47`–`cb1-52` (Passo 6), `docs/design/computer/il-tuo-impostazioni-notifiche/07` (Passo 11), `docs/mockup/mail/` (06–09), risposte 31, 107, 136, 137, 143, 144, 159, 160 di `decisioni-fable.md`, DB-4 #513 (issue e `513-account-e-privacy.md`), A17 `550-profilo.md`, A18 `551-impostazioni.md`, A20 #553 (parere legale B1–B2, N1–N7, L1–L4), pareri legali di A19 (C1–C5, S1–S6, D1–D2), migrazioni su `origin/main`, codice di oggi: `src/app/(app)/profilo/dati/`, `src/app/(app)/profilo/elimina/`, `src/lib/leave-dialog.ts`, `src/components/impostazioni/LeaveHousehold.tsx`, `src/components/accesso/AccessScreen.tsx`, `src/app/auth/confirm/route.ts`, `supabase/config.toml`.

## §1 Rotte

| Rotta                                            | Tavola                   | Telefono: indietro (ripiego)                        | Computer (da 900 px, alta almeno 600)                                       |
| ------------------------------------------------ | ------------------------ | --------------------------------------------------- | --------------------------------------------------------------------------- |
| `/impostazioni/account`                          | `mn1-08`, computer `07`  | `/impostazioni`                                     | voce «Account e privacy» scelta nell'elenco, contenuto nella colonna        |
| `/impostazioni/account/mail-e-password`          | `mn1-09`                 | `/impostazioni/account`                             | stessa voce scelta; freccia indietro nella barra in alto (come `ricezione`) |
| `/impostazioni/account/consensi`                 | `mn1-10`                 | `/impostazioni/account` (senza Nest: `/onboarding`) | come sopra                                                                  |
| `/impostazioni/account/esporta`                  | `cb1-47`, `cb1-48`       | `/impostazioni/account` (senza Nest: `/onboarding`) | come sopra                                                                  |
| `/impostazioni/account/elimina`                  | `cb1-50` oppure `cb1-52` | `/impostazioni/account` (senza Nest: `/onboarding`) | come sopra                                                                  |
| (nessuna rotta) «Uscire da questa casa?»         | `cb1-49`                 | foglio sopra la pagina                              | finestra al centro (F4)                                                     |
| (nessuna rotta) «Il tuo account sarà eliminato…» | `cb1-51`                 | schermo intero scuro                                | schermo intero scuro, colonna al centro                                     |

- Tutte le rotte sono dentro `(app)` e si aggiungono a `src/lib/app-routes.ts` (righe, titoli, ripieghi) seguendo `/impostazioni/notifiche/*`.
- **Senza Nest (legale C4).** `consensi`, `esporta` ed `elimina` si aprono anche per un adulto con account e consensi ma senza Nest: la guardia che manda a `/onboarding` (`requireNest`) le lascia passare, per elenco esplicito. Senza Nest la pagina è nuda: testata con la freccia verso `/onboarding`, niente barra di navigazione né elenco delle impostazioni. Le altre rotte di A19 restano solo con il Nest.
- `/onboarding` riceve in fondo una riga piccola «Il tuo account», con tre link: «Consensi», «Scarica i tuoi dati» ed «Elimina l'account». Non è disegnata: posizione e forma le decide il designer.
- `ACCOUNT_PAGE` di `src/components/profilo/model.ts` passa a `/impostazioni/account/mail-e-password`.
- Tablet in verticale: la pagina del telefono in una colonna di 640 px (regola di 551).

## §2 Account e privacy (`mn1-08`; computer `07`)

| Sezione        | Riga                                                          | Riga sotto                                                                                                                          | Azione                                                                                                |
| -------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| (senza titolo) | Mail e password                                               | mail dell'account                                                                                                                   | → `mail-e-password`                                                                                   |
| (senza titolo) | Blocco dell'app                                               | —                                                                                                                                   | **nascosta** sul web (arriva con N0–N5; nota di Fable: non c'è sul computer)                          |
| I tuoi dati    | Consensi                                                      | «Che cosa ci hai permesso, e quando»                                                                                                | → `consensi`                                                                                          |
| I tuoi dati    | Scarica i tuoi dati                                           | —                                                                                                                                   | → `esporta`                                                                                           |
| I tuoi dati    | Informativa sulla privacy                                     | «Aggiornata il {2 novembre 2026}» (data con l'anno sempre) da `get_legal_versions()` `privacy`; nessuna versione: niente riga sotto | → `/privacy`                                                                                          |
| I tuoi dati    | Termini d'uso                                                 | —                                                                                                                                   | → `/termini`                                                                                          |
| Uscire         | Esci da questo telefono / Esci da questo computer (da 900 px) | —                                                                                                                                   | conferma di oggi (`SIGN_OUT_TEXT`), poi pulizia dei dati locali con la funzione unica, poi `/accesso` |
| Uscire         | Esci dalla casa                                               | «Il tuo account resta»                                                                                                              | apre il foglio §6                                                                                     |
| Uscire         | Elimina l'account (rosso)                                     | «Per sempre, dopo 14 giorni»                                                                                                        | → `elimina`                                                                                           |

Errore di lettura (mail, versioni, membri): pagina d'errore della sezione con «Riprova», mai righe a metà (LEZIONI).

## §3 Mail e password (`mn1-09`)

**Righe in cima** (etichetta piccola, valore, azione testuale «Cambia» a destra):

| Riga     | Con accesso con mail (identità `email`)                                                                                                        | Solo Apple e/o Google                                                                                      |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Mail     | mail + «Cambia»                                                                                                                                | mail, senza «Cambia» (default, domanda 2)                                                                  |
| Password | «Cambiata il {16 novembre}» (anno solo se diverso da quello di oggi a Roma) da `profiles.password_changed_at`; null: nessun valore; + «Cambia» | «Accedi con Apple» / «Accedi con Google» / «Accedi con Apple e Google» (`signInOf` di A17), senza «Cambia» |

**Foglio «Cambia la password»** (non disegnato: forma del designer, F4 `Sheet` al telefono, finestra al computer):

- «Password attuale» (`autocomplete=current-password`, occhio), «Nuova password» (`autocomplete=new-password`, occhio, sotto «Almeno 8 caratteri»), pulsante «Cambia la password», «Annulla».
- Regole della nuova password come A20: 8–72 caratteri, mai tagliata. Messaggi: vuota «Scegli una password nuova.»; corta «Troppo corta: servono almeno 8 caratteri.»; lunga «La password è troppo lunga: al massimo 72 caratteri.»; attuale vuota «Scrivi la password attuale.»; attuale sbagliata «La password attuale non è giusta.» (fuoco sul campo attuale, svuotato).
- La password attuale si verifica sul server. La verifica **non lascia sessioni nuove** in `auth.sessions` (CA-13): il modo lo sceglie lo sviluppatore con l'agente sicurezza.
- Riuscita: il foglio si chiude, avviso in basso «Password cambiata.», la riga diventa «Cambiata il {oggi}». Le altre sessioni restano (il disegno non dice di chiuderle; la sicurezza può chiederlo, domanda 3).

**Foglio «Cambia la mail»** (non disegnato):

- «Nuova mail» (`autocomplete=email`, `inputmode=email`), «Password attuale», pulsante «Mandami il link», «Annulla».
- Errori: vuota «Scrivi la nuova mail.»; forma non valida «Questa mail non sembra giusta.»; uguale a quella di oggi (senza maiuscole e spazi) «È già la tua mail.»; password attuale come sopra; troppe richieste (429) «Hai chiesto troppe mail di fila. Riprova tra un minuto.».
- Riuscita (anche se la mail appartiene già a un altro account: risposta neutra, come A20): il foglio si chiude, avviso «Controlla la posta: ti abbiamo mandato un link al vecchio e al nuovo indirizzo. La mail cambia quando li apri tutti e due.» (decisione del coordinatore del 28/12 dopo la nota del designer, modificabile da Francesco). La riga Mail mostra ancora quella vecchia (nota in fondo alla pagina).
- **Doppia conferma:** la mail cambia solo dopo che sono stati aperti tutti e due i link, quello mandato al vecchio indirizzo e quello mandato al nuovo (`double_confirm_changes = true`, §10).
- Cambio vero: `supabase.auth.updateUser({ email })`; i link tornano su `/auth/confirm` con `type=email_change`, che oggi non è accettato (richiesta condivisa).
  - Dopo il primo link: `/impostazioni/account/mail-e-password` con l'avviso «Manca un passo: apri anche il link che ti abbiamo mandato all'altro indirizzo.» (default, testo da far confermare al designer).
  - Dopo il secondo: stessa pagina con l'avviso «Mail cambiata.».
- Mail che partono: quelle di Supabase Auth. I modelli 08 e 09 di `docs/mockup/mail/` vanno adattati nella richiesta-db: il link va a tutti e due gli indirizzi, e tutte e due le mail dicono che il cambio vale solo dopo che sono stati aperti tutti e due (domanda 1).

**Altri modi per entrare:** una riga per Apple e una per Google, in quest'ordine (icona, nome, riga sotto).

- Identità presente: riga sotto «Collegato», spunta a destra; nessuna azione (il disegno non ha «Scollega»).
- Assente: «Non collegato» e pillola «Collega» (forma 1) → `supabase.auth.linkIdentity({ provider, options: { redirectTo } })` con ritorno su `/auth/callback` e poi su questa pagina. Serve `enable_manual_linking` (richiesta-db). Errore di ritorno: avviso in cima «Non siamo riusciti a collegare {Google}. Riprova.».
- Se il collegamento non è attivo nel progetto, la pillola non si mostra (default, domanda 4).

**Dove sei entrato:** `list_my_sessions()`, una riga per sessione, nell'ordine dato dalla funzione (la corrente prima).

| `device_kind` | Corrente             | Altre                     | Icona    |
| ------------- | -------------------- | ------------------------- | -------- |
| `phone`       | «Questo telefono»    | «Un telefono»             | telefono |
| `tablet`      | «Questo tablet»      | «Un tablet»               | telefono |
| `computer`    | «Questo computer»    | «Un computer, da browser» | schermo  |
| `unknown`     | «Questo apparecchio» | «Un apparecchio»          | schermo  |

- Riga sotto: corrente «Adesso»; altre, dal `last_active_at` a Roma: oggi «Oggi», ieri «Ieri», altrimenti «Lunedì 16 novembre» (anno solo se diverso). Testi delle righe non disegnate: default, li conferma il designer.
- «Esci da tutti gli altri apparecchi» (link sottolineato) c'è solo con almeno un'altra sessione. Tocco: `end_my_other_sessions()`, senza finestra di conferma (il disegno non ne ha), poi l'elenco si rilegge e resta la sola corrente; avviso «Sei uscito dagli altri apparecchi.». Errore: avviso «Non siamo riusciti a farti uscire dagli altri apparecchi. Riprova.» e l'elenco non cambia.
- Limite noto (DB-4): chi viene fatto uscire resta dentro fino alla scadenza del token (circa 1 ora). Non si scrive nella pagina.
- Mai IP, `user_agent` o `session_id` nel DOM; il `session_id` può passare solo tra server e database.

Nota in fondo (testo di `mn1-09` allineato alla doppia conferma, decisione del coordinatore del 28/12): «Se cambi la mail ti mandiamo un link al vecchio e al nuovo indirizzo: la mail cambia quando li apri tutti e due, fino ad allora vale quella vecchia.» Senza accesso con mail la nota non c'è.

## §4 Consensi (`mn1-10`)

Lettura: `get_my_consents()` (5 righe). Sotto il titolo: «Che cosa ci hai permesso. Puoi cambiare idea quando vuoi: vale da subito.» Si apre anche senza Nest (§1).

**Servono per usare l'app** (spunta a sinistra, niente interruttore):

- «Termini d'uso e informativa», sotto «Accettati il {16 novembre 2026}» (con l'anno) da `decided_at` di `terms_and_privacy`; `decided_at` null: niente riga sotto.
- «Dati della casa per far funzionare l'app», sotto «Calendario, liste, profili». Riga fissa: è il contratto, non un consenso; non c'è in `consent_kind`.
- `adult` non si mostra (non è nel disegno).

**Li scegli tu** (interruttori, `role="switch"`, spenti se mai decisi):

| Riga                     | Riga sotto                                                            | `consent_kind`        | Quando si vede                                                                                                             |
| ------------------------ | --------------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Domande a Nest           | «Per rispondere mandiamo la domanda a un servizio esterno, in Europa» | `assistant_questions` | solo se esiste la rotta di «Chiedi a …» (B15 #386); oggi nascosta (domanda 5). Il nome viene dal componente unico del nome |
| Novità dell'app per mail | «Al massimo una al mese»                                              | `product_news_email`  | sempre (legale L3)                                                                                                         |
| Aiutaci a migliorare     | «Numeri d'uso senza nomi né contenuti»                                | `usage_analytics`     | sempre (risposta 143)                                                                                                      |

- Tocco: l'interruttore cambia subito, poi `set_consent(kind, granted, 'settings')`. Errore: torna com'era e avviso «Non siamo riusciti a salvare la scelta. Riprova.». Un secondo tocco durante il salvataggio non parte (interruttore occupato).
- Nota in fondo, solo se nel Nest ci sono figli (legale S5, al posto del testo del disegno): «I profili di {Sofia e Tommaso} li gestiscono gli adulti della casa. I figli non hanno un account e queste scelte non li riguardano.» (nomi con `joinNames`, ordine di inserimento). La frase «Testi da far rivedere a chi segue la parte legale.» è una nota di Fable, **non** va nell'app.
- I testi li rivede l'agente legale (risposta 143; parere A20 N7: se cambia il testo di una scelta, annotarlo con la data in `docs/legale/`).

## §5 Esporta i miei dati (`cb1-47`, `cb1-48`)

**Stato iniziale** (nessun export, oppure ultimo `ready` scaduto: `get_my_data_export()` senza righe):

- Sotto il titolo, testo del disegno: «Una copia di quello che hai scritto tu e di quello che ti riguarda, in file che si aprono con qualsiasi computer.» Con l'elenco qui sotto la frase è vera: ci sono le cose scritte da te e quelle in cui ci sei. Quello che resta fuori lo dice la riga con la croce.
- «Che cosa c'è dentro»: quattro righe con la spunta e una con la croce. È uno scostamento voluto dal disegno, che ne ha tre più una (legale C1: le righe devono descrivere il contenuto vero):
  1. spunta «Il tuo profilo, le tue impostazioni e i consensi»
  2. spunta «Gli impegni che hai creato o in cui ci sei, anche quelli privati»
  3. spunta «Quello che hai aggiunto tu: cose da fare, spesa, scadenze, documenti, spese, contatti, occasioni, abitudini, proposte e voti»
  4. spunta «Le cose della casa che vedi anche tu: cose che si ripetono, liste, luoghi, animali e profili dei figli»
  5. croce «Non ci sono gli impegni privati degli altri, né i file dei documenti»
- Senza Nest: solo le righe 1 e 5.
- «Dove arriva»: vedi domanda 6 (al lancio non parte nessuna mail). «Formato»: «Un file .zip con fogli .csv e un calendario .ics».
- Pulsante fisso in basso «Prepara l'esportazione»; sotto «Il link per scaricarla vale 24 ore e funziona solo con il tuo account.».

**Stati (`cb1-48`), uno alla volta al posto delle sezioni «Che cosa c'è dentro» e seguenti** (default: il titolo e la frase sotto restano):

| Stato (`data_export_status`) | Riquadro                                                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `preparing`                  | icona che gira (ferma con movimento ridotto) e «Stiamo preparando la tua copia. Puoi chiudere questa pagina: ti avvisiamo quando è pronta.» |
| `ready`, non scaduto         | «La tua copia è pronta», «Preparata {oggi} alle {15:58} · {1,2 MB} · vale fino a {domani} alle {15:58}», pulsante «Scarica»                 |
| `failed`                     | avviso rosso «Non siamo riusciti a preparare la copia. Non è andato perso niente: riprova tra qualche minuto.» con «Riprova»                |

- Giorni: «oggi», «domani», «ieri», altrimenti «il 19 novembre». Peso: sotto 1 MiB «{n} KB» (intero, almeno 1), altrimenti «{1,2} MB» (una cifra decimale, virgola; 1 MB = 1 048 576 byte).
- «Prepara l'esportazione» e «Riprova»: POST a una rotta del server (sostituisce `POST /profilo/dati`) che chiama `start_data_export()`, prepara il file **con la sessione dell'utente**, lo carica in `data-exports/<user_id>/<export_id>.zip`, poi `finish_data_export(id, size)`; su qualunque errore `fail_data_export(id)`. Mentre la pagina è aperta e lo stato è `preparing`, la pagina rilegge `get_my_data_export()` ogni 5 secondi.
- Sesta richiesta del giorno (54000): avviso «Oggi hai già chiesto 5 copie. Riprova domani.», lo stato non cambia.
- «Scarica»: link firmato di Storage creato con la sessione dell'utente, valido al massimo 60 secondi, nome del file `{BRAND.slug}-i-tuoi-dati-{AAAA-MM-GG}.zip`. Mai la mail o il nome nel percorso o nell'indirizzo.
- A file pronto il database crea `data_export_ready` (solo se c'è un Nest): la notifica porta a questa pagina (testo §8).

**Contenuto dello .zip (legale C1).** L'elenco parte dalle tabelle su `main`, non dal JSON di `build.ts` di oggi.

Formato:

- tutto in UTF-8 con BOM, separatore `;`;
- date e ore a Roma, `AAAA-MM-GG HH:MM`;
- intestazioni in italiano;
- al posto degli id, i nomi delle persone del Nest;
- un file vuoto (solo l'intestazione) quando una sezione non ha righe.

«me» è la riga di chi esporta in `household_members`. Si legge con la sessione dell'utente: le regole RLS restano in vigore e i titoli mascherati («Occupato» degli altri) non si leggono mai.

File, tabelle e filtro:

- `LEGGIMI.txt` (S1): elenco dei file con una riga di spiegazione, significato delle colonne, fuso `Europe/Rome`, data e ora della copia.
- `profilo.csv`: `auth.users` (mail, modi di accesso), `profiles`, la propria riga di `household_members` (nome, colore, ruolo, ingresso), le proprie righe di `notification_preferences`, `pinned_spaces`, `space_interests`.
- `consensi.csv`: le 5 righe di `get_my_consents()`.
- `impegni.csv` e `impegni.ics`: `events` (con `event_exceptions` ed `event_members`) con `author_member_id = me` **oppure** con una riga in `event_members` con `member_id = me`, compresi i propri privati e «Occupato». `.ics`: RFC 5545, `TZID=Europe/Rome`, ripetizioni come `RRULE`.
- `da-fare.csv`: `todos` con `created_by_member_id = me`.
- `spesa.csv`: `shopping_items` con `added_by_member_id = me`.
- `scadenze.csv`: `deadlines` con `created_by_member_id = me`.
- `documenti.csv`: `documents` con `created_by_member_id = me`; solo titolo, argomento, data, pagine e peso, **mai i file** (domanda 12).
- `spese.csv`: `expenses` con `created_by_member_id = me` o `paid_by_member_id = me`; `expense_settlements` con `created_by_member_id = me`.
- `contatti.csv`: `contacts` con `created_by_member_id = me`.
- `occasioni.csv`: `occasions` (con `occasion_members`) con `created_by_member_id = me`.
- `abitudini.csv`: `wellbeing_habits` con `created_by_member_id = me`.
- `liste-desideri.csv`: `wishlist_items` con `added_by_member_id = me`.
- `calendari-collegati.csv`: `calendar_accounts` ed `external_calendars` con `member_id = me`: servizio, mail del servizio, stato, nomi dei calendari; **mai** `credentials_ciphertext`.
- `proposte.csv`, `voti.csv`, `anteprime.csv`: `feature_proposals` (`author_user_id = me`), `feature_proposal_votes` (`user_id = me`), `preview_feedback` (`member_id = me`). Oggi l'app non le legge direttamente: serve la RPC nuova `get_my_export_extras()` (§10).
- `cose-che-si-ripetono.csv`: `recurring_todos` (con `recurring_todo_members`), che non ha autore: quelle con `for_member_id = me` o con me nei turni.
- `liste.csv`: `reusable_lists` e `reusable_list_items`, senza autore: tutte le liste del Nest (le vede già).
- `luoghi.csv`: `places`, senza autore: tutti i luoghi del Nest, solo nome, categoria e tempo di viaggio (`travel_minutes`, `travel_mode`); **mai l'indirizzo** (`address`, legale D2).
- `animali.csv`: `pet_profiles` con il nome da `household_members`, senza autore: tutti gli animali del Nest; nome del veterinario e clinica sì, **mai il telefono del veterinario** (`vet_phone`, legale D1).
- `figli.csv` (S2, decisione del coordinatore modificabile da Francesco): `household_members` dei figli, `child_profiles`, `child_school_day_times`, `child_teachers`: nome, **anno** di nascita, scuola, classe, orari, taglie, nome e materia della maestra; **mai il telefono della maestra**.

Altre regole:

- **Senza Nest (C4):** solo `LEGGIMI.txt`, `profilo.csv` (senza le righe del Nest) e `consensi.csv`. Oggi `build.ts` restituisce `null` senza Nest: va cambiato.
- **Fuori dalla copia, di proposito:** file dei documenti e foto (`documents` in Storage, `pet_photos`, `wishlist_item_photos`); dati degli aiutanti (`household_helpers`, `helper_responses`), che sono di terzi; notifiche; grazie, sfide e conteggi della gamification; righe tecniche (sessioni, `push_subscriptions`, code di sincronizzazione). Una tabella nuova con un autore va aggiunta qui quando nasce (nota per il revisore).
- Lo .zip si scrive senza pacchetti nuovi (domanda 7).

## §6 Esci dalla casa (`cb1-49`)

Foglio con X a sinistra, titolo «Uscire da questa casa?» (risposta 136: «casa», non il nome), sotto «Il tuo account resta. Ecco che cosa succede al resto.», quattro righe con icona:

1. «Non vedi più calendario, spesa e cose da fare»
2. «I tuoi impegni privati si cancellano» (legale C2, al posto di «vengono via con te»)
3. «Quello che avevi condiviso resta agli altri, senza il tuo nome» (legale S6), sotto «Le cose da fare con il tuo nome diventano «di chi capita»»
4. «Per rientrare ti serve un nuovo invito»

Sotto le righe, il link «Prima scarica i tuoi dati» → `esporta` (legale C2). Piede: «Resta» (testo, chiude) a sinistra, «Esci» (rosso pieno) a destra.

- «Esci»: azione di oggi `leaveHousehold()` (si cancella la propria riga in `household_members`; il database fa il resto: privati cancellati, assegnazioni a null, erede amministratore). Poi `router.replace("/onboarding")` come oggi.
- Errore: avviso dentro il foglio con i testi di oggi di `getLeaveDialogCopy` (rete / server); si resta nel Nest.
- **Ultimo adulto con account** (`get_account_deletion_outcome().deletes_household`; legale C2): stesso foglio e stesso titolo. Al posto delle quattro righe il testo: «La casa si cancella subito e per sempre, con i profili di {Sofia e Tommaso}. Non si può annullare.»; senza figli: «La casa si cancella subito e per sempre. Non si può annullare.». Poi lo stesso link «Prima scarica i tuoi dati» e il pulsante «Esci e cancella la casa» (testo di oggi). Non ci sono i 14 giorni: la casa sparisce all'uscita.
- **Unico amministratore con altri adulti con account (non in coppia):** regola di oggi: la riga è spenta (`aria-disabled`) e sotto c'è `LEAVE_BLOCKED_NOTE` (domanda 8).
- Il blocco temporaneo «Esci dalla casa» di `/impostazioni` (A18) si toglie; `getLeaveDialogCopy` si aggiorna con questi testi.

## §7 Elimina l'account (`cb1-50`, `cb1-51`, `cb1-52`)

Lettura all'apertura: `get_account_deletion_outcome()` e membri del Nest (`readOutlook` di oggi, da allargare con i figli). Se la funzione non dà righe, la persona è senza Nest (caso C).

**Caso A · la casa resta** (`deletes_household = false`), `cb1-50`:

- Titolo «Elimina l'account», sotto «È per sempre. Prima guarda che cosa sparisce e che cosa resta.»
- Righe (icona tra parentesi): (cestino) «Il tuo profilo, la mail e l'accesso»; (cestino) «I tuoi impegni privati e i calendari che avevi collegato»; (casa) «La casa resta a {nomi}» con sotto «Con gli impegni condivisi, la spesa e i profili di {figli}» (senza figli: «Con gli impegni condivisi e la spesa»); (persona) «Nelle cose che avevi fatto resta «un ex componente»», sotto «Senza il tuo nome».
- `{nomi}`: gli altri adulti con account, in ordine di ingresso, con `joinNames`.
- Riquadro: «Hai 14 giorni per ripensarci. Fino a {mercoledì 2 dicembre} ti basta rientrare per annullare tutto.» Data = giorno di oggi a Roma + 14, giorno della settimana minuscolo, anno solo se diverso.
- Riga piccola, sotto il riquadro (legale S3): «Teniamo per 5 anni solo la prova dei consensi che ci avevi dato, senza il tuo nome e senza la mail in chiaro.», con il link «Informativa sulla privacy» → `/privacy`. Mai la parola «anonima».
- Campo con etichetta «Per confermare scrivi ELIMINA»; link «Prima esporta i miei dati» → `esporta`.
- Pulsante rosso fisso in basso «Elimina il mio account», spento finché il campo, senza spazi ai lati e senza distinguere maiuscole, non è «ELIMINA».

**Caso B · unico adulto con account** (`deletes_household = true`), prima `cb1-52`:

- Titolo «Prima scegli che cosa fare della casa», sotto «Sei l'unico adulto. Se elimini l'account adesso, spariscono anche i profili di {figli}.» (senza figli: «Sei l'unico adulto. Se elimini l'account adesso, sparisce anche la casa.», default).
- Due schede di scelta (`radiogroup`), scelta all'apertura la prima: «Invita un altro adulto» / «Quando entra, la casa passa a lui e tu puoi andare.»; «Elimina anche la casa» / «Calendario, liste e profili dei figli, per sempre.». Sotto: «Una casa non può restare senza adulti: i profili dei figli li gestisce sempre un adulto.»
- Pulsante in basso: con la prima scelta «Invita un altro adulto» → `/nest` (il modulo d'invito di A13 è lì); con la seconda «Continua» → la stessa pagina nel caso A con queste differenze (default, domanda 9): la riga della casa diventa (cestino) «Con il tuo account spariscono anche la casa e i profili dei figli.» (frase approvata della mail 06) e la riga «un ex componente» non c'è. Indietro dal caso A torna alla scelta.

**Caso C · senza Nest** (legale C4; nessuna riga da `get_account_deletion_outcome()`):

- Come il caso A, ma con le sole righe «Il tuo profilo, la mail e l'accesso» e il riquadro dei 14 giorni, poi la riga S3, il campo e il link alla copia.
- Conferma con `request_account_deletion(false)`. La funzione su `main` lo accetta senza Nest: nessuna richiesta-db.

**Conferma:** POST alla rotta di oggi `/profilo/elimina` (o una nuova nella cartella di A19) che chiama `request_account_deletion(p_expect_household_deletion)` al posto di `delete_own_account`. Stesse protezioni di oggi (solo POST, 403 da altri siti, nessun dato nei log). Riuscita: cookie di sessione, aspetto, persona e telefono condiviso cancellati; dati locali cancellati con la funzione unica; si mostra `cb1-51`.

- FN003 (la situazione è cambiata): 409 con la situazione nuova; la pagina si ridisegna nel caso giusto con l'avviso «Nel frattempo in casa è cambiato qualcosa: controlla di nuovo prima di confermare.» e il campo svuotato. Nessuna richiesta registrata.
- Errore di rete o server: avviso sopra il pulsante con i testi di oggi di `getLeaveDialogCopy` per l'eliminazione (rete / server); nessuna richiesta registrata, si resta dentro.

**Dopo la richiesta** (`cb1-51`): schermo scuro come l'accesso, marchio dal componente unico, nessuna barra.

- Titolo «Il tuo account sarà eliminato {mercoledì 2 dicembre}» (`delete_on` restituito dal database).
- Testo: «Sei uscito da questo telefono.» (da 900 px «computer»), più, solo se un erede è appena diventato amministratore: «{Laura} ha ricevuto un avviso: da adesso la casa la organizza {Laura}.» (default neutro rispetto al genere, domanda 10).
- Secondo paragrafo: «Fino al {2 dicembre}, se rientri, l'eliminazione si annulla e ritrovi tutto. Dopo, i tuoi dati vengono cancellati e non si possono più recuperare.»
- «Ho cambiato idea: annulla» → `/accesso` (rientrando, il trigger di DB-4 annulla la richiesta); «Chiudi» → `/accesso`. Lo schermo vive solo nella pagina: un ricaricamento porta a `/accesso`. Niente nome o data nell'indirizzo.
- **`/accesso` non dice più «Il tuo account è stato eliminato.»** (legale C5). Oggi `?account=eliminato` mostra quell'avviso (`AccessScreen.tsx`, riga 586 nel checkout locale e 592 su `main`; `src/app/(pubblico)/accesso/page.tsx`; `AFTER_DELETION` in `DangerZone.tsx`). Si tolgono l'avviso, il parametro e la costante, perché con i 14 giorni l'account non è ancora eliminato.

**Rientro durante i 14 giorni (legale C3).**

- Al primo ingresso dopo che il trigger ha annullato la richiesta compare un avviso in basso (`ArrivalToast`) sulla prima pagina: «Hai annullato l'eliminazione del tuo account. Se vuoi ancora eliminarlo, vai in Account e privacy.».
- «Account e privacy» è un link a `/impostazioni/account/elimina`.
- L'avviso compare una volta sola, anche se l'ingresso porta a `/onboarding`.
- Il segno lo lascia il database (richiesta-db): la pagina lo legge e lo consuma con una chiamata sola. Mai nell'indirizzo o in un cookie leggibile.

## §8 Notifiche nuove (testi di default, li conferma il designer)

| `notification_kind`     | Testo                                                                               | Tocco                           |
| ----------------------- | ----------------------------------------------------------------------------------- | ------------------------------- |
| `household_handed_over` | «**{Marco}** ha chiesto di eliminare l'account: da adesso la casa la organizzi tu.» | `/impostazioni`                 |
| `data_export_ready`     | «La copia dei tuoi dati è pronta: puoi scaricarla fino a {domani} alle {15:58}.»    | `/impostazioni/account/esporta` |

`actor_member_id` null (attore già eliminato): «Un ex componente».

## §9 File da toccare fuori dalla cartella di A19

- `src/lib/app-routes.ts` e la guardia del Nest (`requireNest`, `src/lib/auth/require-user.ts`): cinque rotte nuove (§1); `consensi`, `esporta` ed `elimina` passano senza Nest.
- `src/app/onboarding/`: riga «Il tuo account» con i tre link (§1).
- `src/app/auth/confirm/route.ts`: accetta `type=email_change`, poi `mail-e-password` con l'avviso giusto (primo link: «Manca un passo…»; secondo: «Mail cambiata.»).
- `src/app/auth/callback/route.ts`: ritorno di `linkIdentity` verso `mail-e-password`, con errore.
- `src/components/accesso/AccessScreen.tsx` e `src/app/(pubblico)/accesso/page.tsx`: via l'avviso «Il tuo account è stato eliminato.» e `?account=eliminato` (C5).
- `src/components/ui/RootDocument/ArrivalToast.tsx` o equivalente: avviso del rientro (C3).
- `src/components/profilo/model.ts`, `ProfileView` e `DangerZone`: `ACCOUNT_PAGE`; «Esporta i miei dati» ed «Elimina l'account» diventano link; via `AFTER_DELETION`.
- `src/components/impostazioni/*`, `src/app/(app)/impostazioni/page.tsx`, `src/lib/leave-dialog.ts`: riga «Account e privacy»; via il blocco «Esci dalla casa»; testi di §6; «Esporta i miei dati» in Privacy diventa link.
- `src/components/notifiche/model.ts`, `src/lib/notifications.ts`: i due tipi di §8.
- `src/lib/` (nuovi): scrittura di .zip, .csv e .ics; etichetta «un ex componente» per autore null.
- `src/lib/i18n/messages/it.ts`: tutti i testi.

Test di oggi da aggiornare: `tests/e2e/profilo-dati.spec.ts`, `tests/e2e/profilo-esci-elimina.spec.ts`, spec delle impostazioni con «Esci dalla casa», spec dell'accesso con `?account=eliminato`, riferimenti visivi di `/profilo`, `/impostazioni` e `/onboarding`.

«Un ex componente» oggi non compare in nessuna pagina: dove una pagina mostra l'autore di una cosa (per esempio `src/components/oggi/read.ts`, `impegni/occurrence.ts`, `casa-spesa/useShoppingList.ts`, `lista-desideri/useIdea.ts`), con autore null deve dire «un ex componente» e non lasciare vuoto (domanda 11).

## §10 Richieste al database (per l'architetto dati)

1. **Configurazione Auth** (`supabase/config.toml`, valori uguali nel pannello a cura di Francesco): `enable_manual_linking = true`; `double_confirm_changes = true` (doppia conferma: decisione del coordinatore del 28/12, modificabile da Francesco); modello `email_change` dai testi 08 e 09, adattati perché il link arriva a tutti e due gli indirizzi e il cambio vale solo quando sono stati aperti tutti e due; facoltativo `email_changed` al vecchio indirizzo a cambio fatto (testo 09 senza «blocca»).
2. **`get_my_export_extras()`** (C1): `security definer`, solo `authenticated`, una sola chiamata, solo righe del chiamante: proposte con `author_user_id` = chiamante (titolo, testo, stato, date); voti con `user_id` = chiamante (titolo della proposta e data); risposte in `preview_feedback` del proprio membro (funzione, risposta, data). Niente nomi o voti di altri. Test di isolamento in tutti e due i versi.
3. **Segno del rientro** (C3): quando il trigger su `auth.sessions` annulla una richiesta di eliminazione, scrive un segno (per esempio `private.account_deletion_cancellations(user_id, cancelled_at)`); `take_my_account_deletion_cancelled()` (solo `authenticated`, solo POST) restituisce `true` una volta sola e cancella il segno. Il segno sparisce con l'account e comunque dopo 30 giorni (job). Non lo scrive `cancel_account_deletion()`.
4. **Sincronizzazione sospesa durante i 14 giorni** (legale S4, richiesta a parte): finché c'è una riga in `account_deletion_requests`, i calendari collegati della persona non si leggono né si scrivono. Al rientro (richiesta annullata) ripartono.

## §11 Dati di prova per i test

Nucleo A: Marco (amministratore, mail e password, password cambiata il 16 novembre 2026), Laura (adulta con account), Sofia e Tommaso; nucleo B: un adulto solo, con un figlio; un adulto con account e consensi ma senza Nest. Oggi fissato a mercoledì 18 novembre 2026 con `page.clock` (LEZIONI: date calcolate, mai «oggi» reale). Sessioni in più create dal test con l'utente stesso (accesso da un secondo contesto del browser). Per CA-46: una riga di Marco in ogni file dell'elenco del §5, un impegno di Laura con Marco in `event_members` e uno senza. Per CA-47: un animale con `vet_phone` e un luogo con `address` compilati.
