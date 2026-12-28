# A11 · Ricerca: specifica grafica (#544)

Designer, 28/12/2026. Si legge con la issue #544 (i CA li scrive l'analista in parallelo: dove un punto qui sotto dipende da una sua scelta è segnato **(analista)** e c'è il default).

Fonti: `docs/design/telefono/ricerca/ricerca-prima-di-scrivere.png` e `ricerca-i-risultati.png` (Passo 5), `app-fase-b/cb1-36-ricerca-nessun-risultato.png` e `cb1-37-ricerca-senza-rete.png` (Passo 6, vincono dove sono diversi), computer `docs/design/computer/oggi/08-oggi-la-ricerca.png` e `regole.md` §6–§7. Misure prese sui PNG a doppia densità e già tradotte in token. Qui c'è solo ciò che le tavole non dicono o dicono a metà: disposizione, colori e testi visibili nelle tavole valgono come sono.

## 1. Pezzi usati

- **Testata del telefono:** `PhoneHeader` dettaglio con la sola freccia D (`BackLink`, «Indietro»), senza titolo né azioni. L'`h1` «Cerca in casa» resta `.visivamente-nascosto`. Esce «Annulla» accanto al campo.
- **Campo:** `.campo-ricerca` 2.0 (R2) con lente, input e, quando c'è testo, il pulsante `circle-x` (R1, R2).
- **Filtri:** `ChipGroup scroll` (sfumatura a destra già nel componente) con `Chip`; icona 20 in `leading` (`calendar`, `shopping-cart`, `list-checks`, `alarm-clock`), «Tutto» senza icona; numero con `count`.
- **Titoli dei gruppi:** `.gruppo-righe` con `.titoletto-gruppo` (S1 di Casa 2.0: 600 `--text-sezione-*` `--color-inchiostro-2`, `--space-5` sopra, `--space-1` sotto). Sulla pagina sono `h2`.
- **Righe:** `List flush` + `ListRow` 2.0: `icon` 24, `title` (600, porta altrove), `text`, `trailing` con `Avatar size="pila"` (28, `aria-hidden`), `arrow`. Ricerche recenti e righe «crea»: `ListRow` con `onClick`, senza freccia e senza testo sotto.
- **Parola cercata:** `mark.evidenzia` 2.0 (R3).
- **Nota in fondo:** `p.ricerca__nota`, 400 `--text-piccolo-*` `--color-inchiostro-2`, `--space-2` sotto l'ultima riga.
- **Nessun risultato:** `.vuoto-nudo` con la variante `.vuoto-nudo--corpo` (R5), `Icon size="xl"` `search`, `h2`; sotto le righe «crea» a `--space-3`.
- **Senza rete:** `Alert variant="offline" bordered` (R4), `--space-3` sotto il campo.
- **Caricamento:** `SkeletonGroup` con `.scheletro-righe` (R6).
- **Errore:** `Alert variant="errore"` con «Riprova».

Escono dalla pagina: «Persone» con le pastiglie, «Prova a cercare» con gli esempi, «Annulla», la casella dei Da fare nella riga (le righe non contengono controlli), `.icona-riquadro`, `.scheda.lista`, `.sezione__testa`. Le classi restano in `components.css` finché le usa qualcuno.

## 2. Telefono (390) e web da telefono

Sotto 900 px e sempre con la finestra alta meno di 600 px (D8): la pagina `/ricerca`, senza barra in basso (come oggi).

Distanze: margini laterali `--space-6`; testata → campo `--space-3`; campo → pastiglie `--space-4`; campo → avviso `--space-3`; pastiglie (o avviso) → primo titoletto `--space-6`; tra due gruppi `--space-5` (`.gruppo-righe`); ultima riga → nota `--space-2`; campo → lente del vuoto `--space-12`; testo del vuoto → righe «crea» `--space-3`.

**Ordine delle pastiglie.** Prima di scrivere, fisso: Tutto, Impegni, Spesa, Da fare, Scadenze (`ricerca-prima-di-scrivere`). Con i risultati: Tutto, poi i tipi dal più numeroso al meno (a pari numero, l'ordine fisso), e i tipi a 0 spariscono tranne quello scelto (`ricerca-i-risultati`: Tutto 7, Impegni 4, Da fare 2, Spesa). **(analista)**: è dedotto dalla tavola.

**Gruppi.** Con un filtro scelto: un solo titoletto con il conto, «4 impegni». Con «Tutto»: un gruppo per tipo nell'ordine delle pastiglie, titoletto col solo nome («Impegni», come `cb1-37`), perché il numero è già sulla pastiglia.

**Seconda riga degli impegni** (dalle funzioni di `src/lib/datetime.ts`, `Europe/Rome`): giorno, ora d'inizio e di fine, poi luogo. «Oggi, 17:00–18:30 · Piscina comunale», «Sabato 21, 16:00–18:00» (stesso mese), «Sabato 12 dicembre, 15:00–16:00 · Piscina comunale». Vince l'intervallo di `cb1-37` (Passo 6) sull'ora sola del Passo 5. Senza luogo, `cb1-37` mette il nome di chi va («· Sofia»): **(analista)** se tenerlo; default sì, solo se è una persona diversa da chi guarda. Impegni finiti: in fondo, dal più recente, titolo 400 `--color-inchiostro-2` (anche la parola evidenziata), seconda riga «Sabato 31 ottobre · finito» senza ora. Da fare, spesa e scadenze: la seconda riga di oggi (`model.ts`). Righe «Occupato» degli altri: grigie, ferme, senza freccia, senza evidenziato (come oggi).

**Ricerche recenti.** Al massimo tre, la più nuova in alto; titolo 600 senza freccia. Il tocco scrive il testo e cerca subito. «Cancella» non è disegnato: default **(analista)** tenerlo come `Button variant="link"` piccolo a destra del titoletto, nome «Cancella le ricerche recenti», perché le ricerche restano nel browser.

## 3. Computer (1280)

Da 900 px, con la finestra alta almeno 600: niente pagina, il campo della barra in alto (`DesktopBar`) diventa il campo vero e i risultati scendono in un fumetto (`08`, `regole.md` §7). La palette al centro (`.palette`, 680) esce.

- **Campo a riposo:** come oggi (`--size-ricerca` 280, alto `--size-controllo`, `--radius-m`, fondo `--color-carta-2`, filo `--border-sottile` `--color-filo-campo`, testo «Cerca», `kbd.tasto` «/»).
- **Con il fuoco:** largo `--size-ricerca-fuoco` (400, R7), fondo `--color-superficie`, filo interno `--border-fuoco` `--color-inchiostro`; la `kbd` lascia il posto al `circle-x` quando c'è testo. Si allarga in `--durata-rapida` (solo `width`); con movimento ridotto subito. Sulla tavola `08` il campo misura 448 × 44: valgono 400 × 40 di `tokens-computer.md` (D-AC1:54), domanda 1.
- **Fumetto** `.fumetto-ricerca` (R8): `--space-1` sotto il campo, largo quanto il campo e allineato ai suoi bordi, fondo `--color-superficie`, `--radius-m`, `--shadow-fumetto`, padding `--space-2`; alto al massimo `calc(100dvh - var(--size-barra-alto) - var(--space-8))`, scorre dentro (`overscroll-behavior: contain`).
- **Righe del fumetto:** `role="option"`, alte almeno `calc(var(--size-controllo) - var(--space-half))` (38), `--radius-s`, padding `--space-2` × `--space-3`; icona 20, una riga sola «Nuoto Sofia · ogni mercoledì, 17:00» (400 `--text-corpo-*` `--color-inchiostro`, va a capo, niente puntini); pallino 24 per le persone. Riga attiva (frecce o mouse): fondo `--color-carta-2` e `kbd.tasto` «Invio» a destra. Titoli dei gruppi: 600 `--text-nota-*` `--color-inchiostro-2`, padding `--space-2` × `--space-3`.
- **Niente pastiglie** nel fumetto: i gruppi bastano. In fondo la nota dei tre mesi (`.ricerca__nota`, `--space-3` × `--space-3`).
- **Stati nel fumetto:** prima di scrivere le ricerche recenti (icona `history`); vuoto con `h2` 600 `--text-corpo-forte-*` «Niente con «idraulico»», la frase sotto in `--text-piccolo-*` `--color-inchiostro-2`, poi le righe «crea» come opzioni; senza rete e errore con lo stesso `Alert` del telefono in cima al fumetto; caricamento con due `.scheletro-righe` compatte (icona 20 al posto del cerchio, R6).
- **Tastiera:** «/» apre da ogni pagina (spenta mentre si scrive in un campo), frecce, Invio apre, Esc chiude e il fuoco torna al campo; un secondo Esc toglie il fuoco. Il fumetto si chiude anche con un clic fuori.

Tra 900 e 1279 px stesso comportamento; il campo si stringe fino a 120 come oggi.

## 4. Stati

- **Prima di scrivere:** `ricerca-prima-di-scrivere`. Senza ricerche recenti: niente titoletto, solo pastiglie e nota.
- **Sto cercando** (dopo la pausa di 250 ms): pastiglie ferme come prima di scrivere (ordine fisso, senza numeri), poi due `.scheletro-righe` dove andranno i risultati; `aria-busy` sul gruppo, testo nascosto «Caricamento in corso». Nessuna nota. Alla risposta le righe entrano con `.entra-dissolvenza` e le pastiglie prendono i numeri senza animazione.
- **Risultati:** `ricerca-i-risultati`.
- **Nessun risultato:** `cb1-36`, pastiglie nascoste; titolo, frase e righe «crea» di §5. Il campo resta a fuoco.
- **Nessun risultato nel filtro scelto:** pastiglie visibili (quella scelta senza numero). Titolo «Niente con «nuoto» in Spesa», frase «Ci sono altri risultati: guarda in «Tutto».», poi la sola riga «crea» del tipo scelto.
- **Senza rete, con la copia sul telefono:** `cb1-37`. Avviso bordato, pastiglie nascoste, titoletti col solo nome del tipo, risultati subito; finché la ricerca nella copia continua, il titoletto «Sto cercando nel resto…» con due `.scheletro-righe`, che alla fine spariscono in `--durata-rapida`. **(analista)**: oggi sul telefono c'è solo la copia di Oggi (F7b #691), non tre mesi; domanda 2.
- **Senza rete, niente trovato nella copia:** avviso bordato, poi `.vuoto-nudo` «Niente con «festa» tra le cose salvate» · «Quando torna la connessione cerchiamo anche nel resto.» e la sola riga «Aggiungi «festa» come impegno» (la coda di F7b accetta solo gli impegni).
- **Senza rete, nessuna copia** (scheda del browser): avviso bordato con il testo «senza copia» di §5; sotto le ricerche recenti, che scrivono il testo ma non cercano. Nessuna nota.
- **Errore:** `Alert variant="errore"` `--space-3` sotto il campo, con «Riprova» (`loading` mentre riprova); pastiglie nascoste, nessuna nota. Se cambia il testo la ricerca riparte da sola.
- **Torna la rete:** l'avviso sparisce (dissolvenza `--durata-rapida`) e la ricerca riparte con lo stesso testo e filtro.
- **Disabilitato:** nessun controllo spento; senza rete le pastiglie sono nascoste, non disabilitate.

Tema scuro: solo i token; nessun valore nuovo.

## 5. Testi

- **Campo:** segnaposto e nome «Cerca in casa» (telefono); nella barra del computer il testo resta «Cerca», il nome è «Cerca in casa». `h1` nascosto «Cerca in casa».
- **Pulsante `circle-x`:** nome «Cancella il testo».
- **Pastiglie:** gruppo «Filtra i risultati»; «Tutto», «Impegni», «Spesa», «Da fare», «Scadenze».
- **Titoletti:** «Ricerche recenti»; con un filtro «1 impegno» / «4 impegni», «1 cosa da fare» / «2 cose da fare», «1 cosa in spesa» / «3 cose in spesa», «1 scadenza» / «2 scadenze».
- **Nota** (prima di scrivere e sotto i risultati): «Cerchi negli ultimi 3 mesi. Con Plus, in tutto quello che avete scritto.» Finché Plus non c'è, solo «Cerchi negli ultimi 3 mesi.» (domanda 3).
- **Vuoto:** titolo «Niente con «{testo}»»; frase «Abbiamo cercato tra {tipi}, anche nei mesi passati.», con i tipi cercati in minuscolo e «e» prima dell'ultimo («impegni, cose da fare, spesa e scadenze»); «persone» solo se la ricerca le comprende **(analista)**.
- **Righe «crea»:** «Aggiungi «{testo}» alle cose da fare» (`circle-plus`), «Aggiungi «{testo}» come impegno» (`calendar`); col filtro Spesa «Aggiungi «{testo}» alla spesa» (`shopping-cart`), col filtro Scadenze «Aggiungi «{testo}» come scadenza» (`alarm-clock`).
- **Dopo «crea»:** se aggiunge subito (da fare, spesa) toast «Aggiunto alle cose da fare: «{testo}»» / «Aggiunto alla spesa: «{testo}»» con «Annulla»; impegno e scadenza aprono il foglio di Aggiungi col titolo già scritto, senza testi nuovi **(analista)**.
- **Senza rete:** con la copia «Sei senza rete. Cerchiamo in quello che è salvato sul telefono: gli ultimi tre mesi.»; senza copia «Sei senza rete. Per cercare serve la connessione: la ricerca riparte da sola appena torna.»; titoletto «Sto cercando nel resto…».
- **Errore:** «Non riusciamo a cercare in questo momento. Controlla la connessione e riprova.» · «Riprova».
- **Annunci** (`role="status"` nascosto): «7 risultati» / «1 risultato», «Niente con «{testo}»», «Sei senza rete: cerchiamo tra le cose salvate», «Ricerche recenti cancellate».
- **Impegno finito:** seconda riga «{Giorno} · finito».

Nei testi il «{testo}» è quello scritto, ripulito degli spazi in testa e in coda, mai tagliato: va a capo (`overflow-wrap: anywhere` sul titolo del vuoto e sulle righe «crea»).

## 6. Accessibilità

- **Contrasti** (WCAG 2.1, valori dei token): `--color-inchiostro` su `--color-scelta-tenue` 12,77:1 (scuro 11,04:1); `--color-inchiostro-2` su `--color-scelta-tenue` 4,75:1 (riga finita; scuro 6,58:1); `--color-inchiostro-2` sul bianco 5,86:1 (nota, seconde righe, titoletti); filo del campo `--color-filo-campo` 3,19:1 (scuro 5,63:1); campo a fuoco `--color-inchiostro` 15,76:1. Il filo sotto la parola (`--color-azione`) fa 9,61:1 in chiaro e 2,61:1 al buio: è decorativo, perché la parola è già distinta dal peso 700 e dal fondo. Avviso bordato: filo decorativo, testo `--color-inchiostro` sul bianco.
- **Ordine del fuoco, telefono:** Indietro, campo, «Cancella il testo», pastiglie (una per tab, la scelta entra in vista), «Cancella» delle recenti, righe, nota (non focalizzabile). All'apertura il fuoco va nel campo; dopo «Cancella il testo» torna nel campo.
- **Computer:** il campo è un `combobox` con `aria-expanded`, `aria-controls` sul fumetto (`listbox`) e `aria-activedescendant` sulla riga attiva (come la palette di oggi); i titoli dei gruppi sono `role="presentation"` con il gruppo `role="group"` e `aria-labelledby`.
- **Aree di tocco:** `circle-x` 44 × 44 dentro il campo (icona 20, `::before`); pastiglie 40 con area 44 (già nel `Chip`); righe almeno 64; il campo intero mette il fuoco (#312).
- **`mark.evidenzia`:** nessun testo aggiunto per lo schermo; il titolo si legge intero.
- **Testo al 200%:** titolo, seconda riga e righe «crea» vanno a capo; le pastiglie scorrono; avatar e freccia restano in cima alla riga (regole di `ListRow`).

## 7. Richieste condivise (una `richiesta-condivisa`, `shared/ricerca-544`)

1. **R1 · icone** `circle-plus` e `circle-x` nello sprite, copiate identiche da Lucide 0.460.0.
2. **R2 · `.campo-ricerca` 2.0:** `min-height: var(--size-azione)` al posto di `height` (#313), `--radius-capsula`, fondo `--color-superficie`, filo interno `--border-sottile` `--color-filo-campo`; con `:focus-within` filo `--border-fuoco` `--color-inchiostro` e **niente** `outline` (come i campi 2.0: il filo è il segno del fuoco). Padding `--space-4` a sinistra, lente → testo `--space-3`. `.campo-ricerca__svuota`: `button` nudo, icona 20 `--color-inchiostro`, area 44, colonna 3 della griglia; l'area di tocco di #312 resta.
3. **R3 · `.evidenzia` 2.0:** fondo `--color-scelta-tenue`, `color: inherit`, `font-weight: var(--weight-pieno)`, `padding: var(--space-0) var(--space-half)`, `border-radius: var(--space-half) var(--space-half) var(--space-0) var(--space-0)`, `border-bottom: var(--border-scelta) solid var(--color-azione)`, `box-decoration-break: clone`. Toglie il giallo di Liberi insieme dalla ricerca.
4. **R4 · `Alert offline bordered` nel codice generale:** porta in `.avviso.avviso--offline.avviso--bordato` le regole oggi solo in `.oggi-pagina__avviso` (icona `--color-inchiostro`, `position: static`, testo `--text-piccolo-*`, nessun `lead` predefinito né grassetto) come scritto in `componenti.md` («Pezzi condivisi di B6», `Alert bordered`); Oggi passa a quelle e non cambia un pixel.
5. **R5 · `.vuoto-nudo--corpo`:** `.vuoto-nudo__testo` a `--text-corpo-size` / `--text-sezione-line` (15/24, misurato su `cb1-36`), il resto come `.vuoto-nudo`.
6. **R6 · `.scheletro-righe`** con `__riga`, `__cerchio`, `__barra`, `__barra--nota`: la geometria di `.scheletro-oggi__riga` (cerchio `--size-avatar-riga`, barre `--space-3` e `--size-scheletro-nota`, larghezze 58/34 % e 71/51 %, filo `--color-filo`), `TodaySkeleton` la riusa. Variante `--compatta` per il fumetto: icona 20 quadrata `--radius-xs`, una barra, righe da 38.
7. **R7 · token** `--size-ricerca-fuoco: 400px` in `globals.css` e `docs/agenti/design/token.css`.
8. **R8 · `DesktopBar`:** `.campo-cerca-barra` diventa un `form role="search"` con l'input vero; `.fumetto-ricerca` ancorato sotto (§3). `SearchPalette` ed `@modal/(.)ricerca` da 900 px si tolgono nella PR della pagina.

## 8. Domande

1. Campo del computer con il fuoco: 400 × 40 (`tokens-computer.md`) o 448 × 44 (misurato su `08`)? Default 400 × 40.
2. Senza rete: la copia sul telefono di tre mesi esiste? Se no, vale solo «Senza rete, nessuna copia» e `cb1-37` resta per dopo. Default: senza copia finché F7b non la porta.
3. La nota cita Plus, che arriva dopo il lancio. Default: solo «Cerchi negli ultimi 3 mesi.» finché i piani non ci sono.
