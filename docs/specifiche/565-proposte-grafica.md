# #565 · B6 Proposte · specifica grafica

Designer, 10/12/2026. Qui c'è solo quello che le tavole non dicono: differenze tra le tavole, disposizione, componenti nuovi, stati, testi, tema scuro, accessibilità. Requisito, rotte e dati sono nella issue (citata con «punto» e «CA»). Le tavole sono a 2x: le misure qui sotto sono già divise per 2. La decisione D10 (chi vede le proposte) è ancora aperta: la grafica è per il default, proposte visibili a tutti gli utenti con account e senza nome.

Le parti segnate **[L1]…[L5]** vengono dal parere di `legale-privacy` (commento 7584289723 nella #565) e **aspettano l'approvazione di Francesco**. Sono disegnate qui per non rifare il lavoro: si sviluppano solo dopo l'approvazione, e i loro testi restano fuori da `messages/it.ts` finché non sono approvati (LEZIONI: «valore non approvato»).

## 1. Tavole e differenze

| Rotta                         | Telefono                                      | Computer (1280)                    |
| ----------------------------- | --------------------------------------------- | ---------------------------------- |
| `/impostazioni/proposte`      | `componenti/ap1-03`; al buio `p12-16/09`      | `novita-proposte-sfondi-p12-16/04` |
| foglio «Proponi una funzione» | `componenti/ap1-04`                           | `05` (finestra al centro)          |
| `…/proposte/mie`              | `funzioni-fase-c/cc1-42`                      | `07` (vuoto)                       |
| `…/proposte/[id]`             | `cc1-43`, `cc1-44` (`not_now`)                | `06`                               |
| `/impostazioni/anteprima`     | `cc1-45`                                      | non disegnata: §2                  |
| etichetta e avviso            | `cc1-46` (solo «Dentro la funzione in prova») | non disegnati: come il telefono    |

Al buio c'è solo l'elenco del telefono (`09`); le tavole in `computer/…/scuro-derivato/` non sono approvate una per una: vale la tavolozza (§6).

Differenze tra le tavole e come si risolvono:

1. **Frase sotto «Proposte» in `ap1-03`:** la prima riga è grigia, le altre scure. È un errore di disegno: `09` e `04` la fanno tutta `--color-inchiostro-2`. Vale tutta grigia.
2. **`cc1-42`, «ricevuta» con 12 voti pieni:** vale il requisito. Una `received` ha 1 voto (quello automatico dell'autore), pulsante pieno e disattivato (§3.1).
3. **Computer `06` non ha il voto accanto al titolo né la riga «{Area} · proposta da una famiglia».** Default: ci sono, come sul telefono (requisito punto 5): voto 52 × 60 a sinistra dell'`h1`, riga sotto. Senza, da computer non si vota dal dettaglio. Domanda 1 in §9.
4. **`cc1-42`, «Se non ne hai ancora»** è la didascalia della tavola, non un testo dell'app. Il vuoto sostituisce l'elenco; la frase «Le tue proposte…» resta sotto (telefono) o sotto il titolo (computer), come nel pieno.
5. **«Le mie proposte» sul telefono** manca in `ap1-03`: c'è, come `04` (domanda 6 del requisito), §2.
6. **Lampadina:** le tavole la disegnano con i raggi, che Lucide 0.460.0 non ha. Si usa `lightbulb` (richiesta nella issue), senza disegnare icone nuove.
7. **`cc1-46`, «Se la prova finisce…»:** fuori da B6 (domanda 11).
8. **Pulsante del vuoto di «Le mie»:** «Suggerisci una funzione» sul telefono, «Proponi» sul computer, come le tavole e il requisito.

## 2. Disposizione

### Telefono (fino a 899 px, o alta meno di 600)

- **Testata di dettaglio di F5** su tutte e quattro le rotte, senza `phone.title`: il titolo è l'`h1` della pagina. Freccia D a sinistra (ripieghi nel requisito). Sull'elenco, a destra, **«+ Proponi»**: azione scritta, icona `plus` 24 e testo 600 `--text-controllo-*` sottolineato (`--border-link`, `--space-link`), `--space-1` tra icona e testo, area 44 di altezza, `aria-haspopup="dialog"`. Serve una variante di `BarAction` con il testo visibile (§8, C1).
- **Filtri:** `ChipGroup scroll` (`ChipScroll`), sotto la frase a `--space-4`, l'ultima pastiglia sfuma. Pastiglie a scelta singola con `aria-pressed`; nome del gruppo «Filtra le proposte».
- **Righe** `.riga-proposta` (§3.3), `--space-4` sotto i filtri.
- **«Le mie proposte»:** `a.btn-link` dopo l'ultima riga (o dopo il vuoto), `--space-6` sopra. C'è con qualsiasi filtro.
- **Dettaglio:** testa `.proposta-testa` (§3.3), descrizione a `--space-6`, poi `h2` «A che punto è» `--text-titolo-sezione-*` 700 a `--space-10` e le tappe (§3.2). `not_now`: `h2` «Perché, dal team» a `--space-10`, riquadro della nota, frase sotto.
- **Anteprima (`cc1-45`):** riga ferma con `star`, titolo, riga sotto e `Toggle` (`ListRow` ferma con `trailing`, come 551 §2); «Che cosa vuol dire» con le quattro righe ferme (icone 24 nude `check`, `check`, `triangle-alert`, `shield-check` in `--color-inchiostro`, mai rosso); frase finale `--color-inchiostro-2`.
- **Ingressi in Impostazioni:** due `ListRow` con `arrow`: «Proposte» (`lightbulb`) e, subito sotto, «Gruppo di anteprima» (`star`), nella posizione «se esiste» di `551-impostazioni.md` §2. Nessuna riga sotto il titolo.
- **Fondo pagina:** `--space-10` più l'area sicura (non c'è la barra in basso).

### Tablet in verticale (768–899 px)

La pagina del telefono in una colonna di `--size-colonna-tablet` al centro, come 551. Testi del telefono («con un tocco»).

### Computer (da 900 px e alta almeno 600)

Griglia `.impostazioni` di 551 §2: elenco a sinistra, colonna di `--size-colonna-media` a destra, barra in alto «Impostazioni».

- **Elenco a sinistra:** le voci «Proposte» (`lightbulb`) e «Gruppo di anteprima» (`star`), senza riga sotto. «Proposte» è scelta su `/impostazioni/proposte` con `aria-current="page"` e, con lo stesso aspetto, su `…/mie` e `…/[id]` con `aria-current="true"` (LEZIONI). «Gruppo di anteprima» è scelta sulla sua rotta.
- **Elenco (`04`):** `h1` della colonna come 551 §2, frase «… con un clic …». Fila dei filtri: le pastiglie a sinistra (`ChipGroup scroll`, `minmax(0, 1fr)`) e a destra «Proponi» pulsante primario piccolo (`Button` `small`, icona `plus`), `gap: var(--space-4)`, allineati al centro. La barra in alto non ha azioni: «+ Proponi» della testata non c'è. Tra 900 e 1279 px la colonna è più stretta: le pastiglie scorrono e il pulsante resta intero a destra.
- **Dettaglio e «Le mie» (`06`, `07`):** in cima alla colonna il link **«← Proposte»** verso `/impostazioni/proposte` (CA-32): `a` con `arrow-left` 20 e testo 600 `--text-controllo-*` `--color-inchiostro`, senza sottolineatura, area alta 44, `--space-4` sotto. Mouse: testo sottolineato (`--border-link`), niente fondo. Classe nel modulo della pagina (`.proposte__indietro`).
- **Dettaglio:** `h1` con la misura dell'`h1` della colonna (non quella più piccola del telefono), voto a sinistra (differenza 3).
- **Anteprima (non disegnata):** la colonna di destra con il contenuto del telefono, senza «← Proposte» (è una voce dell'elenco). La riga dell'interruttore va da bordo a bordo della colonna; «Che cosa vuol dire» uguale.
- **Finestra «Proponi una funzione» (`05`):** `Sheet` nella forma da computer, larghezza `--size-finestra`. Piede come la tavola: a destra «Annulla» secondario (bordo) e «Manda» primario, `gap: var(--space-3)`. Titolo e X restano quelli del `Sheet` da computer di oggi; la tavola li disegna con il titolo a sinistra e la X a destra: è una differenza di tutte le finestre, la decide il guscio (non questa pagina).

## 3. Componenti nuovi

### 3.1 `VoteButton` (pulsante del voto) · nuovo, `richiesta-condivisa` C2

Una sola misura in tutte le tavole (elenco, «Le mie», dettaglio, computer): la «misura grande» del requisito non esiste.

- `button.voto`: `inline-size` almeno `--size-azione` (52), `min-height: calc(var(--size-azione) + var(--space-2))` (60), `padding: var(--space-2) var(--space-1)`, raggio `--radius-pulsante`. Colonna centrata senza spazio: `chevron-up` 20 (`.icona`) sopra il numero. Numero 700 `--text-corpo-forte-size` / `--text-corpo-forte-line`, `font-variant-numeric: tabular-nums`, migliaia con il punto («1.234»). Con numeri lunghi o testo grande il pulsante si allarga, non taglia.
- Transizione solo di `background-color` e `color`, `--durata-rapida`; il numero cambia senza animazione.

| Stato                                           | Aspetto                                                                                                                                                                                                                                                                                     | Attributi                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Non votato                                      | fondo trasparente, `box-shadow: inset 0 0 0 var(--border-sottile) var(--color-filo-2)`, freccia e numero `--color-inchiostro`                                                                                                                                                               | `aria-pressed="false"`                     |
| Votato                                          | fondo `--color-pieno`, freccia e numero `--color-latte`, senza bordo                                                                                                                                                                                                                        | `aria-pressed="true"`                      |
| Mouse (`hover: hover`) e premuto                | non votato: fondo `--color-carta-2`; votato: `--color-azione`. Nessuno spostamento                                                                                                                                                                                                          | —                                          |
| Fuoco                                           | anello globale (`--color-fuoco`, offset `--space-half`)                                                                                                                                                                                                                                     | —                                          |
| Salvataggio                                     | aspetto e numero del nuovo stato subito; altri tocchi ignorati; nessuna rotella                                                                                                                                                                                                             | `aria-busy="true"`                         |
| Non riuscito                                    | torna com'era (stato e numero) e compare il `Toast` d'errore (§5)                                                                                                                                                                                                                           | —                                          |
| Disattivato (`received`, `released`, `not_now`) | **stesso aspetto** del votato o non votato (pieno se hai votato), senza mouse né premuto, `cursor: default`. Niente `--opacity-disabilitato`: `cc1-42` e `cc1-44` lo disegnano pieno di colore, perché qui è prima di tutto un conteggio. Eccezione dichiarata alla regola del disabilitato | `disabled`, `aria-pressed` secondo il voto |

**Nome accessibile:** comincia con il testo visibile (LEZIONI, axe). Il numero è visibile, il resto in `VisuallyHidden`: «214 voti. Vota «La spesa divisa per negozio»» (con 1: «1 voto. Vota «…»»). Il nome non cambia con lo stato: lo stato lo dice `aria-pressed`. Il disattivato ha lo stesso nome; il lettore aggiunge «non disponibile». Nessuna regione `aria-live` per il numero.

### 3.2 `StatusSteps` (tappe di «A che punto è») · nuovo, C3

- `ol` con `aria-labelledby` sull'`h2` «A che punto è». Ogni tappa: griglia `var(--size-icona-l) minmax(0, 1fr)`, `gap: var(--space-5)`, `--space-6` tra le tappe, icona allineata alla prima riga.
- Icona 24 (`.icona--l`) nuda in `--color-inchiostro`: raggiunta `circle-check`, non raggiunta `clock`, `not_now` `x`. Tutte `aria-hidden`.
- Etichetta 400 `--text-controllo-*` `--color-inchiostro`; sotto, 400 `--text-corpo-size` con interlinea `--text-corpo-forte-line`, `--color-inchiostro-2`: «{g mese}» e, se c'è, « · «{nota}»» (va a capo, mai tagliata). Non raggiunta: sotto solo «Ti avvisiamo quando arriva» sull'ultima, niente sulle altre.
- Per chi non vede le icone: dopo l'etichetta di una tappa non raggiunta, «, non ancora» in `VisuallyHidden`.
- Le date usano le funzioni di `src/lib/` («12 agosto», con l'anno solo se non è l'anno corrente, come «{mese}» nel requisito).

### 3.3 Classi della pagina (modulo CSS della pagina)

- **`.riga-proposta`** (elenco e «Le mie»): `li` con griglia `var(--size-azione) minmax(0, 1fr)`, `gap: var(--space-3)`, `align-items: start`, `padding-block: var(--space-riga)`, filo `--border-sottile` `--color-filo` tra le righe (non dopo l'ultima). A sinistra il `VoteButton`, a destra **`a.riga-proposta__titolo`** verso il dettaglio: titolo 400 `--text-sottotitolo-*` `--color-inchiostro`, sotto lo stato 400 `--text-corpo-*` `--color-inchiostro-2`. Niente freccia B (le tavole non l'hanno). Il link copre tutta la colonna del testo e l'altezza della riga (`::before`), mai il voto: nessun controllo dentro un altro. Mouse e premuto sul link: fondo della riga `--color-carta-2` / `--color-premuto` da bordo a bordo della pagina (`:has()`, come le righe B), il voto tiene il suo stato.
- **`.proposta-testa`** (dettaglio): stessa griglia; a destra `h1` (telefono 700 `--text-titolo-sezione-*`, come `cc1-43`; computer §2) e sotto la riga «{Area} · proposta da una famiglia» 400 `--text-corpo-*` `--color-inchiostro-2`, `--space-1` sopra. Senza area: «Proposta da una famiglia».
- **`.proposta-nota`** («Perché, dal team»): riquadro `--border-sottile` `--color-filo-2` (inset), raggio `--radius-l`, `padding: var(--space-4)`, fondo trasparente, testo 400 `--text-sottotitolo-*` `--color-inchiostro` tra «». Frase sotto 400 `--text-nota-*` `--color-inchiostro-2`, `--space-2` sopra.

### 3.4 Vuoto in riquadro · `EmptyState variant="card"` · nuovo, C4

Da `cc1-42` e `07` (lo userà anche il vuoto di Novità, `cc1-40`, se uguale). Riquadro `--border-sottile` `--color-filo-2` (inset), raggio `--radius-l`, `padding: var(--space-4)`, fondo trasparente; dentro, in colonna e a sinistra: icona nuda 24 (`lightbulb`), `--space-4`; titolo `h2` 700 `--text-sottotitolo-*`; testo 400 `--text-corpo-*` `--color-inchiostro-2`, `--space-1` sopra; azione facoltativa, pulsante secondario (filo d'inchiostro, alto `--size-azione`, larghezza del testo), `--space-5` sopra. Il riquadro non è cliccabile (non è il vuoto «box»).

### 3.5 Anteprima: `Tag` e `PreviewNotice` · C5

- **Etichetta in Spazi:** `Tag` grigio 2.0 (`.tg2`): fondo `--color-carta-2`, testo 600 `--text-tag-*` `--color-inchiostro-2`, `min-height` 24, raggio `--radius-xs`, `padding-inline: var(--space-2)`. Nella riga di Spazi sta tra il testo e la freccia B, al centro in altezza, `--space-3` per lato; con il testo grande scende sotto il titolo. È testo dentro il link della riga (nome «Spesa per negozio Anteprima …»): non serve altro. Se `Tag` non è ancora 2.0 (oggi `.etichetta` ha il fondo `--color-carta`), lo aggiorna C5.
- **`PreviewNotice`:** in cima alla funzione in prova, sotto il suo `h1`, `--space-4`. Avviso bordato: fondo, filo e raggio come nella descrizione unica di `.avviso--bordato` in `.claude/skills/design-system/riferimento/componenti.md` («Pezzi condivisi di B6 · Proposte», `Alert bordered`), icona `star` nuda in `--color-inchiostro`, testo «Anteprima. «{nome}» è in prova da voi fino al {g mese}. Può cambiare.» (peso normale, come `cc1-46`), `role="note"`. Serve `bordered` di `Alert` anche con `info` (oggi solo con `offline`).
- **Le due risposte**, `--space-3` sotto l'avviso, `gap: var(--space-4)`, in un `div role="group"` con nome «Com'è andata la prova»:
  - Senza risposta (la tavola): «Va bene così» pulsante quieto piccolo (fondo `--color-carta-2`, alto 40, area 44); «C'è un problema» `btn-link`.
  - Risposta data: il pulsante scelto ha `aria-pressed="true"` e diventa una pastiglia piena: fondo `--color-pieno`, testo `--color-latte`, icona `check` 20 prima del testo, senza sottolineatura, stessa altezza e padding del quieto. L'altro torna al suo aspetto e ha `aria-pressed="false"`. Toccare il già scelto non fa niente; toccare l'altro sposta la risposta. Mentre salva: `aria-busy` sul gruppo, il nuovo stato si vede subito; errore: torna com'era e `Toast` (§5).

## 4. Stati

| Pagina o parte   | Stato                         | Cosa si vede                                                                                                                                                                                                                                                                                                                                                            |
| ---------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Elenco           | Caricamento                   | Testata, `h1`, frase, filtri e «Le mie proposte» subito (testi fissi). Al posto delle righe 6 righe `.skeleton`: rettangolo 52 × 60 con `--radius-pulsante` e due barre (70% e 30%). `aria-busy="true"` sulla lista e «Caricamento in corso» nascosto. Cambio di filtro: la pastiglia scelta cambia subito, le righe tornano scheletro. Mai la rotella a pagina intera. |
|                  | Vuoto del filtro              | `EmptyState variant="card"` con `lightbulb`, testi in §5; solo «Le più votate» ha l'azione («Suggerisci una funzione» / computer «Proponi», apre il foglio). «Le mie proposte» resta sotto.                                                                                                                                                                             |
|                  | Errore di lettura             | `PageError` con i testi standard e «Riprova» al posto di filtri e righe (CA-30); `h1` e frase restano sopra, «+ Proponi» resta.                                                                                                                                                                                                                                         |
|                  | Senza rete                    | `Alert variant="offline"` fermo in cima (telefono sotto la testata, computer in cima alla colonna) con il testo di §5. Voto e «Manda» restano attivi; se non partono, errore di rete. Pagina mai caricata: errore di lettura.                                                                                                                                           |
| Voto             | tutti                         | §3.1.                                                                                                                                                                                                                                                                                                                                                                   |
| Foglio «Proponi» | Aperto                        | Fuoco nel titolo (`data-autofocus`). «Ringraziami con il nome» spento.                                                                                                                                                                                                                                                                                                  |
|                  | Al limite dei caratteri       | Con 80 nel titolo o 500 nel racconto compare l'aiuto sotto il campo (§5), grigio, non errore; sparisce sotto il limite.                                                                                                                                                                                                                                                 |
|                  | Titolo vuoto                  | Errore del campo sotto il titolo (`.campo--errore`, `circle-alert`), `aria-invalid="true"`, fuoco sul titolo. Sparisce al primo carattere.                                                                                                                                                                                                                              |
|                  | Invio                         | «Manda» con la rotella (`aria-busy`, larghezza invariata), il foglio non si chiude, X e «Annulla» restano attivi ma non annullano la richiesta già partita.                                                                                                                                                                                                             |
|                  | Riuscito                      | Il foglio si chiude, si arriva su «Le mie proposte» con la nuova in cima; fuoco sull'`h1`; `Toast` «Mandata. La leggiamo entro il {g mese}.» senza «Annulla».                                                                                                                                                                                                           |
|                  | Errore (rete, server, limite) | Il foglio resta con il testo; `Alert variant="errore"` in cima al corpo del foglio con il testo del requisito, `role="alert"`, prende il fuoco.                                                                                                                                                                                                                         |
| «Le mie»         | Caricamento                   | `h1` e frase subito; 3 righe a scheletro come l'elenco.                                                                                                                                                                                                                                                                                                                 |
|                  | Vuoto                         | `EmptyState variant="card"` (`cc1-42`, `07`).                                                                                                                                                                                                                                                                                                                           |
|                  | Errore                        | `PageError` sotto l'`h1`.                                                                                                                                                                                                                                                                                                                                               |
| Dettaglio        | Caricamento                   | Rettangolo del voto e due barre al posto del titolo, una barra per la riga sotto, tre per la descrizione; `h2` «A che punto è» subito e 4 tappe a scheletro (cerchio 24 e due barre).                                                                                                                                                                                   |
|                  | Non trovata                   | Pagina «non trovata» di A23 #556.                                                                                                                                                                                                                                                                                                                                       |
|                  | Errore                        | `PageError`; sul computer nella colonna, con «← Proposte» sopra.                                                                                                                                                                                                                                                                                                        |
| Anteprima        | Caricamento                   | Testi fissi subito; al posto dell'interruttore una capsula `.skeleton` 44 × 26, niente riga sotto.                                                                                                                                                                                                                                                                      |
|                  | Spento                        | Interruttore spento (`Toggle` di F4a), nessuna riga sotto il titolo; la riga resta alta 64.                                                                                                                                                                                                                                                                             |
|                  | Salvataggio                   | `aria-busy="true"` sull'interruttore, nessuno stile del disabilitato, secondo tocco ignorato. La riga «Acceso da …» compare (o sparisce) solo a salvataggio riuscito.                                                                                                                                                                                                   |
|                  | Non riuscito                  | Torna com'era; `Alert variant="errore"` sotto la riga con il testo di §5; sparisce al primo cambio riuscito.                                                                                                                                                                                                                                                            |
| Spazi e funzione | Fuori dal gruppo              | Nessuna etichetta, nessun avviso.                                                                                                                                                                                                                                                                                                                                       |

Successo del voto e dell'interruttore: nessun messaggio, il nuovo stato è la conferma.

## 5. Testi che le tavole non hanno

In `messages/it.ts`, gruppo proposto `proposals`. «{prodotto}» viene dal componente del nome (F3).

- Vuoto «Le più votate»: «Ancora nessuna proposta da votare» · «Raccontaci che cosa vi servirebbe: la leggiamo e la mettiamo qui.»
- Vuoto «Nuove»: «Nessuna proposta nuova, per ora» · «Quando ne leggiamo una, compare qui.»
- Vuoto «In lavorazione»: «Niente in lavorazione, per ora» · «Qui trovi le proposte che stiamo costruendo.»
- Vuoto «Fatte»: «Nessuna proposta rilasciata, per ora» · «Quando ne rilasciamo una, la trovi qui e nelle Novità.»
- Voto non salvato (`Toast`, senza «Annulla»): rete «Non siamo riusciti a salvare il voto. Controlla la connessione e riprova.» · server «Non siamo riusciti a salvare il voto per un problema nostro. Riprova tra qualche minuto.»
- Interruttore dell'anteprima: rete «Non siamo riusciti a cambiare il gruppo di anteprima. Controlla la connessione e riprova.» · server «Non siamo riusciti a cambiare il gruppo di anteprima per un problema nostro. Riprova tra qualche minuto.»
- Risposta alla prova (`Toast`): «Non siamo riusciti a salvare la risposta. Controlla la connessione e riprova.» · server «… per un problema nostro. Riprova tra qualche minuto.»
- Senza rete: «Sei offline.» · «Per votare o mandare una proposta serve la connessione.»
- Aiuto al limite: «Al massimo 80 caratteri.» · «Al massimo 500 caratteri.»
- Proposta mandata: «Mandata. La leggiamo entro il {g mese}.»
- Domande 8 e 10: i testi del requisito, invariati.
- Nomi accessibili: voto §3.1; «+ Proponi» e «Proponi» → «Proponi» (con `aria-haspopup="dialog"`); gruppo dei filtri «Filtra le proposte»; gruppo delle risposte «Com'è andata la prova»; interruttori: il nome è il titolo della riga, la riga sotto in `aria-describedby`; X «Chiudi»; freccia «Indietro»; tappa non raggiunta «, non ancora».

## 6. Tema scuro

Nessun colore nuovo, solo ruoli della tavolozza. Elenco come `09`: voto votato `--color-pieno` (#1F7D8A) con `--color-latte`; pastiglia scelta uguale; voto non votato con il filo `--color-filo-2` scuro. Il resto dalla tavolozza: foglio e finestra `--color-superficie`, velo `--color-velo`; riquadri della nota, del vuoto e dell'anteprima con `--color-filo-2`; etichetta «Anteprima» `--color-carta-2` con `--color-inchiostro-2`; icone delle tappe `--color-inchiostro`; interruttore acceso `--color-pieno`. Mouse sul voto votato: `--color-azione` vale come il pieno al buio, quindi nessun cambio (regola generale).

## 7. Accessibilità

- **Un solo `h1` visibile** per rotta (CA-33). Titoli del foglio, «A che punto è», «Perché, dal team», «Che cosa vuol dire» e del vuoto sono `h2`.
- **Ordine del fuoco.** Elenco telefono: freccia → «Proponi» → filtri → per ogni riga voto poi titolo → «Le mie proposte». Computer: barra laterale → barra in alto → elenco delle impostazioni → filtri → «Proponi» → righe → «Le mie proposte». Dettaglio: freccia (o «← Proposte») → voto → [L3] interruttore del nome → [L4] «Segnala». Foglio: il fuoco parte dal titolo; nel DOM X → titolo → racconto → interruttore → [L1] frase (non focalizzabile) → «Annulla» → «Manda». Chiuso il foglio senza invio, il fuoco torna su «Proponi».
- **Contrasti (chiaro / scuro):** testo `--color-inchiostro` su bianco 15,76 / 15,82; secondario `--color-inchiostro-2` 5,86 / 9,42, sulla superficie del foglio scuro 8,04; numero sul voto pieno 15,76 / 4,82; voto pieno sul fondo 15,76 / 3,74 (stato distinto anche da `aria-pressed`); etichetta «Anteprima» 5,40 / 8,51; errori `--color-allerta` 6,54 / 7,58 sul fondo dell'avviso. Il filo del voto non votato (1,64 / 2,08) non è l'unico segno del controllo: freccia e numero lo identificano, come per le pastiglie di F4b.
- **Aree di tocco:** voto 52 × 60; «+ Proponi» e i link («Le mie proposte», «← Proposte», «Segnala», «C'è un problema») 44 di altezza con `::before`; pastiglie 40 con area 44; righe almeno 64; «Va bene così» 40 con area 44. Le aree del voto e del titolo nella riga non si sovrappongono.
- **Annunci:** avvisi d'errore `role="alert"`, senza rete `role="status"`, toast con `ToastProvider`.
- **Testo grande (200%):** titoli e stati vanno a capo; il voto si allarga e resta in alto; le pastiglie scorrono; la tappa tiene l'icona sulla prima riga; l'etichetta «Anteprima» scende sotto il titolo nella riga di Spazi.
- **Movimento ridotto:** solo la dissolvenza del foglio; nessun altro movimento in queste pagine.

## 8. Pezzi condivisi nuovi (`richiesta-condivisa`)

- **C1** `BarAction` con testo visibile: prop `text` (icona + testo sottolineato, area 44, `aria-haspopup`), classe `.testata__azione-scritta`. La riusano le testate con «Modifica» scritto (`telefono.md`, freccia D).
- **C2** `VoteButton` in `src/components/ui/VoteButton/` (§3.1), classe `.voto`, props `count`, `voted`, `title`, `disabled`, `busy`, `onToggle`; esempio in galleria uguale alla riga dell'elenco.
- **C3** `StatusSteps` in `src/components/ui/StatusSteps/` (§3.2), classe `.tappe`; la pagina passa le tappe già calcolate (stato, etichetta, data, nota).
- **C4** `EmptyState variant="card"` (§3.4), classe `.stato-vuoto--scheda`, `icon` e `action` facoltative.
- **C5** `Tag` 2.0 grigio (se manca), `Alert bordered` anche con `info`, `PreviewNotice` con le due risposte (§3.5) e `isPreviewActive(key)`.
- **C6** icone `lightbulb`, `megaphone`, `star`, `circle-check`, `shield-check` (Lucide 0.460.0, identiche). `eye`, `clock`, `x`, `check`, `triangle-alert`, `chevron-up`, `arrow-left` ci sono già.
- **C7** le quattro rotte in `src/lib/app-routes.ts` senza `phone.title`; «Proposte» e «Gruppo di anteprima» nell'elenco di Impostazioni da computer.

## 9. Parti del parere legale, da approvare [L1]–[L5]

Fonte: commento 7584289723 nella #565. Si disegnano qui, si sviluppano dopo l'approvazione di Francesco.

- **[L1] Frase nel foglio, prima di «Manda».** Ultimo elemento del corpo, sotto «Ringraziami con il nome», `--space-6` sopra: `Alert variant="info"` (fondo `--color-carta-2`, icona `eye` nuda), testo «Dopo che l'abbiamo letta, la vedono tutti gli utenti di {prodotto}, senza il tuo nome. Non scrivere nomi, indirizzi, scuole o cose sulla salute, tue o di altri.» `role="note"` e un `id` fisso: titolo e racconto lo hanno in `aria-describedby` (il titolo, con l'errore, ha i due id: prima l'errore). Si vede senza scorrere sopra «Manda» solo se il foglio ci sta; altrimenti viene prima nel tab e nella lettura. Computer: uguale, nella finestra.
- **[L2] Testo sotto «Ringraziami con il nome»**, al posto di quello del requisito: «Se la facciamo, scriviamo «Grazie a {nome}» nelle Novità, che vedono tutti gli utenti di {prodotto}. Puoi spegnerlo quando vuoi da «Le mie proposte». Senza, agli altri compare senza nome.» Riga sotto della `ListRow` ferma con `megaphone` e `Toggle`, in `aria-describedby` dell'interruttore; va a capo su più righe, l'interruttore resta all'altezza del titolo.
- **[L3] Spegnere il nome dopo l'invio.** Nel dettaglio di una propria proposta (si arriva da «Le mie proposte»), solo per l'autore e in ogni stato, anche `released`: la stessa riga del foglio (`megaphone`, «Ringraziami con il nome», `Toggle`), tra la descrizione e «A che punto è», `--space-6` sopra e sotto, filo `--color-filo` sopra e sotto come una riga B ferma. Riga sotto: prima del rilascio il testo di [L2] senza la frase «Puoi spegnerlo…»; dopo il rilascio, acceso: «Nelle Novità scriviamo «Grazie a {nome}», e lo vedono tutti gli utenti di {prodotto}. Se lo spegni, scriviamo «una famiglia».»; spento: «Nelle Novità scriviamo «una famiglia».». {nome} è sempre il nome attuale. Salva subito; salvataggio e errore come l'interruttore dell'anteprima (§4), testi: «Non siamo riusciti a cambiare la scelta sul nome. Controlla la connessione e riprova.» · «… per un problema nostro. Riprova tra qualche minuto.» In «Le mie proposte», sulla riga della proposta con il nome acceso, lo stato finisce con « · con il tuo nome», così l'autore sa dove intervenire.
- **[L4] «Segnala».** In fondo al dettaglio di ogni proposta pubblicata (dopo le tappe o dopo la frase sotto la nota), `--space-10` sopra: frase 400 `--text-nota-*` `--color-inchiostro-2` «C'è il nome di qualcuno o qualcosa che non va?» e, sulla stessa riga se ci sta, `a.btn-link` «Segnala» con `href` `mailto:` (oggetto «Segnalazione proposta», testo con l'indirizzo della proposta e le righe del parere). Nome accessibile «Segnala questa proposta» (comincia con il testo visibile). Nessun dato di chi segnala nell'`href`. Finché la mail di contatto non è approvata, il link non compare. Computer: uguale, in fondo alla colonna.
- **[L5] Proposta non pubblicata per le regole.** Una proposta `not_now` mai pubblicata (la vede solo l'autore): in «Le mie proposte» lo stato è «{Area} · non pubblicata»; nel dettaglio, dopo le tappe raggiunte, la tappa `x` «Non pubblicata» con la data; poi «Perché, dal team» con la nota del team nel riquadro e, sotto, al posto di ««Non per ora» non cancella la proposta…», la frase «Se pensi che sia un errore, scrivici a {mail}: la rileggiamo. Puoi anche rivolgerti a un giudice.» con {mail} come `a.btn-link` `mailto:`. Niente «Segnala». Voto disattivato. Serve che `list_my_proposals` e `get_proposal` dicano all'autore se la proposta è mai stata pubblicata (DB-7: perimetro del coordinatore).

## 10. Domande aperte

1. **Voto e riga «proposta da una famiglia» nel dettaglio da computer** (differenza 3). La tavola `06` non li ha. _Default:_ ci sono, come sul telefono, perché il requisito chiede di votare dal dettaglio.
2. **Titolo e X della finestra da computer** (`05`: titolo a sinistra, X a destra; il `Sheet` da computer di oggi ha X a sinistra e titolo al centro). _Default:_ resta il `Sheet` di oggi; la differenza riguarda tutte le finestre e va decisa nel guscio.
