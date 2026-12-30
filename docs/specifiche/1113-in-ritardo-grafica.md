# #1113 · Riga «in ritardo» nel calendario di casa · specifica grafica

Designer, 28/12/2026. Requisito: `1113-in-ritardo.md` (citato con R1…R6 e CA-n). **Nessuna tavola disegna la riga**: l'aspetto qui sotto è ricavato dalle tavole del calendario (`telefono/app-fase-b/cb1-07`, `telefono/calendario-p12-16/08` e `14`, `computer/calendario/11`, `computer/calendario-p12-16/01`, chiaro e scuro) e dal linguaggio di A12 (`cb1-42`, `545-calendari-collegati-grafica.md`). Le scelte segnate **(designer)** sono mie e Francesco può cambiarle (§9). **Aggiornata il 30/12/2026** (§10): funzione `household_stale_calendar_accounts()` unita (#1284, #1122), account iCloud con il marchio «iCloud» (decisione del 30/12 nella issue), A12 e le icone dei servizi già su `main`.

## 1. Idea

La riga dice la stessa cosa dell'avviso «Non riusciamo ad aggiornare il calendario… Vedi gli impegni salvati alle 15:40» di `cb1-07` e `computer/11`: quello che vedi potrebbe essere vecchio. Per questo ha il **fondo dell'avviso d'errore** (`--color-allerta-fondo`, testo `--color-inchiostro`), lo stesso fondo di «In ritardo» e «Da ricollegare» in A12. Così la riga non sembra un impegno e non serve un colore nuovo. Si distingue dall'avviso della pagina per due cose: al posto dell'icona `wifi-off` c'è il segno del servizio, e il nome «Google di Laura» è in grassetto. Il rosso resta sull'icona, come negli avvisi.

È la proposta dell'analista nella issue (fondo come l'etichetta «In ritardo», freccia solo sulle righe mie), con una differenza: il testo è inchiostro e non rosso. Una frase intera in rosso a 14 px sarebbe più pesante dell'avviso d'errore vero.

## 2. Aspetto della riga (telefono e computer)

Contenitore: `ul.ritardi-calendari` con `aria-label` «Calendari collegati in ritardo», senza `role="alert"` né `aria-live` (R6). Una riga per account: `li > .ritardi-calendari__riga`.

- **Contenitore:** `display: grid`, `grid-template-columns: minmax(0, 1fr)`, `gap: var(--space-2)`, `margin: 0`, `padding: 0`, `list-style: none`.
- **Riga:** griglia `var(--size-icona-l) minmax(0, 1fr)`, `column-gap: var(--space-3)`, `align-items: start`, `padding: var(--space-3) var(--space-4)`, `border-radius: var(--radius-m)`, fondo `--color-allerta-fondo`, `min-height: var(--size-tocco)` (non `height`). Altezza a una riga: 48.
- **Icona:** `Icon name="google" | "outlook" | "icloud" size="l"` (P1 di A12; `icloud` è N3 della #36, §10), `--color-allerta`, `aria-hidden`. `margin-block-start: calc((max(var(--text-piccolo-line), var(--size-icona-l)) - var(--size-icona-l)) / 2)` (mai sotto zero; non `max()` con `--space-0`, che il browser scarta, #1309): a 100% è 0, col testo grande l'icona resta centrata sulla prima riga.
- **Testo:** `span.ritardi-calendari__testo`, 400 `--text-piccolo-*` (14/20, come gli avvisi dalla #1033), `--color-inchiostro`. `padding-block: calc((max(var(--size-icona-l), var(--text-piccolo-line)) - var(--text-piccolo-line)) / 2)` (2 px a 100%: la prima riga è centrata sull'icona).
- **Soggetto:** «{marchio} di {nome}» in `b`, `--weight-forte` (600), come il `lead` degli avvisi. Il resto della frase («è in ritardo: …», «non si aggiorna più: …») a 400. Il testo è uno solo: il nome accessibile non cambia.
- **Freccia (solo sulla riga mia):** terza colonna `var(--size-icona-m)`, `Icon name="chevron-right"` 20, `--color-inchiostro-2` (non `-3`: sul fondo rosato scende a 2,64:1), `aria-hidden`. `margin-block-start: max(calc((var(--size-icona-l) - var(--size-icona-m)) / 2), calc((var(--text-piccolo-line) - var(--size-icona-m)) / 2))`: 2 px a 100%, così il centro sta a 12 come quelli dell'icona e della prima riga; col testo grande resta centrata sulla prima riga.
- **Mai:** puntini, `white-space: nowrap`, ombre, bordi fissi, pastiglie «In ritardo» dentro la riga (la frase lo dice già).

Nessun movimento: le righe compaiono e cambiano insieme agli impegni, senza dissolvenza (R5).

## 3. Riga mia e riga di un altro adulto

|                     | Riga mia (`account_id` valorizzato)                                                                                                                                                                                                                                  | Riga di un altro adulto (`account_id` nullo)                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Elemento            | `a.ritardi-calendari__riga.ritardi-calendari__riga--link` (`next/link`) verso `/calendari-collegati/account/<id>` (la pagina dell'account di A12, che c'è già su `main`). Tutta la riga è il link. Colonne `var(--size-icona-l) minmax(0, 1fr) var(--size-icona-m)`. | `div.ritardi-calendari__riga`, due colonne, nessun `tabindex`, nessun `role`. |
| Nome accessibile    | Il testo visibile («Google di Laura è in ritardo: impegni aggiornati alle 14:20.»): niente `aria-label`.                                                                                                                                                             | —                                                                             |
| Freccia             | sì (`chevron-right`)                                                                                                                                                                                                                                                 | no                                                                            |
| Testo               | non sottolineato, `color: inherit`, `text-decoration: none` (la freccia dice che si apre, come le righe di `ListRow`)                                                                                                                                                | uguale                                                                        |
| Passaggio del mouse | in `@media (hover: hover)`: filo interno `box-shadow: inset 0 0 0 var(--border-medio) var(--color-allerta)` (il contorno del vecchio `.avviso--errore`), transizione `box-shadow` in `--durata-rapida`. Il fondo non cambia: non c'è un token più scuro del rosato.  | nessun cambio, `cursor: default`                                              |
| Premuto (`:active`) | come il passaggio del mouse, anche al tocco; nessuno spostamento né ridimensionamento.                                                                                                                                                                               | nessuno                                                                       |
| Fuoco               | anello globale (`--border-fuoco` `--color-fuoco`, distanza `--space-half`), che segue il raggio `--radius-m`. Sta sul fondo della pagina, non sul rosato.                                                                                                            | non riceve il fuoco (CA-4)                                                    |
| Senza rete          | resta un link attivo (la pagina dell'account si apre con i dati letti, A12 §8).                                                                                                                                                                                      | uguale                                                                        |

## 4. Più righe

- Ogni account ha la sua riga, una sotto l'altra, `--space-2` tra loro, nell'ordine di R2 (prima le mie). Nessun limite e nessuna riga riassuntiva (decisione 6).
- Righe mie e degli altri si mescolano solo nell'ordine: le mie stanno sempre in cima, quindi le righe con la freccia vengono prima di quelle senza.
- Esempio a 390, chiaro, visto da Marco (CA-15): riga «**Outlook di Marco** non si aggiorna più: impegni aggiornati ieri alle 18:20.» con la freccia; 8 px sotto, riga «**Google di Laura** è in ritardo: impegni aggiornati alle 14:20.» senza freccia. A 390 ogni frase va su due righe (riga alta 68: 12 + 2 + 40 + 2 + 12): due righe di ritardo occupano 144 px.
- Dati e testo uguali in Settimana e in Giorno: un solo componente (`LinkedCalendarDelays`).

## 5. Posizione e distanze

Le pagine `.settimana` e `.giorno` mettono già `--space-4` tra i loro figli: il contenitore è un figlio in più e non ha margini propri.

| Vista                                  | Sopra                                                                               | Sotto                                                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Telefono, Settimana (elenco e corsie)  | `--space-4` da «Manda la settimana» o dall'avviso di pagina (errore o senza rete)   | la prima testa del giorno, le corsie o il vuoto «Una settimana tutta libera», con le loro distanze di A4 |
| Telefono, Giorno                       | `--space-4` dalla riga «chi vedi» o dall'avviso d'errore                            | `--space-4`, poi «Tutto il giorno» o l'area delle ore (o il vuoto del giorno)                            |
| Computer (da 900 px e alta almeno 600) | `--space-4` dall'`Alert` d'errore, se c'è; altrimenti è il primo elemento del corpo | `--space-4`, poi la barra della vista                                                                    |

- **Giorno sul telefono:** l'area delle ore prende l'altezza che resta e tiene almeno tre ore (538 §2.2). Con molte righe o col testo grande, se non ci stanno più tre ore scorre la pagina, come già succede sugli schermi bassi. Nessuna regola nuova.
- **Computer:** larga quanto il corpo (come l'`Alert` di `computer/11`), anche col pannello aperto e con le strisce del fine settimana. A 1280 la frase sta su una riga (riga alta 48). Nessun cambio tra Settimana con le ore, corsie e Giorno a colonne.
- **Tablet in verticale (fino a 899 px):** la forma del telefono, nella colonna della pagina.

## 6. Stati

- **Nessun account fermo, periodo passato, filtro che li esclude:** niente, né righe né contenitore (CA-8). Nessuno spazio vuoto: il contenitore non c'è nel DOM.
- **Caricamento (prima lettura e cambio di periodo):** nessuno scheletro proprio (R5), le righe seguono gli impegni. Periodo mai letto: lo scheletro di A4 e nessuna riga. Periodo già letto: le righe della lettura salvata di quel periodo, mai quelle di un altro periodo (R2, CA-14).
- **Lettura delle righe fallita:** nessuna riga e nessun messaggio (CA-16).
- **Errore degli impegni dopo una lettura:** avviso d'errore di A4 sopra, righe della lettura precedente sotto (CA-18).
- **Senza rete:** avviso offline in cima (sticky), righe dell'ultima lettura salvata, la riga mia resta un link.
- **Settimana o giorno vuoto:** righe sopra lo stato vuoto (CA-9).
- **Successo, disabilitato:** non esistono, perché la riga non ha azioni proprie e non si disattiva.

## 7. Tema scuro

Solo ruoli della tavolozza, nessun colore nuovo: fondo `--color-allerta-fondo` scuro, icona `--color-allerta` scuro, testo `--color-inchiostro`, freccia `--color-inchiostro-2`, anello `--color-fuoco`. Sul fondo della pagina scura il rosato scuro si stacca poco (1,19:1), come gli avvisi di A4 al buio: il testo e l'icona dicono la riga, il fondo non è l'unico segno.

## 8. Accessibilità

**Contrasti** (WCAG 2.1, chiaro / buio):

| Coppia                                                               | Chiaro  | Buio    |
| -------------------------------------------------------------------- | ------- | ------- |
| `--color-inchiostro` su `--color-allerta-fondo` (testo)              | 13,92:1 | 13,34:1 |
| `--color-allerta` su `--color-allerta-fondo` (icona, filo del mouse) | 5,78:1  | 7,58:1  |
| `--color-inchiostro-2` su `--color-allerta-fondo` (freccia)          | 5,18:1  | 7,95:1  |
| `--color-fuoco` su `--color-carta` (anello)                          | 11,86:1 | 16,65:1 |

Il fondo della riga su `--color-carta` (1,13:1 / 1,19:1) è sotto 3:1 come tutti gli avvisi: la riga non è un controllo riconoscibile solo dal fondo (il link ha testo e freccia).

**Ordine del fuoco.**

- Telefono, Settimana: … «Vedi a corsie» → «Manda la settimana» → «Riprova» dell'avviso (se c'è) → righe mie in ordine → teste dei giorni passati e righe degli impegni (CA-22). Le righe degli altri non si fermano.
- Telefono, Giorno: … pallini → «Vedi a colonne» → «Riprova» (se c'è) → righe mie → «Tutto il giorno» → area delle ore.
- **Computer:** l'ordine segue quello visivo (WCAG 2.4.3): barra in alto → «Riprova» dell'`Alert` (se c'è) → righe mie → barra della vista (‹ ›, «Oggi», «Manda la settimana», …) → contenuto. Qui le righe vengono **prima** di «Manda la settimana», perché ci stanno sopra (R2). R6 descrive l'ordine del telefono, e CA-22 si prova solo a 390. Vedi §9, punto 3.

**Aree di tocco.** La riga mia è alta almeno 44 (48 a una riga, 68 a due) e larga quanto la colonna. Tra due righe ci sono 8 px che non si toccano. Le aree non si sovrappongono.

**Testo al 200%.** Il testo va a capo dentro la sua colonna, mai tagliato né con i puntini. Icona e freccia restano nelle loro colonne, in alto, centrate sulla prima riga (formule `max()` del §2). Non serve una query di contenitore: le colonne fisse (24 + 20 + due distanze da 12) e il padding (16 per lato) restano in px e lasciano al testo circa 242 px a 390, cioè circa 17 caratteri per riga al 200%. Una frase di 60 caratteri va su quattro righe: la riga di ritardo è alta circa 184 (4 × 40 più 24 di padding). La pagina non scorre di lato.

**Lettori di schermo.** `ul` con nome «Calendari collegati in ritardo» e il numero di voci; ogni `li` si legge con la sua frase. Nessun annuncio al cambio di periodo: l'annuncio `aria-live` di A4 («16–22 novembre, 12 impegni») non cambia.

## 9. Pezzi nuovi, richiesta condivisa e domande

**Pezzo nuovo (definito in `componenti.md`, sezione «Riga «in ritardo» dei calendari collegati (#1113)»):** classi `.ritardi-calendari`, `__riga`, `__riga--link`, `__testo`, `__freccia`, in una sezione propria in coda a `src/app/components.css`. Non deriva da `.avviso`: la query del contenitore `avviso` (sotto 18rem) manderebbe la freccia sotto il testo col testo grande. Serve solo al calendario, quindi va nella PR della pagina su un branch `shared/<pagina>`, per esempio `shared/calendario-in-ritardo` (regola del 21/12), non in una richiesta condivisa separata. Le icone `google`, `outlook` e `icloud` e la pagina dell'account di A12 sono già su `main` (§10): nessuna dipendenza aperta. Nessun token nuovo, nessuna icona nuova (`chevron-right` c'è già).

**Testi nuovi:** nessuno oltre a R3 e al nome del contenitore (R6), tutti in `messages/it.ts`.

**Scelte aperte per Francesco (nessuna bloccante, vale la scelta scritta):**

1. **Fondo rosato** (designer): come gli avvisi d'errore del calendario. In alternativa il fondo grigio degli avvisi informativi (`--color-carta-2`, icona inchiostro), più tranquillo ma meno legato a «In ritardo» di A12.
2. **Testo inchiostro con il nome in grassetto** (designer): l'analista proponeva il testo come l'etichetta, cioè rosso. Il rosso resta sull'icona.
3. **Ordine del fuoco da computer** (scostamento da R6, deciso dal coordinatore nella revisione della PR #1123, modificabile da Francesco): le righe stanno sopra la barra della vista, quindi il fuoco ci arriva prima di «Manda la settimana». Seguire R6 alla lettera vorrebbe dire un ordine del fuoco diverso da quello che si vede, che WCAG 2.4.3 non ammette.

## 10. Aggiornamento del 30/12/2026: dati della funzione e iCloud

Il disegno dei §2–§8 non cambia. Qui c'è solo come i campi di `household_stale_calendar_accounts()` (#1284, #1122) diventano la riga, e il terzo servizio.

| Campo della funzione | Nella riga                                                                                                                                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account_id`         | valorizzato: riga mia, `a.ritardi-calendari__riga--link` con la freccia verso `/calendari-collegati/account/<account_id>`; nullo: riga di un altro adulto, `div` senza freccia né fuoco (§3, CA-4) |
| `member_id`          | `{nome}` (nome del membro letto con il Nest) e filtro delle persone (R2)                                                                                                                           |
| `provider`           | icona e `{marchio}`: `google` → `google` «Google», `outlook` → `outlook` «Outlook», `icloud` → `icloud` «iCloud»                                                                                   |
| `status`             | `temporary_error` → «è in ritardo», `reconnect` → «non si aggiorna più» (R3). L'aspetto è lo stesso per i due stati                                                                                |
| `last_synced_at`     | valorizzato: «impegni aggiornati {quando2}»; nullo: «gli impegni non sono ancora arrivati» (R3, CA-6)                                                                                              |

- **Tipi generati.** In `src/types/database.ts` `account_id` e `last_synced_at` risultano `string`, ma la funzione li manda nulli (per gli altri adulti e per gli account mai aggiornati). Il componente li legge come `string | null` in un solo punto di conversione, come per le righe mascherate (LEZIONI, «Righe mascherate con tipi generati `string`»). Una riga senza `account_id` non diventa mai un link verso `/calendari-collegati/account/null`.
- **iCloud.** Stessa riga di Google e Outlook: icona `icloud` 24 (la nuvola di N3 della #36, già in `icon-paths.ts`) in `--color-allerta`, marchio scritto «iCloud» con la «i» minuscola anche a inizio frase, perché è un nome proprio. Il testo viene da `calendariCollegati.icloud.service` di `messages/it.ts` (#1285). Se la #36 non ha ancora aggiunto `icloud` a `PROVIDER_NAME` e `PROVIDER_ICON` di `src/components/calendari-collegati/model.ts`, li aggiunge la PR di questa pagina (solo aggiunta): così la riga e A12 usano la stessa corrispondenza servizio → nome → icona.
- **Testi d'esempio iCloud** (R3, nessun testo nuovo): «iCloud di Laura è in ritardo: impegni aggiornati alle 14:20.», «iCloud di Laura non si aggiorna più: gli impegni non sono ancora arrivati.» «iCloud» è lungo quanto «Google»: a 390 la frase sta su due righe (riga alta 68), a 1280 su una (48), come nel §4 e nel §5.
- **Ordine:** quello della funzione, che è già quello di R2 (prima chi guarda). La pagina non riordina; toglie solo le righe escluse dal filtro e dal periodo.
- **Tema scuro e accessibilità:** come §7 e §8. L'icona `icloud` ha gli stessi contrasti delle altre (5,78:1 in chiaro, 7,58:1 al buio) ed è decorativa: il nome del servizio è nel testo.
- **Prova in più consigliata** (per l'analista e il tester, non è un criterio della issue): un account iCloud finto in `temporary_error` dà una riga «iCloud di {nome} è in ritardo: …» con l'icona `icloud`.
