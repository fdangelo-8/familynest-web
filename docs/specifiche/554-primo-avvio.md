# A21 · Primo avvio, «Stiamo preparando la casa», Pronto, primo Oggi (#554)

Dettagli del requisito della issue #554 (analista, 28/12/2026). Nella issue ci sono le regole principali e i CA; qui testi, casi e confronto con il codice di oggi. Se issue e file si contraddicono, vale la issue.

Fonti: `docs/design/telefono/avvio/1-di-4-*` … `4-di-4-*`, `stiamo-preparando-la-casa`, `pronto`, `oggi-il-primo-giorno` (Passo 5, sostituita da `oggi/og1-10`, Passo 6); `oggi/og1-01`–`og1-10` (la cima di Oggi è di A1 #534); computer `docs/design/computer/accesso/04`–`09` (Passi 10–11) e `computer/partenza-messaggio-foto-mail-p12-16/01`, `02` (Passo 13); risposte 75–80, 141, 144, 151 di `decisioni-fable.md`; decisioni di Francesco in #618 (niente QR, #677); requisiti di A1 `534-oggi.md` §7.3, A13 `546-il-tuo-nest.md`, A20 `553-accesso.md` §9, A22 `555-invito-ricevuto.md` §3.5; codice su `origin/main` del 28/12 (`src/app/onboarding/`, `src/components/onboarding/`, `src/components/oggi/model.ts` `buildStarter`).

## §1 Cosa c'è già e cosa cambia

| Pezzo      | Oggi su `main`                                                                                                                 | Con A21                                                                                                                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Percorso   | `/onboarding` → `/onboarding/persone` → `/onboarding/calendario` → `/onboarding/invito` → `/onboarding/pronto` → `/oggi`       | Uguale (stesse rotte, stesso ordine dei passi)                                                                                                                                                                                                      |
| Passo 1    | Schede «Solo io», «In coppia»… con testi vecchi scritti in `choices.ts`; `createNest` crea il Nest; `changeAnswer` dal passo 2 | Testi del mockup in `it.ts`; quattro schede `ChoiceGroup` con il disegno a destra; nota sotto; `createNest` e `changeAnswer` restano                                                                                                                |
| Passo 2    | Elenco a righe (`PeopleStep`), `MemberSheet` per aggiungere; `addMember` scrive anche figli e animali con `insert`             | Volti a tre per riga (`FaceGrid`); aggiunta con `AddMemberSheet` (#618, C2); figli e animali con `add_household_member` (salva anche la specie); gli adulti restano con `addMember` (insert diretto, `kind = 'adult'`); modifica con `updateMember` |
| Passo 3    | Righe Outlook/Google con mail e numero di calendari; tre promesse (c'è ancora «In due direzioni»)                              | Ordine Google, Outlook; righe del mockup; collegato = numero di impegni delle prossime 4 settimane; tolto «In due direzioni» (risposta 80); «Più tardi» in alto                                                                                     |
| Passo 4    | L'invito si crea **all'apertura della pagina**; foglio di condivisione o «Copia il link»                                       | L'invito si crea **al primo «Condividi» o «Copia il link»** (`renew_invitation`); foglio «Manda il link a <nome>» con il messaggio modificabile; niente QR né numero (#618)                                                                         |
| Attesa     | `ReadyLoading`: scheletri e pulsante in caricamento                                                                            | Schermata notte «Stiamo preparando la casa» con l'arco che si disegna e si cancella                                                                                                                                                                 |
| Pronto     | Avatar in righe, `h1` «<Nest> è pronta.», righe di riepilogo                                                                   | Arco-tetto con gli adesivi, adulti senza account tratteggiati; titolo con il cognome o «La tua casa è pronta.»; tre fatti solo se veri; movimento e vibrazione                                                                                      |
| Primo Oggi | Lista di partenza per ogni amministratore; sparisce appena completata                                                          | Solo per chi ha creato il Nest; completata resta spuntata 24 ore, poi sparisce                                                                                                                                                                      |

## §2 Passo 1 · «Chi vive con te?» (`/onboarding`)

Testi (`it.ts`, sezione `onboarding`):

| Chiave                   | Testo                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------- |
| sopratitolo              | «Ciao <nome>» (primo nome da `profiles.display_name`, `greeting()`); senza nome «Ciao»  |
| titolo `h1`              | «Chi vive con te?»                                                                      |
| `solo`                   | «Per conto mio» · «Per organizzare le tue giornate»                                     |
| `coppia`                 | «In coppia» · «Voi due, sotto lo stesso tetto»                                          |
| `famiglia`               | «In famiglia, con figli» · «Con i profili dei figli, la scuola e la lista dei desideri» |
| `coinquilini`            | «Con coinquilini» · «Spesa e cose da fare in comune»                                    |
| nota (solo senza scelta) | «Scegli una risposta per continuare: potrai cambiarla dalle impostazioni.» (domanda 1)  |
| pulsante                 | «Continua»                                                                              |
| errori                   | `createFailedNetwork`, `createFailedServer` di oggi, con «Riprova»                      |

Comportamento: radiogruppo (frecce e Spazio); la scelta riempie il disegno (300 ms, movimento ridotto: netto) e chiama `haptic("leggera")`. «Continua» spento finché non c'è una scelta (`aria-disabled`, nota collegata con `aria-describedby`). Freccia indietro: come oggi (esce con `POST /auth/signout` e porta a `/accesso`). Chi ha già un Nest va a `/oggi`, tranne chi l'ha creato con `?cambia=1` (come oggi).

## §3 Passo 2 · «Chi c'è nel tuo Nest?» (`/onboarding/persone`)

| Elemento            | Regola                                                                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| sopratitolo         | «La tua famiglia» con tipo `family_with_children`; «La tua casa» con gli altri tre tipi (default per `single` e `roommates`)                                                                                                                                 |
| `h1`                | «Chi c'è nel tuo Nest?»                                                                                                                                                                                                                                      |
| spiegazione         | «Nest è la tua casa su <NomeApp>: le persone e gli animali che vivono con te, fino a 10.» (nome dell'app dal modulo unico F3)                                                                                                                                |
| volti               | ordine `created_at`, poi `id`; iniziale e colore; sotto il nome una riga                                                                                                                                                                                     |
| riga sotto il volto | io: «Tu»; adulto senza account: «Adulto · riceverà un invito»; adulto con account: «Adulto»; figlio con data: età di `formatAge` (es. «9 anni»); figlio senza data: «Figlio o figlia»; animale: «Cane», «Gatto», oppure «Animale» (specie `other` o nessuna) |
| «Aggiungi»          | cerchio tratteggiato, «Aggiungi» · «una persona o un animale»; apre `AddMemberSheet`; non c'è con 10 membri                                                                                                                                                  |
| tocco su un volto   | apre il foglio di modifica di oggi (`MemberSheet`, `updateMember`): nome e colore, data per i figli. Nessuna rimozione qui (si fa da «Il tuo Nest»)                                                                                                          |
| «Continua»          | sempre attivo; non scrive nulla; porta a `/onboarding/calendario`                                                                                                                                                                                            |
| freccia indietro    | `/onboarding?cambia=1` (come oggi)                                                                                                                                                                                                                           |

Foglio «Aggiungi una persona o un animale» (`AddMemberSheet`, già su `main`, CA di #618): scelta «Adulto / Figlio o figlia / Animale»; nome obbligatorio 1–40 caratteri («Scrivi il nome per continuare.»); figli: «Data di nascita» facoltativa, non nel futuro, con la nota «Serve a calcolare l'età e a ricordare il compleanno.»; animali: «Cane / Gatto / Un altro animale» facoltativo; colore tra 10, quelli già presi spenti, nota «I colori spenti sono già di qualcun altro.». Errori del salvataggio: i quattro testi di #618 CA-10. Dopo il salvataggio il foglio si chiude, il nuovo volto compare e il fuoco torna su «Aggiungi» (o su «Continua» se è il decimo).

Scritture: adulto → `addMember` (insert in `household_members`, `kind = 'adult'`, `birth_date` nullo); figlio o animale → RPC `add_household_member(p_name, p_kind, p_color, p_birth_date, p_species)`. Mai un `household_id` dal browser.

## §4 Passo 3 · «Porta qui il tuo calendario» (`/onboarding/calendario`)

| Elemento                                                         | Testo / regola                                                                                                                                                                                                           |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| sopratitolo, `h1`                                                | «Le tue giornate» · «Porta qui il tuo calendario»                                                                                                                                                                        |
| riga Google                                                      | «Google Calendar» · «Calendario personale» · «Collega»                                                                                                                                                                   |
| riga Outlook                                                     | «Outlook» · «Lavoro e calendari condivisi» · «Collega»                                                                                                                                                                   |
| promessa 1                                                       | «Gli altri vedono solo che sei occupato» · «Mai il titolo né il luogo degli impegni che arrivano da qui.»                                                                                                                |
| promessa 2                                                       | «Scegli dopo cosa tenere» · «Da Impostazioni › Calendari collegati.»                                                                                                                                                     |
| collegato                                                        | a destra «Collegato» con la spunta (non è un pulsante); sotto il nome: «<N> impegni nelle prossime quattro settimane» / «1 impegno nelle prossime quattro settimane» / «Nessun impegno nelle prossime quattro settimane» |
| collegato, sincronizzazione non finita entro 10 s o non riuscita | riga sotto il nome di prima (es. «Lavoro e calendari condivisi») **(default)**                                                                                                                                           |
| errore                                                           | avviso in cima «Non siamo riusciti a collegare <Google>. Riprova o salta questo passo.»; il pulsante della riga diventa «Riprova»                                                                                        |
| pulsante in fondo                                                | nessun collegato: «Continua senza calendario» (secondario); almeno uno collegato: «Continua» (primario)                                                                                                                  |
| «Più tardi»                                                      | in alto a destra, solo finché nessun calendario è collegato; stessa destinazione di «Continua senza calendario»                                                                                                          |
| freccia indietro                                                 | `/onboarding/persone`                                                                                                                                                                                                    |
| destinazione                                                     | con adulti senza account da invitare e tipo diverso da `single`: `/onboarding/invito`; altrimenti `/onboarding/pronto` (come oggi)                                                                                       |

Conteggio: impegni importati dell'adulto con inizio da mezzanotte di oggi (Roma) a mezzanotte del 28° giorno dopo (escluso). Serve R1 (§9). Al ritorno dal fornitore la pagina aspetta la prima sincronizzazione come fa oggi Pronto (al massimo 10 s, con lo scheletro di oggi).

Restano i casi di oggi: senza rete («Sei offline…»), account di lavoro da approvare (`adminApproval`), fornitori non configurati. Chi è entrato con un invito vede «Passo 2 di 2» (A22 §3.5): A21 non lo cambia.

## §5 Passo 4 · «Invita <nome>» (`/onboarding/invito`)

Un adulto senza account alla volta (come oggi, `?persona=n`), solo per chi ha creato il Nest.

| Elemento                   | Testo / regola                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| sopratitolo, `h1`          | «Ultimo passo» · «Invita <nome>»                                                                                                                                                                                                                                                                                                                                                                   |
| sotto il titolo            | «Appena entra, <nome> vede il calendario e la spesa di casa.»                                                                                                                                                                                                                                                                                                                                      |
| riquadro del codice        | **non c'è** (QR e numero rimandati, #618 e #677); al suo posto la riga «Il link vale 7 giorni.» **(default, domanda 3)**                                                                                                                                                                                                                                                                           |
| pulsante pieno             | «Manda il link a <nome>» (nomi > 15 caratteri: «Manda il link», come oggi) → apre il foglio                                                                                                                                                                                                                                                                                                        |
| uscita scritta             | «Lo faccio dopo» → adulto successivo o `/onboarding/pronto`; **non crea l'invito**                                                                                                                                                                                                                                                                                                                 |
| foglio                     | titolo «Manda il link a <nome>», X a sinistra; campo «Il tuo messaggio» già scritto «Ho messo qui il calendario e la spesa di casa. Entra anche tu:» (massimo 280 caratteri, si può cambiare, mai salvato); sotto il testo il segno fisso «link dell'invito»; nota «Puoi cambiare le parole. Il link lo aggiungiamo noi, in fondo.»; piede «Copia il link» (link) e «Condividi» (pieno, con icona) |
| «Condividi»                | crea l'invito se manca, poi `shareOrCopy` con testo = messaggio + spazio + link; chiusura del foglio di sistema = nessun errore                                                                                                                                                                                                                                                                    |
| «Copia il link»            | crea l'invito se manca, copia **solo il link**, chiude il foglio, avviso «Link copiato. Mandalo a <nome> dove preferisci.»                                                                                                                                                                                                                                                                         |
| dopo Condividi o Copia     | pulsante pieno «Continua» (adulto successivo o Pronto); uscita «Manda di nuovo il link» (riapre il foglio, non crea un secondo invito)                                                                                                                                                                                                                                                             |
| errore nel creare l'invito | il foglio resta aperto; avviso «Non riusciamo a preparare l'invito per <nome>. Controlla la connessione e riprova.» / «… per un problema nostro. Riprova tra qualche minuto.» (testi di oggi)                                                                                                                                                                                                      |
| copia non riuscita         | avviso di oggi «copia non riuscita»                                                                                                                                                                                                                                                                                                                                                                |
| freccia indietro           | `/onboarding/calendario`                                                                                                                                                                                                                                                                                                                                                                           |

Creazione: `renew_invitation(p_member_id)` (crea un invito di 7 giorni se non ce n'è uno valido; non ne crea un secondo), poi lettura del `token` dalla tabella `invitations` (solo chi organizza la legge). Link = `<origine>/invito/<token>` (`buildInviteLink`). Il token non va in URL della pagina, log o analytics. Il messaggio non va in `invitations.message`.

Computer (tavola `08`): la tavola chiede la mail, ma le mail di servizio sono rimandate (F9 #509, `dopo-prima-versione`). Default come A13 con la mail spenta: niente campo mail; «Copia il link» e «Condividi» come sul telefono dentro la metà destra; sotto «Puoi invitare altre persone dopo, da «Il tuo Nest».» (testo della tavola).

## §6 «Stiamo preparando la casa»

Fallback di `/onboarding/pronto` mentre il server legge il Nest e aspetta la prima sincronizzazione (al massimo 10 s, come oggi). Fondo notte, arco del marchio al centro che si disegna e si cancella (2,8 s a giro), sotto «Stiamo preparando la casa». Movimento ridotto: arco fermo. Un solo `main`; testo annunciato (`role="status"`). Nessun pulsante. Nessuna durata minima **(default)**.

## §7 Pronto (`/onboarding/pronto`)

- Arco-tetto (`HouseArch`) con un adesivo per ogni membro, in ordine `created_at`; gli adulti senza account hanno il bordo tratteggiato. Decorativo (`aria-hidden`).
- Titolo `h1`: «<households.name> è pronta.» se `profiles.display_name` di chi ha creato il Nest ha un cognome (parole dopo la prima, `splitName`); altrimenti «La tua casa è pronta.» (risposta 76, default 7 del piano).
- Fatti, nell'ordine, ognuno solo se vero:
  1. «<N> impegni arrivati da <Outlook>» (stesso conteggio del passo 3; più fornitori: «da Google e Outlook»; 1: «1 impegno arrivato da …»); niente riga con 0 o con lettura non riuscita.
  2. «Invito mandato a <nome>» per gli adulti senza account con un invito `pending` non scaduto; due: «Inviti mandati a Laura e Giorgio»; tre o più: «Inviti mandati a <N> persone».
  3. «Prova a scrivere «spesa: latte e pane»» (sempre).
- Pulsante «Vai a Oggi» → `/oggi`. Computer (tavola `09`): «Apri Oggi», con il fuoco **(default: vale la tavola del computer)**.
- Movimento: arco 1,4 s, adesivi uno alla volta (0,7 s, ogni 260 ms), titolo 0,9 s, poi fatti e pulsante; circa 5 s; un tocco (o un tasto) porta subito alla fine. `haptic("conferma")` quando arriva il titolo. Movimento ridotto: tutto insieme in 200 ms. Il pulsante è usabile dal primo istante per la tastiera e i lettori di schermo.
- Chi non ha creato il Nest → `/oggi`; senza Nest → `/onboarding`; errore → `OnboardingError` con «Riprova».

## §8 Primo Oggi: la lista di partenza

Il disegno di Oggi è di A1 (#534); A21 decide il contenuto (534 §7.3). Testi già in `src/components/oggi/messages/it.ts` (`starter*`).

| Regola      | Valore                                                                                                                                                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chi la vede | solo chi ha creato il Nest (`nestSetupRole = creator`, LEZIONI: `joined_at = created_at`), non ogni amministratore. Chi entra con un invito ha la sua lista in B3 #562                                                                                              |
| Titolo      | senza invito in corso o accettato: «Tre cose per partire bene» · «<k> di 3»; con un invito: «Quattro cose per partire bene» · «<k> di 4»                                                                                                                            |
| 1           | «Porta qui il tuo calendario»; fatto se l'adulto ha almeno un account collegato: sotto «<Outlook> collegato»; da fare: porta a `/calendari-collegati`                                                                                                               |
| 2           | «Scrivi la prima cosa nella spesa» · «Prova con «spesa: latte e pane»»; fatto con `households.first_shopping_item_at`; da fare: `/casa/spesa`                                                                                                                       |
| 3           | «Aggiungi un impegno di questa settimana»; fatto se c'è un impegno visibile all'adulto tra lunedì e domenica della settimana di oggi (Roma); da fare: `/aggiungi`                                                                                                   |
| 4           | solo con un invito `pending` non scaduto o `accepted`: «<nome> entra nel Nest» · «Si spunta da sola quando entra» · etichetta «Invito inviato» e cerchio tratteggiato; fatto quando l'invito è `accepted`. Invito revocato o scaduto: il passo sparisce, conto su 3 |
| Spunta      | nessuna spunta a mano: i passi si spuntano dai dati **(default, domanda 5)**                                                                                                                                                                                        |
| Completata  | tutti fatti → `complete_starter_list()`; la lista resta con tutte le spunte fino a 24 ore dopo `starter_list_completed_at`, poi non si vede più. Nessuna festa                                                                                                      |
| Computer    | nella colonna destra al posto dei prossimi giorni, stessi testi del telefono (534 §7.3) **(default, domanda 4)**                                                                                                                                                    |

## §9 Dati

**Letti:** `profiles.display_name`; `households` (`name`, `household_type`, `first_shopping_item_at`, `starter_list_completed_at`); `household_members` (`id`, `name`, `color`, `kind`, `birth_date`, `user_id`, `created_at`, `joined_at`); `pet_profiles.species`; `invitations` (`member_id`, `status`, `expires_at`, `token` solo al passo 4); `calendar_accounts` (`provider`, `last_synced_at`, `failing_since`, `status`); RPC `current_household_id`, `count_imported_events`.

**Scritti:** `create_household` (passo 1), `households.household_type` (`changeAnswer`), `household_members` (adulti, modifiche), `add_household_member`, `renew_invitation`, `complete_starter_list`. Nessuna colonna nuova, nessun dato personale nuovo.

**R1 (richiesta-db):** conteggio con fine. `count_imported_events(p_from timestamptz, p_to timestamptz default null)`: con `p_to` conta solo gli impegni con `starts_at >= p_from and starts_at < p_to`; `p_to` non finito o `<= p_from` → `22023`; senza `p_to` come oggi. Stesse regole di sicurezza (solo gli account di chi chiama). pgTAP: finestra, isolamento tra due Nest e tra due adulti dello stesso Nest.

## §10 Pezzi condivisi

Servono solo ad A21, quindi vanno nella PR della pagina su branch `shared/primo-avvio` (regola del 21/12):

- `HouseArch`: persone «in attesa» con il bordo tratteggiato; movimento «disegna e cancella» (attesa) e «disegna, poi adesivi uno alla volta» (Pronto), con movimento ridotto.
- `src/lib/share.ts`: `shareOrCopy` accetta anche un testo (messaggio + link); se si ripiega sulla copia, copia solo il link.
- `ChoiceGroup` a schede con il disegno a destra, se non c'è già la variante (lo dice il designer).

## §11 Test da aggiornare

`tests/e2e/onboarding*.spec.ts`, `oggi-partenza`, i test che passano dal primo avvio (`percorso-ingresso`, `conferma-link`, `accesso-passo-dopo-conferma`), `tests/visual` e `tests/a11y` dell'onboarding e di Oggi primo giorno. I testi vecchi («Solo io», «In due direzioni», «Invito condiviso con») vanno cercati in `src/` e `tests/` (LEZIONI).
