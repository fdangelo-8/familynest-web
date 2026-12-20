# #556 · A23 Pagine di sistema: 404, errore, manutenzione, link scaduto · specifica grafica

Designer, 20/12/2026. Fonti: telefono `docs/design/telefono/pagine-mancanti-p7/mn1-46 … mn1-49` e la loro nota (con la correzione del Passo 8: marchio sempre alla stessa altezza, testo che parte sempre dallo stesso punto); computer `docs/design/computer/pagine-senza-account/12-computer-invito-scaduto.png` e `docs/design/computer/password-e-frase/06-il-link-non-vale-piu.png`; al buio la tavolozza comune (D7) e, come prova, `docs/design/telefono/web-da-telefono-e-senza-account-p12-16/scuro-derivato/04-aiutante-link-spento-o-scaduto-web-scuro.png`, che ha la stessa forma. Comportamento, testi e varianti sono nel requisito: `docs/specifiche/556-pagine-sistema.md` (citato con «R§n»). Qui c'è solo quello che le tavole non dicono. Misure lette sulle PNG (780 px divisi per 2; computer 2560 px divisi per 2), tolleranza 1 px.

## 1. Che cosa valgono le tavole, e due differenze dichiarate

- **Pulsante pieno.** Nelle tavole del Passo 7 il pieno è `#0F3D44`. Vale la tavolozza comune dei Passi 12–16: `Button` primario, fondo `--color-pieno` (`#10262A` in chiaro, `#1F7D8A` al buio), testo `--color-latte`. `#0F3D44` resta solo il passaggio del mouse e il premuto (`--color-azione`).
- **Manutenzione, `mn1-48`.** Il nome «FamilyNest» esce su una riga a sé, in nero e con il punto a capo: è il componente del nome del canvas (`CNome`) disegnato come blocco, non una scelta. Nell'app è una frase sola, tutta nello stesso stile del testo, con `{app}` dentro: «Stiamo aggiornando FamilyNest. Dovrebbe bastare fino alle 6:30. Intanto puoi leggere quello che è salvato sul telefono.»
- **Sopratitolo o icona.** Sul telefono il gruppo comincia con il sopratitolo («Pagina non trovata», «Invito scaduto»…); al computer, nelle due tavole del link scaduto, al suo posto c'è l'icona `clock`. Si segue ciascuna tavola: sopratitolo fino a 899 px, icona da 900 px **solo** nel link scaduto (forma a due metà). Le altre tre pagine al computer non hanno una tavola e tengono il sopratitolo (§4).

## 2. Componente nuovo: pagina di sistema (`.pagina-sistema`)

Le quattro pagine hanno la stessa forma. Si costruisce una volta come componente condiviso `SystemPage` in `src/components/ui/SystemPage/` con le classi globali qui sotto (`richiesta-condivisa`, §9). È la stessa forma della pagina «Senza rete» di F7a (`docs/specifiche/148-app-installabile-grafica.md` §8, classi `.senza-rete`): vedi la domanda D-A23-1.

Misure a 390 px:

| Parte                                     | Misure e token                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contenitore `main.pagina-sistema`         | Fondo `--color-carta`. `min-height: 100dvh`. `padding-block-start: calc(var(--space-12) + var(--space-3) + var(--area-sicura-alto))` (60); `padding-inline: calc(var(--space-8) + var(--area-sicura-sinistra))` e `calc(var(--space-8) + var(--area-sicura-destra))` (32: pulsante da 32 a 358); in fondo `calc(var(--space-8) + var(--area-sicura-basso))`. Colonna, allineata a sinistra.                                                       |
| Marchio `.pagina-sistema__marchio`        | `Brand` con segno e scritta (oggi `<Brand mark />`, con la forma a prop di F6 `mark="barra"`), solo `.marchio__intero`, alto 30: `height: calc(var(--size-icona-l) + var(--space-1) + var(--space-half))`; `.marchio__segno` nascosto. Riquadro da 60 a 90, inchiostro da 64,5 a 88. Non è un link, non prende il fuoco. La nota di Fable dice «58 px dall'alto»: misurato è 60, uguale a «Senza rete», e vale 60.                                |
| Gruppo `.pagina-sistema__gruppo`          | A `calc(2 * var(--space-16) + var(--space-6))` (152) sotto il marchio: la prima riga comincia a 242 in tutte le pagine, qualunque sia la lunghezza del testo (nota del Passo 8). Mai centrato in verticale. `max-inline-size: var(--size-dialogo)` (400; a 390 la colonna è 326 e non cambia niente).                                                                                                                                             |
| Sopratitolo `.pagina-sistema__sopra`      | `p`, 600 `--text-sezione-*` (15/24), `--color-inchiostro-2`. Non è un titolo.                                                                                                                                                                                                                                                                                                                                                                     |
| Titolo `.pagina-sistema__titolo`          | `h1`, 700 `--text-titolo-pagina-size` / `-line` / `-tracking` (30/36, −0,02em), `--color-inchiostro`, `--space-1` sotto il sopratitolo (misurato 4). Sempre la misura del telefono, anche al computer (tavole 06 e 12: 30/36).                                                                                                                                                                                                                    |
| Testo `.pagina-sistema__testo`            | `p`, 400 `--text-sottotitolo-*` (17/25), `--color-inchiostro-2`, `--space-3` sotto il titolo.                                                                                                                                                                                                                                                                                                                                                     |
| Nota `.pagina-sistema__nota`              | Solo nell'errore, quando è accesa (R§2 `error.help`): `p`, 400 `--text-piccolo-*` (14/20, misurato), `--color-inchiostro-2`, `--space-3` sotto il testo.                                                                                                                                                                                                                                                                                          |
| Azioni `.pagina-sistema__azioni`          | Colonna, `calc(var(--space-6) + var(--space-1))` (28, misurato su tre tavole) sotto l'ultimo testo. Pulsante principale: `Button` primario 2.0 a tutta larghezza del gruppo (alto 52, raggio `--radius-pulsante`, 600 `--text-controllo-*`). Seconda azione: `Button variant="link"` (`.btn-link`: 600 16/22, `--color-inchiostro`, sottolineato, area di tocco 44), centrata, a `--space-2` sotto il pulsante (area da 517 a 561, testo da 528). |
| Avviso d'errore `.pagina-sistema__avviso` | Solo dopo una richiesta non riuscita (§5): `Alert variant="errore"` dei Componenti 2.0, a tutta larghezza del gruppo, `--space-4` sotto il pulsante principale e sopra la seconda azione.                                                                                                                                                                                                                                                         |

Il componente riceve: sopratitolo, titolo, testo (anche con `{app}` e `{nome}` già sostituiti), nota facoltativa, azione principale (link o pulsante, con `loading` e stato «mandata»), seconda azione facoltativa, avviso facoltativo, e la prop `marchio` (predefinita vera; falsa nella 404 dentro la cornice, §3.1).

## 3. Le quattro pagine

### 3.1 404 «Qui non c'è niente» (`mn1-46`)

- **Dentro la cornice** (R§3, default della domanda 1 del requisito): la pagina dell'app con le barre di F5, e nell'area del contenuto il gruppo di §2 **senza marchio** (risposta 140: dopo l'accesso il marchio non compare dentro l'app; la cornice già dice dove sei). Il gruppo parte allo stesso punto della tavola: `padding-block-start` del contenuto `calc(var(--space-12) + var(--space-3) + var(--size-icona-l) + var(--space-1) + var(--space-half) + 2 * var(--space-16) + var(--space-6) + var(--area-sicura-alto))` (242), così passando da una pagina di sistema all'altra il testo non salta. In fondo resta lo spazio della barra in basso, come in ogni pagina di `(app)`. Nessuna voce della barra è scelta (`aria-current` su nessuna).
- **Se Francesco sceglie la pagina intera** (domanda 1 del requisito): la forma di §2 con il marchio, identica alla tavola. Cambia solo la prop `marchio` e il posto del file; nient'altro della specifica.
- Il pulsante «Torna a Oggi» è un link (`Button` primario con `href="/oggi"`). Su `/oggi` la 404 non può comparire.
- Sparisce l'icona `compass` della 404 di oggi: la tavola non ce l'ha.

### 3.2 Errore «Qualcosa non ha funzionato» (`mn1-47`)

- Pagina intera con il marchio (R§3: `global-error`, `(pubblico)`, `onboarding`). Gli errori di pagina dentro l'app restano `ErrorMain` + `PageError` nella cornice (domanda 2 del requisito): questa specifica non li tocca.
- Testo: `error.text`; `error.textSaved` e la nota `error.help` restano spenti (domanda 3 del requisito). Accesa, la nota ha l'ora dell'errore (`formatTime`, fuso `Europe/Rome`), presa una volta quando la pagina compare: non cambia mentre la pagina resta aperta.
- «Riprova» è un pulsante (`retry()`, come `(app)/error.tsx`). Al tocco: spinner, stesso testo, `aria-busy="true"`, stessa larghezza, nessun secondo tocco. Se l'errore si ripete, la pagina ricompare uguale (con la nuova ora, se la nota è accesa); nessun messaggio in più.
- `global-error.tsx` sostituisce anche `<html>` e `<body>`: deve avere lo stesso aspetto delle altre pagine, cioè `globals.css`, Figtree sull'`<html>`, l'attributo `data-aspetto` e lo sprite come `RootDocument`. Senza, al buio la pagina esce chiara e con il carattere di sistema (§9).

### 3.3 Manutenzione «Torniamo tra poco» (`mn1-48`)

- Pagina intera con il marchio. Testo in un solo `p`: `maintenance.text`, poi, separate da uno spazio, `untilToday` o `untilTomorrow` se c'è un'ora (R§5), poi `maintenance.offline` se è accesa.
- **Senza pulsante finché «Apri quello che c'è» è spento** (R§2): le azioni non ci sono e il gruppo finisce con il testo. Nessun «Riprova» inventato.
- Quando si accenderà (decisione del coordinatore: promesse spente finché la funzione non c'è; sul web non c'è), «Apri quello che c'è» sarà un link `Button` primario verso la copia dei dati, nel posto delle azioni di §2.
- La pagina non si aggiorna da sola con animazioni: se la manutenzione finisce, alla navigazione successiva si apre l'app.

### 3.4 Link scaduto (`mn1-49`, computer `06` e `12`)

Telefono e sotto i 900 px: la forma di §2 con il marchio, una variante per tipo (R§4.1).

| Variante (R§2)                   | Sopratitolo    | Pulsante principale                                  | Seconda azione                                |
| -------------------------------- | -------------- | ---------------------------------------------------- | --------------------------------------------- |
| Invito                           | Invito scaduto | «Chiedi un link nuovo» (pulsante, azione del server) | «Ho già un account: entra» → `/accesso`       |
| Invito senza nome (`textNoName`) | Invito scaduto | nessuno                                              | «Ho già un account: entra», come unica azione |
| Password con indirizzo           | Link scaduto   | «Mandami un link nuovo» (pulsante)                   | «Torna all'accesso» → `/accesso`              |
| Conferma con indirizzo           | Link scaduto   | «Mandami un link nuovo» (pulsante)                   | «Torna all'accesso» → `/accesso`              |
| Password senza indirizzo         | Link scaduto   | i testi di oggi (R§2 `noAddress`), link al modulo    | «Torna all'accesso»                           |
| Conferma senza indirizzo         | Link scaduto   | i testi di oggi, link a `/accesso`                   | nessuna (porta già all'accesso, #461)         |

Nell'invito senza nome l'unica azione resta il link sottolineato, centrato, a 28 sotto il testo (al posto del pulsante): non diventa un pulsante pieno, perché la tavola lo vuole «leggero».

**Da 900 px (e alta almeno 600): due metà**, come le tavole 06 e 12.

- **Metà sinistra:** la scena dell'accesso a due metà di A20 (#553), con il suo marchio e la sua frase. Invito e conferma: la frase dell'accesso («La casa, in un posto solo.» con la riga sotto, tavola 12). Password: «Succede.» con «Un link per mail, una password nuova, e sei di nuovo dentro.» (tavola 06). La metà sinistra è di A20: A23 non la ridisegna e passa solo la frase (§9).
- **Metà destra** (a 1280 da 720 a 1280, fondo `--color-carta`): un gruppo largo `calc(var(--size-dialogo) - var(--space-4))` (384, misurato), centrato in orizzontale e in verticale nella metà (a 1280 × 800 va da 260 a 552).
  - Icona `clock` `aria-hidden`, alta e larga `calc(var(--size-icona-xl) + var(--space-1))` (36: inchiostro 32,5 con tratto 2), tratto `--border-medio`, `--color-inchiostro`. Al posto del sopratitolo, che qui non c'è.
  - Titolo `h1` come §2 (30/36), `--space-4` sotto l'icona.
  - Testo come §2 (17/25), **`--space-2`** sotto il titolo (qui la tavola è più stretta del telefono: 8, non 12).
  - Pulsante principale a tutta larghezza del gruppo, **`--space-4`** sotto il testo (misurato 17).
  - Seconda azione a `--space-2` sotto il pulsante. Invito: centrata (tavola 12). Password e conferma: allineata a sinistra (tavola 06). Le due tavole sono diverse: si seguono.
  - Testo dell'invito: `expired.invite.textDesktop` («con un clic»).
- Sotto 600 px di altezza vale il telefono (D8).

## 4. Disposizioni

| Larghezza                 | 404 (nella cornice)                                                                                                                                 | Errore e manutenzione                                                                                                                                                                                                                           | Link scaduto   |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 390 (fino a 899)          | contenuto come §3.1, margini 32, barra in basso                                                                                                     | §2 così com'è. Tra 400 e 899 il gruppo resta largo 400 e allineato a sinistra, sotto il marchio                                                                                                                                                 | §2             |
| 1280 (da 900, alta ≥ 600) | barra laterale e barra in alto di F5; nell'area del contenuto il gruppo largo `--size-dialogo`, centrato in orizzontale, prima riga a 242 dall'alto | **senza tavola, ricavato**: nessuna barra laterale (la pagina sta fuori dall'app o l'app non risponde). Marchio in alto a sinistra con i margini di §2; gruppo largo `--size-dialogo`, centrato in orizzontale nella finestra, prima riga a 242 | due metà, §3.4 |

Il gruppo resta a 242 dall'alto anche al computer, non centrato in verticale: le pagine di sistema cominciano tutte nello stesso punto e a 1280 × 800 il blocco finisce poco sopra la metà, come la metà destra del link scaduto (260–552). Domanda D-A23-1 per «Senza rete», che invece centra.

## 5. Stati

| Stato                         | Che cosa si vede                                                                                                                                                                                                                                                                                                      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normale                       | Le tavole, con le varianti di §3.                                                                                                                                                                                                                                                                                     |
| Caricamento                   | Le pagine arrivano già pronte dal server: nessuno scheletro, nessuno spinner a pagina intera. Il link scaduto legge il cookie e DB-8 prima di mostrarsi; se serve un `Suspense`, il segnaposto è la pagina con il solo marchio (a 1280 la sola metà sinistra), senza testo né spinner.                                |
| Richiesta in corso            | Pulsante principale in caricamento: `.spinner` prima del testo, stesso testo, `aria-busy="true"`, stessa larghezza, niente secondo tocco. Anche «Riprova» dell'errore.                                                                                                                                                |
| Richiesta mandata (successo)  | Il pulsante dice «Richiesta mandata» per 60 secondi (R§4.2), con l'aspetto disabilitato del sistema (`--opacity-disabilitato`), poi torna com'era. È `aria-disabled="true"`, non `disabled`: il fuoco resta sul pulsante. Un testo nascosto in `role="status"` dice la frase di §6. Nessun toast, nessuna vibrazione. |
| Errore della richiesta        | Il pulsante torna attivo subito; sotto, `Alert` d'errore (§2) con il testo di §6. Il fuoco resta sul pulsante; l'avviso ha `role="alert"`. Sparisce al tocco successivo, quando parte la nuova richiesta.                                                                                                             |
| Vuoto                         | Non c'è.                                                                                                                                                                                                                                                                                                              |
| Disabilitato                  | Solo il pulsante nei 60 secondi dopo «Richiesta mandata».                                                                                                                                                                                                                                                             |
| Passaggio del mouse e premuto | Come nei Componenti 2.0: pieno `--color-pieno` → `--color-azione`; il link sottolineato non cambia.                                                                                                                                                                                                                   |
| Tema scuro                    | Solo token: fondo `--color-carta` `#0F1819`, testo `--color-inchiostro` e `-2`, pieno `#1F7D8A` con `--color-latte`, marchio con `--color-logo-a` e `-b` scuri. Come `scuro-derivato/04` della pagina dell'aiutante. Nessun colore nuovo.                                                                             |
| Testo al 200 %                | Titolo, testo e pulsante vanno a capo nella colonna; il gruppo resta a 152 dal marchio e la pagina scorre in verticale. Mai scorrimento orizzontale. Il pulsante ha `min-height`, non `height`.                                                                                                                       |
| Movimento ridotto             | Niente da togliere: le pagine non hanno animazioni proprie. Lo spinner resta fermo.                                                                                                                                                                                                                                   |

## 6. Testi nuovi

In `messages/it.ts`, insieme a quelli del requisito (R§2). Nel tono di voce: chi è il problema, che cosa fare, niente codici.

| Dove                                                         | Testo                                                                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Titolo del documento, 404                                    | `pageTitle("Pagina non trovata")` (già nel requisito)                                                              |
| Titolo del documento, errore                                 | `pageTitle("Errore")` → «Errore · FamilyNest»                                                                      |
| Titolo del documento, manutenzione                           | `pageTitle("Lavori in corso")`                                                                                     |
| Titolo del documento, link scaduto                           | `pageTitle("Invito scaduto")` per l'invito, `pageTitle("Link scaduto")` per gli altri                              |
| Testo nascosto dopo «Richiesta mandata», invito              | «Richiesta mandata: abbiamo avvisato {nome}.»                                                                      |
| Testo nascosto dopo «Richiesta mandata», password e conferma | «Richiesta mandata. Se l'indirizzo è giusto, il link nuovo arriva tra poco.» (non dice se l'account esiste, R§4.3) |
| Avviso, richiesta non riuscita                               | «Non siamo riusciti a mandare la richiesta. Controlla la connessione e riprova.»                                   |
| Avviso, troppe richieste (se il server distingue il limite)  | «Hai già chiesto un link nuovo da poco. Riprova tra un minuto.»                                                    |
| «Riprova» dell'errore in caricamento                         | stesso testo, con lo spinner                                                                                       |
| Nome del marchio                                             | `BRAND.full` dal componente `Brand`, mai scritto a mano                                                            |

## 7. Accessibilità

**Contrasti** (WCAG 2.1, sui valori dei token):

| Coppia                                                               | Chiaro  | Scuro   |
| -------------------------------------------------------------------- | ------- | ------- |
| `--color-inchiostro` su `--color-carta` (titolo, link sottolineato)  | 15,76:1 | 15,82:1 |
| `--color-inchiostro-2` su `--color-carta` (sopratitolo, testo, nota) | 5,86:1  | 9,42:1  |
| `--color-latte` su `--color-pieno` (pulsante)                        | 15,76:1 | 4,82:1  |
| `--color-latte` su `--color-azione` (mouse, premuto)                 | 11,86:1 | 4,82:1  |
| `--color-allerta` su `--color-allerta-fondo` (avviso)                | 5,78:1  | 7,58:1  |
| `--color-fuoco` su `--color-carta` (anello)                          | 11,86:1 | 16,65:1 |
| Icona `clock` `--color-inchiostro` su `--color-carta`                | 15,76:1 | 15,82:1 |

Il marchio è un logotipo (eccezione di 1.4.3 e 1.4.11). Il pulsante «Richiesta mandata» a `--opacity-disabilitato` scende sotto 4,5:1: un controllo disabilitato è escluso dalla regola, e la frase arriva anche dal `role="status"`.

**Struttura e fuoco**

- Un solo `h1` per pagina: il titolo. Il sopratitolo è un `p` che lo precede; a 1280 nel link scaduto la frase della metà sinistra è un `p`, non un titolo (come A20).
- Ordine del fuoco: «Vai al contenuto» (dove c'è), poi (404 nella cornice) le barre di F5, poi il pulsante principale, poi la seconda azione. Marchio, icona e testi non prendono il fuoco. Al caricamento il fuoco parte dall'inizio della pagina; nessuna pagina sposta il fuoco da sola, tranne `retry()` di «Riprova» che lo rimette sull'inizio.
- Niente `role="alert"` sulle pagine intere: si annunciano con il titolo del documento e l'`h1`. `role="alert"` solo sull'avviso della richiesta non riuscita.
- Area di tocco: pulsanti alti 52; il link sottolineato 44 con il `::before` di `.btn-link`. Le aree dei due controlli non si sovrappongono (8 tra il pulsante e l'area del link).
- `lang="it"` anche in `global-error.tsx`.

## 8. Che cosa cambia nel codice di oggi (solo aspetto)

- `src/app/(app)/not-found.tsx`: da `.errore-pagina` con l'icona `compass` e «Questa pagina non c'è» alla forma di §3.1. La riga «Pagina inesistente» della tabella «Testi standard» della skill si aggiorna con i testi nuovi (lo fa il designer nella PR condivisa, §9).
- `ExpiredScreen`: dalla schermata notte (`schermo-notte`, `btn-chiaro`, frase `t-display`) alla forma di §2 sul telefono e alle due metà di A20 da 900 px. Il fondo diventa bianco (al buio `--color-carta`), non più `--color-notte`.
- `InviteEnded` per l'invito scaduto lascia il posto alla variante invito (R§1): la scena spenta di `avvio/l-invito-e-scaduto.png` (Passo 5) è superata dal Passo 7, come dice la nota del Passo 8 (`decisioni-p8`, riga 323).

## 9. Richieste condivise

1. **`SystemPage` e classi `.pagina-sistema`** (§2) in `src/components/ui/SystemPage/` e `src/app/components.css` (in sola aggiunta), con l'esempio in galleria per ciascuna delle quattro pagine (stessi testi dell'app) e la voce in `riferimento/componenti.md`. Se F7a (#148) parte prima, la pagina «Senza rete» usa lo stesso componente (D-A23-1).
2. **Pagine radice**: `src/app/global-error.tsx` con il documento intero come `RootDocument` (§3.2), `src/app/(pubblico)/error.tsx`, `src/app/onboarding/error.tsx`, la pagina `/manutenzione` e la manutenzione in `src/proxy.ts` (R§5).
3. **Due metà di A20** (#553): la metà sinistra con la scena dell'accesso deve accettare la frase come prop (titolo e riga sotto), per «Succede.» del link della password. Dipendenza: il link scaduto al computer si sviluppa dopo A20, oppure A23 lo fa con la stessa scena e A20 la riusa (lo decide il coordinatore).
4. Nessun token nuovo, nessuna icona nuova (`clock` è già nello sprite).
5. Restano quelle del requisito (issue #556, «Richiesta-condivisa»): costante della durata dei link e cookie dell'indirizzo in `src/lib/`, con la pulizia a ogni uscita; secondo server di `playwright.config.ts` con `MAINTENANCE_UNTIL`.

## 10. Domande

- **D-A23-1 · «Senza rete» e `.pagina-sistema`** (al coordinatore, non bloccante). La 148 descrive la stessa forma con le classi `.senza-rete` e due differenze: pulsante a 24 sotto il testo (qui 28, misurato su `mn1-46`, `-47`, `-49`) e al computer gruppo centrato anche in verticale (qui fisso a 242). **Default:** un solo componente; «Senza rete» prende le misure di questa specifica, che sono quelle delle tavole del Passo 7. Se la 148 è già sviluppata, la correzione è piccola e la fa chi costruisce `SystemPage`.
- **D-A23-2 · 404 con o senza barre** (è la domanda 1 del requisito, vista dal design). La tavola non ha barre; dentro l'app il default del requisito le tiene. **Default:** con le barre e senza marchio (§3.1). Con la risposta «senza barre» cambia solo la prop `marchio` e il posto del file.
