# #541 · A8 Da fare: per persona, + nella riga, «Niente da fare» · specifica grafica

Designer, 12/12/2026. Qui solo quello che le tavole non dicono. Il requisito dell'analista non c'è ancora: dove questo file sceglie qualcosa che è anche comportamento è scritto **(default)** e la domanda è in §9. Guscio, testata e barra in basso: `506-guscio-navigazione-grafica.md`. Tavole a 2x, misure già divise per 2.

## 1. Quali tavole valgono

- **Telefono, pieno:** `telefono/app-fase-b/cb1-10` (Passo 6). Al buio: `telefono/casa-e-animali-p12-16/09-…-scuro` (Passo 14), uguale nella forma.
- **Telefono, niente da fare:** `cb1-11`.
- **Il + nella riga:** `telefono/casa/b-senza-foglio` (Passo 5) con la risposta 89 («campo nella riga per Spesa e Da fare»).
- **Tablet in verticale (600–899):** `tablet/verticale/12` (Passo 17): la pagina del telefono nella colonna di 640.
- **Computer:** `computer/casa/02-casa-da-fare` (Passo 10–11, 1280) e `tablet/orizzontale/03` (1194, Passo 16). Caricamento da `computer/casa/06`, senza rete da `07` e `cb1-09`.
- **Grazie** sulle cose fatte da un altro (`computer/gamification-p12-16/04`) non entra in A8: arriva con la gamification.

## 2. Telefono (fino a 899 px, o alta meno di 600)

Ordine dall'alto: testata di sezione «Casa» (come oggi, Cerca e campanella) → schede di Casa → selettore della vista → titolo «Da fare» con il + → (campo, se aperto) → gruppi → «Fatte questa settimana» → barra in basso.

- **Schede di Casa:** `SectionSwitcher` «Spesa · Da fare · Scadenze» come su `main` **(default, domanda 1)**: le tavole non lo disegnano, ma senza di lui Spesa e Scadenze restano senza ingresso (LEZIONI, «PR che toglie un accesso»).
- **Selettore della vista:** `SegmentedControl` con `.selettore--vista` (A4), due voci «Per persona» · «Per scadenza», a tutta larghezza, `aria-label` «Come vedi le cose da fare». Alto 44, misurato 342 × 44 a 390. `--space-4` sotto le schede. La scelta resta per persona sul telefono (memoria locale) **(default)**; all'inizio «Per persona».
- **Titolo:** `.titolo-gruppo` (C9, già nel codice): `h2` «Da fare» con `.titolo-gruppo__conto` = numero delle cose aperte («Da fare 6»); senza numero quando sono zero (`cb1-11`). `--space-8` sotto il selettore (tavola 28, come in #546).
- **Il +:** `.btn-icona--pieno` con `plus` 24, dopo l'`h2` nel DOM. Nome «Aggiungi una cosa da fare», `aria-expanded`, `aria-controls` verso il campo. Aperto, il segno ruota di 45° e diventa una × (pezzo condiviso S6); il nome non cambia, cambia `aria-expanded`.
- **Campo:** si apre subito sotto il titolo, a filo (`b-senza-foglio`: nessuno spazio), e la lista scende. Pezzo S4, forma del telefono: alto `--size-campo`, raggio `--radius-m`, bordo `--border-sottile` `--color-filo-campo`, a fuoco anello interno `--border-medio` `--color-inchiostro`, testo `--text-controllo-*`, nessun + dentro. Segnaposto «Cosa c'è da fare?», etichetta nascosta «Aggiungi una cosa da fare». Prende il fuoco all'apertura. Invio aggiunge, svuota il campo e lo lascia aperto con il fuoco. × o Esc chiudono, il fuoco torna sul +; quello che era scritto resta per la riapertura. `--space-3` sotto il campo.
- **Gruppi (per persona):** un gruppo per persona con cose aperte, **in ordine alfabetico** (la tavola ha Laura prima di Marco, che è chi guarda; niente «prima io») **(default)**; in fondo «Di chi capita» (nessuno scelto). Un gruppo senza cose aperte non c'è.
- **Titoletto del gruppo:** pezzo S1 `.titoletto-gruppo`, un `h3`: 600 `--text-sezione-*` (15/24) `--color-inchiostro-2`. Testo «Laura · 3», «Di chi capita · 1»: il nome, poi `span aria-hidden` « · », poi il numero e un `VisuallyHidden` « da fare» (letto «Laura 3 da fare»). Il nome della persona è quello del Nest, anche per chi guarda («Marco · 2»). `--space-5` sopra (tavola 21–22, dal titolo o dall'ultima riga), `--space-1` sotto.
- **Righe:** pezzo S2 `.riga-lista--spunta` dentro `List flush`: spunta neutra `Checkbox variant="round"` (F4b, 24, area 44) → `--space-3` → testo → pallino della persona 28 (pezzo S3) a destra. Due righe di testo: 72 (`padding-block: --space-4`); una riga: `min-height` `--size-riga-alta` (64). Titolo 600 `--text-corpo-forte-*` `--color-inchiostro`, è il `button.riga-lista__titolo` che apre la modifica come oggi. Riga sotto 400 `--text-corpo-size` (15, misurato) con interlinea `--text-nota-line` (18: con 22 la riga verrebbe 76; PR #821) `--color-inchiostro-2`, parti divise da « · ». Filo `--color-filo` tra le righe, niente dopo l'ultima del gruppo. Nessuna freccia.
- **Riga sotto:** «Entro venerdì», «Per Tommaso · entro sabato», nessuna riga se non c'è niente da dire («Rinnovare la tessera…»). «Di chi capita»: «Chi la fa la spunta», con la data davanti se c'è («Entro sabato · chi la fa la spunta»). Privata: in fondo « · solo tu» e il lucchetto 16 `--color-inchiostro-2` prima del pallino, come oggi. **Mai rosso per «tra poco»:** la tavola ha «Entro venerdì» grigio a due giorni. Rosso (`--color-allerta`, 600) solo se è passata: «Scaduta ieri», «Scaduta martedì» **(default, domanda 4)**.
- **Pallino:** della persona a cui tocca (`.membro-<codice>`), decorativo (`aria-hidden`): il nome è già nel titoletto e in un `VisuallyHidden` «, tocca a Laura» dopo il titolo, come oggi. «Di chi capita»: nessun pallino.
- **Per scadenza:** stesse righe, gruppi «Questa settimana · N» (le scadute in cima) e «Più avanti · N» (le senza data in fondo), con lo stesso `.titoletto-gruppo` **(default, domanda 3)**. Qui il pallino dice di chi è.
- **Fatte:** dopo i gruppi, in tutte e due le viste: `.titoletto-gruppo` «Fatte questa settimana» senza numero (`computer/02`, Passo 10, più recente di «Fatte oggi» di `cb1-11`; la nota del computer dice «come sul telefono») **(default, domanda 2)**. Righe con la spunta piena, titolo **400** `--color-inchiostro-2`, riga sotto «Fatta da Laura alle 9:30» (oggi), «Fatta da te, adesso» (meno di un minuto), «Fatta da Laura, lunedì» (altri giorni), «Fatta da te, ieri». Pallino pieno (F4b, domanda 1: attenuato scenderebbe sotto 3:1), anche se `cb1-11` lo sbiadisce.
- **Fondo:** `padding-bottom` del guscio sopra la barra in basso, come le altre pagine.

Il titolo fatto a 400 differisce da `.riga-lista--fatto` di F4b («peso invariato»): tutte le tavole di Casa (`cb1-09`, `cb1-11`, `computer/02`, `tablet/verticale/11`) lo disegnano a 400. Vale solo dentro `.riga-lista--spunta`.

**Spuntare:** la spunta si riempie in `--durata-rapida`; la riga resta ferma `--durata-ampia`, poi passa in «Fatte» (movimento ridotto: dissolvenza `--durata-rapida`, nessuno spostamento). Toast di oggi «Fatto: Pagare la mensa» + «Annulla». Il fuoco resta sulla spunta e la segue. Togliere la spunta da «Fatte» la rimette nel suo gruppo.

## 3. Tablet in verticale (600–899)

La pagina del telefono con schede, selettore, titolo, campo, gruppi e «Fatte» nella colonna `--size-colonna-tablet` (640) al centro (`verticale/12`: selettore 640 × 44, + a filo del bordo destro della colonna). Testata e barra in basso a tutta larghezza.

## 4. Computer (da 900 px e alta almeno 600)

**Cornice di Casa 2.0** (pezzo S5, vale anche per Spesa, Scadenze e Liste: va fatta una volta). Misure a 1280 da `02`:

- Barra in alto: «Casa» (C4 di #506), Cerca, campanella. Nessun pulsante «Nuovo …».
- Sotto, due colonne: a sinistra le voci di Casa, larghe `--size-colonna-casa` (296, **token nuovo, misurato**), `--space-8` dalla barra laterale; poi `--space-8`, un filo verticale `--border-sottile` `--color-filo`, `--space-8`; a destra la lista, `minmax(0, var(--size-colonna-media))` (600; a 1280 resta 546). `grid-template-columns: minmax(0, var(--size-colonna-casa)) var(--border-sottile) minmax(0, var(--size-colonna-media))` con `column-gap: var(--space-8)` (non `auto`: oltre 1280 la colonna `auto` del filo prende lo spazio libero; PR #821).
- Voce: un link alto 68 (misurato; `min-height`), raggio `--radius-l`, padding `--space-3` `--space-6`. Icona 20 in un quadrato 34 `--color-carta-2` raggio `--radius-s` (così nella tavola, anche se il telefono vuole icone nude), `--space-6` dal testo; titolo 600 `--text-corpo-forte-*`, sotto 400 `--text-corpo-*` `--color-inchiostro-2`. Scelta: fondo `--color-premuto`, `aria-current="page"`; il quadrato dell'icona resta `--color-carta-2` anche nella voce scelta (la tavola ha il fondo #F1F3F1, `--color-quieto` che non è nel codice, e il quadrato #F4F6F4 più chiaro: `--color-premuto` è il ruolo «scelto» della tavolozza e tiene il quadrato più chiaro del fondo). Mouse e premuto sulle altre: `--color-carta-2` (stati comuni: fondo trasparente sulla pagina; più chiaro della voce scelta, come nella tavolozza di Fable). Voci: Spesa `shopping-cart` «6 da prendere» · Da fare `list-checks` «3 aperte» / «1 aperta» / «Niente da fare» · Scadenze `alarm-clock` «La prossima tra 6 giorni» · Liste da riusare `copy` «5 liste» **solo quando la pagina esiste**. Icone nuove: `list-checks`, `alarm-clock`. `nav` con `aria-label` «Sezioni di Casa».
- Non c'è il selettore delle schede, né il filtro delle persone di oggi (non è nella tavola).

**Colonna Da fare:**

- Selettore della vista come sul telefono, a tutta la colonna, in cima **(default, domanda 1: la tavola non lo mostra)**; `--space-6` sotto.
- Titolo `.titolo-gruppo` senza +: `h2` «Da fare» e `__conto` «3 aperte» / «1 aperta»; con zero solo «Da fare».
- Campo sempre aperto (risposta 89 e nota di `02`), pezzo S4 forma computer: alto 48, raggio `--radius-pulsante`, bordo `--border-sottile` `--color-filo-campo`; `plus` 20 nudo `--color-inchiostro-2` a `--space-4` dal bordo; testo `--text-controllo-*`, segnaposto «Aggiungi una cosa da fare»; a destra `.tasto` «N» (visibile quando il campo non ha il fuoco). `--space-2` sotto il titolo.
- Tasto **N**: porta il fuoco nel campo, con le stesse regole delle altre lettere del guscio (non da un campo, non con un foglio aperto, spento con le scorciatoie spente). Oggi N clicca solo il pulsante della barra: pezzo S7.
- Gruppi, titoletti e righe come sul telefono; righe con `padding-block: --space-6`: con la riga sotto a interlinea 18 fanno 88 (le tavole `02` e `orizzontale/03` misurano 91 tra due fili; 3 px accettati per tenere la riga uguale al telefono, PR #821).
- Fatte: come sul telefono ma **senza pallino** (`02` e `orizzontale/03`).
- Mouse sulla riga: `--color-carta-2` da bordo a bordo (la riga sta sulla pagina bianca: `--color-carta` non si vedrebbe; PR #821). Premuto uguale.

**Da 900 a 1279:** barra a icone, stesse due colonne (`orizzontale/03` a 1194). Al 200% le due colonne restano: le voci si stringono e vanno a capo.

## 5. Stati

- **Niente da fare, qualcosa fatto in settimana (`cb1-11`).** Telefono: selettore e titolo «Da fare» senza numero con il +; subito sotto, a filo come nella tavola, il riquadro `.riquadro-nest` (C9, già nel codice: bordo `--color-filo-2`, raggio `--radius-l`, padding `--space-5`; misurato 342 × 139 con due righe di testo, come `cb1-15`): icona `circle-check` 24, titolo `p` «Niente da fare», testo «Avete chiuso tutto. Le cose nuove si aggiungono con il + qui sopra.». Poi «Fatte questa settimana» a `--space-6`. Non è un comando. Computer: campo, poi il riquadro a `--space-4`, testo «Avete chiuso tutto. Le cose nuove si aggiungono dal campo qui sopra.».
- **Niente da fare e niente fatto in settimana (anche il primo giorno).** Stesso riquadro senza «Avete chiuso tutto.»: «Le cose nuove si aggiungono con il + qui sopra.» (computer: «… dal campo qui sopra.»). Non dice «chiuso tutto» quando non c'era niente (nota di `oggi/`).
- **Una sola persona adulta nel Nest.** «Hai chiuso tutto.» al posto di «Avete chiuso tutto.».
- **Ultima cosa spuntata.** Dopo `--durata-ampia` compare il riquadro; il fuoco va all'`h2` «Da fare» (`tabIndex={-1}`); il toast con «Annulla» resta.
- **Caricamento, telefono.** Testata, schede, selettore, titolo senza numero e + subito, tutti attivi (si può già aggiungere, come il campo di `06`). Sotto: una barra `.skeleton` larga 80 alta `--text-sezione-line`, poi tre righe a scheletro alte 72 (cerchio 24, due barre 60% e 35%, cerchio 28 a destra). Contenitore `aria-busy="true"` + «Caricamento in corso». Pulsazione; con movimento ridotto ferme. Mai spinner.
- **Caricamento, computer (`06`).** Voci di Casa subito (sottotitoli a scheletro, barra larga 96); titolo senza conto; campo attivo; sei righe a scheletro alte come le righe (cerchio 40, due barre).
- **Errore di lettura.** Telefono: `PageError` 2.0 con i testi standard al posto della lista; testata, schede e selettore restano; «Riprova» rilegge. Computer: le voci restano; nella colonna, al posto di gruppi e campo, `Alert variant="errore"` «Non riusciamo a caricare le cose da fare. Controlla la connessione e riprova.» + «Riprova» (`Button variant="link"`).
- **Senza rete.** `Alert variant="offline"` fermo in cima al contenuto, sotto la testata (computer: in cima alla colonna della lista, sopra il selettore, come `07`): «Sei senza rete.» in grassetto (prop `lead`, al posto del predefinito «Sei offline.») e «Puoi continuare a spuntare e ad aggiungere: parte tutto appena torna la connessione.» (testo di `cb1-09`). Nessun «Riprova»: riprova da solo (Componenti 2.0). Forma dell'avviso di F4a (fondo `--color-allerta-fondo`), non il riquadro bianco di `cb1-09`. Le righe non ancora partite aggiungono in fondo alla riga sotto « · in attesa di connessione» (se la riga sotto è vuota: «In attesa di connessione»); in «Fatte»: «Fatta da te · in attesa di connessione» (decisione 93).
- **Salvataggio non riuscito (server).** La riga torna com'era; toast «Non siamo riusciti a salvare la modifica. Riprova tra qualche secondo.» (testo di oggi).
- **Disabilitato.** Nessun controllo disabilitato nella pagina. Le righe ancora senza id (`tmp-`) hanno il titolo come testo, non come pulsante, come oggi.

## 6. Testi nuovi (in `messages/it.ts`)

Chiavi proposte, lo sviluppatore può cambiarle:

- `todo.view.label`: Come vedi le cose da fare
- `todo.view.byPerson` / `byDate`: Per persona / Per scadenza
- `todo.title`: Da fare
- `todo.countDesktop`: {n} aperte · one «1 aperta»
- `todo.add`: Aggiungi una cosa da fare
- `todo.addPlaceholderPhone`: Cosa c'è da fare?
- `todo.group.person`: {nome} · {n} (nascosto: « da fare»)
- `todo.group.anyone`: Di chi capita · {n}
- `todo.group.thisWeek` / `later`: Questa settimana · {n} / Più avanti · {n}
- `todo.group.done`: Fatte questa settimana
- `todo.info.anyone`: Chi la fa la spunta
- `todo.info.overdue`: Scaduta ieri · Scaduta {giorno}
- `todo.info.private`: solo tu
- `todo.info.doneToday`: Fatta da {nome} alle {ora} · Fatta da te alle {ora}
- `todo.info.doneNow`: Fatta da te, adesso
- `todo.info.doneDay`: Fatta da {nome}, {giorno} · Fatta da te, ieri
- `todo.info.pending`: in attesa di connessione
- `todo.hidden.assignee`: , tocca a {nome}
- `todo.empty.title`: Niente da fare
- `todo.empty.closedMany` / `closedOne`: Avete chiuso tutto. / Hai chiuso tutto.
- `todo.empty.howPhone` / `howDesktop`: Le cose nuove si aggiungono con il + qui sopra. / Le cose nuove si aggiungono dal campo qui sopra.
- `todo.offlineLead` + `todo.offline`: «Sei senza rete.» + «Puoi continuare a spuntare e ad aggiungere: parte tutto appena torna la connessione.»
- `todo.loadError`: Non riusciamo a caricare le cose da fare. Controlla la connessione e riprova.
- `casa.nav.label`: Sezioni di Casa
- `casa.sub.todoZero`: Niente da fare

Restano quelli di oggi: toast «Fatto: {titolo}» + «Annulla», «Aggiunto: {titolo}» (annuncio), «Segna come fatto: {titolo}» / «Rimetti da fare: {titolo}» (spunta), «Modifica: {titolo}» (titolo). Spariscono «Niente da fare, per ora», «Niente da fare per te», «Mostra tutte le cose da fare» e i chip delle persone.

## 7. Accessibilità

- Un solo `h1` «Casa» (come oggi). `h2` «Da fare»; titoletti `h3`; il riquadro vuoto ha un `p`, non un titolo.
- **Fuoco, telefono:** «Vai al contenuto» → Cerca → Notifiche → schede → selettore della vista → + → campo (se aperto) → per ogni riga spunta e titolo, gruppo per gruppo → «Fatte» → barra in basso. **Computer:** barra laterale → Cerca, campanella → voci di Casa → selettore → campo → righe.
- Cambio di vista: il fuoco resta sul selettore; un `aria-live="polite"` (quello che la pagina ha già) dice «Per persona, 6 da fare» / «Per scadenza, 6 da fare».
- Contrasti (chiaro / scuro): titoli e nomi `--color-inchiostro` 15,76:1; titoletti, numeri, righe sotto, titoli fatti, testo del riquadro `--color-inchiostro-2` 5,86:1 (9,42:1); scaduta `--color-allerta` 6,54:1; voce di Casa scelta: titolo `--color-inchiostro` su `--color-premuto` 13,60:1 (11,04:1), «3 aperte» `--color-inchiostro-2` 5,06:1 (6,58:1), anello `--color-fuoco` 10,23:1; segno del + `--color-latte` su `--color-azione` 11,86:1 (circa 4,8:1); bordo della spunta e del campo `--color-filo-campo` 3,19:1; voce scelta del selettore `--color-inchiostro` su `--color-superficie`, non scelta `--color-inchiostro-2` su `--color-premuto` (come A4); iniziali da 4,55:1; testo dell'avviso senza rete `--color-inchiostro` su `--color-allerta-fondo`, come F4a.
- Aree di tocco: spunta 44 (disegno 24), titolo-pulsante sulla colonna del testo, + 44, voci del selettore 44, voci di Casa 68, campo 56/48. Il + e la prima riga non si sovrappongono: tra loro c'è il titoletto del gruppo.
- Testo al 200%: selettore impilato (`contenitore-selettore`, regola esistente); `.titolo-gruppo` va a capo con il + a destra; titoletti e righe vanno a capo, pallino e spunta restano ai lati (contenitore `riga`); riquadro e campo crescono in altezza.

## 8. Pezzi condivisi che mancano su `main` (richiesta condivisa)

- **S1** `.titoletto-gruppo` (+ `__conto`): 600 `--text-sezione-*` `--color-inchiostro-2`, `margin: 0`. Serve anche a Spesa («Prese»), Scadenze («Entro un mese»), Animali.
- **S2** `.riga-lista--spunta` (variante di `.riga-lista--2`): spunta → `--space-3` → testo `flex: 1` → coda (lucchetto, pallino) con `gap: --space-3`; `padding-block: --space-4`, `min-height: --size-riga-alta`; titolo 600 `--text-corpo-forte-*`; riga sotto 400 `--text-corpo-size` con interlinea `--text-nota-line` `--color-inchiostro-2`; con `.riga-lista--fatto` titolo 400 `--color-inchiostro-2`; da 900 px `padding-block: --space-6`; mouse e premuto `--color-carta-2`. Componente proposto: `CheckRow` in `src/components/ui/List/` (spunta, titolo-pulsante, riga sotto, coda), così A7 e A9 la riusano.
- **S3** `Avatar size="pila"` (28, `--size-avatar-pila`, iniziale 700 `--text-avatar-m-size`), oggi solo dentro `AvatarStack`.
- **S4** `QuickAddField` 2.0: prop `layout="telefono" | "computer"`, `placeholder` separato da `label`, `shortcutHint` («N»), forme di §2 e §4; la vecchia `.campo-rapido` resta finché Spesa non passa.
- **S5** Cornice di Casa 2.0 da computer (`CasaFrame`): `nav.casa-voci`, `.casa-voce` (`__icona`, `__titolo`, `__sotto`), token `--size-colonna-casa: 296px` in `globals.css` e `token.css`; via le tre colonne di oggi e il filtro delle persone. Tocca Spesa e Scadenze: suite completa prima del merge.
- **S6** `.btn-icona--pieno[aria-expanded="true"] .icona { transform: rotate(45deg) }`, transizione `transform` `--durata-apertura` `--curva-entrata` (Fable: 560 ms, non è un token); movimento ridotto: nessuna rotazione, il segno passa da `plus` a `x`.
- **S7** Tasto N senza pulsante nella barra: fuoco sul campo marcato dalla pagina (`data-tasto-nuovo`), riga «N · Aggiungi una cosa da fare» nell'aiuto delle scorciatoie.
- **Icone nuove:** `list-checks`, `alarm-clock` (Lucide 0.460.0).
- Già nel codice, si usano così: `.titolo-gruppo`, `.btn-icona--pieno`, `.riquadro-nest`, `.selettore--vista`, `SectionSwitcher`, `Checkbox variant="round"`, `Alert variant="offline"`, `PageError`, `Skeleton`, `.tasto`, `List flush`.

## 9. Domande (non bloccanti: valgono i default)

1. **Schede e vista.** Le tavole di Casa sul telefono non disegnano le schede «Spesa · Da fare · Scadenze» e mettono il selettore della vista subito sotto «Casa»; il computer non disegna il selettore della vista né i gruppi per persona. _Default:_ schede di oggi sopra, selettore sotto, e su computer stessa vista e stessi gruppi del telefono in cima alla colonna. Da chiedere a Fable con A7 e A9.
2. **«Fatte oggi» o «Fatte questa settimana».** _Default:_ «Fatte questa settimana» ovunque (passo più recente, nota «come sul telefono»), con l'ora per le cose di oggi.
3. **Vista «Per scadenza».** Non disegnata. _Default:_ «Questa settimana» e «Più avanti», come i gruppi di oggi.
4. **Rosso.** _Default:_ rosso solo per le scadute, mai per «entro venerdì» (oggi è rosso fino a tre giorni prima). Per l'analista.
5. **Ordine dei gruppi e cosa aggiunge il campo.** _Default:_ alfabetico, «Di chi capita» in fondo; la cosa aggiunta dal campo va dove la mette il requisito (a nessuno = «Di chi capita»).
