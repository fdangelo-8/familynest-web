# #546 · A13 Il tuo Nest, scheda adulto, invito · specifica grafica

Designer, 30/11/2026, aggiornata lo stesso giorno alle tavole dei Passi 16–17 (decisione del coordinatore sulla domanda 11, requisito «Requisito aggiornato (Passo 16)» nella issue, CA-1…CA-45). Qui solo quello che le tavole non dicono. Righe, testi, permessi e dati sono in `546-il-tuo-nest.md` (citato con «§») e nella issue: dove il commento del Passo 16 contraddice il file, vale il commento. Il guscio segue `506-guscio-navigazione-grafica.md`; `ValueRow` estesa, `.testa-persona` e `--size-colonna-media` sono definiti in `551-impostazioni-grafica.md` e `550-profilo-grafica.md`. Tavole a 2x, misure già divise per 2. Nei testi l'invitata è Giorgia (domanda 10).

## 1. Quali tavole valgono

- **Pieno:** telefono `telefono/accesso-profilo-impostazioni-p12-16/11` (Passo 16); tablet in verticale `tablet/verticale/14` (Passo 17); computer `computer/accesso-profilo-impostazioni-p12-16/12` (Passo 16); tablet in orizzontale `tablet/orizzontale/05` (1194). `animali/4-10` (Passo 5) è la stessa pagina, superata da queste.
- **Invito in attesa:** telefono `app-fase-b/cb1-16` (Passo 6) solo per il blocco dell'invito; computer `computer/…-p12-16/02` (Passo 13).
- **Solo tu:** telefono `cb1-15`, con «Persone 1» (domanda 14); computer non disegnato (§3).
- **In coppia:** telefono `cb1-17`, con «Persone 2» (domanda 14); computer non disegnato (§3).
- **Scheda adulto:** telefono `cb1-20`; computer non disegnata (§4).
- **Invito:** telefono `cb1-21`, `cb1-22`; computer `il-tuo-impostazioni-notifiche/03`.
- **Al buio:** `p12-16/11-…-scuro` (telefono), `p12-16/12-…-scuro` (computer); il resto con la tavolozza.

Le parole «Tu · amministratore», «Adulta», «Figlia», «Figlio» delle tavole valgono per la forma, non per il testo (forme neutre, CA-2). Dove le tavole del Passo 16 non dicono niente valgono i default delle domande 12–17 dell'analista.

## 2. Le tre domande del coordinatore

- **Riga del Nest nella barra in alto (C6 di #618, domanda 9): la tavola decide.** In `02`, `03`, `12` e nel tablet `orizzontale/05` la riga «Casa Bianchi · 4 persone, 2 animali, 1 invito in attesa» sta nella barra in alto, accanto al titolo, sulla stessa linea di base, anche a 1194 px con la barra a icone. Serve il pezzo condiviso **C6** (§7). **Sul telefono e sul tablet in verticale la riga non c'è** (`11`, `verticale/14`), in nessuno stato: nemmeno «per ora ci sei solo tu» o «Anna e Luca · in due» (CA-1, CA-8, CA-9).
- **Freccia «Indietro» da computer su `/nest`:** non c'è (tavole `12`, `02`, decisione del 30/11), come su `main`. Su `/membri/<id>` da computer invece c'è, verso `/nest` (§4, CA-45).
- **Misure del sottotitolo:** §3, «Computer».

## 3. Pagina `/nest`

### Telefono (fino a 899 px, o alta meno di 600)

- **Testata:** di dettaglio, solo la freccia (ripiego `/spazi`). Nessun `BarAction`: la pagina registra «Invita una persona» solo con la forma del computer (`BarActionSlot` lo mostrerebbe anche nella testata del telefono). Niente barra in basso.
- **Titolo:** `h1` 700 `--text-titolo-pagina-*`. Sotto, niente riga del Nest.
- **Titolo di gruppo** (`.titolo-gruppo`, C9): una riga flessibile con l'`h2` a sinistra e il + a destra, centrati in verticale; `min-height: var(--size-tocco)`, così il titolo sta alla stessa altezza con o senza il +. `h2` 700 `--text-titolo-sezione-*` (cap 14,5 misurato) con il numero dentro, in `span.titolo-gruppo__conto` 400 `--text-corpo-*` `--color-inchiostro-2`, `--space-2` dopo il nome, stessa linea di base (`11`: «Persone 4», «Animali 2»). Il nome accessibile dell'`h2` è il testo visibile («Persone 4»). Sopra ogni titolo di gruppo `--space-8` (dall'`h1` e dalla fine della riga sopra; la tavola misura circa 28, che non è nella scala: si usa il passo vicino). Le righe partono subito sotto, senza margine: lo spazio lo dà il padding della riga.
- **Il + pieno:** `.btn-icona--pieno` (già nel codice, F5) con `plus` 24 (`.icona--l`). Misurato su `11` e `verticale/14`: 44 × 44, raggio 14, fondo `#0f3d44` (`--color-azione`; al buio `#1f7d8a`, lo stesso `--color-azione` scuro), segno bianco (`--color-latte`), ombra corta sotto (`--shadow-controllo`). **Basta la classe esistente: nessuna variante nuova in C9.** È un `<button>` fuori dall'`h2`, dopo di lui nel DOM.
  - Il + di «Persone»: chi organizza → nome «Invita una persona», apre «Chi vuoi invitare?» (CA-41, CA-12); chi partecipa → nome «Aggiungi un figlio o un animale», apre il foglio di C2 con «Figlio o figlia» scelto (domanda 12).
  - Il + di «Animali»: per tutti nome «Aggiungi un figlio o un animale», apre il foglio di C2 con «Animale» scelto (CA-42).
  - Il nome è solo `aria-label`, scritto come azione; nessun testo visibile accanto (la tavola non lo ha). Con il mouse, lo stesso testo nel `Tooltip` di F5, come il + del computer.
- **Ordine dei gruppi:** «Persone N» (adulti con account, poi figli), «In attesa N» se ci sono inviti (domanda 13, senza +), «Animali N».
- **Righe delle persone e degli animali:** `ListRow` 2.0 con la prop **nuova** `avatar` (C8, §7): pallino 40 (`--size-avatar-riga`, token nuovo) con l'iniziale 700 `--text-avatar-l-size`, a `--space-4` dal testo; nome come il titolo di `ListRow`; riga sotto 400 `--color-inchiostro-2`; freccia B; padding verticale `--space-4` (righe di 72 come `11`); filo `--color-filo` tra le righe, nessun filo dopo l'ultima del gruppo. Animale con foto: foto 40 con il filo del suo colore (`ring`), come Biscotto. Tutta la riga è il link, **anche quella di Biscotto, con la freccia** (domanda 17: in `11` e `verticale/14` manca per svista).
- **«In attesa», chi organizza:** riga non toccabile con lo stesso pallino, nome 400, riga sotto, **nessuna freccia**, nessun fondo al tocco. Sotto, a `--space-3`: «Manda di nuovo» (`Button variant="tenue"`, alto 40, area 44) e a `--space-6` «Annulla l'invito» (`Button variant="link"`). Sotto, a `--space-2`, la frase 400 `--text-corpo-*` `--color-inchiostro-2`. Più inviti: un blocco per persona, `--space-6` tra i blocchi (`cb1-16`).
- **«In attesa», chi non organizza:** solo la riga con «Invito in attesa», senza azioni né frase.
- **«Animali» senza animali** (CA-43, domanda 15): titolo «Animali» senza numero, il + a destra, sotto (al posto delle righe) «Nessun animale, per ora.» 400 `--text-corpo-*` `--color-inchiostro-2`, `padding-block: var(--space-4)`. Nessun riquadro, nessun pulsante in più.
- **Nessun pulsante a tutta larghezza** nella casa piena o con inviti: i comandi sono i due + (CA-10).
- **Righe in fondo:** `--space-8` sopra (la tavola misura circa 28, come sopra i gruppi), filo `--color-filo` in cima. `ListRow` con icona 24, freccia B, filo tra le due: «Propositi di casa» `flag` con la riga sotto della sua pagina (solo se la rotta esiste, CA-40, domanda 16) e «Impostazioni del Nest» `settings`, **senza riga sotto** sul telefono (`11`), verso `/impostazioni`. Niente «Calendari collegati».
- **Solo tu (`cb1-15`, domanda 14):** «Persone 1» **senza +** con la sola tua riga; poi, a `--space-6`, il riquadro `.riquadro-nest` (C9): bordo `--border-sottile` `--color-filo-2`, raggio `--radius-l`, padding `--space-5`; icona `users` 24; a `--space-3` il titolo 700 `--text-sottotitolo-*` «Per ora ci sei solo tu»; il testo 400 `--text-corpo-*` `--color-inchiostro-2`. Non è un comando. Poi, a `--space-4`, «Invita una persona» `primary` con `user-plus` e, a `--space-3`, «Aggiungi un figlio o un animale» `secondary` con `plus`, a tutta larghezza. Nessun gruppo «Animali», nessuna riga in fondo (CA-8).
- **In coppia (`cb1-17`, domanda 14):** «Persone 2» **senza +** con le due righe; a `--space-4` la frase «In due siete alla pari: ognuno può cambiare le impostazioni.» 400 `--text-corpo-*` `--color-inchiostro-2`. Nessun gruppo «Animali». Poi le righe in fondo come sopra («Propositi di casa» se esiste, «Impostazioni del Nest»), poi, a `--space-10`, «Se la famiglia cresce»: `h2` 700 `--text-titolo-sezione-*` (titolo semplice, senza `.titolo-gruppo`), testo 400 `--text-sottotitolo-*` `--color-inchiostro` a `--space-3`, a `--space-4` «Aggiungi un figlio o un animale» `secondary` a tutta larghezza e, a `--space-3`, «Invita una persona» `secondary` (in coppia organizzate tutti e due) (CA-9).
- **Passaggi di stato:** da «solo tu» o «in coppia» basta un invito, un figlio o un animale per passare alla casa piena (definizioni in testa al requisito): compaiono i +, «In attesa» o «Animali», spariscono riquadro, frase e pulsanti.
- **Fondo:** `padding-bottom` `--space-10` più l'area sicura.

### Tablet in verticale (768–899 px)

La pagina del telefono, con gli stessi stati, nella colonna di 640 al centro (`verticale/14`, CA-44): `h1`, titoli di gruppo, + (a filo del bordo destro della colonna), righe e righe in fondo stanno nella colonna; la freccia della testata resta al margine di pagina, fuori dalla colonna, come in tavola. Nessuna tessera, nessuna riga del Nest.

### Computer (da 900 px e alta almeno 600)

- **Barra in alto:** titolo «Il tuo Nest» (`p` con `aria-hidden="true"`; l'`h1` uguale sta nel contenuto, `.visivamente-nascosto`, regola C4 di 506), la riga del Nest (C6), Cerca, campanella, «Invita una persona» (`BarAction`, icona `plus`, pulsante pieno della barra, solo chi organizza). Nessuna freccia.
- **Riga del Nest nella barra:** `p.barra-alto__sotto` 400 `--text-corpo-*` `--color-inchiostro-2`, `--space-4` dopo il titolo, stessa linea di base. Quando manca spazio si stringe prima il campo Cerca fino al suo minimo; poi la riga va sotto il titolo e la barra cresce (`min-height`): mai tagliata, mai puntini. Non è `aria-hidden`; l'`h1` nascosto ha `aria-describedby` verso di lei, così chi salta al titolo la sente subito. Solo tu: «<nome del Nest> · per ora ci sei solo tu»; in coppia: «Anna e Luca · in due» (CA-8, CA-9).
- **Gruppi:** «Persone N», «In attesa N», «Animali N» con `.titolo-gruppo` come sul telefono (`h2` 700 `--text-titolo-sezione-*`, `__conto` 400 `--text-corpo-*` `--color-inchiostro-2`, `--space-2` dopo il nome), ma qui senza `min-height` del tocco dove non c'è il +. Primo gruppo `--space-8` sotto la barra; tra un gruppo e l'altro `--space-12`; dal titolo alle tessere `--space-4`. «Persone» non ha il + (l'invito è nella barra, CA-11).
- **Tessere:** `TileGrid columns={4}` e `Tile avatar` di F4b (C4, già nel codice): pallino 56, nome 600, riga sotto; tutta la tessera è il link.
- **«In attesa N»:** `Tile variant="pending"` (tratteggiata, non è un link) nella prima delle quattro colonne; sotto, a `--space-3`, «Manda di nuovo» (`tenue`) e «Annulla l'invito» (`link`) sulla stessa riga; poi, a `--space-3`, la frase, larga quanto il contenuto (`02`).
- **«Animali N» e il +:** il + a destra del titolo, sulla stessa riga: `.btn-icona` tondo di 40 a filo (bordo `--border-sottile` `--color-filo-2`, fondo `--color-superficie`, icona `plus` 24), area 44, nome «Aggiungi un figlio o un animale» e lo stesso testo nel fumetto (`Tooltip` di F5). Apre il foglio di C2 con «Animale» già scelto (domanda 8, CA-42). Senza animali il gruppo c'è lo stesso, con il titolo senza numero, il + e sotto «Nessun animale, per ora.» 400 `--text-corpo-*` `--color-inchiostro-2` (CA-43).
- **Righe in fondo:** `--space-10` sopra: (Propositi di casa, se esiste), «Impostazioni del Nest» `settings` con «Chi organizza, aspetto, notifiche, privacy». `ListRow` da bordo a bordo del contenuto (`12`), filo tra le due. Nessuna riga «Calendari collegati».
- **Solo tu (non disegnato):** «Persone 1» con la tua tessera; sotto, a `--space-8`, il riquadro `.riquadro-nest` largo al massimo `--size-colonna-media`, con dentro «Aggiungi un figlio o un animale» `secondary` (l'invito è già nella barra). Nessun gruppo «Animali», nessuna riga in fondo.
- **In coppia (non disegnato):** «Persone 2» con le due tessere, la frase sotto a `--space-4`; nessun gruppo «Animali»; «Impostazioni del Nest»; poi «Se la famiglia cresce» nella colonna `--size-colonna-media` con «Aggiungi un figlio o un animale» `secondary`.
- **Fra 900 e 1279 px:** barra a icone, sempre quattro tessere per riga (`orizzontale/05`).

## 4. Scheda adulto `/membri/<id>`

- **Telefono:** testata di dettaglio, solo la freccia (ripiego `/nest`). Testa `.testa-persona`: pallino 72, `h1` con il nome, sotto «Organizza con te» / «Organizza» / «Partecipa» 400 `--text-sottotitolo-*` `--color-inchiostro-2`. A `--space-4` «Impegni» (`Button variant="tenue"`, alto 40), da solo finché «Chiama» e «Messaggio» non ci sono. «In casa» `h2`, `--space-10` sopra; `List flush` di `ValueRow`: Ruolo («Cambia» solo per chi organizza e non in coppia), Calendari (un calendario per riga dentro il valore, senza azione), «Con voi da». Nota 400 `--text-corpo-*` `--color-inchiostro-2`, `--space-4` sopra. «Togli Laura» `Button variant="pericolo"` allineato a sinistra, `--space-10` sopra.
- **Computer:** barra in alto con la freccia verso `/nest` e il titolo «Il tuo Nest» (`p`; oggi la riga dice «Chi c'è»: cambia in `app-routes.ts`). Contenuto nella colonna `--size-colonna-media` (600), allineata a sinistra come le colonne di Impostazioni, `--space-6` sotto la barra, nello stesso ordine del telefono.
- **Foglio «Ruolo di Laura»:** `Sheet` con `action` «Salva» in testata; `ChoiceGroup variant="cards"` senza icone. Errori: `Alert variant="errore"` in cima al foglio, il foglio resta.
- **Togli:** `ConfirmDialog` rosso pieno (§4). Riuscito: `/nest` con il `Toast` «Laura non è più nel Nest.» e il fuoco sull'`h1`. Errore: il dialogo si chiude e `Alert variant="errore"` in cima alla scheda prende il fuoco.

## 5. Invito

### Telefono (`cb1-21`, `cb1-22`)

- **Contenitore:** `Sheet` a tutta altezza, X a sinistra, titolo `h2` «Invita una persona» al centro. Dentro, «Chi vuoi invitare?» 700 `--text-titolo-pagina-*` (un `p`: il nome del dialogo è il titolo del foglio) e la frase 400 `--text-sottotitolo-*` `--color-inchiostro-2`.
- **Nome:** `Field` «Come si chiama», fuoco all'apertura, `maxLength={40}`.
- **Colori:** «Il suo colore» 600 `--text-corpo-forte-*` `--color-inchiostro-2`; `ColorChoice` 2.0 a cinque colonne con 10 colori (domanda 6): quelli presi spenti con le iniziali (`--c-spento`, iniziale `--color-inchiostro`), quello scelto con l'anello `--color-inchiostro`; aiuto 400 `--text-nota-*` `--color-inchiostro-2`.
- **Piede fisso,** filo sopra: «Manda l'invito» `primary` a tutta larghezza; sotto, a `--space-3`, «Il link vale 7 giorni e per una persona sola.» 400 `--text-nota-*` `--color-inchiostro-2`. È un `footer` scritto dalla pagina, non `SheetFooter`.
- **Mentre crea:** «Manda l'invito» con la rotella e `aria-busy`, nessun secondo invio.
- **Errori:** nome sotto il campo; colore preso sotto la griglia, con il colore che si spegne; rete, server, Nest al completo: `Alert variant="errore"` in cima al foglio, valori tenuti.
- **Foglio di invio:** sopra il primo (`.velo--sopra-foglio`), X a sinistra, titolo «Manda l'invito a Giorgia». `Field` area di testo «Il tuo messaggio» (`campo--alto`, `maxLength={280}`); il segno «link dell'invito» è un `Tag` quieto dentro la scatola, sotto il testo, non modificabile e `aria-hidden`; il campo ha l'aiuto nascosto «Il link dell'invito si aggiunge da solo in fondo.». Righe `ListRow` con freccia: WhatsApp `message-circle`, Messaggi `message-square`, (Mail `mail`, solo con la mail accesa), Copia il link `copy`, e nient'altro: la riga «Mostra il codice da inquadrare» di `cb1-22` non c'è e al suo posto non va niente (QR rimandato: #677). Niente loghi dei marchi.
- **Dopo:** `Toast` «Link copiato. Mandalo a Giorgia dove preferisci.». Chiuso il foglio di invio (X o dopo l'invio), la riga compare in «In attesa» e **il fuoco va sul + di «Persone»** (CA-15). Vale da qualunque comando si sia partiti: anche da «Invita una persona» di «solo tu» o di «Se la famiglia cresce», perché con l'invito la pagina passa alla casa piena e quel pulsante sparisce (§3, «Passaggi di stato»). Chiuso «Chi vuoi invitare?» senza mandare, il fuoco torna al comando che l'ha aperto.
- **Aggiungere un figlio o un animale** (foglio di C2): chiuso senza aggiungere, il fuoco torna al comando che l'ha aperto; dopo l'aggiunta, sul + del gruppo dove è comparsa la riga nuova («Persone» o «Animali»), con il `Toast` del foglio.

### Computer (`03`)

- **Finestra al centro** larga `--size-finestra` (560): titolo `h2` «Chi vuoi invitare?» 700 18/24 **a sinistra**, X **a destra**, frase sotto. Questa testata non c'è in F4c: **C7** (§7).
- **Campi:** con la mail spenta (oggi) solo «Come si chiama», a tutta larghezza; con la mail accesa `FieldGroup columns` con «La sua mail, se la mandi da qui».
- **Colori** come sul telefono; l'aiuto e «Il link vale 7 giorni e per una persona sola.» sulla stessa riga, che va a capo.
- **Piede:** filo sopra; a sinistra solo «Copia il link» (`Button variant="link"`): «Mostra il codice» di `03` non c'è e al suo posto non va niente (QR rimandato: #677). A destra «Annulla» (`secondary`) e «Manda l'invito» (`primary`), `gap: var(--space-3)`. Se non ci stanno, il gruppo di destra va sotto «Copia il link». «Copia il link» crea un solo invito anche toccato due volte (CA-22).
- **Dopo:** chiusa la finestra, il fuoco torna su «Invita una persona» della barra.
- WhatsApp e Messaggi non ci sono (nota di `03`).

## 6. Stati

- **Caricamento, telefono e tablet in verticale:** freccia e `h1` subito; **nessuno scheletro sotto l'`h1`** (la riga del Nest non c'è). Poi il titolo di gruppo «Persone» senza numero e senza + (il + e il suo nome dipendono dal ruolo e dallo stato) e quattro righe a scheletro (cerchio 40, barre 30% e 20%, altezza 72). Nient'altro: «In attesa», «Animali», righe in fondo e pulsanti arrivano con i dati, perché cambiano con lo stato («solo tu» non ha righe in fondo).
- **Caricamento, computer:** titolo nella barra subito, riga del Nest a scheletro (barra di circa 240), «Persone» senza numero e quattro tessere a scheletro (bordo invariato, cerchio 56, due barre); «Invita una persona» non c'è finché non si sa se organizzi.
- **Caricamento, scheda adulto:** cerchio 72, due barre, tre `ValueRow` a scheletro. Sempre `aria-busy="true"` e «Caricamento in corso».
- **Errore di lettura:** `PageError` 2.0 con i testi standard al posto del contenuto (CA-34); nessun nome del Nest, nemmeno nella barra (la riga del Nest non c'è). L'`h1` resta.
- **Senza rete:** `Alert variant="offline"` fermo in cima al contenuto: «Sei offline.» · «Vedi il Nest com'era all'ultimo aggiornamento; inviti e modifiche partono quando torna la connessione.» Senza la pagina, l'errore di lettura. Le azioni che non partono mostrano il loro errore di rete.
- **Vuoto:** non esiste; lo stato minimo è «solo tu» (§3). Il solo gruppo che può essere vuoto è «Animali» (§3).
- **Nest al completo:** i due + del telefono, il + di «Animali», «Invita una persona» e «Aggiungi un figlio o un animale» restano attivi; il tocco mostra il `Toast` «Il Nest è al completo: ci stanno al massimo 10 tra persone e animali.» senza aprire il modulo; il fuoco resta sul comando (CA-20).
- **Invito annullato:** `Toast` «Invito annullato.»; il fuoco va al titolo «In attesa» o, se il gruppo sparisce, al titolo «Persone» (`h2` con `tabIndex={-1}`).

## 7. Pezzi condivisi nuovi (da aggiungere a #618)

- **C6** sottotitolo della barra in alto: la pagina lo registra come fa con `BarAction` (componente proposto `BarSubtitle`, perché il testo dipende dai dati) e `DesktopBar` lo scrive dopo il titolo in `p.barra-alto__sotto` con un `id` fisso; regole di §3. Sul telefono non si usa.
- **C7** finestra da computer con la testata di `03`: `Sheet` prop `layout="finestra"` (solo con la forma del computer): titolo a sinistra 700 18/24, X a destra, larghezza `--size-finestra` (560, token di `computer.md` da portare nel codice), `--shadow-finestra`, piede a due gruppi `.foglio__piede--due-gruppi`. Se un'altra pagina l'ha già chiesta, si usa quella. **Testata misurata su `03` (correzione dell'11/12, PR #784):** padding `--space-3` sopra e a destra, `--space-6` a sinistra, `--space-0` sotto, riga alta `--size-tocco` con la X da 44 nell'angolo: centro del titolo e della X a 34 dall'alto, X a 34 da destra (tavola: 31,5–32 e 34). La frase sotto la testata a `--space-3` (tavola: riga della frase a circa 67 dall'alto della finestra). Prima erano `--space-6` sopra e `--space-4` sotto la testata.
- **C8** `ListRow` prop `avatar={{ name, color, initials?, photoSrc? }}` al posto di `icon`, con il token nuovo `--size-avatar-riga: 40px`.
- **C9** classi `.riquadro-nest` (riquadro fermo di «solo tu») e `.titolo-gruppo`, `__conto` (titolo con il numero e un comando a destra, `min-height: var(--size-tocco)` quando contiene il +, `align-items: center`). **Il + pieno del telefono è `.btn-icona--pieno` così com'è** (44, `--radius-pulsante`, `--color-azione`, `--shadow-controllo`, misurato su `11`): nessuna variante da aggiungere.
- **Icone nuove:** `message-circle`, `message-square`, `mail`, e `flag` quando arriva la riga dei propositi.
- **Da #623:** `ValueRow` estesa (P1), `.testa-persona` (P6), `--size-colonna-media` (P3). Riga `/membri/[id]` di `app-routes.ts`: freccia verso `/nest` e titolo «Il tuo Nest» da computer.

## 8. Accessibilità

- Un solo `h1`: «Il tuo Nest» (nascosto alla vista da computer), il nome nella scheda adulto. Titoli di gruppo `h2`, «Se la famiglia cresce» `h2`. Nei fogli il titolo è `h2`.
- **Ordine del fuoco, telefono e tablet in verticale, casa piena:** freccia → + di «Persone» → righe di «Persone» → azioni di ogni invito («Manda di nuovo», «Annulla l'invito», persona per persona) → + di «Animali» → righe degli animali → «Propositi di casa» (se c'è) → «Impostazioni del Nest». **Solo tu:** freccia → la tua riga → «Invita una persona» → «Aggiungi un figlio o un animale». **In coppia:** freccia → le due righe → righe in fondo → «Aggiungi un figlio o un animale» → «Invita una persona». Il + segue il suo titolo nel DOM, quindi viene prima delle righe del gruppo, come si legge.
- **Ordine del fuoco, computer:** barra laterale → Cerca, campanella, «Invita una persona» → tessere di «Persone» → azioni dell'invito → il + di «Animali» → tessere degli animali → righe in fondo.
- Nomi di tessere e righe dal contenuto, nome e poi riga sotto («Sofia 9 anni»), mai `aria-label` con la virgola (axe, F4b). Le azioni dell'invito hanno il nome della persona nascosto dopo il testo visibile: «Manda di nuovo l'invito a Giorgia», «Annulla l'invito a Giorgia». I + hanno solo il nome dell'azione (§3); per chi partecipa i due + hanno lo stesso nome e la stessa azione con una scelta diversa già fatta, come vuole CA-41/CA-42.
- Contrasti: nomi `--color-inchiostro` 15,76:1; righe sotto, numeri dei gruppi, «Nessun animale, per ora.», riga del Nest e frasi `--color-inchiostro-2` 5,86:1 (al buio 9,42:1); segno del + pieno `--color-latte` su `--color-azione` 11,86:1 (al buio circa 4,8:1, sopra 3:1 per un'icona); bordo tratteggiato della tessera in attesa `--color-filo-campo` 3,19:1 (al buio 5,63:1), decorativo; iniziali sui colori delle persone da 4,55:1; colori presi nell'invito con l'iniziale `--color-inchiostro` su `--c-spento` e il nome «Corallo, già di Marco».
- Aree di tocco: righe 72, tessere 144, i + pieni 44 (il disegno), il + a filo 44, «Manda di nuovo» e «Annulla l'invito» 44, colori 44, X 44. Il + pieno e la riga sotto non si sovrappongono: la prima riga del gruppo parte dove finisce il +.
- Testo grande (200%): il titolo di gruppo va a capo nella sua colonna (`minmax(0, 1fr)` o `flex: 1; min-width: 0`) e il + resta a destra, centrato sul titolo, senza query di contenitore; la riga del Nest va a capo; le tessere crescono in altezza e restano quattro per riga; i nomi lunghi vanno a capo.

## 9. Domande aperte

Nessuna. La 11 è decisa dal coordinatore (tavole dei Passi 16–17); per le 12–17 valgono i default dell'analista, applicati sopra.
