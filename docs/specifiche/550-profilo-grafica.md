# #550 · A17 Profilo semplificato · specifica grafica

Designer, 30/11/2026. Qui solo quello che le tavole non dicono. Righe, valori, fogli e dati sono in `550-profilo.md` (citato con «§») e nella issue, con l'aggiornamento dopo F5 del 30/11. Il guscio segue `506-guscio-navigazione-grafica.md`; i pezzi in comune con Impostazioni sono definiti in `551-impostazioni-grafica.md`. Tavole a 2x, misure già divise per 2.

## 1. Quali tavole valgono

- **Telefono, chiaro:** `docs/design/telefono/profilo/profilo.png` (Passo 5, risposta 88): i tuoi dati, le tue impostazioni, uscire.
- **Telefono, scuro:** `telefono/accesso-profilo-impostazioni-p12-16/05-profilo-telefono-scuro`.
- **Computer:** `computer/il-tuo-impostazioni-notifiche/04-il-tuo-profilo` (Passo 11), senza «Account e privacy» (finché A19 non c'è) e senza «Piano e pagamenti». Riga sotto il nome: «Il tuo profilo» (domanda 2, default confermato: la tavola dice «Amministratore di Casa Bianchi», che non è neutro e nomina un Nest che non ha più un nome).
- **Tablet in verticale:** non disegnato; la pagina del telefono nella colonna di 640 (506 §1).

## 2. Freccia «Indietro» da computer (domanda 6): la tavola decide, non c'è

In `04-il-tuo-profilo` la barra in alto ha solo il titolo «Il tuo profilo», Cerca e la campanella: nessuna freccia, come `05` e `06` (Impostazioni) e `12` (Il tuo Nest). Il profilo si apre dal nome in fondo alla barra laterale, che resta acceso e dice dove sei (nota di `01`). Quindi su `/profilo` con la forma del computer **niente freccia**: si toglie `back: "/nest"` dalla riga di `app-routes.ts`. Il CA-25 va corretto in «… la barra in alto ha il titolo «Il tuo profilo» come `p` e **nessuna** freccia «Indietro» …». Sul telefono la freccia resta (CA-3).

## 3. Disposizione

### Telefono (fino a 899 px, o alta meno di 600)

- **Testata di dettaglio: solo la freccia** (`profilo.png`). La riga di `app-routes.ts` perde `phone.title`: oggi «Il tuo profilo» compare al centro della testata, la tavola non lo ha e il testo c'è già sotto il nome.
- **Testa** `.testa-persona` (nuova, §5): `Avatar xl` (72) a sinistra; a `--space-4` il testo, centrato in verticale sul pallino: `h1` con il nome 700 `--text-titolo-pagina-*`, sotto «Il tuo profilo» 400 `--text-sottotitolo-*` `--color-inchiostro-2`. Il nome va a capo, mai puntini; se il testo è più alto del pallino, il pallino resta in alto. `--space-6` sopra e sotto.
- **I tuoi dati:** `List flush` di quattro `ValueRow` estese (P1 di #623): Nome con «Modifica»; Colore con `leading` = `Avatar s` (24, con l'iniziale) e il nome della tinta, «Cambia»; Mail; Password. La mail va a capo dove serve (`overflow-wrap: anywhere` sul valore), mai tagliata.
- **Le tue impostazioni:** `--space-8` sopra, filo `--color-filo` in cima (come la tavola). `ListRow` con `icon`, `title`, `text`, `arrow`: Notifiche `bell`, Calendari collegati `calendar`, Esporta i miei dati `download` (senza riga sotto).
- **Uscire:** `--space-8` sopra, filo in cima. «Esci» `ListRow` con `log-out`, senza freccia (apre un dialogo, non una pagina); «Elimina l'account» `ListRow tone="danger"` con `trash-2`, senza freccia. Tutti e due `button`.
- Fondo: `padding-bottom` `--space-10` più l'area sicura (nessuna barra in basso).

### Computer (da 900 px e alta almeno 600)

- **Barra in alto:** «Il tuo profilo» (`p`), Cerca, campanella. Niente freccia (§2), nessun pulsante a destra. Link del profilo nella barra laterale con `aria-current="true"`.
- **Due colonne** `.colonne-profilo` (nuova, §5): `grid-template-columns: repeat(2, minmax(0, 1fr))`, `column-gap: var(--space-8)`, `--space-6` sotto la barra (a 1280 due colonne di circa 455, come la tavola). Allineate in alto: la prima riga di destra (Notifiche) sta all'altezza della testa.
- **Sinistra:** testa (uguale al telefono), `--space-8`, i quattro dati. **Destra:** Notifiche, Calendari collegati, («Account e privacy» `shield-check` con «Consensi, i tuoi dati», solo se esiste la rotta di A19), Esporta i miei dati; poi `--space-10`, filo, «Esci da questo computer», «Elimina l'account».
- **Una colonna** quando il contenitore `contenuto` è largo meno di 900 px (a 900 px con la barra a icone, o con il pannello aperto: la regola del pannello di F5), nell'ordine del telefono.
- «Esci» diventa «Esci da questo computer» con la forma del computer, anche sul tablet in orizzontale: è la stessa regola di «telefono / computer» in Aspetto (551 §4).

## 4. Stati

- **Pieno:** le tavole.
- **Caricamento:** `loading.tsx` con la forma della pagina: cerchio `.skeleton` 72 e due barre (60% e 35%) nella testa; quattro `ValueRow` a scheletro (barra 25% sopra, 55% sotto); tre `ListRow` (cerchio 24, barra 40%, barra 30%); le due righe di uscita ci sono già ma restano inattive fino al caricamento. Computer: le stesse forme nelle due colonne. `aria-busy="true"` e «Caricamento in corso».
- **Errore di lettura:** `PageError` 2.0 con i testi standard al posto delle tre parti (CA-19), nemmeno «Esci». Telefono sotto la freccia; computer nella colonna di sinistra.
- **Senza rete:** `Alert variant="offline"` fermo in cima al contenuto: «Sei offline.» · «Puoi guardare i tuoi dati; per cambiarli serve la connessione.» I comandi restano attivi; ogni azione che non parte mostra il suo errore di rete.
- **Senza la pagina di A19:** Mail e Password senza azione (CA-11).
- **Password senza data:** solo l'etichetta «Password», centrata in verticale nella riga di 64; nessun trattino, nessuna riga vuota.
- **Accesso solo con Google o Apple:** «Accedi con Google» (o «… Apple», «… Apple e Google») come valore, nessun «Cambia».
- **Calendari collegati vuoti:** la riga sotto di oggi (`profileCalendarsInfo`), invariata.
- **Esporta in corso:** la riga ha `aria-busy="true"`; al posto della freccia una `Spinner` di 20; un secondo tocco è ignorato (CA-16). Finito: il `Toast` di oggi «Dati scaricati: trovi il file tra i download.» con l'icona `download`. Errore: l'avviso di oggi sotto «Le tue impostazioni».
- **Esci, Elimina:** `ConfirmDialog` di oggi (domanda 5).

## 5. Componenti e fogli

- **Testa:** **nuova** `.testa-persona`, `__testi`, `__sotto` (P6 di #623): `display: grid; grid-template-columns: var(--size-avatar-xl) minmax(0, 1fr); column-gap: var(--space-4); align-items: center`. La usa anche la scheda adulto di A13 (`cb1-20`, stessa forma). `.profilo-testa` non si tocca: la usano figli, lista dei desideri e la scheda di oggi.
- **Colonne del computer:** **nuova** `.colonne-profilo` (P7 di #623), con `@container contenuto (min-width: 900px)`.
- **Dati:** `ValueRow` estesa (P1, in `551-impostazioni-grafica.md` §5). Nomi accessibili «Modifica Nome», «Cambia Colore», «Modifica Mail», «Cambia Password» (§8 di 550: cominciano con il testo visibile).
- **Righe:** `List flush`, `ListRow` 2.0; Esci ed Elimina senza `arrow`.
- **Foglio «Il tuo nome»:** `Sheet` con `action` «Salva» in testata (F4c); `Field` «Nome» con `data-autofocus`, `maxLength={100}` e il valore attuale; nessun aiuto sotto il campo. Nome vuoto: errore sotto il campo, `aria-invalid`, fuoco sul campo. Rete o server: `Alert variant="errore"` in cima al foglio, il foglio resta con il testo. Mentre salva: «Salva» con la rotella (`busy`), il foglio non si chiude.
- **Foglio «Il tuo colore»:** `Sheet` senza azione, `ColorChoice` 2.0 (10 colori, quelli presi spenti con le iniziali) e l'aiuto «I colori spenti sono già di qualcun altro.» (come il foglio di #618). Un tocco su un colore libero salva e chiude (§3 di 550). Mentre salva: `aria-busy` sul gruppo, il colore toccato ha già l'anello, gli altri non rispondono. Colore preso nel frattempo: errore sotto la griglia (`.campo__errore`), quel colore si spegne, il foglio resta.
- **Icone:** `bell`, `calendar`, `download`, `log-out` ci sono; `trash-2` e `shield-check` sono nuove (P4 di #623).

## 6. Testi che le tavole non hanno

- Avviso senza rete: «Sei offline.» · «Puoi guardare i tuoi dati; per cambiarli serve la connessione.»
- Foglio del nome: titolo «Il tuo nome», campo «Nome». Errori: «Non siamo riusciti a salvare il nome. Controlla la connessione e riprova.» · «Non siamo riusciti a salvare il nome per un problema nostro. Riprova tra qualche minuto.» (CA-8).
- Foglio del colore: titolo «Il tuo colore», aiuto «I colori spenti sono già di qualcun altro.»
- Nome della tinta nella riga: da `memberColorLabel()` («Corallo», «Blu»).

## 7. Tema scuro

Solo ruoli della tavolozza (tavola `05` al buio). «Elimina l'account» in `--color-allerta`: 6,54:1 sul bianco, 8,99:1 sul fondo scuro.

## 8. Accessibilità

- Un solo `h1`, il nome (CA-21, CA-25). Nei fogli il titolo è `h2`.
- Ordine del fuoco, telefono: freccia → «Modifica» del nome → «Cambia» del colore → azioni di mail e password, se ci sono → Notifiche → Calendari collegati → Esporta → Esci → Elimina. Computer: barra laterale → barra in alto → colonna di sinistra → colonna di destra.
- Contrasti: nome e valori `--color-inchiostro` 15,76:1; etichette e righe sotto `--color-inchiostro-2` 5,86:1 (al buio 9,42:1); iniziale sul colore della persona da 4,55:1; freccia B decorativa.
- Aree di tocco: «Modifica» e «Cambia» 44 × 44; righe 64; colori del foglio 44.
- Testo grande (200%): la testa va a capo con il pallino in alto; l'azione delle `ValueRow` resta a destra della prima riga; le due colonne diventano una quando il contenitore si stringe.

## 9. Pezzi condivisi nuovi (da aggiungere a #623)

P1 `ValueRow` estesa e P4 icone come in `551-impostazioni-grafica.md` §8, più:

- **P6** `.testa-persona` (pallino 72, `h1`, riga sotto).
- **P7** `.colonne-profilo` (due colonne da 900 px di contenitore).
- **Riga `/profilo` di `app-routes.ts`:** senza `phone.title` e senza `back` (§2), nella PR di A17 con lo stesso permesso dato ad A18 per le sue righe.

## 10. Domande aperte

Nessuna nuova. La domanda 6 la decide la tavola (§2); la domanda 2 resta col default «Il tuo profilo».
