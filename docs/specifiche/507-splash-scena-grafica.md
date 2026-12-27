# F6 · Splash, riapertura e scena di Oggi · specifica grafica (#507)

Designer, 09/12/2026. Fondamenta `shared/*`: splash, scena, scheletro di Oggi, riga «rete lenta». Va letta con la issue #507 (CA-1…CA-28, F6-1…F6-6) e con l'allegato dell'analista `docs/specifiche/507-splash-scena.md`. Qui c'è solo quello che lì non c'è: aspetto, misure, colori delle scene, movimento in dettaglio, accessibilità. Nomi, regole di decisione, chiavi locali e selettori sono quelli del requisito.

**Fonti, in ordine:** decisioni di Francesco (`docs/mockup/DECISIONI.md`; `decisioni-fable.md` 155, 156, 170; `docs/design/passi-12-16/decisioni.md` 198, 204, 211 e «Respiro dello splash lungo»); tempi del canvas in `docs/design/computer/splash.md`; fotogrammi `telefono/splash-p9/sp1-01`–`sp1-10`, `telefono/splash-scuro-p12-16/01`–`09`, `tablet/verticale/05`; scene `oggi/og1-05`, `og1-06`, `sf1-02`, `sf1-03`, `oggi-p12-16/05`, `tablet/verticale/06`, con i colori di `docs/design/tavolozza.md` §4; scheletro e rete `oggi/og1-12`, `ritocchi-p6/rt1-20`–`rt1-24`; scuro `docs/specifiche/634-tema-scuro.md` §6.

**Già deciso altrove:** disposizione di Oggi, cima, comandi sulla scena, testi e stati della pagina sono in `docs/specifiche/534-oggi-grafica.md`. F6 costruisce i pezzi che quella pagina usa.

**Default 9 (domanda 166 non confermata):** nessun cambio di scala. Marchio e pagina cambiano solo di opacità: le animazioni `sp9mk` e `sp9in` del canvas perdono lo `scale` (CA-17). Lo sblocco con Face ID è fuori da F6 (default 3).

---

## 1. Quando c'è lo splash

Vale la tabella del requisito (allegato §1, §4; CA-1…CA-13). Dal lato grafico:

- Solo nell'app installata. Nella scheda del browser non c'è mai: la pagina si apre con il suo scheletro (`computer/web-da-telefono/note.md`).
- **App installata con la forma del computer** (da 900 px e alta almeno 600, D8): il canvas dice «lo splash è solo dell'app sul telefono: sul computer la pagina si apre così» (`computer/oggi/note.md`, `06`), il tablet ha lo splash (`tablet/verticale/05`), il requisito non mette condizioni sulla forma (`isInstalledApp()` a ogni larghezza). È la domanda **D-F6-5** (§9). **Default, quello del canvas:** niente splash con la forma del computer, anche nell'app installata; la forma si legge al primo caricamento, e girare o allargare la finestra durante lo splash non lo interrompe. Per l'analista: una riga nella tabella dell'allegato §1, tra la 3 e la 4 («forma del computer → niente splash»), e un CA (app installata a 1280 × 800 → nessuno splash).
- Copre la pagina su cui l'app si apre (Oggi, accesso, onboarding, invito) e svanisce sopra di essa. L'indirizzo non cambia.
- **Primo fotogramma (CA-13):** lo splash è già sullo schermo al primo disegno, grazie allo script del documento comune. Non si vede mai un lampo della pagina prima dello splash. Se nessuno script gira, non c'è splash.
- Non aspetta i dati e non dura di più se i dati non arrivano (CA-19).

## 2. Il fotogramma

Fondo `--color-notte` (#0B2A31 nei due temi) su tutto lo schermo, zona sicura compresa. Gruppo centrato in verticale e in orizzontale, testo centrato.

| Parte                                 | Misure                                                                                                                                                                                               | Colore                                                                     |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Segno (5A, da `Brand mark="pila"`)    | larghezza `--size-splash-segno` (52), altezza in proporzione al viewBox del segno (`15.5 14.5 65 67`), tratto come nella barra laterale                                                              | tetto `--color-logo-a-notte`, secondo tratto `--color-logo-b-notte` (F6-5) |
| Nome (scritta di `Brand`)             | `--space-8` sotto il segno; «family» 400, «nest» 700; `--text-splash-nome-*` (26/32, −0,5 px)                                                                                                        | `--color-latte`                                                            |
| Frase (solo nella lunga)              | `--space-6` sotto il nome; 700 `--text-splash-frase-*` (22/29, −0,3 px); due righe fisse «La casa,» / «in un posto solo.», in due blocchi (non con `<br>`); con il testo grande vanno a capo da sole | `--color-latte`                                                            |
| Versione (solo dopo un aggiornamento) | fuori dal gruppo, in basso: `padding-block-end: calc(var(--space-12) + env(safe-area-inset-bottom))`; 400 `--text-corpo-*`                                                                           | `--color-latte-2`                                                          |

Nella breve ci sono solo segno e nome (`sp1-02`), centrati allo stesso modo. Niente rotella, niente nome della persona, nessun dato (CA-20). Tablet in verticale (`tablet/verticale/05`): stesse misure, centrato.

Misure prese dalle PNG a 390 px. Segno da 329,5 a 382, nome 26 px, frase da 474,5 a 523, versione alla riga 778–790 su 844. Tra segno e nome ci sono 29–30 px: si usa `--space-8`, con 3 px di tolleranza.

**Correzione dopo il test visivo (23/12/2026, valgono queste righe sopra la tabella):** tra segno e nome `calc(var(--space-8) - var(--space-1))` (28: su `sp1-10` si vedono 33,5 px di vuoto); riga della versione `--text-nota-*` (13/18).

## 3. Il movimento

La fine la decide il timer del requisito (CA-3, CA-4). Nel CSS ogni strato ha **una sola animazione lunga quanto lo splash** (`--durata-splash-breve`, `--durata-splash-lungo`, le due ridotte), con i tempi messi come percentuali dei keyframe. Così non servono ritardi scritti a mano. Le curve del canvas (`splash.md`) diverse da `--curva` stanno dentro i keyframe di `.splash`, come le percentuali.

### Breve · 1400 ms

| ms          | %           | Che cosa                                                                            |
| ----------- | ----------- | ----------------------------------------------------------------------------------- |
| 100 – 600   | 7,1 – 42,9  | il tetto si disegna (`stroke-dashoffset` 101 → 0, tracciato con `pathLength="101"`) |
| 300 – 600   | 21,4 – 42,9 | il secondo tratto si disegna                                                        |
| 450 – 700   | 32,1 – 50   | il nome compare (opacità 0 → 1)                                                     |
| 800 – 1020  | 57,1 – 72,9 | segno e nome sfumano (opacità 1 → 0, senza scala)                                   |
| 860 – 1140  | 61,4 – 81,4 | il fondo passa `--color-notte` → `--color-cielo-mezzo` (a metà) → `--color-cielo`   |
| 1100 – 1400 | 78,6 – 100  | il velo (lo splash intero, ormai solo colore) svanisce; sotto, la pagina è ferma    |

### Lunga · 2900 ms

| ms          | %           | Che cosa                                                                          |
| ----------- | ----------- | --------------------------------------------------------------------------------- |
| 100 – 900   | 3,4 – 31    | il tetto si disegna                                                               |
| 400 – 900   | 13,8 – 31   | il secondo tratto si disegna                                                      |
| 700 – 1100  | 24,1 – 37,9 | compaiono il nome e la riga della versione                                        |
| 1100 – 1550 | 37,9 – 53,4 | prima riga della frase: opacità 0 → 1 e sale di 14 px (`translateY`, non è scala) |
| 1250 – 1700 | 43,1 – 58,6 | seconda riga della frase, uguale                                                  |
| 1900 – 2200 | 65,5 – 75,9 | segno, nome, frase e versione sfumano                                             |
| 1950 – 2400 | 67,2 – 82,8 | il fondo: notte → mezzo (a 2175) → cielo                                          |
| 2400 – 2500 | 82,8 – 86,2 | il respiro: solo il colore del cielo                                              |
| 2500 – 2900 | 86,2 – 100  | il velo svanisce                                                                  |

**Respiro di 100 ms.** La tabella del CSS in `splash.md` (fondo da 2000, respiro da 2450) è superata dalla decisione del Passo 12 (`docs/design/passi-12-16/decisioni.md`, «Respiro dello splash lungo», e `docs/design/computer/LEGGIMI.md`): il fondo comincia a 1950 e il respiro dura 100 ms, come nella issue e nell'allegato §2. Durata totale e fine non cambiano.

### Colore del fondo

Solo token, che cambiano da soli col tema (allegato §3). In chiaro: #0B2A31 → #2A7F8E → #BBE1F4 (CA-18). Al buio: #0B2A31 → #0D2238 → #12294A (F6-4). In chiaro l'arrivo è `--color-cielo` a ogni ora (default della domanda 3, vedi D-F6-1).

### Salto (CA-14, CA-15)

Un tocco o un tasto qualsiasi: lo splash si ferma dov'è e svanisce in `--durata-salto` (150 ms, opacità, `--curva`), con la classe `.splash--salta`. Né il tocco né il tasto arrivano alla pagina sotto. Mai uno stacco.

### Fine

Lo splash si toglie dal DOM: nessuno strato trasparente resta a prendere i tocchi (CA-3, F6-6). In più, l'ultimo fotogramma di ogni animazione di uscita lascia `.splash` con `visibility: hidden` e `pointer-events: none` (`animation-fill-mode: forwards`). Così, se il codice dell'app non arriva e il timer non parte (CA-13), lo splash svanisce lo stesso e non copre la pagina.

### Movimento ridotto (CA-16)

Come nel canvas (`splash.md`, «Movimento ridotto»): sono spente tutte le animazioni tranne il fondo e l'uscita. Segno, nome, frase e versione sono visibili e fermi da 0 ms e restano fino all'uscita, quando svaniscono insieme al velo. Restano solo dissolvenze di 200 ms al massimo (decisione del 13/11):

| Versione                                     | Fermo    | Fondo verso il cielo (lineare) | Velo che svanisce, marchio compreso | Fine    |
| -------------------------------------------- | -------- | ------------------------------ | ----------------------------------- | ------- |
| Breve (`--durata-splash-breve-ridotto` 1080) | 0 – 800  | 800 – 920                      | 920 – 1080                          | 1080 ms |
| Lunga (`--durata-splash-lungo-ridotto` 1750) | 0 – 1400 | 1400 – 1550                    | 1550 – 1750                         | 1750 ms |

In chiaro, per 120–150 ms, il marchio bianco resta sopra l'azzurro (1,38:1): è la domanda **D-F6-4** (§9). Il salto resta di 150 ms in opacità. Al buio i tempi sono uguali. Nessun suono, nessuna vibrazione.

## 4. La scena (`TodayScene`)

La struttura è quella del requisito (allegato §7; CA-22…CA-25; F6-1…F6-3). Aggiunte grafiche:

- `.scena` riempie il contenitore della pagina. Fondo `--color-scena-fondo` (F6-5), visibile solo prima che l'SVG sia disegnato. I due contenitori `.scena__strato` (`display: block`, con la classe `.solo-chiaro` o `.solo-scuro` proprio lì, come dice 634 §6) stanno uno sopra l'altro nella stessa cella di griglia. `.scena svg` ha `display: block; width: 100%; height: 100%`.
- Il gradiente del cielo ha un `id` unico per istanza (`useId`): in pagina ci sono due scene.
- **Cambio di momento (CA-25):** la scena nuova entra con l'opacità da 0 a 1 in `--durata-ampia` (600 ms, `--curva`) sopra la vecchia, che esce quando l'entrata finisce. Con movimento ridotto il cambio è immediato. Al cambio di tema non c'è nessuna transizione (634, CA-10).
- I confini dei momenti sono quelli di `dayMoment` (CA-26: mattina 5:00–12:59, pomeriggio 13:00–18:59, sera 19:00–21:59, notte 22:00–4:59). `534-oggi-grafica.md` §2 è allineata in questa PR.
- Disegno e colori dei quattro momenti, per il telefono e per il tablet: **§A in fondo**. Questi sono i colori delle scene di giorno chiesti dalla domanda 6.

## 5. Scheletro di Oggi (`TodaySkeleton`)

Dentro `SkeletonGroup` (CA-27). Misure da `og1-12`, a 390 px:

| Parte         | Misure                                                                                                                                                                                                                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Conti         | tre `.skeleton` alti `--size-scheletro-conto` (30, CA-27), raggio `--radius-s`, griglia `repeat(3, minmax(0, 1fr))`, canalina `--space-4`, a `--space-12` sotto il saluto                                                                                                                                                                                                      |
| Titolo        | barra alta `--space-5`, larga `--size-scheletro-titolo` (150), raggio `--radius-s`, a `--space-12` sotto i conti                                                                                                                                                                                                                                                               |
| Quattro righe | alte `--size-riga-alta` (64), con il filo `--color-filo` sotto tutte tranne l'ultima. Cerchio 40 (`--size-avatar-riga`, token di F6 se #618 non è ancora unito), poi `--space-4`, poi due barre con raggio tondo: la prima alta `--space-3`, la seconda alta `--size-scheletro-nota` (10). Larghezze riga per riga: 50/30, 60/35, 50/30, 60/30 % della colonna, come nella PNG |

- **Correzione dopo il test visivo (23/12/2026):** le larghezze delle barre si misurano sulla colonna del testo e sono 58/34, 71/51, 60/46, 73/41 % (su `og1-12` 166/97, 203/146, 172/132, 209/117 px); tra la barra del titolo e le righe non c'è margine.
- Colore `--color-scheletro` nei due temi. Pulsa come `.skeleton`; con movimento ridotto è fermo.
- Le barre hanno `aria-hidden="true"`; il testo nascosto è «Caricamento in corso».
- Quando arrivano i dati, il contenuto entra in `--durata-rapida` (opacità) senza spostare niente.
- Se sul telefono c'è la giornata salvata, lo scheletro non compare (`rt1-20`): si vede quella.
- Dopo lo splash (`sp1-06`, `splash-scuro-p12-16/05`) lo scheletro è già sotto il velo che svanisce: non c'è una seconda dissolvenza.

## 6. Avvisi di rete

**`SlowNotice`** (`.riga-aggiorno`, CA-28), da `rt1-22`:

- griglia `var(--size-icona-m) minmax(0, 1fr)`, `gap: var(--space-2)`; icona `refresh-cw` 20 in `--color-inchiostro-2`, allineata alla prima riga; testo 400 `--text-corpo-*` `--color-inchiostro-2`; nessun fondo, nessun bordo; `--space-4` sopra e sotto;
- **Correzione dopo il test visivo (23/12/2026):** misure di `rt1-22`: testo `--text-piccolo-*` (14/20), icona `--size-icona-s` (16) e colonna larga quanto l'icona;
- l'icona fa un giro ogni `calc(var(--durata-ampia) * 3)`, lineare; con movimento ridotto è ferma;
- quando la pagina la toglie sfuma in `--durata-salto`, poi esce dal flusso; il contenuto sotto risale senza animazione.

**Senza rete:** il requisito usa l'`Alert variant="offline"` che c'è già (allegato §8). Sul telefono però `rt1-23` (Passo 6, più recente della tavola k3) disegna un avviso **bordato**, e 534 lo prevede già per Oggi. La variante che serve è definita qui, ma la costruisce A1 (#534) con la sua richiesta, perché F6 non ha un criterio per verificarla:

- `.avviso--bordato` (prop `bordered` di `Alert`), insieme a `.avviso--offline`: fondo, filo e raggio come nella descrizione unica di `.avviso--bordato` in `.claude/skills/design-system/riferimento/componenti.md` («Pezzi condivisi di B6 · Proposte», `Alert bordered`), icona `wifi-off` in `--color-inchiostro`, `position: static` (resta dov'è, non si attacca in cima), nessun `lead`. Oggi `Alert` mette `it.offlineLead` quando `lead` manca: con `bordered` il lead predefinito si spegne, e resta solo quello passato dalla pagina. Padding `--space-4`, `--space-3` tra icona e testo. Senza «Riprova».
- Spesa e le altre pagine che usano già `.avviso--offline` restano come sono.

## 7. Telefono, tablet, computer, chiaro e scuro

| Forma                                   | Splash                                                      | Scena                                                                                                                                              |
| --------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Telefono 390                            | §2–§3                                                       | `shape="telefono"`                                                                                                                                 |
| Tablet in verticale 768–899, alto ≥ 600 | stesso fotogramma, centrato                                 | `shape="largo"`, tetto intero (risposta 211)                                                                                                       |
| Finestra alta meno di 600               | come il telefono                                            | `shape="telefono"`                                                                                                                                 |
| Computer da 900 (1280)                  | nessuno (default di D-F6-5)                                 | `shape="telefono"` nei riquadri 400 × 172 e 300 × 156 di 534: con `xMidYMax slice` tetto e sole restano dentro (verificato sulle coordinate di §A) |
| Scuro, in ogni forma                    | fondo notte → #0D2238 → #12294A, segno con i token `-notte` | sempre la notte                                                                                                                                    |

## 8. Accessibilità

- **Splash:** tutto lo strato ha `aria-hidden="true"` e non contiene niente che prenda il fuoco. La pagina sotto non è `inert`: chi usa un lettore di schermo trova subito il contenuto. Il fuoco non si sposta. Per saltare va bene tutto lo schermo, o un tasto qualsiasi.
- **Contrasti** (WCAG 2.1, sui valori dei token):

  | Elemento                                                     | Rapporto                              |
  | ------------------------------------------------------------ | ------------------------------------- |
  | nome e frase, `--color-latte` su `--color-notte`             | 15,11:1                               |
  | versione, `--color-latte-2` su notte                         | 11,02:1                               |
  | segno, `--color-logo-a-notte` / `--color-logo-b-notte`       | 13,85:1 / 8,67:1 (grafica, basta 3:1) |
  | `SlowNotice`, `--color-inchiostro-2` su `--color-carta`      | 5,86:1 in chiaro, 9,42:1 al buio      |
  | avviso bordato, `--color-inchiostro` su `--color-carta` (A1) | 15,76:1 / 15,82:1                     |

  Il filo `--color-filo-2` dell'avviso bordato (su `--color-carta` 1,64:1 in chiaro, 2,08:1 al buio) è solo decorativo e va bene così: non è testo né il confine di un controllo. Marchio e fondo si sovrappongono per poco (da 860 a 1020 ms nella breve, da 1950 a 2200 nella lunga): in quei momenti il marchio sta già sfumando ed è all'inizio del passaggio di colore, quindi non c'è niente da leggere. Con il movimento ridotto vale D-F6-4.

- **Lampi:** nessuno. Al buio il fondo resta scuro dall'inizio alla fine (Passo 15).
- **Scena:** è decorativa, e il momento lo dice già il saluto. Non contiene testo (CA-22).
- **Testo grande (#313):** nome e frase vanno a capo e il gruppo resta centrato. Lo splash ha `overflow: hidden` e la pagina non scorre.
- **Aree di tocco:** nessun controllo nei pezzi di F6.

## 9. Pezzi condivisi nuovi

**Token** (in `src/app/globals.css` e `docs/agenti/design/token.css`, solo in `:root`, uguali nei due temi):

| Token                                              | Valore                                | Uso                                                                                                           |
| -------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `--text-splash-nome-size` / `-line` / `-tracking`  | `1.625rem` / `2rem` / `-0.019em`      | nome nello splash                                                                                             |
| `--text-splash-frase-size` / `-line` / `-tracking` | `1.375rem` / `1.8125rem` / `-0.014em` | frase della lunga                                                                                             |
| `--size-splash-segno`                              | `52px`                                | segno nello splash                                                                                            |
| `--size-splash-sale`                               | `14px`                                | spostamento della frase della lunga (§3, «sale di 14 px»)                                                     |
| `--size-scheletro-titolo`                          | `150px`                               | barra del titolo in `TodaySkeleton`                                                                           |
| `--size-scheletro-conto`                           | `30px`                                | conti di `TodaySkeleton` (CA-27)                                                                              |
| `--size-scheletro-nota`                            | `10px`                                | seconda barra delle righe di `TodaySkeleton`                                                                  |
| `--size-avatar-riga`                               | `40px`                                | cerchio di `TodaySkeleton`; è il token di #618, lo porta F6 se #618 non è ancora unito (stesso nome e valore) |
| `--durata-salto`                                   | `150ms`                               | salto dello splash, uscita di `SlowNotice`                                                                    |
| `--durata-splash-breve-ridotto`                    | `1080ms`                              | breve con movimento ridotto                                                                                   |
| `--durata-splash-lungo-ridotto`                    | `1750ms`                              | lunga con movimento ridotto                                                                                   |
| `--z-splash`                                       | `8`                                   | splash sopra fogli e toast                                                                                    |

**Componenti e classi:** `Splash` (`.splash`, `--breve`, `--lunga`, `--salta`, `__gruppo`, `__frase`, `__riga`, `__versione`); `Brand` con una sola prop di forma, `mark?: "barra" | "pila"`, al posto di `mark?: boolean`: senza `mark` resta la scritta (`.marchio--scritta`, tutti gli usi di oggi); `mark="barra"` è il segno della barra laterale di oggi (`.marchio--segno`; i due usi di oggi, `<Brand mark />` in `src/components/ui/AppFrame/SideNav.tsx` e in `src/app/(pubblico)/design-system/ShellDemo.tsx:114`, diventano `<Brand mark="barra" />` nella stessa `richiesta-condivisa`); `mark="pila"` è il segno sopra la scritta per lo splash (`.marchio--pila`, tracciati del segno con `pathLength="101"`); `TodayScene` (`.scena`, `__strato`); `TodaySkeleton` (`.scheletro-oggi`, `__conti`, `__titolo`, `__riga`); `SlowNotice` (`.riga-aggiorno`). In più, per A1, `.avviso--bordato`. Ogni pezzo ha in galleria un esempio con la stessa struttura dell'uso in pagina; per lo splash, un pulsante «Rivedi» per la breve e per la lunga.

**Icone:** nessuna nuova (`refresh-cw` e `wifi-off` ci sono già).

**Testi** (`src/lib/i18n/messages/it.ts`): la frase «La casa,» / «in un posto solo.» si sposta in un punto solo (allegato, «File condivisi»), e c'è «Aggiornata alla versione {version}» (versione da `APP_VERSION`). Gli altri testi sono dati dalla pagina (534 §4) e da «Caricamento in corso».

**Domande aperte, non bloccanti** (si va avanti con il default):

- **D-F6-1** (domanda 3 della issue): in chiaro, di notte, l'arrivo azzurro accende per un attimo la cima sopra la scena notturna. Il designer suggerisce, di notte in chiaro, lo stesso percorso del buio (#0D2238 → #12294A, con due token nuovi). Default: azzurro, come il canvas.
- **D-F6-2** (domanda 6): la casa al mattino non è disegnata. Da `tavolozza.md` §4 c'è solo il cielo. Default in §A: colline, casa e sole del pomeriggio, con il sole basso a sinistra (come in `og1-05`).
- **D-F6-4** (movimento ridotto): il canvas lascia il marchio bianco sopra l'azzurro mentre il fondo cambia (1,38:1 per 120–150 ms). Il designer suggerisce di far sfumare il marchio insieme al fondo, con gli stessi tempi e la stessa fine. Default: il canvas (§3).
- **D-F6-5** (computer installato): lo splash c'è anche nell'app installata con la forma del computer? Default: no, come dice il canvas (§1). Se resta così, l'analista aggiunge la riga e il CA.
- **D-F6-3:** i token `--color-scena-*` di F2 non corrispondono alle scene della tavolozza, e la scena non li usa (634 §6). Si tolgono in una pulizia a parte, insieme al test `token-font-valori`.

---

## A. Disegno della scena

Coordinate nel viewBox. Sul telefono sono misurate su `sf1-02`, `og1-06` e `oggi-p12-16/05`: la y del viewBox è la y dello schermo più 88, perché in un riquadro di 390 × 212 si vedono gli ultimi 212 punti. Tolleranza 2 px. Si disegna in quest'ordine: cielo, astro, collina dietro, casa, collina davanti.

### Telefono · `0 0 390 300`

| Parte                | Forma                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cielo                | `rect` 0 0 390 300, gradiente verticale dall'alto al basso                                                                                                                                                                      |
| Collina dietro       | `M0 256 C70 224 140 222 210 248 S330 276 390 250 V300 H0 Z`                                                                                                                                                                     |
| Collina davanti      | `M0 286 C80 266 160 270 240 285 S340 296 390 274 V300 H0 Z`                                                                                                                                                                     |
| Tetto                | `polygon` 168,231 195,206 222,231                                                                                                                                                                                               |
| Casa                 | `rect` x 176, y 231, 38 × 33                                                                                                                                                                                                    |
| Finestra             | `rect` x 189, y 242, 12 × 11                                                                                                                                                                                                    |
| Sole                 | disco r 28; alone r 46 dello stesso colore, opacità 0,35                                                                                                                                                                        |
| Luna (notte, F6-2)   | `circle` 238,165 r 20 `#EEF2F7`, sopra l'ombra 230,161 r 18 `#0C2140`: una falce                                                                                                                                                |
| Stelle (notte, F6-2) | 14 `circle` `#E8EEF6` in 71,90 · 365,95 · 289,104 · 193,109 · 293,113 · 92,120 · 350,121 · 191,130 · 39,134 · 134,134 · 230,140 · 290,141 · 166,149 · 275,159. Raggio a turno 0,8 / 1 / 1,3, opacità a turno 0,42 / 0,65 / 0,89 |

| Momento    | Cielo (dall'alto al basso) | Sole: centro e colore    | Colline (dietro / davanti) | Casa      | Finestra  |
| ---------- | -------------------------- | ------------------------ | -------------------------- | --------- | --------- |
| Mattina    | `#BFE3F2` → `#F8E6D8`      | 95,228 · `#FFF4C8`       | `#7FC3B5` / `#4FA394`      | `#FFFFFF` | `#CFE3EE` |
| Pomeriggio | `#86C8EE` → `#DDF0F8`      | 232,172 · `#FFF4C8`      | `#7FC3B5` / `#4FA394`      | `#FFFFFF` | `#CFE3EE` |
| Sera       | `#6D5681` → `#D88780`      | 300,230 · `#FFD9A6`      | `#5C7E90` / `#3C6072`      | `#E9E2DC` | `#FFDFA8` |
| Notte      | `#081A33` → `#1E3A5C`      | luna e stelle, qui sopra | `#1F3F50` / `#16303E`      | `#C9D3DA` | `#FFDFA8` |

**Cielo della sera (23/12/2026, dal test visivo; decisione del coordinatore, Francesco può cambiarla):** vale la tavola `og1-06`, con tre colori e non due. Telefono: `#6D5681` alla y 88 del viewBox (la cima di ciò che si vede), `#CA707A` alla y 213, `#D88780` dalla y 253 in giù. Largo, che si vede per intero: `#6D5681` alla y 0, `#CA707A` alla y 192, `#D88780` dalla y 253.

Il tetto è sempre `#0F3D44`. Da dove vengono i colori:

- pomeriggio e notte: `tavolozza.md` §4 (le misure su `sf1-02` coincidono al pixel);
- sera: misurata su `og1-06` (cielo in alto e all'orizzonte visibile, sole che tramonta dietro la collina);
- mattina: ricavata (D-F6-2).

Il disco del sole (r 28) non passa mai sotto i comandi: sullo schermo il disco sta tra la lente (che finisce a x 145) e il disco di Cerca (che comincia a x 274, cioè 390 − 20 − 44 − 8 − 44), oppure sotto y 92. L'alone (r 46) può sfiorare un disco bianco, come nella tavola `sf1-02`. Il sole della mattina sta a 95,228: centro sullo schermo a 95,140, quindi con l'alone da y 94, sotto la lente (y 48–92). È basso e nasce dietro la collina.

### Largo (tablet) · `0 0 768 300`

Misure da `tablet/verticale/06`. La scena si vede fino a 278, dove sale il foglio. I colori sono quelli del telefono.

| Parte               | Forma                                                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Collina dietro      | `M0 226 C80 214 200 200 330 210 S600 250 768 232 V300 H0 Z`                                                                                             |
| Collina davanti     | `M0 258 C120 246 260 246 400 256 S640 272 768 258 V300 H0 Z`                                                                                            |
| Tetto               | `polygon` 343,191 384,153 425,191                                                                                                                       |
| Casa                | `rect` x 355, y 191, 57 × 49                                                                                                                            |
| Finestra            | `rect` x 375, y 207, 18 × 18                                                                                                                            |
| Sole del pomeriggio | 522,103, disco r 32, alone r 54                                                                                                                         |
| Ricavati (designer) | sole della mattina 190,150; sole della sera 600,170; luna nel punto del sole del pomeriggio, r 20 / 18; stelle con le x del telefono × 1,97 e le y − 50 |
