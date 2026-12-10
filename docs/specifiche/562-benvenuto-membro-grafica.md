# #562 · B3 Benvenuto del nuovo membro · specifica grafica

Designer, 10/12/2026. Fonti: `docs/design/telefono/decisioni-p8/ap1-31`–`ap1-35` (Passo 8) e, per il computer, `docs/design/computer/partenza-messaggio-foto-mail-p12-16/03`, `04`, `05` (Passo 13, con le scure derivate in `scuro-derivato/`). Il requisito dice «nessuna tavola» per il computer: le tavole ci sono, e qui valgono. Base: la specifica grafica di A1 (`534-oggi-grafica.md`): cima, conti, «La giornata», riquadri di casa, stati, scheletro e movimenti restano quelli. Qui solo quello che le PNG non dicono. Misure lette sulle PNG (780 px divise per 2; computer 2560 px divise per 2).

## 1. Componente nuovo: riquadro di cima (`.riquadro-cima`)

Il riquadro «Sei in», «È ancora tutto da riempire» e «In casa» è lo stesso pezzo della sintesi del mattino di B1 (`pagine-mancanti-p7/mn1-19`, «La giornata in breve»). Non è l'`Alert` di F4a (che ha l'icona accanto al testo): si definisce una volta in `componenti.md`, la costruisce la prima tra B3 e B1 che parte (`richiesta-condivisa`, sezione 7).

| Parte                        | Misure e token                                                                                                                                                                                                                                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contenitore                  | `section` con `aria-labelledby` sul titolo. Fondo `--color-carta-2`, nessun bordo, nessuna ombra, raggio `--radius-l`, padding `--space-4`. A tutta larghezza della colonna.                                                                                                                                                                |
| Riga piccola (`__sopra`)     | Icona 20 (`--size-icona-m`) in `--color-inchiostro-2`, `aria-hidden`; a `--space-3` il testo 400 `--text-corpo-*` `--color-inchiostro-2` («Sei in Casa Bianchi», «In casa»). Va a capo sotto sé stesso, mai sotto l'icona.                                                                                                                  |
| X (`__chiudi`)               | `.btn-icona--nudo` 44 con `x` 20 in `--color-inchiostro-2`, in alto a destra, con margine `calc(-1 * var(--space-3))` in alto e a destra (il segno cade a 26 px dal bordo, come nella PNG). La riga piccola lascia libero lo spazio della X.                                                                                                |
| Titolo (`__titolo`)          | `h2`, 700, `--text-sottotitolo-size` / `--text-sottotitolo-line` (17/25), `--color-inchiostro`. `--space-2` sopra.                                                                                                                                                                                                                          |
| Testo (`__testo`)            | 400, `--text-corpo-size` con interlinea `--text-corpo-forte-line` (15/20, misurata: tre righe a 20 px), `--color-inchiostro-2`. `--space-1` sopra.                                                                                                                                                                                          |
| Azione (`__azione`, facolt.) | Solo in «In casa»: `a.btn-tenue` (quieto piccolo, alto 40, area 44) «Guarda chi c'è», 600 `--text-controllo-*`, `--space-2` sopra. Nella PNG il fondo del pulsante è uguale a quello del riquadro (`--color-carta-2` su `--color-carta-2`): a riposo si vede solo il testo. Si tiene così; passaggio del mouse e premuto `--color-premuto`. |
| Distanze                     | Primo riquadro a `--space-5` dal filo sotto i conti (misurato 18–20); tra due riquadri di cima, e tra l'ultimo e «Per cominciare», `--space-3`; poi `--space-10` prima della testa della giornata, come A1.                                                                                                                                 |

Icone: «Sei in» e «È ancora tutto da riempire» `house`; «In casa» `user-plus` sul telefono (`ap1-33`) e `house` sul computer (tavola `04`): la tavola del computer le distingue così e la specifica la segue (domanda 2). Entrambe già nello sprite.

## 2. «Per cominciare» (`.lista-ingresso`)

Riquadro come i riquadri di casa di A1, con le misure prese da `ap1-31`/`ap1-32`:

| Parte            | Misure e token                                                                                                                                                                                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Riquadro         | Fondo `--color-superficie`, bordo `--border-sottile` **`--color-filo`** (misurato `#E4E8E5`, non `--color-filo-2`), raggio `--radius-l`, padding `--space-6` sopra, `--space-4` ai lati, `--space-2` sotto.                                                                                             |
| Testa            | `h2` «Per cominciare» 700 17/25 (`--text-sottotitolo-*`) + a `--space-2` la meta 400 `--text-corpo-*` `--color-inchiostro-2` («3 passi», «1 su 3»), sulla stessa riga, `flex-wrap: wrap`. Niente X (default 4 di DB-5).                                                                                 |
| Righe            | `ul.lista-ingresso__passi`, ciascuna griglia `auto minmax(0, 1fr)` con passo `--space-4`, padding `--space-3` in verticale, filo `--border-sottile` `--color-filo` tra le righe (non sopra la prima né sotto l'ultima), largo quanto il contenuto del riquadro. Tondo centrato in verticale sulla riga. |
| Tondo            | Il disegno di `.tondo-spunta` 2.0 (24, anello `--border-medio` `--color-filo-campo`; fatto: fondo `--color-pieno` con `check` 16 `--color-latte`), ma **non è un controllo**: `span` con `aria-hidden`, senza area di tocco propria. Il passo si segna da solo.                                         |
| Testo, non fatto | Titolo 600 `--text-titolo-barra-*` (16/22) `--color-inchiostro`; sotto 400 `--text-corpo-*` `--color-inchiostro-2`. Tutta la riga è un `a` (area ≥ 44, misurata 65), passaggio del mouse e premuto `--color-premuto` da bordo a bordo della riga.                                                       |
| Testo, fatto     | Titolo **400** `--color-inchiostro-2` (misurato `#55686C`: si attenua con il colore, non con l'opacità, e non si barra); sotto uguale a prima con il testo della regola 5. La riga è un `li` senza link, senza passaggio del mouse.                                                                     |
| Frase finale     | Fuori dal riquadro, sotto, a `--space-3`: `p` 400 `--text-corpo-size` con interlinea `--text-corpo-forte-line`, `--color-inchiostro-2`, allineata al bordo sinistro del riquadro. Solo con 3 su 3.                                                                                                      |

## 3. «La giornata» nella casa vuota (`ap1-35`)

Differenze con il vuoto di A1 (`og1-11`, «Oggi è una giornata libera» con «Guarda domani»):

- Testa: «La giornata» senza meta; il + pieno resta a destra (stesso nome «Nuovo impegno»). Tra la testa e il riquadro `--space-3`.
- Riquadro: fondo `--color-superficie`, bordo `--border-sottile` `--color-filo-2` (misurato `#C3CCC9`), raggio `--radius-l`, padding `--space-4`. Non è il «Vuoti» di F4a: non è tutto un pulsante.
- Dentro, in colonna: icona `sun` 24 (`--size-icona-l`) `--color-inchiostro`, `aria-hidden`; a `--space-4` il titolo `h3` 700 17/25 «Oggi niente in calendario»; a `--space-1` la frase 400 15/20 `--color-inchiostro-2`; a `--space-6` il pulsante secondario (`.btn-secondary` 2.0: alto 52, filo inchiostro, raggio `--radius-pulsante`), largo quanto il testo con padding `--space-6`, mai a tutta larghezza.
- I conti dicono «Nessun impegno», «Niente da fare», «Niente in spesa» (600 `--color-inchiostro-2`, come lo zero di A1).

## 4. Ordine sotto i conti (regola 4, confermata)

Telefono e colonna unica, dall'alto:

1. riquadro «Sei in» **oppure** «È ancora tutto da riempire» (al più uno);
2. riquadri «In casa», il più recente sopra, al più due (chi entra può averne, se dopo di lui è entrato un altro adulto);
3. sintesi del mattino o avviso del primo giorno di B1 (#560);
4. «Per cominciare» (con la frase finale);
5. «La giornata», poi il resto di A1.

Il benvenuto sta sopra la sintesi perché dice dove sei: la sintesi presuppone che tu lo sappia. L'avviso d'errore di A1 («Aggiornamento non riuscito», «Non riusciamo a salvare…») sta sempre sopra i riquadri di cima, subito sotto i conti. «Per cominciare» e la lista di partenza di chi crea (A1 §7.3) non compaiono mai insieme.

## 5. Computer, finestra stretta, tema scuro

| Larghezza                                                       | Disposizione                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1280 (tavole `03`, `04`, `05`)                                  | Colonna sinistra (7fr): riquadri di cima e sintesi in cima, nell'ordine della sezione 4, poi «La giornata» (con il + leggero di A1, non il quadrato pieno). Colonna destra (5fr): «Per cominciare» al posto di «I prossimi giorni», alla stessa altezza del primo riquadro di cima (le due colonne partono insieme, sotto la fascia). Senza «Per cominciare» la colonna destra è quella di A1 (`04`). |
| 1440 (nessuna tavola, ricavato)                                 | Le tre colonne di A1: nella prima i riquadri di cima e poi «La giornata»; nella seconda i riquadri di casa; nella terza «Per cominciare» al posto di «I prossimi giorni». Stesse misure di 1280.                                                                                                                                                                                                      |
| 900–1279, e pannello aperto a 1280 con la seconda colonna sotto | Una colonna: ordine del telefono (sezione 4), quindi «Per cominciare» **prima** della giornata, non in fondo con la seconda colonna (ricavato: in fondo nessuno lo vedrebbe).                                                                                                                                                                                                                         |
| Web da telefono, tablet                                         | Come il telefono e come A1.                                                                                                                                                                                                                                                                                                                                                                           |

Sul computer, dalle tavole:

- Il riquadro di cima è largo quanto la colonna; il testo sta su due righe a 1280. Misure interne uguali al telefono. La tavola `04` lascia sotto «Guarda chi c'è» un vuoto più alto del padding: non si riproduce, vale il padding `--space-4`.
- **Casa vuota (`05`):** i conti mostrano `0` con l'etichetta (come il primo giorno di A1 sul computer) e «Per cominciare» **c'è** nella colonna destra. Il telefono invece segue `ap1-35`: niente lista. È una differenza con il default 1 del requisito, che conosceva solo `ap1-35`: domanda 1.
- «Per cominciare» con il mouse: passaggio sulla riga `--color-premuto`; Invio apre il passo. Non c'è la scorciatoia Spazio della tavola `01` (quella è la lista di chi crea, A21, dove si spunta a mano).

**Tema scuro (D7).** Solo token semantici, nessuna regola propria: il riquadro di cima prende `--color-carta-2` scuro (`#172224`), «Per cominciare» e il vuoto `--color-superficie` scuro con i loro fili; il tondo fatto `--color-pieno` scuro con `--color-latte`. Le tavole `scuro-derivato/03`–`05` lo confermano (non sono approvate una per una: vale la tavolozza). Nessun colore scritto a mano, nessun `prefers-color-scheme` nella pagina.

## 6. Stati, movimenti, testi

### Stati

| Stato                               | Cosa si vede                                                                                                                                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Caricamento                         | Lo scheletro di A1, senza forme per i riquadri di B3: non si sa prima se ci saranno. Arrivano con il resto della pagina, insieme (regola 7).                                                                                                                                                |
| Errore di lettura                   | L'errore di A1 «Non riusciamo a caricare la giornata» con «Riprova»; nessun riquadro di B3 (CA-24).                                                                                                                                                                                         |
| Senza rete, con la copia di A1      | I riquadri di B3 non ci sono (regola 10). La pagina è quella di A1 senza rete.                                                                                                                                                                                                              |
| Rete persa a pagina aperta          | Le X dei riquadri già visibili sono `disabled` (`--opacity-disabilitato`, nessun passaggio del mouse) con `aria-describedby` sull'avviso senza rete di A1, che spiega il perché. Le righe di «Per cominciare» restano link.                                                                 |
| Chiusura in corso                   | Il riquadro è già uscito (sezione «Movimenti»): nessun indicatore.                                                                                                                                                                                                                          |
| Chiusura non salvata                | Il riquadro torna al suo posto e sopra i riquadri compare l'avviso d'errore pieno di A1 (`--color-allerta-fondo`, `circle-alert`, `role="alert"`) con il testo della tabella sotto, senza «Riprova»: si riprova con la X. L'avviso sparisce alla chiusura riuscita o alla lettura seguente. |
| Passo trovato fatto a una rilettura | Il tondo si riempie e il testo si attenua (sezione «Movimenti»); la meta diventa `{k} su 3`. Nessun toast.                                                                                                                                                                                  |
| Lista finita                        | `ap1-32`: tre righe fatte, meta «3 su 3», frase finale sotto.                                                                                                                                                                                                                               |

### Movimenti

| Cosa                                       | Movimento                                                                                                                                                                                                                                                                                                              | Movimento ridotto                                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Entrata                                    | Con la pagina, nessun movimento proprio (`ap1-31`).                                                                                                                                                                                                                                                                    | uguale                                                                                         |
| X: il riquadro esce                        | In `--durata-rapida` (200 ms) con `--curva`: `opacity` 1 → 0 e `translateY(calc(-1 * var(--space-3)))`, «sale». Alla fine si toglie; quello che sta sotto sale al suo posto in `--durata-rapida` solo con `transform` (FLIP), mai animando l'altezza. Nessuna vibrazione. Poi il fuoco va sull'`h1` (`tabIndex={-1}`). | Dissolvenza in `--durata-salto` (150 ms), niente `transform`; il resto prende il posto subito. |
| Riquadro che torna (errore)                | Ricompare dove era con dissolvenza in `--durata-salto`, senza scorrere.                                                                                                                                                                                                                                                | uguale                                                                                         |
| Da «È ancora tutto da riempire» a «Sei in» | Alla rilettura il contenuto cambia nel posto con dissolvenza in `--durata-salto`; «Per cominciare» compare con la stessa dissolvenza.                                                                                                                                                                                  | uguale                                                                                         |
| Passo fatto                                | Tondo pieno in `--durata-salto` (opacità del fondo e della spunta, come la spunta di A1); colore del testo in `--durata-rapida`. Le righe non cambiano ordine. Vibrazione leggera una volta (regola 6).                                                                                                                | il tondo si riempie senza dissolvenza, il resto uguale                                         |
| Frase finale                               | Compare con dissolvenza in `--durata-salto`.                                                                                                                                                                                                                                                                           | uguale                                                                                         |

### Testi che le PNG non hanno

In `src/components/oggi/messages/it.ts` (CA-i18n), chiavi indicative.

| Chiave                       | Testo                                                                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `welcome.titleNoInviter`     | «Ti hanno tenuto il posto» (default confermato: dice la stessa cosa senza nome e senza genere)                                                 |
| `welcome.emptyTextNoInviter` | «La casa è appena nata. Comincia tu da una cosa: un impegno, o la prima riga della spesa.» (confermato)                                        |
| `joined.title`               | «{name} ora è in {household}» (domanda 4, forma neutra decisa dal coordinatore)                                                                |
| `steps.meta`                 | zero «3 passi» · «{k} su 3»                                                                                                                    |
| `steps.doneHidden`           | testo nascosto dopo il titolo di una riga fatta: «, fatto»                                                                                     |
| `steps.calendarDone`         | «{providers}, {n} impegni» · one «{providers}, 1 impegno» · ripiego «{provider} collegato»                                                     |
| `steps.notificationsDone`    | «La sera prima e un'ora prima» · altrimenti «Fatto»                                                                                            |
| `dismissFailed`              | «Non riusciamo a salvare. Controlla la connessione e riprova.» (testo del requisito, CA-4 e CA-22)                                             |
| `aria.close`                 | «Chiudi», con `aria-describedby` sul titolo del riquadro (con due «In casa» si capisce quale si chiude)                                        |
| `push.memberJoined`          | titolo «{name} ora è in {household}» · corpo «Ora avete lo stesso calendario e le stesse liste.»                                               |
| `push.memberJoinedHidden`    | con «Nascondi il contenuto» acceso (forma di `mn1-39`): titolo «FamilyNest» · corpo «C'è una persona nuova in casa». Nessun nome, nessun Nest. |

Il push non ha tavola nascosta per questo tipo: la frase segue lo schema di `mn1-39` («Una scadenza si avvicina»), dice che è successo senza dire chi. Lo compone F8 #508 insieme agli altri.

## 7. Componenti e richieste

Usati: conti, testa della giornata, + pieno e + leggero, avviso d'errore pieno, avviso senza rete (A1 #534); `.btn-secondary`, `.btn-tenue`, `.btn-icona--nudo` (F4a #503, F5 #506); disegno di `.tondo-spunta` (F4b #504).

`richiesta-condivisa` (definiti in `componenti.md`, sezione «Riquadro di cima e lista di chi entra»):

1. `TodayNotice` (`.riquadro-cima`, `__sopra`, `__icona`, `__etichetta`, `__chiudi`, `__titolo`, `__testo`, `__azione`, stato `--uscita`): lo usano B3 e B1 #560. Possiede X, stato disattivato, uscita e ritorno; la pagina passa testi, icona, azione e la callback di chiusura (LEZIONI: il componente possiede le azioni).
2. `.lista-ingresso` (`__testa`, `__meta`, `__passi`, `__passo`, `__passo--fatto`, `__tondo`, `__fine`): lista di chi entra. Si tiene separata da `.lista-partenza` di chi crea (A21), che ha la spunta a mano.
3. `.giornata-vuota--casa` (variante del vuoto di A1 con icona, titolo, frase e pulsante secondario).

Nessun token nuovo: `--durata-salto` è quello di F6 #507.

## 8. Accessibilità

- Contrasti (chiaro / scuro): titolo `--color-inchiostro` su `--color-carta-2` 14,51 / 14,28; riga piccola, testo e X `--color-inchiostro-2` su `--color-carta-2` 5,40 / 8,51; righe fatte e frase finale `--color-inchiostro-2` su bianco 5,86 / 8,04; anello del tondo vuoto `--color-filo-campo` 3,19 / 4,80; tondo fatto `--color-pieno` 15,76 / 3,19 sulla superficie, spunta `--color-latte` 15,76 / 4,82; «Guarda chi c'è» `--color-inchiostro` su `--color-premuto` (premuto) 13,6 / 11,04. Il riquadro di cima su `--color-carta` non ha bordo (1,08:1): è un fondo, non un controllo.
- Il fatto non si dice solo con il colore: c'è la spunta e, per chi usa un lettore, «, fatto» dopo il titolo; la riga fatta non è un link.
- Righe non fatte: `a` con nome = titolo visibile e il sottotitolo in `aria-describedby` (axe `label-content-name-mismatch`).
- Ordine del fuoco: nel DOM di ogni riquadro di cima prima il contenuto e «Guarda chi c'è», poi la X (messa in alto a destra con la griglia); quindi telefono: … conti → avviso d'errore → riquadri di cima (azione, X) → sintesi B1 → righe di «Per cominciare» → + della giornata → «Aggiungi un impegno» → resto di A1. Computer: colonna sinistra (riquadri, giornata), poi colonna destra («Per cominciare»).
- Dopo la X il fuoco va sull'`h1` del saluto; dopo un errore di chiusura resta sull'`h1` e l'avviso si annuncia con `role="alert"`.
- Aree di tocco: X 44; righe di «Per cominciare» ≥ 44 (65); «Guarda chi c'è» 40 con area 44; «Aggiungi un impegno» 52.
- Testo al 200%: la riga piccola va a capo accanto all'icona e la X resta in alto a destra; testa di «Per cominciare» con la meta sotto il titolo; pulsante del vuoto che va a capo dentro, mai fuori dal riquadro.

## 9. Domande per il coordinatore

1. **Lista nella casa vuota sul computer.** La tavola `05` (Passo 13, più recente) mostra «Per cominciare» con il riquadro «È ancora tutto da riempire»; `ap1-35` no. La specifica segue ciascuna tavola sul suo schermo (computer sì, telefono no) e non tocca CA-13 (390 px). Se il coordinatore preferisce la stessa regola ovunque, la più recente è quella del computer: allora cambiano il default 1 e CA-13.
2. **Icona di «In casa».** `user-plus` sul telefono (`ap1-33`), `house` sul computer (`04`). La specifica segue le tavole; usare `user-plus` anche sul computer la distinguerebbe da «Sei in» quando i due riquadri stanno uno sopra l'altro. Lo decide Francesco: proposta in `docs/agenti/proposte/oggi-benvenuto.md`.
