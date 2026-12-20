# #548 · A15 Liste dei desideri · specifica grafica

Designer, 20/12/2026. Qui c'è solo quello che le tavole non dicono. Rotte, testi, dati ed esiti sono nel requisito, `548-liste-desideri.md` (citato con «§»): **dove questo file e il requisito si contraddicono, vale il requisito**. Guscio: `506-guscio-navigazione-grafica.md`. Pezzi già definiti e riusati: `ListRow` 2.0 con `avatar` (C8), `ValueRow`, `.titolo-gruppo` e `.riquadro-nest` (C9), `ChipGroup scroll`, `Sheet` e finestra C7, `Panel`, `ConfirmDialog` 2.0, `PageError` 2.0, `Alert variant="offline"`, `Toast`. Tavole a 2x: le misure sono già divise per 2. La pagina pubblica cambia solo nei testi per i link di Natale (§7).

Nomi usati qui: **Elenco** `/liste-desideri`; **Lista** `/figli/[id]/lista-desideri`; **Idea** `/figli/[id]/lista-desideri/[idea]`; **Condividi** il foglio del link (§1 del requisito).

## 1. Quali tavole valgono

| Parte               | Telefono (Passo 6)             | Computer (Passi 12 e 13, `computer/desideri-e-aiutanti-p12-16/`)                |
| ------------------- | ------------------------------ | ------------------------------------------------------------------------------- |
| Elenco              | `telefono/app-fase-b/cb1-23`   | `01` (colonna di sinistra)                                                      |
| Lista               | `cb1-24`                       | `01` (colonna di destra)                                                        |
| Idea                | `cb1-25` (pagina)              | `02` (pannello a destra)                                                        |
| Condividi           | `cb1-26` (foglio)              | `03` (finestra al centro)                                                       |
| Lista vuota         | `cb1-27`                       | `04`                                                                            |
| Caricamento, errore | non disegnati (§5)             | `09`, `10`                                                                      |
| Al buio             | nessuna: ruoli della tavolozza | `01` scuro dal canvas; le altre in `scuro-derivato/`, non approvate una per una |

Il tablet in orizzontale (`docs/design/tablet/altre-pagine/07`) segue la forma del computer con le stesse regole; in verticale vale il telefono (D8).

## 2. Differenze volute dalle tavole

1. **«Solo per noi» (decisione 212, D7).** Taglia e numero di scarpe stanno in un campo a parte. Nella riga dell'idea si leggono prima della nota, come nella tavola («N. 33, regolabili»); nella pagina dell'idea sono la prima riga di «L'idea», con «Non si vede dal link.» (§3 del requisito). «Body da danza rosa» di `cb1-24` («9 anni») è superato dal computer: «Taglia 134».
2. **«Che cosa non si vede»:** «Cognome, età, scuola, taglie, chi siete voi, chi ha prenotato» su ogni formato. Il «taglie in anni» di `03` non si usa: le taglie stanno in «Solo per noi», che dal link non si vede mai.
3. **Figlio senza idee:** «Ancora nessuna idea» (requisito) al posto di «Nessuna idea, per ora» di `04`.
4. **«Segna come ricevuto»** chiede conferma (decisione del coordinatore, §3 del requisito): `ConfirmDialog` con l'azione `primary`, non rossa.
5. **«Condividi la lista» e «Nuova idea» durante il caricamento e l'errore** (`09`, `10`): «Condividi la lista» non c'è, come nelle tavole. «Nuova idea» resta al suo posto ma è inattiva (`aria-disabled="true"`, `--opacity-disabilitato`): senza dati non si sa per chi. Le tavole la disegnano attiva.
6. **Il rettangolo grigio dietro l'errore di `10`** (senza margini né raggio, attaccato al segno) è l'evidenziazione del canvas, non un fondo: `PageError` 2.0 resta su bianco.
7. **Icone delle idee** dal titolo (§5 del requisito). Il pallone a pentagoni della tavola non è in Lucide 0.460.0: per «sport» si usa `volleyball`, l'unica palla del set.
8. **Nell'app niente foto delle idee**, solo le icone (decisione del coordinatore). Le foto restano sulla pagina pubblica.

## 3. Telefono (fino a 899 px, o alto meno di 600)

Margini della pagina `--space-6`; niente barra in basso sulle tre pagine, come le altre pagine di dettaglio di Spazi. Testata di dettaglio di F5 con la freccia D.

**Righe e frasi (misurate sulle tavole, correzione del 20/12):** le righe delle pagine sono `ListRow` 2.0 così com'è, senza varianti: titolo `--text-corpo-forte-*` (15/20, 600 se porta altrove, 400 se è ferma), riga sotto `--text-nota-*` (13/18) `--color-inchiostro-2`. Nelle tavole titoli e righe sotto misurano quanto nella tavola di riferimento delle righe 2.0 (`componenti/k1-03`), non 17/25. Le frasi sotto le liste e nei riquadri misurano 14/20: `--text-piccolo-*`.

### Elenco (`cb1-23`)

- **Testata:** solo la freccia (ripiego `/spazi`).
- **Titolo:** `h1` 700 `--text-titolo-pagina-*`; sotto, a `--space-2`, la frase 400 `--text-sottotitolo-*` `--color-inchiostro-2`.
- **Figli:** `List flush` di `ListRow avatar` (C8, pallino 40 con l'iniziale da `memberInitials`) con `arrow`: titolo e riga sotto della `ListRow` 2.0; la riga sotto va a capo (tavola). Ogni riga è un link alla Lista.
- **«Le prossime occasioni»:** `h2` 700 `--text-titolo-sezione-*`, `--space-10` sopra. Sotto, `List flush` di righe **ferme** (niente freccia né fuoco) con la colonna della data: `ListRow date` (§9 R4), larga `--size-avatar-riga` (40) e centrata; giorno breve 400 `--text-nota-*` `--color-inchiostro-2` («ven», `formatWeekdayShortLower`), sotto il numero 700 `--text-titolo-sezione-*` `--color-inchiostro` a cifre tabellari. Titolo 600 `--text-corpo-forte-*` (come nella tavola, anche se la riga è ferma), riga sotto della `ListRow` 2.0. A destra, per i compleanni, `Avatar size="pila"` (28) del figlio, decorativo; Natale non ha pallino.
- **Nota finale:** a `--space-4` dall'ultima riga, 400 `--text-piccolo-*` `--color-inchiostro-2`.
- **Fondo:** `padding-bottom` `--space-10` più l'area sicura.

### Lista (`cb1-24`, vuota `cb1-27`)

- **Testata:** freccia e, a destra, «Condividi»: icona `share` 20 e testo 600 `--text-controllo-*` sottolineato, area 44, `aria-haspopup="dialog"`. È `BarAction` con il testo visibile (R1). Senza idee «Condividi» non c'è.
- **Testa:** `.testa-persona--media` (R5): pallino 56 (`--size-avatar-tessera`) con l'iniziale, `h1` 700 `--text-titolo-pagina-*`, riga sotto 400 `--text-corpo-forte-*` (15/20, misurata su `cb1-24`) `--color-inchiostro-2` (sottotitolo della pillola scelta, §2 del requisito). Il pallino resta in alto quando il titolo va a capo.
- **Pillole:** a `--space-4` dalla testa, `ChipGroup scroll` di `Chip` a scelta singola (`aria-pressed`), ordine del §2 del requisito; l'ultima sfuma finché c'è altro a destra (tavola). Scegliere una pillola cambia le idee e la riga della testa, senza cambiare pagina né spostare il fuoco. Con la lista vuota non ci sono.
- **«Idee regalo»:** `.titolo-gruppo` (C9) con il numero 400 `--color-inchiostro-2` e, a destra, `.btn-icona--pieno` con `plus` (nome «Aggiungi un'idea per Sofia», `aria-haspopup="dialog"`). `--space-8` sopra.
- **Idee:** `List flush` di `ListRow` con `icon` nuda 24, `arrow` e link all'Idea. Titolo e riga sotto della `ListRow` 2.0. Prenotata: tra il testo e la freccia `Tag variant="quieta"` «Prenotato» (R6), centrato sulla riga.
- **Icone:** libro `book`, vestiti `shirt`, sport `volleyball`, scuola `backpack`, il resto `star` (R9).
- **Pillola senza idee:** al posto delle righe «Nessuna idea per questa occasione.», 400 `--text-piccolo-*` `--color-inchiostro-2`, `padding-block` `--space-4`, niente riquadro.
- **Nota sotto le idee:** a `--space-4`, 400 `--text-piccolo-*` `--color-inchiostro-2`, solo con almeno una prenotata.
- **Vuota (`cb1-27`):** sotto «Idee regalo» (senza numero) `.riquadro-nest` con `gift` 24 in alto, titolo 700 `--text-titolo-barra-*` (16/22, misurato), testo 400 `--text-piccolo-*` `--color-inchiostro-2`. Il riquadro è fermo (non è `EmptyState box`): si aggiunge con il +. Sotto, a `--space-3`, la nota 400 `--text-piccolo-*` `--color-inchiostro-2`.

### Idea (`cb1-25`)

- **Testata:** freccia (ripiego la Lista) e «Modifica» con `pencil` 20, come «Condividi» (R1), `aria-haspopup="dialog"`.
- **Titolo:** `h1` 700 `--text-titolo-pagina-*`; sotto, a `--space-2`, «Per Sofia · Natale» 400 `--text-sottotitolo-*` `--color-inchiostro-2`.
- **Prenotata:** a `--space-4`, `.riquadro-nest--icona` (R7) con `gift` 24 nudo e il testo 400 `--text-piccolo-*` `--color-inchiostro`. Non prenotata: il riquadro non c'è.
- **«L'idea»:** `h2` 700 `--text-titolo-sezione-*`, `--space-10` sopra; `List flush` di `ValueRow` senza azione, nell'ordine del requisito, solo le righe con un valore. «Solo per noi» ha sotto il valore «Non si vede dal link.» 400 `--text-nota-*` `--color-inchiostro-2` (R8). «Dove» ha a destra «Apri» (R8).
- **Azioni:** a `--space-6`, «Segna come ricevuto» `Button variant="secondary"` a tutta larghezza; a `--space-6`, «Elimina l'idea» `Button variant="pericolo"` a sinistra; a `--space-4` la frase finale 400 `--text-piccolo-*` `--color-inchiostro-2`.

### Condividi (`cb1-26`)

`Sheet` alto quanto il contenuto: X a sinistra, titolo al centro. Corpo: frase 400 `--text-piccolo-*` `--color-inchiostro-2`; tre `ListRow` ferme con `icon` (`eye`, `eye-off`, `link`), **senza fili** (tavola). Come le altre righe nei fogli (`.sottofoglio`, `.nuovo-impegno__righe`, #786) il titolo è 400 `--text-controllo-*` (16/22) e la riga sotto `--text-piccolo-*` (14/20) `--color-inchiostro-2`, misurati su `cb1-26`: è una regola del foglio (`.condividi-lista__righe .riga-lista--2 …`, accanto a quella di `.nuovo-impegno__righe` in `components.css`), non una variante di `ListRow`; la terza ha `trailing` `Toggle` con il nome «Link acceso» (il titolo non cambia; spento, la riga sotto diventa «Spento: nessuno può aprire la lista»). Frase finale come la prima. Piede fisso: `SheetFooter` con `cancelLabel` «Copia il link» e `action` «Manda il link».

## 4. Computer (da 900 px e alto almeno 600)

- **Barra in alto:** titolo «Liste dei desideri» (`p`), niente freccia; Spazi acceso nella barra laterale. Prima di Cerca «Condividi la lista» (`Button variant="secondary"` piccolo, `share` 16, `aria-haspopup="dialog"`, solo con idee); al posto di «Nuovo impegno» «Nuova idea» (`primary` piccolo con `plus`, tasto N). Servono R2 e R3.
- **Due colonne** (`01`): a sinistra `--size-colonna-casa` (296), poi il filo `--border-sottile` `--color-filo` alto quanto l'area, con `--space-8` per parte; a destra `minmax(0, 1fr)`. Valgono se il contenitore `contenuto` è largo almeno 900 px (come P7).
- **Sinistra:** righe dei figli senza fili, alte almeno 64, raggio `--radius-m`; quella scelta ha fondo `--color-carta-2` e `aria-current="page"`; le altre `--color-carta-2` al passaggio del mouse e `--color-premuto` premute. Pallino 40, nome 600 `--text-corpo-forte-*`, riga sotto 400 `--text-nota-*` `--color-inchiostro-2`. «Le prossime occasioni» è un titoletto 600 `--text-sezione-*` `--color-inchiostro-2` (come `.titoletto-gruppo`), `--space-8` sopra; righe come sul telefono, con il filo. Nota finale 400 `--text-piccolo-*`.
- **Destra:** pillole in cima, allineate con la prima riga dei figli; poi «Idee regalo» con il + tondo a filo (variante da computer di C9, stesso nome del telefono), le idee (riga sotto su una riga quando ci sta) e la nota.
- **Idea nel pannello** (`02`): `Panel` (420) con il titolo dell'idea e la X; la barra laterale passa alle icone. Corpo: riga «Per Sofia · Natale», riquadro prenotato, titoletto «L'idea» (600 `--text-sezione-*` `--color-inchiostro-2`), le `ValueRow`, la frase sull'eliminare. Piede: a sinistra «Elimina» (`btn-link`, tavola), a destra «Modifica» (`secondary`) e «Segna come ricevuto» (`primary`). La riga aperta ha `aria-current="true"` e fondo `--color-carta-2`.
- **Una colonna** (contenitore sotto 900 px, per esempio con il pannello aperto): la sinistra sparisce e sopra le pillole c'è una testa piccola, pallino 40 e nome 400 `--text-titolo-sezione-*` (`02`). Senza pannello e con il contenitore stretto (finestra tra 900 e circa 970 px) la colonna di sinistra va sopra, a tutta larghezza, senza la testa piccola.
- **Condividi** (`03`): finestra C7 (`--size-finestra`), titolo a sinistra, X a destra; righe come sul telefono con `--space-6` tra l'una e l'altra. Piede a due gruppi: «Copia il link» (`btn-link`) a sinistra; «Annulla» (`secondary`) e «Manda il link per mail» (`primary`) a destra.
- **Nuova idea e Modifica:** finestra C7 (§6).
- **Vuota** (`04`): il riquadro ha in più «Nuova idea» `Button variant="secondary"` e il testo dice «con «Nuova idea»» al posto di «con il + qui sopra».

## 5. Stati

| Stato                | Telefono                                                                                                                                                                                    | Computer                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Caricamento Elenco   | `loading.tsx`: freccia, `h1`, frase e `h2` veri; 2 righe a scheletro (cerchio 40, barre 40% alta 18 e 60% alta 14); 3 righe con la data a scheletro (barra 24 alta 14 sopra un quadrato 24) | `09`: titoletti veri; 2 + 3 righe a sinistra, 5 a destra (cerchio 40 al posto dell'icona, barre come nella tavola) |
| Caricamento Lista    | freccia vera, «Condividi» assente; cerchio 56 e due barre (50% alta 30, 70% alta 18); tre capsule `.skeleton` alte 40 (larghe 88, 160, 140); «Idee regalo» vero con il + inattivo; 5 righe  | come `09`                                                                                                          |
| Caricamento Idea     | freccia vera, «Modifica» inattivo; barre del titolo e della riga sotto; 4 `ValueRow` a scheletro                                                                                            | pannello con le stesse forme, piede inattivo                                                                       |
| Errore di lettura    | `PageError` 2.0 sotto la freccia, testi del requisito, «Riprova»                                                                                                                            | `10`: centrato nell'area, largo al massimo `--size-finestra-media` (480); l'errore dell'idea sta nel pannello      |
| Lista vuota          | `cb1-27`                                                                                                                                                                                    | `04`                                                                                                               |
| Nest senza figli     | sotto la frase, a `--space-8`, `.riquadro-nest` con titolo e testo del requisito e «Vai al Nest» (`Button variant="secondary"`, link)                                                       | uguale, a una colonna, nessuna colonna di destra                                                                   |
| Idea che non c'è più | si torna alla Lista con il `Toast` del requisito, fuoco su «Idee regalo»                                                                                                                    | si chiude il pannello, stesso `Toast`                                                                              |
| Senza rete           | `Alert variant="offline"` fermo in cima: «Sei offline.» · «Vedi le liste com'erano; per cambiarle serve la connessione.»                                                                    | uguale, sopra le due colonne                                                                                       |
| Testi lunghi         | nomi (40), titoli e note (80) vanno a capo; pallino e freccia restano in alto; il `Tag` va sotto il testo quando non ci sta; mai puntini                                                    | uguale                                                                                                             |
| Molte idee           | la pagina scorre, nessun limite                                                                                                                                                             | la colonna di destra scorre con la pagina                                                                          |

`aria-busy="true"` e «Caricamento in corso» su ogni scheletro. Gli errori di scrittura non toccano la pagina: stanno nel foglio, nel dialogo o nel `Toast` (§6).

## 6. Fogli, dialoghi e risposte

- **Nuova idea / Modifica** (non disegnati): telefono `Sheet tall` con X, titolo «Nuova idea per Sofia» o «Modifica l'idea», `action` «Aggiungi» o «Salva»; computer finestra C7 con piede «Annulla» e il `primary`. Campi, in ordine: «Che cosa» (`Field`, `data-autofocus`); «Occasione» (pillole C a scelta singola, preselezionata quella della Lista; «Compleanno» solo con la data di nascita); «Nota» (aiuto «La vede anche chi apre la lista dal link.»); «Solo per noi» (aiuto «Taglia e numero di scarpe. Non si vede dal link.»); in un `FieldGroup` «Costa circa» (numerico, «€» in fondo alla scatola) e «Dove si compra» (indirizzo). Limiti nel requisito (§7).
- **Errori dei campi** (sotto il campo, fuoco sul primo): «Scrivi che cosa vorrebbe Sofia.» · «Scrivi solo il numero, per esempio 45 o 24,90.» · «Questo indirizzo non si apre: copialo dalla pagina del negozio e incollalo qui.»
- **Salvataggio:** rotella nel pulsante, foglio bloccato; errore di rete o server con i testi del requisito in `Alert variant="errore"` in cima al corpo, che prende il fuoco. Riuscito: il foglio si chiude, resta scelta la pillola dell'idea, `Toast` «Idea aggiunta» (fuoco sul titolo della riga nuova) o «Modifiche salvate» (fuoco su «Modifica»).
- **Segna come ricevuto ed Elimina:** `ConfirmDialog` 2.0 con i testi del requisito; ricevuto con l'azione `primary`, elimina con il rosso pieno. Durante la scrittura la rotella è nel pulsante del dialogo. Riuscito: Lista (telefono) o pannello chiuso (computer), `Toast` del requisito, fuoco su «Idee regalo». Errore: il dialogo si chiude e l'avviso compare nella pagina dell'idea o nel pannello.
- **Interruttore del link:** cambia subito; durante la scrittura interruttore inattivo e `aria-busy` sulla riga; se non riesce torna com'era con `Alert variant="errore"` sopra le righe. Spento: «Copia il link» e l'azione piena sono inattivi. Lista mai condivisa: l'interruttore è spento ma «Copia il link» e «Manda il link» restano attivi e accendono il link prima di copiarlo o mandarlo (§4 del requisito).
- **Copia il link:** `Toast` del requisito; senza appunti il foglio esistente `CopyLinkSheet`.
- **Movimento:** fogli, finestra, pannello e dialogo come i componenti; pillole e righe senza animazioni proprie. Con il movimento ridotto solo dissolvenze.

## 7. Pagina pubblica, link di Natale

Nessun cambio di disposizione in `/desideri/<codice>`. Con un link di Natale cambiano solo i testi: `h1` «Il Natale di Sofia» al posto di «Il compleanno di Sofia»; il giorno resta «Il 25 dicembre.» o «Oggi.»; nell'aiuto di «Lo regalo io» «30 giorni dopo Natale» al posto di «30 giorni dopo il compleanno». Il resto, compresa la specifica di #702, non cambia.

## 8. Al buio

Solo ruoli (`--color-*`), nessun colore nuovo. Pallini con `.membro-<codice>` di `memberColorClass()`. Il `Tag` «Prenotato» resta `--color-inchiostro-2` su `--color-carta-2` (8,51:1 al buio).

## 9. Pezzi condivisi (`richiesta-condivisa`)

Oltre a quelle del requisito (§8: rotte, Spazi, `share.ts`):

- **R1** (= C1 di #565 e #547): `BarAction` con il testo visibile, per «Condividi» e «Modifica». Si costruisce una sola volta.
- **R2** (= R2 di #547): `DesktopBar` mostra l'azione secondaria della pagina («Condividi la lista») prima di Cerca, anche da 1024 px.
- **R3** nuovo: `DesktopBar` con l'azione **principale** della pagina al posto di «Nuovo impegno» (etichetta, icona, `onClick` o `href`, tasto N, stato inattivo), nello stesso registro di R2.
- **R4** nuovo: `ListRow date={{ weekday, day }}` (`.riga-lista__data`), colonna `minmax(var(--size-avatar-riga), max-content)`; la riusa Compleanni (`cb1-31`).
- **R5** nuovo: `.testa-persona--media`: pallino 56 (`--size-avatar-tessera`) al posto di 72 e riga sotto `--text-corpo-forte-*` (15/20, misurata su `cb1-24`) al posto di `--text-sottotitolo-*`; il resto uguale.
- **R6** nuovo: `Tag variant="quieta"` (`.etichetta--quieta`): fondo `--color-carta-2`, testo `--color-inchiostro-2`, 600 `--text-tag-*`, alta 24, raggio `--radius-s`. L'`.etichetta` di base ha fondo `--color-carta`, che sulle pagine bianche non si vede.
- **R7** nuovo: `.riquadro-nest--icona`: colonne `var(--size-icona-l) minmax(0, 1fr)`, `gap` `--space-3`, padding `--space-4`, icona allineata alla prima riga.
- **R8** nuovo, `ValueRow`: `help` (riga sotto il valore, 400 `--text-nota-*` `--color-inchiostro-2`) e `action="open"` con `href` esterno («Apri», `target="_blank"`, `rel` e nome del requisito).
- **R9** icone nello sprite, identiche da `lucide-static` 0.460.0 (le ho controllate nel pacchetto): `share`, `book`, `shirt`, `volleyball`, `star`. `backpack`, `gift`, `eye`, `eye-off`, `link`, `pencil` ci sono già. Se `share` è già arrivata con #148 o #671, non si aggiunge due volte.
- **Riga della rotta** in `app-routes.ts` (nella PR di A15, come per A13 e A17): niente barra in basso, Spazi acceso, `desktop: { title: «Liste dei desideri» }` senza freccia, R2 e R3 attivi.

## 10. Accessibilità

- **Titoli:** un `h1` per pagina (sul computer l'`h1` «Liste dei desideri» è `.visivamente-nascosto` nel contenuto, come C4 di F5); `h2` «Le prossime occasioni», «Idee regalo», «L'idea»; nei fogli, nei dialoghi e nel pannello il titolo è `h2`.
- **Fuoco, telefono:** Indietro → Condividi → righe dei figli, oppure pillole (una fermata per pillola) → + → idee. Righe ferme senza fuoco. **Computer:** barra laterale → barra in alto → figli → pillole → + → idee → pannello. Chiuso il pannello, il foglio o il dialogo, il fuoco torna sul controllo che l'ha aperto, salvo i casi del §6.
- **Nomi:** riga del figlio dal contenuto, senza `aria-label`; riga dell'idea dal titolo più «, prenotata» nascosto quando c'è il `Tag`; icone e pallini delle occasioni `aria-hidden`; pillole con `aria-pressed`; interruttore «Link acceso» con `aria-checked`.
- **Contrasti:** testi `--color-inchiostro` 15,76:1; secondario 5,86:1 sul bianco e 5,40:1 su `--color-carta-2` (riga scelta e `Tag`); rosso 6,54:1; frecce sottili `--color-inchiostro-3` solo decorative (2,98:1); bordi delle pillole e del riquadro `--color-filo-2` decorativi (la pillola scelta è piena).
- **Aree di tocco:** freccia, Condividi, Modifica, Apri, Elimina, Copia il link 44; pillole 40 con l'area di 44; il + 44; righe almeno 64.
- **Testo al 200%:** righe dei figli e delle idee vanno a capo (il `Tag` sotto), la colonna della data resta di almeno 40, le due colonne del computer diventano una.

## 11. Domanda

**«Elimina» nel pannello** (`02`) è in inchiostro, sul telefono è rosso. Il design system vuole il rosso per eliminare. Seguo la tavola (come qui) o metto il rosso anche nel pannello? Lo sviluppo può partire con la tavola: cambia solo la variante del pulsante.
