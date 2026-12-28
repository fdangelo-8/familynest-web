# #554 · A21 Primo avvio in 4 passi, «Stiamo preparando la casa», Pronto, primo Oggi · specifica grafica

Designer, 28/12/2026. Qui c'è solo quello che le tavole non dicono. Comportamento, rotte, dati e testi del requisito sono in `docs/specifiche/554-primo-avvio.md` (citato con «R») e nei CA della issue: dove i due file si contraddicono vale il requisito, e il designer corregge questo. Misure lette sulle PNG divise per 2 (tolleranza 2 px), con uno script Python (Pillow) sulle tavole.

**Tavole** (telefono 390 · computer 1280):

- **Passo 1:** `telefono/avvio/1-di-4-chi-vive-con-te-prima-di-scegliere`, `1-di-4-con-la-scelta` · `computer/accesso/04`.
- **Passo 2:** `avvio/2-di-4-chi-c-e-nel-tuo-nest`, `2-di-4-in-coppia`; fogli `2-di-4-aggiungi-*` (già di #618) · `computer/accesso/05`.
- **Passo 3:** `avvio/3-di-4-porta-qui-il-tuo-calendario`, `-calendario-collegato`, `-collegamento-non-riuscito` · `computer/accesso/06`, `07`.
- **Passo 4:** `avvio/4-di-4-invita-laura`, `-il-messaggio-pronto`, `-link-copiato` · `computer/accesso/08`.
- **Attesa:** `avvio/stiamo-preparando-la-casa` · nessuna, ricavata (§7).
- **Pronto:** `avvio/pronto` · `computer/accesso/09`.
- **Primo Oggi:** `oggi/og1-10` (sostituisce `avvio/oggi-il-primo-giorno`) · `computer/partenza-messaggio-foto-mail-p12-16/01`, `02`.
- **Buio:** nessuna tavola dei passi: tavolozza comune (D7). Le schermate notte sono fondo di marca, uguali nei due temi; al computer la scena della notte di A20.

## 1. Differenze dichiarate rispetto alle tavole

1. **Codice QR e numero (passo 4):** tolti (#618, #677, R§5). Al loro posto la riga «Il link vale 7 giorni.» (§6.1), solo testo: nessuna icona, perché non c'è né nella tavola né nella decisione 3.
2. **Spiegazione del passo 2:** la tavola ha un segno spurio «‖» sopra il testo, un'interlinea di 19 px fuori scala e il testo in inchiostro. Si usa lo stile del testo sotto il titolo del passo 4 (17/25, `--color-inchiostro-2`), lo stesso in tutti i passi: cambiano quindi anche misura e colore.
3. **Pulsante «Continua» spento (passo 1):** la tavola lo disegna con fondo grigio e testo grigio, non trasparente. Si segue la tavola (§2.1), come l'eccezione già approvata di `.foglio--scadenza`.
4. **Segni di Google e Outlook:** le righe usano le icone lineari `google` e `outlook` definite da A12 (`545-calendari-collegati-grafica.md` §6, P1 in `componenti.md`), disegnate anche su `sc1-08`. Le porta la PR `shared/calendari-collegati`: se A21 parte prima che sia unita, le due righe hanno per il momento l'icona `calendar`, senza inventare altri segni.
5. **«Collegato»:** la tavola del Passo 5 lo scrive in inchiostro; vale `ConnectRow` così com'è (`--color-ok`, tavola `scelte-p7/sc1-09`, passo più recente).
6. **Segno del link nel messaggio (passo 4):** la tavola lo mette in linea dopo l'ultima parola. In un'area di testo non si può: sta sotto il testo, dentro il riquadro del campo, allineato a sinistra (§6.2).
7. **Arco di Pronto:** è lo stesso disegno del tetto di A22 ingrandito del 15 % (279 × 225, filo 9); l'arco dell'attesa è un disegno più piccolo con il filo di 8 (126 × 100). Figli e animali hanno adesivi da 60, gli adulti da 84, e gli adesivi sono inclinati di pochi gradi come nella tavola (§8.3). Sono le misure delle tavole (§8).
8. **Computer, testi:** le tavole 04–09 hanno testi propri (titolo «Chi c'è in casa?» sovrapposto alle tacche, «Continua senza», «Salta per ora», la mail, la lista fissa di Pronto con «Abbiamo messo il calendario…»). Valgono i testi del telefono (una sola fonte in `it.ts`, CA-i18n) nella disposizione delle tavole. Le frasi della scena sono quelle delle tavole (§10.2).
9. **Computer, passo 2:** la tavola ha righe con pallino 24 alte 91. Si usa la riga persona di «Il tuo Nest» (`ListRow avatar`, pallino 40, righe da 72): stessa forma in tutto il Nest, e dieci persone stanno in 720 px invece di 910. «Cambia» c'è su tutte le righe, anche su «Tu» (sul telefono si tocca anche il proprio volto, R§3).
10. **Computer, Pronto:** la tavola 09 non ha l'arco né gli adesivi e mostra tre righe con la spunta. Si segue la tavola per la disposizione (scena del giorno a sinistra, modulo a destra), con i fatti veri del requisito (§9.3). Per il tester: i cinque adesivi di CA-25 si verificano a 390.
11. **Titolo di Pronto:** sulla tavola la «C» di «Casa Bianchi è pronta.» è alta 24,5 px contro i 21 di «Chi vive con te?» (30 px), cioè circa 35 px. Non c'è un token da 35: si usa il più vicino, `--text-titolo-entrata-*` (36/40, la frase dell'entrata sul telefono, anche lei su fondo notte), con `--text-titolo-pagina-tracking`. Residuo di 1 px di corpo: sulla tavola il titolo è largo 327 px, a 36 arriva a circa 336 e sta ancora su una riga in 342. Al computer (§9.3) il titolo resta `--text-titolo-pagina-*`, come nella tavola 09.

## 2. Struttura comune dei quattro passi (telefono: fino a 899 px, e sotto 600 px di altezza)

Pagina bianca (`--color-carta`), Componenti 2.0, margini `--grid-margine-mobile` (24) più le aree sicure. Stessa struttura di «Scegli il tuo colore» di A22 (`555-invito-ricevuto-grafica.md` §4.1). Classi di disposizione `.passo-avvio*`.

- **Barra:** alta `--size-tocco`, a `calc(var(--space-3) + var(--space-half) + var(--area-sicura-alto))` (14) dall'alto. Freccia indietro D a sinistra (area 44), `Steps centered` (`.tacche-passi--centro`, 36 × 4, `gap` `--space-1`) centrate nello spazio libero, a destra niente o «Più tardi» (solo passo 3). Griglia `var(--size-tocco) minmax(0, 1fr) var(--size-tocco)`; con «Più tardi» l'ultima colonna è `minmax(var(--size-tocco), max-content)` e le tacche si spostano a sinistra come nella tavola (centro a 179 invece di 195).
- **Sopratitolo:** `p`, `--space-5` sotto la barra. 600 `--text-controllo-*` (16/22), `--color-inchiostro-2`.
- **Titolo `h1`:** `--space-1` sotto. 700 `--text-titolo-pagina-*` (30/36, −0,02em), `--color-inchiostro`.
- **Testo sotto il titolo** (passi 2 e 4): `--space-2` sotto. 400 `--text-sottotitolo-*` (17/25), `--color-inchiostro-2`.
- **Contenuto:** `--space-6` sotto l'ultimo testo.
- **Piede:** pulsante a tutta larghezza (`--size-azione`, raggio `--radius-pulsante`) in fondo alla pagina: `position: sticky; bottom: 0`, fondo `--color-carta`, `padding-block: var(--space-4) calc(var(--space-6) + var(--area-sicura-basso))`, nessun filo sopra (tavole). L'uscita scritta del passo 4 sta nel piede. Il contenuto ha sotto lo spazio del piede, così l'ultima riga non finisce mai coperta. Il piede smette di essere fisso (`position: static`) con la regola di `.accesso-pagina__piede` (contenitore sotto `16rem`) e con la finestra alta meno di 600 px: al 200 % e col telefono girato scorre con la pagina. Nota di Fable sul passo 2: «con dieci volti la pagina scorre; il pulsante resta fermo in fondo»; vale per tutti i passi.
- **Movimento tra i passi:** nessuno sul telefono (la pagina arriva dal server). Al computer il modulo cambia in dissolvenza `--durata-rapida` (nota della tavola 09); con movimento ridotto nessuna dissolvenza.

### 2.1 Pulsante pieno spento del primo avvio

Solo nel piede dei passi (`.passo-avvio__piede .btn-primary[aria-disabled="true"]`): fondo `--color-premuto`, testo `--color-inchiostro-2` (5,06:1 in chiaro, 6,58:1 al buio), `opacity: 1`, `cursor: not-allowed`, niente mouse né premuto. Resta un controllo disabilitato: la ragione la dice la nota collegata con `aria-describedby`. Tocco o Invio: niente, nessun errore.

## 3. Passo 1 · «Chi vive con te?»

### 3.1 Telefono

- Barra con `Steps` 1 di 4 («Passo 1 di 4»). Il totale resta 4 anche se poi si sceglie «Per conto mio»: le tacche diventano 3 dal passo 2 (R).
- Schede: `ChoiceGroup variant="cards"` con il disegno (§11.1), `--space-6` sotto il titolo, `--space-3` tra le schede. Altezze 84 con una riga sotto e 98 con due (regole #1049; la tavola misura 88 e 97, residuo dichiarato dalla #1049).
- Nota: `p.campo__aiuto` 400 `--text-piccolo-*` (14/20), `--color-inchiostro-2`, `--space-4` sotto l'ultima scheda, collegata a «Continua» e al gruppo con `aria-describedby`. Sparisce alla scelta, senza lasciare spazio.
- Piede: «Continua» primario, spento come §2.1 finché non c'è una scelta.

### 3.2 Stati

- **Senza scelta:** tavola `prima-di-scegliere`: disegni vuoti, nota, pulsante spento. Nessun fuoco forzato.
- **Con la scelta:** tavola `con-la-scelta`: bordo `--border-scelta` `--color-inchiostro`, fondo `--color-carta-2`, disegno pieno (§11.1), nessuna spunta. Nota sparita, pulsante attivo, `haptic("leggera")`.
- **Cambio di risposta (`?cambia=1`):** il tipo di oggi è già scelto, pulsante attivo, nessuna nota.
- **Creazione in corso:** «Continua» con lo spinner, stesso testo, `aria-busy`, stessa larghezza; gruppo `busy` (le frecce restano); freccia indietro disabilitata.
- **Errore:** `Alert` d'errore 2.0 (`role="alert"`) sotto le schede, `--space-4` sopra il piede, testo `createFailedNetwork` (icona `wifi-off`) o `createFailedServer` (icona `circle-alert`), azione «Riprova» (`Button variant="link"`) che rifà «Continua». Fuoco sull'avviso; la scelta resta.
- **Caricamento della pagina:** barra vera (freccia e tacche); `Skeleton` del sopratitolo (16 × 96), del titolo (30 × 220) e di quattro schede (84, 84, 98, 84, raggio `--radius-l`, `--space-3` tra loro); piede con il pulsante spento. `aria-busy="true"` e «Caricamento in corso».
- **Errore di pagina:** `OnboardingError` com'è (R).
- **Buio:** ruoli: schede `--color-superficie` con `--color-filo-2`, scelta `--color-carta-2` con `--color-inchiostro`; disegno `currentColor` = `--color-inchiostro` (14,28:1 sulla scelta).

## 4. Passo 2 · «Chi c'è nel tuo Nest?»

### 4.1 Telefono

- Sopratitolo «La tua famiglia» / «La tua casa» (R§3), `h1`, spiegazione come §2 «Testo sotto il titolo» (differenza 2).
- `FaceGrid` (`ul.volti`, tre colonne, pallino 72, nome 600, riga sotto) `--space-6` sotto la spiegazione, `aria-label` «Persone del Nest». Riga sotto il volto 400 `--text-piccolo-*`, `--color-inchiostro-2`, centrata, va a capo («Adulto · riceverà / un invito» nella tavola).
- «Aggiungi» con la riga «una persona o un animale»: prop nuova `addLine` di `FaceGrid` (§11.3). Non c'è con 10 membri.
- Piede: «Continua» primario, sempre attivo.

### 4.2 Stati

- **Solo tu:** un volto («Tu») e «Aggiungi».
- **Dieci membri:** quattro righe di volti, niente «Aggiungi», nessun messaggio (lo dice già «fino a 10»). La pagina scorre, il piede resta.
- **Dopo un'aggiunta:** il foglio si chiude; il nuovo volto entra in dissolvenza `--durata-normale` (`--curva`), senza spostamenti (movimento ridotto: `--durata-salto`). Fuoco su «Aggiungi», o su «Continua» se era il decimo (R§3). Nessun toast: il volto basta.
- **Dopo una modifica:** il volto cambia sul posto, il fuoco torna al volto.
- **Fogli:** `AddMemberSheet` e `MemberSheet` come sono (#618, tavole `2-di-4-aggiungi-*`), con i loro stati ed errori.
- **Caricamento:** barra vera; scheletri di sopratitolo, titolo, due righe di testo (17, la seconda corta) e sei cerchi 72 in due righe con due barre sotto ciascuno. `aria-busy` e «Caricamento in corso».
- **Buio:** ruoli; il cerchio tratteggiato di «Aggiungi» è decorativo (lo dice il testo).
- **Testo al 200 %:** le righe sotto i volti vanno a capo nella loro colonna; le tre colonne restano (`minmax(0, 1fr)`).

## 5. Passo 3 · «Porta qui il tuo calendario»

### 5.1 Telefono

- Barra con «Più tardi» (`Button variant="link"`, 600 `--text-controllo-*`, area 44, allineato a destra) finché nessun calendario è collegato.
- `ConnectList` con due `ConnectRow`, «Google Calendar» poi «Outlook», icone `google` e `outlook` (differenza 4), `--space-3` sotto il titolo; filo `--color-filo` tra le righe e sotto l'ultima.
- Promesse: `List flush lines={false}` di A12 (P2, righe ferme senza filo, `padding-block` `--space-3`: `--space-6` tra le due righe, come nella tavola), `--space-3` sotto il filo, quindi il primo testo a `--space-6` dal filo. Icona 24 nuda `--color-inchiostro` (`eye-off`, `settings`), testo a `--space-5` dall'icona (x = 68); titolo 400 `--text-controllo-*` `--color-inchiostro`; riga sotto 400 `--text-piccolo-*` `--color-inchiostro-2`.
- Piede: «Continua senza calendario» `Button` secondario; con un calendario collegato «Continua» primario.

### 5.2 Stati

- **Nessun collegamento:** tavola `porta-qui`.
- **Collegamento in corso:** pillola con la rotella (`busy`); l'altra riga resta attiva.
- **Ritorno dal fornitore, prima sincronizzazione:** su quella riga «Collegato» a destra (la spunta entra in 200 ms) e, sotto il nome, una barra `Skeleton` alta 14 e larga 160 al posto della riga, fino a 10 s; `aria-busy` sulla riga e testo nascosto «Caricamento in corso». «Più tardi» sparisce subito; il pulsante è già «Continua».
- **Collegato:** tavola `calendario-collegato`: il conto va a capo e la riga cresce. Oltre 10 s o lettura non riuscita: la riga di prima (R).
- **Errore:** tavola `collegamento-non-riuscito`: `Alert` d'errore 2.0 in cima alla lista (`ConnectList errorText`, `role="alert"`, fuoco sull'avviso al ritorno), pillola «Riprova». «Continua senza calendario» resta attivo.
- **Senza rete:** avviso senza rete in cima («Sei offline…» di oggi, icona `wifi-off`, senza «Riprova»), righe `ConnectRow inactive` (A12, P6: pillola `aria-disabled`, il tocco non fa niente, la riga resta raggiungibile).
- **Account di lavoro da approvare, fornitori non configurati:** `Alert` d'errore in cima con i testi di oggi.
- **Chi entra con un invito:** due tacche («Passo 2 di 2», A22 §3.5), il resto uguale.
- **Caricamento:** barra vera; scheletri di sopratitolo, titolo, due righe (cerchio 24, due barre, pillola 88 × 36) e due promesse (cerchio 24 e due barre).
- **Buio:** ruoli.

## 6. Passo 4 · «Invita <nome>»

### 6.1 Telefono

- Sopratitolo «Ultimo passo», `h1` «Invita Laura», testo sotto il titolo (§2).
- «Il link vale 7 giorni.»: `p` 400 `--text-piccolo-*`, `--color-inchiostro-2`, `--space-3` sotto il testo, senza icona. Prende il posto del riquadro del codice.
- Piede: «Manda il link a Laura» primario; sotto, a `--space-5`, «Lo faccio dopo» `Button variant="link"` centrato, area 44. Dopo «Condividi» o «Copia il link»: «Continua» primario e «Manda di nuovo il link» (tavola `link-copiato`).

### 6.2 Foglio «Manda il link a Laura»

`Sheet` 2.0 (X a sinistra, titolo al centro 700 `--text-titolo-barra-*`, filo sotto la testata) con `SheetFooter` (14 sopra, 52, 24 sotto, filo sopra; #1028). Nella finestra del computer (480) lo stesso contenuto.

- **Campo:** `Field multiline`, etichetta dentro «Il tuo messaggio» (12/16), testo 400 `--text-controllo-*`, `--space-5` sotto il filo della testata. Riquadro alto almeno `calc(var(--size-campo) + var(--space-12))` (104), cresce col testo. `maxLength` 280. All'apertura il fuoco va nel campo, con il cursore alla fine.
- **Segno «link dell'invito»:** `span.campo-messaggio__link` dentro il riquadro, sotto l'area di testo (differenza 6): `--space-1` sopra, `padding: var(--space-half) var(--space-2)`, raggio `--radius-s`, fondo `--color-carta-2`, testo 400 `--text-controllo-*` `--color-inchiostro-2` (5,40:1). Non si scrive né si seleziona (`user-select: none`), `aria-hidden` (lo dice la nota).
- **Nota:** `p.campo__aiuto` 400 `--text-nota-*`, `--color-inchiostro-2`, `--space-2` sotto il riquadro, collegata al campo con `aria-describedby`. A 280 caratteri cambia testo (§12).
- **Piede:** a sinistra «Copia il link» nel posto dell'uscita scritta di `SheetFooter` (link sottolineato, con il suo caricamento `cancelLoading`); a destra «Condividi» primario largo quanto il testo, icona `share` 20 a `--space-2` dal testo.

Stati del foglio:

- **Messaggio vuoto:** nessun errore; «Condividi» manda solo il link.
- **Preparazione dell'invito:** il pulsante toccato ha lo spinner (stesso testo, `aria-busy`, stessa larghezza), l'altro è disabilitato; il campo resta scrivibile.
- **Errore nel creare l'invito:** `Alert` d'errore 2.0 in cima al contenuto del foglio (`role="alert"`), testi di oggi (R§5), icona `wifi-off` o `circle-alert`, senza azione (si ritocca il pulsante). Il foglio resta aperto, fuoco sull'avviso.
- **Copia non riuscita:** stesso avviso nel foglio, testo di oggi.
- **Foglio di sistema chiuso senza mandare:** nessun messaggio; se l'invito è nato la pagina passa comunque a «Continua» (R).

### 6.3 Stati della pagina

- **Link copiato:** `Toast` scuro di F4 «Link copiato. Mandalo a Laura dove preferisci.», 5 s, senza «Annulla», `role="status"`, `--space-3` sopra il pulsante del piede (tavola). Se il `Toast` non sa ancora stare sopra un piede fisso, lo sviluppatore lo aggiunge nella PR condivisa, con la regola del toast sopra la barra in basso. Il fuoco va su «Continua».
- **Più adulti da invitare:** una pagina per adulto (`?persona=n`), stesse tacche (4 di 4).
- **Nome lungo (oltre 15 caratteri):** «Manda il link» (R); titolo e testo vanno a capo.
- **Caricamento:** barra vera; scheletri di sopratitolo, titolo, due righe di testo e una riga corta; piede con il pulsante pieno spento e una barra corta per l'uscita. Nessun invito nasce in caricamento.
- **Buio:** ruoli; il `Toast` resta scuro (`--color-notte`) come ovunque.

## 7. «Stiamo preparando la casa»

A ogni larghezza (anche al computer: è un'attesa breve e la scena dell'accesso parte dallo stesso fondo di marca), pagina `.tema-notte`, fondo `--color-notte` a tutta altezza (`min-height: 100dvh`).

- Gruppo centrato nei due sensi: `HouseArch size="attesa" motion="attesa"` (126 × 100, filo 8, senza posti) e sotto, a `--space-8`, `p role="status"` «Stiamo preparando la casa», 400 `--text-sottotitolo-*`, `--color-latte-2` (11,02:1), centrato.
- Un solo `main` (`id="contenuto"`, `tabIndex={-1}`, `aria-busy="true"`). Niente `h1`: è un'attesa, il titolo arriva con Pronto.
- Movimento (§8.4): disegna e cancella, 2,8 s a giro, senza fine. Movimento ridotto: arco intero e fermo, nessuna animazione (CA-24).
- Nessun pulsante, nessuna durata minima, nessuna dissolvenza verso Pronto (Pronto ha la sua entrata).

## 8. `HouseArch`: forme e movimenti nuovi

Estende il componente di A22 (`.tetto-casa`, 555 §2.2). Solo dentro `.tema-notte`, sempre `aria-hidden`. Arco `--color-logo-a-notte` (13,85:1, decorativo), estremità arrotondate (la tavola dell'attesa le taglia dritte: residuo sotto 4 px), tracciato con `pathLength="101"` come il marchio di A20.

### 8.1 Forme (`size`)

- **`invito`** (predefinita, `.tetto-casa`): com'è, `--size-tetto-larghezza` × `--size-tetto-altezza` (242 × 195).
- **`pronto`** (`.tetto-casa--pronto`): `--size-tetto-pronto-larghezza` × `--size-tetto-pronto-altezza` (279 × 225). Stesso `viewBox` e tracciato di `invito`, scalato: il filo `--space-2` è in unità del disegno e diventa 9,2 (tavola 9).
- **`attesa`** (`.tetto-casa--attesa`): `--size-tetto-attesa-larghezza` × `--size-tetto-attesa-altezza` (126 × 100), `viewBox="0 0 126 100"`, tracciato `M4 96 V63 A59 59 0 0 1 122 63 V96`, filo `--space-2` (8).

### 8.2 Persone in attesa

`people[].pending` (adulto senza account) → `.tetto-casa__persona--attesa`: bordo `--border-evidenza` `--color-notte` al posto del bianco e `outline: var(--border-evidenza) dashed var(--color-latte-2)` con `outline-offset: 0`. Tavola: disco colorato 76, spazio scuro 3, tratteggio 3 fuori dalla misura (non sposta gli altri). Ombra `--shadow-disco` come gli altri. Decorativo: lo dicono i fatti («Invito mandato a Laura») e il passo 2.

### 8.3 Disposizione degli adesivi in `pronto`

`people[]` ha anche `kind` (`adult` | `child` | `pet`); dentro ogni gruppo l'ordine è `created_at` (R). Gli adesivi stanno in file (`.tetto-casa__file`) centrate in orizzontale e in verticale nell'area dei posti.

- **Tavola** (1–2 adulti e 0–4 figli e animali): prima fila gli adulti da `--size-avatar-tetto` (84, iniziale 700 `--text-avatar-xl-size`), `gap` `--space-0`; seconda fila figli e animali da `--size-avatar-tetto-s` (60, iniziale 700 `--text-avatar-tetto-s-size`), `gap` `--space-half`. Tra le file `calc(var(--space-2) + var(--space-half))` (10). Area dei posti `inset-block: calc(var(--space-12) + var(--space-half)) var(--space-5)` (da 50 a 204 dall'alto).
- **Compatta** (`.tetto-casa--fitta`, con 3 adulti o più, oppure 5 figli e animali o più): tutti da 60, prima gli adulti poi figli e animali, file da 3, 4, 3; `gap` `--space-half` nella fila e tra le file; area `inset-block: var(--space-10) var(--space-0)` (da 40 a 225).
- Con una sola fila la fila sta al centro dell'area. Verificato sul disegno: con 2 adulti da 84 e 4 piccoli, e con 3 + 4 + 3 da 60, nessun adesivo tocca il filo dell'arco (margine minimo 10); tre adulti da 84 lo toccherebbero, per questo passano alla compatta. Filo bianco e ombra come oggi, anche da 60.
- **Inclinazione** (tutte le forme con persone, entrambe le disposizioni). Misurata sulle aste delle iniziali della tavola: M −4,9°, L +4,4°, T −4,2°, B +3,9°; la S non ha aste dritte e sembra diritta. Ogni adesivo, disco e iniziale insieme, ruota secondo la sua posizione `data-ordine`, con la proprietà `rotate` (non `transform`, così l'entrata con `translate` non la cancella):

  | `data-ordine` | 1                                 | 2                               | 3      | 4                                 | 5                              | 6      | 7      | 8      | 9      | 10     |
  | ------------- | --------------------------------- | ------------------------------- | ------ | --------------------------------- | ------------------------------ | ------ | ------ | ------ | ------ | ------ |
  | `rotate`      | `--inclinazione-adesivo-sinistra` | `--inclinazione-adesivo-destra` | `0deg` | `--inclinazione-adesivo-sinistra` | `--inclinazione-adesivo-lieve` | come 1 | come 2 | come 3 | come 4 | come 5 |

  Token (§13): `--inclinazione-adesivo-sinistra` −4deg, `--inclinazione-adesivo-destra` 4deg, `--inclinazione-adesivo-lieve` 3deg (`0deg` è tra le eccezioni ammesse, come `0`). L'inclinazione resta anche con il movimento ridotto e dopo il salto: fa parte del disegno, non del movimento. Il tratteggio dell'adesivo in attesa ruota con lui. Anche la tavola di A22 (`marco-ti-aspetta`) inclina la M di circa −5°, che la specifica 555 non dice: la regola vale quindi anche per la forma `invito` (il primo adesivo a −4°, il posto vuoto tratteggiato non ruota). È un cambio visibile ad A22: i suoi riferimenti visivi si rigenerano nella PR `shared/primo-avvio`.

### 8.4 Movimenti (`motion`)

Curva unica `--curva` (nota di Fable: «sempre con la stessa curva»). Token nuovi in §13.

- **`attesa`:** `stroke-dasharray: 101`; `stroke-dashoffset` 0 % → 101 (vuoto), 45 % → 0 (intero), 55 % → 0, 100 % → −101 (si cancella dal capo da cui è partito). Durata `--durata-tetto-attesa` (2800), infinita.
- **`pronto`:** arco da 101 a 0 in `--durata-tetto-disegno` (1400). Poi gli adesivi uno alla volta, nell'ordine del DOM: opacità da 0 a 1 e `translate: 0 var(--space-2)` → `0 0` in `--durata-adesivo` (700; proprietà `translate`, così l'inclinazione di §8.3 resta ferma); l'adesivo _n_ (da 0) parte a `--durata-tetto-disegno + n × --passo-adesivo` (260). Il ritardo viene da `data-ordine="1"` … `"10"` (dieci regole nel CSS, niente `style=`).
- **Movimento ridotto:** `attesa` ferma, arco intero; `pronto` senza animazioni nel componente (l'entrata la fa la pagina, §9.2).
- `motion="none"` (predefinito, A22): come oggi.

## 9. Pronto

### 9.1 Telefono

Pagina `.tema-notte`, fondo `--color-notte`, colonna con margini 24.

- **Arco:** `HouseArch size="pronto" motion="pronto"`, centrato, cima a `calc(var(--space-16) + var(--space-12) + var(--space-half) + var(--area-sicura-alto))` (114).
- **Titolo `h1`:** `--space-8` sotto l'arco. 700 `--text-titolo-entrata-size` / `--text-titolo-entrata-line` (36/40), tracking `--text-titolo-pagina-tracking` (differenza 11), `--color-latte` (15,11:1), a sinistra. Con un nome lungo va a capo.
- **Fatti:** `ul.fatti-pronto`, `--space-6` sotto la riga da 40 del titolo (con il titolo da 36 lo spazio passa da 28 a 24: la prima riga dei fatti resta dove la mette la tavola, residuo 2). Ogni `li`: griglia `var(--size-icona-l) minmax(0, 1fr)`, `column-gap: calc(var(--space-3) + var(--space-half))` (14), `padding-block: var(--space-4)`, testo 400 `--text-controllo-*` `--color-latte`; icona 24 nuda `--color-logo-b-notte` (8,67:1), `aria-hidden`: `calendar` (impegni), `user-plus` (inviti), `sparkles` (spesa). Filo `--border-sottile` `--color-notte-filo` tra i fatti (decorativo), non dopo l'ultimo.
- **Pulsante:** «Vai a Oggi», `Button onNight` primario a tutta larghezza, in fondo (`margin-block-start: auto`, almeno `--space-6` sopra), `calc(var(--space-8) + var(--area-sicura-basso))` dal fondo. Non fisso.
- Con un solo fatto (CA-26) titolo e fatto restano dove sono, il pulsante resta in fondo.

### 9.2 Entrata (circa 5 s)

- Tempi, tutti con `--curva`: arco 0–1400; adesivi §8.4; titolo: opacità 0 → 1 e `translateY(var(--space-3))` → 0 in `--durata-entrata-frase` (900), con ritardo `--pronto-dopo-adesivi` = `--durata-tetto-disegno + (conto − 1) × --passo-adesivo + --durata-adesivo` (con 5 persone 3140). La pagina mette sul `main` la classe `pronto--n<conto>` (da 1 a 10) e il CSS ne ricava il ritardo, senza `style=`. Fatti e pulsante insieme: opacità e `translateY(var(--space-2))` in `--durata-normale`, appena finito il titolo. Con 5 persone tutto finisce a 4340.
- `haptic("conferma")` all'evento `animationstart` del titolo, una volta.
- **Salto:** un tocco ovunque o un tasto qualsiasi (anche Tab) aggiunge `.pronto--saltato`: ogni animazione della pagina va alla fine in `--durata-salto` (150), senza ritardi. Se la vibrazione non era partita, parte ora. Anche il fuoco che arriva sul pulsante fa saltare.
- Il pulsante è nel DOM e raggiungibile da subito (mai `inert`, mai `visibility: hidden`); prima del salto è solo trasparente.
- **Movimento ridotto:** niente arco che si disegna né adesivi uno alla volta: la colonna intera entra in dissolvenza in `--durata-rapida` (200), senza spostamenti; vibrazione all'apertura (CA-28: tutto a opacità 1 entro 300 ms).
- Ritorno con «Indietro» del browser (pagina dalla cache): stato finale, niente entrata.

### 9.3 Computer (da 900 px e alta almeno 600)

Due metà di `AccessFrame` (A20), come i passi (§10), senza tacche né «Indietro».

- **Sinistra:** la scena di A20 che passa dalla sera al **giorno** (tavola 09): `AccessScene time="giorno"` (§11.4), dissolvenza in `--durata-tetto-scena` (400) all'arrivo su Pronto. Al buio resta la notte (D7). Movimento ridotto: subito il giorno. Frase (`p`, non titolo): «Benvenuti a casa.» · «Da adesso, la giornata di tutti in un colpo d'occhio.»
- **Destra** (gruppo 384, centrato nei due sensi, nessun arco): `h1` 700 `--text-titolo-pagina-*` `--color-inchiostro`; fatti come §9.1 ma su carta (testo `--color-inchiostro`, icone `--color-inchiostro-2` 5,86:1, filo `--color-filo`); «Apri Oggi» `Button` primario a tutta larghezza del gruppo, `--space-6` sotto i fatti, con il fuoco all'apertura (CA-39). Il modulo entra in dissolvenza `--durata-rapida`. Nessuna vibrazione.
- Buio: metà destra con i ruoli scuri, scena della notte.

### 9.4 Stati

- **Attesa:** §7.
- **Senza calendario né inviti:** un solo fatto (spesa).
- **Due inviti, o tre e più:** testi del requisito, una sola riga con `user-plus`.
- **Dieci persone:** disposizione compatta (§8.3); la colonna scorre se serve, il pulsante resta in fondo.
- **Errore:** `OnboardingError` com'è, senza nomi (CA-30).
- **Testo al 200 %:** titolo e fatti vanno a capo, l'arco resta della sua misura, la pagina scorre.

## 10. Computer: i quattro passi

Forma di A22 §4.3 (tavola 04): due metà di `AccessFrame variant="pagina"`.

### 10.1 Metà destra

- Gruppo `--size-modulo-accesso` (384), centrato nei due sensi (nota del Passo 11). `Steps` a tutta larghezza del gruppo, **ferme in cima** a `--space-12` dall'alto della metà, alla stessa altezza in tutti i passi (fuori dal gruppo centrato).
- Sopratitolo, `h1`, testi e contenuto come il telefono (stesse misure). Niente freccia e niente «Più tardi».
- Piede nel flusso, `--space-6` sotto il contenuto: «Indietro» `Button` secondario piccolo (alto 40, area 44) a sinistra, verso la destinazione della freccia; a destra il pulsante pieno piccolo, largo quanto il testo. Non fisso.
- Passo 1: «Continua» spento come §2.1. Passo 3: a destra «Continua senza calendario» **primario** (tavola 07), che diventa «Continua» con un collegamento. Passi 2 e 4: §10.3, §10.4.
- Sotto 760 px di altezza il gruppo parte da `--space-8` sotto le tacche e la metà destra scorre; la scena resta ferma (come A22).

### 10.2 Frasi della scena (`p`, non titoli)

- **Passo 1:** «Prima di tutto, la casa.» · «Quattro passi, due minuti. Tutto si cambia dopo, dalle impostazioni.»
- **Passo 2:** «<Casa Bianchi> prende forma.» con il cognome (stessa regola del titolo di Pronto), senza «La tua casa prende forma.» · «Un colore e un'iniziale per ognuno: si riconoscono in ogni pagina.» (la tavola dice «Sei colori, sei iniziali»: il numero cambia con la casa).
- **Passo 3:** «Gli impegni che hai già.» · «Li vedi accanto a quelli di casa, senza ricopiarli.»
- **Passo 4:** «Non da soli.» · «La casa funziona quando la vedono tutti gli adulti.»
- **Pronto:** «Benvenuti a casa.» · «Da adesso, la giornata di tutti in un colpo d'occhio.»

### 10.3 Passo 2 al computer

Elenco di righe come «Il tuo Nest» (differenza 9): `ul` con `aria-label` «Persone del Nest», una `ListRow avatar` per persona (pallino 40, nome 600, riga sotto del requisito). Tutta la riga è un `button` che apre `MemberSheet` (nella finestra); a destra, al posto della freccia, la parola «Cambia» (600 `--text-controllo-*`, sottolineata come `.btn-link`, ma è testo dentro il pulsante: nessun pulsante nel pulsante). Nome accessibile della riga: «Laura Adulto · riceverà un invito Cambia». Sotto l'elenco, `--space-4`, «Aggiungi una persona o un animale» `Button variant="link"` (apre `AddMemberSheet` nella finestra), assente con 10 membri.

### 10.4 Passo 4 al computer

Tavola 08 senza il campo mail (R§5):

- Sotto il testo e «Il link vale 7 giorni.», `--space-6`: «Manda il link a Laura» `Button` primario a tutta larghezza del gruppo (apre il foglio nella finestra da 480); sotto, `--space-3`, «Copia il link» `Button` secondario a tutta larghezza con l'icona `link` (come il «Copia il link» del foglio, con spinner e toast); sotto, `--space-3`, «Puoi invitare altre persone dopo, da «Il tuo Nest».» 400 `--text-piccolo-*` `--color-inchiostro-2`.
- Piede: «Indietro» e, a destra, «Lo faccio dopo» primario piccolo (al posto di «Salta per ora»).
- Dopo «Condividi» o «Copia il link»: il primo pulsante diventa «Manda di nuovo il link» **secondario** e a destra del piede c'è «Continua» primario.

## 11. Pezzi condivisi (nella PR `shared/primo-avvio`, regola del 21/12)

### 11.1 `ChoiceGroup`, schede con il disegno

`ChoiceOption.figure?: "solo" | "coppia" | "famiglia" | "coinquilini"`. Con `figure` la scheda ha `.scelta--disegno`: niente `.scelta__radio`, nessuna icona a sinistra; terza colonna `span.scelta__disegno` (`aria-hidden`) larga `calc(var(--space-16) + var(--space-4))` (80), contenuto centrato; `padding-inline-end` `--space-3` (centro del disegno a 52 dal bordo, tavola). Il resto è la scheda A (#1049, #1028): titolo 600 16/22, riga sotto 14/20 con 4 sopra, bordo, fondo, mouse, premuto, fuoco, disabilitato.

Disegno `span.cerchi-casa`, in riga e allineato in basso (`align-items: end`); ogni `span.cerchi-casa__cerchio` ha bordo `--border-scelta` (2) `currentColor` (`--color-inchiostro`), raggio tondo, fondo trasparente.

- **`solo`:** un cerchio `--size-icona-l` (24).
- **`coppia`:** due da 24 sovrapposti: il secondo con `margin-inline-start: calc(var(--space-1) * -1)` (−4). Largo 44.
- **`famiglia`:** i due di `coppia`, poi due da `--size-icona-s` (16), `--space-1` dopo i grandi e `--space-half` tra loro. Largo 80.
- **`coinquilini`:** tre da `--size-avatar-xs` (18), `--space-half` tra loro. Largo 58.
- **Scelta:** `.scelta[aria-checked="true"] .cerchi-casa__cerchio { background-color: currentColor; }`, `transition: background-color var(--durata-normale) var(--curva)` (nota di Fable: «il disegno si riempie (300 ms)»); movimento ridotto: nessuna transizione. Sulla tavola tra i due cerchi pieni grandi si vede un filo bianco: residuo sotto 1 px.
- Il disegno è decorativo: la scelta la dicono `aria-checked`, il bordo da 2 e il fondo, chiara anche senza colori.
- Galleria: «ChoiceGroup · schede con il disegno», senza scelta e con «In famiglia, con figli» scelta, in chiaro e al buio.

### 11.2 `HouseArch`

Props nuove `size` (§8.1), `people[].pending` (§8.2), `people[].kind` (§8.3), `motion` (§8.4); inclinazione degli adesivi per posizione (§8.3), senza prop. Galleria: «Tetto · attesa», «Tetto · Pronto» (Marco, Laura in attesa, Sofia, Tommaso, Biscotto) e «Tetto · Pronto, dieci persone», ognuno con «Rivedi il movimento».

### 11.3 `FaceGrid addLine`

Prop `addLine?: string`: riga sotto «Aggiungi» (`span.volti__riga`), stessa forma delle righe dei volti. Nome accessibile del pulsante «Aggiungi una persona o un animale».

### 11.4 `AccessScene time="giorno"`

Stessa geometria della forma «accesso» (`viewBox="0 0 720 800"`, casa, colline, sole), colori `--color-scena-pomeriggio-*` già in `:root`, solo in chiaro. Predefinito `time="sera"` (com'è). Il passaggio sera → giorno è una dissolvenza tra i due gruppi in `--durata-tetto-scena`. Al buio la scena resta la notte.

### 11.5 Altri

`src/lib/share.ts` (`shareOrCopy` con testo, R§10): nessun aspetto. `.passo-avvio*` (§2), `.campo-messaggio__link` (§6.2) e `.fatti-pronto` (§9.1) sono classi di disposizione nel CSS del primo avvio.

## 12. Testi nuovi (non scritti nel requisito)

Tutti in `it.ts` (CA-i18n).

- **`aria-label` dei gruppi:** passo 1 «Chi vive con te?»; passo 2 «Persone del Nest»; passo 3 «Calendari da collegare».
- **Tacche:** «Passo <n> di <totale>».
- **Aggiungi (passo 2):** «Aggiungi» · «una persona o un animale».
- **Riga in attesa di sincronizzazione (nascosto):** «Caricamento in corso».
- **Nota del messaggio a 280 caratteri** (al posto della nota normale finché il testo è a 280): «Hai scritto il massimo: 280 caratteri.»
- **Frasi della scena al computer:** §10.2.
- **Pronto al computer:** «Apri Oggi» (R).
- **Lista di partenza completata, telefono** (sotto la lista): «Tutto pronto. Questa lista sparisce da sola domani.»
- **Lista di partenza completata, computer** (sotto il riquadro, tavola 02): «Tutto pronto. Questo riquadro sparisce da solo domani.»
- **Titolo del documento:** «Chi vive con te?», «Chi c'è nel tuo Nest?», «Porta qui il tuo calendario», «Invita <nome>» (è un adulto, non un figlio), «Stiamo preparando la casa», «La casa è pronta».

## 13. Token nuovi

Uguali nei due temi (`:root`, una volta), in `globals.css` e `docs/agenti/design/token.css` nella PR `shared/primo-avvio`; elenco anche in `riferimento/token.md`.

| Variabile                         | Valore   | Uso                                                                   |
| --------------------------------- | -------- | --------------------------------------------------------------------- |
| `--size-tetto-pronto-larghezza`   | `279px`  | arco di Pronto (`HouseArch size="pronto"`)                            |
| `--size-tetto-pronto-altezza`     | `225px`  | arco di Pronto                                                        |
| `--size-tetto-attesa-larghezza`   | `126px`  | arco di «Stiamo preparando la casa» (`size="attesa"`)                 |
| `--size-tetto-attesa-altezza`     | `100px`  | arco di «Stiamo preparando la casa»                                   |
| `--size-avatar-tetto-s`           | `60px`   | adesivo di figli e animali sotto il tetto; tutti nella forma compatta |
| `--text-avatar-tetto-s-size`      | `22px`   | iniziale dell'adesivo da 60 (in px come le altre iniziali, #313)      |
| `--durata-tetto-attesa`           | `2800ms` | un giro dell'arco che si disegna e si cancella                        |
| `--durata-tetto-disegno`          | `1400ms` | l'arco di Pronto che si disegna                                       |
| `--durata-adesivo`                | `700ms`  | entrata di un adesivo                                                 |
| `--passo-adesivo`                 | `260ms`  | distanza tra l'entrata di due adesivi                                 |
| `--durata-tetto-scena`            | `400ms`  | scena del computer che passa dalla sera al giorno (Pronto)            |
| `--inclinazione-adesivo-sinistra` | `-4deg`  | adesivi del tetto in posizione 1, 4, 6, 9 (§8.3)                      |
| `--inclinazione-adesivo-destra`   | `4deg`   | adesivi del tetto in posizione 2, 7                                   |
| `--inclinazione-adesivo-lieve`    | `3deg`   | adesivi del tetto in posizione 5, 10                                  |

Nessun colore nuovo. Il titolo di Pronto usa token esistenti (`--text-titolo-entrata-*`, differenza 11).

## 14. Primo Oggi: la lista di partenza

Il disegno è quello di A1 (`StarterList`, classi `.lista-ingresso*`, `og1-10`). A21 cambia il contenuto (R§8) e aggiunge:

- **Riga dell'invito (4ª):** `.lista-ingresso__passo--attesa` (tondo tratteggiato, titolo 400, etichetta «Invito inviato»), non toccabile. Fatta (invito accettato): riga fatta normale, senza etichetta.
- **Completata, nelle 24 ore:** tutte le righe fatte, nessuna toccabile, conto «3 di 3» o «4 di 4». Sotto la lista, `--space-3`, `p.lista-ingresso__fine` 400 `--text-corpo-*` `--color-inchiostro-2` con il testo di §12. Nessuna festa, nessun movimento.
- **Dopo 24 ore:** la sezione non c'è, nessuno spazio vuoto.
- **Computer:** colonna destra al posto dei «prossimi giorni», nel riquadro delle tavole 01–02 (A1), stessi testi del telefono (R, domanda 4) e la frase di fine della tavola (§12).
- **Buio:** ruoli (tavole `scuro-derivato/01`, `02`).

## 15. Accessibilità

**Contrasti** (WCAG 2.1, valori dei token):

- `--color-inchiostro` su `--color-carta` / scheda scelta `--color-carta-2`: 15,76:1 / 14,51:1 (buio 14,28:1 sulla scelta).
- `--color-inchiostro-2` su `--color-carta` / `--color-carta-2`: 5,86:1 / 5,40:1 (buio 8,51:1).
- Pulsante spento, `--color-inchiostro-2` su `--color-premuto`: 5,06:1, buio 6,58:1 (controllo disabilitato, comunque sopra 4,5).
- Cerchi del disegno `--color-inchiostro` sul bianco: 15,76:1 (decorativi).
- `--color-latte` su `--color-notte` (titolo e fatti di Pronto): 15,11:1.
- `--color-latte-2` su `--color-notte` (testo dell'attesa, tratteggio): 11,02:1.
- Icone dei fatti `--color-logo-b-notte` su notte: 8,67:1.
- Arco `--color-logo-a-notte` su notte: 13,85:1 (decorativo).
- `--color-adesso-testo` su `--color-latte` («Vai a Oggi»): 15,76:1.
- Filo dei fatti `--color-notte-filo` su notte: 2,00:1, solo decorativo.
- Anello del fuoco: `--color-fuoco` sui passi 11,86:1, `--color-latte` sulla notte 15,11:1.
- Tacca spenta (1,31:1), tondo tratteggiato e cerchio di «Aggiungi»: decorativi, mai unico segno.

**Struttura e fuoco**

- Un solo `h1` per pagina (l'attesa non ne ha, §7). Al computer la frase della scena è un `p`; scena, arco, adesivi e disegni sono `aria-hidden`. Le tacche sono `progressbar` con il nome e non prendono il fuoco.
- **Passo 1:** freccia → gruppo (una fermata, frecce e Spazio, Invio non sceglie) → (avviso con «Riprova») → «Continua» (spento ma raggiungibile, con la nota nella descrizione). Computer: gruppo → «Indietro» → «Continua».
- **Passo 2:** freccia → volti in ordine → «Aggiungi» → «Continua». Computer: righe → «Aggiungi una persona o un animale» → «Indietro» → «Continua».
- **Passo 3:** freccia → «Più tardi» → (avviso) → righe (la pillola è l'unico arresto della riga) → pulsante del piede. Il conto e «Collegato» si annunciano con lo stato della riga (`ConnectRow`).
- **Passo 4:** freccia → «Manda il link a Laura» → «Lo faccio dopo». Foglio: X, campo (fuoco all'apertura), «Copia il link», «Condividi». Alla chiusura il fuoco torna su «Continua» se l'invito è nato, altrimenti sul pulsante che ha aperto il foglio.
- **Pronto:** «Vai a Oggi» è l'unico controllo; un tasto salta il movimento senza perdere il tasto (Tab porta comunque sul pulsante). Computer: fuoco su «Apri Oggi».
- **Aree di tocco (CA-40):** schede ≥ 84 × 342; volti e «Aggiungi» larghi 114 e alti almeno 120; pillole «Collega» con tutta la riga; «Più tardi», «Lo faccio dopo», «Manda di nuovo il link» e «Copia il link» del foglio con area 44 (`.btn-link`); pulsanti 52; freccia e X 44. Nessuna area si sovrappone (la barra ha colonne separate).
- **Testo al 200 %:** tutto va a capo, il piede smette di essere fisso (§2), niente scorrimento orizzontale; il disegno delle schede resta della sua misura nella sua colonna.

## 16. Che cosa cambia nel codice di oggi (solo aspetto)

- `OnboardingStep`: il `ChoiceGroup` locale con `.cerchi-membri` e `.scelta__radio` lascia il posto a `ChoiceGroup figure` (§11.1); i testi di `choices.ts` vanno in `it.ts`.
- `PeopleStep`: da righe a `FaceGrid` (telefono) e `ListRow avatar` (computer).
- `CalendarStep`: da `.scheda .lista` con `.logo-marchio` a `ConnectList` e `ConnectRow`; tolta la terza promessa.
- `InviteStep`: tolto il riquadro del codice; foglio del messaggio nuovo.
- `ReadyScreen` e il suo caricamento: §7 e §9. Gli scheletri (`*Skeleton.tsx`): forme dei §3–§6.
- Riferimenti visivi e spec da aggiornare: cercare in `tests/` «Solo io», «In due direzioni», «Invito condiviso con», `cerchi-membri`, `logo-marchio`, `codice-invito`, `split-onboarding` (LEZIONI «Pagina ridisegnata…»).

## 17. Richieste condivise

Tutte nella PR della pagina su `shared/primo-avvio` (servono solo ad A21): token §13; `ChoiceGroup figure`; `HouseArch` `size`, `pending`, `kind`, `motion` e inclinazione; `FaceGrid addLine`; `AccessScene time="giorno"`; `shareOrCopy` con testo. Voci in `riferimento/componenti.md` (sezione «Primo avvio 2.0 (#554, A21)») e `riferimento/token.md`. Da A12 (PR `shared/calendari-collegati`, #545): icone `google` e `outlook`, `List flush lines={false}`, `ConnectRow inactive`. Nessuna icona nuova di A21: `calendar`, `user-plus`, `sparkles`, `eye-off`, `settings`, `share`, `link`, `plus`, `check`, `circle-alert`, `wifi-off` sono nello sprite.
