# #540 · A7 Spesa: «Prese», Svuota, + nella riga, senza rete · specifica grafica

Designer, 21/12/2026. Requisito: commento dell'analista nella #540 (citato con «R§» e «CA-n»), con i default delle 9 domande adottati dal coordinatore. Qui c'è solo quello che le tavole non dicono. Tavole a 2x, misure già divise per 2. Cornice di Casa, schede, righe, campo e + sono quelli di A8: `541-da-fare-grafica.md` (citato con «A8§») e i pezzi S1–S8 di `riferimento/componenti.md`, «Casa 2.0».

## 1. Quali tavole valgono

| Cosa                     | Telefono                                                              | Computer                                      |
| ------------------------ | --------------------------------------------------------------------- | --------------------------------------------- |
| Lista con «Prese»        | `telefono/casa/prese-e-dove-si-svuota` (forma); titoletto da `cb1-09` | `computer/casa/01` (solo la colonna centrale) |
| Campo nella riga, chip   | `telefono/casa/b-senza-foglio`                                        | `computer/casa/01`                            |
| Foglio «Svuota la lista» | `telefono/casa/svuota-le-prese-o-tutto`                               | non disegnato: finestra (§4)                  |
| Conferma                 | `telefono/casa/la-conferma`                                           | non disegnata: `ConfirmDialog` del computer   |
| Lista svuotata e toast   | `telefono/casa/lista-svuotata`                                        | `computer/casa/05` (vuota)                    |
| Senza rete               | `telefono/app-fase-b/cb1-09`                                          | `computer/casa/07`                            |
| Caricamento              | come A8§5                                                             | `computer/casa/06`                            |

Non entrano (R§ domande 5 e 6): il riquadro «Dai Pasti», le categorie («Frutta e verdura», «Dispensa», «Animali»), «Presa da Laura», la terza colonna di `01`. `cb1-09` e `prese-e-…` hanno l'avviso e il titolo di sezione del Passo 6 («Prese» piccolo e grigio): vale quello (passo più recente), non il titolo grande del Passo 5.

## 2. Telefono (fino a 899 px, o alta meno di 600)

Ordine: testata «Casa» → schede «Spesa · Da fare · Scadenze» (come oggi) → **riga di «Svuota»** → titolo con il + → campo (se aperto) e chip → righe da prendere (o «Tutto preso») → «Prese» → nota delle 12 ore → barra in basso. La colonna è `.casa-colonna` (S8), come Da fare; le distanze nuove qui sotto vanno nel CSS module della pagina, solo con token.

- **«Svuota»:** `Button variant="link"` «Svuota» (`.btn-link`, 600 `--text-controllo-*`, sottolineato), da solo in una riga allineata a destra, `--space-2` sotto le schede; il titolo segue a filo (le due aree di 44 si toccano e non si sovrappongono). `aria-haspopup="dialog"`. Non c'è quando la lista è vuota, durante il caricamento e con l'errore di lettura: allora il titolo sta `--space-4` sotto le schede. Mai disattivato.
- **Titolo:** `.titolo-gruppo` come A8: `h2` «Spesa» + `__conto` con il numero delle cose da prendere, seguito da un `VisuallyHidden` « da prendere» (si legge «Spesa 3 da prendere»). Con zero: solo «Spesa». + `.btn-icona--pieno`, nome «Aggiungi alla spesa», `aria-expanded`, `aria-controls`, ruota in × (S6).
- **Campo:** `QuickAddField layout="telefono"`, etichetta nascosta «Aggiungi alla spesa», segnaposto «Cosa manca?», `maxLength` 80 (nessun contatore visibile), a filo sotto il titolo. Apertura, Esc, × e fuoco come A8§2.
- **Chip:** solo con il campo aperto, `--space-3` sotto il campo, in una riga che scorre (`ChipScroll`: `.gruppo-chip--scorre` e sfumatura a destra, come `b-senza-foglio` che ne mostra quattro in fila). Pastiglie `.chip` alte `--size-pastiglia` con **solo la parola**, senza `plus` (tavola B). Nome di ciascuna «Aggiungi Frutta»; gruppo `role="group"` `aria-label` «Le più comuni». Il tocco aggiunge e il fuoco resta nel campo (non sul chip, che sparisce). Righe `--space-2` sotto i chip; senza chip, `--space-3` sotto il campo (S8).
- **Righe da prendere:** `CheckRow` (S2) in `List flush`: titolo-pulsante «Modifica: Latte», riga sotto con la quantità («2 bottiglie»), pallino 28 di chi se ne occupa o di chi l'ha aggiunta, nomi in `hiddenText` come oggi («, se ne occupa Laura»). Più persone: pallini affiancati (S2).
- **«Prese»:** gruppo `.gruppo-righe` (`--space-5` sopra). Titoletto `h3.titoletto-gruppo` «Prese · 2»: «Prese», `span aria-hidden` « · », il numero; `aria-label` «Prese, 2 cose» («Prese, 1 cosa»). Righe `CheckRow done`: spunta piena, titolo 400 `--color-inchiostro-2`, riga sotto con la quantità, **pallino pieno** (F4b e A8§2: il pallino attenuato di `prese-e-…` scenderebbe sotto 3:1; «pallino attenuato» del requisito si legge così). Il titolo non è un pulsante (le prese non si modificano, come oggi).
- **Nota delle 12 ore:** `p` «Le cose prese spariscono dopo 12 ore.» 400 `--text-piccolo-*` `--color-inchiostro-2`, `--space-3` sotto l'ultima presa. C'è solo quando c'è «Prese».
- **Fondo:** come A8 (spazio del guscio sopra la barra).

**Movimento.** Spunta come A8§2 (`--durata-ampia` ferma, poi cambia gruppo). Righe che spariscono per «Togli le cose prese», per lo svuotamento o per le 12 ore: dissolvenza `--durata-rapida`, nessuno scivolamento; le righe rimesse da «Annulla» compaiono con la stessa dissolvenza. Movimento ridotto: dissolvenza `--durata-salto`. Vibrazione `haptic("leggera")` (`src/lib/haptic.ts`, mai `navigator.vibrate` dalla pagina) al tocco di «Svuota tutto».

## 3. Tablet in verticale (600–899)

Come A8§3: la pagina del telefono nella colonna di 640 al centro; «Svuota» a filo del bordo destro della colonna.

## 4. Il foglio «Svuota la lista» e la conferma

**Foglio** (`svuota-le-prese-o-tutto`). `Sheet` con titolo «Svuota la lista»; telefono: foglio dal basso, X a sinistra, titolo al centro; da 900 px `layout="finestra-media"` (480, titolo a sinistra, X a destra). Corpo: `ChoiceGroup variant="cards"` `label` «Cosa vuoi togliere?» (nome del gruppo, non visibile), due schede `--space-3` tra loro:

| Scelta                  | Icona          | Riga sotto (`line`)                                 |
| ----------------------- | -------------- | --------------------------------------------------- |
| «Togli le cose prese»   | `circle-check` | «2 cose. Quelle da prendere restano.» (testi in §6) |
| «Svuota tutta la lista» | `trash-2`      | «5 cose: le 3 da prendere e le 2 prese.» (§6)       |

Piede `SheetFooter`: «Annulla» (link) a sinistra, a destra `primary` con il nome della scelta. Il primario resta scuro anche per «Svuota tutta la lista»: il rosso è solo nella conferma. All'apertura il fuoco va sulla scheda scelta (tabulazione del gruppo).

**Scelta disattivata** (pezzo 2 della #966). La scheda resta visibile con `aria-disabled="true"` e `--opacity-disabilitato` (regola `.scelta[aria-disabled="true"]` già nel CSS); la sua riga sotto diventa il motivo: «Nessuna cosa presa.» oppure «Serve la connessione.». Le frecce la saltano e il tocco non fa nulla; il lettore la legge con il motivo. Casi:

- Nessuna cosa presa: prima disattivata, scelta la seconda (CA-19).
- Senza rete: seconda disattivata, scelta la prima (CA-26).
- Senza rete e nessuna cosa presa: tutte e due disattivate; resta scelta la seconda e il primario «Svuota tutta la lista» è `inactive` (aspetto disattivato, `aria-disabled`). Solo «Annulla» e la X fanno qualcosa.
- La rete cade o torna con il foglio aperto: le schede seguono la rete subito; se la scelta diventa disattivata passa all'altra. I numeri restano quelli dell'apertura (R§2).

**Togli le cose prese.** Il foglio esce (`--durata-rapida`), le prese spariscono (§2, movimento), toast §6 con «Annulla» per 10 s (`duration: 10000`), senza icona. Il fuoco torna su «Svuota»; se c'erano solo cose prese la lista resta vuota, «Svuota» sparisce e il fuoco va dove va dopo «Svuota tutto» (sotto).

**Conferma** (`la-conferma`). Il foglio esce e al suo posto si apre `ConfirmDialog` (al centro anche sul telefono, come la tavola, non `phoneSheet`): titolo «Svuotare tutta la lista?», testo §6, «Annulla» (link) e «Svuota tutto» `pericolo-pieno`. Il fuoco all'apertura è quello del componente (nessuna regola propria).

- **«Svuota tutto»:** vibrazione leggera, poi il pulsante va in caricamento (`loading`: spinner, `aria-busy`, larghezza invariata) e la finestra è bloccata finché la funzione risponde. Riuscito: la finestra esce, la lista diventa vuota (§5) e compare il toast §6 per 10 s. Fuoco: telefono sull'`h2` «Spesa» (`tabIndex={-1}`), computer nel campo (come CA-28).
- **«Annulla»** della conferma: tutto si chiude, il fuoco torna su «Svuota» (CA-18).
- **Errore:** la finestra esce, la lista resta, toast di oggi «Non siamo riusciti a salvare la modifica. Riprova tra qualche secondo.»; fuoco su «Svuota».

**«Annulla» del toast** (tutti e due i modi). Le righe tornano con la dissolvenza; annuncio `aria-live` della pagina «Rimesse in lista: 5 cose.» («Rimessa in lista: 1 cosa.»); se il fuoco era su «Annulla» del toast va su «Svuota». Se la rimessa non riesce: toast di errore di oggi e la lista resta com'è.

## 5. Stati

- **Normale:** §2 (telefono), §7 (computer).
- **Tutto preso (CA-11).** Telefono: dopo il titolo (e il campo, se aperto), a filo, `.riquadro-nest` con `circle-check` 24 e `p.riquadro-nest__titolo` «Tutto preso», senza testo (R§ domanda 9); poi «Prese» a `--space-6` (S8). Quando l'ultima riga passa in «Prese» il fuoco va sull'`h2` «Spesa», come A8§5. Computer: stesso riquadro `--space-4` sotto il campo.
- **Lista vuota, telefono (CA-16, CA-23).** Titolo «Spesa» senza numero, con il +; `--space-6` sotto, `.vuoto-nudo` (pezzo 3 della #966): icona `shopping-cart` `--size-icona-xl` nuda, titolo `h3` «La lista è vuota», frase «Scrivi la prima cosa che manca: la vedono tutti, subito.», pulsante `Button variant="secondary"` «Aggiungi alla spesa» (`--size-azione`, misurato 52) a `--space-5`, con `aria-controls` verso il campo. Il pulsante apre il campo come il + (che prende `aria-expanded="true"`) e sparisce finché il campo è aperto. Niente «Svuota», niente chip prima dell'apertura.
- **Lista vuota, computer (CA-28, `05`).** Campo con il fuoco, poi `.vuoto-nudo` a `--space-16` (misurato 66) senza pulsante: «La spesa è vuota», «Scrivi qui sopra la prima cosa. Con una virgola ne aggiungi più di una: «latte, pane, uova».». Niente «Svuota». I chip (regola di oggi) stanno tra campo e vuoto, a `--space-3` dal campo; allora il vuoto è a `--space-8` dai chip.
- **Caricamento.** Come A8§5 (computer `06`): schede, titolo senza numero e + subito attivi, niente «Svuota», righe a scheletro; `aria-busy` + «Caricamento in corso». Mai spinner.
- **Errore di lettura.** Come oggi: `PageError` 2.0 sul telefono, `Alert variant="errore"` nella colonna sul computer. Niente «Svuota».
- **Senza rete (CA-25, `cb1-09`, `07`).** `Alert variant="offline"` della cornice: «**Sei senza rete.** Puoi continuare a spuntare e ad aggiungere: parte tutto appena torna la connessione.», senza «Riprova» (forma F4a, non il riquadro bianco della tavola, come A8§5). Sul computer in cima alla colonna, sopra il titolo, con lo stesso testo (non «Senza rete. Quello che aggiungi…» di `07`: vale `main`, R§ nota per #941). Righe non partite: riga sotto «In attesa di connessione» o «2 bottiglie · in attesa di connessione»; prese non partite: «Preso da te · in attesa di connessione» (con quantità «2 bottiglie · preso da te · in attesa di connessione»). Foglio: §4.
- **Salvataggio non riuscito (CA-8, CA-20).** Toast di oggi; il testo torna nel campo.
- **Rimosse da altri o dalle 12 ore (CA-21, CA-24).** Le righe spariscono con la dissolvenza, senza toast né annuncio. Se il fuoco era su una riga sparita va sull'`h2` «Spesa».
- **Disabilitato.** Solo le schede del foglio (§4) e il primario nel caso di §4. Le righe ancora senza id (`tmp-`) hanno il titolo come testo, come oggi.

## 6. Testi nuovi (in `src/components/casa-spesa/messages/it.ts`)

Chiavi proposte, lo sviluppatore può cambiarle. `{n}` = prese, `{d}` = da prendere, `{t}` = totale.

- `title` / `countHidden`: Spesa / « da prendere» (nascosto dopo il numero)
- `add` / `addPlaceholderPhone`: Aggiungi alla spesa / Cosa manca?
- `common.label` / `common.chip`: Le più comuni / Aggiungi {nome}
- `taken.title` / `taken.read`: Prese / Prese, {n} cose · one «Prese, 1 cosa»
- `taken.note`: Le cose prese spariscono dopo 12 ore.
- `allTaken`: Tutto preso
- `empty.title` / `empty.text`: La lista è vuota / Scrivi la prima cosa che manca: la vedono tutti, subito.
- `empty.titleDesktop` / `empty.textDesktop`: La spesa è vuota / Scrivi qui sopra la prima cosa. Con una virgola ne aggiungi più di una: «latte, pane, uova».
- `clear.open`: Svuota
- `clear.title` / `clear.groupLabel`: Svuota la lista / Cosa vuoi togliere?
- `clear.taken`: Togli le cose prese
- `clear.takenLine`: {n} cose. Quelle da prendere restano. · one «1 cosa. Quelle da prendere restano.»
- `clear.all`: Svuota tutta la lista
- `clear.allLine`: {t} cose: le {d} da prendere e le {n} prese. Con {d}=1 «1 da prendere», con {n}=1 «1 presa» («2 cose: 1 da prendere e 1 presa.»). Solo da prendere: «{t} cose, tutte da prendere.» («1 cosa, da prendere.»). Solo prese: «{t} cose, tutte prese.» («1 cosa, già presa.»).
- `clear.noneTaken` / `clear.needsNetwork`: Nessuna cosa presa. / Serve la connessione.
- `confirm.title`: Svuotare tutta la lista?
- `confirm.text`: Tolgo {t} cose, anche le {d} ancora da prendere. Vale per tutti nel Nest. Subito dopo puoi ancora annullare. La prima frase cambia così: {d}=1 «Tolgo {t} cose, anche quella ancora da prendere.»; {d}={t} «Tolgo {t} cose, tutte ancora da prendere.»; {d}=0 «Tolgo {t} cose, tutte già prese.»; {t}=1 «Tolgo 1 cosa, ancora da prendere.» oppure «Tolgo 1 cosa, già presa.». Le due frasi finali restano sempre.
- `confirm.action`: Svuota tutto
- `toast.takenRemoved`: {n} cose tolte dalla lista. · one «1 cosa tolta dalla lista.»
- `toast.cleared`: Lista svuotata: {t} cose tolte. · one «Lista svuotata: 1 cosa tolta.»
- `restored` (annuncio): Rimesse in lista: {t} cose. · one «Rimessa in lista: 1 cosa.»
- `pending.taken`: Preso da te
- `offlineLead` + `offline`: quelli della cornice (`casaFrame`), già su `main`

Restano quelli di oggi: «Preso: {nome}» / «Rimetti in lista: {nome}», «Modifica: {nome}», «, se ne occupa …», «{nome} è già in lista.», «Aggiunto: …», l'errore di salvataggio, «Annulla», «Chiudi». Spariscono «Da prendere», «Presi», «Le più comuni» come titolo e «un tocco per aggiungere», «Cosa manca in casa?», «Aggiungi alla spesa…», «Una lista per tutta la casa» con le sue frasi, il testo di «Tutto preso» sulle forbici e tutti i testi di `Tear.tsx`.

## 7. Computer (da 900 px e alta almeno 600)

Cornice `CasaLayout` (S5) come A8§4; voce Spesa «3 da prendere» scelta. Colonna `.casa-colonna`:

- **Titolo:** `.titolo-gruppo` con `h2` «Spesa», `__conto` «3 da prendere» (zero: solo «Spesa») e, ultimo figlio, `Button variant="link"` «Svuota» a destra (alto 44: la riga del titolo resta 44 anche da computer). Nessun +.
- **Campo:** `QuickAddField layout="computer"`, segnaposto «Aggiungi alla spesa», `shortcutHint` «N», `--space-2` sotto il titolo (S8).
- **Chip:** con meno di 3 cose da prendere, `--space-3` sotto il campo, `.gruppo-chip` che va a capo (niente scorrimento da computer), sola parola come sul telefono.
- **Righe:** `CheckRow` come A8§4 (`padding-block: --space-6`, mouse `--color-carta-2`).
- **«Prese»:** sotto, nella stessa colonna (R§ domanda 5), titoletto e nota come sul telefono; righe **senza pallino** (`01` e A8§4).
- **Foglio:** finestra di §4.
- **Da 900 a 1279:** barra a icone, come A8§4.

## 8. Accessibilità

- Un solo `h1` «Casa» (come oggi). `h2` «Spesa»; `h3` «Prese» e il titolo del vuoto; «Tutto preso» è un `p`. Nel foglio il titolo è l'`h2` del dialogo.
- **Fuoco, telefono:** «Vai al contenuto» → Cerca → Notifiche → schede → «Svuota» → + → campo → chip → per ogni riga spunta e titolo → righe di «Prese» → barra in basso. **Computer:** barra laterale → Cerca, campanella → voci di Casa → «Svuota» → campo → chip → righe → «Prese». **Foglio:** X → gruppo di schede (una sola fermata, frecce dentro) → «Annulla» → primario; Esc chiude e il fuoco torna su «Svuota». **Conferma:** «Annulla» → «Svuota tutto».
- **Contrasti** (chiaro / scuro), oltre a quelli di A8§7: «Svuota» e «Annulla» `--color-inchiostro` su `--color-carta` 15,76:1; scheda scelta: titolo `--color-inchiostro` su `--color-carta-2` 14,51:1, bordo `--color-inchiostro` 2 px; riga sotto `--color-inchiostro-2` su `--color-carta-2` 5,40:1 e su `--color-superficie` 5,86:1; «Svuota tutto» `--color-latte` su `--color-allerta-pieno` 6,54:1 (premuto `--color-allerta-scuro` 6,94:1); primario `--color-latte` su `--color-pieno` 15,76:1 / 4,82:1; nota delle 12 ore, frase del vuoto `--color-inchiostro-2` 5,86:1; pastiglie `--color-inchiostro` su `--color-superficie`, bordo `--color-filo-2` decorativo (il testo dice cosa è). Le schede disattivate sono sotto 4,5:1 per l'opacità: ammesso (WCAG 1.4.3, componenti inattivi), e il motivo è nel nome letto.
- **Aree di tocco:** «Svuota» 44 (link, `::before` come `.btn-link`), + 44, pastiglie 44 (disegno 40), schede del foglio intere (82 e 97 misurate), «Annulla» 44, X 44, pulsante del vuoto 52, spunte 44. «Svuota» e il + stanno in righe diverse e non si sovrappongono.
- **Annunci:** nell'`aria-live` che la pagina ha già: aggiunte (R§1), «Rimesse in lista: …». I toast si annunciano da soli (componente).
- **Testo al 200%:** la riga di «Svuota» resta a destra; da computer `.titolo-gruppo` va a capo con «Svuota» a destra; le schede del foglio crescono in altezza; i chip scorrono (telefono) o vanno a capo (computer); la conferma va a capo e i due pulsanti si impilano come nel componente.
- **Tema scuro:** solo token; nessuna regola propria.

## 9. Pezzi condivisi (richiesta #966)

1. **Icona `trash-2`:** è già nello sprite su `main` (`icon-paths.ts`): niente da fare.
2. **Scelta disattivabile** in `ChoiceGroup`: `disabled` per singola scelta (`ChoiceOption.disabled`), resa con `aria-disabled="true"` (la classe c'è già), saltata dalle frecce e dalla fermata di tabulazione se non è scelta, tocco senza effetto. La riga sotto la passa la pagina.
3. **`.vuoto-nudo`** (nuovo, da aggiungere alla #966): stato vuoto senza riquadro, tutto a sinistra. Classi `__icona` (icona `--size-icona-xl` `--color-inchiostro`), `__titolo` (700 `--text-titolo-sezione-*`, `--space-4` sopra), `__testo` (400 `--text-sottotitolo-*` `--color-inchiostro-2`, `--space-1` sopra), `__azione` (`--space-5` sopra). Nessun margine esterno: lo mette la pagina. Sono i valori di `.novita-vuoto` (B5), misurati uguali in `lista-svuotata` e `computer/casa/05`. Definito in `riferimento/componenti.md`, «Stato vuoto nudo».

Già nel codice e usati così: `CasaLayout`, `.casa-colonna`, `.titolo-gruppo`, `.titoletto-gruppo`, `.gruppo-righe`, `CheckRow`, `QuickAddField layout`, `IconButton expanded`, `.riquadro-nest`, `ChipScroll`, `Sheet layout="finestra-media"`, `SheetFooter`, `ConfirmDialog` con `pericolo-pieno`, `Toast duration`, `Alert variant="offline"`, `PageError`, `Skeleton`, `haptic`.
