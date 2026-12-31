# Avvisi dei lavori automatici dell'account

Procedura operativa dell'agente `infrastruttura` (#660). Descrive il controllo dei lavori dell'account (#657, #659), chi riceve l'avviso e cosa fare quando arriva.

**Stato:** attivo. Il controllo è fatto di tre pezzi: il database (#663), la rotta del server `POST /api/account-jobs-health` e il workflow `.github/workflows/account-jobs-health.yml`. Per funzionare servono il segreto e l'indirizzo impostati da Francesco (in fondo, «Configurazione e prova»): senza, ogni giro finisce rosso e nessuno sa se i lavori girano.

## Cosa si controlla

Il lavoro orario `account-jobs` di `pg_cron` (minuto 7 di ogni ora) esegue `private.run_scheduled_account_jobs()`: eliminazioni dopo i 14 giorni, pulizia delle esportazioni, cancellazione delle mail dell'ultimo messaggio dopo 72 ore, cancellazione delle prove dopo 5 anni. La funzione restituisce il numero di errori, ma `pg_cron` registra sempre «succeeded»: senza un controllo gli errori restano invisibili.

Il controllo guarda tre cose:

| Controllo           | Quando scatta l'avviso                               | Perché conta                                                                                                      |
| ------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Chiave della prova  | `public.has_consent_evidence_key()` risponde `false` | Ogni account eliminato senza chiave resta senza prova dei consensi, per sempre                                    |
| Errori dei lavori   | Errori sopra 0 in 3 giri di fila (3 ore)             | Un account che fallisce sempre non viene mai eliminato; con 200 fallimenti fissi si fermano anche tutti gli altri |
| Lavoro che non gira | Nessun giro registrato nelle ultime 2 ore            | `pg_cron` fermo o database in pausa: non si elimina niente                                                        |

Un errore singolo non fa scattare l'avviso: il giro dopo riprova da solo.

## Come funziona

1. Alla fine di ogni giro, il database scrive nella tabella privata `private.account_job_runs` quando ha girato, quanti errori ha avuto e se la chiave c'era. Le righe oltre 30 giorni le cancella il giro stesso. Fatto (#663).
2. La funzione `public.get_account_jobs_health()` riassume la tabella in tre risposte sì o no (`key_present`, `repeated_errors`, `not_running`), una per controllo. Le soglie stanno solo lì. La può chiamare solo la chiave amministrativa. Fatto (#663).
3. Una rotta del server su Vercel, protetta da un segreto dedicato, chiama quella funzione con la chiave amministrativa e risponde «tutto bene» (200) o «qualcosa non va» (503), con il nome del controllo fallito.
4. Un workflow di GitHub Actions chiama la rotta ogni ora, al minuto 37 (mezz'ora dopo il giro), aspettando al massimo 30 secondi. Se la risposta non è 200, riprova una volta dopo 60 secondi: conta il secondo esito. Se anche quello non è 200, il giro fallisce e apre la issue «Allarme: lavori automatici dell'account» con etichetta `allarme`. Se è già aperta non ne apre un'altra e non scrive commenti.

Il workflow non chiude la issue quando il problema si risolve: la chiude il coordinatore dopo aver verificato.

Con la manutenzione accesa la rotta risponde 503 e parte l'avviso «La rotta non risponde»: si chiude a mano.

Il controllo fa anche da controllo esterno che l'app risponda: se Vercel o Supabase sono giù, l'avviso arriva lo stesso.

## Chi riceve l'avviso

- **Francesco:** notifica di GitHub per la issue `allarme` (mail e app di GitHub sul telefono). Deve seguire il repository (pulsante **Watch** in alto nella pagina del repository, scelta **All Activity** oppure **Custom › Issues**).
- **Coordinatore:** al giro successivo (ogni 2-3 ore) vede la issue `allarme` e la assegna.

La issue `allarme` è pubblica: contiene solo i controlli falliti, l'ora in Italia, il link al giro e il rimando a questo file. Mai indirizzi email, id, nomi, messaggi d'errore del database o intestazioni. Lo stesso vale per il registro del giro, che riporta lo stato HTTP e i nomi dei controlli.

## Cosa fare quando arriva l'avviso

### «Chiave della prova»

1. Francesco: nel pannello di Supabase, **SQL Editor**, esegui `select public.has_consent_evidence_key();`.
2. Se risponde `false`, ricrea il segreto `consent_evidence_hmac_key` nel Vault con il valore attivo conservato nel gestore di password. I passi sono in `chiave-prova-consensi.md` («Dopo un ripristino del database»).
3. Esegui di nuovo la query: deve rispondere `true`.
4. Scrivi al coordinatore da quando mancava la chiave (l'ora della issue): gli account eliminati in quel periodo non hanno la prova, e lo deve sapere l'agente `legale-privacy`.

### «Errori dei lavori»

1. Francesco: nel pannello di Supabase, **Logs › Postgres**, cerca `account job`. Ogni riga dice solo quale passo è fallito e il codice d'errore (SQLSTATE), mai dati personali.
2. Scrivi al coordinatore il passo e il codice. Il coordinatore apre una issue `richiesta-db` per l'`architetto-dati`, senza copiare i log.
3. Finché non è corretto, le eliminazioni di quell'account restano in attesa: la richiesta non si perde e il giro dopo riprova.

### «Lavoro che non gira»

1. Controlla la pagina di stato di Supabase e se il progetto è in pausa (pannello, pagina del progetto). Un progetto in pausa si riattiva con **Restore project**.
2. Se il progetto è attivo, nel pannello **Integrations › Cron** controlla che il lavoro `account-jobs` esista e sia attivo. Se manca, il coordinatore apre una issue `richiesta-db`.

### «Il database non risponde»

La rotta risponde, ma non riesce a leggere i tre controlli. Controlla la pagina di stato di Supabase e se il progetto è in pausa. Se è tutto a posto, il coordinatore guarda gli errori del progetto su Vercel.

### La rotta non risponde

Controlla le pagine di stato di Vercel e Supabase. Se sono verdi, il coordinatore guarda gli errori del progetto su Vercel. Se un fornitore è giù, si aspetta: i lavori riprendono da soli al primo giro utile.

Se lo stato nella issue è 401, prima di rifare i passi 3 e 4 di «Configurazione e prova» apri il link al giro e controlla che non sia un giro manuale con `url` compilato (nel registro, `TEST_URL` non è vuoto): in quel caso il segreto vero non viene inviato, il 401 è atteso e la issue è di prova. Altrimenti il segreto di GitHub è diverso da quello di Vercel: rifai i passi 3 e 4.

Se lo stato è 503, il segreto su Vercel può anche mancare, essere più corto di 32 caratteri o non essere ancora attivo perché manca il **Redeploy**: controlla il passo 3.

### Giro rosso senza issue: «Configurazione del monitoraggio mancante»

Manca il segreto o la variabile su GitHub (il registro del giro dice quale). GitHub manda la mail del giro fallito. Si sistema con i passi 4 e 5 qui sotto.

## Pezzi del controllo

| Pezzo                                                                                                     | Chi            | Dove                                                                 | Stato       |
| --------------------------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------------------- | ----------- |
| Tabella dei giri (pulizia oltre 30 giorni) e funzione `public.get_account_jobs_health()`                  | Architetto     | `supabase/migrations/`, con test pgTAP                               | Fatto, #663 |
| Rotta del server protetta che chiama `get_account_jobs_health()`, lettura del segreto in `src/lib/env.ts` | `sviluppatore` | `src/app/api/account-jobs-health/`, `src/lib/`                       | Fatto, #660 |
| Workflow orario ed etichetta `allarme` (la crea il workflow se manca)                                     | coordinatore   | `.github/workflows/account-jobs-health.yml`                          | Fatto, #660 |
| Segreto e indirizzo del monitoraggio su Vercel e su GitHub; Watch del repository                          | Francesco      | pannelli di Vercel e GitHub, passi in «Configurazione e prova» sotto | Da fare     |

## Configurazione e prova

Il valore del segreto non va scritto da nessuna parte, tranne nei due pannelli e nel gestore di password.

| Nome                         | Dove                                        | Valore                                                        |
| ---------------------------- | ------------------------------------------- | ------------------------------------------------------------- |
| `ACCOUNT_JOBS_HEALTH_SECRET` | Vercel (solo Production, **Sensitive**)     | password casuale di 64 caratteri, solo lettere e numeri       |
| `ACCOUNT_JOBS_HEALTH_SECRET` | GitHub, **Secrets and variables › Actions** | lo stesso valore                                              |
| `ACCOUNT_JOBS_HEALTH_URL`    | GitHub, stessa pagina, scheda **Variables** | indirizzo di produzione seguito da `/api/account-jobs-health` |

1. Unione della rotta. Fino al passo 3 risponde 503 vuoto: è normale.
2. Nel gestore di password crea il segreto e salvalo come «FamilyNest – segreto del monitoraggio».
3. Vercel: **Settings › Environment Variables › Add**, poi **Deployments** → ultimo di produzione → **⋯ › Redeploy**.
4. GitHub: **Settings › Secrets and variables › Actions › Secrets › New repository secret**.
5. Stessa pagina, **Variables › New repository variable**. Al cambio di dominio va aggiornata (#413).
6. Unione del workflow.
7. **Actions** → «account-jobs-health» → **Run workflow**: il giro deve diventare verde. Scrivi al coordinatore che è fatto.
8. In alto nella pagina del repository, **Watch › Custom** → spunta **Issues**.
9. Conferma che il valore di `consent_evidence_hmac_key` è nel gestore di password, fuori da Supabase (`chiave-prova-consensi.md`).

**Prova dell'avviso senza toccare la produzione:** in **Run workflow** il campo `url` sostituisce l'indirizzo solo per quel giro. A quell'indirizzo non viene mandato il segreto vero. Per un 401, prima di rifare i passi 3 e 4, controlla nel link al giro che non sia un giro manuale con `url` compilato: in quel caso il segreto vero non viene inviato e il 401 è atteso. Dopo la prova il coordinatore chiude subito la issue: finché resta aperta, un guasto vero non ne apre un'altra.

Costo: nessuno. Il repository è pubblico, quindi i minuti di GitHub Actions sui runner standard sono gratuiti. Se il repository tornasse privato, il controllo orario userebbe circa 720 minuti al mese sui 2.000 del piano gratuito: in quel caso si passa a un controllo ogni 3 ore.

Nota: GitHub sospende i workflow programmati di un repository pubblico dopo 60 giorni senza attività. In fase di build non succede; dopo il lancio va tenuto d'occhio.
