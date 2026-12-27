# #548 · A15 Liste dei desideri · dettagli del requisito

Analista, 20/12/2026. Completa il corpo della issue #548 (requisito e CA). Fonti: telefono `docs/design/telefono/app-fase-b/cb1-23 … cb1-27` (Passo 6), computer `docs/design/computer/desideri-e-aiutanti-p12-16/01–04, 09, 10` (Passi 12–13), decisioni D2, D7, D8 (risposta 212), risposte di Fable 21–23 e 181. Dati di prova: oggi mercoledì 18 novembre 2026, Marco (chi guarda), Laura, Sofia nata il 14/05/2017, Tommaso nato il 09/02/2020.

## 1. Rotte

| Pagina                                  | Rotta                                       | Indietro (telefono)                            |
| --------------------------------------- | ------------------------------------------- | ---------------------------------------------- |
| Elenco «Liste dei desideri» (`cb1-23`)  | `/liste-desideri` (nuova)                   | `/spazi`                                       |
| Lista di un figlio (`cb1-24`, `cb1-27`) | `/figli/[id]/lista-desideri` (esiste)       | cronologia; senza cronologia `/liste-desideri` |
| Un'idea (`cb1-25`)                      | `/figli/[id]/lista-desideri/[idea]` (nuova) | la lista del figlio, con la pillola dell'idea  |

Dalla soglia di 900 px: elenco e lista sono una pagina sola a due colonne (tavola 01): `/liste-desideri` apre la lista del primo figlio; `/figli/[id]/lista-desideri` mostra la stessa disposizione con quel figlio scelto. L'idea si apre in un pannello a destra (tavola 02), con l'indirizzo dell'idea; la condivisione è una finestra al centro (tavola 03).

`/desideri` resta la pagina pubblica (non si tocca): per questo l'elenco interno non usa `/desideri`.

## 2. Occasioni

Tre occasioni per ogni idea, una sola per idea (risposta 21): `christmas` «Natale», `birthday` «Compleanno», `none` «Senza occasione».

- **Natale:** il prossimo 25 dicembre dal giorno di oggi a Roma, oggi compreso (il 25 è ancora «questo» Natale; dal 26 è quello dell'anno dopo).
- **Compleanno:** il prossimo compleanno del figlio dalla `birth_date`, oggi compreso; 29 febbraio → 28 febbraio negli anni non bisestili (stessa regola di `private.wishlist_next_birthday`). Un figlio senza data di nascita non ha la pillola «Compleanno» e non compare tra le prossime occasioni.
- **Ordine delle pillole:** Natale e Compleanno per data crescente; a pari data prima Compleanno; «Senza occasione» sempre ultima.
- **Pillola scelta all'apertura:** quella con la data più vicina; se la lista arriva con `?occasione=natale|compleanno|senza`, quella (se esiste, altrimenti la regola). Dopo un'aggiunta o una modifica resta scelta la pillola dell'idea salvata.

| Pillola         | Testo della pillola     | Sottotitolo sotto il nome        |
| --------------- | ----------------------- | -------------------------------- |
| Natale          | `Natale`                | `Natale · venerdì 25 dicembre`   |
| Compleanno      | `Compleanno, 14 maggio` | `Compleanno · venerdì 14 maggio` |
| Senza occasione | `Senza occasione`       | `Senza occasione`                |

Date sempre senza anno, giorno della settimana per intero e minuscolo, fuso `Europe/Rome`.

### «Le prossime occasioni» (elenco)

Una riga per Natale e una per il prossimo compleanno di ogni figlio con data di nascita, in ordine di data (a pari data: Natale, poi i figli nell'ordine del Nest). A sinistra giorno della settimana abbreviato (`ven`) e numero del giorno. Righe non toccabili (nessuna freccia nel design).

| Riga       | Titolo                  | Sotto             | A destra           |
| ---------- | ----------------------- | ----------------- | ------------------ |
| Natale     | `Natale`                | distanza relativa | niente             |
| Compleanno | `Tommaso compie 7 anni` | `9 febbraio`      | pallino del figlio |

Distanza relativa (giorni di calendario a Roma tra oggi e la data): 0 `Oggi`; 1 `Domani`; 2–13 `Tra N giorni`; 14–69 `Tra N settimane` con N = giorni / 7 per difetto; da 70 `Tra N mesi` con N = mesi di calendario interi. Esempio: 18/11 → 25/12 = 37 giorni = `Tra 5 settimane`. Età: anni compiuti nel giorno del compleanno (`compie 1 anno` al singolare).

## 3. Testi

### Elenco (`cb1-23`)

- Titolo `Liste dei desideri`; sotto `Una lista per figlio: le idee regalo da passare a nonni, zii e amici.`
- Riga del figlio, in ordine del Nest, tutti i figli (anche senza idee). Sotto il nome, le parti unite da `·` con uno spazio per parte:
  1. `N idee` / `1 idea`; con zero idee `Ancora nessuna idea` (e nessun'altra parte);
  2. solo se almeno una è prenotata: `1 già prenotata` / `N già prenotate`;
  3. telefono `condivisa con un link` / computer `link acceso` se c'è un link attivo; altrimenti `non ancora condivisa`.
- Titolo `Le prossime occasioni`; in fondo `Le occasioni vengono dai compleanni dei figli e dalle feste: non c'è niente da inserire.`
- Nest senza figli: titolo e sottotitolo, poi il riquadro vuoto `Nessun figlio nel Nest` / `Le liste dei desideri sono per i figli. Aggiungi un figlio dal Nest.` con il link `Vai al Nest` (`/nest`). Nessuna sezione occasioni. (Default, domanda 5.)

### Lista (`cb1-24`)

- Titolo `I desideri di {nome}`; `Condividi` in alto a destra (telefono), `Condividi la lista` e `Nuova idea` nella testata (computer). `Condividi` e `Condividi la lista` solo se la lista ha almeno un'idea.
- `Idee regalo` con il numero delle idee della pillola scelta; pulsante `+` con nome accessibile `Aggiungi un'idea per {nome}`.
- Riga dell'idea: icona (§5), titolo, sotto le parti unite da `·` con uno spazio per parte: «Solo per noi» e nota unite da `, ` (prima «Solo per noi»); `circa {prezzo}`; `idea di {nome}` (`idea tua` se l'autore è chi guarda; niente se l'autore non c'è più). Etichetta grigia `Prenotato` se c'è una prenotazione.
- Sotto l'elenco, solo se almeno un'idea della pillola è prenotata: telefono `«Prenotato» vuol dire che qualcuno ci sta già pensando. Tocca l'idea per vedere chi.`; computer `… Apri l'idea per vedere chi.`
- Pillola senza idee in una lista con idee: al posto delle righe `Nessuna idea per questa occasione.` (default).
- Prezzo: `circa 45 €` se i centesimi sono 0, altrimenti `circa 45,50 €`; separatore delle migliaia `.` (`circa 1.200 €`).

### Lista vuota (`cb1-27`)

- Nessuna pillola, nessun `Condividi`. Sottotitolo: con data di nascita `Compleanno · {giorno settimana} {giorno} {mese}` del prossimo compleanno; senza data di nascita `Natale · {…}`.
- Riquadro: icona regalo, `Ancora nessuna idea`, `Quando {nome} dice «lo vorrei», scrivilo qui con il + qui sopra: basta il nome. Al momento del regalo la lista è già pronta da mandare ai nonni.`
- Sotto: `La lista resta in casa finché non la condividi tu con un link.`

### Idea (`cb1-25`, tavola 02)

- `Modifica` in alto a destra (telefono); titolo dell'idea; sotto `Per {nome} · {Natale|Compleanno}` oppure `Per {nome}` (senza occasione).
- Riquadro con icona regalo, solo se prenotata: `Prenotato da {nome di chi regala} il {giorno} {mese}, dal link. {chi vede}: chi apre la lista legge soltanto «Già prenotato».` dove `{chi vede}` è `Lo vedi solo tu` (unico adulto con account), `Lo vedete solo tu e Laura`, `Lo vedete solo tu, Laura e Paolo` (altri adulti con account, ordine del Nest). Il nome di chi regala è scritto come l'ha lasciato (niente «dalla»: il design dice «dalla nonna Anna» perché la nonna ha scritto «nonna Anna»; il testo è `Prenotato da nonna Anna`, domanda 6).
- Titolo `L'idea`, poi righe con etichetta e valore, solo se il valore c'è: `Solo per noi` (con sotto `Non si vede dal link.`), `Nota`, `Costa` (`circa 45 €`), `Dove` (nome del negozio, se manca il dominio del link senza `www.`; a destra il link `Apri`, nome accessibile `Apri {negozio}, si apre in una nuova scheda`, `target="_blank"`, `rel="noopener noreferrer nofollow"`; senza link nessun `Apri`), `Aggiunta` (`da Laura, il 4 novembre`, `da te, il 4 novembre`, autore non più nel Nest `il 4 novembre`; anno aggiunto se diverso da quello di oggi).
- Pulsante `Segna come ricevuto`; link rosso `Elimina l'idea`; in fondo `Se elimini un'idea già prenotata, chi l'ha prenotata non riceve niente: avvisalo tu.` Su computer, nel piede del pannello: `Elimina`, `Modifica`, `Segna come ricevuto` (principale).

### Conferme e avvisi

| Azione              | Dialogo                                                                                                                                                      | Dopo                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Segna come ricevuto | `Segnare «{titolo}» come ricevuto?` / `Sparisce dalla lista e dalla pagina condivisa.` / `Segna come ricevuto` (principale) e `Annulla`                      | torna alla lista; avviso `«{titolo}» è segnato come ricevuto.` |
| Elimina l'idea      | `Eliminare «{titolo}»?` / `Sparisce anche dalla pagina condivisa.` (prenotata: `… {nome} aveva detto che la regalava.`) / `Elimina` (rosso pieno), `Annulla` | torna alla lista; avviso `«{titolo}» è stata eliminata.`       |

Errori di scrittura (rete: `status` 0; server: il resto), il dialogo si chiude e l'idea resta:

- rete: `Non siamo riusciti a salvare. Controlla la connessione e riprova.`
- server: `Non siamo riusciti a salvare per un problema nostro. Riprova tra qualche minuto.`
- idea non più trovata (eliminata da un altro adulto, `42501` o 0 righe): torna alla lista con l'avviso `Questa idea non c'è più.`

### Condividi (`cb1-26`, tavola 03)

- Titolo `Condividi la lista di {nome}`; `Chi riceve il link la apre nel browser, senza account e senza app.`
- `Che cosa si vede` / `Il nome «{nome}», l'occasione e le idee regalo`.
- `Che cosa non si vede` / `Cognome, età, scuola, taglie, chi siete voi, chi ha prenotato` (stesso testo su ogni formato; la tavola 03 scrive «taglie in anni», superata da D7/D8: decide il designer).
- Interruttore `Link acceso` / `Chi lo ha può aprire la lista`. Sotto: `Se spegni il link smette di funzionare per tutti, subito. Le prenotazioni restano.`
- Piede: telefono `Copia il link` (link) e `Manda il link` (principale); computer `Copia il link`, `Annulla`, `Manda il link per mail`.
- Avvisi: copiato `Link copiato.`; acceso `Link acceso: chi lo ha può aprire la lista.`; spento `Link spento.`; errore rete/server come sopra con «accendere»/«spegnere» (`Non siamo riusciti a spegnere il link. Controlla la connessione e riprova.`).
- Appunti non disponibili: si apre il foglio esistente con l'indirizzo selezionato (`CopyLinkSheet`).

### Caricamento ed errore

- Caricamento: scheletro dell'elenco e della lista (tavola 09: a due colonne sul computer).
- Errore di lettura: `Le liste non si sono caricate` / `Controlla la connessione e riprova. Chi ha il link continua a vedere la lista e le prenotazioni restano.` / `Riprova` (tavola 10). Per la lista dello stesso modo; per l'idea `L'idea non si è caricata` con lo stesso testo e `Riprova`.

## 4. Il link e le occasioni

- Un solo link aperto per lista (indice unico già nel database).
- Quando si accende, il link vale per l'occasione **della pillola scelta**; con «Senza occasione» scelta, per l'occasione più vicina. Default della domanda 3.
- La pagina pubblica mostra solo le idee di quell'occasione e quelle «Senza occasione», mai «Solo per noi», mai chi ha prenotato.
- Scadenza: 00:00 di Roma del secondo giorno dopo l'occasione (regola esistente). Spento o scaduto: per accenderlo di nuovo si crea un codice nuovo.
- Mentre un link è acceso per un'occasione, il foglio aperto da un'altra pillola mostra lo stesso link (acceso): non lo cambia. Per un'altra occasione si spegne e si riaccende.
- Natale non richiede la data di nascita; Compleanno sì (oggi `FN006`).

## 5. Icona dell'idea (default, domanda 1)

Scelta dal titolo, senza salvarla: prima regola che corrisponde (parole intere, senza maiuscole e accenti).

| Icona   | Parole                                                                                                    |
| ------- | --------------------------------------------------------------------------------------------------------- |
| libro   | libro, libri, fumetto, fumetti, albo; oppure titolo tutto tra «»                                          |
| vestiti | body, maglia, maglietta, felpa, vestito, gonna, pantaloni, pigiama, giacca, cappotto, tuta, scarpe, calze |
| sport   | pattini, pallone, palla, bici, bicicletta, monopattino, racchetta, skateboard, sci                        |
| scuola  | astuccio, zaino, quaderno, quaderni, diario, pennarelli, colori, matite                                   |
| stella  | tutto il resto                                                                                            |

## 6. Dati letti e scritti

| Cosa           | Tabelle e colonne                                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Figli          | `household_members`: `id`, `name`, `color`, `kind = 'child'`, `birth_date`, ordine del Nest                                                                                           |
| Adulti (nomi)  | `household_members`: `id`, `name`, `user_id is not null`, `kind = 'adult'`                                                                                                            |
| Elenco (conti) | `wishlists` (`id`, `member_id`); conteggi di `wishlist_items` e `wishlist_reservations` per lista; `wishlist_share_links` (`disabled_at`, `expires_at`)                               |
| Lista          | `wishlist_items`: `id`, `title`, `note`, `private_note`\*, `price_cents`, `occasion`\*, `added_by_member_id`, `created_at`; presenza di `wishlist_reservations` per idea (senza nome) |
| Idea           | in più `url`, `shop_name`; `wishlist_reservations`: `giver_name`, `created_at` solo di quell'idea                                                                                     |
| Scritture      | `add_wishlist_item`\*, `update_wishlist_item`\*, `delete_wishlist_item` (elimina e «ricevuto»), `share_wishlist`\*, `disable_wishlist_share_link`                                     |

`*` = da creare o cambiare (richiesta-db, §7). L'elenco e la lista non leggono mai `giver_name`, `url` o la foto: solo conteggi e presenza.

## 7. Richiesta al database (per l'architetto dati)

1. Tipo `public.wishlist_occasion` (`'christmas'`, `'birthday'`, `'none'`).
2. `wishlist_items.occasion wishlist_occasion not null`; righe esistenti `'birthday'` (le liste di oggi sono per il compleanno).
3. `wishlist_items.private_note text` («Solo per noi», D8/212): facoltativo, normalizzato come `note`, 1–80 caratteri. Mai restituito da `get_public_wishlist`.
4. `add_wishlist_item` e `update_wishlist_item` con `p_occasion` (obbligatorio) e `p_private_note` (vuoto = nessuno). `update_wishlist_item` cambia anche l'occasione. Errori senza dettaglio come oggi (#706).
5. `wishlist_share_links.occasion wishlist_occasion not null` (solo `christmas` o `birthday`; righe esistenti `'birthday'`).
6. `share_wishlist(p_member_id, p_occasion)`: `christmas` → `occasion_date` = prossimo 25 dicembre (oggi compreso, Roma), senza bisogno della data di nascita; `birthday` → come oggi (`FN006` senza data). `none` → l'occasione più vicina tra le due (Natale se manca la data). Con un link attivo lo restituisce com'è, qualunque occasione abbia. `FN007` se la lista non ha idee.
7. `get_public_wishlist`: restituisce anche l'occasione del link e solo le idee con `occasion` uguale a quella del link o `'none'`. Il tipo `public_wishlist_item` resta senza `private_note`.
8. La pulizia 30 giorni dopo l'occasione resta com'è (usa `occasion_date` del link).
9. pgTAP: isolamento tra due Nest per le colonne nuove; `private_note` assente dalle risposte anonime; filtro per occasione della pagina pubblica; Natale senza data di nascita.

## 8. Richieste condivise

1. `src/lib/app-routes.ts`: rotte `/liste-desideri` (sezione Spazi, indietro `/spazi`) e `/figli/[id]/lista-desideri/[idea]` (dettaglio, indietro alla lista).
2. Spazi (#549): la riga «Liste dei desideri» porta a `/liste-desideri`.
3. Condivisione e copia in `src/lib/` (ARCHITETTURA, «App negli store»): spostare `shareOrCopy` di `src/components/membri/share-link.ts` in `src/lib/share.ts` e farne usare a membri e desideri.
4. Icone mancanti in `icon-paths.ts` (le conferma il designer): condividi (freccia in su dalla scatola), pallone, libro chiuso, maglietta, stella.
