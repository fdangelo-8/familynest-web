# #1113 · Calendario di casa: riga «in ritardo» per i calendari collegati fermi · requisito

Copia del requisito dell'analista dal corpo della issue #1113, con le decisioni del coordinatore del 28/12/2026, modificabili da Francesco (in fondo). La fonte resta la issue: se cambia lì, vale la issue. La specifica grafica è in `1113-in-ritardo-grafica.md`.

## Mockup di riferimento

`docs/design/telefono/app-fase-b/cb1-42-errori-di-collegamento.png`: la nota sotto l'elenco promette «Quando un calendario è in ritardo, nel calendario di casa compare una riga che lo dice: così nessuno si fida di un'ora vecchia.» **La riga non è disegnata in nessuna tavola** (né telefono né computer): posizione, ordine e testo qui sotto sono dell'analista; l'aspetto lo decide il designer. Requisito di A12: `docs/specifiche/545-calendari-collegati.md` (§2 «Errori di sincronizzazione», §3, §4). Origine: domanda 8 della #545.

## Obiettivo

Quando un calendario collegato (Google, Outlook) non si aggiorna, chi guarda Settimana o Giorno lo sa: gli impegni arrivati da lì potrebbero essere vecchi o mancare.
La usano tutti gli adulti con account del Nest: chi ha collegato il calendario e gli altri.

## Requisito funzionale

**R1 · Quando un account è «fermo».** Un account di `calendar_accounts` è fermo se tutte e tre:

1. `status` è `temporary_error` (in A12: etichetta «In ritardo») oppure `reconnect` (in A12: «Da ricollegare»). Vale **subito**, come l'etichetta di A12: nessuna soglia di tempo in più;
2. ha almeno un calendario acceso (`external_calendars.is_enabled`);
3. per chi guarda e non è il titolare, almeno uno dei calendari accesi non è `private` (stessa regola di R3 `household_member_calendars()`). Il titolare vede sempre i suoi.

Un calendario singolo che non si sincronizza (`external_calendars.failing_since`) con l'account `active` **non** conta (in A12 si vede solo nella pagina dell'account). `last_synced_at` vecchio con `status = active` non conta.

**R2 · Dove compare.** Una riga per account fermo, nelle viste:

- Telefono (390 px), Settimana (`/calendario`, elenco e corsie): nel corpo, dopo gli avvisi di pagina (errore di aggiornamento, senza rete) se ci sono, prima della prima testa del giorno (o della griglia delle corsie), e prima dello stato vuoto «Una settimana tutta libera» se la settimana è vuota.
- Telefono, Giorno (`/calendario/giorno`): sotto la riga «chi vedi» e dopo l'eventuale avviso d'errore, prima della riga «Tutto il giorno» e dell'area delle ore (anche prima dello stato vuoto del giorno).
- Computer (da 900 px, D8; prova a 1280): Settimana con le ore, corsie e Giorno a colonne: in cima al corpo, sotto l'eventuale `Alert` d'errore, sopra la barra della vista; larga quanto il contenuto, anche con il pannello aperto.
- **Non** compare in Mese, Oggi, Ricerca, dettaglio impegno, pagina dell'aiutante.

Condizioni in più:

- **Periodo:** solo se il periodo mostrato finisce oggi o dopo (`Europe/Rome`). Settimana interamente passata o giorno passato → nessuna riga.
- **Filtro delle persone:** con «Tutti» si vedono tutte le righe; con una scelta solo quelle degli account degli adulti scelti.
- **Ordine:** prima gli account di chi guarda, poi quelli degli altri adulti per `household_members.created_at` (poi `id`); a parità di adulto per `connected_at` (poi `id`). Nessun limite di righe.

**R3 · Testo** (in `messages/it.ts`). `{marchio}` = «Google» o «Outlook»; `{nome}` = `household_members.name` del titolare (anche quando chi guarda è il titolare, come in A12); `{quando2}` = `updatedText(last_synced_at)` di A12 (§4: «alle 14:20», «ieri alle 14:20», «il 18 ottobre alle 14:20»), in `Europe/Rome`.

| Caso                                                       | Testo                                                                            |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `temporary_error`, aggiornato almeno una volta             | «{marchio} di {nome} è in ritardo: impegni aggiornati {quando2}.»                |
| `temporary_error`, mai aggiornato (`last_synced_at` nullo) | «{marchio} di {nome} è in ritardo: gli impegni non sono ancora arrivati.»        |
| `reconnect`, aggiornato almeno una volta                   | «{marchio} di {nome} non si aggiorna più: impegni aggiornati {quando2}.»         |
| `reconnect`, mai aggiornato                                | «{marchio} di {nome} non si aggiorna più: gli impegni non sono ancora arrivati.» |

Mai la mail dell'account, mai il nome dei calendari.

**R4 · Tocco.**

- Riga di un account **mio**: è un collegamento (tutta la riga) a `/calendari-collegati/account/<id>` di A12, dove ci sono l'etichetta e, per `reconnect`, l'avviso con «Collega di nuovo». Il nome accessibile è il testo della riga. Al ritorno (indietro) la vista rilegge i dati come a ogni apertura.
- Riga di un account **di un altro adulto**: solo testo, non toccabile, non riceve il fuoco (non posso fare niente: il servizio riprova da solo o lo ricollega il titolare).
- Mouse e tastiera sul computer: come il tocco; Invio sul collegamento lo apre.

**R5 · Lettura e aggiornamento.** I dati delle righe si leggono insieme agli impegni, a ogni lettura del periodo (apertura, cambio di settimana o giorno, «Riprova», ritorno sulla pagina). Nessun aggiornamento automatico a pagina aperta. Se la lettura delle righe fallisce ma quella degli impegni riesce: gli impegni si vedono, nessuna riga, **nessun messaggio d'errore** (la riga è un'informazione in più, non deve bloccare il calendario). Se fallisce la lettura degli impegni dopo una lettura riuscita (avviso «Non riusciamo ad aggiornare il calendario…»): restano le righe della lettura precedente. Senza rete: le righe dell'ultima lettura salvata, come gli impegni. Caricamento: le righe arrivano con gli impegni (niente scheletro proprio).

**R6 · Accessibilità.** Le righe stanno in un contenitore con nome accessibile «Calendari collegati in ritardo». Nessun `role="alert"` né `aria-live`: non si annunciano a ogni cambio di periodo. Ordine del fuoco: dopo «Manda la settimana» e dopo «Riprova» dell'avviso (se c'è), prima del primo giorno o impegno. Al 200% il testo va a capo, mai tagliato.

**Fuori da questa issue:** righe in Mese e Oggi; avvisi o notifiche push del ritardo; segno sui singoli impegni arrivati da un calendario fermo; ritardo del singolo calendario con account attivo.

## Criteri di accettazione

Dati di prova: Nest A (`SEED_HOME_A`), Marco creato prima di Laura, tutti e due adulti con account; Laura con account Google finto («Lavoro» acceso `busy`), Marco con account Outlook finto («Calendario» acceso `busy`, «Privato» acceso `private`); Nest B con un adulto e un account Google finto con un calendario acceso. Orologio fermato con `pauseAt` a un giorno feriale alle 16:00, stati e orari impostati dalla fixture. Salvo dove detto: Settimana corrente, filtro «Tutti», 390 px.

- CA-1: Dato l'account Google di Laura in `temporary_error` con `last_synced_at` oggi alle 14:20, quando Laura apre Settimana, allora c'è una sola riga «Google di Laura è in ritardo: impegni aggiornati alle 14:20.», posta prima della prima testa del giorno.
- CA-2: Dato lo stesso stato di CA-1, quando Laura apre Giorno su oggi, allora la riga con lo stesso testo sta dopo la riga «chi vedi» e prima della riga «Tutto il giorno» e dell'area delle ore.
- CA-3: Dato lo stesso stato di CA-1, quando Laura tocca la riga, allora l'indirizzo diventa `/calendari-collegati/account/<id dell'account Google di Laura>`.
- CA-4: Dato lo stesso stato di CA-1, quando Marco apre Settimana, allora vede la riga «Google di Laura è in ritardo: impegni aggiornati alle 14:20.» e la riga non contiene un collegamento né un elemento che riceve il fuoco.
- CA-5: Dato l'account Outlook di Marco in `reconnect` con `last_synced_at` ieri alle 18:20, quando Laura apre Settimana, allora vede «Outlook di Marco non si aggiorna più: impegni aggiornati ieri alle 18:20.»
- CA-6: Dato l'account Google di Laura in `temporary_error` con `last_synced_at` nullo, quando Laura apre Settimana, allora la riga dice «Google di Laura è in ritardo: gli impegni non sono ancora arrivati.»
- CA-7: Dato l'account Google di Laura in `temporary_error` con `last_synced_at` il 18 ottobre alle 14:20 e oggi in un altro mese, quando Laura apre Settimana, allora la riga dice «Google di Laura è in ritardo: impegni aggiornati il 18 ottobre alle 14:20.»
- CA-8: Dati tutti gli account del Nest A in `active`, quando Laura apre Settimana e Giorno, a 390 e a 1280 px, allora non c'è nessuna riga di ritardo e nessun contenitore «Calendari collegati in ritardo».
- CA-9: Dato l'account di Laura in `temporary_error` e una settimana senza impegni, quando Laura apre Settimana, allora la riga di CA-1 c'è e sta prima del titolo «Una settimana tutta libera».
- CA-10: Dato l'account di Laura in `temporary_error` con la riga visibile, quando lo stato torna `active` e Laura ricarica la pagina, allora la riga non c'è più.
- CA-11: Dato l'account di Laura in `temporary_error` con tutti i calendari spenti, quando Laura o Marco aprono Settimana, allora non c'è nessuna riga.
- CA-12: Dato l'account Outlook di Marco in `temporary_error` con acceso solo «Privato» (`private`, «Calendario» spento), quando Laura apre Settimana, allora non c'è nessuna riga; quando Marco apre Settimana, allora vede «Outlook di Marco è in ritardo: …».
- CA-13: Dato l'account di Laura in `temporary_error`, quando Laura sceglie nel filtro solo Marco, allora la riga non c'è; quando sceglie solo Laura o «Tutti», allora la riga c'è.
- CA-14: Dato l'account di Laura in `temporary_error`, quando Laura va alla settimana precedente (finita prima di oggi), allora la riga non c'è; quando va alla settimana successiva, allora la riga c'è.
- CA-15: Dato l'account Google di Laura in `temporary_error` e l'account Outlook di Marco in `reconnect`, quando Marco apre Settimana, allora ci sono due righe, prima «Outlook di Marco non si aggiorna più: …» poi «Google di Laura è in ritardo: …»; quando le vede Laura, prima la sua.
- CA-16: Dato l'account di Laura in `temporary_error` e la lettura delle righe che risponde con errore (intercettata) mentre gli impegni si leggono, quando Laura apre Settimana, allora gli impegni si vedono, non c'è nessuna riga di ritardo e nessun avviso d'errore.
- CA-17: Dato l'account dell'adulto del Nest B in `temporary_error`, quando Laura (Nest A) apre Settimana e Giorno, allora non c'è nessuna riga, e la funzione della richiesta DB chiamata con la sessione di Laura non restituisce righe del Nest B.
- CA-18: Dato l'account di Laura in `temporary_error`, quando Laura apre Settimana con le ore e Giorno a colonne a 1280 × 800, allora la riga sta sopra la barra della vista, larga quanto il contenuto; con l'avviso «Non riusciamo ad aggiornare il calendario…» (lettura degli impegni fallita dopo una riuscita) la riga sta sotto l'avviso e resta con il testo della lettura precedente.
- CA-19: Dato l'account di Laura in `temporary_error`, quando Laura apre Mese e Oggi, allora non c'è nessuna riga di ritardo.
- CA-20: Dato l'account di Laura in `temporary_error`, quando Marco apre Settimana, allora né la pagina né la risposta della funzione della richiesta DB contengono la mail dell'account di Laura, e la risposta per quell'account ha `account_id` nullo.
- CA-21: Dato l'account di Laura in `temporary_error`, quando si esegue axe su Settimana e Giorno a 390 e a 1280 px, allora non ci sono violazioni serious o critical; il contenitore ha nome accessibile «Calendari collegati in ritardo» e né lui né le righe hanno `role="alert"` o `aria-live`.
- CA-22: Dato l'account di Laura in `temporary_error`, quando Laura scorre con Tab in Settimana a 390, allora il fuoco arriva alla riga subito dopo «Manda la settimana» e prima di qualsiasi riga impegno.

## Dati e dipendenze

**Letti.** `calendar_accounts`: `id` (solo dei miei), `member_id`, `provider`, `status`, `last_synced_at`, `connected_at` (solo per l'ordine). `external_calendars`: `is_enabled`, `visibility` (solo per la regola R1). `household_members`: `name`, `created_at` (ordine). Niente scritture.

**Richiesta DB in più rispetto alla #1112** (oggi un adulto legge con RLS solo i propri account: per gli altri serve una funzione, come R3):

RPC `public.household_stale_calendar_accounts()` (`language sql`, `stable`, `security definer`, `search_path = ''`), `execute` solo ad `authenticated` (revoca a `public`, `anon`, `service_role`). Restituisce per il Nest di chi chiama (`current_household_id()`):
`account_id uuid` (valorizzato **solo** per gli account di chi chiama, altrimenti `null`), `member_id uuid`, `provider calendar_provider`, `status calendar_account_status`, `last_synced_at timestamptz`.
Righe: account con `status <> 'active'`, titolare adulto con account (`kind = 'adult'`, `user_id` non nullo), con almeno un calendario `is_enabled` che sia non `private` oppure di chi chiama. Ordine: prima chi chiama, poi membri per `created_at`, `id`; poi `connected_at`, `id`. Mai `email`, `provider_account_id`, credenziali, `failing_since`, nomi dei calendari. Senza sessione o senza Nest: nessuna riga.
pgTAP: isolamento tra Nest A e Nest B; calendario solo `private` di un altro adulto escluso e incluso per il titolare; `account_id` nullo per gli altri; account `active` o senza calendari accesi esclusi; `anon` non può eseguirla. Rigenera i tipi. Niente tabelle o colonne nuove, nessun codice FN. Indipendente dalla #1112 (non tocca `status`).

**Richiesta condivisa.** Un componente unico per Settimana (telefono e computer) e Giorno, per esempio `src/components/calendario/LinkedCalendarDelays.tsx`, con la regola dei testi (R3, riusa `updatedText` di `src/components/calendari-collegati/times.ts`) e del filtro; testi in `messages/it.ts`. Fixture `tests/fixtures/calendari-collegati.ts`: impostare `status`, `failing_since`, `last_synced_at` di un account finto.

**Dipendenze.** #545 (A12) per la pagina `/calendari-collegati/account/<id>`: se non è ancora su `main`, la riga mia porta a `/calendari-collegati` (default) e CA-3 si adegua. Settimana (A4 #537, A4c #671) e Giorno (A5 #538) già su `main`. #1112 non è necessaria.

**Privacy.** Nessun dato personale nuovo. Agli altri adulti arrivano solo servizio, nome del titolare (già visibile nel Nest), stato e ora dell'ultimo aggiornamento; mai la mail dell'account né i calendari «Solo io». Niente nei log o negli analytics oltre a eventi generici.

## Domande aperte e decisioni

Nessuna bloccante. Il 28/12/2026 il coordinatore ha adottato tutti e sei i default dell'analista (decisioni del coordinatore, modificabili da Francesco):

1. **Anche «Da ricollegare»:** sì, con il testo «non si aggiorna più».
2. **Subito o dopo un po':** subito, come l'etichetta «In ritardo» di A12.
3. **Mese e Oggi:** no, solo Settimana e Giorno.
4. **Riga di un altro adulto toccabile:** no, solo testo.
5. **Periodi passati e filtro delle persone:** niente riga nei periodi finiti; il filtro delle persone vale anche per le righe.
6. **Molte righe:** nessun limite.

Prossimi passi del commento: una richiesta DB per `household_stale_calendar_accounts()`, poi la specifica grafica della riga. Lo sviluppo parte dopo la pagina A12 (#545).
