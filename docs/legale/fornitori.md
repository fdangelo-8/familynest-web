# Fornitori, servizi collegati e destinatari

_Bozza scritta con l'aiuto dell'AI, non è il parere di un avvocato._

Bozza dell'agente `legale-privacy` del 31/12/2026, per la issue #1261. Il titolare la approva e ne risponde. Descrive i servizi che il codice su `main` usa al 31/12/2026 (commit `8da9dc0`). Le attività di trattamento citate (T1…T10) sono in [`registro-trattamenti.md`](registro-trattamenti.md).

Il documento ha quattro parti, perché i soggetti hanno ruoli diversi:

- **§A Responsabili del trattamento** (art. 28 GDPR): trattano i dati per conto del titolare. Serve un accordo scritto (DPA).
- **§B Fonti e servizi collegati:** Apple, Google e Microsoft. Li sceglie l'utente, che ci chiede di leggere i suoi dati da lì o di entrare con il suo account. Trattano i dati per conto proprio, con le loro informative. Non sono nostri responsabili.
- **§C Altri destinatari** che non sono fornitori: negozi, app di messaggistica, chi apre un link.
- **§D Fornitori previsti, non ancora attivi.**

## Cosa chiede la legge

- **Obbligatorio.** Art. 28, par. 1 e 3 GDPR: il titolare usa solo responsabili che danno garanzie sufficienti e li vincola con un contratto (DPA) che contiene i punti dell'art. 28, par. 3. Per i servizi cloud il DPA è di norma quello standard del fornitore, accettato nel pannello o allegato alle condizioni.
- **Obbligatorio.** Art. 28, par. 2 e 4: i sub-responsabili li autorizza il titolare, anche in modo generale, e il fornitore deve avvisare quando cambiano.
- **Obbligatorio.** Art. 44-46: un trasferimento fuori dallo Spazio economico europeo ha bisogno di una base. Per gli Stati Uniti di solito è una di queste due: la decisione di adeguatezza UE-USA del 10/07/2023 (Data Privacy Framework), se il fornitore è certificato; oppure le clausole contrattuali standard della Commissione (decisione 2021/914) nel DPA.
- **Obbligatorio.** Art. 13, par. 1, lett. e-f: l'informativa indica i destinatari e i trasferimenti. La sezione «Chi ci aiuta e dove stanno i dati» di `/privacy` deve restare uguale a questo documento.
- **Consigliato.** Conservare una copia (PDF) del DPA accettato e la data, e controllare una volta l'anno l'elenco dei sub-responsabili.

## §A · Responsabili del trattamento (art. 28)

### A1 · Supabase

| Voce                   | Contenuto                                                                                                                                                                                                                                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chi è                  | Supabase, Inc., Stati Uniti. [da completare: ragione sociale e sede esatte, come scritte nel DPA accettato]                                                                                                                                                                                                                   |
| Servizio usato         | Database Postgres (tutte le tabelle del progetto `yksosqvugiempsldejyt`), Auth (account, password, accesso con Apple e Google, sessioni), Storage (bucket `documents` e `data-exports`, oggi senza file dell'app: vedi registro §5), `pg_cron` e `pg_net` per i lavori pianificati, servizio mail incluso per le mail di Auth |
| Dati trattati          | Tutti i dati delle attività T1-T3 e T5-T10 salvati sul server: account, consensi, Nest, persone, figli, impegni, liste, calendari collegati con credenziali cifrate, impronte per i limiti. Non tratta i dati che restano solo sul dispositivo (T4)                                                                           |
| Interessati            | Tutti, compresi i figli minori e chi regala senza account                                                                                                                                                                                                                                                                     |
| Regione dei dati       | [da completare: regione del progetto, in Project Settings › General › Region (#1231, punto 4)]                                                                                                                                                                                                                                |
| DPA                    | [da completare: DPA di Supabase accettato da Francesco nel pannello, data di accettazione e copia conservata]                                                                                                                                                                                                                 |
| Sub-responsabili       | [da completare: elenco pubblicato da Supabase, controllato il gg/mm/aaaa]                                                                                                                                                                                                                                                     |
| Base del trasferimento | [da completare: certificazione di Supabase, Inc. al Data Privacy Framework (da verificare nell'elenco ufficiale su dataprivacyframework.gov) oppure clausole contrattuali standard del DPA]                                                                                                                                   |
| Copie di sicurezza     | [da completare: backup automatici sì o no, durata (#1231, punto 6)]                                                                                                                                                                                                                                                           |
| Registri tecnici       | [da completare: piano di Supabase e durata dei registri di accesso e di Auth (#1231, punto 7)]                                                                                                                                                                                                                                |
| Mail di Auth           | Oggi partono dal servizio incluso in Supabase, che manda poche mail all'ora e solo agli indirizzi del team (#885). Prima della beta serve un SMTP proprio: §D                                                                                                                                                                 |

### A2 · Vercel

| Voce                   | Contenuto                                                                                                                                                                                                                                                                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chi è                  | Vercel Inc., Stati Uniti. [da completare: ragione sociale e sede esatte, come scritte nel DPA accettato]                                                                                                                                                                                                                         |
| Servizio usato         | Hosting del sito e delle pagine, funzioni del server (rotte, azioni, lettura delle pagine dei negozi, collegamento dei calendari, cifratura delle credenziali), cookie di sessione, rotte dei lavori pianificati (`/api/calendar-sync`, `/api/storage-cleanup`, `/api/account-jobs-health`). Piano gratuito (ARCHITETTURA §2)    |
| Dati trattati          | Tutto ciò che passa nelle richieste: IP, browser, cookie, contenuti delle pagine e dei moduli. L'IP serve anche al limite dei link (T7), che su Vercel lo prende dalla piattaforma (#1087, prova B-6 conforme)                                                                                                                   |
| Interessati            | Tutti quelli che aprono il sito, anche senza account                                                                                                                                                                                                                                                                             |
| Regione delle funzioni | [da completare: Settings › Functions › Region (#1231, punto 5)]                                                                                                                                                                                                                                                                  |
| DPA                    | [da completare: DPA di Vercel accettato da Francesco nel pannello o nelle condizioni, data e copia conservata. Verificare che il DPA valga anche per il piano gratuito]                                                                                                                                                          |
| Sub-responsabili       | [da completare: elenco pubblicato da Vercel, controllato il gg/mm/aaaa]                                                                                                                                                                                                                                                          |
| Base del trasferimento | [da completare: certificazione di Vercel Inc. al Data Privacy Framework (da verificare nell'elenco ufficiale) oppure clausole contrattuali standard del DPA]                                                                                                                                                                     |
| Registri tecnici       | [da completare: durata dei registri delle richieste per il piano di Vercel (#1231, punto 7)]                                                                                                                                                                                                                                     |
| Nota                   | Nessuno strumento di statistica di Vercel è installato: tra le dipendenze di `package.json` ci sono solo `@supabase/ssr`, `@supabase/supabase-js`, `next`, `react`, `react-dom`, `server-only` e `sharp`. Se un giorno si accendono Web Analytics o Speed Insights, vanno aggiornati informativa, `cookie.md` e questo documento |

## §B · Fonti e servizi collegati (non responsabili)

Li sceglie l'utente. Noi leggiamo i suoi dati da questi servizi, o lo facciamo entrare con il suo account, perché lui ce lo chiede. Per ciò che fanno sui loro sistemi sono titolari autonomi e valgono le loro informative. Con loro non c'è un DPA: non trattano dati per conto nostro.

**Verifica professionale consigliata prima del lancio** (già nell'elenco della #1261 e della #1229). Conviene far confermare due cose:

- che questa qualificazione sia corretta: per iCloud la password per app apre anche mail e contatti dell'utente;
- se serve dire qualcosa nell'informativa sul fatto che i dati letti arrivano da server fuori dall'UE.

Per noi il dato arriva su Supabase e Vercel: il trasferimento che conta è quello del §A.

### B1 · Google

| Voce            | Contenuto                                                                                                                                                                                                                                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Servizi         | «Continua con Google» (accesso tramite Supabase Auth); Google Calendar in sola lettura (`www.googleapis.com`, consenso su `accounts.google.com`, token su `oauth2.googleapis.com/token`); revoca del permesso quando si scollega (`oauth2.googleapis.com/revoke`); «Indicazioni», che apre Google Maps (§C) |
| Cosa riceviamo  | Accesso: nome e mail. Calendario: elenco dei calendari ed eventi, dei quali salviamo solo i campi della scheda T6                                                                                                                                                                                           |
| Cosa mandiamo   | Le richieste di lettura con il token dell'utente; la richiesta di revoca entro 24 ore dallo scollegamento                                                                                                                                                                                                   |
| Attività        | T1, T6                                                                                                                                                                                                                                                                                                      |
| Obblighi in più | Le Norme sui dati utente dei servizi API di Google, compresi i requisiti di Uso limitato, sono citate in `/privacy`. Sono condizioni contrattuali di Google, non obblighi del GDPR; la verifica dell'app da parte di Google è la #72                                                                        |

### B2 · Microsoft (Outlook)

| Voce           | Contenuto                                                                                                                                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Servizi        | Calendario di Outlook in sola lettura (`graph.microsoft.com`, consenso su `login.microsoftonline.com`)                                                                                                      |
| Cosa riceviamo | Mail dell'account, elenco dei calendari ed eventi, dei quali salviamo solo i campi della scheda T6                                                                                                          |
| Revoca         | Il codice non chiede la revoca a Microsoft (`canRevoke: false`): il permesso resta finché l'utente non lo toglie dal suo account Microsoft. Il testo di `/privacy` da correggere su questo punto è in #1229 |
| Attività       | T6                                                                                                                                                                                                          |

### B3 · Apple

| Voce                | Contenuto                                                                                                                                                                                            |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Servizi             | «Continua con Apple» (accesso tramite Supabase Auth); calendario iCloud in sola lettura via CalDAV (`caldav.icloud.com` e i suoi server, solo HTTPS, solo `PROPFIND` e `REPORT`)                     |
| Cosa riceviamo      | Accesso: nome e mail, anche una mail nascosta se l'utente la sceglie. iCloud: nomi dei calendari ed eventi interi; teniamo solo i campi della scheda T6 e scartiamo subito note, invitati e allegati |
| Cosa ci dà l'utente | Per iCloud: la mail dell'account Apple e una password per app creata da lui, conservata cifrata. Mai la password dell'account Apple                                                                  |
| Revoca              | Apple non ha un servizio per revocare una password per app. Allo scollegamento cancelliamo subito mail e password e consigliamo all'utente di cancellarla su account.apple.com                       |
| Attività            | T1, T6                                                                                                                                                                                               |

## §C · Altri destinatari che non sono fornitori

| Destinatario                                   | Cosa riceve                                                                                                                                                                         | Perché non è un responsabile                                   |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Adulti del Nest                                | I dati del Nest secondo la visibilità di ciascun dato; il nome di chi regala                                                                                                        | Sono utenti del servizio, non soggetti esterni                 |
| Chi apre il link della lista desideri          | Nome del figlio, occasione e data, idee regalo, stato delle prenotazioni (D2)                                                                                                       | È un destinatario scelto dalla famiglia, che condivide il link |
| Negozi dei link della lista desideri           | Una richiesta del nostro server alla pagina del prodotto, per leggere nome, prezzo e foto. Nessun dato dell'utente: parte dal server, non dal browser dell'utente                   | Non riceve dati personali                                      |
| Google Maps («Indicazioni»)                    | Il testo del luogo dell'impegno, quando l'utente tocca «Indicazioni». Lo apre il dispositivo dell'utente                                                                            | Lo sceglie l'utente; da lì vale l'informativa di Google        |
| WhatsApp, Messaggi o altre app di condivisione | Il testo e il link che l'utente manda: invito, link della lista desideri, «Manda la settimana». Li manda l'app scelta dall'utente (`wa.me` o il foglio di condivisione del sistema) | Lo sceglie l'utente; da lì valgono le regole dell'app scelta   |
| Autorità                                       | Solo i dati richiesti, quando una legge lo impone                                                                                                                                   | Obbligo di legge (art. 6, par. 1, lett. c)                     |

**Strumenti del team, senza dati degli utenti.**

- **Agenti AI del team.** Non hanno accesso ai dati di produzione: nessuno ha la password del database o un token di Supabase (ARCHITETTURA §6). I test usano un database locale con le famiglie di prova (Marco, Laura, Sofia, Tommaso).
- **GitHub.** Ospita il codice, che è pubblico, e la CI. Al merge, la CI applica le migrazioni al database di produzione con un segreto che esiste solo su GitHub (ARCHITETTURA §6). Non legge i dati degli utenti, ma tecnicamente si collega al database. [da completare: valutare con il professionista se basta scriverlo qui o se GitHub va trattato come responsabile]

## §D · Fornitori previsti, non ancora attivi

| Fornitore                         | Per cosa                                                                                    | Stato                                                                                                        | Da fare prima di accenderlo                                                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brevo (Francia)                   | Servizio SMTP proprio per le mail di Auth: conferma, «Rimanda la mail», nuova password (T9) | Previsto, da confermare. Consigliato in #885 tra tre fornitori europei; scelta e pagamento sono di Francesco | Scheda in §A con sede, regione dei dati (in #885: «UE, dichiarato dal fornitore»), DPA accettato e sub-responsabili; aggiornare `/privacy` e il registro (T9) |
| Fornitore delle mail delle novità | Mail delle novità con consenso (T10, F9 #509)                                               | Non deciso                                                                                                   | Scheda in §A; comando per ritirare il consenso nell'app                                                                                                       |
| Servizi push di Apple e Google    | Notifiche push (F8, #508)                                                                   | Non attivo; la tabella `push_subscriptions` esiste ma l'app non la usa                                       | Decidere se sono responsabili o servizi collegati; testi senza dati dei figli a schermo bloccato                                                              |
| Fornitore dei pagamenti           | Plus a pagamento                                                                            | Non deciso                                                                                                   | Scheda in §A, informazioni precontrattuali e recesso (Codice del consumo)                                                                                     |

Una funzione che manda dati a un fornitore nuovo, compreso un fornitore di AI, non si accende prima di aver aggiornato questo documento, l'informativa, il registro e la DPIA.

## Segnaposto da completare

- §A1 Supabase: ragione sociale e sede, regione, DPA con data, sub-responsabili, base del trasferimento, backup, registri tecnici.
- §A2 Vercel: ragione sociale e sede, regione delle funzioni, DPA con data (anche sul piano gratuito), sub-responsabili, base del trasferimento, registri tecnici.
- §C GitHub: come qualificarlo.
- §D Brevo: conferma della scelta (#885).
