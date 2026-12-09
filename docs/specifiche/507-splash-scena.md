# #507 · F6 · Splash, riapertura e scena di Oggi: dettagli del requisito

Allegato del requisito nella issue #507. La issue contiene obiettivo, regole e criteri (CA); qui ci sono tempi, regole di decisione, chiavi locali e note per i test. Se questo file e la issue si contraddicono, vale la issue. **(default)** = il design non lo dice: la domanda è nella issue.

Fonti: `docs/design/computer/splash.md` (tempi esatti dal CSS del canvas, Passo 10: vince su `splash-p9/` dove i tempi sono diversi), `docs/design/telefono/splash-p9/`, `scelte-p7/sc1-01`, `sc1-02`, `ritocchi-p6/rt1-16`…`rt1-24`, `oggi/og1-05`, `og1-06`, `og1-07`, `og1-12`, `og1-13`, `sf1-02`, `sf1-03`; `splash-scuro-p12-16/`; `docs/design/tablet/verticale/05`, `06`, `07`; `docs/design/tavolozza.md` §1 e §4; `docs/specifiche/634-tema-scuro.md` §6; risposte 119, 121, 150, 155, 156, 166, 170, 180, 198, 204, 211 di `decisioni-fable.md`; `docs/specifiche/534-oggi.md` §2, §7, §8.

## 1. Quando parte lo splash

Lo splash esiste solo nell'**app installata**: `isInstalledApp()` vera (vedi §5). Mai nella scheda del browser, né su telefono né su computer (`computer/splash.md`: «Nel browser del telefono lo splash non c'è»).

Si decide **una volta sola per avvio**, al primo caricamento del documento. Un «avvio» è un contesto di navigazione nuovo: nessun segno di avvio in `sessionStorage`. Ricaricare la pagina, «Esci» che porta a `/accesso`, una navigazione completa dentro l'app: stesso avvio, niente splash.

| Ordine | Condizione (si applica la prima vera)                                                                                                | Esito                          |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| 1      | non è l'app installata                                                                                                               | niente splash                  |
| 2      | non è il primo caricamento dell'avvio (segno in `sessionStorage`)                                                                    | niente splash                  |
| 3      | la pagina è pubblica (§4)                                                                                                            | niente splash                  |
| 3b     | forma del computer (da 900 px di larghezza e alta almeno 600, D8), anche nell'app installata; la forma si legge al primo caricamento | niente splash (default D-F6-5) |
| 4      | `lastHiddenAt` esiste e adesso − `lastHiddenAt` < 60 s                                                                               | niente splash                  |
| 5      | `lastVersion` esiste ed è diversa da `APP_VERSION`                                                                                   | lunga con la riga di versione  |
| 6      | `lastLongDay` assente o diverso da `splashDayKey(adesso)`                                                                            | lunga                          |
| 7      | altrimenti                                                                                                                           | breve                          |
| —      | il deposito locale non si legge o lancia un errore                                                                                   | breve **(default)**            |

- **Ritorno dallo sfondo** (l'app non era chiusa, evento `visibilitychange` → `visible`): niente splash, a qualunque distanza di tempo **(default, domanda 1)**. Si aggiorna solo `lastHiddenAt` quando l'app va in sfondo.
- `splashDayKey(istante)`: la data di Roma dell'istante, ma se l'ora di Roma è prima delle 04:00 vale la data del giorno prima (risposta 155). Funzione pura in `src/lib/datetime.ts`, corretta anche nei giorni del cambio d'ora.
- Dopo una lunga si scrivono `lastLongDay = splashDayKey(adesso)` e `lastVersion = APP_VERSION`. Al primissimo avvio (`lastVersion` assente) la lunga è quella del giorno, senza la riga di versione.
- La regola del minuto vince su tutte: anche dopo un aggiornamento o al cambio delle 04:00, se si torna entro 60 s non c'è splash, e la versione si mostrerà al primo avvio successivo (`lastVersion` non è stato aggiornato).

## 2. Tempi

Valori del CSS del canvas (`computer/splash.md`). Gli istanti sono dall'avvio dello splash. **Niente cambio di scala** (default 9 del piano, domanda 166 non confermata): dove il canvas fa crescere il marchio fino al 108% o porta la pagina dal 98,5% al 100%, qui c'è solo l'opacità.

### Breve, 1400 ms (`--durata-splash-breve`)

| Da      | Durata | Che cosa                                                                 |
| ------- | ------ | ------------------------------------------------------------------------ |
| 100 ms  | 500 ms | il marchio si disegna (secondo tratto da 300 ms)                         |
| 450 ms  | 250 ms | compare il nome                                                          |
| 800 ms  | 220 ms | marchio e nome sfumano                                                   |
| 860 ms  | 280 ms | il fondo passa `--color-notte` → `--color-cielo-mezzo` → `--color-cielo` |
| 1100 ms | 300 ms | il velo svanisce (opacità 1 → 0) e la pagina sotto è già al suo posto    |

### Lunga, 2900 ms (`--durata-splash-lungo`)

| Da      | Durata | Che cosa                                                                 |
| ------- | ------ | ------------------------------------------------------------------------ |
| 100 ms  | 800 ms | il marchio si disegna (secondo tratto da 400 ms)                         |
| 700 ms  | 400 ms | compare il nome                                                          |
| 1100 ms | 450 ms | prima riga della frase sale ed entra (14 px)                             |
| 1250 ms | 450 ms | seconda riga della frase                                                 |
| 1900 ms | 300 ms | marchio, nome, frase (e riga di versione) sfumano                        |
| 1950 ms | 450 ms | il fondo passa `--color-notte` → `--color-cielo-mezzo` → `--color-cielo` |
| 2400 ms | 100 ms | il respiro: solo il colore del cielo                                     |
| 2500 ms | 400 ms | il velo svanisce                                                         |

Il respiro di 100 ms è deciso nel Passo 12 (`docs/design/passi-12-16/decisioni.md`) e supera la tabella del CSS di `computer/splash.md`.

Curve: quelle di `computer/splash.md` (le curve non le verifica nessun test).

### Movimento ridotto

Niente disegno del marchio (fermo dall'inizio), niente frase che sale (ferma), solo fondo e uscita.

| Versione | Fondo che si schiarisce | Uscita             | Fine    |
| -------- | ----------------------- | ------------------ | ------- |
| Breve    | 800 ms per 120 ms       | 920 ms per 160 ms  | 1080 ms |
| Lunga    | 1400 ms per 150 ms      | 1550 ms per 200 ms | 1750 ms |

### Salto

Un tocco (o un clic) in qualunque punto dello splash, o un tasto qualsiasi **(default, domanda 5)**: uscita in dissolvenza di 150 ms da dove si trova, poi lo splash sparisce. Il tocco non arriva alla pagina sotto.

### Fine

La fine la decide un **timer JavaScript** della durata esatta (non `animationend`), così i test la controllano con `page.clock`. Alla fine lo splash si toglie dal DOM. Le durate CSS leggono i token `--durata-splash-*`.

## 3. Colori

Solo token, che cambiano da soli col tema (`634-tema-scuro.md` §6):

| Momento             | Chiaro                                         | Scuro                   |
| ------------------- | ---------------------------------------------- | ----------------------- |
| fondo iniziale      | `--color-notte` #0B2A31                        | `--color-notte` #0B2A31 |
| a metà              | `--color-cielo-mezzo` #2A7F8E                  | #0D2238                 |
| arrivo              | `--color-cielo` #BBE1F4                        | #12294A                 |
| marchio             | `--color-logo-a-notte`, `--color-logo-b-notte` | uguali                  |
| nome, frase         | `--color-latte`                                | uguale                  |
| riga della versione | `--color-latte-2`                              | uguale                  |

In chiaro l'arrivo è sempre `--color-cielo`, a ogni ora, come il CSS del canvas **(default, domanda 3)**.

## 4. Pagine con lo splash

Lo splash si monta nel documento comune (`RootDocument`) e vale per le pagine dell'app `(app)`, `/accesso`, `/onboarding` e `/invito/…`. Non vale per le pagine pubbliche: `/privacy`, `/termini`, `/desideri/…` (lista pubblica), `/design-system`, `/fornitore-finto` e la futura pagina dell'aiutante **(default)**.

Sotto lo splash c'è la pagina su cui l'app si è aperta, senza nessun cambio di indirizzo **(default, domanda 2)**. Lo splash non aspetta i dati e non si allunga: se la pagina sotto sta ancora caricando, alla fine si vede il suo scheletro.

**Primo fotogramma.** Lo splash deve coprire lo schermo dal primo disegno: nessun fotogramma della pagina prima dello splash. Proposta tecnica (decide lo sviluppatore): un piccolo script in linea nel `<head>` del `RootDocument` che applica §1 e mette sull'`<html>` l'attributo `data-splash="breve" | "lunga"` (più un segno per la riga della versione), letto dal CSS e dal componente. La CSP attuale non limita `script-src`.

## 5. Funzioni condivise

| Funzione                                | Dove                       | Note                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `isInstalledApp()`                      | `src/lib/installed-app.ts` | vera con `matchMedia("(display-mode: standalone)")`, `(display-mode: fullscreen)`, `navigator.standalone === true` (iPhone) o guscio nativo (il segno lo aggiunge N0 #591). Usata anche da A1 §8 e da F7. Lato server sempre falsa. Vale a ogni larghezza: la forma del computer la esclude dallo splash `decideSplash` (§1, riga 3b), non `isInstalledApp()` |
| `dayMoment(istante)`                    | `src/lib/datetime.ts`      | tabella di A1 §2: mattina 05:00–12:59, pomeriggio 13:00–18:59, sera 19:00–21:59, notte 22:00–04:59, ora di Roma. Nasce qui, A1 la usa                                                                                                                                                                                                                         |
| `splashDayKey(istante)`                 | `src/lib/datetime.ts`      | §1                                                                                                                                                                                                                                                                                                                                                            |
| `decideSplash(stato, adesso, versione)` | `src/lib/splash.ts`        | pura, tabella di §1                                                                                                                                                                                                                                                                                                                                           |
| `useOnline()`                           | `src/lib/connection.ts`    | `navigator.onLine` più eventi `online`/`offline`; unico punto (nel guscio userà il plugin di rete)                                                                                                                                                                                                                                                            |
| `useSlowAfter(attesa, ms = 2000)`       | `src/lib/connection.ts`    | vera se una lettura è in corso da almeno 2 s (rt1-22)                                                                                                                                                                                                                                                                                                         |

## 6. Chiavi locali

Una voce in `localStorage`, chiave `fn-splash-v1`, JSON `{ "lastHiddenAt": "<ISO>", "lastLongDay": "2026-11-18", "lastVersion": "0.1.0" }`. Un segno in `sessionStorage`, chiave `fn-splash-launch`, valore `"1"`. Nessun id, nome, mail, Nest o altro dato personale. Non serve cancellarle all'uscita; se la funzione unica di uscita le cancella, l'unico effetto è una lunga al primo avvio successivo.

## 7. La scena

Componente `TodayScene` (`src/components/ui/TodayScene/`), decorativo.

- Props: `moment` (`"mattina" | "pomeriggio" | "sera" | "notte"`), `shape` (`"telefono"` viewBox 0 0 390 300, `"largo"` viewBox 0 0 768 300 per il tablet in verticale, risposta 211). Riempie il contenitore con `preserveAspectRatio="xMidYMax slice"`: altezza e larghezza le decide la pagina (A1: 236 px sul telefono, finestra 400 × 172 e 300 × 156 sul computer).
- Struttura: due contenitori, `.solo-chiaro` con la scena di `moment` e `.solo-scuro` con la scena della notte, tutti e due `aria-hidden="true"`, con l'attributo `data-momento` (quello del chiaro = `moment`, quello dello scuro = `notte`). Il momento mostrato è il `data-momento` del contenitore visibile.
- Al lancio solo «la casa». Disegni: mattina `og1-05`/`sf1-*`, pomeriggio `sf1-02`, sera `og1-06` (finestra accesa), notte `sf1-03`; tablet `tablet/verticale/06` (chiaro e scuro). Notte: colori di `tavolozza.md` §4 (CA F6-2). Giorno: colori scritti dal designer nella specifica grafica, misurati sul canvas; dove `tavolozza.md` e `tokens.md` sono diversi vince la tavolozza **(default, domanda 6)**. I colori stanno dentro l'SVG (634 §6); niente `filter`, `mix-blend-mode` o opacità per «scurire».
- Cambio di `moment`: dissolvenza incrociata di 600 ms; con movimento ridotto cambio netto.
- Nessun testo dentro la scena; nessun dato del Nest.

## 8. Scheletro e avvisi di rete

- **`TodaySkeleton`** (in `src/components/ui/Skeleton/`): dentro `SkeletonGroup` (`aria-busy="true"`, testo nascosto `Caricamento in corso`): tre conti (`.skeleton` alti 30 px, raggio `--radius-s`), barra del titolo, quattro righe (cerchio 40 + due barre). Stesse misure del contenuto vero di A1 (A1 lo verifica). Con movimento ridotto non pulsa. Al posto dello scheletro il contenuto entra in dissolvenza di 180–200 ms.
- **`SlowNotice`** (riga, `role="status"`): icona di aggiornamento che gira piano + testo passato dalla pagina; sparisce in dissolvenza di 150 ms quando la pagina la toglie; con movimento ridotto l'icona è ferma. Il testo di Oggi è di A1 (§7.1).
- **Senza rete**: si usa `Alert variant="offline"` che c'è già, con `lead` e testo passati dalla pagina; niente componente nuovo.
- Dove stanno (sotto i conti) e i testi li decide la pagina: F6 dà i pezzi, non un avviso globale nel guscio **(default, domanda 7)**.

## 9. Note per i test

- **App installata:** Playwright non emula `display-mode`. I test sostituiscono `window.matchMedia` per `(display-mode: standalone)` con `page.addInitScript` prima del `goto`; per la scheda del browser non si tocca niente.
- **Tempo:** `page.clock.pauseAt` prima del `goto`, poi `runFor` (LEZIONI). Lo stato locale si prepara con `addInitScript` che scrive `fn-splash-v1`.
- **Colori durante la dissolvenza:** `document.getAnimations()` sullo splash, `currentTime` impostato a mano, poi `getComputedStyle(...).backgroundColor`.
- **Selettori:** `data-testid="splash"`, attributo `data-splash` (`breve` | `lunga`), `data-testid="splash-versione"` per la riga della versione, `data-testid="scena"` sul componente della scena.
- Galleria `/design-system`: esempi di `TodayScene` (quattro momenti, forma telefono e larga), `TodaySkeleton`, `SlowNotice`, con la stessa struttura dell'uso di A1.
