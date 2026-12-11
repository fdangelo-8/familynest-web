# A4c · Calendario sul computer (≥ 900 px) — specifica grafica

Issue #671. Designer, 11/12. Fonte di verità: le tavole approvate in
`docs/design/computer/calendario/`, `docs/design/computer/calendario-p12-16/`,
`docs/design/computer/partenza-messaggio-foto-mail-p12-16/` (06–10) e, per il tocco,
`docs/design/tablet/orizzontale-comandi-44-px/` (05–08). Questa specifica dice solo ciò che le tavole
non dicono: stati mancanti, misure in token, soglie, testi nuovi, accessibilità. Non ridisegna.

Si appoggia a: guscio F5 (#506, `506-guscio-navigazione-grafica.md`), settimana A4 (#537,
`537-calendario-settimana-grafica.md`), giorno A5 (#538, `538-calendario-giorno-grafica.md`),
dettaglio A3 (#536), aggiungi A2 (#535). Dove questa specifica tace vale quella del telefono.

## 0. Quali tavole valgono

| Cosa                                 | Tavola che vale                                           | Nota                                                                  |
| ------------------------------------ | --------------------------------------------------------- | --------------------------------------------------------------------- |
| Settimana con le ore, 1280           | `calendario-p12-16/01`                                    | barra laterale disegnata a 272: vale F5 (248)                         |
| Settimana con pannello aperto        | `calendario-p12-16/02`                                    | barra a icone disegnata a 92: vale F5 (72)                            |
| Settimana a corsie (lente Nest)      | `calendario-p12-16/03`                                    |                                                                       |
| Giorno a colonne per persona         | `calendario-p12-16/04`                                    | scuola a righe chiare (risposta 195)                                  |
| Mese                                 | `calendario-p12-16/05`, `06` (1440)                       |                                                                       |
| Settimana a 1440                     | `calendario/06`                                           |                                                                       |
| Settimana vuota, caricamento, errore | `calendario/08`, `09`, `10`                               | stati della tavola vecchia, ridisegnati con i token di oggi (§9)      |
| Regola dei titoli affiancati         | `calendario-p12-16/12`, `13`                              | fumetto scuro                                                         |
| Messaggio della settimana            | `partenza-messaggio-foto-mail-p12-16/06`–`10`             | "Compleanni e ricorrenze" resta nascosto come in A4 (B9/DB-11)        |
| Tablet, tocco                        | `tablet/orizzontale-comandi-44-px/05`–`08`                | ora 47 px, comandi 44 px, fumetto del giorno nel mese (decisione 218) |
| Altezza dell'ora                     | decisione 215: **45 px** sul computer, **47 px** al tocco | il 40 px delle tavole è un errore noto                                |

## 1. Soglie e disposizione

Le soglie sono quelle di F5 (decisione 214); il calendario non ne aggiunge. Larghezza utile del
contenuto = finestra − barra − pannello − 2 × `--space-8` (32 px).

| Finestra  | Barra                                     | Pannello chiuso: contenuto | Pannello aperto: barra a icone + pannello                    |
| --------- | ----------------------------------------- | -------------------------- | ------------------------------------------------------------ |
| 900–1279  | 72 (icone)                                | 764–1143                   | pannello `--size-pannello-stretto` (380): contenuto 384–763  |
| 1280–1439 | 248 (intera)                              | 968–1127                   | 72 + `--size-pannello` (420): contenuto 724–883 (724 a 1280) |
| ≥ 1440    | 248, contenuto max `--size-contenuto-max` | 1128 → 1200                | 72 + 420: contenuto ≥ 884                                    |

Le viste non leggono la finestra: leggono la larghezza del contenitore `contenuto` con container
query in **rem** (così il testo al 200% fa scattare da solo le forme strette). Soglie del contenitore:

| Contenitore `contenuto` | Settimana con le ore                                                    | Corsie                | Mese                                         | Barra del calendario                                             |
| ----------------------- | ----------------------------------------------------------------------- | --------------------- | -------------------------------------------- | ---------------------------------------------------------------- |
| ≥ 56rem (896)           | 7 colonne uguali                                                        | nome 132 + 7 celle    | 7 colonne, fino a 3 impegni                  | volti visibili (≥ 1440, tav. `06`)                               |
| 44–56rem (704–895)      | 7 colonne; col pannello aperto sab/dom diventano strisce da 44 (§4.4)   | come sopra            | come sopra                                   | volti chiusi in "Chi vedo" (§3.2)                                |
| 36–44rem (576–703)      | strisce sab/dom anche a pannello chiuso; blocchi in forma stretta 11/13 | nome 96, celle min 64 | fino a 2 impegni + "altri N"                 | "Manda la settimana" e "Chi porta" solo icona con `Tooltip` (§2) |
| < 36rem (576)           | **elenco** della settimana A4 (`WeekArrangement = "elenco"`)            | elenco A4             | solo pallini (come il mese del telefono, A6) | come sopra                                                       |

Mai scorrimento orizzontale della pagina, a nessuna larghezza e a nessuna dimensione del testo.
Sotto 900 px di finestra o 600 px di altezza vale la forma telefono (A4/A5/A6), non questa.

L'area del calendario riempie l'altezza della finestra sotto la barra: scorre solo la griglia (ore,
celle del mese, corsie), la testata dei giorni e la riga "tutto il giorno" restano ferme
(`position: sticky` dentro l'area che scorre).

## 2. Barra del calendario (sopra la griglia)

Riga 1 = `DesktopBar` di F5: titolo "Calendario" 26/32 700 (`--text-titolo-computer-*`, già in F5), a destra
selettore Giorno · Settimana · Mese (`SegmentedControl` esistente, `.selettore`) e
"+ Nuovo impegno" (primario).

Riga 2 (tavola `01`): ‹ › (pulsanti a icona 36 px, area 44), intervallo "16–22 novembre"
(`--text-titolo-sezione`, 700), "Oggi" (pulsante tenue, fondo `--color-carta-2`), poi a destra
"Manda la settimana" (tenue, icona `share`), "Chi porta, chi riprende" (tenue, icona `car`) e la
fila dei volti (§3).

- "Oggi" è disattivo (`aria-disabled`, testo `--color-inchiostro-3`) quando il periodo mostrato
  contiene oggi. Resta visibile: non sparisce.
- "Chi porta, chi riprende" compare solo quando la pagina Turni esiste (risposta 185); fino ad
  allora non c'è e non lascia buchi.
- "Manda la settimana" compare solo nella vista Settimana e solo se nella settimana c'è almeno un
  impegno dei figli (tavola `10`, come A4). Nelle viste Giorno e Mese non c'è.

### 2.1 Scorciatoie (via `usePageShortcuts` di F5)

←/→ periodo precedente/successivo · T oggi · 1/2/3 Giorno/Settimana/Mese · N nuovo impegno · Esc
chiude pannello, fumetto o finestra (uno alla volta, il più in alto). Nessuna scorciatoia attiva
mentre il fuoco è in un campo di testo. Le scorciatoie compaiono nel `title` mai: vanno nella
finestra "Scorciatoie" di F5 (gruppo "Calendario").

## 3. Fila dei volti, "Chi vedo"

### 3.1 Volti

È il `CalendarFilter` di A4 in forma orizzontale: avatar 28 px (area 44), senza chip "Tutti". Lista
vuota = tutti accesi. Stato acceso: avatar pieno; spento: avatar con opacità tramite
`--color-inchiostro-3` sul bordo e iniziali, fondo `--color-carta-2` (stesso trattamento di A4
"non scelto"). Primo clic con tutti accesi = vedo solo quella persona (regola `toggleChosen` di A4).
Ogni volto è un `button` con `aria-pressed` e nome accessibile "Mostra gli impegni di Sofia" /
"Nascondi gli impegni di Sofia". Dopo i volti, testo `--text-nota` `--color-inchiostro-2` con
`describeWho` di A4 solo quando il filtro non è «Tutti» (es. "Solo Sofia e Tommaso").

Legenda del mese: "🎓 scuola" (icona `graduation-cap` 16 + "scuola" `--text-nota`) a sinistra dei
volti, solo nella vista Mese.

### 3.2 "Chi vedo ↓"

Sotto 56rem di contenuto i volti diventano un solo pulsante tenue "Chi vedo" + icona `arrow-down`
(risposta 189/201). Con filtro attivo l'etichetta diventa "Chi vedo · 2" (numero delle persone
scelte). Apre un fumetto (`--size-fumetto`, `--shadow-fumetto`) con una riga per persona: avatar
28, nome, spunta a destra (`check` 20, `--color-pieno`) se scelta; righe 44 px (48 al tocco). Prima
riga "Tutti" con spunta quando la lista è vuota. Ruolo `menu` con `menuitemcheckbox`; frecce su/giù
muovono, Spazio/Invio cambia, Esc chiude e torna al pulsante. Il fumetto non si chiude a ogni scelta.

### 3.3 Lente

Lente "Nest" ↔ corsie, lente "Io" ↔ ore (risposta 174). Con la lente "Io" la fila mostra solo il
tuo volto, non cliccabile (un `span`, non un pulsante): la lente si cambia dal selettore della barra
laterale come in F5. Domanda aperta D1 (§13).

## 4. Settimana con le ore (lente Io)

### 4.1 Griglia

- Ora: `--size-ora-desktop` **45 px** (da 40, decisione 215), al tocco `--size-ora-tocco` 47 px.
- Intervallo 08:00–23:00 come A5. All'apertura la griglia scorre all'ora intera del primo impegno
  con orario della settimana (08:00 se non ce n'è o se è prima delle 8); impegni prima delle 8 o
  dopo le 23 restano visibili come in A5 (`--tagliato`, freccia verso l'alto/basso + orario).
  Settimana corrente: si apre a "adesso − 3 h", mai prima delle 8 (regola A5).
- Colonna ore 52 px; etichette 12/16 `--color-inchiostro-2`, sotto la loro linea (`--space-1` dal
  filo). Linee orarie `--border-sottile` `--color-filo`; nessuna mezz'ora disegnata.
- Testata dei giorni: nome 13 px 400 `--color-inchiostro-2` ("lun"), numero 17 px 700. Oggi:
  numero in cerchio 28 `--color-pieno`, testo `--color-latte`. Colonna di oggi senza fondo.
- Riga "tutto il giorno": alta 26 (cresce con le chip, max 3 righe poi "altri N"). Chip fondo
  `--color-carta-2`, 12 px, stella ✦ (`sparkle` 12) per le ricorrenze. Se non c'è nulla tutta la
  settimana, la riga non c'è.
- Linea "adesso": `--color-adesso` 2 px con pallino 8 solo sulla colonna di oggi (non attraversa
  le altre). Etichetta accessibile "Adesso, 15:40" (testo A4 esistente).

### 4.2 Blocco impegno — nuova variante `.blocco-orario--settimana`

Deriva da `.blocco-orario--giorno` (A5): tinta `--c-tinta`, barra sinistra `--border-evidenza`
(3 px) `--c-corsia`, raggio `--radius-s` (8), rientro 4 px (`--space-1`) da ogni linea di colonna.

| Parte   | Normale                                        | Stretta (colonna < 100 px o contenitore < 44rem) |
| ------- | ---------------------------------------------- | ------------------------------------------------ |
| Riga 1  | orario d'inizio 12/15 400 `--color-inchiostro` | 11/13                                            |
| Riga 2+ | titolo 12/15 **700**, va a capo                | 11/13, va a capo                                 |
| Padding | `--space-1` × `--space-2` (4 × 8)              | `--space-1` × `--space-1`                        |

Il blocco è alto quanto la sua durata; **se il testo ha bisogno di più spazio il blocco cresce** e
copre la cella sotto (`--sopra`, ombra `--shadow-fumetto` leggera come A5). Un impegno di 30 min
mostra solo "17:40 Nuoto" su una riga con puntini.

Impegno privato di un altro ("Occupata"): fondo `--color-membro-neutro-tinta`, barra
`--color-membro-neutro-corsia`, testo "Occupata" 400 + orario. Diverso dal telefono (A5 righe della
tinta): seguo le tavole del computer. Insieme / viaggio: modificatori A5 invariati.

### 4.3 Impegni alla stessa ora

Due (o più) metà affiancate (`.parte-N-P` di A5), ciascuna con contorno `--border-medio` (1.5 px)
`--color-allerta` (misurato sulla tavola `02`). Nessuna etichetta "Alla stessa ora" nella settimana;
resta nel dettaglio e nel nome accessibile. Titoli su una riga con puntini (regola Passo 13).

**Fumetto dell'impegno** (tavole `12`, `13`): nuova variante `Tooltip variant="impegno"`.
Fondo `--color-fumetto`, titolo `--color-latte` 13/18 700, riga 2 `--color-latte-2` 12/16
("Giovedì 19, 17:40 – 19:00 · alla stessa ora del commercialista"), raggio `--radius-s`,
padding `--space-2` × `--space-3`, larghezza max `--size-fumetto`, sotto il blocco a `--space-1`,
si ribalta sopra se non c'è posto. Compare al passaggio del mouse dopo 400 ms e **subito** al fuoco
da tastiera; sparisce all'uscita o con Esc. Solo per blocchi il cui titolo è troncato. Non è
interattivo. Al tocco non c'è: il tocco apre il dettaglio.

### 4.4 Pannello aperto: sabato e domenica in strisce

Con il pannello aperto (e in ogni caso sotto 44rem) sabato e domenica diventano strisce da
**44 px** (`--size-tocco`), fondo `--color-carta-2` (risposta 177). Nella striscia: testata con
"sab" + numero (numero solo, 15 px 700), stella ✦ se c'è una ricorrenza, e per ogni impegno un
segno 6 × 6 (raggio pieno) del colore `--c-corsia` all'altezza della sua ora. Gli altri cinque
giorni si spartiscono il resto (≈ 115 px a 1280).

La striscia è un `button` alto tutta la colonna: nome "Sabato 21, 3 impegni. Apri la colonna".
Clic o Invio la riapre a larghezza piena finché il pannello resta aperto; chiudendo il pannello
torna tutto normale. Classi nuove: `.griglia-settimana__striscia`, `__segno`.

### 4.5 Interazioni

- Clic su un impegno: apre il dettaglio nel `Panel` di F5 (§7) e il blocco prende l'anello
  `--border-fuoco` (2 px) `--color-inchiostro` (selezionato, `aria-current="true"`).
- Doppio clic su un'ora vuota: apre "Nuovo impegno" (A2) con giorno e ora già scelti. Mai solo
  questo: c'è anche il pulsante e N.
- Trascinare sulla griglia per scegliere l'ora: **non fa parte di questa issue** (le tavole lo
  citano solo nel testo dello stato vuoto). Vedi D3.
- Frecce ↑/↓ con il fuoco su un blocco: impegno precedente/successivo nel tempo; ←/→ stesso orario
  del giorno prima/dopo. Nel pannello: frecce ‹ › nella testata per l'impegno precedente/successivo.

## 5. Settimana a corsie (lente Nest)

Tabella `.corsie` di A4 con la nuova variante `.corsie--blocchi`: colonna nomi 132 px (avatar 28 +
nome 15/20 600), celle min 64 px, colonna di oggi fondo `--color-carta-2`. Ogni impegno è un blocco
con tinta e barra (come §4.2) con titolo su una riga con puntini e orario sulla seconda (12/15).
"Occupata" di un altro: righe diagonali `--color-premuto` / `--color-carta-2`
(`--size-riga-occupato`), testo "Occupata" + orario. Più di 3 impegni in una cella: 2 + "altri N"
(link 12/15 600 `--color-pieno`, apre il fumetto del giorno §6.3).

Didascalia sotto la tabella (tavola `03`): `--text-nota` `--color-inchiostro-2`, voci separate da
" · ". Ricorrenze e "liberi insieme" della settimana; se non c'è nulla la didascalia non c'è.

## 6. Giorno e Mese

### 6.1 Giorno a colonne per persona (tavola `04`)

Una colonna per persona visibile (filtro), testata avatar 28 + nome ("Tu" per te). Blocchi come
§4.2. Scuola = fascia a righe della tinta della persona e `--color-superficie` (risposta 195),
testo "Scuola" + orario 12/15 400. "Occupata" di un altro: tinta neutra piena
`--color-membro-neutro-tinta` + barra grigia. Ora 45 px, intervallo e apertura come A5.
Oltre 6 persone, o colonne sotto 112 px: si passa al Giorno 2.0 di A5 (colonna unica, `.sovrapposti--giorno`).

### 6.2 Mese (tavole `05`, `06`)

Griglia nuova `.griglia-mese--computer`: testata 28 px (lun … dom, `--text-nota` 600
`--color-inchiostro-2`), 5 o 6 righe che riempiono l'altezza (min 112 px per riga, poi scorre).

- Numero 15/20 700, in alto a sinistra; oggi in cerchio 28 `--color-pieno`.
- Icona `graduation-cap` 14 `--color-inchiostro-2` accanto al numero nei giorni di scuola di
  almeno un figlio visibile (risposta 175). Feriali senza scuola: fondo `--color-carta-2` e nota
  "niente scuola" 11/18 `--color-inchiostro-2` (solo se ci sono figli).
- Giorni fuori mese: fondo `--color-carta-2`, numero `--color-inchiostro-3`, impegni non mostrati.
- "Liberi insieme": tutta la cella `--color-insieme`.
- Ricorrenza in alto a destra "✦ Chiara" 11/18 (puntini se lunga).
- "● alla stessa ora": pallino 6 `--color-allerta` + testo 11/18.
- Impegni 11/18: "17:00 Nuoto Sofia", barra 3 px `--c-corsia` e tinta; impegni di casa barra
  `--color-membro-neutro-corsia`. Prima quelli senza orario. Fino a 3, altrimenti 2 + "altri 3".
- Clic sulla cella vuota / sul numero: apre il Giorno di quella data. Clic su un impegno: dettaglio
  nel pannello. Doppio clic su cella vuota: "Nuovo impegno" quel giorno.

### 6.3 Fumetto del giorno (decisione 218)

Al tocco su tablet, e con il mouse su "altri N": fumetto `--size-fumetto` con titolo
"Giovedì 19 novembre" 15/20 700 e righe 48 px (orario 12/15, titolo 15/20, avatar 24). Ultima riga
"Apri il giorno" (link). Esc o clic fuori chiude e il fuoco torna alla cella.

## 7. Pannello del dettaglio

`Panel` di F5 (`--size-pannello` / `--size-pannello-stretto`). Contenuto, righe e testi: A3 (#536),
qui solo la disposizione (tavole `02`, `04`). Testata: titolo dell'impegno (va a capo, max 3 righe),
X, frecce ‹ › per il precedente/successivo (nomi "Impegno precedente", "Impegno successivo"),
sottotitolo data. Piede: "Elimina" (link `--color-allerta`) a sinistra, "Modifica" (secondario) e
"Fatto" (primario) a destra. "Fatto" chiude il pannello (D2). Aprire il pannello porta la barra a
icone (F5) e la settimana alle strisce (§4.4). Il fuoco va al titolo del pannello; chiudendo torna
al blocco.

## 8. Messaggio della settimana sul computer

Sul computer è una finestra (`Sheet layout="finestra"`, `--size-finestra` 560), non la pagina
`/calendario/messaggio` del telefono (D4). Testi e struttura: tavole `07`–`10`.

- Piede: "Apri WhatsApp" secondario (icona `external-link`) a sinistra, "Copia" primario (`copy`)
  a destra (risposta 194).
- "Che cosa mettere": seconda finestra uguale, interruttori A4 (icone `backpack`, `car`,
  `circle-help`, `calendar-days`), sezione "Mai dentro", piede "Fatto". "Compleanni e ricorrenze"
  nascosto (B9/DB-11). "Fatto" torna alla prima finestra col fuoco su "Cambia".
- "Quale settimana": fumetto con 4 righe (questa, la prossima, fra due settimane, la scorsa),
  spunta sulla scelta.
- Dopo "Copia": la finestra si chiude e resta il `Toast` "Copiato. Incollalo dove vuoi." con
  azione "Apri WhatsApp", 5 s (tavola `09`), fuoco di ritorno su "Manda la settimana".
- Senza rete (tavola `10`): `Alert` offline dentro la finestra, icona `wifi-off`, testo della
  tavola. "Copia" resta attivo.
- Preparazione: il riquadro mostra 4 righe scheletro (`--color-carta-2` su `--color-superficie`),
  "Copia" disattivo finché il testo non c'è.
- Errore di preparazione: `Alert` errore con il testo A4 esistente "Non riusciamo a preparare il
  messaggio. Controlla la connessione e riprova." + "Riprova"; "Copia" disattivo.
- Copia fallita: testo nuovo per il computer "Non riusciamo a copiare. Seleziona il testo e copialo
  a mano." (il testo A4 dice "tieni premuto", che col mouse non vale) e il testo del riquadro viene
  selezionato.

## 9. Stati

- **Normale:** le tavole.
- **Caricamento (prima volta):** barra, intervallo, testata dei giorni e ore compaiono subito; al
  posto dei blocchi, scheletri `--color-carta-2` raggio `--radius-s` (2–3 per colonna, posizioni
  fisse 9:00 / 13:00 / 17:00, alti 1 ora). Nessuno spinner, nulla si sposta all'arrivo. Mese: 1
  riga scheletro per cella. Corsie: 1 per cella su 3 colonne. Nessuna pulsazione con
  `prefers-reduced-motion`. `aria-busy="true"` sull'area.
- **Cambio periodo:** la griglia vecchia resta finché arriva la nuova (al massimo 300 ms, poi gli
  scheletri). Annuncio A4 "{settimana}, {n impegni}" in `aria-live="polite"`.
- **Vuoto, settimana:** griglia intera; al centro dell'area una scheda `--color-superficie`,
  `--radius-m`, `--shadow-finestra`, larga 360: titolo "Settimana ancora vuota" 17/24 700, testo
  "Aggiungi il primo impegno, o fai doppio clic su un'ora per sceglierla." e "+ Nuovo impegno"
  (secondario). Il testo della tavola diceva "trascina": vedi D3.
- **Vuoto, filtro attivo:** scheda uguale con "Settimana libera, per {who}" (testo A4) e pulsante
  tenue "Mostra tutti".
- **Vuoto, giorno:** testo A5 esistente, centrato nell'area.
- **Vuoto, mese:** nessuna scheda, la griglia vuota parla da sola; solo l'annuncio
  "Novembre, nessun impegno".
- **Errore, prima volta:** `PageError` nell'area: "Non riusciamo a caricare questa settimana.
  Controlla la connessione e riprova." (A4) + "Riprova". Barra e testata restano. Mese e giorno:
  "…questo mese…" / "…questo giorno…".
- **Errore, dati già visti:** `Alert` errore sopra la griglia, icona `triangle-alert`: "Il
  calendario non si aggiorna. Vedi la settimana com'era alle 15:40." + "Riprova" (tavola
  `calendario/10`). La settimana resta leggibile e cliccabile.
- **Senza rete:** come sopra con `Alert` offline (`wifi-off`): "Senza rete. Vedi la settimana
  com'era alle 15:40." "+ Nuovo impegno" si comporta come deciso in A2 senza rete.
- **Testo lungo:** titoli fino a 120 caratteri vanno a capo nei blocchi singoli (il blocco cresce);
  puntini solo negli affiancati, nelle corsie e nel mese, sempre con fumetto e nome accessibile
  intero. Nomi lunghi: nei volti solo l'avatar, in "Chi vedo" il nome va a capo. Ricorrenze lunghe
  nel mese: puntini.
- **Testo al 200%:** i rem fanno scattare le soglie del §1: a 1280 con testo al 200% il contenitore
  vale circa 30rem, quindi elenco della settimana A4 e mese a pallini. L'ora non cresce con il
  testo (resta 45 px); il blocco sì. Pannello: il contenuto scorre, il piede resta.
- **Disattivo:** "Oggi" sul periodo corrente; "Copia" mentre il messaggio si prepara. Nient'altro:
  le azioni non permesse (impegni di altri in sola lettura) non si mostrano (A3).
- **Tema scuro:** solo token: barre e tinte dai `.membro-*` scuri (Tommaso #4E7BE2 è già nel
  token), scheletri `--color-carta-2` scuro, fumetto `--color-fumetto` scuro (#2F4448).

## 10. Movimento

Solo `--durata-*` esistenti. Apertura pannello: già in F5 (la griglia si restringe senza animare
le colonne). Strisce sab/dom: nessuna animazione di larghezza, cambio istantaneo. Fumetti: comparsa
in opacità `--durata-rapida`. Cambio periodo: nessuno scorrimento laterale. Con
`prefers-reduced-motion` tutto istantaneo.

## 11. Accessibilità

- **Ordine del fuoco**: barra laterale → barra del calendario (‹ › intervallo, Oggi, Manda la
  settimana, Chi porta, volti / Chi vedo, selettore, Nuovo impegno) → griglia → pannello (quando
  aperto, il fuoco ci entra; non è intrappolato, F5). Nella griglia un solo punto di tabulazione
  (roving tabindex): Tab entra sul primo impegno visibile, le frecce si muovono (§4.5), Tab esce.
- **Aree di tocco**: ogni comando ≥ 44 × 44 (decisione 217). Avatar 28 e ‹ › 36 crescono con area
  invisibile; blocchi da 30 min alti 22 px: area di clic estesa a 44 verso il basso solo se non
  copre un altro blocco, altrimenti resta (al tocco l'ora è 47 e il blocco da 1 h è 44). Strisce 44.
  Test con `elementFromPoint`.
- **Nomi**: blocchi come A5 ("Nuoto, Sofia, mercoledì 18, 17:00 – 18:00, alla stessa ora di …").
  "Occupata": "Laura è occupata, mercoledì 18, 21:00 – 22:30". Celle del mese: "Giovedì 19
  novembre, 3 impegni, scuola". Fumetto dell'impegno collegato con `aria-describedby`.
- **Contrasti** (chiaro / scuro, tutti già verificati in A4/A5 salvo dove indicato):
  testo `--color-inchiostro` su tinte membro ≥ 7:1; `--color-inchiostro-2` su `--color-carta-2`
  ≥ 4.5:1; `--color-latte` su `--color-pieno` ≥ 4.5:1; `--color-latte` / `--color-latte-2` su
  `--color-fumetto` ≥ 7:1 / ≥ 4.5:1 (da verificare in scuro, D5); contorno `--color-allerta` su
  tinte ≥ 3:1 (componente grafico); segni delle strisce `--c-corsia` su `--color-carta-2` ≥ 3:1
  (Mi giallo da verificare, D5). Righe "Occupata" non portano testo sotto la soglia: il testo sta
  su una pastiglia `--color-superficie`.
- Il colore non è mai l'unico segnale: stessa ora = contorno **e** voce nel nome; scuola = icona
  con nome "scuola"; oggi = cerchio **e** `aria-current="date"`.

## 12. Pezzi nuovi (`richiesta-condivisa`)

| Pezzo                                                          | Tipo           | Valore / descrizione                                                 |
| -------------------------------------------------------------- | -------------- | -------------------------------------------------------------------- |
| `--size-ora-desktop`                                           | token cambiato | 40px → **45px** (decisione 215); `.griglia-settimana` vecchia lo usa |
| `--size-ora-tocco`                                             | token nuovo    | 47px (`[data-gesto="tocco"]`)                                        |
| `--text-impegno-size/line`                                     | token nuovo    | 0.75rem / 0.9375rem (12/15)                                          |
| `--text-impegno-stretto-size/line`                             | token nuovo    | 0.6875rem / 0.8125rem (11/13)                                        |
| `--text-impegno-mese-size/line`                                | token nuovo    | 0.6875rem / 1.125rem (11/18)                                         |
| `--size-colonna-ore`                                           | token nuovo    | 52px                                                                 |
| `--size-colonna-nomi`                                          | token nuovo    | 132px (corsie)                                                       |
| `.blocco-orario--settimana`                                    | variante       | §4.2                                                                 |
| `Tooltip variant="impegno"`                                    | variante       | §4.3, fumetto scuro a due righe                                      |
| `.griglia-settimana__striscia`, `__segno`                      | classi nuove   | §4.4                                                                 |
| `.corsie--blocchi`                                             | variante       | §5                                                                   |
| `.griglia-mese--computer`                                      | variante       | §6.2                                                                 |
| Fumetto del giorno, fumetto "Chi vedo"                         | componente     | un solo `Popover` con righe 44/48 (se F5 non ne ha già uno)          |
| Icone `graduation-cap`, `share`, `external-link`, `arrow-down` | sprite         | da aggiungere                                                        |

Le definizioni stanno nella skill `design-system`, `riferimento/componenti.md`, sezione
"Calendario · computer (A4c, #671)".

## 13. Testi nuovi

| Dove                        | Testo                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| Settimana vuota             | "Settimana ancora vuota" / "Aggiungi il primo impegno, o fai doppio clic su un'ora per sceglierla." |
| Filtro vuoto, azione        | "Mostra tutti"                                                                                      |
| Mese, feriale senza scuola  | "niente scuola"                                                                                     |
| Mese, più impegni           | "altri {n}"                                                                                         |
| Fumetto del giorno          | "Apri il giorno"                                                                                    |
| Chi vedo                    | "Chi vedo", "Chi vedo · {n}", "Tutti"                                                               |
| Volti (nome accessibile)    | "Mostra gli impegni di {nome}" / "Nascondi gli impegni di {nome}"                                   |
| Striscia (nome accessibile) | "{Giorno} {n}, {k} impegni. Apri la colonna"                                                        |
| Pannello                    | "Impegno precedente", "Impegno successivo"                                                          |
| Errore mese / giorno        | "Non riusciamo a caricare questo mese. Controlla la connessione e riprova." / "…questo giorno…"     |
| Senza rete                  | "Senza rete. Vedi la settimana com'era alle {ora}."                                                 |
| Copia fallita (computer)    | "Non riusciamo a copiare. Seleziona il testo e copialo a mano."                                     |
| Quale settimana             | "Questa settimana", "La prossima", "Fra due settimane", "La scorsa"                                 |
| Annuncio mese vuoto         | "{Mese}, nessun impegno"                                                                            |
| Scorciatoie (gruppo F5)     | "Periodo prima / dopo", "Oggi", "Giorno, Settimana, Mese", "Nuovo impegno"                          |

## 14. Domande aperte

- **D1** Lente "Io": il volto singolo deve essere un comando (es. passare alla lente Nest)? Proposta:
  no, solo informativo.
- **D2** "Fatto" nel pannello chiude e basta? (A3 non lo definisce per il computer.)
- **D3** Lo stato vuoto della tavola dice "trascina sulla griglia": il trascinamento non è
  specificato da nessuna issue. Ho scritto "fai doppio clic su un'ora". Se Francesco vuole il
  trascinamento serve una issue a parte.
- **D4** `/calendario/messaggio` aperta da link a ≥ 900 px: apre il calendario con la finestra
  aperta (proposta) o resta pagina?
- **D5** Contrasti in tema scuro di `--color-latte-2` su `--color-fumetto` scuro e del segno giallo
  di Miele sulle strisce: il tester visivo li misura; se sotto soglia, il segno prende un bordo
  `--color-inchiostro-3`.
- **D6** I segni della scuola dipendono dai dati DB-10 (#520): l'analista conferma che bastano.
- **D7** Trattino degli orari: le tavole scrivono "17:40–19:00" senza spazi; si tiene
  `formatTimeRange` condiviso (con spazi) come A4/A5.
