# Decisioni di Francesco sul mockup

Queste decisioni prevalgono sul mockup dove lo contraddicono. Analista, designer e revisore le applicano sempre. Data: 22 ottobre 2026.

## D1 · Niente dati sanitari dei figli

- La sezione **Salute** di `21-profilo-figlio.html` (pediatra, certificato medico, ogni contatto o dato sanitario) **non si sviluppa**.
- Il campo **Pediatra** di `03-onboarding-persone.html` **non si sviluppa**.
- Nel profilo del figlio restano: settimana, **scuola** (nome, classe, orario), **maestra** (nome, materia, telefono), taglie, lista desideri, contatori in cima (impegni della settimana, prossima scadenza, giorni al compleanno).
- Le **scadenze** (`17-casa-scadenze.html`) restano scadenze generiche con titolo libero: l'app non ha campi o tipi dedicati a dati sanitari. Negli esempi e nei test non si usano scadenze sanitarie (es. "Rinnovo carta d'identità di Sofia" invece di "Certificato medico").
- Il designer, nella specifica di queste pagine, indica come si chiude lo spazio lasciato dalla sezione tolta, senza cambiare il resto.
- **Animali (aggiunta del 24/11/2026, #460):** D1 non si applica agli animali: vaccini, antiparassitari e visite di un animale sono ammessi, anche negli esempi e nei test. Resta vietato ogni dato di salute delle persone, anche se scritto nel profilo dell'animale (allergie al pelo, cane d'assistenza).

## D2 · Lista desideri pubblica: eccezione controllata

`23-lista-desideri-pubblica.html` è l'**unica** pagina con dati della famiglia visibile senza account. Condizioni obbligatorie:

- link con un codice casuale impossibile da indovinare (almeno 128 bit), mai l'id della lista o del figlio;
- il link scade (per impostazione: il giorno dopo la data della festa o del compleanno) e i genitori lo disattivano da `22-lista-desideri.html`; dopo la scadenza o la disattivazione la pagina mostra solo lo stato di errore;
- la pagina mostra solo: nome del figlio, occasione e data, idee regalo con foto e link, stato "Già preso" / "Lo regali tu"; **mai** età o data di nascita completa, cognome, taglie, scuola, altri membri, indirizzi;
- chi segna "Lo regalo io" lascia solo un nome; nessuna registrazione, nessuna email obbligatoria;
- i genitori vedono chi ha preso cosa; gli invitati no;
- la pagina non è indicizzata dai motori di ricerca (`noindex`) e non è raggiungibile se non dal link.
- La condivisione delle taglie con la lista (decisione aperta del mockup) resta **esclusa** finché Francesco non decide diversamente.

## D3 · Accesso con mail e password, poi Apple e Google (aggiornata il 18/11/2026)

- La strada principale è mail e password, direttamente nella pagina di accesso (Entra / Registrati). Sotto ci sono «Continua con Apple» e «Continua con Google». Prevale sul mockup 01 per l'ordine dei metodi (#461).
- Registrazione con conferma della mail; «Password dimenticata?» manda un link per sceglierne una nuova. I link nelle mail servono solo a questo: l'accesso con il solo link via mail non c'è (decisione del 06/11, #327).
- Prerequisiti di Apple e Google invariati (a carico di Francesco).
- Gli utenti di test entrano con mail e password come tutti, con gli account creati dallo script di seed.

### D3, testo originale del 22/10/2026 (superato dove contraddice i punti sopra)

- Si sviluppano tutti e tre gli accessi già nella fondamenta **login**.
- Il designer disegna la schermata mancante dell'accesso con link via mail (inserimento mail, "controlla la posta", link scaduto), coerente con `01-accesso.html` e il design system.
- Prerequisiti a carico di Francesco **prima** della fondamenta login: abbonamento Apple Developer e configurazione di "Accedi con Apple"; credenziali OAuth di Google; attivazione dei tre provider nel progetto Supabase. Il coordinatore, quando arriva alla fondamenta login, se non sono pronti apre una domanda `bloccata` e intanto procede con le altre fondamenta.
- Gli utenti di test usano l'accesso con mail e password creato dallo script di seed (solo per i test, non visibile nell'app).

## D4 · Il design di Fable per telefono è la fonte di verità (24/11/2026)

- Il design di Fable in `docs/design/telefono/` sostituisce il mockup come fonte di verità per il telefono; computer e web da telefono arriveranno in `docs/design/computer/`. I file `docs/mockup/*.html` restano come archivio. Le decisioni D1, D2 e D3 restano valide e vincono sul design.
- Quando due schermate si contraddicono vale il passo più recente. Le risposte di Francesco alle domande di Fable sono in `docs/design/telefono/decisioni-fable.md` (166 e 169 non ancora confermate, 177–183 aperte).
- Il nome del prodotto è un segnaposto («FamilyNest») e viene sempre da un punto solo.
- Si sviluppano da ora tutte le funzioni, del lancio e successive; pagamenti e Plus in un secondo momento; il calendario dei rilasci si decide dopo.
  - **Lancio:** Oggi, Aggiungi con una frase, impegni con ripetizioni, calendario (settimana, mese, giorno) e calendario condiviso, chi vede, chi accompagna e chi riprende, Liberi insieme, sintesi del mattino, notifiche, ricerca, calendari collegati in sola lettura, spesa, da fare, scadenze, benvenuto del nuovo membro, profilo dei figli, animali, lista desideri e pagina pubblica, accesso, primo avvio, invito, il tuo Nest e membri, profilo, impostazioni, Esplora e Spazi, Novità, Proposte, privacy e termini, navigazione nuova, mail.
  - **Dopo il lancio, da sviluppare già:** turni, compleanni, calendario scolastico, riepilogo della domenica, liste da riusare, ricette, pasti, «Chiedi a…», documenti e conti, contatti, nonni e babysitter, gamification e Tempo insieme, sfondi.
  - **In attesa:** Routine, «trillo».
  - **Dopo il lancio:** tema scuro, tablet.
- Le «Decisioni aperte del mockup» qui sotto restano valide solo per ciò che questo elenco non decide.

## D5 · Il design di Fable per computer e web da telefono è approvato (25/11/2026)

- Francesco ha approvato il 25/11/2026 i Passi 10 e 11 del secondo canvas di Fable: computer (1280 e 1440 px, finestra stretta 1040 px), web da telefono (390 px) e pagine senza account. Sono in `docs/design/computer/` e sono la fonte di verità per quelle disposizioni, come D4 per il telefono. Le decisioni D1, D2, D3 e D4 restano valide e vincono sul design.
- Vale il passo più recente (11 > 10). Le regole di adattamento sono in `docs/design/computer/regole.md`, le risposte 170–183 in `docs/design/computer/decisioni.md`.
- **Correzioni attese nel Passo 12** (chiesto a Fable il 25/11; arrivate con i Passi 12–16, vedi D7): barrette degli impegni con contrasto almeno 3:1 sul fondo, risposte 177–183 da applicare e le pagine che mancano su computer (Spazi, Contatti, Documenti, Conti, Luoghi, Novità, Proposte, Sfondi, lista dei desideri nell'app, aiutanti, settimana tipo, sintesi del mattino, Turni). Elenco completo in `docs/design/computer/LEGGIMI.md`. Fino ad allora valgono le correzioni scritte lì, non le tavole; per le pagine non disegnate si adatta il telefono con `regole.md`.
- Colore ardesia dei membri: **`#68778D`** al posto di `#6B7A90` (iniziale bianca 4,55:1), decisione di Francesco del 25/11/2026.

## D6 · App negli store: strada A (25/11/2026)

- Francesco ha scelto la strada A (#397, commento del 25/11/2026): la stessa app web dentro un guscio Capacitor, con le parti native. Le pagine non cambiano per effetto del guscio.
- Le build iPhone prima con GitHub Actions, poi sul Mac di Francesco. La corsia nativa N0–N5 (#591–#596) parte dopo F5 (#506).
- In via intermedia si riscrivono in nativo una o due schermate, solo se i dati della beta lo chiedono.
- Regole per gli agenti: `docs/agenti/ARCHITETTURA.md`, sezione «App negli store». Il documento di analisi è `docs/agenti/proposte/app-store-a-vs-b.md`.

## D7 · Design dei Passi 12–16 approvato, tema scuro al lancio (26/11/2026)

- Francesco ha approvato i Passi 12–16 del secondo canvas di Fable per telefono, web da telefono e computer. Sono la fonte di verità insieme a D4 e D5 e, dove sono diversi, vincono sulle tavole dei passi precedenti (vale il passo più recente: 16 > 15 > 14 > 13 > 12). Tavole nelle cartelle `docs/design/computer/*-p12-16/` e `docs/design/telefono/*-p12-16/`, guida in `docs/design/passi-12-16/LEGGIMI.md`. Le decisioni D1–D6 restano valide e vincono sul design.
- **Il tema scuro c'è al lancio**, su telefono, web da telefono e computer. Segue il sistema; in Impostazioni › Aspetto la scelta «Chiaro / Scuro / Come il sistema» vince sul sistema. I colori sono la tavolozza comune di `docs/design/tavolozza.md` (73 ruoli, chiaro e scuro); le regole in `docs/design/passi-12-16/regole-tema-scuro.md`. Le 103 tavole in `scuro-derivato/` non sono approvate una per una: vale la tavolozza.
- **Taglia e numero di scarpe tolti dalla lista dei desideri aperta da link.** Chi apre la lista da un link non vede né la taglia («Taglia 134») né il numero di scarpe («N. 33»); dentro l'app, per i genitori, restano. Il numero di scarpe non è ancora nelle tavole (arriva con il Passo 17): si applica già ora. Completa D2.
- Domande 177–211 con le risposte di Francesco: `docs/design/passi-12-16/decisioni.md`.

## D8 · Design del Passo 17 approvato: tablet e regole finali (26/11/2026)

- Francesco ha approvato il Passo 17 di Fable, l'ultimo passo di design: **il design è completo su telefono, web da telefono, computer e tablet**. Le tavole del tablet (Passi 16 e 17, chiaro e scuro, verticale e orizzontale) sono in `docs/design/tablet/`, con la guida `docs/design/tablet/LEGGIMI.md`; le tavole di telefono e computer corrette nel Passo 17 sono nelle cartelle `*-p12-16/` con il prefisso `p17-`. Vale il passo più recente (17 > 16 > …). Le decisioni D1–D7 restano valide e vincono sul design.
- **Tablet** (supera «Dopo il lancio: tablet» di D4 per il design; il calendario dei rilasci resta da decidere): il tablet non ha pagine sue, conta la finestra. Sotto 900 px di larghezza le pagine del telefono (in verticale liste e moduli in una colonna di 640 px, fogli dal basso, mese a griglia con i titoli, scena di Oggi larga); da 900 px quelle del computer con la barra a icone; col tocco ogni comando ha un'area di almeno 44 px.
- **Soglie uniche per tutta l'app (214):** 900 e 1280 px di larghezza; sotto i 600 px di altezza sempre la forma del telefono, anche per il telefono girato in orizzontale (213, senza tavola dedicata). I valori 1100 e 760 px di `docs/design/computer/regole.md` sono superati.
- **Lista dei desideri dal link (212, completa D2 e D7):** taglia e numero di scarpe stanno in un campo a parte «Solo per noi», che la pagina aperta da link non mostra mai; il resto della nota si vede. I prezzi dal link si vedono come «circa», uguali su tutti i formati.
- **Errori delle tavole del computer da non copiare:** nel calendario un'ora è alta 45 px e le righe cadono sulle ore (215; la tavola le ha ogni 40 px); in Casa · Spesa il campo «Aggiungi alla spesa» è alto 48 px (216; la tavola lo mostra a 20).
- **Aree di tocco (217):** su tutti i formati nessun comando ha un'area di tocco sotto i 44 px; si allarga l'area senza cambiare il disegno, e i test automatici lo verificano.
- **Mese sul tablet (218):** col dito si tocca la cella e si apre l'elenco del giorno; con mouse o trackpad come sul computer.
- **Icona del piatto (219):** si tiene, ridisegnata nello stile della serie (stesso tratto, stessa misura); se non si riesce, forchetta e coltello della serie. L'icona è una sola dappertutto.
- **Colori:** al buio la barretta di Tommaso è #4E7BE2 (`--c-tommaso-barra`); due ruoli nuovi per le icone dei Piani, `--c-piano-icona-1` (#FFFFFF / #10262A) e `--c-piano-icona-2` (#BFE5E1 / #0E5A66).
- Domande 212–219 con le risposte e le regole per chi sviluppa: `docs/design/tablet/decisioni.md`.

## D9 · Pagina dell'aiutante: seconda eccezione controllata (10/12/2026)

- Francesco ha approvato il 10/12/2026 («A a tutto» su #531, domande 6 e 7) la pagina dell'aiutante (nonni e babysitter, DB-21 #531, B21 #392) come **seconda** pagina con dati della famiglia visibile senza account, accanto alla lista desideri di D2. Supera la parola «unica» di D2; le altre condizioni di D2 restano valide. Nessun'altra pagina senza account senza una nuova decisione.
- Condizioni obbligatorie (`docs/specifiche/531-aiutanti.md` §10): codice casuale di almeno 128 bit (qui 256), mai un id, solo nel percorso dell'URL; scadenza sempre presente, al massimo 13 mesi; spegnimento in ogni momento; link nuovo a ogni rinnovo; solo i campi del 5.2 e solo gli impegni affidati dei prossimi 7 giorni; mai profili, età, scuola, maestre, contatti, note, dati sanitari (D1); `noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, solo `POST`; informativa raggiungibile dalla pagina; aiutante e link cancellati alla revoca o 30 giorni dopo la scadenza.
- **Link revocato (domanda 6):** chi apre un link revocato vede solo «Questo link non è più attivo», senza nomi e senza «Avvisa» (`status 'revoked'`). Rinnovo, rigenerazione e scadenza restano come la tavola 04 (nome della casa, nomi degli adulti, «Avvisa»).
- Va aggiornata la frase «con un'unica eccezione» della skill `privacy-e-dati-minori` (chi gestisce le skill). Prima della produzione, verifica di un avvocato privacy sulla DPIA della funzione.

## D10 · Proposte visibili agli utenti con account (10/12/2026)

- Francesco ha approvato il 10/12/2026 (opzione A su #565, B6) che una proposta, dopo la lettura del team, sia visibile a tutti gli utenti con un account, senza il nome dell'autore e senza il suo Nest, con voti anonimi. Le proposte non pubblicate le vede solo l'autore.
- Condizioni del parere di legale-privacy su #565: frase nel modulo su chi vede la proposta e sui dati da non scrivere; link «Segnala»; visibilità ad altri solo con `published_at` non nullo; nome nelle Novità spegnibile in ogni momento; cancellazione dell'account ed esportazione dei dati come nel parere. I testi proposti dal legale si adottano.
- Nessuna pagina pubblica: chi non ha un account non vede le proposte, che non compaiono nei motori di ricerca.
- Come per D9, va aggiornata la frase «con un'unica eccezione» della skill `privacy-e-dati-minori` (chi gestisce le skill).

## Decisioni aperte del mockup

Restano aperte come scritte in `design-system.md` §14. Finché non vengono decise **non si sviluppano**: accesso premium, contenuti degli spazi di Esplora oltre a ingresso e pagina "In arrivo", Citofona, sintesi della domenica, tablet dedicato. «Proponi qualcosa» è deciso in D10. Tema scuro e taglie nella lista pubblica sono decisi in D7; il tablet come adattamento delle pagine di telefono e computer, senza pagine sue, è deciso in D8. Per l'apertura del profilo figlio dal calendario e la tendina notifiche su desktop si segue il mockup così com'è.
