# #551 · A18 Impostazioni, Aspetto, Notifiche, sintesi, Privacy, Informazioni · specifica grafica

Designer, 30/11/2026. Qui solo quello che le tavole non dicono: quali tavole valgono, disposizione su telefono, tablet e computer, stati, testi nuovi, componenti, accessibilità. Righe, valori e dati sono in `551-impostazioni.md` (citato con «§») e nella issue, con l'aggiornamento dopo F5 del 30/11. Il guscio segue `506-guscio-navigazione-grafica.md`. Le tavole sono a 2x: le misure qui sotto sono già divise per 2.

## 1. Quali tavole valgono

- `/impostazioni`: telefono `app-fase-b/cb1-43` (al buio `accesso-profilo-impostazioni-p12-16/06`); tablet `tablet/verticale/13` (Passo 17); colonna di destra da computer non disegnata (§2).
- `/impostazioni/aspetto`: telefono `cb1-44` (al buio `p12-16/07`); computer `computer/il-tuo-impostazioni-notifiche/06` (al buio `computer/…-p12-16/09`).
- `/impostazioni/notifiche`: telefono `cb1-45` (al buio `p12-16/10`); computer `05`, senza la riga «Avvisi in questo browser» (B2 #561).
- `/impostazioni/notifiche/ricezione`: telefono `notifiche/come-riceverle`; computer non disegnato, la stessa colonna di 600.
- `/impostazioni/notifiche/sintesi`: telefono `pagine-mancanti-p7/mn1-16`; computer come sopra.
- `/impostazioni/privacy`: telefono `cb1-46`; computer come sopra.
- `/impostazioni/informazioni`: telefono `decisioni-p8/ap1-20`; computer solo informativa, termini, versione (§8 di 551).

Le righe che la issue toglie restano tolte (Sfondo di Oggi, Compleanni, I grazie ricevuti ieri, Conversazioni con Nest, Novità, Proposte, Account e privacy, Crediti foto, Aiuto e contatti, la frase in fondo a Privacy). Una riga nascosta non lascia un buco: la sezione si chiude sull'ultima riga visibile. Una sezione senza righe visibili non mostra il titolo (oggi capita solo ad «Altro» sul computer, dove le voci stanno nell'elenco).

**«Silenzio di notte».** `come-riceverle` lo disegna nella pagina «Come vuoi riceverle», la nota di `05` lo mette in Notifiche. Confermo il default della domanda 2: sta in Notifiche, dopo «Nel riepilogo delle …», e **non** si ripete in «Come vuoi riceverle». Ogni preferenza vive in un posto solo.

## 2. Disposizione

### Telefono (fino a 899 px, o alta meno di 600)

- **Testata di dettaglio di F5: solo la freccia.** Nessuna tavola ha un titolo nella testata (cb1-43 … 46, mn1-16, ap1-20, come-riceverle): il titolo è l'`h1` della pagina. Su tutte e 7 le rotte la riga di `app-routes.ts` non ha `phone.title` (oggi `/impostazioni` mostra «Impostazioni» al centro della testata: si toglie). Nessun `BarAction`, niente barra in basso.
- `h1` 700 `--text-titolo-pagina-*`, `--space-6` sotto la testata. Frase sotto (Notifiche, ricezione, sintesi) 400 `--text-sottotitolo-*` `--color-inchiostro-2`, `--space-2` sopra.
- Titoli di sezione («Come si presenta», «Subito», «Il riepilogo»…): `h2` 700 `--text-titolo-sezione-*`, `--space-10` sopra, `--space-3` sotto.
- Righe che portano altrove: `List flush` e `ListRow` 2.0 con `icon`, `title`, `text`, `arrow`. Righe con interruttore: `ListRow` ferma (titolo 400) con `trailing={<Toggle />}`; l'interruttore sta all'altezza della prima riga del titolo quando il titolo va a capo (`cb1-45`, «Quando tocca a te portare o riprendere»).
- Dati con azione scritta («Chi vive qui», «Chi organizza», «A che ora», «In quali giorni», «Quando arriva»): `ValueRow` esteso (§5).
- Schede di Aspetto e di «Come vuoi riceverle»: `ChoiceGroup variant="cards"` con `icon` (F4b), `gap: var(--space-3)`.
- Fondo: `padding-bottom` `--space-10` più l'area sicura (non c'è la barra in basso).

### Tablet in verticale (768–899 px)

La pagina del telefono in una colonna di `--size-colonna-tablet` (640) al centro, testata larga quanto la finestra (`tablet/verticale/13`). Testi «Come il telefono».

### Computer (da 900 px e alta almeno 600; tablet in orizzontale compreso)

Tavole `05` e `06` (1280). Barra laterale di F5 con il profilo `aria-current="true"`, nessuna voce principale scelta.

- **Barra in alto:** titolo «Impostazioni» (`p`) su tutte e 7 le rotte, nessun `titleIsHeading`. Freccia indietro solo su `…/ricezione` e `…/sintesi`, verso `/impostazioni/notifiche` (CA-35). Nessun pulsante a destra della campanella.
- **Griglia** `.impostazioni`: `grid-template-columns: minmax(0, var(--size-menu-desktop)) minmax(0, var(--size-colonna-media))`; tra le due un filo verticale `--border-sottile` `--color-filo` con `--space-8` per lato (a 1280: 280 + 32 + 1 + 32 + 600, come la tavola). Allineate in alto, `--space-6` sotto la barra. Lo spazio in più resta a destra: nessuna colonna si allarga.
- **Elenco a sinistra** `.elenco-impostazioni` (§5): Aspetto, Notifiche, Privacy, Informazioni (più le voci «se esiste» di §2). Resta fermo mentre la colonna scorre (`position: sticky`, sotto la barra).
- **Colonna a destra:** il contenuto della rotta come sul telefono, senza la testata. `h1` della voce («Notifiche», «Aspetto»…) 700 `--text-titolo-pagina-*`, la misura del telefono (in `05` è più grande di «Subito» e più piccolo del titolo della barra). Frase, sezioni e righe uguali; le righe vanno da bordo a bordo della colonna.
- **`/impostazioni` (nessuna voce scelta):** a destra «Chi vive qui», «Chi organizza» e il blocco «Esci dalla casa», senza titolo visibile. L'`h1` «Impostazioni» c'è ma è `.visivamente-nascosto` e il titolo della barra prende `aria-hidden="true"` (regola C4 di 506).
- **Testi:** «Come il computer», «Segue il computer: …», «Scuro quando lo diventa il computer, di solito la sera.», frase di Notifiche del computer (§5 riga 1).
- **Fra 900 e 1279 px:** barra a icone, stessa griglia; la colonna di destra si stringe (a 900 px circa 420). Quando il contenitore `contenuto` scende sotto i 720 px (per esempio a 1040 con il pannello aperto) l'elenco va sopra la colonna, a tutta larghezza.

Ogni comando ha l'area di 44 × 44 px anche sul computer (risposta 217): righe e voci 64, interruttori con il loro `::before`.

## 3. Stati

- **Pieno:** le tavole.
- **Caricamento:** `loading.tsx` per rotta, con la forma della pagina. Telefono: freccia, `h1` e frase subito (sono testi fissi); al posto di righe e schede, `.skeleton`: per una `ValueRow` due barre (40% e 60%), per una `ListRow` un cerchio 24 e due barre, per un interruttore anche una capsula 44 × 26 a destra, per una scheda un riquadro alto 64 con il raggio della scheda. Tante forme quante le righe vere (Notifiche: 1 + 4 + 3 + 2 + 1). Computer: l'elenco c'è subito con i titoli; le righe sotto dei titoli («Riepilogo alle 19:00») sono barre `.skeleton` al 50%; la colonna come il telefono. `aria-busy="true"` sul contenitore e «Caricamento in corso» nascosto. Mai la rotella a pagina intera.
- **Errore di lettura:** `PageError` 2.0 al posto del contenuto (CA-29), con i testi standard e «Torna a Oggi». Telefono: sotto la testata, con l'`h1` della pagina sopra. Computer: nella colonna di destra; l'elenco resta, senza le righe sotto dei titoli.
- **Senza rete:** `Alert variant="offline"` fermo in cima al contenuto (telefono sotto la testata, sopra l'`h1`; computer in cima alla colonna), «Sei offline.» e «Le scelte che cambi qui si salvano quando torna la connessione.». Non c'è una coda: interruttori e schede restano attivi e, se il salvataggio non parte, tornano com'erano con l'avviso di rete di §5. Pagina mai caricata: errore di lettura.
- **Salvataggio in corso:** interruttore con `aria-busy="true"`, senza lo stile del disabilitato (LEZIONI), secondo tocco ignorato. Scheda: la scelta nuova si vede subito, `aria-busy` sul gruppo. Foglio: «Fatto» con la rotella al suo posto.
- **Salvataggio non riuscito:** interruttore o scheda tornano com'erano; `Alert variant="errore"` sotto la sezione (nella colonna sul computer) con il testo di §5, rete o server; sparisce al primo cambio riuscito. Nei fogli l'avviso sta in cima al foglio e il foglio resta aperto.
- **Successo:** nessun messaggio (§10): il valore nuovo è la conferma. Dopo «Fatto» il fuoco torna sul comando che ha aperto il foglio.
- **Vuoto:** non c'è. «Link accesi» e «Inviti in attesa» con zero dicono «Nessuno» (§8); «Link accesi» con zero non è un link e non ha la freccia; «Inviti in attesa» con zero resta un link verso `/nest`, come `cb1-46`.
- **Chi non organizza:** «Chi organizza» senza «Cambia» (`ValueRow` senza azione); «Inviti in attesa» non c'è.
- **Sintesi spenta:** le righe sotto restano visibili e attive (domanda 4), senza attenuarle: niente stile del disabilitato su comandi che funzionano.

## 4. Testi che le tavole non hanno

In `messages/it.ts`, gruppo proposto `settings`.

- Avviso senza rete: «Sei offline.» · «Le scelte che cambi qui si salvano quando torna la connessione.»
- Aspetto non salvato, server: «Non siamo riusciti a salvare la scelta per un problema nostro. Riprova tra qualche minuto.» (rete: il testo di §4).
- Modo di ricezione non salvato: «Non siamo riusciti a cambiare il modo di ricevere le notifiche. Controlla la connessione e riprova.» · server «Non siamo riusciti a cambiare il modo di ricevere le notifiche per un problema nostro. Riprova tra qualche minuto.»
- Foglio dell'ora: titoli «A che ora» (sintesi) e «Quando arriva il riepilogo»; campo «Ora».
- Foglio dei giorni: titolo «In quali giorni»; nome del gruppo «Giorni della sintesi».
- Foglio «Un impegno nuovo nasce»: schede «Visibile a tutti in casa» · «Lo vedono tutti, con il titolo.» e «Solo io» · «Gli altri vedono solo che sei occupato.» (frase già nel tono di voce).
- Foglio «Chi organizza»: frase sotto il titolo «Chi organizza può invitare e cambiare le impostazioni.»; nome del gruppo «Chi organizza».
- Nome accessibile delle azioni scritte: «Cambia» più l'etichetta nascosta: «Cambia Chi organizza», «Cambia A che ora», «Cambia In quali giorni», «Cambia Quando arriva» (comincia con il testo visibile).
- Elenco del computer: nome della `nav` «Voci delle impostazioni».
- Interruttori: il nome è il titolo della riga; la riga sotto va in `aria-describedby`.
- «Riduci il movimento»: riga ferma, senza interruttore né freccia: è un'informazione, non un comando. Il valore cambia da solo se cambia il sistema, senza annuncio.

## 5. Componenti

- **Righe:** `List flush`, `ListRow` 2.0, freccia B.
- **Dati con azione:** `ValueRow` **esteso** (P1). Prop nuove: `action?: "edit" | "change"` (testo «Modifica» o «Cambia», predefinito «Modifica»); azione facoltativa (senza `onEdit` né `editHref` la riga mostra solo il valore); `leading?` (prima del valore: pallini 32, `--size-avatar-m`, a `--space-2` uno dall'altro, come «Chi organizza» in `cb1-43`; oppure un `Avatar s` per il colore in A17). Valore 400 `--text-sottotitolo-*`, etichetta 400 `--text-nota-*` `--color-inchiostro-2` (17 e 13 in `cb1-43`).
- **Interruttori:** `Toggle` di F4a, con `aria-busy` mentre salva.
- **Schede:** `ChoiceGroup variant="cards"`. Aspetto: icone `sun`, `moon`, `smartphone` (telefono) o `monitor` (computer). Ricezione: `bell`, `inbox`, `moon`.
- **Fogli:** `Sheet` con `action` «Fatto» in testata (F4c); la X annulla. «Chi organizza»: `Chip` `.chip--persona` a scelta multipla, che vanno a capo. Giorni: `WeekdayPicker`. Ora: `TimeField`. Visibilità: `ChoiceGroup`, si chiude da sola al tocco, senza «Fatto».
- **Elenco del computer:** **nuovo** `.elenco-impostazioni` (P2). `nav` con `ul`; voce `a.elenco-impostazioni__voce` con `min-height: var(--size-riga-alta)`, padding `--space-3`, raggio `--radius-pulsante`, `gap: var(--space-3)`. `__icona`: riquadro di `calc(var(--size-icona-l) + var(--space-3))` (36), fondo `--color-carta-2`, raggio `--radius-s`, icona 20. `__titolo` 600 `--text-corpo-forte-*`; `__sotto` 400 `--text-nota-*` `--color-inchiostro-2`. Voce scelta (`aria-current="page"`): fondo `--color-carta-2`, riquadro dell'icona `--color-superficie`. Mouse (solo `hover: hover`) `--color-carta-2`, premuto `--color-premuto`, fuoco con l'anello globale. Tastiera: una sola fermata di Tab (la voce scelta, o la prima), frecce su e giù spostano il fuoco senza aprire, Home e Fine, Invio apre (`regole.md` §10, CA-31).
- **Griglia del computer:** **nuova** `.impostazioni`, `__elenco`, `__colonna` (P2), regole in §2.
- **Token nuovo:** `--size-colonna-media: 600px` (P3), la colonna di Impostazioni di `regole.md` §2; la riusa la scheda adulto di A13.
- **Errore e avvisi:** `PageError`, `Alert` (`errore`, `offline`) di F4a.
- **Icone nuove nello sprite (P4):** `smartphone`, `inbox`, `bell-off`, `circle-check`, `zap`, `shield-check`, `file-text`, `shopping-cart` (`moon` e `monitor` sono già nella parte 1 di #623). Lucide 0.460.0, copiate identiche. Le icone delle righe nascoste entrano con le loro issue.

Icone per riga, dalle tavole: Aspetto `palette`; Notifiche `bell`; Privacy `shield-check`; Informazioni `info`; portare o riprendere `car`; prima di un impegno `clock`; cose da fare `circle-check`; scadenze `hourglass`; spesa `shopping-cart`; impegni cambiati `pencil`; regali `gift`; silenzio `bell-off`; nascondi il contenuto `eye-off`; «Come vuoi riceverle» `inbox`; sintesi `sunrise`; impegni di oggi `calendar`; chi porta `car`; scadenze di oggi `hourglass`; spesa nella sintesi `shopping-cart`; un impegno nuovo nasce `eye`; calendari collegati `eye-off`; profili dei figli `users`; link accesi `link`; inviti `user-plus`; esporta `download`; informativa `shield-check`; termini `file-text`; riduci il movimento `zap`.

## 6. Tema scuro

Nessun colore nuovo, solo ruoli della tavolozza (tavole al buio `p12-16/06`, `07`, `09`, `10`). La scelta in Aspetto cambia subito `data-aspetto`, senza una transizione dei colori di tutta la pagina; la scheda scelta cambia in `--durata-rapida`. Con «Come il telefono» e il sistema al buio, la scheda scelta resta «Come il telefono».

## 7. Accessibilità

- **Un solo `h1` visibile** per rotta (CA-32): sul telefono l'`h1` della pagina; sul computer l'`h1` della voce nella colonna, o su `/impostazioni` quello nascosto. Nei fogli il titolo è `h2`.
- **Ordine del fuoco.** Computer: barra laterale → barra in alto (freccia, se c'è, poi Cerca e campanella) → elenco (una fermata) → contenuto della colonna. Telefono: freccia → contenuto dall'alto.
- **Contrasti:** titoli e valori `--color-inchiostro` su bianco 15,76:1; righe sotto e frasi `--color-inchiostro-2` su bianco 5,86:1 e sulla voce scelta (`--color-carta-2`) 5,40:1, al buio 9,42:1 e 8,51:1; scheda scelta (fondo `--color-carta-2`, correzione #755): titolo 14,51:1 (al buio 14,28:1), riga sotto 5,40:1 (al buio 8,51:1), bordo `--color-inchiostro` 2 px (`--border-scelta`); scheda scelta con il mouse sopra o premuta (`--color-scelta-tenue`): riga sotto 4,75:1 (al buio 6,58:1); spunta `--color-latte` su `--color-pieno` 15,76:1 (al buio 4,82:1); freccia B `--color-inchiostro-3` solo decorativa. Il binario dell'interruttore spento resta l'eccezione nota di F4a.
- **Aree di tocco:** «Cambia» e «Modifica» 44 × 44 (`.btn-link` con `::before`); pastiglie 40 con area 44; giorni 44; voci dell'elenco 64.
- **Annunci:** l'avviso d'errore ha `role="alert"`, quello senza rete `role="status"`.
- **Testo grande (200%):** le righe vanno a capo; l'interruttore resta a destra della prima riga; le schede crescono in altezza; i titoli dell'elenco del computer vanno a capo, mai tagliati.

## 8. Pezzi condivisi nuovi (da aggiungere a #623)

- **P1** `ValueRow`: `action` «Modifica» / «Cambia», azione facoltativa, `leading` (§5). Serve anche ad A17 e alla scheda adulto di A13.
- **P2** classi `.impostazioni` (griglia) ed `.elenco-impostazioni` in `components.css`, con la tastiera in un componente piccolo in `src/components/ui/` (proposto `SettingsList`): la pagina passa le voci e la voce scelta.
- **P3** token `--size-colonna-media` (600) in `globals.css` e `docs/agenti/design/token.css`.
- **P4** icone `smartphone`, `inbox`, `bell-off`, `circle-check`, `zap`, `shield-check`, `file-text`, `shopping-cart`, più `trash-2` per A17.
- **P5** righe di `app-routes.ts` delle 7 rotte (già nella PR di A18, decisione 2 di #623) **senza** `phone.title`, senza `titleIsHeading`, con la freccia da computer solo su `…/ricezione` e `…/sintesi`.

## 9. Domande aperte

10. **Interruttore «Scorciatoie a una lettera»** (domanda 10 della issue). Nessuna tavola di Impostazioni lo mostra: l'elenco di `05` è completo e non ha una voce per la tastiera, e il telefono non ha tastiera. _Default:_ in A18 non c'è; resta nella finestra «?» di F5, che basta per WCAG 2.1.4. Se Francesco lo vuole anche qui, propongo una riga ferma con interruttore in fondo ad Aspetto, solo con la forma del computer.
