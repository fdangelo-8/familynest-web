# #553 · A20 Accesso, crea account con i consensi, conferma della mail, password · specifica grafica

Designer, 20/12/2026. Qui c'è solo quello che le tavole non dicono. Comportamento, indirizzi, dati, testi già decisi e criteri sono nel requisito `docs/specifiche/553-accesso.md` (citato con «R§n») e nelle decisioni del coordinatore del 20/12 nella issue: domande dell'analista, sicurezza S1–S15, legale B1–B2 e N1–N3. Se questo file e il requisito si contraddicono vale il requisito, e il designer corregge questo file.

**Tavole** (vale il passo più recente; misure lette sulle PNG divise per 2, tolleranza 2 px):

| Pagina                                                  | Telefono (390)                                                                                                                      | Computer (1280)                                                                              |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Accesso                                                 | `telefono/avvio/accesso-con-l-entrata.png`; al buio `accesso-profilo-impostazioni-p12-16/08`; browser `web-da-telefono-…-p12-16/02` | `computer/accesso/01-accesso.png`; al buio `computer/accesso-profilo-impostazioni-p12-16/03` |
| Mail o password sbagliate                               | `telefono/avvio/mail-o-password-sbagliate.png` (Passo 5), corretta dal Passo 12 (§1.1)                                              | `computer/accesso-profilo-impostazioni-p12-16/01-…-chiaro.png` e `-scuro.png`                |
| Apple o Google non riuscito                             | `telefono/avvio/accesso-con-google-non-riuscito.png`                                                                                | nessuna: ricavata (§3.2)                                                                     |
| Crea il tuo account                                     | `telefono/avvio/crea-il-tuo-account.png`, `telefono/pagine-mancanti-p7/mn1-12`                                                      | `computer/accesso/03-crea-il-tuo-account.png`                                                |
| Conferma la tua mail                                    | `telefono/avvio/conferma-la-tua-mail.png`                                                                                           | nessuna: ricavata da `computer/password-e-frase/02` (§5.2)                                   |
| Hai dimenticato la password?                            | `telefono/avvio/hai-dimenticato-la-password.png`                                                                                    | `computer/password-e-frase/01`                                                               |
| Guarda la posta                                         | `telefono/avvio/il-link-e-partito.png`                                                                                              | `computer/password-e-frase/02`                                                               |
| Scegli una nuova password                               | `telefono/avvio/scegli-una-nuova-password.png`                                                                                      | `computer/password-e-frase/04`, `05-troppo-corta`, `07-fatto-oggi`                           |
| Consensi, pagine del link della mail, «Mail confermata» | nessuna: ricavate (§1.8, §4.3, §7)                                                                                                  | idem                                                                                         |
| Link scaduto                                            | **non è di A20**: A23 (`556-pagine-sistema-grafica.md` §3.4), con la cornice di §2.2                                                | idem                                                                                         |

`alternativa-il-benvenuto-a-se.png` non vale (risposta 75: benvenuto e accesso uniti).

## 1. Differenze dichiarate rispetto alle tavole

1. **Mail o password sbagliate: vale il Passo 12 anche sul telefono** (R, domanda 2; decisione del coordinatore). Nessun campo rosso. Sul telefono c'è un `Alert variant="errore"` in cima al foglio, dove la tavola di Google mette il suo avviso. Al computer l'avviso sta tra il testo e i campi (tavola p12-16/01). L'etichetta «Password» resta del suo colore.
2. **Pulsante pieno:** `--color-pieno` (`#10262A`, al buio `#1F7D8A`) al posto di `#0F3D44`. `#0F3D44` resta per il passaggio del mouse e per il premuto (`--color-azione`), come in A22 e A23.
3. **Testo secondario sopra notte e sopra la scena:** `--color-latte-2` (`#D5DEDC`) al posto di `#C9D8D6`, come in A22.
4. **Marchi di Apple e Google** (nota di Fable; sicurezza S9). Le tavole usano i glifi della libreria di icone. Nell'app vanno i marchi ufficiali, salvati come **file dell'app** (nessuna richiesta a siti esterni), `aria-hidden`, 20 × 20, a `--space-2` dal testo. Apple prende il colore del testo del pulsante (`currentColor`). Google tiene i suoi colori, uguali nei due temi, come chiedono le linee guida dei due marchi. Finché i file non sono nel repository: Apple usa l'icona `apple` dello sprite e Google resta senza segno, come in A22. Nessun segno inventato.
5. **Campi al computer alti come sul telefono.** Nelle tavole del computer ogni campo è alto 70. Si usa il `FieldGroup` del telefono (56) per due motivi: la nota di Fable dice «i campi, i pulsanti e i testi sono quelli del Passo 5: non c'è niente di riscritto», e solo così «Crea il tuo account» ci sta con margine a 1280 × 800. Pulsanti alti 52, come nella tavola.
6. **«Torna all'accesso» al computer** in «Crea il tuo account» e in «Conferma la tua mail», dove la tavola non ha un'uscita (R, domanda 10). Stessa forma di `password-e-frase/01`.
7. **La X della nuova password** fa uscire e porta all'accesso (R, domanda 9). Resta la X della tavola, con `aria-label` «Chiudi».
8. **`/accesso/consensi` non è disegnata** (decisione del coordinatore). È ricavata da «Crea il tuo account»: stessa forma, senza i campi, solo le spunte con i loro link (§4.3, legale B2).
9. **Nota di «Questo telefono non è solo mio»** (sicurezza S10, legale N3). La tavola dice «Esci quando chiudi il browser», ma alcuni browser riaprendosi ripristinano la sessione. Il testo nuovo non promette l'uscita (§9). La forma resta quella della tavola.
10. **Messaggio dopo la nuova password, con l'indirizzo** (sicurezza S12). La tavola dice «Nuova password salvata. Sei dentro.». Nell'app il messaggio dice anche con quale account si è entrati (§6.3, §9).
11. **Riga legale anche al computer** (legale B1). La tavola 01 non ce l'ha. Va sotto i pulsanti di Apple e Google (§3.2), perché l'informativa si deve dare prima che il fornitore ci passi i dati. Vale anche per la pagina dell'invito di A22 al computer: la sua specifica si allinea in #555.
12. **Testo della riga legale neutro** (legale N1), sul telefono e al computer. Prima diceva «Continuando accetti…». Nuovo testo in §9: l'accettazione vera resta la spunta.
13. **Nota della terza spunta** (legale N2): si aggiunge «Puoi smettere quando vuoi.» (§9).

## 2. Pezzi nuovi (`richiesta-condivisa`, §10)

### 2.1 Token nuovi

| Variabile                        | Valore                   | Uso                                                              |
| -------------------------------- | ------------------------ | ---------------------------------------------------------------- |
| `--text-titolo-entrata-size`     | `2.25rem` (36)           | frase «La casa, in un posto solo.» sul telefono (misurata)       |
| `--text-titolo-entrata-line`     | `2.5rem` (40)            | idem                                                             |
| `--text-titolo-accesso-size`     | `2.5rem` (40)            | frase della scena al computer (`computer.md`: 700 · 40/46)       |
| `--text-titolo-accesso-line`     | `2.875rem` (46)          | idem                                                             |
| `--text-titolo-accesso-tracking` | `-0.02em`                | tutte e due le frasi (−0,8 px a 40)                              |
| `--size-modulo-accesso`          | `384px`                  | gruppo della metà destra (A22 e A23 lo ottengono con un calcolo) |
| `--color-scena-accesso`          | `var(--color-notte)`     | fondo della metà sinistra, uguale nei due temi (`computer.md`)   |
| `--color-velo-scena`             | `rgba(11, 42, 49, 0.88)` | velo dal basso sulla scena, uguale nei due temi                  |
| `--durata-entrata-marchio`       | `1100ms`                 | entrata: il marchio si disegna (nota di Fable)                   |
| `--durata-entrata-frase`         | `900ms`                  | entrata: la frase sale riga per riga                             |
| `--durata-entrata-foglio`        | `1000ms`                 | entrata: tutto sale e il foglio entra dal basso                  |

A20 usa `.oppure` di A22 (#555, condivisa #879) così com'è e non lo ridefinisce. Usa anche `LegalLine`, con il testo nuovo.

### 2.2 Cornice dell'accesso (`AccessFrame`, `.accesso-cornice`), R C1

È un componente in `src/components/ui/AccessFrame/` e prende il posto di `AuthLayout` e di `.split-onboarding--unico`. Props:

- `phrase`: `{ title, lead }`.
- `back`: un link, un'azione, la chiusura o niente (solo sul telefono).
- `variant`: `"entrata"` solo per `/accesso`, `"pagina"` per tutte le altre.
- `children`: il gruppo.

Lo usano A20, A21, A22 e A23.

**Da 900 px di larghezza, con almeno 600 di altezza:** griglia `minmax(0, 9fr) minmax(0, 7fr)`, `min-height: 100dvh`. A 1280, misurato: scena da 0 a 720, modulo da 720 a 1280.

| Parte                      | Misure e token                                                                                                                                                                                                                                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.accesso-cornice__scena`  | `aria-hidden="true"` con tutto il contenuto, frase compresa (R CA-2). `position: sticky; top: 0; block-size: 100dvh`: resta ferma se la metà destra scorre. Fondo `--color-scena-accesso`; dentro `TodayScene shape="accesso"` (§2.3), il velo, il testo.                                             |
| Velo                       | `::after` dal 55 % dell'altezza al fondo, gradiente verticale da trasparente a `--color-velo-scena`. È nella tavola (le colline scure in basso) e tiene leggibile il testo: non è decorativo.                                                                                                         |
| `.accesso-cornice__testo`  | In basso a sinistra: `inset-inline-start: var(--space-12)`, `inset-block-end: var(--space-12)`, `max-inline-size: calc(var(--size-dialogo) + var(--space-12))` (448).                                                                                                                                 |
| Marchio                    | `Brand mark="barra"` con la scritta, colori `--color-logo-*-notte`, scritta `--color-latte`. Misure in §2.2.1: sono del solo accesso. Non è un link.                                                                                                                                                  |
| Frase                      | `p`, `--space-6` sotto il marchio, 700 `--text-titolo-accesso-*`, `--color-latte`. Va a capo dove lo dice il testo («La casa,» / «in un posto solo.», due `span` a blocco).                                                                                                                           |
| Riga sotto                 | `p`, `--space-4` sotto, 400 `--text-sottotitolo-*`, `--color-latte-2`.                                                                                                                                                                                                                                |
| `.accesso-cornice__modulo` | Fondo `--color-carta`. Gruppo `.accesso-cornice__gruppo` largo `min(var(--size-modulo-accesso), 100% - 2 * var(--space-8))`, centrato nei due sensi (`margin: auto`), `padding-block: var(--space-12)`. Se è più alto della finestra la metà destra scorre e il gruppo parte da `--space-12` in alto. |

Tra 900 e 1279 px le due metà si stringono insieme; il gruppo resta largo 384 finché ci sta. Sotto i 600 px di altezza vale la forma del telefono (D8).

**Fino a 899 px:** `variant="entrata"` diventa `.entrata` (§3.1), `variant="pagina"` diventa `.accesso-pagina` (§5.1). La scena non c'è.

**Movimento al computer:** passando da una pagina della cornice all'altra, il gruppo di destra e il testo della scena cambiano in dissolvenza (`--durata-rapida`); la scena resta ferma. Con il movimento ridotto il cambio è netto.

#### 2.2.1 Marchio dell'accesso (telefono e computer)

Misurato sulle tavole `telefono/avvio/accesso-con-l-entrata.png` e `computer/accesso/01-accesso.png`. «Alto 26» è l'altezza **del segno disegnato**, non di un riquadro che lo contiene. La barra intera (`.marchio__intero`, 123,74 × 26) ha il segno alto 18 e non va usata qui: ingrandirla tutta non basta, perché nelle tavole segno e scritta hanno un rapporto diverso.

| Parte   | Misura                                                         | Come                                                                                                                           |
| ------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Segno   | alto 26, largo 25                                              | `.marchio__segno` (viewBox `15.5 14.5 65 67`, già senza margini), `height: calc(var(--size-icona-l) + var(--space-half))`      |
| Spazio  | 16                                                             | `gap: var(--space-4)`                                                                                                          |
| Scritta | alta 20, larga 98                                              | i soli tracciati delle lettere in un SVG con `viewBox="36.52 5.3 87.02 17.73"`, `height: var(--space-5)`, `fill: currentColor` |
| Gruppo  | largo circa 140 (139,4), alto 26, allineato a sinistra e sotto | `display: flex; align-items: flex-end; justify-content: flex-start`: il fondo delle lettere scende quanto il fondo del segno   |

Vale per `.entrata__marchio` e `.accesso-cornice__marchio` (quest'ultimo anche nelle altre pagine della cornice al computer). Barra laterale, pagine di sistema, manutenzione e splash non cambiano. Il disegno dell'entrata (§3.1) anima i tracciati del segno. Nessun token nuovo.

### 2.3 Scena dell'accesso (`TodayScene shape="accesso"`)

È una forma nuova della scena di F6 (#507, `507-splash-scena-grafica.md` §4 e §A). Stesso componente e stesso ordine di disegno: cielo, astro, collina dietro, casa, collina davanti. `viewBox="0 0 720 800"`, `preserveAspectRatio="xMidYMax slice"`: tra 900 e 1279 px si taglia ai lati e la casa resta in basso al centro. **Il momento è fisso:** sera in chiaro e notte al buio (tavole 01 e 03), a qualunque ora. Come in F6, i colori stanno solo dentro l'SVG. Misure dalla tavola 01, tolleranza 4 px sulle curve:

| Parte           | Forma                                                                                                                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cielo           | `rect` 0 0 720 800, gradiente verticale `#3F4A86` (0) → `#765981` (25 %) → `#965F71` (50 %) → `#81595E` (70 %)                                                                                                                       |
| Sole            | centro 640,549, disco r 74 `#B7A583`, alone r 122 dello stesso colore a opacità 0,35                                                                                                                                                 |
| Collina dietro  | `M0 556 C120 538 240 540 330 558 S560 640 720 616 V800 H0 Z`, `#31515E`                                                                                                                                                              |
| Tetto           | `polygon` 288,554 360,486 432,554, `#0D363D`                                                                                                                                                                                         |
| Casa, finestra  | `rect` 309,554 101 × 85 `#869191`; `rect` 344,582 32 × 31 `#89856D`                                                                                                                                                                  |
| Collina davanti | `M0 662 C180 640 420 650 560 680 S680 700 720 690 V800 H0 Z`, `#1B3C47`                                                                                                                                                              |
| Notte           | cielo `#091C35` → `#122D43` (60 %); niente sole; luna di F6 ingrandita (falce `#EEF2F7` r 56, ombra r 50, centro 470,355); le 14 stelle di F6 (x × 1,85, y × 1,6); colline `#14333F` / `#0E2C35`; casa `#778A8F`, finestra `#86856D` |

La scena è ferma. Il passaggio dalla sera al giorno di «Pronto» è di A21.

### 2.4 Riga di attesa (`ListRow waiting`, `.riga-lista--attesa`)

Esempio: «Manda di nuovo la mail · Puoi chiederla tra 40 secondi». È una `ListRow` 2.0 con `icon="refresh-cw"` (24, `--color-inchiostro`), alta `--size-riga-alta`, dentro `List flush`. È un `button`.

- **In attesa:** `aria-disabled="true"`, non `disabled`, così il fuoco ci arriva e si legge la nota. Titolo 400 `--color-inchiostro-2`. Nota 400 `--text-piccolo-*` `--color-inchiostro-2`, collegata con `aria-describedby`. Niente effetto al mouse né al premuto, niente freccia. Il numero cambia ogni secondo, ma solo nel testo visibile. Quando la riga torna attiva, una regione `aria-live="polite"` nascosta dice «Puoi chiederla di nuovo.»; il conto alla rovescia non viene mai letto.
- **Attiva:** titolo 600 `--color-inchiostro`, niente nota; mouse e premuto come le altre righe 2.0.
- **In corso:** `.spinner` al posto dell'icona, `aria-busy="true"`, stesso titolo.

### 2.5 Consensi (`ConsentGroup`, `.consensi`, `.consenso`), R C4

È un `fieldset.consensi` con una `legend` nascosta, «Consensi». Ogni riga `.consenso` sta a `--space-6` dall'altra. Griglia `var(--size-icona-l) minmax(0, 1fr)`, `gap: var(--space-3)`.

- `Checkbox variant="round"` (24, area 44), allineata alla prima riga del titolo.
- Titolo: `label` 400 `--text-controllo-*` `--color-inchiostro`.
- Nota: 400 `--text-piccolo-*` `--color-inchiostro-2`, `--space-1` sopra, collegata alla casella con `aria-describedby`.
- Link («Informativa» · «Termini»): sotto il titolo, `--space-1` sopra, 600 `--text-controllo-*`, sottolineati (eccezione «in linea» per l'area di tocco); il punto in mezzo è `aria-hidden`, `--color-inchiostro-2`. **I link stanno fuori dalla `label`**: toccandoli si apre la pagina in una scheda nuova (`target="_blank"`, `rel="noopener noreferrer"`, R e S9) e la spunta non cambia.
- I testi delle spunte sono quelli di R, con la nota della terza di §9 (legale N2). Se legale-privacy li cambia, cambia solo il testo: la forma resta e le righe vanno a capo.

## 3. Accesso (`/accesso`)

### 3.1 Telefono (`.entrata`)

| Parte                     | Misure (390 × 844)                                                                                                                                                                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Testa `.entrata__testa`   | `.tema-notte`, fondo `--color-notte`. `padding-block-start: calc(var(--space-16) + var(--space-1) + var(--space-half) + var(--area-sicura-alto))` (70, come A22), `padding-inline: var(--space-6)`. Marchio come §2.2.1.                                                                                      |
| Frase `h1`                | `--space-8` sotto il marchio, 700 `--text-titolo-entrata-*`, tracking `--text-titolo-accesso-tracking`, `--color-latte`, due righe.                                                                                                                                                                           |
| Foglio `.entrata__foglio` | `--space-6` sotto la frase (a 234). Fondo `--color-carta`, raggio in alto `--radius-capsula` (28, misurato), `padding: var(--space-6) var(--space-6) calc(var(--space-4) + var(--area-sicura-basso))`; arriva in fondo alla finestra. Disposto in colonna.                                                    |
| Avviso                    | Se c'è (§3.3), è il primo elemento del foglio, `--space-4` sopra i campi.                                                                                                                                                                                                                                     |
| Campi                     | `FieldGroup` con «La tua mail» e «Password» (`PasswordField`), 2 × 56.                                                                                                                                                                                                                                        |
| Casella del browser       | Solo nel browser, sotto i 900 px (R§4.6, tavola p12-16/02). `ConsentGroup` di una riga sola, senza `legend`: titolo «Questo telefono non è solo mio», nota di §9 (§1.9). `--space-5` sotto i campi.                                                                                                           |
| «Password dimenticata?»   | `Button variant="link"` a sinistra, `--space-3` sotto i campi (`--space-5` sotto la casella, se c'è).                                                                                                                                                                                                         |
| «Entra»                   | `Button` primario a tutta larghezza, `--space-4` sotto.                                                                                                                                                                                                                                                       |
| `.oppure`                 | Su carta (A22 §2.4), `--space-4` sopra e sotto.                                                                                                                                                                                                                                                               |
| Apple, Google             | `Button` secondari 2.0 a tutta larghezza con i marchi di §1.4, distanza `calc(var(--space-2) + var(--space-half))` (10).                                                                                                                                                                                      |
| Righe d'uscita            | `--space-4` sotto Google, centrate, 400 `--text-controllo-*` `--color-inchiostro-2`. Prima riga: «Prima volta qui?» con il link «Crea un account». `--space-3` sotto: «Hai ricevuto un invito?» e, a capo, il link «Apri il link che ti hanno mandato». Link 600 `--color-inchiostro`, sottolineati, area 44. |
| Riga legale               | In fondo (`margin-block-start: auto`, almeno `--space-6`). `LegalLine` 400 `--text-nota-*` `--color-inchiostro-2`, centrata, testo di §9 (§1.12). I link sono 600, sottolineati.                                                                                                                              |

**Testa raccolta.** La nota di Fable dice: «con la tastiera aperta o con un errore la frase si ritira e resta il marchio». Nella tavola il foglio sale a 120.

- Si aggiunge la classe `.entrata--raccolta` quando un campo del foglio ha il fuoco (`:has(.entrata__foglio input:focus)`) o quando c'è un avviso.
- La frase diventa invisibile ma resta l'`h1`: stile «visivamente nascosto», mai `display: none`.
- Il foglio sale a `--space-6` sotto il marchio.
- Il passaggio dura `--durata-normale` con `--curva` e muove solo `transform` e opacità. Con il movimento ridotto è una dissolvenza di 150 ms.

**Entrata, la prima volta su questo apparecchio** (R§4.3, circa 4 s):

1. Il marchio si disegna (`--durata-entrata-marchio`, tracciati con `pathLength` come lo splash di F6).
2. La frase sale riga per riga (`--durata-entrata-frase`): ogni riga parte da `translateY(var(--space-4))` e opacità 0; la seconda parte a metà tempo.
3. Testa e frase salgono al loro posto e il foglio entra dal basso (`--durata-entrata-foglio`).

Sempre con `--curva`, mai rimbalzi. Un tocco o un tasto salta alla fine. I campi sono nel DOM e il lettore di schermo li raggiunge per tutto il tempo (R): niente `inert`. Se il fuoco entra nel foglio, l'entrata salta alla fine. Con il movimento ridotto tutto compare con una dissolvenza di 200 ms. Il rapporto con lo splash è la domanda D-A20-1.

### 3.2 Computer

Cornice di §2.2, frase «La casa, in un posto solo.». Il gruppo contiene:

- L'`h1` «Entra», 700 `--text-titolo-pagina-*` (30/36, come A23).
- Il testo della tavola, 400 `--text-sottotitolo-*` `--color-inchiostro-2`, `--space-2` sotto.
- L'avviso, se c'è, `--space-4` sotto il testo (tavola p12-16/01). Va lì anche l'errore di Apple o Google, che al computer non ha una tavola.
- I campi `--space-4` sotto; poi «Password dimenticata?», «Entra», `.oppure`, Apple e Google, con le distanze del telefono.
- **La riga legale** (§1.11, legale B1): `--space-4` sotto Google, a sinistra, `LegalLine` 400 `--text-nota-*` `--color-inchiostro-2`, testo di §9. Nel DOM viene dopo «Continua con Google».
- «Non hai un account? Creane uno», `--space-5` sotto la riga legale, a sinistra, 400 `--text-corpo-*` `--color-inchiostro-2`; il link è 600 `--color-inchiostro`.

Niente riga dell'invito e niente casella (R§4.2, tavola).

### 3.3 Stati

| Stato                       | Che cosa si vede                                                                                                                                                                                                                |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normale                     | Le tavole. Fuoco iniziale: sul telefono nessuno; al computer nel campo della mail.                                                                                                                                              |
| Campo vuoto, mail sbagliata | Errore sotto il `FieldGroup` (`.campo__errore`, `circle-alert` 16); quel campo prende bordo e fondo rossi e `aria-invalid`; il fuoco va sul campo. Qui il campo si colora perché l'errore è proprio di quel campo. Testi R§4.4. |
| In corso                    | «Entra» mostra lo spinner e «Accesso in corso», `aria-busy`, stessa larghezza. Campi `readonly`; Apple e Google disabilitati.                                                                                                   |
| Mail o password sbagliate   | §1.1, `role="alert"`, testo R§4.4. La password si svuota e il fuoco va sulla password, una volta sola. Sul telefono la testa si raccoglie.                                                                                      |
| Mail non confermata         | Si apre «Conferma la tua mail» (R§4.4, §5).                                                                                                                                                                                     |
| Troppi tentativi            | `Alert variant="info"`, icona `clock`, nello stesso posto, senza azione.                                                                                                                                                        |
| Rete o server               | `Alert variant="errore"`, icona `wifi-off`, «Riprova» a destra (`Button variant="link"`).                                                                                                                                       |
| Apple o Google in corso     | Il pulsante toccato mostra lo spinner e «Accesso con Google in corso» (o Apple), `aria-busy`; «Entra» e l'altro fornitore sono disabilitati. Tornando indietro dal fornitore nessun pulsante resta in caricamento.              |
| Apple o Google non riuscito | Come nella tavola: `Alert` d'errore in cima al foglio, con l'icona `circle-alert` della variante (come tutti gli errori) e «Riprova» a destra. Al ritorno dal fornitore il fuoco va sull'avviso (`tabIndex={-1}`).              |
| Apple o Google annullato    | Nello stesso posto, `Alert variant="info"`, icona `info`, `role="status"`, testo R§4.5, «Riprova».                                                                                                                              |
| Account eliminato           | `Alert variant="ok"` «Il tuo account è stato eliminato.», nello stesso posto, come oggi (#38).                                                                                                                                  |
| Un avviso alla volta        | Il nuovo prende il posto del vecchio.                                                                                                                                                                                           |
| Caricamento                 | La pagina arriva dal server: nessuno scheletro, nessuno spinner a pagina intera.                                                                                                                                                |
| Tema scuro                  | Telefono: la testa notte resta uguale, il foglio usa i ruoli scuri (tavola 08). Computer: scena della notte, metà destra sui ruoli scuri (tavole 03 e p12-16/01 scuro).                                                         |
| Testo al 200 %              | Telefono: tutto va a capo e il foglio scorre con la pagina. Computer: la metà destra scorre, la scena resta ferma, la frase va a capo nei suoi 448.                                                                             |

## 4. Crea il tuo account (`/accesso/crea-account`) e Consensi

### 4.1 Telefono

`.accesso-pagina` (§5.1) con la freccia D verso `/accesso`.

| Parte    | Misure                                                                                                                                                                                                                                                                                                               |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Titolo   | `h1`, `--space-3` sotto la barra (a 70), 700 `--text-titolo-pagina-*`.                                                                                                                                                                                                                                               |
| Testo    | `--space-2` sotto, 400 `--text-sottotitolo-*` `--color-inchiostro-2`.                                                                                                                                                                                                                                                |
| Campi    | `--space-4` sotto: `FieldGroup` con «Il tuo nome», «La tua mail», «Password» (3 × 56). Sotto, «Almeno 8 caratteri» (`.campo__aiuto` 400 `--text-piccolo-*`, `--space-2` sopra, rientro `--space-1`), collegato alla password con `aria-describedby`.                                                                 |
| Consensi | `ConsentGroup` (§2.5) con le tre righe, `--space-5` sotto l'aiuto. All'apertura sono tutte spente (R; la tavola le mostra già compilate).                                                                                                                                                                            |
| Piede    | «Crea account», `Button` primario a tutta larghezza in `.accesso-pagina__piede`: `position: sticky; bottom: 0`, fondo `--color-carta`, `padding-block: var(--space-4) calc(var(--space-6) + var(--area-sicura-basso))`. Quando la pagina gli scorre sotto compare in alto un filo `--border-sottile` `--color-filo`. |

Il pulsante resta spento finché le due spunte necessarie non sono messe (R§5.1, `mn1-12`): aspetto disabilitato del sistema e `aria-describedby` verso il testo nascosto di R.

### 4.2 Computer

Cornice di §2.2, frase «La casa, in un posto solo.». Il gruppo è come sul telefono, con le stesse distanze. «Crea account» sta `--space-6` sotto l'ultimo consenso e non è fisso. «Torna all'accesso» (`Button variant="link"`) sta `--space-3` sotto, a sinistra. A 1280 × 800 il gruppo è alto circa 700 e ci sta; con finestre più basse la metà destra scorre.

### 4.3 Consensi mancanti (`/accesso/consensi`, R§8, scostamento §1.8)

Stessa forma di «Crea il tuo account», senza i campi. Sul telefono è `.accesso-pagina` **senza freccia**, perché non si torna indietro a metà di un'entrata. Al computer è la cornice con «La casa, in un posto solo.».

- `h1` «Ancora un passo» e il testo di §9, con gli stessi stili e le stesse distanze di §4.1.
- Dopo la conferma di un account creato con mail e password (CA-S14b, R§8): `Field` «Il tuo nome» (56, già scritto e modificabile), `--space-4` sotto il testo; i consensi stanno allora `--space-5` sotto il campo. Errori come in §4.4.
- `ConsentGroup`, `--space-6` sotto il testo. **Stesse tre caselle, stessi testi, note e link di «Crea il tuo account»** (legale B2, CA-42b): i link «Informativa» e «Termini» nella prima riga, in una scheda nuova.
- «Continua», pulsante primario: sul telefono nel piede fisso, al computer `--space-6` sotto i consensi. È spento come in §4.1.
- «Esci» (`Button variant="link"`; è l'uscita unica di R, solo `POST`) sotto «Continua», a `--space-3`: centrato sul telefono, dentro il piede; a sinistra al computer.
- Stati:
  - In corso: spinner, «Salvataggio in corso», caselle bloccate.
  - Versione cambiata: `Alert variant="info"` con icona `info` sopra i consensi e il testo di R; le caselle tornano spente e il fuoco va sull'avviso.
  - Rete o server: `Alert` d'errore con `wifi-off` e «Riprova», nello stesso posto; le scelte restano.

### 4.4 Stati di «Crea il tuo account»

| Stato                         | Che cosa si vede                                                                                                                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Errore di un campo            | Compare dopo «Crea account», mai mentre si scrive. Un testo sotto il `FieldGroup`, per il primo campo sbagliato; quel campo diventa rosso e riceve il fuoco. Per la password l'errore prende il posto di «Almeno 8 caratteri». Testi R§5.2. |
| Pulsante spento               | Le due spunte necessarie non sono messe. Nessun errore rosso sulle caselle.                                                                                                                                                                 |
| In corso                      | Spinner e «Creazione dell'account in corso», `aria-busy`; campi `readonly`; caselle e link restano attivi.                                                                                                                                  |
| Rete o server                 | `Alert` d'errore in cima al gruppo, sotto il testo, nella forma di §3.3, testo R§5.2. Il fuoco va sull'avviso; campi e spunte restano come erano.                                                                                           |
| Riuscita, mail già usata, 429 | Si apre «Conferma la tua mail» (§5), sempre uguale (sicurezza S3).                                                                                                                                                                          |
| Tema scuro                    | Cambiano solo i ruoli: tondo pieno `--color-pieno` scuro con il segno `--color-latte`, bordo `--color-filo-campo` scuro.                                                                                                                    |
| Testo al 200 %                | I consensi vanno a capo. Il piede smette di essere fisso e scorre con la pagina (query di contenitore in rem sul `main`, sotto `16rem` di larghezza), così non copre i consensi.                                                            |

## 5. Pagine con l'icona: Conferma la tua mail, Guarda la posta

### 5.1 Telefono (`.accesso-pagina`)

Pagina bianca, `padding-inline: var(--space-6)` più le aree sicure. La barra è alta `--size-tocco` e sta a `calc(var(--space-3) + var(--space-half) + var(--area-sicura-alto))` (14). A sinistra c'è la freccia D (`IconButton` `arrow-left`, «Indietro») o la X (`x`, «Chiudi»), senza titolo.

| Parte  | Misure                                                                                                                                                                                                                                            |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Icona  | `Icon name="mail" size="xl"` (32), `--color-inchiostro`, `aria-hidden`, `--space-6` sotto la barra.                                                                                                                                               |
| Titolo | `h1`, `--space-5` sotto l'icona. Riceve il fuoco all'arrivo (`tabIndex={-1}`), perché la vista cambia senza cambiare indirizzo (R).                                                                                                               |
| Testo  | `--space-3` sotto, 400 `--text-sottotitolo-*` `--color-inchiostro-2`. La mail è 600 nello stesso colore e va a capo senza trattino.                                                                                                               |
| Righe  | `--space-5` sotto il testo, in `List flush`: la riga di attesa (§2.4). In «Conferma la tua mail» segue «Cambia indirizzo» (`ListRow` 2.0, `icon="pencil"`, 600, `arrow`, alta 56), con il filo `--color-filo` tra le due.                         |
| Nota   | 400 `--text-piccolo-*` `--color-inchiostro-2`: `--space-3` sotto «Cambia indirizzo»; in «Guarda la posta» `--space-8` sotto la riga di attesa (misurato).                                                                                         |
| Piede  | `Button` secondario a tutta larghezza, fisso in fondo come in §4.1 ma senza filo. In «Guarda la posta» è «Torna all'accesso». In «Conferma la tua mail» è «Apri la posta», solo nell'app (R§5.3); nel browser il pulsante e il piede non ci sono. |

### 5.2 Computer

Cornice di §2.2: «Succede.» per «Guarda la posta», «La casa, in un posto solo.» per «Conferma la tua mail». Il gruppo è come in `password-e-frase/02`: icona, titolo, testo, righe e nota, con le distanze del telefono. Il pulsante secondario non è fisso e sta `--space-4` sotto la nota. In «Conferma la tua mail» è «Torna all'accesso» (§1.6).

### 5.3 Stati

| Stato                | Che cosa si vede                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Normale              | La riga resta in attesa per 40 secondi (R), poi diventa attiva. Se si arriva da «Mail non confermata» dell'accesso parte già attiva (R§4.4). |
| Rimandata            | `Toast` con i testi di R, icona `check`, `withoutNav`; la riga torna in attesa. Con 429 si vede la stessa cosa (R, S3).                      |
| Errore nel rimandare | `Alert` d'errore con `wifi-off` e «Riprova» al posto della nota, finché non si riprova; la riga torna attiva.                                |
| Cambia indirizzo     | Si torna al modulo (R§5.3).                                                                                                                  |
| Caricamento          | Nessuno: la vista nasce dal modulo.                                                                                                          |
| Testo al 200 %       | La mail va a capo; il piede smette di essere fisso come in §4.4.                                                                             |

## 6. Hai dimenticato la password?, Scegli una nuova password

### 6.1 Telefono

`.accesso-pagina` senza icona:

- `h1` `--space-3` sotto la barra (a 70); testo `--space-2` sotto.
- Un campo solo (`Field` o `PasswordField`, 56), `--space-6` sotto il testo.
- In «Hai dimenticato la password?», «Mandami il link» sta `--space-5` sotto il campo.
- In «Scegli una nuova password», «Almeno 8 caratteri» sta sotto il campo e «Salva la password» `--space-4` sotto l'aiuto.
- Il pulsante sta sotto il campo, non in fondo alla pagina.
- La freccia è in «Hai dimenticato la password?», la X in «Scegli una nuova password».

### 6.2 Computer

Cornice di §2.2: «Succede.» per «Hai dimenticato la password?» e «Quasi fatto.» per «Scegli una nuova password». Il gruppo è come nelle tavole 01, 04 e 05: titolo, testo (`--space-2`), campo (`--space-4`), pulsante (`--space-4`). In «Hai dimenticato la password?» c'è «Torna all'accesso» `--space-6` sotto il pulsante, a sinistra. Al computer non c'è la X.

### 6.3 Stati

| Stato                   | Che cosa si vede                                                                                                                                                                                                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Errore del campo        | Come nella tavola 05: bordo e fondo rossi, `circle-alert` 16 e il testo al posto dell'aiuto; il fuoco resta nel campo. **L'etichetta resta del suo colore** (correzione 6 del Passo 12, anche se la tavola 05 la colora).                                                               |
| In corso                | Spinner, «Invio del link in corso» o «Salvataggio in corso», `aria-busy`, campo `readonly`.                                                                                                                                                                                             |
| Link mandato            | Si apre «Guarda la posta» (§5), sempre uguale (R§6.2).                                                                                                                                                                                                                                  |
| Password salvata        | Si apre Oggi con il `Toast` di §9, che contiene l'indirizzo (§1.10), con l'icona `check` (tavola 07), per 4 secondi (R). Al computer sta in basso al centro, sul telefono sopra la barra in basso. L'indirizzo è 600 (`emphasis` del `Toast`) e va a capo dove serve (`overflow-wrap`). |
| Rete, troppi tentativi  | `Alert` tra il testo e il campo: per la rete d'errore, con `wifi-off` e «Riprova»; per i troppi tentativi `info`, con `clock`. Quello che si è scritto resta.                                                                                                                           |
| Tema scuro, testo 200 % | Cambiano solo i ruoli; tutto va a capo e la pagina scorre.                                                                                                                                                                                                                              |

## 7. Pagine del link della mail e «Mail confermata» (nessuna tavola)

Queste pagine restano, con i testi di oggi (R, domanda 8), nella forma di §5 senza righe: icona, `h1`, testo e un pulsante primario a tutta larghezza `--space-6` sotto il testo (non fisso). Non c'è la freccia, perché ci si arriva dalla mail.

- Icone: `mail` per la conferma e per il recupero; `circle-check` (`--color-ok`) per «Mail confermata».
- L'avviso «In questo browser sei dentro con …» è un `Alert variant="info"` con icona `user-round`, `--space-4` sopra il pulsante.
- Al computer: cornice di §2.2 con «La casa, in un posto solo.» per la conferma e «Quasi fatto.» per il recupero.
- Dopo «Conferma l'indirizzo» di un account creato con mail e password (CA-S14b, R§5.4) si sceglie la password nella forma di §6 («Scegli una nuova password»), poi si passa da `/accesso/consensi` (§4.3). Testi di quella pagina: quelli di R; se servono testi diversi, li scrive l'agente dei contenuti.

## 8. Accessibilità

**Contrasti** (WCAG 2.1, calcolati sui valori dei token):

| Coppia                                                                          | Chiaro            | Scuro           |
| ------------------------------------------------------------------------------- | ----------------- | --------------- |
| `--color-latte` su `--color-notte` (frase e marchio sul telefono)               | 15,11:1           | uguale          |
| `--color-latte` sulla collina dietro (`#31515E`, marchio al computer)           | 8,50:1            | 15,96:1 (cielo) |
| `--color-latte-2` sotto il velo (da `#2A4B56` a `#15363F`, riga della scena)    | da 6,84:1         | 10,86:1         |
| `--color-inchiostro` su `--color-carta`                                         | 15,76:1           | 15,82:1         |
| `--color-inchiostro-2` su `--color-carta` (testi, righe d'uscita, nota, legale) | 5,86:1            | 9,42:1          |
| `--color-latte` su `--color-pieno`                                              | 15,76:1           | 4,82:1          |
| `--color-allerta` su `--color-carta` (errori dei campi)                         | 6,54:1            | come F2         |
| `--color-filo-campo` su `--color-carta` (bordo dei campi, tondo vuoto)          | 3,19:1            | come F2         |
| `--color-ok` su `--color-carta` (icona di «Mail confermata»)                    | 6,49:1            | come F2         |
| Anello: `--color-fuoco` su carta; `--color-latte` sulla testa notte             | 11,86:1 / 15,11:1 | 16,65:1         |

Sono decorativi: la scena, il velo, le linee di `.oppure` e i marchi dei fornitori (il nome è già nel testo del pulsante). Il pulsante spento e la riga in attesa sono controlli disabilitati, esclusi dal criterio 1.4.3; la ragione arriva come testo.

**Struttura e fuoco**

- Un solo `h1`: sul telefono la frase dell'accesso (anche quando la testa è raccolta), al computer «Entra»; nelle altre pagine il titolo. Al computer la scena è tutta `aria-hidden` (R CA-2).
- Ordine del fuoco nell'accesso, telefono: (avviso) → mail → password → occhio → (casella) → «Password dimenticata?» → «Entra» → Apple → Google → «Crea un account» → «Apri il link che ti hanno mandato» → «Termini d'uso» → «Informativa sulla privacy».
- Ordine del fuoco nell'accesso, computer: (avviso) → mail → password → occhio → «Password dimenticata?» → «Entra» → Apple → Google → «Termini d'uso» → «Informativa sulla privacy» → «Creane uno».
- Ordine in «Crea il tuo account»: freccia → nome → mail → password → occhio → casella 1 → «Informativa» → «Termini» → casella 2 → casella 3 → «Crea account» → («Torna all'accesso»). Lo spazio mette e toglie la spunta. In `/accesso/consensi` è uguale, senza freccia e senza campi, e finisce con «Continua» → «Esci».
- Pagine con l'icona: freccia → righe → pulsante. All'arrivo il fuoco va sul titolo.
- Dopo un errore il fuoco sta su un elemento solo: il campo, oppure l'avviso quando l'errore viene da fuori (fornitore, rete).
- Aree di tocco: pulsanti 52; freccia, X e occhio 44; caselle 44; righe 56 e 64; link con l'area di `.btn-link`. I link dei consensi e della riga legale sono «in linea» (eccezione della skill).

## 9. Testi nuovi o diversi (oltre a R)

Vanno in `src/lib/i18n/messages/it.ts`. I testi già scritti in R non si ripetono qui.

| Dove                                         | Testo                                                                                                                                                                            |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Riga legale, telefono e computer (N1)        | «Le regole del servizio sono nei **Termini d'uso**. Come trattiamo i tuoi dati è scritto nell'**Informativa sulla privacy**.» (in grassetto i due link, `/termini` e `/privacy`) |
| Terza spunta, nota (N2)                      | «Facoltativo. Al massimo una al mese. Puoi smettere quando vuoi.»                                                                                                                |
| «Questo telefono non è solo mio», nota (S10) | «Non resti dentro a lungo: ti chiediamo di nuovo la password più spesso.» Prende il posto di «Esci quando chiudi il browser» e non promette l'uscita alla chiusura.              |
| Toast della nuova password (S12)             | «Nuova password salvata. Sei dentro come **{mail}**.» (`{mail}` come `emphasis`)                                                                                                 |
| Consensi: titolo e testo                     | «Ancora un passo» · «Prima di entrare ci servono le prime due spunte. La terza è facoltativa.»                                                                                   |
| Consensi: pulsante e uscita                  | «Continua» · in corso «Salvataggio in corso» · «Esci»                                                                                                                            |
| Riga di attesa, letta quando è pronta        | «Puoi chiederla di nuovo.»                                                                                                                                                       |
| `legend` nascosta                            | «Consensi»                                                                                                                                                                       |
| Freccia / X                                  | `aria-label` «Indietro» / «Chiudi»                                                                                                                                               |
| Titoli del documento                         | `pageTitle` con «Accesso», «Crea il tuo account», «Conferma la tua mail», «Consensi», «Password dimenticata», «Guarda la posta», «Nuova password»                                |

Rivede i testi l'agente dei contenuti: quelli di Fable segnati dalla domanda 78 e quelli nuovi di questa tabella. Legale-privacy rivede anche la riga legale, le spunte e la nota del telefono condiviso. Se cambiano le parole, la forma non cambia. La terza spunta riguarda solo le nuove funzioni dell'app, non le offerte (decisione del coordinatore): se un giorno includerà offerte, cambiano il testo e la richiesta di consenso, non la forma.

## 10. Richieste condivise

1. I token di §2.1 in `src/app/globals.css` e `docs/agenti/design/token.css` (stessi valori nei tre blocchi) e in `riferimento/token.md`.
2. `AccessFrame` (§2.2, R C1): `.accesso-cornice*`, `.entrata*`, `.accesso-pagina*`. Dipende da `TodayScene` di F6 (#507). Se F6 non è ancora unita, `AccessFrame` nasce con `TodayScene` nella sola forma `accesso` e F6 aggiunge poi le altre. Lo decide il coordinatore, insieme a #879 di A22.
3. `TodayScene shape="accesso"` (§2.3).
4. `ListRow waiting` (§2.4).
5. `ConsentGroup` (§2.5, R C4), usato anche per «Questo telefono non è solo mio».
6. I marchi di Apple e Google come file dell'app (§1.4, S9) e una prop del `Button` per mostrarli (`brandMark="apple" | "google"`). I file ufficiali li prende chi fa la condivisa dalle pagine dei due marchi, senza modificarli.
7. `LegalLine` con il testo di N1 (§9), usata sul telefono e al computer (anche da A22).
8. Le classi vanno in `src/app/components.css`, solo in aggiunta, con gli esempi in galleria scritti con i testi dell'app e le voci in `riferimento/componenti.md`. Nessuna icona nuova nello sprite: `mail`, `refresh-cw`, `pencil`, `x`, `arrow-left`, `apple`, `circle-check`, `circle-alert`, `wifi-off`, `clock`, `info`, `user-round` e `check` ci sono già.

## 11. Che cosa cambia nel codice di oggi (solo aspetto)

- `AuthLayout`, `.split-onboarding--unico`, `Stickers` e `Claim` sono sostituiti da `AccessFrame` e dalla scena.
- `AccessScreen` perde il selettore «Entra · Registrati», i sopratitoli («Benvenuto», «Registrazione», «Accesso con la mail») e `HintList`.
- `ForgotScreen`, `NewPasswordScreen`, `ConfirmLinkScreen` e `ConfirmedScreen` prendono le forme di §5, §6 e §7.
- Spec e riferimenti visivi da aggiornare: l'elenco di R§12, più `split-onboarding`, `adesivi` e `intestazione__sopra`.

## 12. Domande

- **D-A20-1 · Entrata e splash** (al coordinatore, non bloccante). Lo splash di F6 copre anche `/accesso`, quindi la prima volta ci sarebbero due animazioni di fila (circa 7 s). **Default:** quando l'entrata è da fare, lo splash su `/accesso` non parte. Le volte dopo c'è lo splash di F6 e l'accesso è fermo.
- **Domande di R viste dal design:** la 1 ha la sua forma in §4.3; la 2, 3, 4, 9 e 10 in §1, §3.1 e §5.1; la 8 in §7; la 11 non cambia la forma. Non ci sono domande nuove oltre a D-A20-1.
