# #531 · DB-21 Aiutanti (nonni e babysitter) · dettagli del requisito

Dettagli della issue #531 (analista, 09/12/2026). Nella issue ci sono le regole che decidono i CA; qui l'elenco completo dei test pgTAP, i casi di calcolo della scadenza, le notifiche e da dove viene ogni campo della pagina dell'aiutante. Se issue e file si contraddicono, vale la issue. Dove questo file decide qualcosa che il design non dice è segnato **(default)** e la domanda è nella issue.

Fonti: `docs/design/telefono/funzioni-fase-c/cc1-20`–`cc1-23`; `docs/design/computer/desideri-e-aiutanti-p12-16/05`–`08`, `11`–`13`; `docs/design/computer/pagine-senza-account/13`–`16`; `docs/design/telefono/web-da-telefono-e-senza-account-p12-16/04`; risposte 34, 51, 55, 56, 182, 190.

## 1. Da dove viene ogni campo della pagina dell'aiutante

| Sulla pagina (tavola 13, 14, 16)  | Campo di `get_helper_page`           | Origine                                                                           |
| --------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------- |
| «Ciao Anna»                       | `helper_name`                        | `household_helpers.name`                                                          |
| «Casa Bianchi ti chiede una mano» | `household_name`                     | `households.name`                                                                 |
| «fino al 18 febbraio»             | `last_valid_day`                     | `(expires_at at time zone 'Europe/Rome')::date - 1`                               |
| «Gli impegni per te 2»            | `occurrences` (lunghezza)            | occorrenze affidate nei prossimi 7 giorni                                         |
| «gio 19», «16:30»                 | `starts_at`, `all_day`               | occorrenza (eccezione compresa)                                                   |
| «Ritorno da scuola»               | `title`                              | occorrenza (eccezione compresa)                                                   |
| «Sofia e Tommaso»                 | `children`                           | `household_members.name` dei partecipanti `kind = 'child'`, ordine di inserimento |
| «Scuola»                          | `location`                           | testo dell'occorrenza, così com'è                                                 |
| «hai detto sì», «Hai detto sì»    | `response`                           | `helper_responses.response`                                                       |
| «Marco», pallino, «Chiama»        | `emergency[].name`, `color`, `phone` | adulti con account e `emergency_phone`                                            |
| «Papà di Sofia e Tommaso»         | —                                    | non salvato **(default, domanda 3)**                                              |
| Pallino neutro «A»                | —                                    | colore fisso `--c-aiutante` (risposta 190), nessuna colonna                       |

Pagina «non più attiva» (tavola 04): `household_name` («Casa Bianchi»), `adult_names` («Marco o Laura»), `can_relay` (pulsante «Avvisa Marco e Laura»).

## 2. Scadenza: casi di calcolo

`d` = oggi `Europe/Rome` (invito) oppure `max(oggi, ultimo giorno valido)` (rinnovo). `expires_at` = 00:00 `Europe/Rome` del giorno dopo l'ultimo giorno valido.

| Caso                                   | `d`                     | Durata        | Ultimo giorno valido                        |
| -------------------------------------- | ----------------------- | ------------- | ------------------------------------------- |
| Invito della tavola                    | 18/11                   | 3 mesi        | 18/02                                       |
| Rinnovo della tavola 07                | 18/02 (scadenza futura) | 3 mesi        | 18/05                                       |
| Fine mese                              | 31/01                   | 1 mese        | 28/02 (29/02 negli anni bisestili)          |
| Fino a giugno, prima                   | 10/03                   | fino a giugno | 30/06 stesso anno                           |
| Fino a giugno, il giorno stesso o dopo | 30/06 o 15/09           | fino a giugno | 30/06 dell'anno dopo                        |
| Rinnovo di un aiutante scaduto         | oggi                    | 1 mese        | oggi + 1 mese                               |
| Tetto                                  | qualunque               | qualunque     | se `expires_at > now() + 13 mesi` → `23514` |

Nei test le date sono relative a `now()` o con anno futuro, mai passate (LEZIONI).

## 3. Notifiche

| Tipo                    | Quando                                           | Campi                                                  | Interruttore                   |
| ----------------------- | ------------------------------------------------ | ------------------------------------------------------ | ------------------------------ |
| `helper_accepted`       | l'aiutante risponde «Ok, ci penso io»            | `helper_id`, `event_id`, `occurrence_date`, `ride_leg` | `rides` («Viaggi»)             |
| `helper_declined`       | l'aiutante risponde «Non posso»                  | come sopra                                             | `rides`                        |
| `helper_expiring`       | job giornaliero, ultimo giorno valido = oggi + 7 | `helper_id`                                            | nessuno (sempre) **(default)** |
| `helper_link_requested` | «Avvisa Marco e Laura» da un link chiuso         | `helper_id` o nessun riferimento                       | nessuno (sempre) **(default)** |

- Destinatari: tutti gli adulti con account del Nest; `actor_member_id` null.
- A ogni cambio di risposta la notifica non letta precedente della stessa occorrenza e dello stesso adulto viene sostituita.
- `helper_expiring`: un indice unico per aiutante, destinatario e `expires_at` la rende idempotente; dopo un rinnovo arriva di nuovo alla nuova scadenza.
- Contenuto del push: nessun nome dei figli; il nome dell'aiutante e il titolo dell'impegno seguono le regole di «Nascondi il contenuto» di DB-2.

## 4. Test pgTAP (`supabase/tests/helpers.test.sql`)

1. Tabelle, tipi e colonna esistono; RLS attiva su tutte le tabelle nuove (anche `private.helper_links`); `anon` senza privilegi su tabelle nuove.
2. Un adulto di A crea, rinnova e revoca un aiutante e affida un verso; un secondo adulto di A vede tutto.
3. Isolamento in entrambi i versi (A → B e B → A): 0 righe in `household_helpers`, `event_helpers`, `helper_responses`; ogni RPC di gestione con id dell'altro Nest → errore e nulla cambia; `set_event_helper` con aiutante di B su impegno di A, e viceversa → errore.
4. Insert, update e delete diretti di `authenticated` sulle tabelle nuove → `42501`, anche con l'amministratore; `select` su `private.helper_links` → `42501` per `anon` e `authenticated`.
5. Token: 64 caratteri esadecimali, diversi a ogni creazione e rinnovo; `get_helper_link` restituisce il token del link aperto, null se l'aiutante è scaduto.
6. Pagina: con token attivo, l'insieme delle chiavi del jsonb è esattamente quello della issue (anche dentro ogni occorrenza e ogni adulto); `children` contiene solo figli partecipanti; nessuna nota, data di nascita, contatto, maestra, profilo o animale, anche quando esistono nel Nest.
7. Finestra: occorrenza di oggi non ancora finita e del sesto giorno dopo oggi presenti; del settimo assente; occorrenza cancellata, o con eccezione che mette un adulto o «Da decidere» sul verso → assente. Impegni non affidati, «Solo io», «Occupato» → assenti.
8. Revoca: il vecchio token dà `closed` senza impegni né numeri; `respond_helper_occurrence` → errore; gli impegni esistono con il verso vuoto.
9. Rinnovo: il vecchio token dà `closed`, il nuovo `active`; scadenze come la tabella del punto 2.
10. Scadenza: con `expires_at` nel passato → `closed`; oltre il tetto di 13 mesi → `23514`.
11. Metodo HTTP: con `request.method` diverso da `POST` (`GET`, `PUT`, `DELETE`) ognuna delle 3 RPC anonime rifiuta prima di leggere; con `POST` e con metodo assente (SQL diretto) funziona.
12. Risposte: sì poi no → una riga con `no` e una sola notifica non letta per adulto; occorrenza iniziata o fuori finestra → `23514`; 11° cambio → codice `FN` documentato.
13. «Avvisa»: la prima volta una notifica per ogni adulto con account; la seconda nessuna nuova; su token attivo o sconosciuto nessun effetto e nessun errore che lo distingua.
14. Limite: 5° aiutante del Nest → codice `FN` documentato; due creazioni concorrenti non superano 4 (lock).
15. Coerenza con DB-1: affidare un verso azzera persona e «Da decidere» di quel verso; scrivere una persona nel verso toglie l'aiutante; passare l'impegno a «Solo io», «Occupato» o «Solo alcune persone» toglie l'aiutante; impegno importato → errore.
16. `emergency_phone`: solo l'adulto stesso lo scrive; un adulto senza account, un figlio o un animale non possono averlo; formato errato → errore; non compare nell'anteprima dell'invito né nella lista desideri pubblica.
17. Cascate e pulizia: Nest cancellato → 0 righe ovunque; adulto creatore che cancella l'account → `created_by_member_id` null; aiutante scaduto da 31 giorni → cancellato dal job e token `unknown`; da 29 giorni → resta.
18. `helper_expiring` creata una sola volta a 7 giorni dall'ultimo giorno valido, anche se il job gira due volte.
19. Con `service_role` (chiave amministrativa) gli stessi trigger valgono (LEZIONI).
