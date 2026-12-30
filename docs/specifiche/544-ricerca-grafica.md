# A11 · Ricerca: specifica grafica (#544)

Designer, 28/12/2026. Si legge con la issue #544 (requisito e CA-1…CA-31), con `docs/specifiche/544-ricerca.md` (dati di prova, formati, ordine, testi) e con le decisioni del coordinatore del 28/12: le nove domande non bloccanti chiuse con i default, **B1 = B** (senza rete resta l'avviso di oggi; cb1-37 è «dopo», blocco E).

Fonti: `docs/design/telefono/ricerca/ricerca-prima-di-scrivere.png` e `ricerca-i-risultati.png` (Passo 5), `app-fase-b/cb1-36-ricerca-nessun-risultato.png` (Passo 6); `cb1-37-ricerca-senza-rete.png` solo per il blocco E (§6). Computer: `computer/oggi/08-oggi-la-ricerca.png`, `regole.md` §7. Misure prese sui PNG a doppia densità e già tradotte in token. Qui c'è solo ciò che le tavole non dicono o dicono a metà: disposizione, colori e testi visibili nelle tavole valgono come sono. I testi esatti sono quelli di `544-ricerca.md` §4; qui ripeto solo dove stanno.

## 1. Pezzi usati

- **Testata del telefono:** `PhoneHeader` dettaglio con la sola freccia D (`BackLink`, «Indietro»), senza titolo né azioni (P11). `h1` nascosto «Cerca in casa».
- **Campo:** `.campo-ricerca` 2.0 (P1) con lente, input e, solo con testo, il pulsante `.campo-ricerca__svuota` con `circle-x` (P1, P2).
- **Pastiglie:** `ChipGroup scroll` (sfumatura a destra già nel componente) con `Chip`, icona 20 in `leading`: Impegni `calendar`, Spesa `shopping-cart`, Da fare `list-checks`, Scadenze `alarm-clock`, Persone `users`; «Tutto» senza icona. Numero con `count` (aspetto del `Chip`, anche sulla scelta).
- **Titoli dei gruppi:** `.gruppo-righe` con `.titoletto-gruppo` (S1 di Casa 2.0, qui `h2`). Con «Tutto» il solo nome; con un filtro il conto («4 impegni»), senza « · ».
- **Righe** dentro `List flush` (filo `--color-filo` tra le righe). Ogni riga-link ha `onClick={(event) => ctrl.onRowClick(row, event)}` (P9): salva la ricerca tra le recenti e apre la destinazione con `router.replace`, come oggi (CA-11). Il titolo arriva con la parola evidenziata (P10).
  - impegno: `ListRow` con `href`, `icon="calendar"`, `title`, `text`, `trailing` `Avatar size="pila"` **senza** `nameShown` (il pallino ha il nome «Sofia», che entra nel nome del link: CA-9), `arrow`;
  - impegno finito: la stessa con `.riga-lista--finita` (P4);
  - impegno «Solo io» di chi guarda: nella coda, prima del pallino, `Icon name="lock" size="s"` `--color-inchiostro-2` (decorativo) e `titleSuffix` «, visibile solo a te» (il testo nascosto di oggi);
  - impegno importato: `text` come nodo, con `SourceLabel` («Google», «Outlook») in testa alla seconda riga e uno spazio, come oggi in `Rows.tsx` e come R3 del calendario; mai sulle righe «Occupato»;
  - scadenza: `ListRow` con `icon="alarm-clock"`, la seconda riga di oggi; se urgente, `text` come nodo con `span.riga-lista__allerta` (la classe di Scadenze A9) e `VisuallyHidden` «, urgente»; pallino senza `nameShown`, freccia;
  - da fare: `CheckRow` (S2) con la spunta tonda come in Casa · Da fare e il titolo link (P5); pallino nella coda (decorativo in `CheckRow`), quindi il nome va in `hiddenText` («, tocca a Laura», come Casa); privata con `locked` e «, visibile solo a te» in testa a `hiddenText`; urgente con `infoTone="allerta"` di `CheckRow`; nessuna freccia (come S2);
  - spesa: `ListRow` con `icon="shopping-cart"` e freccia;
  - persona: `ListRow avatar` (C8, pallino 40, con `nameShown`: il nome è già scritto) con il solo nome e freccia;
  - «Occupato» degli altri: come oggi, ferma, senza freccia né evidenziato.
- **Parola cercata:** `mark.evidenzia` 2.0 (P3).
- **Ricerche recenti:** `ListRow` con `onClick`, `icon="history"`, titolo 600, senza freccia. «Cancella» `Button variant="link"` a destra del titoletto (nome «Cancella le ricerche recenti»), titoletto e pulsante in una riga `flex`, `justify-content: space-between`, `align-items: baseline`, che va a capo.
- **Riga dei 3 mesi:** `p.ricerca__nota`, 400 `--text-piccolo-*` `--color-inchiostro-2`.
- **Nessun risultato:** `.vuoto-nudo.vuoto-nudo--corpo` (P6), `Icon size="xl"` `search`, titolo `h2`; sotto, le due righe «Aggiungi …» in `List flush`: `ListRow` con `onClick`, `icon="circle-plus"` (da fare) e `icon="calendar"` (impegno), titolo 600, senza freccia.
- **Errore e senza rete:** `Alert` come oggi (§4), con «Riprova».
- **Caricamento:** `SkeletonGroup` con `.scheletro-righe` (P7).

Escono: «Persone» a pastiglie, «Prova a cercare», «Annulla», `.icona-riquadro`, `.scheda.lista`, `.sezione__testa` della pagina. Le classi restano finché le usa qualcuno.

## 2. Telefono (390) e web da telefono

Sotto 900 px, e sempre con la finestra alta meno di 600 (D8), la pagina `/ricerca` senza barra in basso.

Distanze: margini laterali `--space-6`; testata → campo `--space-1` (nelle tavole il campo sta a 68 px); campo → pastiglie `--space-4`; pastiglie → primo titoletto `--space-6`; tra due gruppi `--space-5` (`.gruppo-righe`); ultima riga → riga dei 3 mesi `--space-2`; campo → avviso `--space-4`, avviso → titoletto «Ricerche recenti» `--space-6`; campo → lente del vuoto `--space-12` (senza pastiglie) o pastiglie → lente `--space-8` (filtro scelto a zero); testo del vuoto → righe «Aggiungi …» `--space-3`.

- **Segnaposto del campo:** «Cerca in casa» in `--color-inchiostro`, come nelle tavole, solo su questa pagina; la palette al computer non cambia.
- **Seconda riga e ordine:** formati di `544-ricerca.md` §2 e ordine di §3 (Passo 5, domanda 7). In «Tutto» i gruppi seguono Impegni, Scadenze, Da fare, Spesa, Persone, non l'ordine delle pastiglie.
- **Impegno finito:** titolo 400 `--color-inchiostro-2`, la parola evidenziata resta 700 con lo stesso colore; seconda riga già `--color-inchiostro-2`; pallino pieno, non attenuato (tavola).
- **Testo lungo:** titoli e seconde righe vanno a capo, mai puntini; il pallino e la freccia restano centrati sulla riga come in `ListRow`.

## 3. Computer (1280)

Da 900 px, con la finestra alta almeno 600: il campo «Cerca» della barra in alto e la palette di #40 (`.palette`) restano come contenitore, come dice il requisito (§10); cambia il contenuto, senza pastiglie:

- **prima di scrivere:** il gruppo «Ricerche recenti» (titolo e «Cancella» come oggi in «Recenti», righe `history`), poi la riga dei 3 mesi `.ricerca__nota`; esce «Prova a cercare» con le sue pastiglie; senza recenti resta solo la riga dei 3 mesi;
- gruppi con `.palette__gruppo-titolo` nell'ordine del telefono, Persone compreso (pallino 24 al posto dell'icona);
- righe come oggi nella palette, con «finito» e la riga finita in `--color-inchiostro-2` (P4 vale anche qui); lucchetto, etichetta della fonte, pallino con il nome e «, urgente» come oggi in `Rows.tsx`;
- in fondo ai risultati la riga dei 3 mesi `.ricerca__nota` dentro `.palette__risultati`;
- **gruppo «Azioni»:** con risultati resta dopo l'ultimo gruppo, con le due righe `empty.addTodo` e `empty.addEvent` (icone `circle-plus` e `calendar`) al posto dell'unica «Aggiungi» di oggi, così con le frecce si arriva sempre a crearla; senza risultati il suo titolo sparisce e le stesse due righe stanno sotto il vuoto;
- nessun risultato: `.vuoto-nudo--corpo` compatto (lente `Icon size="l"`, titolo 600 `--text-corpo-forte-*`, testo `--text-piccolo-*`), poi le due righe «Aggiungi …» come opzioni della lista (`role="option"`, frecce e Invio, CA-27);
- il segno del tasto sulla riga attiva resta «↵» di oggi su tutte le righe (la tavola scrive «Invio»: si cambia solo con il fumetto di `08`, sotto);
- errore e senza rete con lo stesso `Alert` del telefono in cima a `.palette__risultati`; caricamento con `.scheletro-righe--compatte` (P7).

**Diverso da `08`:** la tavola disegna un fumetto attaccato al campo (400 px, largo quanto il campo), la palette di #40 è una finestra al centro di `--size-palette`. Il requisito tiene la palette; lo scarto lo segnalo al coordinatore per una issue a parte e qui non lo specifico.

## 4. Stati

- **Prima di scrivere:** `ricerca-prima-di-scrivere`. Senza ricerche recenti: solo pastiglie e riga dei 3 mesi, a `--space-6` sotto le pastiglie.
- **Sto cercando** (250 ms dopo l'ultima lettera): pastiglie come prima, senza numeri e con la scelta di prima; sotto, `.gruppo-righe` con due `.scheletro-righe`, `aria-busy` sul gruppo e testo nascosto «Caricamento in corso». Niente riga dei 3 mesi. Alla risposta le righe entrano con `.entra-dissolvenza` e le pastiglie cambiano ordine e numeri senza animazione (con un cambio di posto animato la pastiglia toccata scapperebbe sotto il dito).
- **Risultati:** `ricerca-i-risultati`. Tocco su una pastiglia: cambia solo il contenuto sotto, niente scheletro (i dati ci sono già).
- **Nessun risultato con «Tutto»:** `cb1-36`, nessuna pastiglia. Il campo resta a fuoco.
- **Nessun risultato nel filtro scelto** (CA-20): pastiglie visibili, la scelta senza numero; poi il vuoto con il titolo `empty.titleInFilter` e le stesse due righe.
- **Errore** (CA-21): pastiglie senza numeri, poi `Alert variant="errore"` con il testo `error` e «Riprova» (`Button variant="link"`, `loading` mentre riprova). Nessuna riga dei 3 mesi.
- **Senza rete** (B1 = B, CA-22): pastiglie senza numeri, poi `Alert variant="errore" icon="wifi-off"` con il testo `offline.browser` e «Riprova», come oggi (aspetto 2.0 dell'avviso d'errore: fondo `--color-allerta-fondo`, icona `--color-allerta`, testo `--text-piccolo-*`); sotto, le ricerche recenti. Al ritorno della rete l'avviso sparisce in `--durata-rapida` e compaiono i risultati.
- **Dopo «Cancella» delle recenti:** la sezione sparisce subito (niente animazione), toast «Ricerche recenti cancellate.» con «Annulla»; il fuoco va al campo.
- **Dopo «Aggiungi …»:** si apre il foglio di Aggiungi sopra la ricerca (da computer la finestra); chiuso senza salvare, il fuoco torna sulla riga toccata.
- **Disabilitato:** nessun controllo spento.

Tema scuro: solo token, nessun valore nuovo.

## 5. Accessibilità

- **Contrasti** (WCAG 2.1, valori dei token): testo su `mark` (`--color-inchiostro` su `--color-scelta-tenue`) 12,77:1, al buio 11,04:1; parola evidenziata della riga finita (`--color-inchiostro-2` su `--color-scelta-tenue`) 4,75:1, al buio 6,58:1; seconde righe, titoletti e riga dei 3 mesi `--color-inchiostro-2` sul bianco 5,86:1; filo del campo a riposo `--color-filo-campo` 3,19:1 sul bianco (al buio 4,8:1 su `--color-superficie`, il fondo del campo); campo a fuoco `--color-inchiostro` 15,76:1. Il filo sotto la parola (`--color-azione`) fa 9,61:1 in chiaro e 2,61:1 al buio: è decorativo, la parola si distingue già per il peso 700 e il fondo.
- **Ordine del fuoco, telefono:** Indietro, campo, «Cancella il testo», pastiglie, «Cancella le ricerche recenti», righe (nelle righe da fare: spunta, poi titolo). All'apertura il fuoco è nel campo; dopo «Cancella il testo» resta nel campo (CA-6).
- **Aree di tocco:** «Cancella il testo» 44 × 44 dentro il campo (icona 20, `::before`); pastiglie 40 con area 44 (`Chip`); righe almeno 64; spunta 26 con area 44 (S2); «Cancella» delle recenti 44 (`btn-link`); tutto il campo mette il fuoco (#312).
- **`mark`:** nessun testo aggiunto per lo schermo; il titolo si legge intero.
- **Testo al 200%:** pastiglie in fila che scorre, titoletto e «Cancella» vanno a capo, righe come `ListRow`.

## 6. Blocco E (dopo): `cb1-37`

Non entra nella prima versione. Se Francesco sceglie A in B1: `Alert variant="offline" bordered` (icona `--color-inchiostro`, nessun grassetto, `--space-3` sotto il campo) con `offline.local`; pastiglie nascoste; titoletti col solo nome; «Sto cercando nel resto…» come `.titoletto-gruppo` con due `.scheletro-righe` sotto. La regola generale `.avviso--offline.avviso--bordato` (oggi scritta solo per Oggi in `.oggi-pagina__avviso`) si porta allora in `components.css`, come chiede `componenti.md` («Pezzi condivisi di B6», `Alert bordered`).

## 7. Pezzi condivisi (nella PR della pagina su `shared/ricerca`, `544-ricerca.md` §6)

1. **P1 · `.campo-ricerca` 2.0:** `min-height: var(--size-azione)` al posto di `height` (#313), `border-radius: var(--radius-capsula)`, fondo `--color-superficie`, filo interno `--border-sottile` `--color-filo-campo`; con `:focus-within` filo interno `--border-fuoco` `--color-inchiostro` e **niente** `outline` (come i campi 2.0: il filo è il segno del fuoco; la regola §8.1 di #40 si toglie). Padding sinistro `--space-4`, lente 20 → testo `--space-3`. Le regole dell'area di tocco di #312 restano. Senza l'`outline` vanno riviste CA-61 di `tests/e2e/ricerca-apertura.spec.ts` e la prova dell'anello in `tests/a11y/ricerca.spec.ts`: ora il segno del fuoco è il filo di 2 px.
2. **P2 · `.campo-ricerca__svuota`:** `button type="button"` nudo nella colonna 3, icona `circle-x` 20 `--color-inchiostro`, area 44 con `::before`; c'è solo con testo. Icone nuove `circle-plus` e `circle-x` nello sprite, copiate identiche da Lucide 0.460.0. Si tolgono le regole di «Annulla» nel campo se nessun altro le usa.
3. **P3 · `.evidenzia` 2.0:** fondo `--color-scelta-tenue`, `color: inherit`, `font-weight: var(--weight-pieno)`, `padding: var(--space-0) var(--space-half)`, angoli in alto `--space-half` e in basso 0, `border-bottom: var(--border-scelta) solid var(--color-azione)`, `box-decoration-break: clone`. Il giallo di Liberi insieme esce dalla ricerca.
4. **P4 · `.riga-lista--finita`:** su `ListRow` (prop `finished`) e sulla riga della palette: titolo `--weight-normale` `--color-inchiostro-2`; `.evidenzia` dentro tiene il suo peso.
5. **P5 · `CheckRow href` e `onLinkClick`:** con `href` il titolo diventa `a.riga-lista__titolo` (le regole di #204 e #243 valgono già per `:is(button, a).riga-lista__titolo`); `onLinkClick?: (event: MouseEvent<HTMLAnchorElement>) => void` si chiama al clic sul link (la ricerca ci passa `ctrl.onRowClick`). `href` e `onOpen` non insieme.
6. **P6 · `.vuoto-nudo--corpo`:** `.vuoto-nudo__testo` a `--text-corpo-size` / `--text-sezione-line` (15/24, misurato su `cb1-36`), il resto come `.vuoto-nudo`; `overflow-wrap: anywhere` su `.vuoto-nudo__titolo` (il testo cercato può essere una parola di 100 caratteri).
7. **P7 · `.scheletro-righe`** (`__riga`, `__cerchio`, `__barra`, `__barra--nota`): la geometria di `.scheletro-oggi__riga` (cerchio `--size-avatar-riga`, barre `--space-3` e `--size-scheletro-nota`, larghezze 58/34 % e 71/51 %, filo `--color-filo`), senza toccare `TodaySkeleton`. `--compatte` per la palette: righe alte `--size-controllo`, cerchio al posto dell'icona da `--size-icona-m`, una barra.
8. **P8 · `.ricerca__nota`** e la riga titoletto + «Cancella» (`.ricerca__testa-recenti`): classi della pagina, solo token come sopra.
9. **P9 · `ListRow href` + `onClick`:** nella variante con `href`, `onClick?: (event: MouseEvent<HTMLElement>) => void` al posto di `onClick?: undefined`; si chiama prima della navigazione e può fermarla con `preventDefault()` (la ricerca lo fa e naviga con `router.replace`). Con `replace` e senza `onClick` resta com'è.
10. **P10 · titolo con la parola evidenziata:** `ListRow.title` e `CheckRow.title` diventano `ReactNode`; prop nuova `titleText?: string`, obbligatoria quando `title` non è una stringa, usata dove oggi il componente prende il titolo come testo (nomi e `aria-label` costruiti, `openLabel` di ripiego). I nomi accessibili restano testo semplice; la ricerca passa `title` con i `mark.evidenzia` e `titleText` = titolo intero.
11. **P11 · freccia indietro:** in `src/lib/app-routes.ts` la voce `/ricerca` passa da `phone: { kind: "none" }` a `phone: { kind: "detail", fallback: "/oggi" }`, senza titolo né azione, `bottomNav: false` invariato. La freccia torna alla pagina di prima se la ricerca è stata aperta dall'app, se no va a `/oggi` (CA-5); Esc fa lo stesso. Se il guscio non permette di tornare alla pagina di prima, la freccia la disegna la pagina con `BackLink` nella stessa posizione (decide il coordinatore, `544-ricerca.md` §6).

Nessun token nuovo.
