# A4c · Calendario sul computer (≥ 900 px) — specifica grafica

Issue #671. Designer, 11/12, rivista dopo la revisione della PR #782; completata il 22/12 con le note
del 20/12 dai test della PR #908 (teste dei giorni e delle corsie misurate sulle tavole, strisce e
segni al 200%, larghezze 1040 / 1280 / 1440, zoom, scuro: §1.1, §4.1, §4.4, §5.1, §9, §11, §12).
Fonte di verità: le tavole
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

### 1.1 Le tre larghezze, il testo al 200% e lo zoom

Barra laterale e pannello di F5: da 900 a 1279 px barra a icone 72 e pannello 380; da 1280 barra
intera 248 e pannello 420 (col pannello la barra passa a icone). Larghezza delle colonne: settimana
(contenuto − 52) / 7, con le strisce (contenuto − 52 − 88) / 5; corsie (contenuto − 132) / 7;
giorno a 6 persone (contenuto − 52) / 6.

| Finestra | Contenuto, pannello chiuso → aperto | Settimana «Io»              | Corsie            | Giorno (6)         | Barra della vista    | Volti                |
| -------- | ----------------------------------- | --------------------------- | ----------------- | ------------------ | -------------------- | -------------------- |
| 1040     | 904 (56,5rem) → 524 (32,75rem)      | 7 × 122 → elenco di A4      | 7 × 110 → elenco  | 6 × 142 → scorre\* | due righe            | «Chi vedo»           |
| 1280     | 968 (60,5rem) → 724 (45,25rem)      | 7 × 131 → 5 × 117 + strisce | 7 × 119 → 7 × 85  | 6 × 153 → 6 × 112  | una riga → due righe | «Chi vedo»           |
| 1440     | 1128 (70,5rem) → 884 (55,25rem)     | 7 × 154 → 5 × 149 + strisce | 7 × 142 → 7 × 107 | 6 × 179 → 6 × 139  | una riga → due righe | in fila → «Chi vedo» |

\* sotto 96 px la colonna resta 96 e l'area del giorno scorre in orizzontale al suo interno (§1).

- **Testo al 200%** (carattere del sistema o del browser a 32 px; la finestra resta quella): 1040,
  1280 e 1440 hanno 28–35rem di contenuto, quindi settimana e corsie sono l'elenco di A4, la barra è
  su due righe con «Chi vedo», il giorno tiene colonne di 192 px (6rem) e scorre dentro l'area. Le
  strisce col testo al 200% si vedono solo da circa 1840 px di finestra (contenuto ≥ 40rem = 1280 px
  col pannello aperto): è il caso del §4.4.
- **Zoom del browser al 200%:** la finestra in px CSS si dimezza (1040 → 520, 1280 → 640, 1440 →
  720): è sotto 900, quindi valgono A4 e A5 del telefono (CA-3), niente di questa pagina. Al 150% 1440
  diventa 960 × 600: barra a icone, contenuto 824 (51,5rem) → strisce anche a pannello chiuso, barra
  su due righe; col pannello 444 → elenco di A4.
- In tutti i casi la pagina non scorre in orizzontale e nessun testo si sovrappone.

## 2. Barra della vista

Ordine da sinistra (tavole `01`, `05`, `07`): ‹ › · «Oggi» · intervallo (`formatDayRange`) o giorno ·
«Manda la settimana» · «Chi porta, chi riprende» · volti o «Chi vedo» · Giorno · Settimana · Mese.
L'intervallo è testo (`--text-titolo-sezione-*`, 700), non un comando.

- ‹ › pulsanti a icona 36, area 44. «Oggi» pulsante quieto (fondo `--color-carta-2`), **sempre
  attivo** come nelle tavole `01` e `09`: sul periodo di oggi non cambia nulla e non si disattiva.
- «Manda la settimana» e «Chi porta, chi riprende»: pulsanti quieti. Con la lente «Io» hanno l'icona
  (`share`, `car`) come nella tavola `partenza-messaggio-foto-mail-p12-16/06`; con la lente «Nest»
  sono **senza icona**, come in `07`. «Manda la settimana» solo in Settimana, **sempre** presente,
  anche senza impegni dei figli: domanda 8 nel corpo di #671 e A4
  (`537-calendario-settimana-grafica.md`, «la testa vale in tutti gli stati»), con `Niente in
programma.` nel messaggio. La nota della tavola `10` del messaggio dice il contrario («il pulsante
  non c'è»): vale la issue.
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
- Teste dei giorni e riga «Tutto il giorno» ferme sopra l'area che scorre, in una riga propria con
  le stesse colonne dell'area (`scrollbar-gutter: stable` su tutte e due, così la barra di
  scorrimento non sposta le colonne).
- **Testa del giorno** (misurata sulle tavole `01`, `02`, `04`; sostituisce il «13 px / corpo 700» di
  prima e il 22 px 400 della galleria). Alta almeno `--size-riga-alta` (64, filo compreso), filo
  sotto `--border-sottile` `--color-filo` (nelle tavole è il filo leggero, come quello tra le
  colonne); contenuto in basso, padding `0 --space-2 --space-3`.
  Una riga: nome + numero sulla stessa linea di base, distanza `--space-2`; se la colonna è stretta
  (testo grande) il numero va sotto (`flex-wrap`), mai tagliato.
  - Nome: minuscolo come nelle tavole e nella issue (`lun`, `mar` … `dom`), `--text-tag-*` (12/16),
    400, `--color-inchiostro-2`.
  - Numero: `--text-cella-*` (18/26), 700, `--color-inchiostro`, cifre tabellari, centrato in un
    disco **tondo** di `--size-cerchio-giorno` (28) × 28, `--radius-tondo`. Il disco c'è sempre (così
    tutti i numeri stanno allo stesso posto), pieno solo oggi: fondo `--color-pieno`, cifre
    `--color-latte`. Lato = `max(--size-cerchio-giorno, --text-cella-line)` sia in larghezza sia in
    altezza: al 100% è 28 × 28, al 200% 52 × 52, sempre tondo. Niente padding orizzontale (era la
    causa dell'ovale 39 × 26), niente `height` sulla testa (al 200% tagliava il disco).
  - Oggi: `aria-current="date"` sulla testa.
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
`--color-carta-2`, filo a sinistra `--border-sottile` `--color-filo` (risposta 177, CA-16). Clic o
Invio riaprono **tutte e due** le colonne finché il pannello resta aperto (CA-18); chiuso il pannello
torna tutto com'era. Nessuna animazione di larghezza.

**Due pezzi, un comando** (corregge il `button` unico su due righe di #908, che al 200% spostava i
segni: la testa cresceva e il corpo partiva più in basso delle colonne dei giorni).

- **Testa** (`.griglia-settimana__striscia-testa`), nella riga delle teste, quindi sempre alta
  quanto le teste dei giorni: nome sopra, numero sotto, centrati, distanza 0, in basso con padding
  `--space-3` come le teste. Nome `--text-tag-*` 400 `--color-inchiostro-2` minuscolo (`sab`,
  `dom`); numero `--text-tag-*` 700 `--color-inchiostro` (tavola `02`: «sab / 21»). Oggi di sabato o
  domenica (non disegnato, ricavato dalle teste): numero in un disco `max(--size-avatar-s, --text-tag-line)` `--color-pieno` /
  `--color-latte`. Sotto, nella riga «Tutto il giorno», un segno 8 × 8 (`--space-2`,
  `--radius-tondo`) `--c-corsia` per impegno di tutto il giorno, centrati e affiancati a `--space-1`
  (la stellina della tavola è delle ricorrenze, B9). È un `div` `aria-hidden="true"`, senza fuoco: il
  clic fa la stessa cosa del pulsante (comodità del mouse).
- **Corpo** (`button.griglia-settimana__striscia`), nell'area che scorre, colonne 7 e 8, alto quanto
  le 24 ore: è l'unico comando, nel Tab dopo l'ultimo blocco di venerdì. Nome
  `{Sabato 12}, {n} impegni. Apri il fine settimana` (`1 impegno`; senza impegni
  `{Sabato 12}, niente in programma. Apri il fine settimana`).
- **Segni delle ore** (tavole `02`, `04`; erano 6 × 6): una barretta per impegno con orario, larga
  `--space-2` (8), centrata, `--radius-tondo`, `--c-corsia` della prima persona dell'impegno (come la
  barra del blocco). Cima e altezza **uguali a quelle del blocco** che rappresenta (stesse classi
  `da-*` e `per-*`, stessa `--h`), almeno `--space-2`. Impegni che si sovrappongono nel tempo:
  barrette affiancate a `--space-1`, al massimo 3 (28 px); oltre, il nome del pulsante dice il
  numero. Viaggi e «Liberi insieme» non hanno segno.
- **Passaggio del mouse e premuto:** fondo `--color-premuto` su testa e corpo insieme (`:has()` sulla
  griglia), solo in `@media (hover: hover)` per il passaggio.
- **Testo al 200%:** la testa cresce con la riga delle teste e i segni restano all'altezza della
  loro ora, perché stanno nell'area delle ore (test: a ogni misura del testo la cima del segno delle
  11:00 è a ±1 px dalla cima di un blocco delle 11:00 di un giorno feriale). Nome e numero al 200%
  sono 24 px in 44: `sab` ci sta, `dom` (circa 48 px) va a capo dentro la parola senza trattino
  (`overflow-wrap: anywhere`). È la regola già approvata nella #327 («una parola più larga della
  colonna si spezza senza trattino»): non serve una decisione nuova. Il numero (due cifre, circa 30
  px) non va mai a capo. Proposta a parte per tenere intero `dom` (non approvata, fuori da questa
  specifica):
  `docs/agenti/proposte/calendario-computer.md`.

### 4.5 Clic

- Clic o Invio su un blocco apribile → pannello (§7); il blocco ha l'anello `--border-fuoco`
  `--color-inchiostro` e `aria-current="true"`.
- Doppio clic su un'ora vuota → `/aggiungi?giorno=<giorno>`, solo il giorno (CA-10, domanda 4).
  Nessun trascinamento.

## 5. Corsie (lente «Nest»)

Tabella `.corsie` di A4, nuova variante `.corsie--blocchi` (tavola `05`): colonna dei nomi
`--size-colonna-nomi` (132; pallino 28 + nome `--text-corpo-*` 600), celle min 64, colonna di oggi
fondo `--color-carta-2`, righe divise da `--color-filo`.

### 5.1 Testa dei giorni delle corsie (tavola `05`)

Corregge la testa di A4 riusata in #908 («Lun» sopra, numero centrato in un pulsante): sul computer
la testa è **testo**, non un pulsante (non c'è un elenco del giorno da scegliere sotto la tabella).

- `th scope="col"`: padding `--space-8 --space-2 --space-4` (alta 80 al 100%, come la tavola), filo
  sotto `--border-sottile` `--color-filo`, fondo `--color-carta` anche nella colonna di oggi (il
  grigio comincia dalle celle), testo **a sinistra**.
- Una riga alta almeno `--size-avatar-m` (così la testa è 80 anche nelle settimane senza oggi): nome
  e numero sulla stessa linea di base, distanza `--space-2`, `flex-wrap` col testo grande. Nome
  minuscolo (`lun`), `--text-nota-*` (13/18), **600**, `--color-inchiostro-2`. Numero
  `--text-cella-*` (18/26), 700, `--color-inchiostro`, cifre tabellari, senza disco.
- Oggi: il numero sta in un disco tondo `--size-avatar-m` (32), fondo `--color-pieno`, cifre
  `--color-latte`; lato `max(--size-avatar-m, --text-cella-line)` (52 al 200%). Il nome resta a
  `--space-2` dal disco (tavola: «mer ⬤18»). `aria-current="date"` sul `th`.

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
  `--color-superficie`, `--radius-l`, `--shadow-finestra` (l'ombra della tavola), padding `--space-6`,
  largo al massimo 360, con il titolo e il testo del vuoto di A4 (`Una settimana tutta libera`,
  `--text-sottotitolo-*` 700; testo `--text-corpo-*` `--color-inchiostro-2`). **Nessun pulsante**:
  «Nuovo impegno» è nella barra in alto. Col filtro attivo: il vuoto filtrato di A4.
- **Errore dopo una lettura** (tavola `11`, CA-30): `Alert` d'errore di A4 **sopra la barra della
  vista**, `Non riusciamo ad aggiornare il calendario. Vedi gli impegni salvati alle {HH:MM}.` +
  «Riprova»; i blocchi restano leggibili e apribili. Senza rete vale lo stesso avviso.
- **Prima lettura fallita:** `PageError` con «Riprova» al posto dell'area; barra della vista visibile.
- **Testo lungo:** titoli fino a 120 caratteri vanno a capo nei blocchi singoli (il blocco cresce);
  puntini solo negli affiancati e nelle schede delle corsie, sempre col fumetto e il nome accessibile
  intero. Nomi lunghi nelle corsie e nelle teste del giorno: vanno a capo.
- **Testo al 200%:** scattano le soglie del §1 (1040, 1280 e 1440: elenco di A4, barra su due righe,
  «Chi vedo»; §1.1). L'ora non cresce col testo; i blocchi sì. Teste dei giorni e delle corsie
  crescono (dischi 52 × 52, tondi); nessuna ha `height`. Strisce e segni: §4.4. Nel pannello il
  corpo scorre, il piede resta.
- **Disattivo:** solo «Copia» e «Apri WhatsApp» mentre il messaggio si prepara o senza dati.
- **Scuro** (tavole `01`, `02`, `05`, `12` scure; le derivate non sono approvate una per una, vale
  la tavolozza): solo token; barre e segni dai `.membro-*` scuri (Tommaso `--color-membro-blu-corsia`),
  fumetto `--color-fumetto` scuro, scheletri `--color-carta-2` scuro. Disco di oggi `--color-pieno`
  scuro (verde petrolio) con `--color-latte`, come le tavole scure; nomi dei giorni
  `--color-inchiostro-2` scuro, numeri `--color-inchiostro` scuro; strisce `--color-carta-2` scuro.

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
- **Contrasti delle teste e delle strisce** (chiaro / scuro): nome `--color-inchiostro-2` su
  `--color-carta` 5,86 / 9,42, su `--color-carta-2` (striscia) 5,40 / 8,51; numero
  `--color-inchiostro` su `--color-carta` 15,76 / 15,82, su `--color-carta-2` 14,51 / 14,28; disco di
  oggi `--color-latte` su `--color-pieno` 15,76 / 4,82 (18 px 700 non è «testo grande»: serve 4,5,
  c'è). Segni `--c-corsia` su `--color-carta-2`: da 3,21 (chiaro) e da 3,57 (scuro, ardesia). Sul
  fondo del passaggio del mouse `--color-premuto`: da 3,01 in chiaro, ma al buio l'ardesia scende a
  2,76: eccezione dichiarata, solo durante il passaggio del mouse; numero e ora degli impegni restano
  nel nome del pulsante e nel pannello.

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

### 12.1 Pezzi nuovi del 22/12 (da una `richiesta-condivisa` nuova, uno per voce)

I pezzi sopra sono stati costruiti in #908 (#796). Queste correzioni toccano classi globali di
`src/app/components.css` e i token: vanno in una `shared/*`, non nella pagina.

| #   | Pezzo                                                                     | Tipo            | Cosa cambia                                                                                                                         |
| --- | ------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| R1  | `--size-cerchio-giorno`                                                   | token nuovo     | 28px, in `globals.css` e `token.css`: disco del numero nella testa della settimana                                                  |
| R2  | `.griglia-settimana__giorno`, `__nome`, `__numero`                        | classi cambiate | §4.1: `min-height` al posto di `height`, filo `--color-filo`, nome 12/16 400, numero 18/26 700 in disco tondo, oggi pieno           |
| R3  | `.griglia-settimana__striscia` e `__striscia-testa`                       | struttura nuova | §4.4: testa nella riga delle teste (`div` `aria-hidden`), corpo `button` nell'area delle ore; tolto `grid-row: 1 / span 2`          |
| R4  | `.griglia-settimana__striscia--prima`, `--seconda`                        | varianti        | colonne 7 e 8 solo dentro `.griglia-settimana--strisce` (facoltativo della revisione di #908)                                       |
| R5  | `.griglia-settimana__segno`                                               | classe cambiata | §4.4: barretta 8 × durata con `da-*` / `per-*`, minimo 8; `--col` per i sovrapposti (1–3); segno 8 × 8 nella riga «Tutto il giorno» |
| R6  | `.corsie--blocchi .corsie__giorno` (+ `__giorno-nome`, `__giorno-numero`) | variante        | §5.1: testa a sinistra, testo e non pulsante, nome 13/18 600, numero 18/26 700, disco 32 solo oggi                                  |
| R7  | Test                                                                      | test            | al 200% segno delle 11:00 allineato (±1) al blocco delle 11:00; dischi tondi (larghezza = altezza ±1) a 100% e 200%                 |

## 13. Testi e domande

Testi nuovi (gli altri sono di A4, A5 e della issue):

| Dove                        | Testo                                                           |
| --------------------------- | --------------------------------------------------------------- |
| «Chi vedo» con filtro       | `Chi vedo · {n}`                                                |
| Troppe parti affiancate     | `altri {n}`                                                     |
| Striscia (nome accessibile) | `{Giorno N}, {n} impegni. Apri il fine settimana`               |
| Striscia, un impegno        | `{Giorno N}, 1 impegno. Apri il fine settimana`                 |
| Striscia senza impegni      | `{Giorno N}, niente in programma. Apri il fine settimana`       |
| Viaggio da casa             | `{HH:MM}, uscita da casa`                                       |
| Copia non riuscita          | `Non riusciamo a copiare. Seleziona il testo e copialo a mano.` |

Decisioni del coordinatore dell'11/12 (commento su #671, modificabili da Francesco):

- **D1** A 1280 px vale la tavola `07`: «Chi vedo», non i sei volti (in una riga non entrano). CA-1
  va adeguato a questa scelta.
- **D2** A 1024 px «Manda la settimana» e «Chi porta, chi riprende» restano (risposta 189), sulla
  seconda riga della barra (§2), anche se la tavola tablet `08` non li mostra.
- **D3** Il testo della settimana vuota resta quello di A4, adattato al computer: il + è nella barra in
  alto («Nuovo impegno»).
- **D4** Il trascinamento sulla griglia (tavola `09`) resta fuori.
- **D5** Sul computer gli orari si scrivono senza spazi attorno al trattino, come nelle tavole e nei
  CA (`9:30–11:00`; `formatTimeRange` dà `9:30 – 11:00`): serve una funzione compatta in
  `src/lib/`.
