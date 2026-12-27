# #539 · A6 Calendario mese: segni e filtro sugli adulti · specifica grafica

Designer, 21/12/2026. Vale per la **forma del telefono** (sotto i 900 px o alta meno di 600, `src/lib/breakpoints.ts`). Il mese su computer è fuori da A6 (domanda 1 del requisito, decisione del 21/12): da 900 px vale la colonna provvisoria del requisito, §3. Requisito e regole (puntini, segni, nomi accessibili, informazione del giorno): commento dell'analista su #539. Qui c'è solo quello che le PNG non dicono, con le misure prese dalle PNG (780 px, divise per 2). Le classi condivise si costruiscono in #967 (§8).

Si riusa senza ridisegnare: testata di F5, selettore della vista, riga del titolo con le frecce e filtro «Chi vedi» di A4 (`537-calendario-settimana-grafica.md` §2), righe impegno 2.0, «Liberi insieme», contorno «Alla stessa ora», righe mascherate e scheletro della settimana (stesso file, §2–§3), `.testa-giornata` di Oggi (A1a, #820), `Alert` di F4a.

## 1. Quali PNG valgono

| Momento                                | PNG                     | Nota                                                                                                                                      |
| -------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Mese con i segni, «Tutti»              | `decisioni-p8/ap1-23`   | Disposizione di riferimento: titolo, filtro, griglia, legenda, giorno scelto con il «+».                                                  |
| Filtro sugli adulti                    | `splash-p9/sp1-15`      | Passo 9, vince sul Passo 5: restano i puntini delle persone scelte, la stellina, il quadrato grigio e il punto rosso.                     |
| Giorno con due impegni alla stessa ora | `ap1-24`                | Il gruppo nel contorno rosso va per primo. Oggi non scelto: anello. Giorno scelto con il punto rosso: il punto resta.                     |
| Ricorrenza                             | `ap1-25`                | Riga con l'icona `cake`, **senza la freccia** (domanda 3, default): la riga non si apre.                                                  |
| Giorno senza scuola                    | `ap1-26`                | Avviso bordato con **solo la prima frase**, senza «Chi sta con loro la mattina?» e senza «Scegli» (domanda 2, default: arrivano con B10). |
| Caricamento                            | `ap1-27`                | Numeri subito; niente puntini, segni, legenda; scheletro del giorno sotto.                                                                |
| Errore dopo una lettura                | `ap1-28`                | Avviso d'errore tra filtro e griglia, icona `triangle-alert`, «Riprova» nella frase.                                                      |
| Puntini e fondo giallo (base)          | `calendario/mese-tutti` | Solo dove i passi 8–9 non dicono altro. La frase «Tu e Laura: 3 sere…» di `mese-tu-e-laura` non c'è (domanda 8, default).                 |

Il disco dell'assistente nella barra resta nascosto come nelle altre pagine (default 8 del piano). La griglia con i fili e i numeri piccoli del Passo 5 è superata dalle tavole del Passo 8.

**Quante righe.** La griglia va dal lunedì della settimana del 1° alla domenica dell'ultima settimana del mese: da 4 a 6 righe (28–42 giorni; giugno 2027 ne ha 35, CA-1). Le tavole ne mostrano 6 perché novembre 2026 ne ha bisogno: non si aggiungono righe vuote per arrivare a 42.

## 2. Disposizione e misure (390 px)

Margini di pagina `--grid-margine-mobile` (24): il contenuto è largo 342.

### 2.1 Testa

- **Testata e selettore:** come A4 (§2): `PhoneHeader` sezione senza lente, selettore `.selettore--vista` con «Mese» scelto.
- **Riga del titolo:** `.periodo` di A4 **senza il «+»** (nel mese sta nella testa del giorno scelto) e senza il link «Oggi». `h1` (`tabIndex={-1}`) con il mese 700 `--text-titolo-sezione-*` e, dentro lo stesso `h1`, l'anno in `span.periodo__anno`: 400 `--text-corpo-size` / `--text-corpo-line`, `--color-inchiostro-2`, `margin-inline-start: var(--space-2)`, sulla stessa linea di base. A destra le frecce di A4 (24 in aree 44).
- **Filtro «Chi vedi»:** fila di A4, `--space-4` sopra. Nel mese niente didascalia sotto il filtro né «Vedi a corsie».
- **Avviso d'errore:** solo negli stati d'errore (§4), `--space-4` sopra e `--space-2` sotto.

### 2.2 Griglia

- **Contenitore** `.griglia-mese`: `grid-template-columns: repeat(7, minmax(0, 1fr))`, nessuno spazio tra le colonne (342 / 7 = 48,9 per colonna), nessun filo tra le righe.
- **Giorni della settimana** `.griglia-mese__intestazione`: «lun» … «dom» minuscoli, 400 `--text-etichetta-size` / `--text-etichetta-line` (misurati 12), `--color-inchiostro-2`, centrati nella colonna. `--space-3` sopra dopo il filtro, `--space-2` dopo l'avviso d'errore; `--space-3` sotto, prima della prima riga di giorni.
- **Cella** `button.griglia-mese__cella`: `min-height: var(--size-cella-mese)` (**52**, token che cambia, §8), tutta la colonna, `padding: 0`, nessun bordo né fondo. Contenuto in colonna e centrato: numero, `--space-1`, puntini; sotto resta vuoto fino a 52 (passo verticale delle tavole).
- **Numero** `.griglia-mese__numero`: disco **32** (`--size-avatar-m`), `position: relative`, numero 600 `--text-corpo-size` / `--text-corpo-line`, cifre tabellari, `--color-inchiostro`, centrato. Stesso peso e misura dei numeri delle corsie di A4. Lato minimo `max(var(--size-avatar-m), calc(var(--text-corpo-line) + var(--space-1)))` per `min-width` e `min-height`: al 100% resta 32, col testo grande cresce restando tondo (#313).
- **Puntini** `.griglia-mese__punti` (`aria-hidden`): fila centrata sotto il numero, `gap: var(--space-half)`, alta `--size-pallino`. Un `span.griglia-mese__punto.membro-<codice>` per persona: tondo `--size-pallino` (**6**), fondo `var(--c)`, **bordino** `box-shadow: inset 0 0 0 var(--border-sottile) var(--color-filo-campo)` (decisione di Francesco, #970, §2.6). Da 6 persone in su: 4 puntini colorati, poi `span.griglia-mese__altri`, stesso tondo con lo stesso bordino e fondo `--color-inchiostro-2`. Misurati 6 px con 2,5 di spazio: si arrotonda a `--space-half`, cinque puntini fanno 38 invece di 40.
- **Senza puntini** la fila resta (alta 6, vuota): niente si sposta quando arrivano i dati (ap1-27).

### 2.3 Il numero: aspetti e combinazioni

Un solo disco per giorno; la **forma** dice «niente scuola», il **fondo** dice scelto, «niente scuola» o «Liberi insieme», l'**anello** dice oggi. Le tavole disegnano le prime cinque righe; le altre combinazioni le decide questa tabella (le regole più in alto vincono sul fondo). Il quadrato grigio e il disco giallo hanno anche il bordino di §2.6; l'anello di oggi lo sostituisce.

| Giorno                             | Forma                                  | Fondo e numero                                                                                                                                   | Anello                                                    |
| ---------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Normale                            | tondo (`--radius-tondo`)               | nessuno, numero `--color-inchiostro`                                                                                                             | no                                                        |
| Scelto (`--selezionata`)           | tondo, o quadrato se «niente scuola»   | `--color-pieno`, numero `--color-latte` (ap1-23, ap1-26). Copre grigio e giallo                                                                  | no (il disco pieno basta, ap1-23)                         |
| Oggi, non scelto (`--oggi`)        | tondo, o quadrato se «niente scuola»   | quello degli altri segni (ap1-24: giallo)                                                                                                        | `inset 0 0 0 var(--border-medio) var(--color-inchiostro)` |
| Niente scuola (`--scuola`)         | **quadrato** `--radius-s` (misurato 9) | `--color-scelta-tenue` (misurato `#E4EAE7`, il token è `#E2E9E5`: differenza non visibile; nessun colore nuovo)                                  | —                                                         |
| Liberi insieme (`--insieme`)       | tondo                                  | `--color-insieme` (`#FCEFC0`, misurato uguale), numero `--color-inchiostro`                                                                      | —                                                         |
| Niente scuola **e** Liberi insieme | quadrato                               | `--color-insieme`: la forma dice la scuola, il giallo la sera (non disegnato)                                                                    | —                                                         |
| Fuori dal mese (`--fuori`)         | tondo                                  | nessuno, numero `--color-inchiostro-2` (correzione già approvata, `telefono.md` punto 3: la tavola usa `#8A989A`, 2,98:1); scelto: come «Scelto» | sì se è oggi                                              |

Nei giorni fuori dal mese non ci sono puntini né segni (requisito, elemento 4).

### 2.4 Segni sul numero

Tutti dentro `.griglia-mese__numero`, `aria-hidden="true"`, posizionati sul disco: lo seguono anche col testo grande e restano visibili quando il giorno è scelto (ap1-24, ap1-25).

- **Ricorrenza:** `svg.icona.griglia-mese__stellina` con `<use href="#i-sparkle">` (Lucide `sparkle`, già nello sprite), lato `--size-stellina` (**10**, nuovo; il disegno visibile misura 9). Piena: `fill: currentColor`, colore `--color-inchiostro`. Attorno un filo del colore della pagina, che la stacca dal disco scuro del giorno scelto (ap1-25): `stroke: var(--color-carta)`, `stroke-width: var(--space-1)` (unità del disegno da 24: circa 0,8 px fuori dalla stella), `paint-order: stroke`. Centro sull'angolo in alto a destra del disco, 2 px più in basso: `position: absolute; top: calc(var(--space-half) - var(--size-stellina) / 2); right: calc(var(--size-stellina) / -2)`.
- **Alla stessa ora:** `span.griglia-mese__stessa-ora`, tondo `--size-segno-mese` (**9**, nuovo), fondo `--color-allerta-pieno` (misurato `#B3261E`), anello `0 0 0 var(--border-sottile) var(--color-carta)` che lo stacca dal disco scuro. Centro sull'angolo in alto a sinistra del disco, 2 px più in basso: `top: calc(var(--space-half) - var(--size-segno-mese) / 2); left: calc(var(--size-segno-mese) / -2)`.
- **Niente scuola:** la forma del disco (§2.3), nessun elemento in più.
- **Liberi insieme:** il fondo del disco (§2.3).

In una colonna di 48,9 restano 8 px a destra e a sinistra del disco; i segni sporgono al massimo di 5 e non toccano le celle vicine.

### 2.5 Legenda

`ul.legenda-mese` sotto la griglia, `--space-2` sopra (misurato 9 dall'ultima riga di celle). `display: flex; flex-wrap: wrap; column-gap: var(--space-4); row-gap: var(--space-1)`. Ogni voce `li.legenda-mese__voce`: `inline-flex`, `align-items: center`, `gap: var(--space-2)`, testo 400 `--text-etichetta-size` / `--text-etichetta-line`, `--color-inchiostro-2`. Segni `aria-hidden`, nell'ordine della tavola:

1. `Ricorrenza`: la stessa stellina (`.griglia-mese__stellina.legenda-mese__segno`, senza posizione assoluta).
2. `Niente scuola`: quadrato `--size-segno-legenda` (**14**, nuovo), `--radius-xs`, fondo `--color-scelta-tenue`, con lo stesso bordino della cella (§2.6).
3. `Alla stessa ora`: tondo `--size-segno-mese` (9), `--color-allerta-pieno`.

A 390 sta su una riga (misurata 304 di 342); col testo grande va a capo per voci intere.

### 2.6 Bordino dei segni chiari (approvato)

Decisione di Francesco del 21/12/2026 (#970, opzione A): un bordino interno di 1 px, con colori che esistono già, sui segni che sul bianco stavano sotto 3:1. Le misure non cambiano: il bordino sta dentro la forma (`box-shadow: inset`).

| Segno                                             | Bordino                                                        | Bordino sul bianco (chiaro / scuro) |
| ------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------- |
| Puntini delle persone e puntino grigio            | `inset 0 0 0 var(--border-sottile) var(--color-filo-campo)`    | 3,19:1 / 5,63:1                     |
| Quadrato «niente scuola» (cella e legenda)        | `inset 0 0 0 var(--border-sottile) var(--color-filo-campo)`    | 3,19:1 / 5,63:1                     |
| Disco giallo «Liberi insieme» (e quadrato giallo) | `inset 0 0 0 var(--border-sottile) var(--color-insieme-bordo)` | 3,72:1 / 9,65:1                     |

- **Oggi:** l'anello `--border-medio` `--color-inchiostro` prende il posto del bordino (15,76:1).
- **Giorno scelto:** fondo `--color-pieno`, niente bordino. I puntini sotto tengono il loro.
- **Passaggio del mouse e premuto:** il disco non scelto prende un anello `--border-medio` dello stesso colore del suo bordino (`--color-filo-campo` per il disco bianco e per il quadrato grigio, `--color-insieme-bordo` per il giallo). Oggi tiene il suo anello.

### 2.7 Giorno scelto

- **Testa:** `.testa-giornata` di Oggi con `padding-top: 0`, `--space-8` sopra dopo la legenda (misurato 31). `h2.testa-giornata__titolo` («Mercoledì 9»; fuori dal mese «Giovedì 1 luglio»), `p.testa-giornata__meta` con l'informazione (regola 7), a destra `a.btn-icona.btn-icona--pieno` «Nuovo impegno» con `plus` 24. Al 200% titolo e informazione vanno a capo, il «+» resta in alto a destra.
- **Primo elemento** subito sotto la testa, senza spazio in più: il «+» alto 44 fa già la distanza (ap1-24, ap1-26).
- **Avviso senza scuola:** `Alert variant="info" icon="graduation-cap" bordered` (`.avviso--bordato`, §8): fondo, filo e raggio come nella descrizione unica di `.avviso--bordato` in `.claude/skills/design-system/riferimento/componenti.md` («Pezzi condivisi di B6 · Proposte», `Alert bordered`; raggio misurato 12: obiettivo `--radius-m`, correzione del codice con #1033), icona 20 `--color-inchiostro` allineata alla prima riga, testo `--color-inchiostro`, nessuna azione, largo quanto il contenuto. Sotto, le righe senza spazio in più.
- **Riga della ricorrenza:** `div.riga-impegno.riga-impegno--ricorrenza` (non è un link): prima colonna `--size-icona-l` con `Icon name="cake" size="l"` (24, `--color-inchiostro`) al posto dell'ora, `column-gap: var(--space-5)` (titolo a 68 dal bordo come in ap1-25, contro 82 delle righe con l'ora), titolo 600 e seconda riga `Ricorrenza · ogni anno` come la riga impegno, nessuna pila di pallini, nessuna freccia. Divisore `--color-filo` con le righe vicine, come le altre.
- **Altre righe:** quelle della Settimana, nell'ordine del requisito (regola 8): «Tutto il giorno», gruppi `.sovrapposti`, righe in ordine d'inizio, `.riga-impegno--insieme` alla sua ora, righe mascherate. Nel mese non c'è la linea dell'«adesso» (non disegnata).

## 3. Tablet, computer, tema scuro

- **Da 600 a 899 px** (tablet in verticale, telefono girato): come la settimana di A4 (§2, «Tablet in verticale»), contenuto a tutta larghezza con i margini di 24. Le colonne si allargano (a 768 circa 103); disco, puntini e segni restano delle stesse misure, centrati; la legenda sta su una riga.
- **Da 900 px e alta almeno 600: fuori da A6.** Fino alla issue del mese su computer vale il requisito: contenuto del telefono attaccato a sinistra, largo al massimo `--grid-colonna-stretta` (720), niente «+» della pagina (`.mese .btn-icona--pieno { display: none }`, come `.settimana`), niente pannelli. A 720 le colonne sono di 96 e la griglia resta quella del telefono. Riferimenti visivi a 1280 provvisori.
- **Tema scuro:** stessi token, valori del secondo blocco: quadrato `--color-scelta-tenue` `#263639`, giallo `--color-insieme` `#3A3112` con il numero `--color-inchiostro` `#EAF2EE` (11,32:1), punto `--color-allerta-pieno` `#C4483A`, disco scelto `--color-pieno` `#1F7D8A` con `--color-latte`, stellina `--color-inchiostro` chiara con il filo `--color-carta` scuro.

## 4. Stati

- **Pieno:** ap1-23, sp1-15 e le altre tavole della §1.
- **Caricamento** (prima lettura o mese nuovo, ap1-27): titolo, frecce, filtro (vero se le persone ci sono già, altrimenti i cerchi `.skeleton` 36 di A4), giorni della settimana, numeri e anello di oggi. **Il disco scuro del giorno scelto non c'è** finché i dati non arrivano (in ap1-27 oggi ha solo l'anello); se si tocca un giorno, il disco compare su quel giorno. Niente puntini, segni, legenda né testa del giorno: al loro posto, `--space-4` sotto la griglia, lo scheletro della settimana di A4 (`SkeletonGroup` con un `.settimana__scheletro-giorno`: barra corta e 2 righe con cerchio e due barre), `aria-busy="true"`, testo nascosto «Caricamento in corso». Pulsazione, ferma con il movimento ridotto. Mai spinner.
- **Arrivo dei dati:** puntini e segni compaiono in dissolvenza `--durata-rapida`; legenda e testa del giorno prendono il posto dello scheletro. Nella griglia non si sposta niente.
- **Vuoto:** nessun puntino né segno; legenda e testa del giorno restano, informazione `niente in programma`, nessuna riga e nessuno stato vuoto disegnato (requisito, CA-20). L'azione è il «+».
- **Giorno scelto senza niente:** come il vuoto, solo per quel giorno (`oggi, niente in programma`, CA-7).
- **Errore alla prima lettura:** la pagina d'errore che c'è già (`ErrorMain` / `PageError`, «Riprova»). Nessun disegno nuovo.
- **Errore dopo una lettura** (ap1-28): `Alert variant="errore" icon="triangle-alert"` tra filtro e giorni della settimana (§2.1), testo del requisito con l'ora e «Riprova» nella frase (`Button variant="link"` dopo il testo, come il Giorno di A5); con la nuova lettura in corso il collegamento ha lo spinner (`loading`). Griglia, segni, legenda e giorno scelto restano com'erano e si possono usare. Se l'avviso sparisce col fuoco su «Riprova», il fuoco va all'`h1`.
- **Errore di un altro mese:** stesso avviso con `Non riusciamo a caricare questo mese. Controlla la connessione e riprova.` + «Riprova». Sotto, la griglia con i soli numeri (come il caricamento, senza disco scuro né segni); sotto la griglia la testa del giorno scelto con titolo e «+», **senza informazione** e senza righe. Niente legenda, niente scheletro.
- **Cambio di mese:** titolo e frecce cambiano subito; griglia e giorno scelto in dissolvenza `--durata-rapida`. Il fuoco resta sulla freccia; l'annuncio del mese è quello che c'è già.
- **Cambio di filtro:** puntini e segni che cambiano, in dissolvenza `--durata-rapida`; il giorno scelto resta (CA-18).
- **Disabilitato:** niente. Frecce, giorni, filtro e «+» sono sempre attivi.
- **Senza rete:** fuori da A6 (F7, #148).

## 5. Testi che le tavole non hanno

Tutti in `messages/it.ts` (CA-i18n). Quelli del requisito (nomi delle celle, informazione del giorno, avviso, ricorrenze, errori) non si ripetono qui.

| Dove                                  | Testo                                                                                  |
| ------------------------------------- | -------------------------------------------------------------------------------------- |
| Nome del gruppo dei giorni            | quello dell'`h1` (`aria-labelledby`): `Giugno 2027`                                    |
| Legenda, nome della lista             | `Segni del mese`                                                                       |
| Legenda, voci                         | `Ricorrenza`, `Niente scuola`, `Alla stessa ora` (dalla tavola)                        |
| «+»                                   | `Nuovo impegno` (come A4)                                                              |
| Frecce                                | `Mese precedente`, `Mese successivo` (ci sono già)                                     |
| Scheletro                             | `Caricamento in corso` (nascosto)                                                      |
| Avviso senza scuola, più di due figli | nomi separati da virgola, l'ultimo con «e»: `Niente scuola per Sofia, Tommaso e Anna.` |
| Ricorrenza di più persone             | stessa forma: `Anniversario di Marco e Laura`, `Compleanno di Sofia, Tommaso e Anna`   |
| Titolo del giorno fuori dal mese      | con il mese: `Giovedì 1 luglio` (`formatDayNumber` con il mese)                        |
| Puntino grigio, segni sul numero      | nessun testo (`aria-hidden`): tutto è già nel nome della cella                         |

## 6. Movimenti

| Cosa                                    | Movimento                                                                                              | Movimento ridotto |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------- |
| Scegliere un giorno                     | fondo del disco in `--durata-rapida`; la sezione sotto si sostituisce in dissolvenza `--durata-rapida` | uguale            |
| Puntini e segni che arrivano o cambiano | opacità in `--durata-rapida`, niente spostamenti né cambi di scala                                     | uguale            |
| Cambio di mese                          | dissolvenza `--durata-rapida` di griglia e giorno scelto, niente scorrimento laterale                  | uguale            |
| Passaggio del mouse, premuto            | anello del disco in `--durata-rapida` (§7)                                                             | uguale            |
| Scheletro                               | pulsazione 1 ↔ `--opacity-passato` in `--durata-ampia`                                                 | fermo             |

## 7. Accessibilità

**Struttura.** La griglia è un `div.griglia-mese` con `role="group"` e `aria-labelledby` sull'`h1`. Ogni giorno è un `button` con il nome della regola 6 e `aria-pressed` (vero sul giorno scelto), oggi con `aria-current="date"`. Non è più una `role="grid"`: `aria-pressed` non è ammesso sulle celle di una griglia ARIA, e il nome di ogni pulsante dice già il giorno della settimana. Per questo i giorni della settimana in testa sono `aria-hidden`; le righe di 7 sono `div` senza ruolo. Legenda: `ul` con `aria-label` `Segni del mese`, segni `aria-hidden`, testo leggibile.

**Tastiera.** Un solo arresto di Tab nella griglia: il giorno scelto (`tabIndex` 0, gli altri -1). Le frecce spostano il fuoco di un giorno o di una settimana, Inizio e Fine vanno al lunedì e alla domenica della riga, ai bordi si fermano (come oggi). Invio e Spazio scelgono il giorno, e il fuoco resta lì.

**Ordine del fuoco:** «Vai al contenuto» → Cerca → Notifiche → selettore → frecce del mese → «Tutti» e pallini → «Riprova» (se c'è) → giorno scelto nella griglia → «+» → righe del giorno scelto → barra in basso.

**Fuoco visibile.** Il pulsante della cella ha `outline: none`; l'anello va sul disco: `.griglia-mese__cella:focus-visible .griglia-mese__numero { outline: var(--border-fuoco) solid var(--color-fuoco); outline-offset: var(--space-half) }`. Segue la forma (tonda o quadrata) e non entra nelle celle vicine.

**Passaggio del mouse e premuto** (non disegnati): sulla cella non scelta il disco prende l'anello `--border-medio` del colore del suo bordino (§2.6), in `@media (hover: hover)` per il passaggio e sempre per `:active`. Oggi tiene il suo anello; il giorno scelto non cambia.

**Aree di tocco.** Celle 48,9 × 52 a 390 (a 360: 44,6 × 52): tutte ≥ 44. Frecce, pallini e «+» come A4. Righe come la Settimana.

**Contrasti** (WCAG 2.1, sui token):

| Cosa                                                                | Coppia                                         | Rapporto                |
| ------------------------------------------------------------------- | ---------------------------------------------- | ----------------------- |
| Numero                                                              | `--color-inchiostro` su bianco                 | 15,76:1                 |
| Numero sul quadrato «niente scuola»                                 | `--color-inchiostro` su `--color-scelta-tenue` | 12,77:1 (scuro 11,04:1) |
| Numero sul giallo                                                   | `--color-inchiostro` su `--color-insieme`      | 13,69:1 (scuro 11,32:1) |
| Numero del giorno scelto                                            | `--color-latte` su `--color-pieno`             | 15,76:1 (scuro 4,82:1)  |
| Fuori dal mese, giorni della settimana, anno, legenda, informazione | `--color-inchiostro-2` su bianco               | 5,86:1 (scuro 9,42:1)   |
| Punto rosso                                                         | `--color-allerta-pieno` su bianco              | 6,54:1 (scuro 3,72:1)   |
| Stellina, anello di oggi                                            | `--color-inchiostro` su bianco                 | 15,76:1                 |
| Puntino grigio «altri»                                              | `--color-inchiostro-2` su bianco               | 5,86:1                  |

**Segni chiari, con il bordino** (§2.6, #970): da soli i fondi restano sotto 3:1 sul bianco (puntini menta 1,79, ambra 2,17, glicine 2,22, corallo 2,79; quadrato grigio 1,23; giallo 1,15), ma il bordino ne disegna il contorno sopra 3:1: `--color-filo-campo` 3,19:1 (scuro 5,63:1) per puntini e quadrato, `--color-insieme-bordo` 3,72:1 (scuro 9,65:1) per il giallo. Contro il proprio fondo il bordino arriva a 2,58:1 sul grigio e 3,23:1 sul giallo: conta il contorno verso la pagina. Le stesse informazioni restano scritte nel nome della cella e nel giorno scelto.

**Il colore non è l'unico segno:** la ricorrenza ha la forma della stella, la scuola la forma quadrata, la stessa ora un punto in una posizione fissa; tutto è scritto anche nel nome della cella e nella legenda.

**Testo al 200%:** il disco cresce restando tondo (§2.2: a 200% circa 48, quanto la colonna); i giorni della settimana restano su una riga («mer» a 24 px sta in 48); la legenda va a capo per voci; la testa del giorno va a capo con il «+» in alto a destra; avviso e righe vanno a capo come altrove. La pagina non scorre di lato.

## 8. Pezzi condivisi per #967

In `src/app/components.css`, nel blocco del calendario, al posto delle regole di oggi di `.griglia-mese` (e di quelle di #189 in coda al file). Nomi e valori sono qui sopra; elenco per lo sviluppatore:

1. **Token** (`globals.css` e `docs/agenti/design/token.css`, stessi valori nei due temi): `--size-cella-mese` da 48 a **52**; nuovi `--size-stellina: 10px`, `--size-segno-mese: 9px`, `--size-segno-legenda: 14px`. Dettagli in `riferimento/token.md`, «Token di A6».
2. **`.griglia-mese`** ridisegnata: `__intestazione`, `__riga`, `__cella`, `__numero`, `__punti`, `__punto`, `__altri`, `__stellina`, `__stessa-ora`; modificatori della cella `--fuori`, `--oggi`, `--selezionata`, `--scuola`, `--insieme`; bordino dei segni chiari (§2.6, approvato in #970); fuoco e passaggio della §7.
3. **Si tolgono** (nessun uso dopo A6): `.griglia-mese__cella--weekend`, `--festa`, `.griglia-mese__punti--molti` con la sua media query a 767, il contorno esterno dei punti di #189 (sostituito dal bordino interno di §2.6), `.periodo--con-oggi`, `.periodo__oggi`. Gli esempi della galleria (`Gallery.tsx`, `#calendario`) e i test che li citano (`tests/e2e/design-system.spec.ts`, `tests/a11y/correzioni-design-system.spec.ts`, `tests/fixtures/mese.ts`) si aggiornano nella stessa PR. `.avatar--punto` resta (lo usa `Avatar dot`).
4. **`.legenda-mese`**, `__voce`, `__segno`, `__segno--scuola`, `__segno--stessa-ora` (§2.5).
5. **`.periodo__anno`** (§2.1).
6. **`.riga-impegno--ricorrenza`** e `.riga-impegno__icona` (§2.7).
7. **`.avviso--bordato`** e la prop `bordered` di `Alert` (§2.7). Generica, non più legata a `offline`. Costruita con B6 (#795): fondo, filo e raggio nella descrizione unica di `componenti.md` (`Alert bordered`); il raggio misurato 12 in `ap1-26` e in `rt1-23` vince sul `--radius-l` del codice (#985): obiettivo `--radius-m`, correzione con #1033.
8. **`.mese`** (contenitore della pagina) con la stessa regola di `.settimana` da 900 px: `max-width: var(--grid-colonna-stretta)` e il «+» nascosto.
9. Icone: `graduation-cap` (PR #908), `cake`, `sparkle`, `triangle-alert` (già nello sprite).

La lettura (`listOccasions`, `listSchoolDaysOff`) è nella stessa richiesta ma non è grafica.

## 9. Cosa cambia rispetto alla pagina attuale

- Griglia senza fili e senza celle bordate: disco di 32 centrato, puntini di 6 sotto, passo di 52; via il colore del fine settimana e il rosso delle feste (domanda 9, default).
- Giorno scelto: disco pieno al posto della cella bianca con il filo; oggi: anello al posto del disco pieno.
- Nuovi: stellina, quadrato, punto rosso, fondo giallo, bordino dei segni chiari (#970), legenda, avviso senza scuola, riga della ricorrenza, «+» nella testa del giorno.
- Via: lente, link «Oggi», riga dei nascosti, stato vuoto con «Aggiungi un impegno», colonna a destra da computer.
- Semantica: da `role="grid"` con `aria-selected` a gruppo di pulsanti con `aria-pressed` (§7).
