# #555 · A22 Invito ricevuto: «Marco ti aspetta», scaduto, «Scegli il tuo colore» · specifica grafica

Designer, 20/12/2026. Qui c'è solo quello che le tavole non dicono. Comportamento, rotte, dati e chiavi dei testi sono nel requisito, `docs/specifiche/555-invito-ricevuto.md` (citato con «R»): dove i due file si contraddicono vale il requisito, e il designer corregge questo.

**Tavole** (vale il passo più recente, misure lette sulle PNG divise per 2, tolleranza 2 px):

| Pagina                 | Telefono                                                                                                                                                       | Computer                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| «Marco ti aspetta»     | `telefono/avvio/marco-ti-aspetta.png` (Passo 5, app) e `computer/pagine-senza-account/08-telefono-l-invito.png` (Passo 11, browser)                            | `computer/pagine-senza-account/11-computer-l-invito.png` |
| «Scegli il tuo colore» | `telefono/avvio/scegli-il-tuo-colore.png` e `computer/pagine-senza-account/09-telefono-il-tuo-colore.png`                                                      | nessuna: ricavata (§4.3)                                 |
| Invito scaduto         | **non è di A22.** `avvio/l-invito-e-scaduto.png` (Passo 5) è superata dal Passo 7: vale la pagina «Link scaduto» di A23 (`556-pagine-sistema-grafica.md` §3.4) | idem, tavola 12                                          |

## 1. Differenze dichiarate rispetto alle tavole

1. **Pulsante pieno al computer:** `--color-pieno` (non `#0F3D44`, che resta passaggio del mouse e premuto), come in A23 §1.
2. **Colori presi in «Scegli il tuo colore»:** la tavola li disegna in tinta senza iniziale. Si usa `ColorChoice` così com'è nel codice (variante con i nomi, #618, regola del pallino del Passo 16): nessun aspetto inventato qui. La tavola del browser (09) ha 8 colori: nell'app sono 10, come in `547-profilo-figlio-grafica.md`.
3. **Testo secondario sopra notte:** nella tavola `#C4CCCD`–`#C9D0D2`; si usa `--color-latte-2` (`#D5DEDC`), che ha già questo ruolo. Anche il cerchio tratteggiato del posto vuoto (`#B6BFC1`) è `--color-latte-2`.
4. **Altri membri del Nest:** la pagina di oggi mostra le iniziali di tutti. La tavola, e la nota della 08 («solo chi invita»), mostrano solo chi invita e il posto vuoto: si toglie il gruppo di avatar.
5. **Il posto vuoto «respira»** (nota di Fable, 2,4 s): solo con l'opacità, mai con la scala (regola «niente rimbalzi» della skill). Con movimento ridotto è fermo.

## 2. Pezzi nuovi (`richiesta-condivisa`, §8)

### 2.1 Token nuovi, uguali nei due temi (fondo di marca, non cambiano al buio)

| Variabile                  | Valore    | Uso                                              | Contrasto                      |
| -------------------------- | --------- | ------------------------------------------------ | ------------------------------ |
| `--color-notte-superficie` | `#213D43` | riquadro del messaggio sopra `--color-notte`     | latte 11,58:1 · latte-2 8,44:1 |
| `--color-notte-filo`       | `#40585E` | linee di «oppure» sopra notte (decorative)       | 2,00:1, solo decorativo        |
| `--color-notte-bordo`      | `#A2AEB0` | bordo dei pulsanti secondari sopra notte         | 6,63:1 su notte (≥ 3:1)        |
| `--durata-respiro`         | `2400ms`  | un respiro del posto vuoto (andata e ritorno)    | —                              |
| `--size-avatar-tetto`      | `84px`    | pallino sotto il tetto, filo compreso (misurato) | —                              |
| `--size-avatar-anteprima`  | `96px`    | pallino grande di «Scegli il tuo colore»         | —                              |
| `--size-pallino-colore`    | `56px`    | pallino della scelta colore grande               | —                              |
| `--size-tetto-larghezza`   | `242px`   | arco del tetto                                   | —                              |
| `--size-tetto-altezza`     | `195px`   | arco del tetto                                   | —                              |

Il testo sopra il pulsante chiaro è `--color-adesso-testo` (`#10262A`, uguale nei due temi, ruolo «testo sopra i fondi chiari fissi»): mai `--color-pieno` o `--color-inchiostro`, che al buio cambiano.

### 2.2 Tetto della casa (`HouseArch`, `.tetto-casa`)

La scena delle schermate notte del primo avvio (nota di Fable: «l'arco del marchio fa da tetto»). Nasce qui e la riusano A21 «Stiamo preparando» e «Pronto» (#554).

- `div.tetto-casa`, `aria-hidden="true"`, `position: relative`, `inline-size: var(--size-tetto-larghezza)`, `block-size: var(--size-tetto-altezza)`, centrato.
- Arco: SVG `viewBox="0 0 242 195"`, tracciato `M4 191 V121 A117 117 0 0 1 238 121 V191`, `fill: none`, `stroke: var(--color-logo-a-notte)`, `stroke-width: var(--space-2)` (8), `stroke-linecap: round`.
- Posti: `.tetto-casa__posti`, fila centrata in orizzontale, centro dei pallini a 108 dall'alto dell'arco; distanza tra i pallini `calc(var(--space-2) + var(--space-half))` (10).
- Persona: `Avatar` con la classe `.membro-<codice>`, `.tetto-casa__persona`: `--size-avatar-tetto` con bordo `--border-evidenza` (3) `--color-latte` dentro la misura, ombra `--shadow-disco`, iniziale 700 `--text-avatar-xl-size` `--c-iniziale`.
- Posto vuoto: `.tetto-casa__vuoto`, stessa misura, bordo `--border-evidenza` tratteggiato `--color-latte-2`, fondo trasparente. Variante `--respira`: `animation` sull'opacità da 1 a `--opacity-passato`, durata `--durata-respiro`, `ease-in-out`, infinita, alternata (mezzo respiro per verso). `prefers-reduced-motion: reduce` → nessuna animazione.
- Varianti per A21 (non usate qui): più persone su due file, filo tratteggiato per chi non è ancora entrato. Le definisce la specifica di A21 sulla stessa classe. La versione spenta (R, C2) non serve: A23 usa `SystemPage`, senza tetto.
- Il colore di chi invita arriva da `inviter_color` (R§7, R2).

### 2.3 Pulsanti sopra notte

Modificatore `.btn--su-notte` per i pulsanti 2.0 (`Button` prop `onNight`), solo dentro `.tema-notte`:

| Pulsante                    | Normale                                                                                                        | Mouse e premuto                  |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| primario `.btn--su-notte`   | fondo `--color-latte`, testo 600 `--text-controllo-*` `--color-adesso-testo`                                   | fondo `--color-latte-2` (11,6:1) |
| secondario `.btn--su-notte` | fondo trasparente, bordo `--border-sottile` `--color-notte-bordo`, testo `--color-latte`, icona `currentColor` | fondo `--color-notte-superficie` |

Alti `--size-azione` (52, `min-height`), raggio `--radius-pulsante`, a tutta larghezza. Disabilitato e caricamento come gli altri pulsanti; lo spinner prende `currentColor`. Anello del fuoco `--color-latte` (regola dei fondi scuri). I vecchi `chiaro` restano per le pagine non rifatte.

### 2.4 Separatore «oppure» (`.oppure`)

`p.oppure`, griglia `minmax(0, 1fr) auto minmax(0, 1fr)` con `gap: var(--space-6)`; le due linee sono `::before` e `::after` alti `--border-sottile`; testo 400 `--text-corpo-*`. Sopra notte: linee `--color-notte-filo`, testo `--color-latte-2`. Su carta (computer): linee `--color-filo`, testo `--color-inchiostro-2`. Il testo «oppure» si legge; le linee sono decorative. Se A20 definisce prima lo stesso separatore, vale quello.

### 2.5 Messaggio di chi invita (`.messaggio-invito`)

`figure.messaggio-invito`: griglia `auto minmax(0, 1fr)`, `gap: var(--space-3)`, `padding: var(--space-4)`, raggio `--radius-xl`, fondo `--color-notte-superficie` (sopra notte) o `--color-carta-2` (computer). Pallino `Avatar` `--size-avatar-m` (32) con la classe del colore di chi invita. A destra `figcaption` con il nome, 600 `--text-nota-*` (`--color-latte-2` / `--color-inchiostro`), e `blockquote` con il messaggio, 400 `--text-corpo-*` (`--color-latte` / `--color-inchiostro`), su una sola riga logica (a capo tolti, `oneLine`), senza virgolette (tavola).

### 2.6 Scelta colore grande (`.scelta-colore--grandi`)

Modificatore di `.scelta-colore--nomi` (`ColorChoice` prop `size="grande"`): `grid-template-columns: repeat(4, minmax(0, 1fr))`, `gap: var(--space-5) var(--space-0)`; pallino `--size-pallino-colore` (56); nome 400 `--text-piccolo-*`. Tutto il resto (anello, spenti, nomi accessibili, frecce) come `--nomi`. Area di tocco: il pulsante è largo una colonna (85) e alto 80: sopra 44.

### 2.7 Tacche centrate (`.tacche-passi--centro`)

`.tacche-passi` con `grid-auto-columns: calc(var(--space-8) + var(--space-1))` (36), `gap: var(--space-1)` (misurato 6, tolleranza), centrata nella barra. Tacca spenta `--color-scheletro` (decorativa, 1,31:1), fatta `--color-pieno`. Il gruppo ha `role="img"` e `aria-label` «Passo 1 di 2». Al computer le tacche tornano a tutta larghezza del gruppo (forma del primo avvio, `computer/accesso/05`).

## 3. «Marco ti aspetta» (`/invito`)

### 3.1 Telefono (fino a 899 px, e sotto 600 px di altezza)

Pagina `.tema-notte`, fondo `--color-notte` a tutta altezza (`min-height: 100dvh`), colonna larga al massimo `--size-dialogo`, centrata, con margini `--grid-margine-mobile` più le aree sicure.

| Parte               | Misure (390 × 844)                                                                                                                                                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tetto               | `padding-block-start: calc(var(--space-16) + var(--space-1) + var(--space-half) + var(--area-sicura-alto))` (70). Una persona (chi invita) e il posto vuoto `--respira`.                                                                                                                                            |
| Titolo `h1`         | `--space-6` sotto il tetto. 700 `--text-titolo-pagina-*` (30/36, −0,02em), `--color-latte`. A capo prima di «in» (due `span` a blocco), allineato a sinistra.                                                                                                                                                       |
| Messaggio           | `--space-5` sotto il titolo, §2.5 sopra notte.                                                                                                                                                                                                                                                                      |
| Azioni              | Spinte in fondo (`margin-block-start: auto`), mai a meno di `--space-6` dal messaggio (tavola 08). «Entra con la mail» primario su notte; `.oppure` con `--space-4` sopra e `--space-3` sotto; «Entra con Apple» e «Entra con Google» secondari su notte, distanza `calc(var(--space-2) + var(--space-half))` (10). |
| Nota della scadenza | `--space-4` sotto Google, 400 `--text-piccolo-*`, `--color-latte-2`, centrata. In fondo `calc(var(--space-8) + var(--area-sicura-basso))`.                                                                                                                                                                          |

Glifi: «Entra con Apple» con l'icona `apple` dello sprite (come oggi); per Google lo sprite non ha un segno e oggi il pulsante è senza icona: resta così finché il requisito non porta i marchi ufficiali (nota generale di Fable). Nessuna icona inventata.

**Riga legale** (R§2.1, domanda 2: resta finché A20 non decide): sotto la nota a `--space-2`, `LegalLine` 400 `--text-nota-*` `--color-latte-2`, centrata, link `.legale__link` (eccezione «in linea» per l'area di tocco). Al computer: `--color-inchiostro-2`, allineata a sinistra.

**Browser o app.** La seconda frase della nota c'è sempre per ora (R, domanda 6); quando esiste il modulo nativo, nell'app resta solo la prima. Lo spazio non cambia: la nota va a capo da sola.

### 3.2 Computer (da 900 px e alta almeno 600)

Due metà dell'accesso (A20 #553, come A23 §3.4):

- **Sinistra:** la scena di A20 con la frase: `p` 700 «Marco ti aspetta in Casa Bianchi.» (titolo dell'accesso, 40/46) e la riga sotto «Calendario, spesa e cose da fare di tutti: nello stesso posto.». Non è un titolo. Al buio la scena della notte (D7).
- **Destra** (a 1280 da 720 a 1280, fondo `--color-carta`): gruppo largo `calc(var(--size-dialogo) - var(--space-4))` (384), centrato nei due sensi (a 1280 × 800 da 167 a 634).
  - `h1` «Entra in Casa Bianchi», 700 `--text-titolo-pagina-*`, `--color-inchiostro`.
  - Testo 400 `--text-sottotitolo-*` (17/25), `--color-inchiostro-2`, `--space-2` sotto.
  - Messaggio §2.5 su `--color-carta-2`, `--space-4` sotto il testo.
  - «Entra con la mail» `Button` primario 2.0, `--space-4` sotto il messaggio; `.oppure` su carta con `--space-4` sopra e sotto; Apple e Google `Button` secondari 2.0, distanza 10 come sul telefono.
  - Nota 400 `--text-piccolo-*`, `--color-inchiostro-2`, allineata a sinistra, `--space-3` sotto Google.
- Tra 900 e 1279 la metà destra si stringe; il gruppo resta 384 finché ci sta, poi prende la metà meno `--space-8` per lato.

### 3.3 Stati

| Stato                               | Che cosa si vede                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normale                             | Le tavole.                                                                                                                                                                                                                                                                                                                                                                    |
| Senza messaggio                     | Niente riquadro. Telefono: le azioni restano in fondo. Computer: «Entra con la mail» a `--space-4` dal testo.                                                                                                                                                                                                                                                                 |
| Chi ha invitato non c'è più         | Nel tetto solo il posto vuoto, centrato e senza respiro. Testi §3.5. Niente riquadro (il messaggio è di chi non c'è).                                                                                                                                                                                                                                                         |
| Nome del Nest o messaggio lunghi    | Vanno a capo; la parola più larga della colonna si spezza senza trattino (#327). Sul telefono la pagina scorre; le azioni non sono fisse.                                                                                                                                                                                                                                     |
| Ultimo giorno                       | Solo il testo della nota cambia (`expiryLead`, §3.5).                                                                                                                                                                                                                                                                                                                         |
| Caricamento                         | Telefono: fondo notte, tetto con il posto vuoto fermo, scheletri `--notte` per il titolo (due barre 30 alte, la seconda corta), il riquadro (alto 90, raggio `--radius-xl`) e tre pulsanti (alti 52, raggio `--radius-pulsante`). Computer: scena senza frase e gli stessi scheletri a destra. `aria-busy="true"` e «Caricamento in corso». Niente spinner.                   |
| Accesso con Apple o Google in corso | Il pulsante toccato: spinner prima del testo, «Accesso con Apple in corso» / «Accesso con Google in corso», `aria-busy`, stessa larghezza. Gli altri due pulsanti disabilitati.                                                                                                                                                                                               |
| Errore o annullamento del fornitore | `Alert` 2.0 sopra «Entra con la mail» (telefono: in cima alle azioni; computer: tra messaggio e pulsante), con «Riprova». Errore: `variant="errore"`, `role="alert"`; annullato: `variant="info"`, `role="status"`. Sopra notte il riquadro resta chiaro (regola `.tema-notte .avviso`). Al ritorno dal fornitore il fuoco va sull'avviso. Testi di oggi (`accessErrorText`). |
| Torna indietro dal fornitore        | Nessun pulsante resta in caricamento (`pageshow`).                                                                                                                                                                                                                                                                                                                            |
| Invito scaduto                      | Pagina «Link scaduto» di A23, variante invito. Revocato, già usato, sconosciuto: variante senza nome di A23.                                                                                                                                                                                                                                                                  |
| Già in un altro Nest                | Testi di oggi (R§2.3) nella forma `SystemPage` di A23 (§2 di 556) al posto della schermata notte di `InviteEnded`: sopratitolo, titolo, testo, pulsante (§3.5). Al computer due metà come il link scaduto, icona `users` al posto del sopratitolo. Se A23 non è ancora unita: `InviteEnded` `other-nest` com'è.                                                               |
| Accesso fatto e senza Nest          | Non si vede: si va al colore (R§2.3). Con `?da=colore` la pagina normale, senza rimando.                                                                                                                                                                                                                                                                                      |
| Errore nel leggere l'invito         | `OnboardingError` com'è (R§2.3), cookie invariato. Quando A23 sostituisce la pagina d'errore del primo avvio, vale quella.                                                                                                                                                                                                                                                    |
| Disabilitato                        | Solo i pulsanti durante un accesso in corso.                                                                                                                                                                                                                                                                                                                                  |
| Tema scuro                          | Telefono identico (fondo di marca e token §2.1 invariati). Computer: metà destra con i ruoli scuri, scena della notte.                                                                                                                                                                                                                                                        |
| Testo al 200 %                      | Tutto va a capo nella colonna, la pagina scorre; il tetto resta della sua misura. Mai scorrimento orizzontale.                                                                                                                                                                                                                                                                |

### 3.4 Movimento

Il respiro del posto vuoto (§2.2) parte quando la pagina è pronta; nessun'altra animazione d'entrata (la pagina arriva dal server; lo splash di F6 la copre se si apre l'app).

### 3.5 Testi nuovi o diversi da oggi

`{nome}` = chi invita, `{casa}` = nome del Nest, come salvati.

| Dove                                          | Testo                                                                                                                                               |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Titolo, telefono                              | «{nome} ti aspetta» / «in {casa}» (tavola)                                                                                                          |
| Titolo, telefono, senza chi ha invitato       | «Ti aspettano» / «in {casa}» (come oggi)                                                                                                            |
| Titolo, computer                              | «Entra in {casa}» (tavola 11)                                                                                                                       |
| Testo, computer                               | «{nome} ti ha tenuto un posto. Scegli come entrare: ci vuole un minuto.» (tavola)                                                                   |
| Testo, computer, senza chi ha invitato        | «Ti hanno tenuto un posto. Scegli come entrare: ci vuole un minuto.»                                                                                |
| Frase della scena, computer                   | «{nome} ti aspetta in {casa}.» · senza nome «Ti aspettano in {casa}.» · riga sotto «Calendario, spesa e cose da fare di tutti: nello stesso posto.» |
| Pulsanti                                      | «Entra con la mail», «Entra con Apple», «Entra con Google» · separatore «oppure»                                                                    |
| Nota, browser del telefono                    | «Invito valido ancora 6 giorni. Non serve scaricare niente: puoi restare nel browser.»                                                              |
| Nota, computer                                | «Invito valido ancora 6 giorni. Preferisci il telefono? Apri lo stesso link da lì.»                                                                 |
| Nota, app (con il modulo nativo)              | «Invito valido ancora 6 giorni.» (prima frase con `expiryLead`: anche «fino a domani alle 18:00», «fino a oggi alle 18:00»)                         |
| Nome nascosto prima del messaggio             | `figcaption` visibile «{nome}»; il `blockquote` ha prima, nascosto, «Messaggio di {nome}:»                                                          |
| Già in un altro Nest: sopratitolo (nuovo)     | «Invito» (al computer l'icona `users`, `aria-hidden`)                                                                                               |
| Già in un altro Nest: titolo, testo, pulsante | di oggi: «Sei già in un altro Nest.», «Con un account per ora si sta in un solo Nest. Il Nest in cui sei resta com'è.», «Vai a Oggi»                |
| Titolo del documento                          | `pageTitle("Invito")` (senza nomi: resta nella cronologia), come oggi                                                                               |

## 4. «Scegli il tuo colore» (`/invito/colore`)

### 4.1 Telefono

Pagina bianca (`--color-carta`), Componenti 2.0, margini 24.

| Parte          | Misure                                                                                                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Barra          | Alta `--size-tocco` a 14 dall'alto (più l'area sicura): freccia indietro D a sinistra (area 44, verso `/invito?da=colore`), tacche centrate §2.7 (`Steps` 1 di 2), niente a destra.                                                   |
| Pallino grande | `--space-5` sotto la barra (a 80). `Avatar` `--size-avatar-anteprima` (96) con l'iniziale di chi entra, 700 `--text-numero-m-*`, `--c-iniziale`; segue il colore scelto. `aria-hidden` (il colore si legge nel gruppo).               |
| Titolo `h1`    | `--space-5` sotto. «Scegli il tuo colore», 700 `--text-titolo-pagina-*`.                                                                                                                                                              |
| Testo          | `--space-2` sotto. 400 `--text-sottotitolo-*`, `--color-inchiostro-2`.                                                                                                                                                                |
| Colori         | `--space-8` sotto il testo. `ColorChoice` §2.6, 10 colori nell'ordine base (non «scelto prima»: la tavola tiene l'ordine fisso). `aria-label` «Il tuo colore».                                                                        |
| Aiuto          | `--space-6` sotto l'ultima riga. 400 `--text-piccolo-*`, `--color-inchiostro-2`. Collegato al gruppo con `aria-describedby`.                                                                                                          |
| Continua       | `Button` primario a tutta larghezza, in fondo alla pagina (`margin-block-start: auto`, almeno `--space-6` sopra), `calc(var(--space-6) + var(--area-sicura-basso))` dal fondo. Non è fisso: con il testo grande scorre con la pagina. |

### 4.2 Movimento

Al cambio di colore il fondo del pallino grande passa in `--durata-rapida` con `--curva` (solo `background-color`); con movimento ridotto cambia subito. L'anello del colore scelto non si anima.

### 4.3 Computer (ricavato, nessuna tavola)

Forma dei passi del primo avvio al computer (`computer/accesso/04`, `05`): due metà.

- **Sinistra:** la scena di A20 con la stessa frase di §3.2 (chi entra ha appena visto quella pagina: la scena non cambia).
- **Destra:** gruppo largo 384, centrato nei due sensi. In cima le tacche a tutta larghezza del gruppo (due), poi pallino grande, titolo, testo, colori, aiuto come sul telefono (stesse misure e distanze). Niente freccia indietro: piede con «Indietro» (`Button` secondario con `href`, a sinistra, verso `/invito?da=colore`) e «Continua» (`Button` primario, a destra, largo quanto il testo), `--space-8` sotto l'aiuto.
- A 1280 × 800 il gruppo è alto circa 690: ci sta. Sotto 760 px di altezza il gruppo parte da `--space-8` in alto e la metà destra scorre; la scena resta ferma.

### 4.4 Stati

| Stato                                     | Che cosa si vede                                                                                                                                                                                                  |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normale                                   | Il colore dato da chi invita è già scelto (anello); i colori di altri sono spenti.                                                                                                                                |
| Colore dell'invito già preso all'apertura | Caso non coperto dal requisito (raro: il colore è riservato all'invitato). Nessun colore scelto, pallino grande `--color-membro-neutro` con l'iniziale; testo §4.5. «Continua» attivo (errore all'invio).         |
| Chi ha invitato non c'è più               | Testo §4.5.                                                                                                                                                                                                       |
| Caricamento                               | Barra vera (freccia e tacche), scheletri: cerchio 96, titolo (una barra 30), testo (due barre 17, la seconda corta), 10 cerchi 56 con le barre dei nomi, pulsante 52. `aria-busy` e «Caricamento in corso».       |
| «Continua» senza colore                   | Errore sotto il gruppo, al posto dell'aiuto (`.campo__errore` con `circle-alert` 16, `aria-invalid` sul gruppo): «Scegli un colore per continuare.»; fuoco sul primo colore libero (R§3.3); sparisce alla scelta. |
| Salvataggio in corso                      | «Continua» con spinner, stesso testo, `aria-busy`, fino al cambio di pagina; gruppo `busy` (resta attivo, le frecce tengono il fuoco); freccia indietro e «Indietro» disabilitati.                                |
| Colore preso nel frattempo                | `Alert` d'errore 2.0 a `--space-4` sopra «Continua» (§4.5), `role="alert"`; quel colore diventa spento; torna scelto il colore dell'invito se libero, altrimenti nessuno (R§3.3); il fuoco resta su «Continua».   |
| Rete o server                             | Stesso posto, con «Riprova» (`.btn-link` dentro l'avviso; icona `wifi-off` per la rete, `circle-alert` per il server). «Riprova» rifà «Continua» e mostra lo spinner su «Continua».                               |
| Nest pieno                                | Stesso posto, `HOUSEHOLD_FULL_MESSAGE`, senza «Riprova»; «Continua» e tutti i colori disabilitati.                                                                                                                |
| Successo                                  | `/onboarding/calendario`, «Passo 2 di 2» (R§3.5). Nessun toast.                                                                                                                                                   |
| Tema scuro                                | Solo ruoli: fondo `--color-carta` scuro, pallini `--c` e spenti `--c-spento` come `ColorChoice`, pieno `#1F7D8A` con latte.                                                                                       |
| Testo al 200 %                            | I nomi dei colori vanno a capo dentro la colonna; il gruppo resta a 4 colonne; la pagina scorre.                                                                                                                  |

### 4.5 Testi

`{colore}` con l'articolo da `colorWithArticle` («il glicine», «la menta», «l'ambra»).

| Dove                                                     | Testo                                                                                                                                                                                           |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Testo                                                    | «{nome} ha scelto per te {colore}: puoi tenerlo o cambiarlo.» (tavola; «tenerla» se il colore è femminile: «la menta: puoi tenerla o cambiarla»)                                                |
| Testo, senza chi ha invitato                             | «È stato scelto per te il glicine: puoi tenerlo o cambiarlo.» / «È stata scelta per te la menta: puoi tenerla o cambiarla.» (R§3.1; il designer li conferma, domanda 8)                         |
| Testo, colore dell'invito già preso all'apertura (nuovo) | «{Il colore} che ti avevano dato ora è di qualcun altro: scegline un altro.» («Il glicine che ti avevano dato…», «L'ambra che…»). Nessun colore scelto, pallino grande `--color-membro-neutro`. |
| Aiuto                                                    | «I colori spenti sono già di qualcun altro.» (tavola; sostituisce `colorHelp`)                                                                                                                  |
| Errore del gruppo                                        | «Scegli un colore per continuare.»                                                                                                                                                              |
| Colore preso nel frattempo                               | «{nome} ha appena preso {il colore}. Scegli un altro colore.» · senza nome «Qualcuno ha appena preso questo colore. Scegline un altro.» (R§3.3)                                                 |
| Rete                                                     | «Non siamo riusciti ad andare avanti. Controlla la connessione e riprova.» + «Riprova»                                                                                                          |
| Server                                                   | «Non siamo riusciti ad andare avanti per un problema nostro. Riprova tra qualche minuto.» + «Riprova»                                                                                           |
| Tacche                                                   | `aria-label` «Passo 1 di 2»                                                                                                                                                                     |
| Freccia indietro / piede                                 | `aria-label` «Indietro» / «Indietro», «Continua»                                                                                                                                                |
| Titolo del documento                                     | `pageTitle("Scegli il tuo colore")`, come oggi                                                                                                                                                  |

## 5. Accessibilità

**Contrasti** (WCAG 2.1 sui valori dei token):

| Coppia                                                            | Rapporto                           |
| ----------------------------------------------------------------- | ---------------------------------- |
| `--color-latte` su `--color-notte` (titolo, pulsanti secondari)   | 15,11:1                            |
| `--color-latte-2` su `--color-notte` (nota, «oppure»)             | 11,02:1                            |
| `--color-latte` / `--color-latte-2` su `--color-notte-superficie` | 11,58:1 / 8,44:1                   |
| `--color-adesso-testo` su `--color-latte` / `--color-latte-2`     | 15,76:1 / 11,6:1                   |
| `--color-notte-bordo` su `--color-notte` (bordo del controllo)    | 6,63:1                             |
| Iniziale `--c-iniziale` su corallo                                | 5,64:1 (tutti i colori: da 4,55:1) |
| `--color-inchiostro-2` su `--color-carta` / `--color-carta-2`     | 5,86:1 / 5,40:1                    |
| `--color-latte` su `--color-pieno` (chiaro / scuro)               | 15,76:1 / 4,82:1                   |
| Anello `--color-latte` su notte · `--color-fuoco` su carta        | 15,11:1 · 11,86:1                  |

Decorativi, sotto 3:1 e mai unico segno: `--color-notte-filo` (2,00:1), tacca spenta (1,31:1), posto vuoto. Il nome dei colori spenti a `--opacity-disabilitato` è parte di un controllo disabilitato (esclusa da 1.4.3) e il nome accessibile dice «già di …».

**Struttura e fuoco**

- Un solo `h1` per pagina. Al computer la frase della scena è un `p`; la scena e il tetto sono `aria-hidden`.
- «Marco ti aspetta», ordine del fuoco: (avviso, se c'è) → «Entra con la mail» → Apple → Google → link della riga legale. Telefono e computer uguali.
- «Scegli il tuo colore»: freccia indietro → gruppo dei colori (un solo arresto, frecce dentro, spenti saltati, `ColorChoice`) → (avviso con «Riprova», se c'è) → «Continua» (CA-39). Computer: tacche (non prendono il fuoco) → colori → «Indietro» → «Continua» (l'ordine del piede è quello visivo).
- Aree di tocco: pulsanti 52; freccia 44; pallini dei colori 85 × 80. Nessuna area si sovrappone.
- Il pallino grande non annuncia il cambio (è `aria-hidden`): il colore scelto lo dice il gruppo (`aria-checked`).

## 6. Che cosa cambia nel codice di oggi (solo aspetto)

- `InviteWelcome`: da notte con avatar di tutti, Apple e Google chiari e «Usa la mail» link, a §3 (mail primaria, «oppure», Apple e Google secondari). Al computer da `split-onboarding` alle due metà di A20.
- `InviteSkeleton`, `InviteColorSkeleton`: forme nuove (§3.3, §4.4).
- `InviteColor`: dalla scheda `anteprima-avatar` con «Ciao {nome}», «Per l'account» e «Esci» alla forma di §4; `ColorChoice` grande, ordine base.
- `src/app/onboarding/calendario/page.tsx`: le tacche di chi entra con l'invito diventano due (R§3.5), stessa forma `.tacche-passi--centro`.
- `InviteEnded`: la variante «scaduto» passa ad A23; «altro Nest» passa a `SystemPage`. Il componente sparisce quando entrambe sono fatte.
- Riferimenti visivi e spec da aggiornare: cercare in `tests/` «Usa la mail», «Ciao », «anteprima-avatar», `InviteWelcome`, `InviteColor`, `invito-ingresso-visivo` (LEZIONI «Pagina ridisegnata…»).

## 7. Risposte del designer alle domande del requisito

- **1, 2, 3, 4, 5, 6, 7:** d'accordo con i default; la forma è in §3.1 (riga legale), §3.3, §4.1 e §4.3.
- **8 · Testi senza chi invita:** confermati «Ti hanno tenuto un posto…» e «È stato scelto per te…». Il titolo del telefono resta «Ti aspettano in {casa}».
- Nessuna domanda nuova.

## 8. Richieste condivise

1. Token di §2.1 in `src/app/globals.css` e `docs/agenti/design/token.css` (uguali nei tre blocchi: sono fondo di marca) e in `riferimento/token.md`.
2. `HouseArch` (`src/components/ui/HouseArch/`, classi `.tetto-casa*`), riusato da A21.
3. `Button` prop `onNight` (`.btn--su-notte`), separatore `.oppure`, `.messaggio-invito`, `ColorChoice` prop `size="grande"` (`.scelta-colore--grandi`), `.tacche-passi--centro`: classi in `src/app/components.css` in sola aggiunta, esempi in galleria con i testi dell'app, voci in `riferimento/componenti.md`.
4. Dipendenze: due metà dell'accesso di A20 (#553) con la frase come prop (come A23 §9.3); `SystemPage` e «Link scaduto» di A23 (#556).
5. Nessuna icona nuova (`apple`, `users`, `arrow-left`, `circle-alert`, `wifi-off` sono nello sprite; Google senza icona, come oggi).
