# A10 · Notifiche: specifica grafica (#543)

Designer, 21/12/2026. Requisito: commento dell'analista nella #543 e decisione del commento dopo (default delle 7 domande; CA-29 rimandato con F8 #508).

Fonti: `docs/design/telefono/notifiche/con-il-riepilogo-in-cima.png` (forma scelta, risposta 86), `b-tocca-a-te-e-in-casa.png` (righe di «In casa»), `app-fase-b/cb1-34-notifiche-vuoto.png` (vuoto), `cb1-35` (solo l'avviso «notifiche spente», rimandato), computer `il-tuo-impostazioni-notifiche/08-notifiche.png` (piede con «Impostazioni» e «Segna tutte come lette»). Misure prese sui PNG a doppia densità; i valori sotto sono già in token. Dove la misura cade fuori dalla scala è scritto il `calc` con i token.

Qui c'è solo ciò che le tavole non dicono o dicono a metà. Disposizione, colori e testi visibili nelle tavole valgono come sono.

## 1. Pezzi usati

- **Testata del telefono:** `PhoneHeader` dettaglio (freccia D, «Indietro») con il link scritto «Impostazioni» a destra (N6, nuovo).
- **Titolo:** `h1.t-titolo-pagina.notifiche__titolo` (N7).
- **Riepilogo:** `.riepilogo-casa` (N2, nuovo).
- **Titoli «Tocca a te» e «In casa»:** `.titolo-gruppo` con `h2.titolo-gruppo__titolo` e `.titolo-gruppo__conto` dentro l'`h2` (C9, già nel codice).
- **Righe di «Tocca a te» e «In casa»:** `ul.righe-notifiche` > `li.notifica` (N3, nuovo); `Avatar size="riga"` (40); `Icon size="l"` quando manca la persona.
- **Azione principale della riga:** `Button variant="quieto" small` (`.btn-quieto.btn--piccolo`: alta 40, raggio 12, 600 16/22, padding 16, area 44). Misurata sulla tavola: coincide.
- **Azione secondaria:** `Button variant="link"` (`.btn-link`, area 44).
- **«Scaduta»:** `Tag variant="allerta"` (24, 600 12/16, rosso su rosso tenue).
- **Vuoto:** `.notifiche-vuoto` (N4, nuovo, come `.novita-vuoto` con un'altra distanza) e `Icon size="xl"` `bell`.
- **Errori e offline:** `Alert variant="errore"`, `Alert variant="offline"`, `PageError`.
- **Conferma:** `Toast` con «Annulla».
- **Piede da computer:** `.notifiche__piede` (N5, disposizione della pagina) con `a.btn-link` «Impostazioni» e `Button variant="secondary" small` «Segna tutte come lette», **senza** l'icona di oggi (tavola `08`).
- **Scheletro:** `SkeletonGroup` con `.skeleton` nelle forme di §4.

Icone, tutte già nello sprite: `calendar`, `shopping-cart`, `list-checks`, `cake`, `chevron-right`, `bell`, `bell-off`, `gift`, `heart`, `triangle-alert`, `user-plus`, `link`, `bell-ring`, `car`, `file-clock`, `repeat`, `square-check`. **Nessuna icona da aggiungere** (punto 3 delle richieste condivise del requisito: chiuso).

Escono dalla pagina: `Digest` («Sintesi»), `.riga-notifica`, `.icona-riquadro`, le schede `.scheda.lista` e le sezioni per giorno. Le classi restano in `components.css` finché nessuno le usa più (le toglie una PR di pulizia, non questa).

## 2. Classi nuove (in `components.css`, blocco «NOTIFICHE · A10», con la richiesta condivisa)

`P` qui sotto vale `calc(var(--space-4) + var(--space-half))` (18, misurato sulla scheda).

### N2 · `.riepilogo-casa`

`section` con `aria-labelledby` sul titolo.

- **`.riepilogo-casa`:** fondo `--color-carta-2`, raggio `--radius-l`, padding `P P 0`, nessun bordo né ombra.
- **`__titolo` (`h2`):** 700 `--text-sottotitolo-*` (17/25), `--color-inchiostro`, margine 0; `tabIndex={-1}` (riceve il fuoco dopo «Riprova»).
- **`__sotto` (`p`):** 400 `--text-corpo-*` (15/22), `--color-inchiostro-2`, margine 0; la prima riga segue subito.
- **`__righe` (`ul`):** `margin-inline: calc(-1 * P)`, così le righe arrivano ai bordi della scheda.
- **`__riga` (`a` o `div`):** griglia `var(--size-icona-l) minmax(0, 1fr) var(--size-icona-m)`, `column-gap: var(--space-3)` e `margin-inline-start: var(--space-2)` su `__testo` (20 tra icona e testo, 12 tra testo e freccia, misurati); `padding: var(--space-riga) P`; `align-items: center`; `position: relative`. Una riga 16/22 è alta 48.
- **Filo tra le righe:** `li + li > .riepilogo-casa__riga::before`, `position: absolute`, `inset-inline: P`, `top: 0`, alto `--border-sottile`, fondo `--color-filo`. Nella tavola è `#E0E5E2`, fuori tavolozza: vale `--color-filo` (differenza invisibile).
- **`__icona`:** `Icon size="l"` nuda, `--color-inchiostro`, `aria-hidden`.
- **`__testo`:** 400 `--text-controllo-*` (16/22), `--color-inchiostro`. Le parti in grassetto dei testi di oggi qui sono 400 (tavola).
- **`__freccia`:** `chevron-right` `size="m"`, `--color-inchiostro-3`, `aria-hidden`, solo sulle righe che portano altrove.
- **`a.__riga` al passaggio del mouse e premuta:** fondo `--color-premuto` (la scheda è già `--color-carta-2`); il mouse solo dentro `@media (hover: hover)`; transizione `background-color` in `--durata-rapida`. L'ultima riga ha `border-end-start-radius` e `border-end-end-radius` `--radius-l`.
- **Fuoco di `a.__riga`:** anello globale, ma **dentro**: `outline-offset: calc(-1 * var(--border-fuoco))`. Fuori uscirebbe dalla scheda e coprirebbe la riga vicina.

### N3 · `ul.righe-notifiche` > `li.notifica`

Una sola riga per «Tocca a te» e «In casa». Ordine nel DOM: pallino (o icona), `__corpo` (titolo e sotto), `__etichetta` (o `__punto`), `__azioni`.

- **`.righe-notifiche`:** elenco a filo, margini 0; `li + li` con `box-shadow: inset 0 var(--border-sottile) 0 var(--color-filo)` su tutta la colonna.
- **`.notifica`:** griglia con colonne `var(--size-avatar-riga) minmax(0, 1fr) minmax(0, max-content)`, aree `"capo corpo coda" ". azioni azioni"`, `column-gap: var(--space-4)`, `padding-block: var(--space-riga)`, `align-items: start`.
- **Con azioni:** `.notifica:has(.notifica__azioni)` ha `padding-block-end: var(--space-4)` (tavola: 16 sotto i bottoni, 13 sopra il pallino).
- **Pallino o icona:** `Avatar size="riga"` con `aria-hidden`; senza persona `span.notifica__icona` 40 × 40 con `Icon size="l"` nuda al centro, `--color-inchiostro`, `aria-hidden`.
- **`__titolo` (`p`):** 400 `--text-controllo-*` (16/22), `--color-inchiostro`; i `b` dentro hanno `font-weight: inherit`.
- **`__sotto` (`p`):** 400 `--text-corpo-*` (15/22), `--color-inchiostro-2`.
- **`.notifica--da-leggere`:** `__titolo` 600 (`--weight-forte`).
- **`__etichetta`:** il `Tag variant="allerta"` «Scaduta», area `coda`, `justify-self: end`; al 200% va a capo dentro la sua colonna.
- **`__punto`:** `span` 8 × 8 (`--size-pallino-urgente`), `--radius-tondo`, fondo `--color-pieno` (non `--color-inchiostro`: per la regola del tema scuro di #634, controllata dal CA-13 di `tema-scuro.spec.ts`, ogni fondo pieno usa `--color-pieno`, mai l'inchiostro, che al buio diventa chiaro), area `coda`, `align-self: start` (in tavola sta in alto, all'altezza del pallino), `aria-hidden`.
- **`__azioni`:** area `azioni`, `display: flex`, `flex-wrap: wrap`, `align-items: center`, `column-gap: var(--space-6)`, `row-gap: var(--space-2)`, `margin-block-start: var(--space-2)`.
- **`a.notifica`** (righe di «In casa» con destinazione): il `li` contiene un solo `a.notifica` con la stessa griglia; mouse `--color-carta-2`, premuto `--color-premuto`, transizione in `--durata-rapida`; fuoco con l'anello globale.
- **Uscita:** `.notifica--esce` porta `opacity` a 0 in `--durata-rapida` con `--curva`, poi la riga si toglie (niente animazione d'altezza). Ritorno con «Annulla»: `@starting-style` da `opacity: 0` in `--durata-rapida`. Con il movimento ridotto è già una dissolvenza breve: resta uguale.

### N4 · `.notifiche-vuoto`

Come `.novita-vuoto` (`__icona`; `__titolo` `h2` 700 `--text-titolo-sezione-*` a `--space-4`; `__frase` 400 `--text-sottotitolo-*` `--color-inchiostro-2` a `--space-1`), ma con `margin-block-start: var(--space-16)` sotto l'h1 (tavola `cb1-34`: 64). Icona `bell` `size="xl"` `--color-inchiostro`. Nessun bottone. `__titolo` ha `tabIndex={-1}`.

### N6 · Link scritto nella testata del telefono (`src/lib/app-routes.ts`, `PhoneHeader`)

La tavola ha «Impostazioni» scritto e sottolineato, senza icona. In `BarConfig` di tipo `detail`, `link` accetta `text?: string`: con `text` la testata disegna `a.btn-link` (600 16/22, sottolineatura `--border-link` a `--space-link`, area 44) con il testo visibile e, dopo, un `VisuallyHidden` « delle notifiche» (nome «Impostazioni delle notifiche», niente `aria-label`). Senza `text` resta l'icona di oggi.

Rotta `/notifiche`: sul telefono niente `title` né `titleIsHeading`, `link: { href: "/impostazioni/notifiche", text: "Impostazioni" }`; da computer `desktop: { title: "Notifiche", titleHidden: true }`. Il link della testata c'è solo con la forma del telefono; con la forma del computer «Impostazioni» sta nel piede (N5). Mai tutti e due insieme.

## 3. Disposizione (modulo CSS della pagina, solo token)

### Telefono (390, e ogni finestra alta meno di 600)

- h1 → avviso offline, avviso del riepilogo o riepilogo: `--space-4`.
- Avviso offline → riepilogo: `--space-4`.
- h1, riepilogo o ultima riga di una sezione → `.titolo-gruppo`: `calc(var(--space-6) + var(--space-1))` (28: la riga del titolo sta 36 sotto, e `.titolo-gruppo`, alta 44, la centra).
- `.titolo-gruppo` → prima riga: 0 (lo spazio è il `--space-riga` della riga).
- Ultima riga → avviso d'errore della sezione: `--space-3`.
- h1 → vuoto: `--space-16` (N4).

**N7 · h1:** `.t-titolo-pagina` (700 30/36), visibile con la forma del telefono. Con la forma del computer il titolo è quello della barra in alto (`titleHidden`) e l'h1 resta per i lettori di schermo: `.notifiche__titolo` prende le regole di `.visivamente-nascosto` dentro la media query della forma del computer (`(min-width: 900px) and (min-height: 600px)`, come in `src/lib/breakpoints.ts`). L'h1 non ha `tabIndex`.

### Computer (1280; uguale da 900, con la barra a icone)

- Barra laterale del guscio, nessuna voce accesa (come oggi); la campanella della barra in alto ha `aria-current="page"`.
- Colonna centrata `.pagina-desktop--centrata` (720 al massimo, già nel codice). Il pannello a destra (`08-notifiche.png`) arriva dopo, con una richiesta condivisa a parte (domanda 4 del requisito).
- Contenuto e distanze come sul telefono. Le righe non vanno oltre la colonna.
- **N5 · `.notifiche__piede`** (solo con la forma del computer): `margin-block-start: var(--space-8)`, filo sopra `--border-sottile` `--color-filo`, `padding-block-start: var(--space-4)`, `display: flex`, `justify-content: space-between`, `align-items: center`, `flex-wrap: wrap`, `gap: var(--space-4)`. A sinistra «Impostazioni» (`a.btn-link` verso `/impostazioni/notifiche`), a destra «Segna tutte come lette». Il piede scorre con la pagina. Non c'è durante il caricamento, con l'errore di pagina e nel vuoto.

## 4. Stati

- **Caricamento:** testata e h1 veri. Sotto, `SkeletonGroup` (`aria-busy="true"`, testo nascosto «Caricamento in corso»): un `.skeleton` largo quanto la colonna, raggio `--radius-l`, alto `calc(4 * var(--size-riga-alta))` (il riepilogo); poi una barra 40% × `--space-5`, raggio `--radius-s`, al posto di «Tocca a te», con la distanza di `.titolo-gruppo`; poi tre righe dentro `.righe-scheletro` con la griglia di `.notifica`: cerchio `--size-avatar-riga` e due barre alte `--space-3` (60% e 40%, `--space-2` tra loro, la prima a `--space-1` dall'alto). Niente piede, niente spinner.
- **Normale:** come le tavole. «Tocca a te» e «In casa» spariscono se vuote, il riepilogo se non ha righe.
- **Vuoto:** tutto vuoto (niente riepilogo, niente «Tocca a te», niente «In casa»): N4 con i testi di `cb1-34`. Con il riepilogo in errore e il resto vuoto: l'avviso, poi il vuoto. Sul computer niente piede.
- **Errore della pagina:** `PageError` sotto l'h1 (`headingLevel={2}`), «Riprova» e «Torna a Oggi», testi standard. Niente piede.
- **Errore del riepilogo:** al suo posto `Alert variant="errore"` con `action` `Button variant="link"` «Riprova» (con la rotella mentre rilegge). Se riesce compare la scheda e il fuoco va su `__titolo`; se no l'avviso resta e il fuoco resta su «Riprova». Il resto della pagina si vede.
- **Azione in corso:** il bottone toccato ha la rotella (`loading`, `aria-busy`), stessa larghezza; un secondo tocco non fa nulla; le altre righe restano attive.
- **Azione riuscita:** la riga esce (N3), il numero di «Tocca a te» scende, toast con «Annulla». Fuoco: bottone principale della riga dopo; se non c'è, di quella prima; se la sezione si svuota sparisce e il fuoco va sul titolo della sezione dopo («In casa», `h2` con `tabIndex={-1}`), altrimenti sul titolo del vuoto.
- **«Annulla» riuscito:** la riga torna al suo posto (ordine per data), il numero risale, il fuoco va sul suo bottone principale.
- **Azione non riuscita:** la riga resta e il fuoco resta sul bottone. Sotto l'ultima riga di «Tocca a te» compare `Alert variant="errore"` (`wifi-off` per la rete, `circle-alert` per il server, `tabIndex={-1}`, senza prendere il fuoco). Sparisce al tentativo successivo.
- **Cosa che non c'è più:** la riga esce senza toast; l'avviso compare sotto la sezione e **prende il fuoco**.
- **Senza rete:** `Alert variant="offline"` sotto l'h1, fermo in cima (`position: sticky`), senza «Riprova»: quando la rete torna sparisce e la pagina rilegge da sola. «La faccio io», «Fatta», «Fatto», «Dopo» e «Segna tutte come lette» restano visibili ma `inactive` (`aria-disabled="true"`, aspetto disabilitato). I link («Sposta la data», «Vedi l'impegno», «Apri», «Prepara la lista», righe) restano attivi.
- **«Segna tutte come lette»:** disabilitato senza notifiche da leggere; in corso con la rotella; riuscito: punti e grassetto spariscono, il bottone resta `inactive`, annuncio «Tutte le notifiche sono segnate come lette.» (`role="status"`, come oggi); non riuscito: `Alert variant="errore"` sopra il piede, il fuoco resta sul bottone.
- **Testo al 200%:** le righe vanno a capo; «Scaduta» va a capo nella sua colonna; le azioni scendono una sotto l'altra (`flex-wrap`); icona e freccia del riepilogo restano nelle loro colonne. Niente scorrimento di lato.
- **Tema scuro:** solo ruoli, nessuna regola in più.

## 5. Testi nuovi (in `messages/it.ts`, sezione `notifiche`)

### Riepilogo

- **Titolo:** «Da stamattina, in casa».
- **Sotto:** «{Giorno} {g} {mese}, aggiornato alle {HH:MM}», per esempio «Mercoledì 18 novembre, aggiornato alle 15:52».
- **Impegni:** «Un impegno spostato: {titolo} alle {HH:MM}» · «{n} impegni spostati».
- **Spesa:** «1 cosa in più nella spesa» · «{n} cose in più nella spesa».
- **Fatte:** «1 cosa fatta da {nome}» · «{n} cose fatte da {nome}».
- **Ricorrenze:** «Tra {n} giorni: compleanno di {chi}» · «Domani: …» · «Oggi: …». Parole di #715: «compleanno di», «anniversario di», «onomastico di»; per il tipo «altro» solo il nome della ricorrenza.
- **Errore:** «Non riusciamo a caricare il riepilogo di oggi. Controlla la connessione e riprova.» + «Riprova».
- **Icone delle «altre cose da sapere»:** `gift_taken` → `gift`, `free_together` → `heart`, `overlap_tomorrow` → `triangle-alert`, `member_joined` → `user-plus`, `invitation_link_requested` → `link`.

### «Tocca a te»: righe

Per ogni tipo: titolo · riga sotto · azioni · icona quando manca la persona.

- **`recurring_todo_turn`:** titolo della cosa · «Alle 21:00, chi è libero» o «Alle 21:00, tocca a te»; senza orario «Oggi, chi è libero» o «Oggi, tocca a te» · «La faccio io» · `repeat`.
- **`deadline_reminder`:** titolo della scadenza · testi del requisito; se è scaduta, `Tag` «Scaduta» · «Fatta», «Sposta la data» · `file-clock`.
- **`todo_assigned`:** titolo della cosa · «Da {nome}» o «Da {nome}, entro {venerdì}» · «Fatto», «Apri» · `square-check`.
- **`event_reminder`:** titolo dell'impegno · «Oggi alle 18:30», «Domani alle 9:00», «Giovedì alle 17:00» (entro 6 giorni), «Giovedì 7 gennaio alle 17:00» (più avanti), poi «, {luogo}» se c'è · «Vedi l'impegno» · `bell-ring`.
- **`ride_reminder`:** «Portare: {titolo}» o «Riprendere: {titolo}» · come sopra · «Vedi l'impegno» · `car`.
- **`ride_request`:** «{nome} ti chiede di portare: {titolo}» o «{nome} ti chiede di riprendere: {titolo}» · come sopra · «Vedi l'impegno» · `car`.
- **`child_birthday_soon`:** «Compleanno di {nome}» · «Compie {7 anni} {tra 30 giorni}, {martedì 9 febbraio}», «Compie {7 anni} domani», «Compie {7 anni} oggi» · «Prepara la lista», «Dopo» · `cake`.

«La faccio io», «Fatta» e «Fatto» sono `quieto` piccoli; «Vedi l'impegno» e «Prepara la lista» sono `quieto` piccoli con `href`; «Sposta la data», «Apri» e «Dopo» sono `link`.

### «Tocca a te»: numero, conferme ed errori

- **Numero:** nell'`h2` «Tocca a te» + `.titolo-gruppo__conto` «3»; si legge «Tocca a te, 3 cose» («, » e « cose» o « cosa» in `VisuallyHidden`).
- **Toast di «La faccio io»:** «Fatta per oggi: {titolo}» + «Annulla».
- **Toast di «Fatta»:** «Fatta: {titolo}» + «Annulla».
- **Toast di «Fatto»:** «Fatto: {titolo}» + «Annulla» (come oggi).
- **Già fatta da qualcun altro** (toast senza «Annulla», la riga esce): «{titolo} era già fatta per oggi.» · «{titolo} era già fatta.» · «{titolo} era già fatto.».
- **Errore di rete:** «Non siamo riusciti a segnare come fatta «{titolo}». Controlla la connessione e riprova.» («fatto» per le cose da fare, come oggi).
- **Errore del server:** «Non siamo riusciti a segnare come fatta «{titolo}» per un problema nostro. Riprova tra qualche minuto.».
- **Scadenza che non c'è più:** «Questa scadenza non c'è più. Forse l'ha eliminata chi l'aveva creata.».
- **Cosa di ogni giorno che non c'è più:** «Questa cosa di ogni giorno non c'è più. Forse l'ha eliminata chi l'aveva creata.».
- **Cosa da fare che non c'è più:** come oggi («Questa cosa da fare non c'è più…»).
- **«Annulla» non riuscito:** come oggi («Non siamo riusciti a salvare…»).

### «In casa», vuoto, offline, piede, testata

- **Titolo e numero:** «In casa» + «4 da leggere» (solo con N > 0); si legge «In casa, 4 da leggere».
- **Riga:** testo di oggi senza l'ora; sotto «Ieri, 18:40», «Lunedì, 9:15» (da 2 a 6 giorni fa), «14 dicembre, 9:15» (più vecchie; con l'anno se non è quello di oggi).
- **Riga da leggere:** nascosto «Da leggere. » prima del testo (al posto di «Nuova. »).
- **Vuoto:** «Niente di nuovo» · «Qui arrivano gli avvisi degli impegni, le scadenze e quello che gli altri cambiano in casa.».
- **Offline:** `lead` «Sei offline.» + «Vedi le notifiche arrivate fino alle {HH:MM}.».
- **Piede (computer):** «Impostazioni» · «Segna tutte come lette».
- **Testata (telefono):** «Impostazioni» + nascosto « delle notifiche».

**Rimandato con F8 (CA-29):** l'avviso «notifiche spente» di `cb1-35` sarà `Alert variant="errore"` con icona `bell-off`, il testo del requisito e «Apri le impostazioni» come `a.btn-link` dentro il testo, sotto l'h1 e sopra tutto il resto. Non si costruisce in A10.

## 6. Accessibilità

**Struttura:** `main#contenuto` → `h1` «Notifiche» → `section` del riepilogo (`h2`) → `section` «Tocca a te» (`h2`, `aria-labelledby`) → `section` «In casa» (`h2`) → piede. Le righe sono `li` di un `ul`.

**Nomi:** i bottoni delle righe hanno `aria-describedby` con titolo e riga sotto («La faccio io, pulsante. Passeggiata della sera di Biscotto. Alle 21:00, chi è libero.»). Le righe di «In casa» con destinazione sono un solo link, con il nome dal contenuto («Da leggere. Laura ha spostato «Nuoto Sofia» alle 17:00 Ieri, 18:40»). Pallini, icone, frecce e punto sono `aria-hidden`. «Scaduta» si legge dopo la riga sotto (ordine del DOM), prima delle azioni.

**Ordine del fuoco, telefono:** «Indietro», «Impostazioni», righe del riepilogo dall'alto, per ogni riga di «Tocca a te» il bottone principale e poi il link, righe di «In casa», «Annulla» del toast quando c'è (ultimo nel DOM, come oggi). **Computer:** «Vai al contenuto», barra laterale, barra in alto, poi come sopra senza la testata, e in fondo «Impostazioni» e «Segna tutte come lette».

**Aree di tocco:** `.btn--piccolo` da 40 a 44 con il `::before` già nel codice; `.btn-link` 44; righe del riepilogo 48; righe di «In casa» almeno 66; link della testata 44. Tra «Fatta» e «Sposta la data» ci sono 24: le aree non si toccano.

**Contrasti, chiaro:** testo su `--color-carta-2` 14,51:1; secondario su `--color-carta-2` 5,40:1; secondario sul bianco 5,86:1; «Scaduta» 5,78:1; testo del pulsante quieto 14,51:1; punto `--color-pieno` sul bianco 15,76:1 (al buio 3,74:1 su `--color-carta` e 3,19:1 su `--color-superficie`) (segno, oltre 3:1, e non è l'unico segno: ci sono il grassetto e il testo nascosto). La freccia `--color-inchiostro-3` (2,98:1) è decorativa: la riga è un link con un nome. Il pulsante quieto si riconosce dal testo, non dal fondo: per WCAG 1.4.11 basta. **Scuro:** solo ruoli della tavolozza, coppie già controllate dal test di #634.

**Movimento ridotto:** uscita e ritorno delle righe sono già dissolvenze brevi (`--durata-rapida`); nessuna regola in più.

## 7. Domande non bloccanti (default del designer, modificabili da Francesco)

1. **Titoli delle righe del portare e del riprendere.** La tavola ha «Riprendere Sofia a nuoto», una frase che i dati non hanno. **Default:** «Riprendere: {titolo dell'impegno}», «Portare: {titolo}», «{nome} ti chiede di riprendere: {titolo}».
2. **Compleanno di un figlio in «Tocca a te».** Il requisito chiede il testo di #715 come riga sotto, ma ripeterebbe il nome del titolo. **Default:** titolo «Compleanno di Sofia», sotto «Compie 7 anni tra 30 giorni, martedì 9 febbraio».
3. **Righe di «In casa» senza freccia.** Le tavole scelte (`b-…`, `08`) non hanno la freccia; `cb1-35` sì. **Default:** la riga con una destinazione è un link senza freccia, come nelle tavole scelte; quella senza destinazione è ferma.
4. **Toast di «La faccio io».** **Default:** «Fatta per oggi: {titolo}», perché il database segna la cosa fatta per oggi (domanda 1 del requisito).
