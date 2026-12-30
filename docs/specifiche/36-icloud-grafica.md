# #36 · Calendari collegati · iCloud · specifica grafica

Designer, 29/12/2026, dopo la decisione F2 = A di Francesco (29/12: iCloud si collega con la password per app). **Sostituisce la specifica del 05/11** nel commento della issue, che era scritta sul vecchio mockup. Requisito: commento dell'analista del 29/12 e `36-calendari-icloud.md` (citato «req §»). Il foglio di collegamento non ha tavole: lo ricavo da «Prima di collegare» (`app-fase-b/cb1-40`, 545 §2.3) e dai componenti 2.0 di F4a e F4c. Pagina, avvisi, pagina dell'account, buio e computer sono quelli di A12: `545-calendari-collegati-grafica.md` (citata «545 §»). Qui c'è solo quello che iCloud aggiunge o cambia. **(designer)** = scelta mia, modificabile da Francesco (§9).

Nessuna immagine di riferimento: le cartelle di `docs/design/` raccolgono solo le tavole di Fable approvate, e una tavola mia lì sembrerebbe approvata. Il tester visivo confronta il foglio con `cb1-40` per la struttura (titolo grande, righe senza filo, piede fisso) e con questa specifica per il resto.

## 1. Dove compare iCloud

Sola lettura come Google e Outlook (A12): niente «Anche su iCloud», nessuna scrittura verso Apple. Ordine ovunque: Google Calendar, Outlook, iCloud.

| Dove                                             | Come                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stato vuoto (`cb1-41`) e foglio del + (545 §2.3) | terza `ConnectRow` dopo Outlook: icona `icloud` (N3), «iCloud» · «Calendario di iPhone e Mac». La pillola «Collega» (nome «Collega iCloud») apre il foglio di §2 al posto di «Prima di collegare». Dal foglio del +: prima si chiude il foglio del +, poi sale quello di iCloud (mai due fogli insieme, 545 §2.3). |
| Primo avvio, passo 3 (A21, 554 §3)               | terza riga uguale. «Collega» apre il foglio di §2 sopra il passo. Riuscito: la riga passa a `connected` come le altre (554, «Ritorno dal fornitore»), senza cambiare pagina.                                                                                                                                       |
| Riga dell'account in «Collegati»                 | `icon="icloud"`, «iCloud di {nome}» · «{n} calendari · aggiornato {quando}».                                                                                                                                                                                                                                       |
| Pagina dell'account (`cb1-39`)                   | `h1` «iCloud di {nome}», sotto «{mail Apple} · aggiornato {quando}»; il resto come A12, con i testi di §7.                                                                                                                                                                                                         |
| Impegni importati                                | etichetta della fonte «iCloud».                                                                                                                                                                                                                                                                                    |

## 2. Foglio «Collega iCloud»

`Sheet tall titleSize="pagina" layout="finestra-media"`, come `PreConnectSheet`. Dentro c'è il `form` (`method="post"`, `action="/calendari-collegati/collega/icloud"`, campi **senza `name`**, req §3). Il pulsante sta nel piede e invia il modulo con l'attributo `form`.

Corpo, dall'alto (classi `collegati__*` che ci sono già):

1. `h2` «Collega iCloud» (P3, titolo grande; da computer è il titolo della testata e non si ripete, 545 §2.5).
2. Frase 400 `--text-sottotitolo-*` `--color-inchiostro-2`, `--space-2` sopra (`collegati__frase`).
3. Etichetta «Prima di collegare, che cosa succede»: `.titoletto-gruppo` (`p` con `id`), `--space-6` sopra, `--space-1` sotto (`collegati__titoletto`). Quattro righe ferme in `List flush lines={false}` (P2) con `aria-labelledby` sull'etichetta. Icone nude 24 `--color-inchiostro`: `eye`, `eye-off`, `lock`, `link` (come `cb1-40`). Titolo 400, riga sotto `--color-inchiostro-2`. Non sono controlli.
4. Etichetta «Come creare la password per app» **(designer)**, stesse classi e distanze. Tre righe ferme in `List flush lines={false} ordered` (N1) con `aria-labelledby`: è una sequenza vera e il lettore dice «elenco, 3 voci». Icone `external-link`, `key-round`, `copy`. Niente numeri visibili: l'ordine lo danno la posizione e i verbi.
5. `a.btn-link` «Leggi la guida di Apple» + `span.visivamente-nascosto` « (si apre in una nuova scheda)», `target="_blank"`, `rel="noopener noreferrer"`, a sinistra, `--space-2` sopra (l'area di 44 copre lo spazio). Nessuna icona, come i link Microsoft dopo «Scollega» in A12.
6. Campo mail: `TextField` `type="email"`, `inputMode="email"`, `autoComplete="email"`, `autoCapitalize="none"`, `spellCheck={false}`, `enterKeyHint="next"`, `maxLength={254}`, etichetta dentro la scatola, `help`. `--space-6` sopra.
7. Campo password: `PasswordField` con `autoComplete="off"` (N2), `enterKeyHint="go"`, `shown` comandato dalla pagina; «Mostra la password» dentro la scatola (c'è già). L'aiuto è un `p.campo__aiuto` subito sotto, collegato con `aria-describedby` (`PasswordField` non ha `help`); **sparisce quando c'è l'errore del campo**. `--space-4` sopra.
8. Avviso del foglio (§3), quando c'è: `Alert`, `--space-4` sotto la password. È l'ultimo pezzo del corpo, subito sopra il piede, vicino al pulsante.

**Piede fisso** (`collegati__piede`, filo sopra, 14 sopra e 24 sotto): `Button variant="primary"` a tutta larghezza, **senza icona** (non si esce dall'app), «Collega iCloud», `type="submit"`, `form` del modulo. Niente «Annulla»: si chiude con la X, come `cb1-40`. La nota sotto il pulsante (`collegati__password`, `--space-5` sopra) c'è solo senza rete (§3).

**Fuoco all'apertura** sul campo mail (`data-autofocus`, CA-4); nella variante §2.1 sul campo password. Sul telefono la tastiera sale e copre i passi: chi deve ancora creare la password chiude la tastiera e scorre. Il nome del dialogo resta l'`h2`.

**Tastiera aperta (telefono):** il campo con il fuoco scorre dentro il corpo fino a restare visibile sopra il piede (`scrollIntoView({ block: "nearest" })` al fuoco). Invio nella mail porta alla password, Invio nella password invia.

**Chiusura:** X, Esc, velo e trascinamento chiudono senza effetti, tranne durante l'invio (foglio `locked`). Alla chiusura la password si svuota e torna nascosta; il fuoco torna a chi ha aperto il foglio (pillola o «Collega di nuovo»).

### 2.1 Variante «Ricollega iCloud»

Si apre da «Collega di nuovo» dell'avviso di riconnessione di A12 (req §5). Cambia solo:

- titolo e pulsante «Ricollega iCloud»;
- **al posto del campo mail** un `ValueRow` senza azione (etichetta «Mail del tuo account Apple», valore la mail, `overflow-wrap: anywhere`), stesso posto e stessa distanza del campo: si legge e non si cambia (req §5). Il modulo manda solo la password;
- niente «Prima di collegare, che cosa succede» (l'ha già letto quando ha collegato) **(designer)**; restano frase, passi, guida e password.

## 3. Stati del foglio

Testi esatti in req §2 («Errori del foglio»); qui cosa si vede.

| Stato                                                   | Cosa si vede                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vuoto (appena aperto)                                   | §2, campi vuoti con l'etichetta al posto del valore, fuoco sulla mail, nessun errore. Il pulsante è attivo: gli errori si vedono solo dopo l'invio.                                                                                                                               |
| Compilazione                                            | l'etichetta sale quando il campo è pieno o a fuoco (F4a); nessun controllo mentre si scrive. «Mostra la password» mostra le lettere. Spazi e trattini incollati restano come sono: li toglie la pulizia all'invio.                                                                |
| Errori dei campi (all'invio)                            | `campo--errore`, testo sotto il campo con il segno di `PasswordField`/`TextField`; fuoco sul primo campo sbagliato; nessuna chiamata ad Apple. L'errore sparisce al primo invio in cui il campo è giusto.                                                                         |
| Invio in corso                                          | `Button loading` (rotella, testo a `--opacity-passato`, larghezza invariata, `aria-busy`); campi `readOnly` (il fuoco resta dov'è; `disabled` lo perderebbe); «Mostra la password» e il link inattivi; secondo tocco ignorato; foglio `locked`. Fino a 10 s: nessun testo in più. |
| Apple rifiuta                                           | `Alert variant="errore"`, `icon="triangle-alert"`, `role="alert"` (§2 punto 8). Password svuotata e nascosta, mail com'era; fuoco sul campo password, che ha l'avviso anche nel suo `aria-describedby`.                                                                           |
| Troppi tentativi                                        | stesso avviso, con l'ora; password svuotata; fuoco sull'avviso (`tabIndex={-1}`: non c'è niente da correggere). Il pulsante resta attivo: un nuovo invio ridà l'avviso senza chiamare Apple.                                                                                      |
| Apple non risponde                                      | stesso avviso; password svuotata; fuoco sull'avviso.                                                                                                                                                                                                                              |
| Rete persa durante l'invio                              | stesso avviso; password svuotata; fuoco sull'avviso.                                                                                                                                                                                                                              |
| Limite di 5 account, non configurato, errore del server | stesso avviso con i testi di oggi di A12; fuoco sull'avviso.                                                                                                                                                                                                                      |
| Senza rete (prima dell'invio)                           | `Button inactive` (`aria-disabled`, `--opacity-disabilitato`, come «Continua su …» di A12); sotto compare la nota, collegata al pulsante con `aria-describedby`. I campi restano scrivibili. Torna la rete: la nota sparisce e il pulsante torna attivo.                          |
| Collegato, account nuovo                                | il foglio si chiude; pagina dell'account con il toast di oggi e il fuoco sull'`h1` (545 §3).                                                                                                                                                                                      |
| Già collegato / ricollegato                             | il foglio si chiude; si resta sull'elenco; toast con la mail; l'avviso e «Da ricollegare» spariscono; fuoco sull'`h1` della pagina (l'opener può essere sparito con l'avviso).                                                                                                    |
| Collegato nel primo avvio                               | il foglio si chiude; la riga iCloud passa a `connected` con la prima sincronizzazione (554 §3); fuoco sullo stato della riga (`ConnectRow`).                                                                                                                                      |
| Disabilitato                                            | solo i due casi sopra: invio in corso e senza rete.                                                                                                                                                                                                                               |

Dopo **ogni** risposta del server, riuscita o no, la password si svuota e `shown` torna `false`. Mail e password non compaiono mai negli avvisi; la mail compare solo nei toast di successo, come per Google e Outlook.

## 4. Stati della pagina propri di iCloud

| Stato                   | Come                                                                                                                                                                                                                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Da ricollegare          | avviso e riga di A12 con i testi di oggi («Accesso scaduto», «… l'accesso è scaduto alle 13:10 …», «Collega di nuovo»). Per iCloud «Collega di nuovo» è un `button.btn-link` che apre il foglio §2.1, non un link verso un'altra pagina.                                                                                                  |
| In ritardo              | come A12 («iCloud non risponde: riproviamo ogni 15 minuti»).                                                                                                                                                                                                                                                                              |
| Account senza calendari | riga di A12 con il testo di §7 **(designer)**: su iCloud il caso tipico è Calendari spento sull'iPhone, e «Crealo su iCloud» non aiuta.                                                                                                                                                                                                   |
| Dopo «Scollega»         | dialogo di A12 con il testo di req §2. Dopo: elenco, toast «iCloud scollegato.», fuoco sull'`h1`, e in cima un `Alert variant="info"` come quello Microsoft dopo Outlook: testo, poi un solo link in `span.avviso__azioni` (`a.btn-link`, nuova scheda, testo nascosto « (si apre in una nuova scheda)»). Resta finché si è sulla pagina. |

## 5. Telefono, computer, chiaro e scuro

- **Telefono (390):** foglio alto che sale dal basso, X a sinistra, titolo grande nel corpo, corpo che scorre, piede fisso. Tablet in verticale: lo stesso foglio, largo al massimo 640 (505 §2).
- **Computer (1280, da 900 px e alto almeno 600):** `finestra-media` (480) al centro, titolo «Collega iCloud» a sinistra nella testata (700 18/24), X a destra. Stesso contenuto e stesso ordine; il corpo scorre dentro la finestra e il piede resta fisso, quindi «Collega iCloud» si vede anche a 1280 × 800 (LEZIONI, Design). Righe, campi e pulsanti tengono l'area di 44.
- **Chiaro e scuro:** solo i ruoli della tavolozza, nessun colore nuovo. Foglio e finestra `--color-superficie`, velo `--color-velo`. Testi `--color-inchiostro` e `--color-inchiostro-2`; icone (anche `icloud`) `currentColor`. Campi come F4a: bordo `--color-filo-campo`, fuoco filo interno 2 px `--color-inchiostro` (al buio chiaro sul fondo scuro), errore `--color-allerta` su `--color-allerta-fondo`. Avviso d'errore `--color-allerta-fondo` con testo `--color-inchiostro`; avviso informativo `--color-carta-2`. Pulsante `--color-pieno` con `--color-latte`. Toast `--color-fumetto` con `--color-latte`.

## 6. Pezzi nuovi (nella `richiesta-condivisa` di req §8)

Nessun token e nessuna classe CSS nuovi. Voci in `riferimento/componenti.md`, «iCloud nei Calendari collegati (#36)».

| Pezzo  | Cosa                                                                                                                                                                                                                                                                                                                                                            |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **N1** | `List ordered` → `<ol class="lista …">` al posto di `<ul>`, stesse classi e righe. `ol.lista` (senza rientro né numeri del browser) c'è già dalla #460.                                                                                                                                                                                                         |
| **N2** | `PasswordField autoComplete="off"`: il tipo accetta anche `"off"`, senza `passwordrules`. Il browser non deve proporre la password di FamilyNest in un campo che chiede quella di un altro servizio, né offrirsi di salvarla. Il tester prova che il campo resta vuoto con una password di FamilyNest salvata.                                                  |
| **N3** | Icona `icloud` in `icon-paths.ts` (solo aggiunta, `IconName`): la nuvola di Lucide 0.460.0, `<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />`. Stesso trattamento di `google` e `outlook` (545 §6): 24 px, `currentColor`, decorativa, sempre con «iCloud» scritto accanto. Non è il marchio di Apple; `apple` resta per «Continua con Apple». |

Il resto c'è già: `Sheet` (P3), `List flush lines={false}` (P2), `ConnectRow`, `TextField`, `PasswordField`, `ValueRow`, `Alert`, `Button`, icone `eye`, `eye-off`, `lock`, `link`, `external-link`, `key-round`, `copy`.

## 7. Testi

Confermo tutti i testi di req §2 (foglio, errori, «Scollega», avviso dopo), con il nome del prodotto sempre da `{app}`. Aggiungo solo:

| Dove                                 | Testo                                                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Etichetta dei passi                  | «Come creare la password per app»                                                                                        |
| Nota del piede, solo senza rete      | «Sei offline: per collegare iCloud serve la connessione.»                                                                |
| Senza calendari, riga sotto (iCloud) | «Sul tuo iPhone accendi Calendari in Impostazioni › il tuo nome › iCloud: comparirà qui alla prossima sincronizzazione.» |
| «Scollega»                           | «Scollega l'account iCloud» (schema di A12)                                                                              |
| Nome della pillola                   | «Collega iCloud» / «Riprova iCloud» (schema di F4c)                                                                      |

## 8. Accessibilità

**Contrasti** (WCAG 2.1, chiaro / buio, da 634 §7 e 545 §8; nessuna coppia nuova):

| Coppia                                                              | Chiaro  | Buio    |
| ------------------------------------------------------------------- | ------- | ------- |
| `--color-inchiostro` su `--color-superficie`                        | 15,76:1 | 13,49:1 |
| `--color-inchiostro-2` su `--color-superficie` (frasi, aiuti, nota) | 5,86:1  | 8,04:1  |
| `--color-filo-campo` su `--color-superficie` (bordo del campo)      | 3,19:1  | 4,80:1  |
| `--color-allerta` su `--color-allerta-fondo` (errore del campo)     | 5,78:1  | 7,58:1  |
| `--color-inchiostro` su `--color-allerta-fondo` (avviso)            | 13,92:1 | 13,34:1 |
| `--color-inchiostro` su `--color-carta-2` (avviso informativo)      | 14,51:1 | 14,28:1 |
| `--color-latte` su `--color-pieno` (pulsante)                       | 15,76:1 | 4,82:1  |
| anello `--color-fuoco` su `--color-superficie`                      | 11,86:1 | 14,20:1 |

**Ordine del fuoco.** Foglio: «Chiudi» → «Leggi la guida di Apple» → mail (fuoco iniziale) → password → «Mostra la password» → «Collega iCloud». Righe e passi non sono controlli; l'avviso prende il fuoco solo nei casi di §3. Variante §2.1: «Chiudi» → guida → password (fuoco iniziale) → «Mostra la password» → «Ricollega iCloud»; il `ValueRow` non è un controllo.

**Nomi.** Dialogo con il nome dell'`h2`. Etichette visibili con `label for`; aiuto, errore e avviso del foglio in `aria-describedby`; `aria-invalid` sui campi sbagliati. I due elenchi hanno `aria-labelledby` sulla loro etichetta.

**Aree di tocco.** X 44; «Leggi la guida di Apple», «Collega di nuovo» e il link dell'avviso 44 (regola di `.btn-link`); campi 56 e più; «Mostra la password» 44 dentro la scatola; pulsante 52; pillole con tutta la riga. Tra il link della guida e il campo mail c'è `--space-6`: le aree non si sovrappongono.

**Incolla e gestori di password:** il campo accetta l'incolla e non blocca niente. **Testo al 200%:** tutto va a capo, i campi crescono, il piede resta fisso e il corpo scorre; niente puntini. **Movimento:** nessuna animazione nuova (fogli e passaggio dal foglio del + come A12; con movimento ridotto solo dissolvenze).

## 9. Scelte del designer e domande

Nessuna bloccante: vale la scelta scritta finché Francesco non dice altro.

1. **Icona della nuvola** (N3) per iCloud, non la mela: la mela è già il segno di «Continua con Apple» e vuol dire «accedi», non «calendario». In alternativa `apple` anche qui, senza icona nuova.
2. **Passi in un elenco numerato senza numeri visibili** (N1). In alternativa numeri scritti nei titoli («1. Apri account.apple.com»), senza pezzo nuovo.
3. **«Ricollega iCloud» senza le quattro righe** e con la mail in un `ValueRow` (i campi 2.0 non hanno un aspetto «sola lettura»).
4. **Fuoco sulla mail all'apertura** (CA-4): diverso da «Prima di collegare», che lo mette sul titolo. Sul telefono la tastiera copre i passi; lo accetto perché chi apre il foglio di solito ha già la password pronta.
5. **Nota senza rete** nel piede: «Prima di collegare» non ce l'ha, ma qui si scrive prima di toccare il pulsante e senza la nota non si capirebbe perché è spento.
