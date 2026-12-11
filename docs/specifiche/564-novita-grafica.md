# #564 · B5 Novità: pagina, foglio alla prima apertura, segno · specifica grafica

Designer, 10/12/2026. Qui c'è solo quello che le tavole non dicono: quali tavole valgono, misure in token, stati, testi nuovi, componenti, accessibilità. Il comportamento (quando c'è il segno, quando compare il foglio, la copia sul dispositivo) è nella issue e nei suoi CA, citati con «CA-n». Il guscio segue `506-guscio-navigazione-grafica.md`, Impostazioni segue `551-impostazioni-grafica.md`. Le tavole sono a 2x: le misure sono già divise per 2.

## 1. Quali tavole valgono

- **Segno:** telefono `funzioni-fase-c/cc1-38`; computer: la voce di `.elenco-impostazioni` (§2.1), non disegnata accesa.
- **Pagina:** telefono `cc1-39`; computer `computer/novita-proposte-sfondi-p12-16/01`.
- **Vuoto e senza rete:** telefono `cc1-40`, computer `03`. Le tavole li mostrano insieme, ma nell'app ne compare uno solo (nota di Fable a `cc1-40`, CA-14). La scritta «Se manca la rete» di `cc1-40` spiega la tavola e non va nell'app.
- **Foglio:** telefono `componenti/ap1-05`, computer `02`. «Dopo» di `cc1-41` non c'è più: vale «Ho capito» (Passo 12).
- **Al buio:** `scuro-derivato/01`–`03` e la tavolozza (D7). Nessun colore nuovo.
- In `01` e `03` il punto su Spazi è acceso con la pagina aperta: vale la risposta 129, che lo spegne.

## 2. Il segno

### 2.1 Riga «Novità» di Impostazioni

- **Telefono** (`cc1-38`): `ListRow` 2.0 con `icon="megaphone"`, `title` «Novità», `text` uguale alla riga breve della nuova più recente, `arrow`, e a destra della colonna del testo l'etichetta (prop nuova `tag`, R1). Ordine: icona · testo · etichetta · freccia, con il `gap` della riga (`--space-4`). L'etichetta è centrata sull'altezza della riga, come nella tavola.
- **Computer:** voce `a.elenco-impostazioni__voce` di A18 con `__sotto` uguale alla riga breve e l'etichetta a destra, centrata sulla voce, a `--space-3` dal testo (campo `tag` della voce, R1). Quando la voce è scelta la pagina è aperta e il segno è già spento: le due cose non si vedono mai insieme.
- Senza novità la riga torna com'è in A18: niente riga sotto né etichetta, l'altezza minima resta 64.
- La riga breve va a capo, senza puntini: con 40 caratteri (§9) sta in 2 righe nella colonna di 280 del computer.

### 2.2 Etichetta «1 nuova» / «{n} nuove»

Nessuna variante nuova: è `Tag variant="allerta"` (`.etichetta--allerta`) così com'è, 600 `--text-tag-*`, alta `--size-etichetta` (24), raggio `--radius-xs`, `--color-allerta` su `--color-allerta-fondo`. Misurata su `cc1-38`: 57 × 24, raggio 6, rosso su rosso tenue, gli stessi valori di «Da verificare». È la seconda eccezione alla regola «rosso solo per errori e urgente», dopo il punto di Spazi (F5): lo chiedono le tavole, si usa solo qui. Il numero si scrive in cifre, senza tetto.

### 2.3 Punto su «Spazi»

È quello di F5 (`.barra-basso__punto`, `.voce-barra__punto`, `--color-allerta-pieno` con l'anello `--color-superficie`). Niente da aggiungere. Compare e sparisce senza animazione.

## 3. La pagina

### 3.1 Telefono (fino a 899 px, o alta meno di 600)

Testata di dettaglio di F5 con la sola freccia (come A18), `h1` «Novità» 700 `--text-titolo-pagina-*` a `--space-6` sotto la testata. Margini della pagina come A18.

Elenco delle uscite: `ol.novita-uscite`, un `li` per uscita, `--space-6` sopra il primo `li` e tra un `li` e l'altro.

- **Mese** (`h2.novita-uscita__mese`): 600 `--text-corpo-forte-*`, `--color-inchiostro-2`, `--space-2` sopra il riquadro. Il testo è «Novembre 2026» o «Novembre 2026 · nuova»: «·» tra due spazi normali, «nuova» con lo stesso stile.
- **Riquadro** (`.novita-uscita`): fondo trasparente, bordo `--border-sottile` `--color-filo-2`, raggio `--radius-l`, padding `--space-4`, nessuna ombra. Non è cliccabile.
- **Titolo** (`h3.novita-uscita__titolo`): 600, `--text-titolo-barra-size` / `--text-titolo-barra-line` (16/22), `--color-inchiostro`.
- **Testo** (`p`): 400 `--text-corpo-*`, `--color-inchiostro-2`, subito sotto il titolo (nessuna distanza).
- **Ringraziamento** (`p.novita-uscita__grazie`): come il testo, `--space-3` sopra.
- **«Prova adesso»:** `Button variant="tenue" href={tryPath}` (link, alto 40 con area 44), `--space-3` sopra, a sinistra, largo quanto il testo.
- Un riquadro senza ringraziamento e senza «Prova adesso» finisce sul testo (`01`, ottobre); la distanza sotto resta il padding.

**«Suggerisci una funzione»** (solo se la rotta esiste, CA-19): `List flush` con un solo `ListRow` (`icon="lightbulb"`, `title`, `text` «Le novità nascono anche dalle vostre proposte», `arrow`), `--space-4` sotto l'ultimo riquadro, senza fili (una riga sola). L'icona della tavola ha i raggi attorno alla lampadina: Lucide 0.460.0 non ce l'ha, si usa `lightbulb`, la più vicina.

Fondo della pagina: `--space-10` più lo spazio della barra in basso (regola di F5).

### 3.2 Computer (da 900 px e alta almeno 600)

Griglia `.impostazioni` di A18 (`01`): «Novità» scelta nell'elenco (`aria-current="page"`), a destra la colonna di 600 (`--size-colonna-media`) con `h1` «Novità» e il contenuto del telefono, uguale in tutto. I riquadri vanno da bordo a bordo della colonna. Barra in alto con «Impostazioni», nessuna freccia (come le voci di A18). Da 900 a 1279 px vale la regola di A18 (colonna più stretta, elenco sopra sotto i 720 px di contenitore).

## 4. Stati della pagina

| Stato                            | Cosa si vede                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Caricamento                      | `loading.tsx` come A18: freccia e `h1` subito (testi fissi), poi due scheletri di uscita: una barra `.skeleton` per il mese (30% × `--space-4`), sotto a `--space-2` il riquadro vero (bordo e padding di §3.1) con tre barre (titolo 50% × `--space-4`, testo 90% e 70% × `--space-3`, `--space-2` tra le barre) e un rettangolo 30% × `--size-controllo` con `--radius-m` per il pulsante. `aria-busy="true"` sull'elenco e «Caricamento in corso» nascosto. «Suggerisci una funzione» arriva con il contenuto. |
| Pieno                            | `cc1-39`, `01`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Vuoto (CA-12)                    | `cc1-40` senza l'avviso: icona `megaphone` da 32 (`--size-icona-xl`, R4) nuda, in `--color-inchiostro`, `--space-12` sotto l'`h1`; titolo `h2` «Ancora nessuna novità» 700 `--text-titolo-sezione-*` a `--space-4` sotto l'icona; frase 400 `--text-sottotitolo-*` `--color-inchiostro-2` a `--space-1`; «Suggerisci una funzione» a `--space-6` sotto la frase. Tutto a sinistra. Nessun pulsante.                                                                                                               |
| Senza rete, con la copia (CA-13) | Avviso (§4.1) a `--space-6` sotto l'`h1`, poi le uscite salvate come nel pieno, a `--space-6` sotto l'avviso. Senza « · nuova»: senza rete non sappiamo che cosa è nuovo. «Prova adesso» resta.                                                                                                                                                                                                                                                                                                                   |
| Senza rete, senza copia (CA-14)  | Solo l'avviso e, se esiste, «Suggerisci una funzione» a `--space-4` sotto (`cc1-40`). Né vuoto né scheletri.                                                                                                                                                                                                                                                                                                                                                                                                      |
| «Riprova» in corso               | «Riprova» con `aria-busy="true"`, testo invariato, nessuno stile del disabilitato, secondo tocco ignorato.                                                                                                                                                                                                                                                                                                                                                                                                        |
| «Riprova» riuscito (CA-15)       | L'avviso sparisce senza animazione, le uscite lette ora prendono il posto della copia; il fuoco va all'`h1` (`tabIndex={-1}`), che non si perde con l'avviso.                                                                                                                                                                                                                                                                                                                                                     |
| «Riprova» non riuscito           | Resta tutto com'è, il fuoco resta su «Riprova». Nessun messaggio in più.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Errore del server (CA-16)        | `PageError` 2.0 con i testi standard e «Torna a Oggi», al posto dell'elenco: sul telefono sotto la testata con l'`h1` sopra, sul computer nella colonna (come A18).                                                                                                                                                                                                                                                                                                                                               |
| Successo                         | Nessun messaggio. Aprire la pagina spegne il segno senza annunci (CA-2).                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Disabilitato                     | Non c'è: nessun comando della pagina si spegne.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

In `03` l'avviso è attaccato all'`h1`; uso i `--space-6` di `01` sotto il titolo, così il primo elemento sotto l'`h1` sta sempre allo stesso posto.

### 4.1 Avviso senza rete

`Alert variant="errore" icon="wifi-off" role="status"`, senza `lead` (le tavole cominciano con «Non riusciamo…») e senza `action`: «Riprova» è un `button.btn-link` dentro `.avviso__testo`, dopo uno spazio, nel colore del testo e sottolineato, come nella tavola (area 44 con il `::before` di `.btn-link`). Non è la variante `offline` di F4a: quella ha il `lead` «Sei offline.», resta ferma in cima e non ha «Riprova», mentre qui la tavola lo vuole e il resto dell'app funziona. L'avviso non è fermo (`position: static`) e scorre con la pagina.

## 5. Il foglio

### 5.1 Telefono (`ap1-05`)

`Sheet` di F4c dal basso, con `footer` (quindi con il filo sotto la testata e sopra il piede): X a sinistra, titolo `h2` «Che cosa c'è di nuovo» al centro. Alto quanto il contenuto; con il testo grande il corpo scorre tra testata e piede (F4c).

- **Corpo:** `--space-8` sopra la prima riga, `--space-6` ai lati (margini del foglio).
- **Righe** (`ul.novita-righe`): un `li` per riga, griglia `var(--size-icona-l) minmax(0, 1fr)`, colonne a `--space-5`, righe a `--space-5`, nessun filo. Icona 24 in `--color-inchiostro`, `aria-hidden`, in alto (allineata alla prima riga del titolo). Titolo 400 `--text-titolo-barra-size` / `--text-titolo-barra-line` (16/22) `--color-inchiostro`; sotto, senza distanza, la riga 400 `--text-corpo-size` con `--text-corpo-forte-line` (15/20, misurata sulla tavola) `--color-inchiostro-2`. Le righe sono testo, non comandi.
- **Ringraziamenti** (`p.novita-righe__grazie`, uno per ogni riga con il nome, nell'ordine delle righe): a filo del margine sinistro (non sotto la colonna del testo), stesso stile della riga, `--space-5` sotto l'ultima riga, `--space-1` tra due ringraziamenti, `--space-6` sopra il filo del piede. Senza nomi non c'è niente e il corpo finisce `--space-6` sotto l'ultima riga.
- **Piede:** filo del piede di F4c; a sinistra «Tutte le novità», link `a.btn-link` (600, sottolineato, verso `/impostazioni/novita`); a destra «Ho capito», `Button primary` (52). I due stanno su una riga; col testo grande «Ho capito» scende sotto, a tutta larghezza, e il link resta sopra (`flex-wrap`, `--space-3`). Il piede si scrive come `footer` del `Sheet` con `.foglio__piede-riga`: `SheetFooter` non va bene, perché a sinistra mette sempre «Annulla».

### 5.2 Computer (`02`)

Finestra al centro, la C7 di `546-il-tuo-nest-grafica.md` (`Sheet layout="finestra"`, #618): larga `--size-finestra-media` (480, misurata), titolo a sinistra 700 18/24, X a destra, **nessun filo sotto la testata**, filo sopra il piede, piede a due gruppi `.foglio__piede--due-gruppi` («Tutte le novità» a sinistra, «Ho capito» a destra, pulsante alto 40 come i pulsanti da computer). Velo `--color-velo`, ombra `--shadow-finestra`. Testata della C7 corretta (sotto). Corpo: padding laterale `--space-6`, `--space-5` tra la testata e la prima riga.

**Testata della C7, misurata (correzione dell'11/12, PR #784):** padding `--space-3` sopra e a destra, `--space-6` a sinistra, `--space-0` sotto; la riga resta alta `--size-tocco` (44) con la X da 44 nell'angolo. Risultato: centro del titolo e della X a 34 dal bordo alto, X a 34 dal bordo destro. Tavola `02` (PNG 2×, finestra da 480): titolo e X a 32 dall'alto, X a 33,5 da destra, testo della prima riga con il centro a 87 dall'alto. Con il vecchio `--space-6` sopra e `--space-8` sotto la testata erano 46 e 110. Le stesse misure ci sono nella finestra da 560 di `03` di Il tuo Nest (titolo e X a 31,5–32 dall'alto, X a 34 da destra): la correzione vale per tutta la C7 (vedi `546-il-tuo-nest-grafica.md` §7).

Righe diverse dal telefono, come in `02`: colonna dell'icona larga `--size-tocco` (44, icona 24 a sinistra), colonne a `--space-6` (il testo parte a 92 dal bordo), righe a `--space-10`. Ringraziamenti a `--space-8` sotto l'ultima riga (misurati 35: il token più vicino) e a `--space-4` sopra il filo del piede.

### 5.3 Icone delle righe: elenco chiuso

Il campo `icon` di `app_release_highlights` prende solo questi valori (vincolo `check` nel database, tipo a varianti nel codice). Sono nomi di Lucide 0.460.0; quelli segnati con «R3» entrano nello sprite con questa issue, copiati identici.

| Valore           | Per                                   | Valore         | Per                         |
| ---------------- | ------------------------------------- | -------------- | --------------------------- |
| `paw-print`      | animali                               | `square-check` | cose da fare                |
| `chef-hat` R3    | ricette, pasti                        | `gift`         | regali, lista desideri      |
| `calendar-days`  | settimana, riepiloghi (R3)            | `car`          | portare e riprendere, turni |
| `calendar`       | calendario, impegni                   | `users`        | il Nest, le persone         |
| `sun`            | Oggi                                  | `bell`         | notifiche                   |
| `house`          | Casa                                  | `sparkles`     | Chiedi a Nest               |
| `shopping-cart`  | spesa (R3, se P4 di #623 non è unito) | `palette`      | aspetto, sfondi             |
| `hourglass`      | scadenze                              | `layout-grid`  | Spazi                       |
| `megaphone` (R3) | tutto il resto                        | `search`       | ricerca                     |

Diciotto valori. Un'icona nuova si aggiunge solo con il designer: nuova riga qui, sprite e migrazione insieme. Niente icone della salute (D1).

### 5.4 Entrata, uscita, fuoco

- **Attesa:** 480 ms dall'arrivo su `/oggi` (requisito). È un tempo del codice, non un token: non è un'animazione.
- **Entrata:** prop nuova `Sheet` `slowEntrance` (R2), che aggiunge `.foglio--lento` (o `.modale--lento`) e `.velo--lento`: stessa animazione di F4c (il foglio sale, la finestra compare con la sua dissolvenza, il velo appare) con `animation-duration: var(--durata-apertura)` (420) e `animation-timing-function: var(--curva-entrata)` (`cubic-bezier(0.22, 1, 0.36, 1)`), la curva delle aperture della cima di Oggi: parte veloce e si posa piano, senza rimbalzo. Il foglio compare da solo, senza un gesto, quindi entra più calmo dei fogli aperti con un tocco (300 ms, `--curva`).
- **Movimento ridotto (CA-30):** vale la regola di F4c, che ha già la dissolvenza in `--durata-rapida` (200) senza spostamento. Le regole di `--lento` stanno **prima** del blocco «Movimento ridotto» di `components.css` e non lo battono.
- **Uscita:** quella di F4c (`--durata-rapida`, `--curva`), per «Ho capito», X, Esc, tocco sul velo e trascinamento. «Tutte le novità» chiude senza aspettare l'uscita e naviga.
- **Fuoco all'apertura:** su «Ho capito» (`data-autofocus`), sul telefono e sul computer. Il lettore di schermo annuncia il nome della finestra («Che cosa c'è di nuovo»); le righe si leggono tornando indietro. Il fuoco resta dentro; Esc vale «Ho capito».
- **Fuoco alla chiusura:** torna all'elemento che lo aveva prima che il foglio comparisse (il `useDialogFocus` di oggi lo fa già). Se era `body` (arrivo con un caricamento), va a `main#contenuto` (`tabIndex={-1}`, quello di «Vai al contenuto»), così il prossimo Tab parte dal contenuto di Oggi. Con «Tutte le novità» il fuoco segue la navigazione di F5 verso la nuova pagina.
- Nessuna vibrazione (`haptic` non si chiama).

### 5.5 Stati del foglio

Non ha caricamento (compare solo con i dati già letti), errore, vuoto né conferma: se lo stato non si legge, non compare (CA-6). «Ho capito» non ha `busy`: il «mostrato» si scrive appena compare (requisito).

## 6. Tema scuro

Solo ruoli della tavolozza, nessuna eccezione. Riquadro: bordo `--color-filo-2` (#3A4F52) sul fondo #0F1819. Foglio e finestra su `--color-superficie` (#1A2729), velo `--color-velo`. Etichetta e avviso: `--color-allerta` #FF9D90 su `--color-allerta-fondo` #3A1E1B. «Ho capito» `--color-latte` su `--color-pieno` #1F7D8A. Punto di Spazi `--color-allerta-pieno` #C4483A. Le icone seguono `--color-inchiostro`.

## 7. Testi che le tavole non hanno

In `messages/it.ts`, gruppo proposto `news` (CA-i18n).

- Etichetta: «1 nuova», «{n} nuove».
- Mese: «{Mese anno}» e «{Mese anno} · nuova», con la funzione dei mesi di `src/lib/datetime.ts` (`Europe/Rome`, iniziale maiuscola).
- Nome accessibile di «Prova adesso»: resta «Prova adesso» (comincia con il testo visibile); il titolo dell'uscita arriva con `aria-describedby` verso l'`h3` del riquadro, così le uscite non hanno link con lo stesso nome senza contesto.
- Avviso senza rete: «Non riusciamo a leggere le novità. Vedi quelle già scaricate; l'app funziona come sempre.» + «Riprova» (testi del requisito).
- Errore del server: testi standard di `PageError` («Questa pagina non si è caricata» …, «Riprova», «Torna a Oggi»).
- Caricamento: «Caricamento in corso» (nascosto).
- Foglio: titolo «Che cosa c'è di nuovo», X «Chiudi», «Tutte le novità», «Ho capito», «Grazie a {nome}, che ha proposto {argomento}.».
- Nome della lista del foglio: nessuno (la lista sta nella finestra che ha già un nome).

## 8. Accessibilità

- **Struttura:** un solo `h1` visibile («Novità»); `h2` per il mese, `h3` per il titolo dell'uscita; nel vuoto il titolo è `h2`; nel foglio il titolo è `h2`. Il «·» di « · nuova» si legge come pausa: niente `aria-hidden`.
- **Ordine del fuoco.** Telefono: freccia → «Riprova» (se c'è) → «Prova adesso» di ogni uscita, dall'alto → «Suggerisci una funzione». Computer: barra laterale → barra in alto → elenco (una fermata) → colonna, nello stesso ordine. Foglio: X → «Tutte le novità» → «Ho capito» (fuoco iniziale su «Ho capito»; sul computer la X viene dopo il titolo, a destra, ma l'ordine resta questo).
- **Aree di tocco:** «Prova adesso» 40 con area 44; «Riprova» e «Tutte le novità» con il `::before` di `.btn-link`; X 44; righe 64. L'etichetta non è un comando.
- **Annunci:** l'avviso ha `role="status"`. L'etichetta e il punto cambiano senza annunci. Il foglio è un `role="dialog"` con `aria-modal="true"` (F4c).
- **Testo grande (200%):** il riquadro cresce in altezza, «Prova adesso» va a capo; nella riga di Impostazioni l'etichetta scende sotto il testo (contenitore `riga`); nel foglio il corpo scorre e i due comandi del piede vanno uno sotto l'altro.

| Testo o segno                              | Fondo                   | Chiaro |        Scuro |
| ------------------------------------------ | ----------------------- | -----: | -----------: |
| Titoli, `--color-inchiostro`               | pagina / foglio         |  15,76 | 15,8 / 13,49 |
| Mese, testo, grazie `--color-inchiostro-2` | pagina                  |   5,86 |         9,42 |
| Righe del foglio `--color-inchiostro-2`    | `--color-superficie`    |   5,86 |         8,04 |
| Etichetta `--color-allerta`                | `--color-allerta-fondo` |   5,78 |         7,58 |
| Testo e «Riprova» dell'avviso              | `--color-allerta-fondo` |  13,92 |        13,34 |
| «Prova adesso» `--color-inchiostro`        | `--color-carta-2`       |  14,51 |        14,28 |
| «Ho capito» `--color-latte`                | `--color-pieno`         |  15,76 |         4,82 |

Il bordo del riquadro (`--color-filo-2`) e la freccia B (`--color-inchiostro-3`) sono decorativi: il riquadro non è un comando.

## 9. Lunghezze massime (per DB-7 #516)

Misurate alla larghezza più stretta di ogni posto (390 px; colonna dell'elenco da computer 280).

| Campo                | Requisito  | Confermo | Perché                                                                                                       |
| -------------------- | ---------- | -------- | ------------------------------------------------------------------------------------------------------------ |
| `title`              | 1–60       | 1–60     | 2 righe nel riquadro a 390.                                                                                  |
| `body`               | 1–200      | 1–200    | al massimo 5 righe a 390; le tavole ne usano 2.                                                              |
| `headline`           | 1–60       | **1–40** | sta sotto «Novità» accanto all'etichetta: a 390 resta in 2 righe, nell'elenco del computer in 2 (con 60, 3). |
| `try_path`           | ≤ 100      | ≤ 100    | non si vede.                                                                                                 |
| righe del foglio     | 1–3        | 1–3      | con 3 il foglio sta in un telefono da 844 di altezza senza scorrere.                                         |
| `highlights.title`   | 1–40       | 1–40     | 2 righe al massimo nel foglio.                                                                               |
| `highlights.line`    | 1–90       | 1–90     | 3 righe al massimo nel foglio.                                                                               |
| `credit_topic`, nome | 1–40, ≤ 40 | uguali   | il ringraziamento resta entro 3 righe.                                                                       |

## 10. Pezzi condivisi nuovi (`richiesta-condivisa`)

- **R1** `ListRow` prop `tag?: string` (Tag `allerta` tra il testo e la freccia, `.riga-lista__etichetta`, scende sotto il testo nel contenitore `riga` stretto); la stessa cosa nella voce di `.elenco-impostazioni` (P2 di #623): campo `tag` della voce, a `--space-3` dal testo.
- **R2** `Sheet` prop `slowEntrance` con `.foglio--lento`, `.modale--lento`, `.velo--lento` (§5.4).
- **R3** icone `megaphone`, `lightbulb`, `chef-hat`, `calendar-days` nello sprite (`shopping-cart` se P4 di #623 non è unito), Lucide 0.460.0.
- **R4** token `--size-icona-xl: 32px` in `globals.css` e `docs/agenti/design/token.css`, con la classe `.icona--xl`.
- **R5** se #618 non è unito: C7 (`Sheet layout="finestra"`) e il token `--size-finestra-media` (480), oltre a `--size-finestra`.

Nessuna proposta di miglioramento: le tavole bastano.
