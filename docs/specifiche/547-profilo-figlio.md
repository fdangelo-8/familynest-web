# #547 · A14 Profilo del figlio e modifica · dettagli del requisito

Dettagli del requisito della issue #547 (analista, 20/12/2026). Nella issue ci sono le regole principali e i CA; qui testi, righe, dati e test da toccare. Se issue e file si contraddicono, vale la issue.

Fonti: `docs/design/telefono/app-fase-b/cb1-18-il-profilo-di-una-figlia.png`, `cb1-19-modifica-del-profilo.png` (Passo 6); `docs/design/telefono/funzioni-fase-c/cc1-19-le-maestre-una-volta-sola.png` (il nome della maestra sta nel profilo, il numero in Contatti); `docs/design/computer/compleanni-e-scuola/04-nel-profilo-di-sofia.png` (computer, Passo 11); D1 in `docs/mockup/DECISIONI.md`; `docs/specifiche/546-il-tuo-nest.md` (forme neutre, «Togli»); codice attuale in `src/app/(app)/figli/[id]/` e `src/components/figli/`; migrazioni `child_profiles` (#219) e `contacts` (#529).

## §1 Pagina `/figli/<id>`: righe e testi

Ordine dall'alto (telefono, una colonna):

1. Testata di dettaglio di F5: freccia indietro (ripiego `/nest`), a destra «Modifica» con la matita (azione testuale sottolineata).
2. Cima: pallino grande del colore del figlio con l'iniziale (`Avatar` `xl`), `h1` con il nome, riga sotto `{età} · compie gli anni il {giorno} {mese}`.
3. Due chip: «I suoi impegni», «I suoi desideri».
4. Sezione `h2` «Scuola», righe con etichetta sopra e valore sotto, separate da un filo.
5. Sezione `h2` «Taglie», poi la riga di aggiornamento.
6. Sezione `h2` «Note» (default: la tavola è tagliata a 844 px; la nota di Fable dice «Scuola, taglie, note»).

### Righe

| Sezione | Etichetta | Valore                                                                                                                                     | Senza dato      |
| ------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------- |
| Scuola  | Scuola    | `child_profiles.school_name`                                                                                                               | riga assente    |
| Scuola  | Classe    | `school_class`                                                                                                                             | riga assente    |
| Scuola  | Maestre   | elenco delle maestre (§2)                                                                                                                  | riga assente    |
| Scuola  | Orario    | `{entrata}–{uscita}, {giorni}` con `formatTime` (`8:30–16:30`) e `formatSchoolDays` in minuscolo dopo la virgola (`dal lunedì al venerdì`) | riga assente    |
| Taglie  | Vestiti   | `clothing_size`                                                                                                                            | riga assente    |
| Taglie  | Scarpe    | `shoe_size`                                                                                                                                | riga assente    |
| Note    | —         | `notes` (nuovo, §5), a capo rispettati                                                                                                     | sezione assente |

Una sezione senza nessuna riga non compare (titolo compreso).

### Sottotitolo della cima

| Caso                  | Testo                                                                              |
| --------------------- | ---------------------------------------------------------------------------------- |
| Con data di nascita   | `9 anni · compie gli anni il 14 maggio` (`formatAge`; mese in lettere, senza anno) |
| Meno di un anno       | età come la dà `formatAge` (es. `8 mesi`), poi ` · compie gli anni il …`           |
| Nato il 29 febbraio   | `… · compie gli anni il 29 febbraio`                                               |
| Senza data di nascita | nessun sottotitolo                                                                 |

Mai «Figlia» o «Figlio» (non sappiamo il genere: stessa regola delle righe di 546). Le tavole che lo mostrano valgono per la forma.

### Riga di aggiornamento delle taglie

Sotto le taglie, in testo secondario. `{mese}` = mese di `sizes_updated_at` a Roma. Senza taglie la riga non c'è.

| Caso                                               | Testo                                   |
| -------------------------------------------------- | --------------------------------------- |
| Stesso anno di oggi (Roma), autore ancora nel Nest | `Aggiornate a settembre da Laura.`      |
| Anno diverso                                       | `Aggiornate a settembre 2025 da Laura.` |
| Autore sconosciuto (tolto dal Nest o dato vecchio) | `Aggiornate a settembre.` (o `… 2025.`) |
| Autore = chi legge                                 | `Aggiornate a settembre da te.`         |

`{autore}` = nome nel Nest (`household_members.name`) di `sizes_updated_by_member_id`.

### Chip

- «I suoi desideri» → `/figli/<id>/lista-desideri` (pagina esistente).
- «I suoi impegni» → `/calendario` (settimana, A4 #537) con il filtro «Chi vedi» acceso solo sul figlio. L'id **non** va nell'indirizzo né in `localStorage`/`sessionStorage` (regola di 537: «gli id delle persone non escono dalla memoria della pagina»): passaggio in memoria con una funzione unica in `src/lib/` che il calendario legge una volta e svuota (richiesta-condivisa RC-1). Ricaricando `/calendario` il filtro torna «Tutti».

### Stato vuoto

Nessun dato di scuola, maestre, taglie e note: al posto delle sezioni il blocco già approvato di oggi, `Completa il profilo di {nome}`, con i pulsanti «Aggiungi la scuola» e «Aggiungi le taglie», che aprono il foglio di modifica col fuoco sul campo «Scuola» o «Vestiti». Il blocco non compare appena c'è almeno un dato.

### Cosa sparisce rispetto a oggi

Impegni della settimana, «Settimana libera, per ora», prossima scadenza, «Visibile solo a te», riassunto della lista desideri, telefono e materia delle maestre in righe separate, nota dell'orario, pigiama. I dati restano nel database (§3.3).

## §2 Maestre

- Profilo: una riga sola. Ogni maestra è `{nome}` oppure `{nome} ({materia})`; due: `A e B`; tre o più: `A, B e C`. Ordine di `child_teachers.sort_order`. Nessun telefono, la riga non si tocca.
- Foglio di modifica, gruppo «Maestre» dopo il riquadro della scuola **(default, domanda 2)**: per ogni maestra «Nome» (obbligatorio, max 40) e «Materia» (facoltativa, max 40), «Togli questa maestra»; sotto «Aggiungi una maestra» finché sono meno di 5. Il telefono non si mostra e non si cambia (cc1-19: il numero si aggiunge in Contatti, B19 #385): al salvataggio si rimanda il telefono già salvato di ogni maestra, con il suo `id`.
- Errore: nome vuoto `Scrivi il nome della maestra.` (testo di oggi).

## §3 Foglio «Modifica {nome}»

Telefono: foglio a tutta altezza; X a sinistra (chiude senza salvare), titolo «Modifica {nome}», «Salva» a destra. Computer: finestra con testata fissa (LEZIONI, `modale--impegno`). Il foglio non ha un indirizzo suo.

| Campo                   | Componente                                    | Regole                                                                                                                                                                                                                                     |
| ----------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Nome                    | campo testo                                   | obbligatorio, max 40 (`household_members_name_length`); errore `Scrivi il nome per continuare.`                                                                                                                                            |
| Colore                  | `ColorChoice` come nel primo avvio            | colori degli altri membri spenti con la loro iniziale, non sceglibili; sotto `I colori spenti sono già di qualcun altro. Il giallo non c'è: nell'app vuol dire «adesso».`                                                                  |
| Data di nascita         | selettore data del design system (mai nativo) | facoltativa; valore `14 maggio 2017`; giorni dopo oggi (Roma) non sceglibili; errore del server `Questa data è nel futuro: scegli un giorno fino a oggi.`                                                                                  |
| Scuola                  | campo nel riquadro unito                      | max 60                                                                                                                                                                                                                                     |
| Classe                  | metà sinistra                                 | max 20                                                                                                                                                                                                                                     |
| Orario                  | metà destra, apre un sotto-foglio             | valore `8:30–16:30`; vuoto se non c'è orario (§3.1)                                                                                                                                                                                        |
| Maestre                 | gruppo (§2)                                   |                                                                                                                                                                                                                                            |
| Vestiti                 | metà sinistra                                 | max 10                                                                                                                                                                                                                                     |
| Scarpe                  | metà destra                                   | max 10                                                                                                                                                                                                                                     |
| Note                    | area di testo                                 | max 300 (nuovo); sotto `Scrivi quello che serve a chi veste o accompagna {nome}. Niente informazioni sanitarie: qui non servono.` **(default: la tavola dice «chi la veste o la accompagna»; forma neutra perché non sappiamo il genere)** |
| «Togli {nome} dal Nest» | link rosso in fondo                           | solo chi organizza (`is_admin`), §3.2                                                                                                                                                                                                      |

I campi non accettano caratteri oltre il limite (`maxLength`). Spazi in testa e in coda tolti, spazi ripetuti uniti (come il database).

### §3.1 Sotto-foglio «Orario»

Campi di oggi: «Entra alle», «Esce alle» (selettori d'ora del design system), «Giorni» con le due scelte `Dal lunedì al venerdì` / `Dal lunedì al sabato`; «Togli l'orario» se c'è un orario **(default)**; «Fatto» chiude e scrive il valore nel campo. Errori di oggi: `Scegli anche l'ora d'uscita.`, `Scegli anche l'ora d'entrata.`, `L'uscita deve essere dopo l'entrata.`. Senza orario i giorni si salvano vuoti.

### §3.2 «Togli {nome} dal Nest»

Dialogo (`ConfirmDialog`): titolo `Togliere {nome} dal Nest?`; testo `Spariscono il suo profilo, la scuola, le maestre, le taglie, le note e la sua lista dei desideri. Impegni, cose da fare e scadenze restano, senza il suo nome.`; azioni `Togli {nome}` (rosso pieno) e `Annulla`. Riuscito: `/nest`, avviso `{nome} non è più nel Nest.`. Errore: il dialogo si chiude, avviso `Non siamo riusciti a togliere {nome}. Controlla la connessione e riprova.` (rete) o `Non siamo riusciti a togliere {nome} per un problema nostro. Riprova tra qualche minuto.` (server). Scrittura: `delete` su `household_members` (policy `household_members_delete`, solo `is_admin`). Le cancellazioni a cascata (profilo, maestre con il trigger di #529, lista desideri, occasioni, calendario scolastico) le fa già il database.

### §3.3 Salvataggio

Una chiamata a `save_child_profile` con lo stato completo. Campi non mostrati e da conservare così come sono: `pajama_size`, `school_note` (se l'orario resta; se si toglie l'orario si cancella anche la nota, regola del database), telefono e `id` di ogni maestra. Esiti:

| Esito               | Cosa vede l'utente                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| Riuscito            | foglio chiuso, avviso `Modifiche salvate`, pagina aggiornata senza ricaricare                            |
| `23505` colore      | foglio aperto, sotto il colore `Questo colore l'ha appena preso qualcun altro: scegline un altro.`       |
| `23514` data futura | foglio aperto, errore della data                                                                         |
| Rete (`status` 0)   | foglio aperto, avviso `Non siamo riusciti a salvare. Controlla la connessione e riprova.`                |
| Altro               | foglio aperto, avviso `Non siamo riusciti a salvare per un problema nostro. Riprova tra qualche minuto.` |

Durante il salvataggio «Salva» mostra il caricamento e non si preme due volte.

## §4 Computer (da 1280 px)

Come `computer/compleanni-e-scuola/04` (il secondo canvas ora c'è: supera il default 1 del piano): «← Il tuo Nest» sopra la cima (va a `/nest`), «Modifica» nella barra in alto; due colonne: a sinistra cima, chip e Scuola; a destra Taglie e Note **(default)**. Le righe «Calendario», «Settimana tipo» e «Giornate senza scuola» della tavola sono del calendario scolastico (dopo il lancio, issue a parte): A14 non le fa. Tra 900 e 1279 px la disposizione la decide il designer.

## §5 Dati

**Letti:** `household_members` (`id`, `name`, `color`, `kind`, `birth_date`; colori e nomi degli altri membri per `ColorChoice` e per l'autore delle taglie; `is_admin` di chi legge), `child_profiles` (colonne di contenuto, `sizes_updated_at` e le due nuove), vista `child_teachers` (`id`, `name`, `subject`, `phone`, `sort_order`). Si legge solo ciò che la pagina mostra o deve rimandare al salvataggio (LEZIONI).

**Scritti:** `save_child_profile` (RPC), `delete` su `household_members`.

**Nuovo (richiesta-db):**

1. `child_profiles.notes text` — note libere del figlio, spazi in testa e in coda tolti (gli a capo interni restano, al massimo 2 di fila), 1–300 caratteri, `null` se vuoto. Giustificazione privacy: «note libere brevi» è tra i campi ammessi; il testo d'aiuto ricorda di non scrivere dati sanitari. Mai in log, errori, analytics.
2. `child_profiles.sizes_updated_by_member_id uuid` — chi ha cambiato le taglie l'ultima volta; FK `(sizes_updated_by_member_id, household_id)` → `household_members (id, household_id)` `on delete set null (sizes_updated_by_member_id)`; scritta dal trigger insieme a `sizes_updated_at` (il membro di chi chiama), mai dall'app; `null` quando non ci sono taglie; i ruoli fidati (seed, test) possono impostarla.
3. `save_child_profile`: nuovo argomento `p_notes text default null` (stato completo come gli altri); la riga si cancella solo se anche le note sono vuote. Nessun codice di errore nuovo (`23514` per la lunghezza).
4. Tipi in `src/types/database.ts`; pgTAP: isolamento delle due colonne fra Nest A e B, autore scritto dal trigger e non dal client, `set null` quando l'autore esce, note che tengono viva la riga.

## §6 Dati di prova

Nest A (`SEED_HOME_A`): Sofia nata il 14 maggio 2017, scuola «Primaria «Gianni Rodari»», classe «4ª B», 8:30–16:30 lun–ven, maestre Elena (italiano, con telefono) e Paola (matematica, senza telefono), vestiti «9 anni · 134 cm», scarpe «33», pigiama «140», taglie aggiornate da Laura in settembre (data relativa: settembre dell'anno corrente, o dell'anno prima se oggi è prima di ottobre), note «Per danza serve il body rosa. Non le piacciono i maglioni che pungono.». Tommaso senza data, scuola, maestre, taglie e note (stato vuoto). Nest B (`SEED_HOME_B`): Paolo. Orologio fermato con `page.clock.pauseAt` al 18 novembre dell'anno del test quando serve l'età.

## §7 Test esistenti da toccare

`tests/e2e/profilo-figlio.spec.ts`, `tests/e2e/profilo-figlio-modifica.spec.ts`, `tests/e2e/percorso-casa-figlio-desideri.spec.ts`, `tests/visual/figlio.spec.ts`, `tests/a11y/figlio.spec.ts`, fixture `tests/fixtures/figlio.ts` e `figlio-visuale.ts`: righe della settimana, scadenza, riassunto desideri, pigiama e telefono delle maestre spariscono dalla pagina.
