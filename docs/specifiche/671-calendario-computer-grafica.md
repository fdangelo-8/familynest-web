# A4c · Calendario sul computer (≥ 900 px) — specifica grafica

Issue #671. Designer, 11/12, rivista dopo la revisione della PR #782. Fonte di verità: le tavole
elencate nella issue (§0). Questa specifica dice solo ciò che le tavole non dicono: soglie, misure in
token, stati, testi nuovi, accessibilità. Dove tace valgono A4 (`537-calendario-settimana*.md`), A5
(`538-calendario-giorno-grafica.md`) e F5 (`506-guscio-navigazione*.md`). Il **mese è fuori** (A6
#539, domanda 1 della issue): `/calendario/mese` non cambia.

## 0. Quali tavole valgono

| Cosa                                 | Tavola                                                    | Nota                                                |
| ------------------------------------ | --------------------------------------------------------- | --------------------------------------------------- |
| Settimana con le ore, 1280           | `calendario-p12-16/01`                                    | barra laterale disegnata a 272: vale F5 (248)       |
| Settimana con pannello aperto        | `calendario-p12-16/02`, `calendario/06` (1440)            | barra a icone disegnata a 92: vale F5 (72)          |
| Titoli lunghi: mouse e fuoco         | `calendario-p12-16/03`, `04`                              | fumetto scuro a due righe                           |
| Corsie (lente Nest)                  | `calendario-p12-16/05`                                    | privati a righe grigie                              |
| «Chi vedo» a 1280                    | `calendario-p12-16/07`                                    | risposte 189, 201                                   |
| Giorno a colonne                     | `calendario-p12-16/12`                                    | privati in tinta neutra piena; scuola a righe (195) |
| Settimana vuota, caricamento, errore | `calendario/09`, `10`, `11`                               | disposizione dalle tavole, testi di A4 (domanda 2)  |
| Messaggio della settimana            | `partenza-messaggio-foto-mail-p12-16/06`–`10`             | contenuto e forma di A4 §5                          |
| Tocco, 1024                          | `tablet/orizzontale-comandi-44-px/02`–`04`, `07`, `08`    | comandi 44, ora 47, impegno alto almeno 44          |
| Altezza dell'ora                     | decisione 215: **45 px** sul computer, **47 px** al tocco | il 40 delle tavole è un errore del foglio           |

Non sono di questa issue: `calendario-p12-16/06` (mese, A6), `13` («Per chi», A2), `calendario/07`–`08`
(A2).

## 1. Soglie

Soglie della finestra: quelle di F5 (decisione 214). Larghezza del contenuto = finestra − barra −
pannello − 2 × `--space-8`: 1280 chiuso 968, 1440 chiuso 1128 (max 1200), 1024 chiuso 888, 900 chiuso
764; con il pannello: 1280 → 724, 1024 → 508, 900 → 384.

Le viste leggono la larghezza del contenitore `contenuto` con container query in **rem**, così il
testo al 200% fa scattare da solo le forme strette. La pagina non scorre mai in orizzontale.

| Contenuto     | Settimana con le ore                                    | Corsie                    | Giorno a colonne                                                                                    |
| ------------- | ------------------------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------- |
| ≥ 52rem (832) | 7 colonne; col pannello aperto sab/dom a strisce (§4.4) | nome 132 + 7 celle min 64 | una colonna per persona, larga ≥ 96                                                                 |
| 40–52rem      | sab/dom a strisce anche a pannello chiuso               | come sopra                | come sopra                                                                                          |
| < 40rem (640) | elenco della settimana di A4 (stessa lente e filtro)    | elenco di A4              | colonne ≥ 96: l'area del giorno scorre in orizzontale al suo interno, con colonna ore e teste ferme |

Esempi: 1280 col pannello (724 = 45rem) → griglia con strisce, come in `02`; 1024 col pannello (508)
→ elenco di A4; 1280 col testo al 200% (968 px = 30rem) → elenco di A4. La soglia di 52rem tiene ogni
colonna dei giorni a ≥ 111 px, così due impegni affiancati sono larghi ≥ 44 ciascuno (§11). Il giorno
non passa mai alla colonna unica di A5 («sempre a colonne»).

## 2. Barra della vista

Ordine da sinistra (tavole `01`, `05`, `07`): ‹ › · «Oggi» · intervallo (`formatDayRange`) o giorno ·
«Manda la settimana» · «Chi porta, chi riprende» · volti o «Chi vedo» · Giorno · Settimana · Mese.
L'intervallo è testo (`--text-titolo-sezione-*`, 700), non un comando.

- ‹ › pulsanti a icona 36, area 44. «Oggi» pulsante quieto (fondo `--color-carta-2`), **sempre
  attivo** come nelle tavole `01` e `09`: sul periodo di oggi non cambia nulla e non si disattiva.
- «Manda la settimana» e «Chi porta, chi riprende»: pulsanti quieti. Con la lente «Io» hanno l'icona
  (`share`, `car`) come in `01`; con la lente «Nest» sono **senza icona**, come in `07`. «Manda la
  settimana» solo in Settimana, **sempre** presente (domanda 8: come A4, `Niente in programma.`).
  «Chi porta, chi riprende» solo se c'è la rotta dei Turni (`hasAppRoute`).
- **Una riga sola da 60rem (960) in su.** Sotto, la barra va su due righe fisse: riga 1 ‹ › · «Oggi»
  · intervallo · Giorno · Settimana · Mese (a destra); riga 2 «Manda la settimana» · «Chi porta, chi
  riprende» · «Chi vedo» (a sinistra), distanza `--space-3`. Così la riga non va mai a capo da sola e
  non scorre. Al 200% la riga 2 può andare a capo tra un pulsante e l'altro.

## 3. Volti e «Chi vedo»

### 3.1 Volti

Filtro di A4 in fila: un `button` per persona con pallino 28 (area 44), `aria-pressed`, nome
accessibile = nome della persona (stato da `aria-pressed`). Scelto: pallino pieno `--c` con
`--c-iniziale`. **Non scelto: la regola del pallino** (fondo `--c-tinta`, iniziale `--c-iniziale`,
Passo 16). Regole di scelta di A4 (lista vuota = tutti). Con la lente «Io»: solo il proprio pallino,
uno `span`, non un pulsante.

### 3.2 Soglia di «Chi vedo»

Con la lente «Nest» i volti stanno in fila **da 70rem (1120) di contenuto**; sotto, diventano
«Chi vedo» + `arrow-down` (pulsante quieto, alto 36, area 44). Esempi: 1440 chiuso (1128) → volti
(CA-14); 1280 chiuso (968) → «Chi vedo», come la tavola `07` («ci sta di misura», risposte 189 e
201); 1024 → «Chi vedo» (CA-14, tavola tablet `08`).

**Contrasto da decidere:** CA-1 chiede i sei volti a 1280 × 800, la tavola `07` mostra «Chi vedo». A
1280 la riga con sei volti (≈ 1090 px) non entra in 968: il default segue la tavola. Domanda D1 (§13).

«Chi vedo» apre un fumetto (`--size-fumetto`, `--shadow-fumetto`, `--radius-m`) sotto il pulsante: un
`menu` con una riga `menuitemcheckbox` per persona (pallino 28, nome, spunta `check` a destra), righe
alte 44 (48 al tocco). Stesso stato del filtro: lista vuota = tutte spuntate. Il fumetto resta aperto
a ogni scelta; ↑ ↓ muovono, Spazio cambia, Esc chiude e torna al pulsante. Con un filtro attivo il
pulsante dice `Chi vedo · {n}`.

## 4. Settimana con le ore (lente «Io»)

### 4.1 Griglia

- Ora `--size-ora-desktop` **45 px** (da 40, decisione 215); al tocco `--size-ora-tocco` 47 px. Righe
  leggere sulle ore, `--border-sottile` `--color-filo`.
- **Ore 00–24** in un'area che scorre da sola, alta fino al fondo della finestra; la pagina non scorre
  (CA-9). All'apertura e a ogni cambio di settimana, in cima l'ora intera del primo impegno con orario
  visibile della settimana; senza impegni, le 08:00. Nessuna regola «adesso − 3 h» nella settimana.
- Colonna ore `--size-colonna-ore` (52): etichette `--text-tag-*` 400 `--color-inchiostro-2` appena
  sotto la loro riga.
- Teste dei giorni e riga «Tutto il giorno» ferme sopra l'area che scorre. Testa: nome 13 px
  (`--text-nota-*`) 400 `--color-inchiostro-2`, numero `--text-corpo-*` 700; oggi: numero nel cerchio
  28 `--color-pieno` con `--color-latte`.
- «Tutto il giorno»: riga alta almeno 26 (area 44 per voce), voci fondo `--color-carta-2`,
  `--text-tag-*`; si apre come un blocco. Se nella settimana non c'è niente, la riga non c'è.
- «Adesso»: linea `--color-adesso` 2 px con pallino 8, solo sulla colonna di oggi.

### 4.2 Blocco — variante `.blocco-orario--settimana`

Deriva da `.blocco-orario--giorno` (A5): tinta `--c-tinta`, barra sinistra `--border-evidenza`
`--c-corsia`, raggio `--radius-s`, rientro `--space-1` dalle righe della colonna, padding `--space-1`
× `--space-2`. Testo `--text-impegno-*` (12/15); quando la colonna è sotto 100 px,
`--text-impegno-stretto-*` (11/13).

- **Blocco singolo:** riga 1 l'intervallo `HH:MM–HH:MM` (400, `formatTimeRange`), poi il titolo (700)
  che va a capo intero (CA-6). Il blocco è alto quanto la durata, **almeno `--size-tocco` (44)**, e
  cresce se il testo non ci sta.
- **Affiancati** (`list_event_overlaps`): metà colonna ciascuno (`.parte-N-P` di A5) dentro un solo
  contorno `--border-medio` `--color-allerta` (raggio `--radius-s`); in ogni parte la sola ora
  d'inizio e il titolo su una riga con i puntini (CA-7).
- **Blocco che, cresciuto a 44, toccherebbe il successivo** della stessa colonna: i due si mettono a
  metà colonna come gli affiancati, **senza** contorno rosso (non sono alla stessa ora).
- Più parti di quante ne stiano a 44 di larghezza: si vedono le prime e l'ultima parte diventa
  `altri {n}` (link 600 `--text-tag-*`, area 44 × 44) che apre `/calendario/giorno?giorno=`.
- Viaggi: blocchetti `Porti` / `Riprendi` di A5 regola 4 all'ora `ride_at`, alti almeno 44.
- «Liberi insieme»: blocco di A5 (`dalle HH:MM` / `Liberi insieme`), alto almeno 44 (nota del
  tablet), non apribile.
- Con la lente «Io» non ci sono privati degli altri (CA-5).

### 4.3 Fumetto dell'impegno — `Tooltip variant="impegno"`

Per i titoli tagliati (affiancati qui, schede nelle corsie §5). Fondo `--color-fumetto`, titolo
`--color-latte` 700 `--text-nota-*`, seconda riga `--color-latte-2` `--text-tag-*`, raggio
`--radius-s`, padding `--space-2` × `--space-3`, larghezza max `--size-fumetto`; sotto il blocco a
`--space-1`, sopra se sotto non c'è posto. Testo (CA-8): titolo, poi
`{Giorno N}, HH:MM–HH:MM · alla stessa ora di «{altro titolo}»` (nelle corsie senza la parte dopo
« · »). Compare al passaggio del mouse e **subito** al fuoco; Esc lo toglie e il fuoco resta; non
riceve il fuoco; collegato con `aria-describedby`. Al tocco non c'è: il tocco apre il pannello.

### 4.4 Sabato e domenica a strisce

Col pannello aperto (e sotto 52rem) sabato e domenica sono strisce larghe `--size-tocco` (44), fondo
`--color-carta-2` (risposta 177, CA-16). Nella striscia: testa con nome e numero; un segno 6 × 6
(`--radius-tondo`) `--c-corsia` per impegno, all'altezza della sua ora. La striscia è un `button`
alto quanto l'area: nome `{Sabato 12}, {n} impegni. Apri il fine settimana`. Clic o Invio riaprono
**tutte e due** le colonne finché il pannello resta aperto (CA-18); chiuso il pannello torna tutto
com'era. Nessuna animazione di larghezza.

### 4.5 Clic

- Clic o Invio su un blocco apribile → pannello (§7); il blocco ha l'anello `--border-fuoco`
  `--color-inchiostro` e `aria-current="true"`.
- Doppio clic su un'ora vuota → `/aggiungi?giorno=<giorno>`, solo il giorno (CA-10, domanda 4).
  Nessun trascinamento.

## 5. Corsie (lente «Nest»)

Tabella `.corsie` di A4, nuova variante `.corsie--blocchi` (tavola `05`): colonna dei nomi
`--size-colonna-nomi` (132; pallino 28 + nome `--text-corpo-*` 600), celle min 64, colonna di oggi
fondo `--color-carta-2`, righe divise da `--color-filo`.

- **Scheda:** come il blocco §4.2 (tinta, barra, raggio), alta almeno 44. Riga 1 il titolo (700) su
  una riga con i puntini, riga 2 l'ora d'inizio (400), che può andare a capo. Una sotto l'altra in
  ordine di tempo, distanza `--space-1`. **Tutte le schede**, nessun «altri N»: la riga si allunga
  (CA-11).
- **Scheda del viaggio** (domanda 6): nella riga di chi porta o riprende, con la sua tinta. Riga 1
  `Porta · {titolo}` / `Riprende · {titolo}` (`Porti · {titolo}` / `Riprendi · {titolo}` per sé),
  riga 2 l'ora `ride_at`; se `ride_at` è l'uscita da casa, `{HH:MM}, uscita da casa` (tavola `05`:
  «8:10, uscita da casa»). Si apre sull'impegno.
- **`Occupato`** (privato di un altro, decisione del 25/11 «neutro»): righe diagonali
  `--color-premuto` / `--color-carta-2` (`--size-riga-occupato`, tavola `05`), riga 1 `Occupato` 400
  `--color-inchiostro-2`, riga 2 `HH:MM–HH:MM`; niente barra della persona; non è un comando (CA-21).
  La tavola scrive «Occupata»: vale `Occupato` della issue.
- Sotto la tabella le sere di «Liberi insieme», `--text-nota-*` `--color-inchiostro-2`:
  `Mercoledì dalle 18:30: liberi insieme`; più giorni uniti da « e ». Se non ce ne sono, niente riga.
  (Compleanni e ricorrenze della tavola: B9, fuori.)

## 6. Giorno a colonne (tavola `12`)

Una colonna per persona del filtro, `Tu` prima; con «Io» la sola `Tu`. Testa: pallino 28 + nome
(`--text-nota-*` 600). Colonne `minmax(6rem, 1fr)` (96 px): sotto, scorre l'area del giorno, non la
pagina (§1). Ora 45 px; ore, apertura, «Tutto il giorno», «Liberi insieme», sovrapposti e viaggi come
A5 regole 3–9 con i blocchi di §4.2.

- **Scuola** (risposta 195): fascia a righe della tinta della persona e `--color-superficie`, testo
  `Scuola` + intervallo `--text-impegno-*`.
- **`Occupato`** di un altro: tinta neutra piena `--color-membro-neutro-tinta` con barra
  `--color-membro-neutro-corsia` (tavola `12`), testo `Occupato` 400 `--color-inchiostro-2` +
  intervallo, non apribile.

Privati grigi in tutte e due le viste (non a righe della tinta come A5 sul telefono): fonti tavola
`12` (Passo 15), tavola `05` e decisione del 25/11 «neutro».

## 7. Pannello del dettaglio

`Panel` di F5 (§7 di 506). Testata: `h2` titolo dell'impegno (va a capo, 700 · 18/24), «Chiudi»;
sotto il giorno (`Oggi, mercoledì 9 giugno`, `--text-corpo-*` `--color-inchiostro-2`). Corpo: righe
del dettaglio di A3 (#536). Piede: «Elimina» (link pericolo) a sinistra; «Modifica» (secondario) e
«Fatto» (primario) a destra; «Fatto» chiude. Prima di A3 (domanda 5): «Modifica» porta a `eventHref`,
«Elimina» non c'è. Con il fuoco nel pannello ↑ ↓ passano all'impegno apribile prima o dopo (CA-17).
Chiusura e ritorno del fuoco: F5 §7 (CA-18, CA-19).

## 8. Messaggio della settimana (finestra)

`Sheet layout="finestra"` (`--size-finestra` 560) sopra il calendario; l'indirizzo non cambia.
Contenuto e forma come A4 §5; disposizione dalle tavole `06`–`10`. `/calendario/messaggio` aperto
direttamente resta la pagina di A4.

- Piede: «Apri WhatsApp» secondario (`external-link`) a sinistra, «Copia» primario (`copy`) a destra.
- «Che cosa mettere»: seconda finestra uguale con gli interruttori di A4 (icone `backpack`, `car`,
  `circle-help`, `calendar-days`) e «Mai dentro»; piede «Fatto», che torna alla prima col fuoco su
  «Cambia». «Compleanni e ricorrenze» non c'è (B9).
- «Quale settimana»: «Cambia» apre un fumetto (`menu`, righe 44) con le scelte di A4: la settimana di
  partenza, `Questa settimana, {intervallo}`, `La prossima, {intervallo}`, senza doppioni, in ordine di
  tempo; spunta sulla scelta.
- Dopo «Copia»: la finestra si chiude, `Toast` `Copiato. Incollalo dove vuoi.` con «Apri WhatsApp»
  per 5 s, fuoco su «Manda la settimana».
- Preparazione: nel riquadro 4 righe scheletro; «Copia» e «Apri WhatsApp» `aria-disabled`.
- **Senza rete con la settimana letta** (CA-27): `Alert` offline (`wifi-off`) in cima al corpo:
  `Senza rete. Il messaggio è fatto con la settimana com'era alle {HH:MM}: rileggilo prima di
mandarlo.` + «Riprova»; testo dai dati letti, «Copia» attiva.
- **Nessun dato:** l'errore di A4 (`Non riusciamo a preparare il messaggio. Controlla la connessione e
riprova.` + «Riprova»), pulsanti `aria-disabled="true"`.
- Copia non riuscita (testo nuovo, col mouse «tieni premuto» non vale):
  `Non riusciamo a copiare. Seleziona il testo e copialo a mano.`, e il testo del riquadro viene
  selezionato.

## 9. Stati

- **Caricamento** (tavola `10`, CA-29): barra, teste dei giorni, ore e righe subito; scheletri
  `--color-carta-2` raggio `--radius-s` al posto dei blocchi (2 per colonna, alle 9:00 e alle 15:00,
  alti 1 ora; nelle corsie una scheda per cella nelle prime 3 colonne). Contenitore `aria-busy="true"`
  con `Caricamento in corso` nascosto. Nessuno spinner, nulla si sposta all'arrivo. Pulsazione degli
  scheletri come da skill (dissolvenza con `prefers-reduced-motion`).
- **Cambio periodo:** resta la settimana vecchia finché arriva la nuova, poi gli scheletri dopo 300
  ms. Annuncio di A4 in `aria-live="polite"`.
- **Vuoto** (tavola `09`, CA-31, domanda 3): la griglia resta; al centro dell'area un riquadro
  `--color-superficie`, filo `--border-sottile` `--color-filo`, `--radius-l`, padding `--space-6`,
  largo al massimo 360, con il titolo e il testo del vuoto di A4 (`Una settimana tutta libera`,
  `--text-sottotitolo-*` 700; testo `--text-corpo-*` `--color-inchiostro-2`). **Nessun pulsante**:
  «Nuovo impegno» è nella barra in alto. Niente ombra (la skill la vieta sulle schede; la tavola
  `09` è del passo vecchio). Col filtro attivo: il vuoto filtrato di A4.
- **Errore dopo una lettura** (tavola `11`, CA-30): `Alert` d'errore di A4 **sopra la barra della
  vista**, `Non riusciamo ad aggiornare il calendario. Vedi gli impegni salvati alle {HH:MM}.` +
  «Riprova»; i blocchi restano leggibili e apribili. Senza rete vale lo stesso avviso.
- **Prima lettura fallita:** `PageError` con «Riprova» al posto dell'area; barra della vista visibile.
- **Testo lungo:** titoli fino a 120 caratteri vanno a capo nei blocchi singoli (il blocco cresce);
  puntini solo negli affiancati e nelle schede delle corsie, sempre col fumetto e il nome accessibile
  intero. Nomi lunghi nelle corsie e nelle teste del giorno: vanno a capo.
- **Testo al 200%:** scattano le soglie del §1 (a 1280: elenco di A4, barra su due righe, «Chi
  vedo»). L'ora non cresce col testo; i blocchi sì. Nel pannello il corpo scorre, il piede resta.
- **Disattivo:** solo «Copia» e «Apri WhatsApp» mentre il messaggio si prepara o senza dati.
- **Scuro:** solo token; barre dai `.membro-*` scuri (Tommaso `--color-membro-blu-corsia`), fumetto
  `--color-fumetto` scuro, scheletri `--color-carta-2` scuro.

## 10. Movimento

Pannello: come F5. Strisce e cambio periodo: istantanei. Fumetti: opacità in `--durata-rapida`.
Nessuno spostamento con `prefers-reduced-motion`.

## 11. Accessibilità

- **Tabulazione** (CA-23, F5 §9): barra laterale → barra in alto → barra della vista (‹ ›, «Oggi»,
  «Manda la settimana», «Chi porta, chi riprende», volti o «Chi vedo», selettore) → contenuto →
  pannello per ultimo. Nel contenuto **ogni** blocco, blocchetto, scheda e striscia apribile è
  raggiungibile con Tab: griglia per giorno e poi per ora; corsie nell'ordine della tabella (persona,
  giorno, ora). «Occupato» e «Liberi insieme» non ricevono il fuoco.
- **Tasti:** ← → periodo (CA-22), tranne con il fuoco in un campo, nel selettore Giorno · Settimana ·
  Mese, nel menu «Chi vedo» o in una finestra (lì le frecce sono del comando). I blocchi non usano ←
  →. Nel pannello ↑ ↓ cambiano impegno; ← → cambiano periodo e chiudono il pannello, fuoco sulla
  freccia premuta. **T, 1, 2, 3 si spengono con l'interruttore «Scorciatoie a una lettera» di F5**
  (WCAG 2.1.4); ← → restano. Elencate in «?» nel gruppo «Calendario».
- **Aree** (decisione 217, CA-33): ogni comando ≥ 44 × 44 su ogni formato. Blocchi, blocchetti,
  schede, «Liberi insieme» alti almeno 44 (§4.2, nota del tablet); due parti affiancate larghe ≥ 44
  grazie alle soglie del §1 e alla regola di `altri {n}`; strisce larghe 44; pallini 28 e ‹ › 36 con
  area allargata; voci di «Tutto il giorno» con area alta 44. Nessuna eccezione.
- **Nomi:** blocchi come A5 (`{titolo}, {Giorno N}, HH:MM–HH:MM`, più `, alla stessa ora di
«{altro}»` quando serve); `Occupato` letto come testo, `{Nome} è occupato, {Giorno N},
HH:MM–HH:MM`; strisce §4.4; oggi `aria-current="date"`.
- **Contrasti:** testo `--color-inchiostro` su tinte ≥ 7:1; `--color-inchiostro-2` su
  `--color-premuto` (5,1:1), `--color-carta-2` (5,40:1) e `--color-membro-neutro-tinta` (5,1:1);
  `--color-latte` su `--color-pieno` e su `--color-fumetto` ≥ 4,5:1; contorno `--color-allerta` e
  segni `--c-corsia` ≥ 3:1 (decisione del 25/11). Il colore non è mai l'unico segno: stessa ora =
  contorno + nome accessibile.

## 12. Pezzi nuovi (`richiesta-condivisa`)

| Pezzo                                        | Tipo           | Valore / descrizione                                                  |
| -------------------------------------------- | -------------- | --------------------------------------------------------------------- |
| `--size-ora-desktop`                         | token cambiato | 40px → **45px** (decisione 215)                                       |
| `--size-ora-tocco`                           | token nuovo    | 47px, sotto `[data-gesto="tocco"]`                                    |
| `--text-impegno-size/line`                   | token nuovo    | 0.75rem / 0.9375rem (12/15)                                           |
| `--text-impegno-stretto-size/line`           | token nuovo    | 0.6875rem / 0.8125rem (11/13)                                         |
| `--size-colonna-ore`                         | token nuovo    | 52px                                                                  |
| `--size-colonna-nomi`                        | token nuovo    | 132px                                                                 |
| `.blocco-orario--settimana`                  | variante       | §4.2                                                                  |
| `Tooltip variant="impegno"`                  | variante       | §4.3 (la issue: `Tooltip` con seconda riga)                           |
| `.griglia-settimana__striscia`, `__segno`    | classi nuove   | §4.4                                                                  |
| `.corsie--blocchi`                           | variante       | §5                                                                    |
| Fumetto a righe                              | componente     | «Chi vedo» e «Quale settimana» (righe 44/48), se F5 non ne ha già uno |
| `Toast` con azione a testo libero            | variante       | «Apri WhatsApp» (la issue, punto 2)                                   |
| Icone `share`, `external-link`, `arrow-down` | sprite         | da aggiungere                                                         |

Definizioni nella skill `design-system`, `riferimento/componenti.md`, sezione «Calendario · computer
(A4c, #671)».

## 13. Testi e domande

Testi nuovi (gli altri sono di A4, A5 e della issue):

| Dove                        | Testo                                                           |
| --------------------------- | --------------------------------------------------------------- |
| «Chi vedo» con filtro       | `Chi vedo · {n}`                                                |
| Troppe parti affiancate     | `altri {n}`                                                     |
| Striscia (nome accessibile) | `{Giorno N}, {n} impegni. Apri il fine settimana`               |
| Viaggio da casa             | `{HH:MM}, uscita da casa`                                       |
| Copia non riuscita          | `Non riusciamo a copiare. Seleziona il testo e copialo a mano.` |

Domande per Francesco (default già scritto sopra):

- **D1** A 1280 × 800 con la lente «Nest»: CA-1 vuole i sei volti, la tavola `07` «Chi vedo».
  Default: la tavola (i volti non entrano in una riga); CA-1 andrebbe corretto.
- **D2** La tavola tablet `08` (1024) non ha «Manda la settimana» né «Chi porta, chi riprende»; la
  risposta 189 li vuole in vista. Default: in vista, sulla seconda riga della barra (§2).
- **D3** Il testo del vuoto di A4 dice «aggiungilo con il + qui sopra»: sul computer il + della
  pagina non c'è, c'è «Nuovo impegno» nella barra in alto. Va bene così o serve una variante?
- **D4** Trascinare sulla griglia per scegliere l'ora (tavola `09`): fuori (domanda 2); se serve, una
  issue a parte.
- **D5** Trattino degli orari: tavole e CA (CA-6, CA-8, CA-11) scrivono `9:30–11:00` senza spazi,
  `formatTimeRange` di `src/lib/datetime.ts` dà `9:30 – 11:00`. Default: senza spazi nei blocchi,
  nelle schede e nel fumetto, come i CA; serve una funzione stretta accanto a `formatTimeRange`
  (punto unico in `src/lib/`), che l'analista conferma.
