# #544 · A11 Ricerca · dettagli del requisito

Analista, 28/12/2026. Si legge con la issue #544, che ha il requisito e i CA. Qui ci sono solo le tabelle lunghe: dati di prova, formati delle righe, testi, richiesta al database. Prima versione, parte A, senza animali.

## 1. Dati di prova dei CA

Orologio fermo a **mercoledì 17/11/2027, 15:52 di Roma** (`page.clock.pauseAt`, come #534 §11). «Tre mesi fa» = **17/08/2027, 00:00 di Roma**. Nest A del seed (`SEED_HOME_A`: Marco, Laura, Sofia, Tommaso), Nest B (`SEED_HOME_B`). Ogni test crea i suoi dati e li cancella nel `finally`.

| Sigla | Tipo     | Titolo                   | Quando                                                        | Luogo            | Per chi | Nest |
| ----- | -------- | ------------------------ | ------------------------------------------------------------- | ---------------- | ------- | ---- |
| E1    | impegno  | Nuoto Sofia              | ogni mercoledì 17:00–18:30, dal 17/11/2027 fino al 24/11/2027 | Piscina comunale | Sofia   | A    |
| E2    | impegno  | Saggio di nuoto          | sabato 11/12/2027 15:00–16:00                                 | Piscina comunale | Sofia   | A    |
| E3    | impegno  | Nuoto libero             | sabato 30/10/2027 10:00–11:00 (finito)                        | —                | Marco   | A    |
| E4    | impegno  | Nuoto estivo             | lunedì 16/08/2027 10:00–11:00 (oltre i tre mesi)              | —                | Marco   | A    |
| E5    | impegno  | Nuoto di agosto          | martedì 17/08/2027 10:00–11:00 (dentro i tre mesi)            | —                | Marco   | A    |
| E6    | impegno  | Nuoto Nest B             | giovedì 18/11/2027 17:00–18:00                                | —                | —       | B    |
| E7    | impegno  | Nuoto Laura, «Solo io»   | venerdì 19/11/2027 18:00–19:00, autrice Laura                 | —                | Laura   | A    |
| T1    | da fare  | Comprare cuffia da nuoto | senza data                                                    |                  |         | A    |
| T2    | da fare  | Iscrizione nuoto         | entro il 30/11/2027                                           |                  |         | A    |
| S1    | spesa    | Occhialini nuoto         |                                                               |                  |         | A    |
| D1    | scadenza | Rinnovo nuoto vecchio    | 16/08/2027 (oltre i tre mesi)                                 |                  |         | A    |
| D2    | scadenza | Rinnovo nuoto            | 17/08/2027 (dentro i tre mesi, passata)                       |                  |         | A    |
| M1    | membro   | Giulia                   | adulto del Nest B                                             |                  |         | B    |

E4, E5, E6, E7, D1, D2 si creano solo nei CA che li citano: con E1–E3, T1, T2, S1 i conti di «nuoto» sono 7 (4 + 2 + 1) come nella tavola.

## 2. Formati delle righe (telefono)

Tutte le date e le ore in `Europe/Rome`, con le funzioni di `src/lib/datetime.ts`.

| Caso                                   | Seconda riga                                                                  | Esempio                                           |
| -------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------- |
| Impegno di oggi, non finito            | `Oggi, <inizio>` + ` · <luogo>` se c'è                                        | `Oggi, 17:00 · Piscina comunale`                  |
| Impegno di un altro giorno, non finito | `<Giorno> <n> <mese>, <inizio>` + ` · <luogo>`                                | `Mercoledì 24 novembre, 17:00 · Piscina comunale` |
| Anno diverso da quello di oggi         | si aggiunge l'anno dopo il mese                                               | `Sabato 8 gennaio 2028, 10:00`                    |
| Impegno finito (`ends_at` < adesso)    | `<Giorno> <n> <mese> · finito` (senza ora né luogo); di oggi: `Oggi · finito` | `Sabato 30 ottobre · finito`                      |
| Impegno di tutto il giorno             | come sopra, senza l'ora                                                       | `Sabato 11 dicembre · Piscina comunale`           |

- Pallino a destra: il primo partecipante; senza partecipanti, l'autore; senza nessuno dei due, nessun pallino. Poi la freccia sottile B.
- Riga finita: titolo e seconda riga nel colore secondario (lo fissa il designer).
- Da fare, Scadenze, Spesa: seconda riga e azioni come oggi (#40, `model.ts`); la casella di Da fare resta (domanda 4).

## 3. Ordine

- Gruppi in «Tutto»: Impegni, Scadenze, Da fare, Spesa, Persone.
- Impegni: prima quelli non finiti, dal più vicino; poi quelli finiti, dal più recente. Al massimo 3 volte per serie e 20 righe (limiti di oggi), contati in quest'ordine.
- Pastiglie con i numeri: «Tutto» sempre prima; poi le altre con almeno un risultato, dal numero più alto; a parità, l'ordine di base Impegni, Spesa, Da fare, Scadenze, Persone. La pastiglia scelta resta anche a zero.

## 4. Testi (da mettere in `src/components/ricerca/messages/it.ts`)

| Chiave proposta             | Testo                                                                                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `field.placeholder`/`label` | `Cerca in casa`                                                                                                                           |
| `back`                      | `Indietro` (nome accessibile della freccia)                                                                                               |
| `clear`                     | `Cancella il testo` (nome accessibile della ⓧ)                                                                                            |
| `filters.label`             | `Filtra i risultati`                                                                                                                      |
| `filters.*`                 | `Tutto`, `Impegni`, `Spesa`, `Da fare`, `Scadenze`, `Persone`                                                                             |
| `recents.title`             | `Ricerche recenti`                                                                                                                        |
| `recents.clear`             | `Cancella` (nome accessibile `Cancella le ricerche recenti`) · toast `Ricerche recenti cancellate.` con `Annulla`                         |
| `window`                    | `Cerchi negli ultimi 3 mesi.` (domanda 1)                                                                                                 |
| `groups.*` (Tutto)          | `Impegni`, `Scadenze`, `Da fare`, `Spesa`, `Persone`                                                                                      |
| `count.*` (filtro scelto)   | `1 impegno`/`N impegni`, `1 scadenza`/`N scadenze`, `1 cosa da fare`/`N cose da fare`, `1 in spesa`/`N in spesa`, `1 persona`/`N persone` |
| `finished`                  | `finito`                                                                                                                                  |
| `today`                     | `Oggi`                                                                                                                                    |
| `empty.title`               | `Niente con «{testo}»`                                                                                                                    |
| `empty.titleInFilter`       | `Niente in {filtro} con «{testo}»` (domanda 3)                                                                                            |
| `empty.text`                | `Abbiamo cercato tra impegni, cose da fare, spesa e persone, anche nei mesi passati.`                                                     |
| `empty.addTodo`             | `Aggiungi «{testo}» alle cose da fare`                                                                                                    |
| `empty.addEvent`            | `Aggiungi «{testo}» come impegno`                                                                                                         |
| `error`                     | `Non siamo riusciti a cercare. Controlla la connessione e riprova.` · `Riprova`                                                           |
| `offline.browser`           | `Sei offline: la ricerca riparte appena torna la connessione.` (testo di oggi)                                                            |
| `offline.local` (blocco E)  | `Sei senza rete. Cerchiamo in quello che è salvato sul telefono: gli ultimi tre mesi.`                                                    |
| `offline.rest` (blocco E)   | `Sto cercando nel resto…`                                                                                                                 |
| annuncio nascosto           | quello di oggi (`resultsAnnouncement`)                                                                                                    |

`{testo}` è il testo pulito (`cleanSearchText`), al massimo 100 caratteri.

## 5. Richiesta al database (R-DB-1)

Nuova migrazione su `db/*` che sostituisce `public.search_household` (ultima versione: `20261210232624_deadlines_single_private_rule_functions.sql`). Firma, colonne restituite, controlli (`POST`, `42501`, `22023`), mascheramento e regole di «Solo io» restano uguali.

1. Costante nuova `c_past_months = interval '3 months'`. Inizio della finestra `v_floor_day := ((now() at time zone 'Europe/Rome')::date - c_past_months)::date` (es. 17/11/2027 → 17/08/2027).
2. **Impegni senza periodo:** `v_from := v_floor_day::timestamp at time zone 'Europe/Rome'` (oggi è `now()`), `v_to := now() + c_default_days` (invariato).
3. **Impegni e scadenze con periodo:** se `p_from < v_floor_day` si usa `v_floor_day`, senza errore; se dopo il taglio `p_to < v_floor_day`, nessuna riga di quel tipo. Il limite di 400 giorni si controlla sui valori ricevuti, come oggi.
4. **Scadenze senza periodo:** solo `due_date >= v_floor_day` (oggi tutte, anche passate).
5. **Da fare e Spesa:** invariati (solo da fare, solo da comprare).
6. **Ordine degli impegni:** `per_series` e `ranked` ordinano per `(r.ends_at < now())` (non finiti prima), poi per i non finiti `starts_at, ends_at` crescenti, per i finiti `starts_at` decrescente, poi `event_id`. `sort_index` segue questo ordine.
7. pgTAP: E4 escluso, E5 incluso; D1 esclusa, D2 inclusa; periodo che inizia prima di `v_floor_day` tagliato; periodo tutto prima: zero righe; ordine E1 (oggi), E1 (24/11), E2, E3; serie con 5 volte future e 2 passate: le 3 future; isolamento Nest B e «Solo io» di Laura come nei test di oggi, nei due versi.
8. Nessuna tabella, colonna o policy nuova. Tipi generati invariati (stessa firma).

Unico chiamante: `src/lib/search-household.ts` (pagina e fumetto della Ricerca). Le spec E2E esistenti `tests/e2e/ricerca-*.spec.ts` che contano su «nessun impegno passato» vanno riviste nella stessa ondata (LEZIONI: valore predefinito del database cambiato).

## 6. Pezzi condivisi (nella PR della pagina, branch `shared/ricerca`, regola del 21/12)

- `src/app/components.css`, `.campo-ricerca`: pulsante ⓧ dentro il campo (a destra, area di tocco ≥ 44 px), visibile solo con testo; si tolgono le regole di «Annulla» se non servono ad altri.
- `src/lib/app-routes.ts`, voce `/ricerca`: la testata del telefono con la freccia indietro D (per esempio `phone: { kind: "detail", fallback: "/oggi" }`), se il guscio la dà già; altrimenti la freccia la disegna la pagina con il componente della testata. Decide il coordinatore con lo sviluppatore.
- Blocco E (solo con la risposta A alla domanda bloccante): una funzione in `src/lib/` sul deposito di F7b (#691), da chiedere con `richiesta-condivisa` dopo l'unione di F7b.
