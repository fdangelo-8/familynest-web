# #552 · A19 Account e privacy · specifica grafica

Designer, 28/12/2026. Qui c'è solo quello che le tavole non dicono: quali tavole valgono, la disposizione a 390 e a 1280, chiaro e buio, gli stati di ogni sottopagina, i testi nuovi, i componenti e l'accessibilità. Righe, valori e dati stanno in `552-account-e-privacy.md` (citato con «§») e nella issue. Il guscio segue `506-guscio-navigazione-grafica.md`, la colonna e l'elenco del computer seguono `551-impostazioni-grafica.md` (citato con «551»). Le tavole sono a 2x: le misure qui sotto sono già divise per 2.

Questa specifica segue il requisito aggiornato dopo il controllo legale del 28/12 (C1–C5 e S1–S6). I testi di quel controllo stanno nel requisito, che qui non li ripete. Gli stati che ne derivano sono in §2.4, §3.3, §3.4, §3.5, §3.6, §3.7 e §3.9.

## 1. Quali tavole valgono

| Rotta o stato                    | Telefono                                          | Computer                                       |
| -------------------------------- | ------------------------------------------------- | ---------------------------------------------- |
| `/impostazioni/account`          | `pagine-mancanti-p7/mn1-08`                       | `computer/il-tuo-impostazioni-notifiche/07`    |
| `…/mail-e-password`              | `mn1-09`                                          | ricavata: colonna di 551 (§2.3)                |
| `…/consensi`                     | `mn1-10`                                          | ricavata                                       |
| `…/esporta`                      | `app-fase-b/cb1-47`, `cb1-48`                     | ricavata                                       |
| `…/elimina`                      | `cb1-50` (la casa resta), `cb1-52` (unico adulto) | ricavata                                       |
| foglio «Uscire da questa casa?»  | `cb1-49`                                          | finestra media al centro, ricavata             |
| «Il tuo account sarà eliminato…» | `cb1-51`                                          | ricavata: colonna al centro sul fondo di marca |
| Buio                             | nessuna tavola: tavolozza comune (§5)             | come il telefono                               |

- `mn1-11` (la prima domanda di «Chiedi a …») e `mn1-12` (i consensi in «Crea account») **non** sono di A19: il primo arriva con B15, il secondo è di A20 (#553).
- In `cb1-48` le scritte «Mentre la prepariamo», «Quando è pronta», «Se non riesce» sono **didascalie della tavola**, che mostra i tre momenti insieme. Nell'app si vede un riquadro alla volta, senza didascalia.
- In `cb1-47` la sezione «Dove arriva» e la riga «Mail» **non ci sono** finché mancano le mail (decisione del 28/12 sulla domanda 6). «Formato» resta (§3.4).
- In `mn1-10` la frase «Testi da far rivedere a chi segue la parte legale.» è una nota di Fable: non va nell'app.
- In `cb1-51` «la organizza lei» diventa «la organizza {Laura}» (domanda 10).
- In `mn1-09` la nota in fondo cambia per la doppia conferma (decisione del 28/12 sulla domanda 1): testo in §4.

## 2. Disposizione

### 2.1 Telefono (fino a 899 px, o alta meno di 600)

Valgono le regole delle pagine di dettaglio di 551 §2. In breve: testata con la sola freccia D (nessun `phone.title`), niente barra in basso, `h1` 700 `--text-titolo-pagina-*` a `--space-6` sotto la testata, frase sotto 400 `--text-sottotitolo-*` `--color-inchiostro-2` a `--space-2`, titoli di sezione `h2` 700 `--text-titolo-sezione-*` con `--space-10` sopra e `--space-3` sotto, fondo con `--space-10` più l'area sicura. Ogni rotta ha un solo `h1`.

Elenchi, per tipo di riga (componenti in §6):

- **Righe che portano altrove** (`mn1-08`; «Li scegli tu» di `mn1-10`): `List flush` + `ListRow` 2.0, con il filo tra le righe.
- **Righe ferme senza filo** (sessioni di `mn1-09`; «Servono per usare l'app» di `mn1-10`; «Che cosa c'è dentro» di `cb1-47`): `List flush lines={false}` (P2 di A12, §6 P1). Icona centrata sulla riga.
- **Conseguenze** (righe di `cb1-49` e `cb1-50`): `List flush lines={false}` con `iconTop`: l'icona sta sulla prima riga del testo.

### 2.2 Tablet in verticale (768–899 px)

La pagina del telefono in una colonna di `--size-colonna-tablet` (640), al centro (551 §2).

### 2.3 Computer (da 900 px e alta almeno 600)

Griglia `.impostazioni` di 551: elenco a sinistra, colonna di `--size-colonna-media` (600) a destra, con il filo in mezzo.

- **Elenco:** voce «Account e privacy» dopo «Privacy», icona `lock`, riga sotto «Mail, consensi, i tuoi dati» (tavola `07`). Su `/impostazioni/account` la voce ha `aria-current="page"`; nelle quattro sottopagine `aria-current="true"` (stessa regola di `SettingsNav`). Il fondo della voce scelta è uguale nei due casi.
- **Barra in alto:** titolo «Impostazioni» (`p`). Freccia indietro solo nelle quattro sottopagine, verso `/impostazioni/account`.
- **Colonna:** il contenuto del telefono senza la testata, con l'`h1` della pagina in cima (in `07` è «Account e privacy»). Le righe vanno da un bordo all'altro della colonna.
- **Piede fisso** (`PageFooter`, esporta ed elimina): è largo quanto la colonna, con il pulsante a destra largo quanto il suo testo (regola di `PageFooter`). La nota delle 24 ore di `cb1-47` sta sopra il piede, come ultima riga del contenuto, allineata a sinistra.
- **Fogli:** `Sheet layout="finestra-media"` (480), al centro con il velo.
- **«Esci da questo computer»** su `/impostazioni/account`, anche sul tablet in orizzontale (CA-3).
- **Fra 900 e 1279 px**, e con il contenitore sotto 720 px: le regole di 551 §2 (elenco sopra la colonna).

### 2.4 Senza Nest (`consensi`, `esporta` ed `elimina`, correzione legale C4)

Chi non ha un Nest non ha né il guscio né Impostazioni. Le tre pagine hanno la stessa forma del telefono a ogni larghezza:

- **Telefono:** freccia D verso `/onboarding`.
- **Da 900 px:** nessuna barra laterale e nessuna barra in alto. Una colonna di `--size-colonna-media` centrata in orizzontale, con `--space-10` sopra. La freccia D sta nuda in cima alla colonna, allineata al suo bordo sinistro, e porta a `/onboarding`. Il piede fisso è largo quanto la colonna.
- Questa disposizione è **ricavata**: nessuna tavola la disegna.

**Riga «Il tuo account» in `/onboarding`** (§1 del requisito, non disegnata; forma del designer):

- **Dove:** in fondo a ogni passo dell'onboarding, dopo l'azione principale e il suo aiuto, a `--space-10`. Sul telefono, se il passo ha il pulsante fisso, la riga sta nel contenuto, prima dello spazio del piede, e non dentro il piede. Da 900 px sta in fondo alla colonna del passo.
- **Forma:** `nav` con `aria-label` «Il tuo account». Un `p` con «Il tuo account» 400 `--text-piccolo-*` `--color-inchiostro-2`. Sotto, a `--space-1`, i tre link in riga separati da « · » (`aria-hidden`), come la riga «Informativa · Termini» di `mn1-12`: «Consensi», «Scarica i tuoi dati», «Elimina l'account». I link sono 600 `--text-piccolo-*` `--color-inchiostro`, sottolineati (`.btn-link` senza padding laterale), con area 44 in altezza. Vanno a capo interi quando lo spazio manca. «Elimina l'account» **non** è rosso: qui è solo un indirizzo, e il rosso arriva nella pagina.
- **Allineamento:** a sinistra, sul margine del contenuto. Niente filo sopra, niente riquadro.
- **Sopra notte** (passi con il fondo di marca): testo `--color-latte-2`, link `--color-latte`.
- È un'aggiunta all'onboarding. Va fatta anche nei riferimenti visivi di `/onboarding` (§9 del requisito).

## 3. Stati per pagina

### Comuni a tutte le rotte

- **Caricamento:** `loading.tsx` per rotta. Freccia, `h1` e frase compaiono subito (sono testi fissi). Il resto ha la forma di `.skeleton` di 551 §3: `ListRow` = cerchio 24 e due barre (40% e 60%); `ValueRow` = due barre (25% e 55%); interruttore = capsula 44 × 26; riquadro = rettangolo alto 88 con raggio `--radius-l`; pulsante fisso = barra alta `--size-azione` nel piede, inattiva. Le forme sono tante quante le righe vere: su `account` 1 + 4 + 3, sulle sessioni 2. `aria-busy="true"` e «Caricamento in corso» nascosto. Mai una rotella a pagina intera.
- **Errore di lettura:** `PageError` 2.0 con i testi standard e «Torna a Oggi» (senza Nest: «Riprova» soltanto). Si vedono freccia e `h1`, nessuna riga (CA-7). Sul computer l'errore sta nella colonna e l'elenco resta.
- **Senza rete:** `Alert variant="offline"` fermo sopra l'`h1`, con «Sei offline.» · «Puoi guardare i tuoi dati; per cambiarli serve la connessione.» (stesso testo di A17). I comandi restano attivi; ogni azione che non parte mostra il suo errore di rete.
- **Successo:** `Toast` 2.0, senza «Annulla» (nessuna di queste azioni si annulla con un tocco). Dopo un foglio il fuoco torna al comando che l'aveva aperto.

### 3.1 Account e privacy (`mn1-08`, `07`)

- **Normale:** la tavola senza «Blocco dell'app». «Mail e password» resta da sola nel primo gruppo e il gruppo «I tuoi dati» segue con `--space-10`.
- **Senza versione della privacy:** «Informativa sulla privacy» su una riga, centrata nella riga di 64 (CA-2).
- **«Esci da questo telefono»:** `ConfirmDialog` di oggi (`SIGN_OUT_TEXT`). Durante l'uscita il pulsante del dialogo mostra la rotella.
- **«Esci dalla casa» bloccata** (unico amministratore con altri adulti con account): la riga resta, `aria-disabled="true"`, senza freccia. Icona e titolo a `--opacity-disabilitato`. La riga sotto diventa `LEAVE_BLOCKED_NOTE` a colore pieno (`--color-inchiostro-2`), perché deve restare leggibile. Il tocco non fa niente.
- **«Elimina l'account»:** `ListRow tone="danger"`, **senza la freccia**: in `07` la riga non ce l'ha, mentre le altre righe che portano altrove sì. Resta un link verso `…/elimina`, con la stessa area di tocco.

### 3.2 Mail e password (`mn1-09`)

- **Normale con accesso con mail:** la tavola. La mail va a capo dove serve (`overflow-wrap: anywhere`), mai tagliata.
- **Password senza data:** solo l'etichetta «Password» con «Cambia», centrata nella riga (come A17).
- **Solo Apple e/o Google:** riga Mail senza «Cambia»; riga Password con il valore «Accedi con Google» (o le varianti), senza «Cambia»; nessuna nota in fondo (CA-9).
- **Apple o Google collegato:** `ListRow` ferma, titolo 600, riga sotto «Collegato» in `--color-inchiostro-2`, a destra l'icona `check` 20 in `--color-inchiostro` (decorativa: lo stato lo dice il testo).
- **Non collegato:** `ConnectRow` con `line="Non collegato"`. `busy` mentre parte verso il fornitore (rotella nella pillola, le altre righe ferme). Al ritorno con errore: `ConnectList errorText` sopra le due righe e la pillola dice «Riprova». Collegamento spento nel progetto (domanda 4): stessa riga senza pillola, con il solo «Non collegato».
- **Marchi:** Apple usa l'icona `apple` dello sprite. Google usa il marchio ufficiale quando entra come file dell'app (553 §1.4). Finché non c'è, la colonna dell'icona resta vuota, larga 24, così i testi restano allineati. Nessun segno inventato.
- **Sessioni:** una riga ferma per sessione (testi in §3 del requisito). Icone: `smartphone` per telefono e tablet, `monitor` per computer e apparecchio sconosciuto. Titolo 400, riga sotto `--color-inchiostro-2`.
- **Una sola sessione:** niente «Esci da tutti gli altri apparecchi»; la nota segue la lista a `--space-8`.
- **«Esci da tutti gli altri apparecchi» in corso:** il link mostra la rotella prima del testo, `aria-busy`, e un secondo tocco è ignorato. Riuscita: le righe in più spariscono senza animazione (con movimento normale, dissolvenza `--durata-rapida`), il link sparisce, `Toast` «Sei uscito dagli altri apparecchi.», il fuoco va sul titolo «Dove sei entrato» (`tabIndex={-1}`). Errore: `Alert variant="errore"` sotto la lista, con il testo di §3 del requisito, e la lista non cambia.
- **Mail in attesa di conferma:** dopo «Mandami il link», un `Alert variant="info"` (icona `mail`, `role="status"`) sta tra l'`h1` e la riga Mail e resta finché la pagina è aperta. Testo in §4. La riga Mail mostra ancora la mail vecchia.
- **Manca un passo** (ritorno dal primo dei due link, doppia conferma). Il testo dell'analista (§4) è confermato: dice cosa fare e con «l'altro indirizzo» non obbliga a ricordare quale link si è già aperto.
  - `Alert variant="info"` con l'icona `mail` e `role="status"`, nello stesso posto dell'avviso in attesa, tra l'`h1` e la riga Mail. Non è `avviso`: non c'è niente di sbagliato, c'è solo un passo da fare. Nessun `lead` e nessun pulsante: il passo si fa nella posta.
  - Una pagina mostra un solo avviso della mail alla volta: questo prende il posto di quello in attesa.
  - La riga Mail mostra ancora la mail vecchia, senza segni in più.
  - L'avviso resta finché la pagina è aperta e non si chiude con una X. Se la pagina si ricarica senza il ritorno dal link, non c'è (come l'avviso in attesa).
  - Il fuoco va sull'`h1`, come a ogni apertura; l'avviso si legge per `role="status"`.
  - Stesso aspetto al buio: i colori di `Alert info` (§5).
- **Ritorno dal secondo link:** `Toast` «Mail cambiata.» e la riga con la mail nuova (CA-14). Se c'era l'avviso di «Manca un passo», sparisce.

**Foglio «Cambia la password»** (non disegnato): `Sheet` con piede `SheetFooter` («Annulla» a sinistra, «Cambia la password» pieno a destra). Sul computer è la finestra media.

- **Campi:** in un blocco unico con il filo in mezzo (regola dei campi che vanno insieme). `PasswordField` «Password attuale» (`current-password`, con `data-autofocus`), poi `PasswordField` «Nuova password» (`new-password`). Sotto il blocco, l'aiuto «Almeno 8 caratteri» (`--text-nota-*`, `--color-inchiostro-2`, come `mn1-12`).
- **Errori:** sotto il campo sbagliato, con `aria-invalid` e il fuoco sul primo campo sbagliato. Con la password attuale sbagliata il campo si svuota e prende il fuoco. Rete o server: `Alert variant="errore"` in cima al foglio, e i campi restano pieni.
- **In corso:** il pulsante mostra la rotella, i campi sono `readonly`, il foglio non si chiude con la X né con Esc.
- **Riuscita:** il foglio si chiude, `Toast` «Password cambiata.», e la riga diventa «Cambiata il 18 novembre».

**Foglio «Cambia la mail»** (non disegnato): stessa forma. Campi in blocco: `Field` «Nuova mail» (`email`, `inputmode="email"`, `data-autofocus`), poi `PasswordField` «Password attuale». Sotto il blocco l'aiuto «Ti mandiamo un link a tutti e due gli indirizzi.». Pulsante «Mandami il link».

- **Errori:** come sopra. Il 429 va nell'`Alert` in cima al foglio, perché non è colpa di un campo.
- **Riuscita:** il foglio si chiude e compare l'avviso «in attesa» descritto sopra, senza `Toast` (l'avviso resta e basta).

### 3.3 Consensi (`mn1-10`)

- **Normale:** la tavola senza «Domande a Nest». La sezione «Li scegli tu» comincia con «Novità dell'app per mail».
- **`decided_at` nullo:** «Termini d'uso e informativa» su una riga sola.
- **Senza figli, o senza Nest:** nessuna nota in fondo; la pagina finisce dopo l'ultimo interruttore.
- **Senza Nest:** la disposizione di §2.4, con le stesse due sezioni. «Dati della casa per far funzionare l'app» resta, perché fa parte del contratto.
- **Nota:** il testo di S5 (§4 del requisito) al posto di quello della tavola, 400 `--text-piccolo-*` `--color-inchiostro-2`, a `--space-6` dall'ultima riga.
- **Salvataggio in corso:** l'interruttore ha già la posizione nuova, `aria-busy="true"`, nessuno stile da disabilitato, e un secondo tocco è ignorato.
- **Salvataggio non riuscito:** l'interruttore torna com'era e un `Alert variant="errore"` compare sotto la sezione (§4 del requisito). L'avviso sparisce al primo salvataggio riuscito.
- **Riuscita:** nessun messaggio: la posizione dell'interruttore è la conferma.
- **Interruttori:** stanno all'altezza della prima riga del titolo (551). Icone: `megaphone` per le novità e `gauge` per «Aiutaci a migliorare» (`gauge` è nuova, §6 P3).

### 3.4 Esporta (`cb1-47`, `cb1-48`)

**Normale (nessuna copia):** come la tavola, senza «Dove arriva». Dopo «Che cosa c'è dentro», a `--space-8`, c'è una `ValueRow` senza azione, «Formato» · «Un file .zip con fogli .csv e un calendario .ics», con il filo sopra (come in `cb1-47`). Poi il piede fisso «Prepara l'esportazione». La nota «Il link per scaricarla vale 24 ore…» sta nel piede, sotto il pulsante, 400 `--text-piccolo-*` `--color-inchiostro-2` a `--space-3` (telefono). Da 900 px la nota è l'ultima riga del contenuto (§2.3).

**Righe di «Che cosa c'è dentro»:** quattro con `check` e una con `x` (§5 del requisito, correzione legale C1). È uno scostamento voluto dalla tavola, che ne ha tre più una: la forma non cambia. La terza e la quarta vanno su tre righe a 390 px, e l'icona resta centrata sul testo come in `cb1-47`. Senza Nest restano la prima e l'ultima.

**I tre momenti** (`cb1-48`): al posto di «Che cosa c'è dentro» e «Formato», un riquadro a `--space-6` sotto la frase, che resta. Il piede fisso sparisce in tutti e tre i momenti, perché le azioni stanno dentro il riquadro.

| Momento         | Riquadro                                                                                                                                                                                                                                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In preparazione | `.riquadro-nest--icona`, icona `refresh-cw` 20 in `--color-inchiostro-2` che fa un giro ogni `--durata-ampia`, lineare, come lo spinner (con movimento ridotto è ferma). Testo 400 `--text-piccolo-*` `--color-inchiostro-2`. Il riquadro ha `role="status"`: il cambio di stato si annuncia da solo. |
| Pronta          | `.riquadro-nest`, padding `--space-5`. Titolo `h2` 600 `--text-sottotitolo-*`, riga 400 `--text-piccolo-*` `--color-inchiostro-2` a `--space-1`, poi a `--space-4` un `Button` primario piccolo (`.btn--piccolo`, 40, area 44) con l'icona `download` e «Scarica», largo quanto il testo.             |
| Non riuscita    | `Alert variant="errore"` con «Riprova» come link nel testo (tavola), `role="alert"`.                                                                                                                                                                                                                  |

- **Da preparazione a pronta:** il riquadro cambia in dissolvenza `--durata-rapida`, la regione `role="status"` annuncia «La tua copia è pronta» e il fuoco non si sposta.
- **«Prepara l'esportazione» o «Riprova» in corso:** rotella nel pulsante, `aria-busy`. Appena il server risponde, la pagina passa a «In preparazione».
- **Quinta copia del giorno superata:** `Alert variant="avviso"` sotto la frase, con `tabIndex={-1}` e il fuoco, e il testo di §5 del requisito. Lo stato non cambia: il piede resta.
- **Richiesta non partita (rete):** `Alert variant="errore"` nello stesso posto, con il testo di §4. È diverso da «Non riuscita», che dice che la preparazione è fallita sul server.
- **«Scarica» in corso:** rotella nel pulsante finché il link firmato non è pronto. Errore: `Alert variant="errore"` sotto il riquadro (§4).
- **Copia scaduta:** lo stato normale (CA-30).
- **Senza Nest** (§2.4): due righe, il resto uguale. Al termine della preparazione non arriva una notifica, perché senza Nest non ci sono notifiche: il riquadro «In preparazione» cambia da solo mentre la pagina è aperta.

### 3.5 Foglio «Uscire da questa casa?» (`cb1-49`)

- **Normale:** `Sheet` con la X a sinistra, titolo al centro, il filo sotto la testata (la regola dei fogli). Sotto: frase 400 `--text-corpo-*` `--color-inchiostro-2`, poi la lista delle conseguenze (`lines={false}` con `iconTop`). Icone: `eye-off`, `lock`, `users`, `user-plus`. Piede `SheetFooter`: «Resta» link a sinistra, «Esci» rosso pieno a destra (§6 P2).
- **Testi nuovi** (§6 del requisito, legale C2 e S6): la seconda e la terza riga cambiano testo, non forma. La terza va su due righe più la riga sotto.
- **Link alla copia:** dopo la lista, a `--space-4`, un `Button variant="link"` «Prima scarica i tuoi dati» verso `…/esporta`, con la stessa forma del link di `cb1-50` e area 44. Il tocco chiude il foglio e apre la pagina.
- **Ultimo adulto con account:** stesso foglio e stesso titolo. Sotto il titolo, al posto della frase e delle quattro righe, c'è il solo testo di C2, 400 `--text-sottotitolo-*` `--color-inchiostro` (è la conseguenza, va letta), a `--space-6` dal filo della testata. Poi il link alla copia a `--space-5`. Il pulsante rosso dice «Esci e cancella la casa» e va a capo dentro il pulsante se serve. Il foglio è più basso: si apre alla sua altezza, senza spazio vuoto.
- **In corso:** «Esci» con la rotella; «Resta», la X ed Esc non chiudono.
- **Errore:** `Alert variant="errore"` in cima al contenuto del foglio, con il fuoco e i testi di `getLeaveDialogCopy`. Il foglio resta aperto.
- **Riuscita:** `/onboarding`, come oggi.
- **Testo grande:** le righe vanno a capo. Il piede resta in riga, e i testi dei pulsanti vanno a capo dentro il pulsante.

### 3.6 Elimina l'account (`cb1-50`, `cb1-52`)

**Caso A (`cb1-50`):** la tavola.

- Lista `lines={false}` con `iconTop`, con le icone `trash-2`, `trash-2`, `house`, `user-round`.
- Riquadro dei 14 giorni: `.riquadro-nest--icona` con `history`, testo 400 `--text-piccolo-*` `--color-inchiostro`.
- Campo `Field` (`autocomplete="off"`, `autocapitalize="characters"`, `spellcheck={false}`, nessun `data-autofocus`).
- Link `Button variant="link"` «Prima esporta i miei dati», con area 44.
- Piede fisso con il pulsante rosso pieno a tutta larghezza.
- **Riga S3** (§7 del requisito): sotto il riquadro a `--space-3`, prima del campo. Testo 400 `--text-piccolo-*` `--color-inchiostro-2`; il link «Informativa sulla privacy» è 600 `--color-inchiostro`, sottolineato, nella frase (eccezione «in linea» di `.legale__link`), e si apre nella stessa scheda. Il campo scende a `--space-6` dalla riga (nella tavola è a `--space-4` dal riquadro).

**Altri stati:**

- **Pulsante spento:** finché il campo non è «ELIMINA», il pulsante è a `--opacity-disabilitato` con `disabled` e il suo nome resta «Elimina il mio account». Sotto il campo non c'è nessun errore: il pulsante spento basta e il campo ha già l'etichetta.
- **In corso:** rotella nel pulsante, campo `readonly`, freccia indietro inattiva.
- **Errore di rete o del server:** `Alert variant="errore"` subito sopra il piede, come ultima parte del contenuto, con il fuoco. Il campo resta pieno.
- **FN003:** la pagina si ridisegna nel caso giusto. `Alert variant="avviso"` sotto la frase, con il fuoco e il testo di §7 del requisito; il campo è vuoto.
- **Caso C, senza Nest** (C4): disposizione di §2.4. Resta la sola prima riga («Il tuo profilo, la mail e l'accesso»), senza la casa né «un ex componente». Il riquadro dei 14 giorni, la riga S3, il campo, il link e il pulsante restano. In `cb1-51` non c'è nessun erede.

**Caso B (`cb1-52`):** `ChoiceGroup variant="cards"` con le icone `user-plus` e `trash-2`. All'apertura è scelta la prima scheda. La nota sotto le schede è 400 `--text-piccolo-*` `--color-inchiostro-2`, a `--space-3`. Piede fisso con un pulsante **primario** (non rosso): «Invita un altro adulto» oppure «Continua», secondo la scelta. Il cambio di testo non si annuncia: è il nome del pulsante.

- **«Continua»:** mostra il caso A con le differenze di §7 del requisito, nella stessa rotta. Il fuoco va sull'`h1`. La freccia indietro torna alla scelta, con «Elimina anche la casa» ancora scelto.
- **Senza figli:** la frase del requisito; la seconda scheda dice «Calendario e liste, per sempre.».

### 3.7 Dopo la richiesta (`cb1-51`)

- **Telefono:** pagina `.tema-notte` a tutta altezza, come lo schermo di 555 §3.1. Marchio `Brand` sopra notte, `h1` 700 `--text-titolo-pagina-*` `--color-latte` a `--space-8` sotto il marchio, paragrafi 400 `--text-sottotitolo-*` `--color-latte-2` con `--space-4` tra loro. Le azioni stanno spinte in fondo: `Button onNight` primario «Ho cambiato idea: annulla» a tutta larghezza; sotto, a `--space-4`, il link «Chiudi» centrato (`--color-latte`, sottolineato, area 44).
- **Da 900 px:** stesso fondo a tutta finestra e colonna di `--size-dialogo` centrata nei due sensi. Le azioni stanno a `--space-8` sotto il testo, non in fondo alla finestra.
- **Senza erede:** il primo paragrafo è la sola frase «Sei uscito da questo telefono.» («computer» da 900 px).
- **Al buio:** uguale: il fondo di marca non cambia con il tema.
- **Fuoco all'apertura** sull'`h1` (`tabIndex={-1}`), così il lettore di schermo legge la data.
- **`/accesso` dopo questo schermo:** nessun avviso «Il tuo account è stato eliminato.» (C5).

### 3.8 Notifiche nuove (§8 del requisito)

Le due righe usano la `NotificationRow` di A10, senza forme nuove. Icone: `house` per `household_handed_over` e `download` per `data_export_ready`. I testi di §8 sono confermati.

### 3.9 Eliminazione annullata al rientro (correzione legale C3)

`ArrivalToast` sulla prima pagina dopo l'ingresso (Oggi, o `/onboarding` senza Nest), una volta sola (§7 del requisito).

- **Forma:** `Toast` 2.0 scuro, in basso. Icona `history`. Il testo è quello del requisito. L'azione del toast si chiama «Account e privacy» e porta a `…/elimina` (con la prop `action`, aspetto uguale a «Annulla»). È un `button` che naviga, non un `<a>`: CA-37 dice «link», ma il tester cerca il pulsante «Account e privacy». In `/onboarding` vale `withoutNav`. Oggi `ArrivalToast` non sa fare tutto questo: vedi §6 P5.
- **Durata:** `duration` 10000 ms, il doppio del solito. È l'unico modo in cui la persona sa che la richiesta non vale più, e con 5 secondi non si legge tutto. Come ogni toast, si ferma con il puntatore sopra o con il fuoco dentro.
- **Annuncio:** come gli altri toast (`role="status"`); il fuoco non si sposta.
- Se nello stesso ingresso c'è anche un altro toast d'arrivo, vince questo: l'altro non compare.

## 4. Testi che le tavole non hanno

In `messages/it.ts`, gruppo proposto `account`. «{…}» = valore.

| Dove                                          | Testo                                                                                                                                                                              |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nota in fondo a Mail e password (`mn1-09`)    | «Se cambi la mail ti mandiamo un link al vecchio e al nuovo indirizzo: la mail cambia quando li apri tutti e due, fino ad allora vale quella vecchia.» (requisito §3)              |
| Avviso mail in attesa (CA-12)                 | «Controlla la posta: ti abbiamo mandato un link al vecchio e al nuovo indirizzo. La mail cambia quando li apri tutti e due.» (requisito §3)                                        |
| Avviso dopo il primo link                     | «Manca un passo: apri anche il link che ti abbiamo mandato all'altro indirizzo.» (requisito §3, confermato, §3.2)                                                                  |
| Ritorno dal secondo link                      | «Mail cambiata.» (requisito §3)                                                                                                                                                    |
| Aiuto nel foglio della mail                   | «Ti mandiamo un link a tutti e due gli indirizzi.»                                                                                                                                 |
| Foglio password: rete / server                | «Non siamo riusciti a cambiare la password. Controlla la connessione e riprova.» · «Non siamo riusciti a cambiare la password per un problema nostro. Riprova tra qualche minuto.» |
| Foglio mail: rete / server                    | «Non siamo riusciti a mandare il link. Controlla la connessione e riprova.» · «Non siamo riusciti a mandare il link per un problema nostro. Riprova tra qualche minuto.»           |
| Titoli dei fogli                              | «Cambia la password» · «Cambia la mail»                                                                                                                                            |
| Esporta: richiesta non partita                | «Non siamo riusciti a chiedere la copia. Controlla la connessione e riprova.»                                                                                                      |
| Esporta: «Scarica» non riuscito               | «Non siamo riusciti a scaricare la copia. Controlla la connessione e riprova.»                                                                                                     |
| Caso B senza figli, seconda scheda            | «Calendario e liste, per sempre.»                                                                                                                                                  |
| Riga di `/onboarding`                         | «Il tuo account» · «Consensi» · «Scarica i tuoi dati» · «Elimina l'account»                                                                                                        |
| Eliminazione annullata (C3), azione del toast | «Account e privacy» (testo del toast nel requisito)                                                                                                                                |
| Nomi accessibili                              | «Cambia Mail», «Cambia Password» (cominciano con il testo visibile); «Collega Google»; `nav` di `/onboarding` «Il tuo account»; pulsante spento: nessun testo in più               |
| Annuncio dei momenti dell'esportazione        | il testo del riquadro stesso (`role="status"`)                                                                                                                                     |

I testi delle sessioni (§3 del requisito) e delle notifiche (§8) sono confermati.

## 5. Tema scuro

Nessun colore nuovo: si usano solo i ruoli della tavolozza comune. Fogli e finestra su `--color-superficie` (al buio #1A2729). Il riquadro «pronta» e quello dei 14 giorni hanno il bordo `--color-filo-2`. Il rosso pieno al buio è `--color-allerta-pieno` (#C4483A). Lo schermo `cb1-51` è uguale nei due temi.

Contrasti misurati (formula WCAG 2.1), chiaro / buio:

| Testo o segno                                                               | Rapporto      |
| --------------------------------------------------------------------------- | ------------- |
| titoli e valori `--color-inchiostro` sul fondo                              | 15,76 / 15,8  |
| righe sotto e note `--color-inchiostro-2` sul fondo                         | 5,86 / 9,42   |
| `--color-inchiostro-2` nel foglio (`--color-superficie`)                    | 5,86 / 8,04   |
| scheda scelta di `cb1-52` (`--color-carta-2`): riga sotto                   | 5,40 / 8,51   |
| «Elimina l'account» e link rossi `--color-allerta` sul fondo                | 6,54 / 8,99   |
| testo dell'avviso d'errore sul suo fondo                                    | 5,78 / 7,58   |
| `--color-latte` sul rosso pieno (pulsanti «Esci», «Elimina il mio account») | 6,54 / 4,84   |
| `--color-latte` / `--color-latte-2` su `--color-notte` (`cb1-51`)           | 15,11 / 11,02 |
| bordo del campo `--color-filo-campo` sul fondo                              | 3,19 / 5,63   |
| interruttore acceso, spunta, `check`                                        | regole di F4a |

Freccia B e `--color-inchiostro-3` sono solo decorative. L'interruttore spento resta l'eccezione nota di F4a.

## 6. Componenti

- **Righe:** `List flush`, `ListRow` 2.0 (`tone="danger"`, `aria-disabled` per l'uscita bloccata), `ValueRow` con `action="change"` e senza azione, `ConnectRow` / `ConnectList`, `Toggle` con `aria-busy`.
- **Fogli e finestre:** `Sheet`, `SheetFooter`, `PasswordField`, `Field`, `ConfirmDialog` (solo per «Esci da questo telefono»).
- **Pagine:** `PageFooter`, `ChoiceGroup variant="cards"`, `.riquadro-nest`, `.riquadro-nest--icona`, `Alert` (`errore`, `avviso`, `info`, `offline`), `PageError`, `Toast`, `Button onNight`, `Brand`, `TodayNotice`.
- **P1: righe senza filo e `iconTop` (`.lista--icona-in-alto`, nuova).**
  - Senza filo: `List flush lines={false}`, già definita da A12 (#545, P2), senza una variante in più. Le tavole di A19 hanno un passo di circa 22 px, quelle di A12 di 24: vale quello di A12, così l'elenco è uno solo.
  - `iconTop` (nuova): `align-items: flex-start`, e l'icona scende di `calc((var(--text-corpo-forte-line) - var(--size-icona-l)) / 2)` per stare sulla prima riga del titolo.
  - Righe ferme, titolo 400.
  - Definite in `componenti.md`, «Pezzi di A19».
- **P2: rosso pieno fuori dal dialogo, in due posti.** È `.btn-pericolo-pieno` (`--color-allerta-pieno`, mouse e premuto `--color-allerta-scuro`) per le due conferme che le tavole disegnano fuori dal dialogo. Resta vietato altrove.
  - **Piede della pagina** («Elimina il mio account» di `cb1-50`): `PageFooter` non cambia, perché riceve solo `children`. La pagina ci mette `Button variant="pericolo-pieno"`, con `disabled` finché il campo non è giusto e `loading` durante l'invio.
  - **Foglio** («Esci» di `cb1-49`): `SheetFooter` riceve `action.danger?: boolean`. Con `true` il pulsante dell'azione usa `variant="pericolo-pieno"` al posto del primario; `loading`, `inactive` e `disabled` restano uguali.
  - **Richiesta condivisa:** il test CA-15 di `tests/e2e/componenti-fogli-conferme-data.spec.ts` oggi ammette `pericolo-pieno` in `src/components/ui/` solo in `ConfirmDialog.tsx`. Nella PR condivisa di A19 l'elenco atteso diventa `ConfirmDialog.tsx` e `Sheet.tsx`, e il titolo del test cita anche `SheetFooter danger`. Il piede della pagina non tocca il test, perché il pulsante sta nella pagina e non in `src/components/ui/`.
- **P3: icone nuove nello sprite:** `door-closed` (riga «Esci dalla casa») e `gauge` («Aiutaci a migliorare»), Lucide 0.460.0 copiate identiche. Le altre ci sono già: `mail`, `list-checks`, `download`, `shield-check`, `file-text`, `log-out`, `trash-2`, `lock`, `apple`, `check`, `x`, `smartphone`, `monitor`, `megaphone`, `refresh-cw`, `eye-off`, `users`, `user-plus`, `house`, `user-round`, `history`.
- **P4: righe di `app-routes.ts`:** cinque rotte senza `phone.title`, con la freccia del computer solo sulle quattro sottopagine (§2.3). `elimina` ed `esporta` sono raggiungibili anche senza Nest (§2.4): dove stanno le due rotte lo decide lo sviluppatore con la richiesta condivisa.
- **P5: `ArrivalToast` per C3 (richiesta condivisa).** Oggi conosce un solo tipo (`password-saved`), solo testo, durata normale, e legge solo da `sessionStorage`. Per §3.9 servono:
  - un tipo nuovo, per esempio `deletion-cancelled`, con icona `history`, `duration` 10000 e l'azione «Account e privacy» verso `…/elimina`;
  - una prop `kind` passata dal server, che vince su quella in `sessionStorage`. Il segno del rientro sta nel database (§10 del requisito, punto 3), non nella scheda del browser; se c'è, quello in `sessionStorage` si toglie e non compare;
  - nessun cambio per `password-saved`.

Icone per riga di `mn1-08` / `07`: Mail e password `mail`, Consensi `list-checks`, Scarica i tuoi dati `download`, Informativa `shield-check`, Termini `file-text`, Esci da questo telefono `log-out`, Esci dalla casa `door-closed`, Elimina l'account `trash-2`.

## 7. Accessibilità

- **Un solo `h1` per rotta.** Nei fogli il titolo è `h2`. Su `cb1-52` → caso A, l'`h1` cambia testo e prende il fuoco.
- **Ordine del fuoco:**
  - Telefono: freccia → contenuto dall'alto → piede fisso.
  - Computer: barra laterale → barra in alto (freccia, Cerca, campanella) → elenco (una fermata) → colonna → piede.
  - Su `elimina`: campo → «Prima esporta i miei dati» → «Elimina il mio account» (spento, quindi saltato finché è spento).
  - Nel foglio d'uscita: X → link alla copia → «Resta» → «Esci». Il fuoco parte dalla X, mai da «Esci».
- **Aree di tocco:** «Cambia», «Esci da tutti gli altri apparecchi», «Prima esporta / scarica i tuoi dati», «Chiudi» e «Riprova» nel testo dell'avviso hanno 44 × 44 con `::before`. La pillola «Collega» risponde su tutta la riga. Righe 64, o più alte con il testo; interruttori con il loro `::before`; pulsanti 52; «Scarica» 40 con area 44.
- **Interruttori:** il nome è il titolo, la riga sotto va in `aria-describedby`.
- **Scelta di `cb1-52`:** `radiogroup` con le frecce.
- **Annunci:** gli avvisi d'errore hanno `role="alert"`; quello senza rete, l'avviso «in attesa», quello di «Manca un passo», i momenti dell'esportazione e l'avviso di C3 hanno `role="status"`.
- **Testo grande (200%):** le righe vanno a capo; l'azione delle `ValueRow` e l'interruttore restano a destra della prima riga; la pillola «Collega» scende sotto il testo nella riga stretta (regola di `ConnectRow`); i piedi restano in riga e i testi dei pulsanti vanno a capo dentro.
- **Movimento ridotto:** `refresh-cw` è ferma; i cambi di riquadro e la sparizione delle sessioni sono dissolvenze di 150–200 ms; i fogli entrano in dissolvenza.
- **Privacy nel DOM:** nessun IP, `user_agent` o `session_id`, nemmeno in `data-*` o `key` visibili (CA-16).

## 8. Domande aperte

- **D1** (non bloccante): la riga «Il tuo account» di `/onboarding` non ha una tavola. _Default:_ la forma di §2.4, in fondo a ogni passo, link non rossi.
- **D2** chiusa: il requisito ha preso i testi della doppia conferma (§3, nota di `mn1-09`, «Manca un passo»), riportati in §4.
