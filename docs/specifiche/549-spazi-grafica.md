# #549 · A16 Spazi (ex Esplora): tessere e righe, punto novità, Il tuo Nest · specifica grafica

Designer, 26/11/2026. Fonti: `docs/design/telefono/` (D4) e `docs/design/computer/` (D5); token e Componenti 2.0 in `.claude/skills/design-system/riferimento/telefono.md` e `computer.md`; basi F2–F5 (`docs/specifiche/196-*`, `502-*` … `506-*`). Qui solo quello che le PNG non dicono. **Aggiornata il 30/11/2026:** Spazi su computer adesso è disegnato (`docs/design/computer/spazi-p12-16/01`–`05`, Passo 12, risposta 183 chiusa) e la sezione «Computer» qui sotto è rifatta su quelle tavole; la versione provvisoria (colonna di 720, «Il tuo Nest» in fondo, tessere `.dk-tl` alte 112) è superata. Dove la sezione «Computer» e le tabelle degli stati e dei testi dicono cose diverse per il computer, vale la sezione «Computer». Le domande aperte sono nel commento della designer su #549.

## 1. Quali PNG valgono

| Momento                           | PNG che vale                            | Passo | Nota                                                                                                                                   |
| --------------------------------- | --------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Pieno, famiglia                   | `scelte-p7/sc1-18`, `app-fase-b/cb1-28` | 7, 6  | Uguali: le prime quattro voci a tessere, le altre righe (risposta 133).                                                                |
| Fondo della pagina, «Il tuo Nest» | `scelte-p7/sc1-19`                      | 7     | Riga staccata dalle altre, in fondo (risposta 123).                                                                                    |
| Coppia                            | `app-fase-b/cb1-30`                     | 6     | Con le tessere: è già del Passo 7. La frase sotto le righe dice che cosa manca e perché.                                               |
| Aggiornamento non riuscito        | `app-fase-b/cb1-33`                     | 6     | Valgono l'avviso e i sottotitoli «salvati»; **la disposizione è quella del Passo 7** (tessere + righe), non le sole righe di `cb1-33`. |
| «Ogni cosa vive in un posto solo» | `app-fase-b/cb1-29`                     | 6     | Pagina di spiegazione: l'ingresso non è disegnato (domanda 3).                                                                         |
| Esplora dentro Spazi              | `gamification/gm4-06`                   | 5     | Tempo insieme e Stare bene sono righe di Spazi (risposta 154), non una pagina «Esplora». Dopo il lancio.                               |
| Punto delle novità                | `sc1-18` (barra)                        | 7     | Risposta 129.                                                                                                                          |
| Disco dell'assistente nella barra | tutte                                   | —     | Nascosto finché B15 non c'è (default 8 del piano).                                                                                     |

Computer e tablet in orizzontale (Passo 12, 30/11):

- **Pieno:** `computer/spazi-p12-16/01` (1280) e `02` (1440). Quattro tessere in fila; sotto «Altri spazi» a sinistra ed «Esplora» a destra; **niente «Il tuo Nest» nella pagina**; «Conti chiari» ultima riga (risposta 186).
- **Coppia:** `03`. Sale Compleanni a tessera; la frase sotto le righe dice che cosa manca.
- **Aggiornamento non riuscito:** `04`. Il nome del file dice «senza rete», ma l'avviso è quello pieno con «Riprova» e l'ora del salvataggio: è il caso «con copia» di F7.
- **Caricamento:** `05`. Titoli subito, tessere e righe a scheletro.
- **Tablet in orizzontale (1194):** `docs/design/tablet/altre-pagine/04-spazi-chiaro.png`, come il computer con la barra a icone.
- **Tema scuro:** `01-spazi-1280-px-scuro.png` (Passo 14); le altre al buio sono in `scuro-derivato/` (vale la tavolozza, D7).

## 2. Disposizione e misure (390 px)

Misure dalle PNG (780 px, divise per 2).

| Parte              | Misure e token                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Testata            | Testata di F5: `h1` «Spazi» 700 `--text-titolo-pagina-*` a sinistra, Cerca e Notifiche a destra (icone 24 nude, aree 44).                                                                                                                                                                                                                                                                                                                                                                    |
| Frase              | 400 `--text-sottotitolo-*` `--color-inchiostro-2`, `--space-6` sopra, `--space-4` sotto. Assente in `sc1-19` solo perché la tavola è scorsa: c'è sempre.                                                                                                                                                                                                                                                                                                                                     |
| Tessere            | Griglia `repeat(2, minmax(0, 1fr))`, `gap: var(--space-3)`. Tessera: `<a>` con bordo 1 px `--color-filo-2`, raggio `--radius-l`, padding `--space-4`, `min-height` 118, nessuna ombra. Icona nuda 24 in alto; titolo 700 `--text-titolo-barra-*` spinto in basso (`margin-top: auto`, almeno `--space-8` sotto l'icona); sotto, una riga 400 `--text-corpo-*` `--color-inchiostro-2`, che va a capo (`cb1-30`, «La mamma di Laura, sabato»). Le tessere di una fila hanno la stessa altezza. |
| Righe              | Righe B: icona nuda 24, titolo 600, sotto 400 `--color-inchiostro-2`, freccia sottile `chevron-right` `--color-inchiostro-3` a destra; `min-height` `--size-riga-alta`, divisore `--color-filo`. `--space-6` sopra la prima. Tutta la riga è il link.                                                                                                                                                                                                                                        |
| Frase della coppia | 400 `--text-corpo-*` `--color-inchiostro-2`, `--space-4` sopra e sotto, dopo l'ultima riga.                                                                                                                                                                                                                                                                                                                                                                                                  |
| «Il tuo Nest»      | Riga B con icona `house`, staccata: `--space-10` sopra, filo `--color-filo` sopra la riga, nessuno sotto. Titolo dal componente del nome («Il tuo …», F3 #502).                                                                                                                                                                                                                                                                                                                              |
| Fondo della pagina | `padding-bottom` della pagina con la barra (128): «Il tuo Nest» finisce sopra la barra, non sotto.                                                                                                                                                                                                                                                                                                                                                                                           |

**Regola delle tessere.** Le voci seguono un ordine fisso; le prime quattro **disponibili** sono tessere, le altre righe. Ordine: Animali, Ricette, Pasti, Liste da riusare, Compleanni, Liste dei desideri, Documenti, Contatti, Luoghi, Conti chiari (dopo il lancio, con la sua rotta: `computer/spazi-p12-16/01`), poi le voci di Esplora (Tempo insieme, Stare bene), poi «Il tuo Nest» sempre ultima e mai tessera. Una voce non disponibile non lascia un buco: senza animali (`cb1-30`) Compleanni sale a tessera. Al lancio si vedono solo gli spazi già costruiti (default 8); con meno di quattro:

- 3 tessere: due nella prima fila, una a metà larghezza nella seconda (non si allarga);
- 1 o 2 tessere: una sola fila;
- nessuna riga: dopo le tessere viene subito «Il tuo Nest».

**Esplora sta dentro.** Niente pagina «Esplora». Sul telefono niente titolo: Tempo insieme e Stare bene, quando esistono, sono righe come le altre (sul computer hanno una colonna con il titolo, sotto) (icone e sottotitoli li dà la loro issue). L'indirizzo `/esplora` e le sue sottopagine portano a `/spazi` (lo decide l'analista).

**Punto delle novità.** Pallino 8 (`--size-pallino-urgente`) `--color-allerta` con filo bianco 2 px sull'angolo in alto a destra dell'icona «Spazi» della barra, come in `sc1-18`, e nella barra laterale su computer (`computer/oggi/01`). Si spegne aprendo «Novità». La voce scelta della barra non lo nasconde.

### Computer (da 900 px e alta almeno 600)

Tavole `computer/spazi-p12-16/01`–`05` e `tablet/altre-pagine/04`. Misure prese sulla tavola `01` (1280 × 800, PNG a doppia densità); le altre larghezze le confermano. La forma si sceglie con la condizione del guscio di F5 (`useShellLayout() !== "telefono"`, la stessa di `.tessere--quattro`), non con una media query propria.

**Disposizione**

- **Guscio.** Barra laterale di F5 con «Spazi» scelta e il punto delle novità; in fondo alla barra il profilo «Marco · Il tuo Nest» verso `/nest`: è l'ingresso del Nest sul computer. Barra in alto di F5: «Spazi» (`p`), campo Cerca, Notifiche; **niente «Nuovo impegno», niente freccia**.
- **Margini.** Contenuto con `padding-inline: var(--space-8)` (a 1280 restano 944 px, a 1440 1104, a 1194 con la barra a icone circa 1058). Nessuna larghezza massima propria: vale `--size-contenuto-max` del guscio.
- **Frase in cima.** La stessa del telefono, 400 `--text-sottotitolo-*` `--color-inchiostro-2`; `--space-3` sotto la barra in alto, `--space-4` sopra le tessere. Solo con almeno uno spazio visibile.
- **Tessere.** `Tile` / `TileGrid columns={4}` (`.tessere.tessere--quattro`): **sempre quattro colonne** `repeat(4, minmax(0, 1fr))`, `gap: var(--space-4)`, a 1280 come a 1440 e a 900 (lì circa 180 px l'una: i nomi lunghi vanno a capo, come «Compleanni e ricorrenze» in `03`). Non diventano cinque e non si allargano a riempire: con due spazi visibili, due tessere larghe un quarto, allineate a sinistra (nota di Fable su `02`: «le prime quattro sono una scelta, non un riempimento»). Ogni tessera è alta almeno `--size-tessera-alta` (**nuovo**, 160 px: misurato 159–160 a 1280, 1440 e 1194); icona in alto, nome e riga sotto subito dopo, lo spazio libero resta in fondo. Bordo, raggio, padding e testi sono quelli di `.tessera` (#546): non si ridisegnano qui. Variante `.tessere--alte` (sezione 6).
- **Due colonne sotto le tessere.** `grid-template-columns: repeat(2, minmax(0, 1fr))`, `column-gap: var(--space-10)` (a 1280 colonne di 452), `--space-8` dalle tessere ai titoli. A sinistra «Altri spazi», a destra «Esplora»; partono alla stessa altezza, nessun filo tra loro. Quando il contenitore `contenuto` è più stretto di 45rem (testo al 200%) le due colonne vanno una sotto l'altra (query di contenitore, mai media query).
- **Titoli.** «Altri spazi» ed «Esplora» sono `h2` 700 `--text-titolo-sezione-*`, `--space-2` sotto. «Altri spazi» c'è solo se ci sono **sia** tessere **sia** righe: sopra deve esserci qualcosa di cui sono «altri».
- **Righe.** `List flush` con `ListRow` 2.0 (`icon`, `title`, `text`, `arrow`) a filo della colonna (icona sul bordo sinistro, freccia sul bordo destro), filo `--color-filo` tra le righe, nessun filo sopra la prima né sotto l'ultima. Alte quanto il contenuto (71 nella tavola, con due righe di testo; minimo `--size-riga-alta`). Mouse sopra: `--color-carta-2` da bordo a bordo della colonna (regola di `ListRow`); premuto `--color-premuto`. «Conti chiari» è l'ultima, dopo Luoghi, quando ha la rotta.
- **Frase «senza figli».** Sotto l'ultima riga, nella colonna di sinistra, 400 `--text-corpo-*` `--color-inchiostro-2`, `--space-6` sopra (`03`). Se non ci sono righe, sotto le tessere, larga quanto la colonna di sinistra. Testo nella sezione 4.
- **Colonna «Esplora».** Solo quando almeno uno dei suoi spazi (Tempo insieme, Stare bene, dopo il lancio) ha la rotta (CA-18). Frase 400 `--text-corpo-*` `--color-inchiostro-2` «Due spazi in più, per quando vi va. Non compaiono in Oggi finché non li aprite.» (dalla tavola); poi un riquadro per spazio, fondo `--color-carta-2`, raggio `--radius-l`, `--space-3` tra i due: in testa icona, nome 600 e il collegamento «Apri» (nome accessibile «Apri Tempo insieme»), sotto tre righe con icona e frase. Il contenuto dei riquadri lo completa l'issue di quegli spazi. **Senza Esplora** la colonna di destra resta vuota e «Altri spazi» non si allarga: righe di 944 px sarebbero troppo lunghe da leggere.
- **«Il tuo Nest».** **Non c'è nella pagina** quando c'è almeno uno spazio visibile (nota di Fable su `01`: «sta in fondo alla barra laterale, sempre in vista»). Unica eccezione: nessuno spazio visibile (sotto).
- **Pannello.** Nessuno: ogni voce apre la sua pagina.
- **900–1279 px** (alta almeno 600; tablet in orizzontale): barra a icone, stessa disposizione (`tablet/altre-pagine/04` a 1194: quattro tessere in fila, due colonne). Nella barra a icone il profilo è il pallino con l'iniziale, verso `/nest`.
- **Sotto i 900 px, o con la finestra alta meno di 600:** la disposizione del telefono, con «Il tuo Nest» in fondo. Sul tablet in verticale (768–834 px) nella colonna di 640 px al centro (`--size-colonna-tablet`), tessere a due per fila (506 §1; `tablet/altre-pagine/14-spazi-chiaro.png`).
- **Tocco:** tessere, righe e «Apri» hanno l'area di almeno 44 × 44 px su tutti i formati (risposta 217; righe e tessere la superano già, «Apri» con il `::before` di `.btn-link`).

**Stati sul computer** (valgono al posto delle righe della tabella della sezione 3 dove dicono altro)

- **Nessuno spazio visibile** (all'unione di A16, finché A15 e A25c non ci sono; o un Nest senza figli né animali quando ci sono solo quelle due rotte). **Si tiene «Il tuo Nest» nella pagina** (default della domanda 6 dell'analista): sotto la barra in alto, con `--space-3` sopra, una sola `ListRow` «Il tuo Nest» · «Persone, piano, impostazioni» con icona `house` e freccia, larga quanto la colonna di sinistra (metà del contenuto, come le righe di `01`), senza filo sopra né sotto. Niente frase in cima, niente titoli, niente scheletro (non si legge niente, CA-2). Due ingressi alla stessa pagina (questa riga e il profilo nella barra laterale) sono accettati solo qui, perché altrimenti il contenuto sarebbe vuoto. Appena uno spazio diventa visibile la riga esce dalla pagina.
- **Caricamento (`05`).** Frase e titoli subito; tessere a scheletro piene (`.skeleton`, `--radius-l`, niente bordo né contenuto) **della stessa misura delle tessere** (`--size-tessera-alta`: nella tavola sono più basse, ma la nota di Fable dice «della stessa misura» e così niente salta all'arrivo dei dati); righe a scheletro con cerchio 40 (`--size-controllo`) e due barre (60% e 40%), alte come le righe vere, con il filo tra loro. Quante: una tessera per ognuno dei primi quattro spazi con la rotta, una riga per gli altri; «Esplora» a scheletro solo se ha la rotta. «Il tuo Nest» non c'è.
- **Aggiornamento non riuscito, con la copia di F7 (`04`).** L'avviso pieno prende il posto della frase in cima, largo quanto il contenuto, `--space-3` sotto la barra e `--space-4` sopra le tessere; tessere, «Altri spazi» ed «Esplora» com'erano, con «Salvato alle 15:40».
- **Errore senza copia (oggi, CA-12).** Lo stesso avviso con «Non riusciamo ad aggiornare gli Spazi.» e «Riprova»; sotto, gli spazi con la rotta tutti come righe senza riga sotto, nella colonna di sinistra, senza titolo «Altri spazi» (non ci sono tessere). «Il tuo Nest» solo se nessuno spazio ha la rotta.
- **Errore senza dati.** L'errore di pagina sotto la barra, nella colonna di sinistra; «Il tuo Nest» resta raggiungibile dalla barra laterale.
- **Mouse e premuto.** Tessera: mouse e premuto `--color-premuto` (`a.tessera` di oggi). Riga: regola di `ListRow`. Il `--color-riga-mouse` della tabella della sezione 3 non è nei token e non serve.

### Web da telefono

Uguale all'app a 390. Senza rete nella scheda del browser vale la pagina di sistema `web-da-telefono/11`.

## 3. Stati

| Stato                      | Cosa si vede                                                                                                                                                                                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pieno, famiglia            | `sc1-18` → `sc1-19`.                                                                                                                                                                                                                                                                               |
| Pieno, coppia              | `cb1-30`, con la frase della sezione 4.                                                                                                                                                                                                                                                            |
| Persona sola, niente altro | Stessa regola: le voci disponibili, nessuna frase (non manca niente per colpa di nessuno). Spazi non è mai vuoto: c'è sempre «Il tuo Nest».                                                                                                                                                        |
| Sottotitolo senza dati     | Uno spazio senza niente dentro dice come cominciare (sezione 4), sempre in `--color-inchiostro-2`. Niente «0».                                                                                                                                                                                     |
| Caricamento                | Testata e frase subito; quattro tessere `.skeleton` (bordo invariato, dentro un cerchio 24 e due barre 60% e 40%) e tre righe a scheletro (cerchio 24 + due barre); «Il tuo Nest» c'è già (non dipende dai dati). `aria-busy="true"` e «Caricamento in corso». Con dati salvati, niente scheletro. |
| Aggiornamento non riuscito | `cb1-33`: avviso d'errore pieno `--color-allerta-fondo` sotto la frase, icona `wifi-off` `--color-allerta`, «Riprova» `.lk2` in linea; sotto, tessere e righe com'erano, con i sottotitoli «salvati» della sezione 4.                                                                              |
| Senza rete                 | Avviso **bordato** di `rt1-23` (filo `--color-filo-2`, `wifi-off`), fermo sotto la frase, senza «Riprova». Le voci restano toccabili: ogni pagina mostra il suo stato senza rete.                                                                                                                  |
| Errore senza dati          | Sotto la frase, errore di pagina 2.0 (icona `circle-alert` `--color-allerta`, titolo, frase, «Riprova» secondario); sotto, «Il tuo Nest», che resta raggiungibile.                                                                                                                                 |
| Premuto, mouse             | Tessera e riga: fondo `--color-premuto` (telefono), `--color-riga-mouse` (computer, solo `@media (hover: hover)`); niente ombre né spostamenti.                                                                                                                                                    |

## 4. Testi che le PNG non hanno

Tutti in `src/components/spazi/messages/it.ts` (CA-i18n); plurali con `{ zero, one, other }`. Chiavi indicative.

| Chiave          | Testo                                                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `intro`         | «Tutto quello che non è calendario, spesa o cose da fare. Ogni cosa ha una pagina sua.» (dalle PNG)                                                                                   |
| `pets.sub`      | «Biscotto e Miele» (nomi con `formatList`; uno solo: «Biscotto») · zero «Aggiungi il primo»                                                                                           |
| `recipes.sub`   | «{count} vostre» · one «1 vostra» · zero «Le ricette di casa»                                                                                                                         |
| `meals.sub`     | «Stasera: {dish}» · «Stasera: niente, per ora» (dalle PNG)                                                                                                                            |
| `lists.sub`     | «{count} liste» · one «1 lista» · zero «Le liste che rifate sempre»                                                                                                                   |
| `birthdays.sub` | «{name}, {day}» («Nonna Anna, sabato»; oggi «{name}, oggi»; domani «{name}, domani»; oltre la settimana «{name}, {date}» con «12 dicembre») · zero «Aggiungi il primo compleanno»     |
| `wishlists.sub` | «Sofia: 5 idee · Tommaso: 3 idee» (separatore « · ») · one «1 idea» · zero «Nessuna idea, per ora»                                                                                    |
| `documents.sub` | «{count} file» · zero «Tieni qui i documenti di casa»                                                                                                                                 |
| `contacts.sub`  | «{count} numeri utili» · one «1 numero utile» · zero «I numeri utili di casa»                                                                                                         |
| `places.sub`    | «{count} luoghi» · one «1 luogo» · zero «Scuola, piscina, nonni»                                                                                                                      |
| `nest.sub`      | «Persone, piano, impostazioni» (dalle PNG)                                                                                                                                            |
| `couple.note`   | «In coppia non ci sono le liste dei desideri, i turni e la scuola: compaiono se aggiungete un figlio.» (dalle PNG; al lancio solo i nomi degli spazi già costruiti, con `formatList`) |
| `saved.sub`     | «Salvato alle {time}» · ricette «Le vostre ci sono; il catalogo torna con la rete» (dalle PNG)                                                                                        |
| `updateFailed`  | «Non riusciamo ad aggiornare gli Spazi. Vedi quello che era salvato alle {time}.» + «Riprova» (dalle PNG)                                                                             |
| `offline`       | «Senza rete. Vedi quello che era salvato alle {time}.»                                                                                                                                |
| `error`         | titolo «Non riusciamo a caricare gli Spazi» · frase «Controlla la connessione e riprova.» · «Riprova»                                                                                 |
| `aria.nav`      | voce della barra con il punto: «Spazi, ci sono novità»                                                                                                                                |

**Testi nuovi o cambiati il 30/11** (valgono sulla tabella):

- `couple.note`, testo finale (domanda 2 dell'analista), uguale su telefono e computer. Due frasi, ognuna solo se il suo spazio ha la rotta: senza figli «Senza figli non ci sono le liste dei desideri: compaiono quando aggiungete un figlio o una figlia.»; senza animali «Gli animali compaiono con il primo animale.» (dalla tavola `computer/spazi-p12-16/03`). Turni e scuola si aggiungono con le loro issue. La forma «In coppia…» delle PNG non si usa: vale anche per chi vive da solo e non chiede il genere.
- `others` (computer): titolo «Altri spazi» (dalla tavola).
- `explore` (computer): titolo «Esplora», frase «Due spazi in più, per quando vi va. Non compaiono in Oggi finché non li aprite.», collegamento «Apri» con nome «Apri {spazio}» (dalla tavola; con le issue di quegli spazi).
- Riga sotto di «Conti chiari»: la dà la sua issue (tavola: «Novembre: 6 spese · solo per gli adulti»).

Niente esempi sanitari nei testi (D1). I sottotitoli mostrano solo nomi già visibili a chi è nel Nest (animali, figli, compleanni); mai date di nascita né età.

## 5. Tema scuro

Al lancio (D7, decisione di Francesco del 26/11; supera la risposta 128). Tavola del computer: `computer/spazi-p12-16/01-spazi-1280-px-scuro.png`. La pagina usa solo token semantici della tavolozza comune (`--color-carta`, `--color-inchiostro*`, `--color-filo*`, `--color-premuto`, `--color-allerta*`): il tema scuro cambierà i valori in un punto solo. Niente colori scritti a mano, niente `prefers-color-scheme` nella pagina. Le icone sono `currentColor` e seguono il testo.

## 6. Componenti usati e richieste

Usati: righe B, avvisi (pieno e bordato), errore di pagina, collegamento (F4a #503); testata, barra con il punto, barra laterale (F5 #506); componente del nome (F3 #502).

Da chiedere con `richiesta-condivisa`:

1. **Tessere:** `Tile` e `TileGrid` esistono già (#546; `.tessere`, `.tessera`, `.tessere--quattro`). Serve solo la variante **`.tessere--alte`** (prop proposta `TileGrid tall`): con la forma del computer ogni `.tessera` della griglia ha `min-height: var(--size-tessera-alta)`; sotto i 900 px non cambia niente. Token nuovo `--size-tessera-alta: 160px` in `globals.css` e `docs/agenti/design/token.css` (definito in `riferimento/token.md`, voce in `componenti.md`). Esempio nella galleria (LEZIONI). Scheletro della tessera: `.skeleton` con la stessa `min-height` e `--radius-l`.
2. **Sprite delle icone:** `chef-hat` (Ricette), `cake` (Compleanni), `folder` (Documenti), `clipboard-check` (Liste da riusare, da confrontare con l'icona del canvas). Ci sono già: `paw-print`, `utensils`, `gift`, `phone`, `map-pin`, `house`, `chevron-right`, `wifi-off`, `circle-alert`.
3. **F5:** il punto delle novità sulla voce «Spazi» (barra e barra laterale), con il nome accessibile della sezione 4.

## 7. Movimenti

Nessun movimento proprio. Premuto e mouse: cambio di fondo in `--durata-rapida`. Scheletri: pulsazione `--durata-ampia`, fermi con movimento ridotto. Il punto delle novità sparisce in dissolvenza `--durata-rapida` al ritorno da «Novità».

## 8. Accessibilità

- Contrasti: titoli 15,76:1; sottotitoli e frasi `#55686C` 5,86:1; avviso d'errore 5,78:1. Bordo delle tessere `--color-filo-2` decorativo: la tessera si riconosce dal testo, non dal bordo (non è un controllo di modulo). Punto rosso: non è l'unico segno, c'è il nome accessibile.
- Struttura: `h1` «Spazi»; tessere e righe in un solo elenco `ul` (le tessere sono i primi `li`), così il lettore di schermo conta tutte le voci insieme; «Il tuo Nest» in un `nav` o `ul` a parte con `aria-label` «Il tuo Nest». Ogni tessera e riga è un solo `<a>`: nome accessibile = titolo + sottotitolo; icone e freccia `aria-hidden`.
- Ordine del fuoco, telefono: Cerca → Notifiche → avviso («Riprova») → tessere da sinistra a destra, fila per fila → righe → «Il tuo Nest» → barra.
- Computer: tessere in una `ul` «Spazi principali» (default dell'analista, §7), poi `h2` «Altri spazi» e la `ul` delle righe, poi `h2` «Esplora» con i suoi riquadri; «Il tuo Nest» nella pagina solo con nessuno spazio visibile, fuori dalle liste. Un solo `h1`. Fuoco (nota di Fable su `01`): barra laterale (con il profilo «Il tuo Nest») → barra in alto → avviso → tessere → righe → «Apri» di Esplora.
- Contrasti nuovi del computer: titoli 15,76:1; frase di Esplora `--color-inchiostro-2` sul bianco 5,86:1; testi nei riquadri di Esplora su `--color-carta-2` 14,51:1 e 5,40:1.
- Aree di tocco: tessere e righe ben oltre 44; «Riprova» in linea con l'area allargata.
- Testo al 200%: le tessere restano due per fila fino a 320 px di contenitore e crescono in altezza; sotto, una per fila (query di contenitore in rem, regola #313); titoli e sottotitoli vanno a capo, niente puntini.

## 9. Cosa cambia rispetto alla pagina attuale

- Via Esplora con le schede «In arrivo» e le puntine (`/esplora`, `pinned-spaces`): al suo posto Spazi con tessere e righe, solo spazi veri.
- «Il tuo Nest» si apre da qui, in fondo, sul telefono; il quadrato del Nest sparisce (A1, risposta 123). Sul computer si apre dal profilo in fondo alla barra laterale e nella pagina c'è solo con nessuno spazio visibile.
- Computer: quattro tessere in fila, sotto «Altri spazi» ed «Esplora» in due colonne; via la colonna di 720 della versione provvisoria.
- Nuovo il punto delle novità sulla voce «Spazi» della barra.
