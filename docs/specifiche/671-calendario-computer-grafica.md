# A4c · Calendario sul computer (≥ 900 px) — specifica grafica

Issue #671. Designer, 11/12, rivista dopo la revisione della PR #782; completata il 22/12 con le note
del 20/12 dai test della PR #908 (teste dei giorni e delle corsie misurate sulle tavole, strisce e
segni col testo grande, larghezze 1040 / 1280 / 1440, zoom, scuro: §1.1, §4.1, §4.4, §5.1, §9, §11,
§12). §4.1 e §5.1 sostituiscono CA-35 e CA-36 (le tavole dicono altro); CA-37 e CA-38 sono in §4.4.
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

Esempi: 1280 col pannello (724 = 45,25rem) → griglia con strisce, come in `02`; 1024 col pannello (508)
→ elenco di A4; 1280 col testo al 200% (968 px = 30,25rem) → elenco di A4. La soglia di 52rem tiene ogni
colonna dei giorni a ≥ 111 px, così due impegni affiancati sono larghi ≥ 44 ciascuno (§11). Il giorno
non passa mai alla colonna unica di A5 («sempre a colonne»).

### 1.1 Le tre larghezze, il testo grande e lo zoom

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

**Testo grande** (`font-size` del documento ingrandito; la finestra resta quella). L'area del
contenuto è larga al massimo `--size-contenuto-max` (1200 con i margini, F5 §1), quindi il contenuto
non supera mai 1136 px. La griglia (≥ 40rem) c'è solo fino a 1136 / 40 = 28,4 px di testo, cioè
**circa il 177%** (176% a 1440, dove il contenuto è 1128). Oltre, a qualsiasi finestra, settimana e
corsie sono l'elenco di A4.

| Testo        | 1040 (904)       | 1280 (968)                                 | 1440 (1128)                                      | Finestra ≥ 1448 (1136)     |
| ------------ | ---------------- | ------------------------------------------ | ------------------------------------------------ | -------------------------- |
| 150% (24 px) | 37,7rem: elenco  | 40,3rem: 5 × 166 + strisce, corsie 7 × 119 | 47rem: 5 × 198 + strisce (CA-37), corsie 7 × 142 | 47,3rem: come 1440         |
| 175% (28 px) | 32,3rem: elenco  | 34,6rem: elenco                            | 40,3rem: 5 × 198 + strisce                       | 40,6rem: 5 × 199 + strisce |
| 200% (32 px) | 28,25rem: elenco | 30,25rem: elenco (CA-40)                   | 35,25rem: elenco                                 | 35,5rem: elenco            |

Col pannello aperto e il testo al 150% o più c'è sempre l'elenco (1440: 884 / 24 = 36,8rem). La
barra della vista sta su due righe e i volti diventano «Chi vedo» in tutte le celle (servono 60rem e
70rem). Il giorno a colonne c'è sempre: colonne di almeno 6rem (144 px al 150%, 192 al 200%) e, se
non entrano, l'area del giorno scorre dentro di sé.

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

A 1280 la riga con sei volti (≈ 1090 px) non entra in 968: vale la tavola `07` (decisione D1
dell'11/12, §13; CA-1 è già adeguato).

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
- **Testa del giorno** (misurata sulle tavole `01`, `02`, `04`). **Sostituisce CA-35** (nome 13 px,
  numero 15 px): le tavole dicono nome 12 px 400 e numero 18 px 700. Sostituisce anche il «13 px /
  corpo 700» di prima e il 22 px 400 della galleria. Testo nuovo di CA-35 al §13. Alta almeno `--size-riga-alta` (64, filo compreso), filo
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
    altezza: al 100% è 28 × 28, al 150% 39 × 39, al 175% 45,5 × 45,5, sempre tondo. Niente padding
    orizzontale (era la causa dell'ovale 39 × 26), niente `height` sulla testa (col testo grande
    tagliava il disco).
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
- **Affiancati** (`list_event_overlaps`): metà colonna ciascuno (`.parte-N-P` di A5); in ogni parte
  la sola ora d'inizio e il titolo su una riga con i puntini (CA-7).
- **Alla stessa ora** (#1190, variante `.blocco-orario--stessa-ora`): il filo rosso sta **su ogni
  blocco in conflitto**, uno per uno; non c'è un contorno attorno al gruppo. È in conflitto un blocco
  i cui orari reali si sovrappongono a quelli di un altro della stessa colonna (stessa persona), chi
  si tocca soltanto no, mai «Tutto il giorno». Vale per impegni, blocchetti dei viaggi e
  `Occupato` (nelle corsie `.corsie__scheda--stessa-ora`). Ombra interna `--border-medio`
  `--color-allerta`, raggio del blocco, con la barra della persona dentro il filo: misure e
  posizione non cambiano, l'anello del fuoco resta. `Occupato` in conflitto aggiunge al testo
  nascosto `, alla stessa ora di un altro impegno`; le schede apribili in conflitto aggiungono al
  nome `, alla stessa ora di «{altro}»`. L'altro deve essere in conflitto anche per il database
  (#1194: chi ha solo scritto un impegno senza persone non conta).
- **Blocco che, cresciuto a 44, toccherebbe il successivo** della stessa colonna: i due si mettono a
  metà colonna come gli affiancati, **senza** filo rosso (non sono alla stessa ora).
- Più parti di quante ne stiano a 44 di larghezza: si vedono le prime e l'ultima parte diventa
  `altri {n}` (link 600 `--text-tag-*`, area 44 × 44) che apre `/calendario/giorno?giorno=`. Se
  nasconde almeno un blocco in conflitto (#1200) ha il filo rosso
  (`.blocco-orario__altri--stessa-ora`) e il nome `altri {n}, alla stessa ora`.
- Viaggi: blocchetti `Porti` / `Riprendi` di A5 regola 4 all'ora `ride_at`, alti almeno 44.
- «Liberi insieme»: blocco di A5 (`dalle HH:MM` / `Liberi insieme`), alto almeno 44 (nota del
  tablet), non apribile.
- Con la lente «Io» non ci sono privati degli altri (CA-5).

### 4.3 Fumetto dell'impegno — `Tooltip variant="impegno"`

Per i titoli tagliati (affiancati qui, schede nelle corsie §5). Fondo `--color-fumetto`, titolo
`--color-latte` 700 `--text-nota-*`, seconda riga `--color-latte-2` `--text-tag-*`, raggio
`--radius-s`, padding `--space-2` × `--space-3`, larghezza max `--size-fumetto`; sotto il blocco a
`--space-1`, sopra se sotto non c'è posto. Testo (CA-8): titolo, poi
`{Giorno N}, HH:MM–HH:MM · alla stessa ora di «{altro titolo}»`, uguale in settimana, giorno e
corsie (#1200; se l'altro è un privato, `«Occupato»`). Compare al passaggio del mouse e **subito** al
fuoco; Esc lo toglie e il fuoco resta; non riceve il fuoco; collegato con `aria-describedby`. Al tocco
non c'è: il tocco apre il pannello. Con il fumetto visibile il primo Esc toglie solo il fumetto; il
pannello si chiude con un secondo Esc.

- **`Occupato` affiancato** (#1200): ha il fumetto al passaggio del mouse (non al fuoco, non riceve
  il fuoco): titolo `Occupato`, seconda riga `{Giorno N}, HH:MM–HH:MM`; in conflitto
  `{Giorno N}, HH:MM–HH:MM · alla stessa ora di un altro impegno`.
- **Quando si apre l'impegno** (clic, Invio) il fumetto si chiude. Ricompare con un nuovo passaggio
  del mouse o un nuovo fuoco da tastiera, anche quello che torna o resta sul blocco quando il
  pannello si chiude con Esc.
- **Se la disposizione cambia** (pannello, misura della finestra) il fumetto segue l'elemento; se
  l'elemento esce dalla finestra si chiude. Non va sopra il pannello.

### 4.4 Sabato e domenica a strisce

Col pannello aperto (e sotto 52rem) sabato e domenica sono strisce larghe `--size-tocco` (44), fondo
`--color-carta-2`, filo a sinistra `--border-sottile` `--color-filo` (risposta 177, CA-16). Clic o
Invio riaprono **tutte e due** le colonne finché il pannello resta aperto (CA-18); chiuso il pannello
torna tutto com'era. Strisce a pannello chiuso (contenuto 40–52rem, per esempio testo al 150%): il
clic riapre il fine settimana fino al cambio di settimana. Nessuna animazione di larghezza.

**Due pezzi, un comando** (corregge il `button` unico su due righe di #908, che col testo grande
spostava i segni: la testa cresceva e il corpo partiva più in basso delle colonne dei giorni).

- **Testa** (`.griglia-settimana__striscia-testa`), nella riga delle teste, quindi sempre alta
  quanto le teste dei giorni: nome sopra, numero sotto, centrati, distanza 0, in basso con padding
  `--space-3` come le teste. Nome `--text-tag-*` 400 `--color-inchiostro-2` minuscolo (`sab`,
  `dom`); numero `--text-tag-*` 700 `--color-inchiostro-2`, dello stesso colore del nome come nella
  tavola `02` («sab / 21», più chiaro dei numeri dei giorni feriali). Oggi di sabato o domenica (non
  disegnato, ricavato dalle teste; pezzo R3): numero in un disco tondo di lato
  `max(--size-avatar-s, --text-tag-line)` (24 al 100%), fondo `--color-pieno`, cifre `--color-latte`. Sotto, nella riga «Tutto il giorno», un segno 8 × 8 (`--space-2`,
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
- **Passaggio del mouse e premuto:** fondo `--color-carta` su testa e corpo insieme, in chiaro e al
  buio (la striscia «si riapre» come un giorno normale; da `--color-carta-2` è un salto di 1,09:1 in
  chiaro e 1,11:1 al buio, come gli altri passaggi del mouse). **Non** `--color-premuto`: al buio
  l'ardesia ci scende a 2,76:1. Su `--color-carta` i segni restano ≥ 3:1 in tutti e due i temi
  (§11). Regola: `.griglia-settimana:has(.griglia-settimana__striscia--prima:hover)` accende
  anche la testa di sabato, e viceversa (stesso per `--seconda` e per `:active`); il passaggio solo in
  `@media (hover: hover)`, transizione `background-color` in `--durata-rapida`.
- **Testo grande (CA-37, CA-38).** Le strisce si vedono col testo fino a circa il 177% (§1.1). La
  testa della striscia sta nella riga delle teste, quindi è alta quanto le teste dei giorni anche
  quando cresce (al 175%: nome e numero 21 px su due righe di 28, 56 + 12 = 68 px, la riga delle
  teste diventa 68). I segni stanno nell'area delle ore e non si spostano: il bordo alto del segno
  di un impegno delle 11:00 è all'altezza della riga delle 11:00 della colonna di venerdì (±1 px),
  a ogni misura del testo (la stessa misura di CA-37; i segni non hanno rientro in alto).
- **Nome e numero nei 44 px (CA-38),** misurati con Figtree: `dom` 400 è largo 2,02 em, cioè 24 px al
  100%, 36 al 150%, 42,4 al 175% e 43 al 177,5% (il massimo raggiungibile); `sab` 33 al 175%; il
  numero 700 a due cifre al massimo 29. Quindi **nei casi che si verificano nulla va a capo**. Resta
  `overflow-wrap: anywhere` come rete (per esempio con un carattere di sistema più largo): in quel
  caso vale la regola #327, la parola si spezza senza trattino.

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
**Sostituisce CA-36** («stessa forma e stesse misure di CA-35», cioè disco da 28 su ogni numero): la
tavola `05` ha nome 13 px 600, numero 18 px 700 senza disco e il disco da 32 solo oggi. Testo nuovo
di CA-36 al §13.

- `th scope="col"`: padding `--space-8 --space-2 --space-4` (alta 80 al 100%, come la tavola), filo
  sotto `--border-sottile` `--color-filo`, fondo `--color-carta` anche nella colonna di oggi (il
  grigio comincia dalle celle), testo **a sinistra**.
- Una riga alta almeno `--size-avatar-m` (così la testa è 80 anche nelle settimane senza oggi): nome
  e numero sulla stessa linea di base, distanza `--space-2`, `flex-wrap` col testo grande. Nome
  minuscolo (`lun`), `--text-nota-*` (13/18), **600**, `--color-inchiostro-2`. Numero
  `--text-cella-*` (18/26), 700, `--color-inchiostro`, cifre tabellari, senza disco.
- Oggi: il numero sta in un disco tondo `--size-avatar-m` (32), fondo `--color-pieno`, cifre
  `--color-latte`; lato `max(--size-avatar-m, --text-cella-line)` (39 al 150%, 45,5 al 175%). Il
  nome resta a `--space-2` dal disco (tavola: «mer ⬤18»). `aria-current="date"` sul `th`.

### 5.2 Celle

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

- **Scuola** (risposta 195): fascia a righe della tinta della persona e `--color-carta`, testo
  `Scuola` + intervallo `--text-impegno-*` (intervallo `--color-inchiostro-2`, `Scuola`
  `--color-inchiostro`).
- **`Occupato`** di un altro: tinta neutra piena `--color-membro-neutro-tinta` con barra
  `--color-membro-neutro-corsia` (tavola `12`), testo `Occupato` 400 `--color-inchiostro-2` +
  intervallo, non apribile. Affiancato (#1200): la sola ora d'inizio, poi `Occupato` su una riga con
  i puntini, e il fumetto del §4.3.

Privati grigi in tutte e due le viste (non a righe della tinta come A5 sul telefono): fonti tavola
`12` (Passo 15), tavola `05` e decisione del 25/11 «neutro».

## 7. Pannello del dettaglio

`Panel` di F5 (§7 di 506). Testata: `h2` titolo dell'impegno (va a capo, 700 · 18/24), «Chiudi»;
sotto il giorno (`Oggi, mercoledì 9 giugno`, `.pannello__sottotitolo`: 400 `--text-sottotitolo-*`,
17/25, `--color-inchiostro-2`), che comincia `--space-2` (8) sotto la testata (#1081). La testata non
ha filo sotto, «Chiudi» è `.btn-icona--nudo` e il rientro è `--space-6` (24). Corpo: righe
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
- **Testo grande:** scattano le soglie del §1 (tabella del §1.1). Al 150% la griglia e le corsie ci
  sono a 1280 e 1440, con le strisce a pannello chiuso; al 175% solo da 1440; al 200% mai (CA-40,
  elenco di A4). La barra della vista è su due righe con «Chi vedo». L'ora non cresce col testo; i
  blocchi sì. Teste dei giorni e delle corsie crescono (dischi 39 al 150%, 45,5 al 175%, tondi);
  nessuna ha `height`. Strisce e segni: §4.4. Nel pannello il corpo scorre, il piede resta.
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
«{altro}»` quando serve); `altri {n}`, con un conflitto dentro `altri {n}, alla stessa ora`;
  `Occupato` letto come testo, `{Nome} è occupato, {Giorno N},
HH:MM–HH:MM`; strisce §4.4; oggi `aria-current="date"`.
- **Contrasti:** testo `--color-inchiostro` su tinte ≥ 7:1; `--color-inchiostro-2` su
  `--color-premuto` (5,1:1), `--color-carta-2` (5,40:1) e `--color-membro-neutro-tinta` (5,1:1);
  `--color-latte` su `--color-pieno` e su `--color-fumetto` ≥ 4,5:1; filo `--color-allerta` e
  segni `--c-corsia` ≥ 3:1 (decisione del 25/11). Il colore non è mai l'unico segno: stessa ora =
  filo + nome accessibile.
- **Contrasti delle teste e delle strisce** (chiaro / scuro): nome `--color-inchiostro-2` su
  `--color-carta` 5,86 / 9,42; numero `--color-inchiostro` su `--color-carta` 15,76 / 15,82; nella
  striscia nome e numero `--color-inchiostro-2` su `--color-carta-2` 5,40 / 8,51 e, al passaggio del
  mouse, su `--color-carta` 5,86 / 9,42; disco di oggi `--color-latte` su `--color-pieno` 15,76 /
  4,82 (18 px 700 non è «testo grande»: serve 4,5, c'è). Segni `--c-corsia` a riposo su
  `--color-carta-2`: da 3,21 (chiaro, sabbia) e da 3,57 (scuro, ardesia); al passaggio del mouse e
  premuto su `--color-carta`: da 3,49 e da 3,96. **Nessuna eccezione** (con `--color-premuto`
  l'ardesia al buio sarebbe scesa a 2,76: per questo il passaggio usa `--color-carta`, §4.4).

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
| R3  | `.griglia-settimana__striscia` e `__striscia-testa`                       | struttura nuova | §4.4: testa (`div` `aria-hidden`) tra le teste, `button` tra le ore; numero `--color-inchiostro-2`; disco 24 di oggi sab/dom        |
| R4  | `.griglia-settimana__striscia--prima`, `--seconda`                        | varianti        | colonne 7 e 8 solo dentro `.griglia-settimana--strisce` (facoltativo della revisione di #908)                                       |
| R5  | `.griglia-settimana__segno`                                               | classe cambiata | §4.4: barretta 8 × durata con `da-*` / `per-*`, minimo 8; `--col` per i sovrapposti (1–3); segno 8 × 8 nella riga «Tutto il giorno» |
| R6  | `.corsie--blocchi .corsie__giorno` (+ `__giorno-nome`, `__giorno-numero`) | variante        | §5.1: testa a sinistra, testo e non pulsante, nome 13/18 600, numero 18/26 700, disco 32 solo oggi                                  |
| R7  | Test                                                                      | test            | al 100%, 150% (CA-37, CA-38) e 175% a 1440: bordo alto del segno delle 11:00 a ±1 dalla riga delle 11:00 di venerdì; dischi tondi   |
| R8  | `scrollbar-gutter: stable`                                                | regola          | sulla riga delle teste e sull'area delle ore di `.griglia-settimana` (§4.1), così le colonne restano allineate con la barra         |
| R9  | Passaggio del mouse e premuto della striscia                              | regola          | §4.4: fondo `--color-carta` (non `--color-premuto`), con `:has()` sulla griglia che accende testa e corpo insieme                   |
| R10 | Galleria `/design-system?calendario-computer=1`                           | esempio         | rifatto come la pagina: teste nuove, striscia in due pezzi, segni a barretta, minuscole; riferimenti visivi rigenerati              |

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

Testi della #1200:

- Nome di «altri N» con un conflitto dentro: `altri {n}, alla stessa ora`.
- Fumetto di un `Occupato` affiancato in conflitto:
  `{Giorno N}, HH:MM–HH:MM · alla stessa ora di un altro impegno`.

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

Testo nuovo di CA-35 e CA-36 (le misure del 22/12 vengono dalle tavole `01`, `02` e `05`; il
coordinatore li riporta nella issue):

- **CA-35:** Data la griglia con le ore («Io»), allora ogni testa dei giorni ha sulla stessa riga il
  nome breve in minuscolo (`mer`, 12 px, peso 400, colore `--color-inchiostro-2`) e il numero (18 px,
  peso 700). Ogni numero sta al centro di un disco tondo largo e alto 28 px (±1), pieno solo oggi
  (`9`, fondo `--color-pieno`, cifre `--color-latte`). La testa è alta almeno 64 px e quella di oggi
  ha `aria-current="date"`. Con il testo al 150% (dati di CA-37) il disco di oggi è largo e alto 39
  px (±1), con larghezza uguale all'altezza, e nessuna parte è tagliata.
- **CA-36:** Date le corsie, allora ogni testa di colonna è testo e non un pulsante: nome breve in
  minuscolo (`mer`, 13 px, peso 600) e numero (18 px, peso 700) sulla stessa riga, allineati a
  sinistra della cella come nella tavola `05` (`mer 9`); il numero non è centrato sotto il nome. Solo
  il numero di oggi sta in un disco tondo pieno largo e alto 32 px (±1); la testa è alta 80 px (±1),
  quella di oggi ha `aria-current="date"` e ha fondo bianco (il grigio della colonna di oggi comincia
  dalle celle).
