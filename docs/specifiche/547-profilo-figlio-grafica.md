# #547 · A14 Profilo del figlio e modifica · specifica grafica

Designer, 20/12/2026. Qui c'è solo quello che le tavole non dicono. Righe, testi, dati ed esiti sono nel requisito, `547-profilo-figlio.md` (citato con «§»), e nella issue: dove questo file e il requisito si contraddicono, vale il requisito. Guscio: `506-guscio-navigazione-grafica.md`. Pezzi già definiti e riusati: `ValueRow`, `.testa-persona`, `.colonne-profilo` (550 §5), finestra C7 (546 §7), `FieldGroup`, `ColorChoice` 2.0, `EmptyState large`. Tavole a 2x, misure già divise per 2. Dati di prova del requisito (§6).

## 1. Quali tavole valgono

- **Profilo, telefono:** `telefono/app-fase-b/cb1-18` (Passo 6). La PNG finisce con «Aggiornate a settembre da Laura.»: la sezione Note non si vede e la definisco qui (§3).
- **Modifica, telefono:** `cb1-19` (Passo 6). Le maestre non ci sono: le aggiungo nel foglio (§5), come vuole il requisito (§2).
- **Profilo, computer:** `computer/compleanni-e-scuola/04-nel-profilo-di-sofia` (Passo 11, 1280), senza le parti del calendario scolastico (righe «Calendario» e «Settimana tipo», frase sulla regione, «Giornate senza scuola» con il suo +). Al posto di «Settimana tipo» c'è la riga «Orario» del telefono.
- **Modifica, computer:** non è disegnata. È lo stesso foglio dentro la finestra C7 (§5).
- **Al buio:** nessuna tavola; si usano i ruoli della tavolozza (§8).

## 2. Differenze volute dalle tavole

- Niente «Figlia» né «Figlio» (§1 del requisito): «9 anni · compie gli anni il 14 maggio». L'aiuto delle note è neutro: «Scrivi quello che serve a chi veste o accompagna Sofia. Niente informazioni sanitarie: qui non servono.»
- Colori del foglio: la tavola ha 8 campioni (senza ambra e cannella). Nell'app ci sono i 10 di `ColorChoice` 2.0, e quelli degli animali sono spenti con «B» e «Mi».
- Il filo grigio sopra il blocco «Vestiti · Scarpe» di `cb1-19` non si disegna: è un difetto della tavola. Tra i blocchi resta `--space-3`, come altrove.

## 3. Profilo `/figli/<id>`

### Telefono (fino a 899 px, o alto meno di 600)

- **Testata di dettaglio:** freccia D a sinistra (ripiego `/nest`). A destra «Modifica»: icona `pencil` 20 e testo 600 `--text-controllo-*` sottolineato (`--border-link`, `--space-link`), `--space-1` tra icona e testo, area 44 di altezza, `aria-haspopup="dialog"`. Serve `BarAction` con il testo visibile (C1 di #565, §9). **Niente barra in basso**, come `/nest` e `/membri/<id>`.
- **Testa:** `.testa-persona` (pallino 72 con l'iniziale, `h1` col nome, riga sotto 400 `--text-sottotitolo-*` `--color-inchiostro-2`). La riga sotto va a capo come nella tavola («… il 14» / «maggio»).
- **Due pulsanti:** a `--space-4` dalla testa, `Button variant="tenue"` alti 40, `--space-3` tra i due, allineati a sinistra; vanno a capo se non ci stanno. Sono due link (destinazioni nel requisito, §1 «Chip»).
- **Sezioni:** `h2` 700 `--text-titolo-sezione-*`, `--space-10` sopra. Sotto il titolo una `List flush` di `ValueRow` **senza azione**: etichetta 400 `--text-nota-*` `--color-inchiostro-2`, valore 400 `--text-sottotitolo-*`. Il filo `--color-filo` passa solo tra le righe, non dopo l'ultima.
- **Riga delle taglie:** sotto l'ultima riga, a `--space-4`, 400 `--text-corpo-*` `--color-inchiostro-2` (testi nel requisito).
- **Note** (non disegnata): `h2` «Note» come gli altri; sotto, a `--space-3`, il testo 400 `--text-sottotitolo-*` `--color-inchiostro`, con gli a capo scritti (`white-space: pre-line`). Niente filo, niente etichetta.
- **Fondo:** `padding-bottom` `--space-10` più l'area sicura.

### Computer (da 900 px e alto almeno 600)

- **Barra in alto:** titolo «Il tuo Nest» (`p`), **senza freccia** (la freccia sta nel contenuto, tavola `04`). Prima di Cerca, «Modifica»: `Button variant="secondary"` piccolo (alto 40) con `pencil` 16, `aria-haspopup="dialog"`. Oggi da 1024 px la barra non mostra l'azione della pagina: serve la R2 (§9). Nella barra laterale si accende il profilo (R3).
- **«← Il tuo Nest»** in cima al contenuto, a `--space-6` dalla barra: `a` verso `/nest`, icona `arrow-left` 20 e testo 600 `--text-controllo-*` `--color-inchiostro`, non sottolineato, `--space-2` tra icona e testo; area 44 di altezza. Sotto, a `--space-2`, la testa. Sul telefono non c'è (c'è la freccia della testata).
- **Due colonne:** `.colonne-profilo` (P7). A sinistra «← Il tuo Nest», testa, pulsanti e Scuola; a destra Taglie e poi Note. L'`h2` «Taglie» parte in alto, all'altezza della testa (come «Giornate senza scuola» nella tavola). Nel DOM prima la colonna di sinistra.
- **Da 900 a 1279 px** (richiesto dal requisito, §4): stessa regola di P7. Le due colonne ci sono solo se il contenitore `contenuto` è largo almeno 900 px; altrimenti (barra a icone, pannello aperto) una colonna, nell'ordine del telefono, larga al massimo `--size-lettura-max` (720) e allineata a sinistra. «Modifica» resta nella barra.
- Righe e misure come sul telefono.

## 4. Stati del profilo

- **Pieno:** le tavole.
- **In parte:** solo le righe con un valore, mai «—»; una sezione senza righe non c'è, titolo compreso.
- **Senza data di nascita:** la riga sotto il nome non c'è; il nome resta centrato sul pallino.
- **Vuoto** (nessun dato di scuola, maestre, taglie e note): dopo i due pulsanti, a `--space-10`, il blocco di oggi `EmptyState large` (requisito, §1 «Stato vuoto»), con i Componenti 2.0: titolo 700 `--text-titolo-sezione-*`, testo 400 `--text-corpo-*` `--color-inchiostro-2`, poi a `--space-4` «Aggiungi la scuola» `primary` e, a `--space-3`, «Aggiungi le taglie» `secondary`, a tutta larghezza, con `plus` e `aria-haspopup="dialog"`. Sul computer sta nella colonna di sinistra e la destra resta vuota.
- **Caricamento:** `loading.tsx` con la forma della pagina. In testata la freccia vera e «Modifica» disattivato (`aria-disabled`). Nella testa il cerchio `.skeleton` 72 e due barre (40% alta 36, 70% alta 25); poi due rettangoli 40 × 128 con raggio `--radius-pulsante`; poi due blocchi, ognuno con una barra 30% alta 27 e tre `ValueRow` a scheletro (barra 20% alta 18, barra 60% alta 25). Computer: «← Il tuo Nest» vero e le stesse forme nelle due colonne. `aria-busy="true"` e «Caricamento in corso».
- **Errore di lettura:** `PageError` 2.0 con i testi standard e «Torna a Oggi». Telefono sotto la freccia (niente «Modifica»); computer nella colonna di sinistra, sotto «← Il tuo Nest».
- **Non c'è** (id sbagliato o di un altro Nest): la pagina inesistente comune (`systemPages.notFound`, testi in `docs/specifiche/556-pagine-sistema.md` §2): «Qui non c'è niente» · «L'indirizzo è sbagliato, oppure la pagina è stata spostata. Le tue cose sono al loro posto.» · «Torna a Oggi».
- **Senza rete:** `Alert variant="offline"` fermo in cima al contenuto: «Sei offline.» · «Puoi guardare il profilo; per cambiarlo serve la connessione.» «Modifica» resta attivo: il salvataggio mostra l'errore di rete nel foglio (§6).
- **Testi lunghi:** nome lungo (fino a 40 caratteri): l'`h1` va a capo accanto al pallino, che resta in alto; mai puntini. Scuola (60), maestre (fino a 5) e note (300) vanno a capo nel valore.

## 5. Foglio «Modifica Sofia»

- **Telefono:** `Sheet tall` con X a sinistra («Chiudi»), titolo al centro «Modifica Sofia» (700 `--text-titolo-barra-*`), `action` «Salva» scritto e sottolineato a destra. La testata resta ferma e il corpo scorre. Corpo con `--space-6` ai lati e `--space-3` tra un blocco e l'altro (misurato).
- **Computer:** `Sheet layout="finestra"` (C7, 560): titolo a sinistra, X a destra; piede a due gruppi con «Annulla» (`btn-link`) a sinistra e «Salva» (`primary`, alto 40) a destra. Testata e piede restano fermi e il corpo scorre (alto al massimo `100dvh - 80px`): «Salva» non esce mai dallo schermo a 1280 × 800 (LEZIONI).
- **Campi, in ordine:**
  1. **Nome:** `TextField`, `data-autofocus` quando il foglio si apre da «Modifica».
  2. **Colore:** etichetta «Colore» 600 `--text-corpo-*` `--color-inchiostro-2` (tavola), poi `ColorChoice named` e, a `--space-3`, l'aiuto 400 `--text-nota-*` `--color-inchiostro-2`. Il colore di Sofia ha l'anello.
  3. **Data di nascita:** `DateField clearable`, `max` oggi a Roma; mostra sempre l'anno («14 maggio 2017»).
  4. **Scuola:** `FieldGroup` con «Scuola» in una riga e, sotto, `columns` con «Classe» e «Orario». «Orario» è un campo-pulsante con la forma di `DateField` (`aria-haspopup="dialog"`): mostra «8:30–16:30» o, senza orario, solo l'etichetta. Apre il foglio «Orario» (sotto).
  5. **Maestre:** etichetta «Maestre» come «Colore», `--space-3` sopra. Per ogni maestra una `FieldGroup columns` con «Nome» e «Materia»; sotto il blocco, a sinistra, «Togli questa maestra» (`btn-link btn-link--secondario`, area 44). Tra una maestra e l'altra `--space-3`. In fondo «Aggiungi una maestra»: cerchio a filo da 32 con `plus` e il testo 600 `--text-controllo-*` accanto, una sola area di 44 (Componenti 2.0, «Azioni dentro un elenco»); sparisce alla quinta maestra. Una maestra nuova compare con il fuoco sul suo «Nome»; togliendone una il fuoco va su «Aggiungi una maestra». Senza maestre c'è solo l'etichetta con «Aggiungi una maestra».
  6. **Taglie:** `FieldGroup columns` con «Vestiti» e «Scarpe».
  7. **Note:** area di testo con l'etichetta dentro, alta 3 righe (tavola), cresce fino a 6 e poi scorre. Sotto, l'aiuto del §2, collegato con `aria-describedby`.
  8. **«Togli Sofia dal Nest»:** `Button variant="pericolo"` (rosso sottolineato), a sinistra, `--space-6` sopra; solo per chi organizza. Sul computer resta nel corpo, in fondo, non nel piede.
- **Foglio «Orario»** (requisito, §3.1): `Sheet` con `onBack` (freccia al posto della X, torna alla modifica con il fuoco su «Orario»), titolo «Orario», `action` «Fatto». Corpo: `FieldGroup columns` con «Entra alle» e «Esce alle» (`TimeField`); a `--space-6` l'etichetta «Giorni» e due pastiglie (scelte C dei fogli, `ChoiceGroup`): «Dal lunedì al venerdì», «Dal lunedì al sabato»; a `--space-6`, se c'è un orario, «Togli l'orario» (`btn-link btn-link--secondario`, come «Togli la data» di `DateField`). Sul computer è la stessa finestra che cambia contenuto (C7, larga uguale), con la freccia a sinistra del titolo.

## 6. Stati del foglio

Testi ed esiti nel requisito (§2, §3, §3.3); qui solo come si vedono.

- **Aperto:** i valori di adesso. Fuoco su «Nome»; da «Aggiungi la scuola» su «Scuola», da «Aggiungi le taglie» su «Vestiti» (il corpo scorre fino al campo).
- **Errore di un campo** (nome vuoto, nome della maestra vuoto, data nel futuro, ore del foglio «Orario»): all'invio, sotto il campo o sotto il blocco di `FieldGroup`, `aria-invalid` sul campo sbagliato, fuoco sul primo. Il foglio non si chiude.
- **Salvataggio in corso:** «Salva» con la rotella (`aria-busy`), stessa larghezza; il foglio è `locked` (X, Esc, velo e trascinamento non chiudono).
- **Salvato:** il foglio si chiude; `Toast` «Modifiche salvate» senza «Annulla»; la pagina si aggiorna senza ricaricare. Il fuoco torna su «Modifica»; se il foglio era partito dal blocco vuoto, che ora non c'è più, va sull'`h2` della prima sezione.
- **Non salvato** (rete o server): il foglio resta con i dati; in cima al corpo `Alert variant="errore"`, che prende il fuoco; «Salva» torna attivo.
- **Colore preso nel frattempo:** errore sotto i colori, quel colore si spegne con l'iniziale, fuoco sul gruppo dei colori.
- **Chiuso senza salvare:** si chiude subito, senza dialogo, come gli altri fogli di modifica; al prossimo «Modifica» i campi ripartono dai valori salvati. Fuoco su «Modifica».
- **Togliere:** `ConfirmDialog` 2.0 (rosso pieno e «Annulla» uno sopra l'altro). Riuscito: `/nest` con il `Toast` e il fuoco sull'`h1`. Errore: il dialogo si chiude e l'`Alert variant="errore"` compare in cima al foglio, che resta aperto, e prende il fuoco.

## 7. Movimento

Foglio e finestra come il componente (sale in `--durata-normale`, esce in `--durata-rapida`; con movimento ridotto solo dissolvenza). Il passaggio al foglio «Orario» usa quello di `onBack` già in `Sheet`. Nessun movimento proprio della pagina; una maestra aggiunta o tolta compare e sparisce senza animazione.

## 8. Accessibilità

- **Titoli:** un solo `h1` (il nome); `h2` Scuola, Taglie, Note; nei fogli il titolo è `h2`.
- **Fuoco, telefono:** Indietro → Modifica → I suoi impegni → I suoi desideri → (blocco vuoto) → fine; le `ValueRow` senza azione non prendono il fuoco. **Computer:** barra laterale → barra in alto (Modifica, Cerca, campanella) → «← Il tuo Nest» → colonna di sinistra → colonna di destra. **Foglio:** X → Salva → Nome → colori (una fermata, frecce) → Data → Scuola → Classe → Orario → per ogni maestra Nome, Materia, Togli → Aggiungi una maestra → Vestiti → Scarpe → Note → Togli Sofia dal Nest; sul computer poi Annulla e Salva nel piede.
- **Nomi accessibili:** «Modifica» con `aria-haspopup="dialog"`; «Orario, 8:30–16:30» (senza orario «Orario»); «Togli questa maestra» con, dopo, il nome nascosto («, Elena») perché i pulsanti uguali si distinguano; colori come in `ColorChoice` («Menta», «Corallo, di Marco»).
- **Contrasti** (coppie già misurate): nome, valori e note `--color-inchiostro` 15,76:1; etichette, riga sotto il nome, riga delle taglie e aiuti `--color-inchiostro-2` 5,86:1 sul bianco (al buio 9,42:1); pulsanti quieti `--color-inchiostro` su `--color-carta-2` 14,51:1; «Togli Sofia dal Nest» `--color-allerta` 6,54:1 (al buio 8,99:1); iniziale sul menta 8,82:1; bordo dei campi `--color-filo-campo` 3,19:1. I nomi dei colori già presi restano `--color-inchiostro-2`, non più chiari come sembrano nella tavola.
- **Aree di tocco:** freccia, «Modifica», «← Il tuo Nest», «Togli questa maestra», «Aggiungi una maestra», «Togli l'orario», «Togli Sofia dal Nest» 44; pulsanti quieti alti 40 con l'area di 44 (regola di `.btn-tenue`); colori 44 senza sovrapporsi.
- **Testo al 200%:** la testa va a capo con il pallino in alto; i due pulsanti vanno uno sotto l'altro; le colonne di `FieldGroup` si impilano quando non ci stanno (regola del componente); le due colonne del computer diventano una.

## 9. Pezzi condivisi che servono (`richiesta-condivisa`)

- **C1** (già chiesto da #565): `BarAction` con il testo visibile, prop `text`, classe `.testata__azione-scritta`. Si costruisce una volta sola, per la prima delle due pagine che arriva.
- **R2:** `DesktopBar` mostra l'azione della pagina anche da 1024 px, per le rotte che lo chiedono (per esempio `desktopAction: true` nella riga di `app-routes.ts`): in testa a `.barra-alto__azioni`, prima di Cerca, come `Button variant="secondary"` piccolo con icona e testo (tavola `04`). Tra 900 e 1023 px resta come oggi.
- **R3:** riga `/figli/[id]` di `app-routes.ts`: `...PROFILE_ROW` (niente barra in basso, profilo acceso nella barra laterale), `desktop: { title: yourNest() }`, **senza `back`** (la freccia da computer è nel contenuto), `desktopAction: true`; sul telefono il ripiego resta `/nest`. Si può fare nella PR di A14, con lo stesso permesso dato ad A13 e A17 per le loro righe.
- **RC-1** del requisito (filtro del calendario passato in memoria): nessun disegno nuovo.
- Nessun componente nuovo: il campo-pulsante «Orario» usa la forma di `DateField` (`.campo__input--data`) con un altro foglio. Se non si riesce a riusarla senza toccare `Field/`, lo sviluppatore chiede un `TimeRangeField` con la stessa forma.

## 10. Domanda per l'analista

Nei dati di prova (§6 del requisito) i vestiti sono «9 anni · 134 cm», 15 caratteri, ma `clothing_size` ne accetta 10 e il foglio ha `maxLength` 10. Il valore della tavola non entra: o la richiesta-db porta il limite a 20, o i dati di prova usano un valore più corto (per esempio «134 cm») e la tavola resta un esempio.
