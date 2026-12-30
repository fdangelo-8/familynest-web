# #553 · A20 Accesso, crea account con consensi, conferma mail, password · requisito

**Aggiornato dal designer con le decisioni della issue** (20/12/2026): decisioni del coordinatore sulle domande, revisione di sicurezza (CA-S1–S9, S10, S12, CA-S13–S15, CA-S14b), parere legale (B1, B2, N1, N2) e D-A20-1. I punti cambiati dicono la decisione da cui vengono; il resto è il testo dell'analista.

Requisito dell'analista. Vale insieme alla issue #553; la forma (misure, colori, movimenti) la fissa la specifica grafica del designer (`553-accesso-grafica.md`).

**Fonti lette:** `docs/design/telefono/avvio/` (accesso, crea, conferma, password, errori), `docs/design/telefono/pagine-mancanti-p7/mn1-05`, `mn1-12`, `docs/design/telefono/web-da-telefono-e-senza-account-p12-16/02`, `docs/design/computer/accesso/` (01, 03), `docs/design/computer/accesso-profilo-impostazioni-p12-16/01` (errore, Passo 12, vale sul Passo 5), `docs/design/computer/password-e-frase/` (01–07), risposte 75, 76, 77, 78, 143, 144, 180 di `decisioni-fable.md` e `passi-12-16/decisioni.md`, DB-4 #513 (consensi), A22 #555 (PR #878), A23 #556, Oggi #534 §9.2, `docs/mockup/mail/` (04 conferma).

## 1. Obiettivo e utenti

Un adulto entra in FamilyNest con mail e password o con Apple o Google; chi è nuovo crea l'account con nome, mail, password e consensi, conferma la mail e passa al primo avvio. Chi ha perso la password ne sceglie una nuova da un link.

Utenti: adulto senza account (nuovo), adulto con account (rientra), adulto invitato che arriva dal link di A22. Nessun minore: «Ho almeno 18 anni» è necessario.

## 2. Pagine e indirizzi

| Indirizzo                                                                          | Contenuto                                                              | Oggi                                                                   |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `/accesso`                                                                         | «Entra»: mail, password, Apple, Google                                 | `AccessScreen` con «Entra / Registrati» a schede: le schede spariscono |
| `/accesso/crea-account` (nuovo)                                                    | «Crea il tuo account» e, dopo l'invio, la vista «Conferma la tua mail» | dentro `AccessScreen`                                                  |
| `/accesso/password-dimenticata`                                                    | «Hai dimenticato la password?» e la vista «Guarda la posta»            | `ForgotScreen`                                                         |
| `/accesso/nuova-password`                                                          | «Scegli una nuova password»                                            | `NewPasswordScreen`                                                    |
| `/accesso/consensi` (nuovo, **non disegnata**, domanda 1)                          | i consensi per chi non li ha dati (Apple, Google, account di prima)    | —                                                                      |
| `/accesso/conferma-mail`, `/accesso/conferma-recupero`, `/accesso/mail-confermata` | pagine col pulsante dei link della mail                                | restano, nella forma nuova (domanda 8)                                 |
| `/accesso/link-scaduto`                                                            | di A23 #556                                                            | non si tocca qui                                                       |
| `/accesso/mail`                                                                    | rimanda a `/accesso`                                                   | resta                                                                  |

Chi ha già la sessione e apre `/accesso`, `/accesso/crea-account` o `/accesso/password-dimenticata` va subito alla sua destinazione (`redirectIfSignedIn`, come oggi). `/accesso/nuova-password` vuole la sessione di recupero (come oggi), altrimenti `/accesso/link-scaduto?tipo=password`.

## 3. Forme

- **Telefono** (sotto 900 px di larghezza, o sotto 600 px di altezza, D8): in `/accesso` fondo notte in alto con marchio e frase, foglio bianco che sale; le altre pagine sono bianche con la freccia (o la X) in alto a sinistra.
- **Computer** (da 900 px e alta almeno 600): due metà. A sinistra la **scena** (decorativa, `aria-hidden`, la frase è un `p`, non un titolo); a destra il modulo largo come una colonna del telefono, centrato. Il titolo `h1` sta a destra.
- Frasi della scena (titolo e riga sotto):

| Pagina                                                | Titolo                     | Riga sotto                                                                                         |
| ----------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------- |
| Accesso, Crea account, Conferma la tua mail, Consensi | La casa, in un posto solo. | Calendario, spesa e cose da fare di tutti: nello stesso posto, per chi vive sotto lo stesso tetto. |
| Password dimenticata, Guarda la posta                 | Succede.                   | Un link per mail, una password nuova, e sei di nuovo dentro.                                       |
| Nuova password                                        | Quasi fatto.               | Scegline una che non usi altrove.                                                                  |

Conferma la tua mail e Consensi al computer non sono disegnate: stessa frase dell'accesso **(default)**.

- **La scena prende la frase come prop** (richiesta di A22 e A23): un solo componente con `title` e `lead`; A22 passa «Marco ti aspetta in Casa Bianchi.», A23 «Succede.». Vedi richiesta condivisa C1.
- **Tema scuro:** sul telefono il fondo notte non cambia, il foglio e le pagine bianche seguono il tema; al computer la metà sinistra è il fondo di marca in tutti e due i temi, la destra segue il tema (nota del Passo 14).
- **App installata e guscio:** la casella «Questo telefono non è solo mio» c'è come nel browser (§4.6; decisione di Francesco del 29/12, #1192). Il resto uguale.

## 4. Accesso (`/accesso`)

### 4.1 Elementi, telefono (dall'alto)

1. Marchio e frase «La casa, / in un posto solo.» (h1 sul telefono).
2. Avviso di Apple o Google, se c'è (§4.5), in cima al foglio.
3. Campi uniti «La tua mail» (`type=email`, `autocomplete=username`) e «Password» (`autocomplete=current-password`) con l'occhio («Mostra la password» / «Nascondi la password»).
4. Sotto i campi: casella «Questo telefono non è solo mio» con la nota «Non resti dentro a lungo: ti chiediamo di nuovo la password più spesso.», spenta (§4.6; S10).
5. «Password dimenticata?» (link) → `/accesso/password-dimenticata`, con la mail già scritta se c'era (§6.1).
6. «Entra» (pieno, `type=submit`; anche Invio).
7. «oppure», poi «Continua con Apple» e «Continua con Google» (contorno, con i marchi ufficiali in produzione).
8. «Prima volta qui? **Crea un account**» → `/accesso/crea-account`.
9. «Hai ricevuto un invito? **Apri il link che ti hanno mandato**» → `/invito` (domanda 5).
10. Riga legale «Le regole del servizio sono nei Termini d'uso. Come trattiamo i tuoi dati è scritto nell'Informativa sulla privacy.» con i link a `/termini` e `/privacy` (testo neutro, legale N1).

### 4.2 Computer

A destra: h1 «Entra», sotto «Con la mail e la password, oppure con Apple o Google.», campi, «Password dimenticata?», «Entra», «oppure», Apple, Google, riga legale di §4.1 con i link a `/termini` e `/privacy` (legale B1: l'informativa si dà prima che Apple o Google ci passino i dati; scostamento voluto dalla tavola), «Non hai un account? **Creane uno**» → `/accesso/crea-account`. Niente riga dell'invito e niente casella del telefono condiviso (domanda 3). All'apertura il fuoco è nel campo della mail; Tab segue l'ordine dall'alto; la scena non prende il fuoco.

### 4.3 Entrata animata (solo telefono)

- La prima volta su quell'apparecchio: il marchio si disegna (1,1 s), la frase sale riga per riga (0,9 s), poi sale tutto ed entra il foglio (1 s): circa 4 s. Un tocco la salta. Le volte dopo la pagina è subito ferma.
- «Prima volta» = manca la chiave `fn-accesso-entrata` in `localStorage` (valore `"1"`, nessun dato personale). La funzione che cancella i dati locali all'apertura di `/accesso` **non** la cancella.
- Movimento ridotto: tutto compare con una dissolvenza di 200 ms. Nessuna vibrazione.
- Durante l'entrata i campi sono già nel DOM: chi usa lo screen reader non aspetta.
- Con la tastiera aperta o con un errore, sul telefono la frase si ritira e resta il marchio (forma: designer).
- Splash di F6 (D-A20-1, decisione del coordinatore): quando l'entrata è da fare, lo splash su `/accesso` non parte; le volte dopo c'è lo splash e l'accesso è fermo.

### 4.4 «Entra» con mail e password

Controlli prima di chiamare Supabase (nessuna richiesta se falliscono): mail tolta degli spazi ai lati.

| Caso                                                  | Cosa succede                                                                                                                                                                                                                                        |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mail vuota                                            | «Scrivi la tua mail per entrare.» sotto la mail, fuoco sulla mail                                                                                                                                                                                   |
| Mail non valida (regole di oggi, `validateEmail`)     | «Controlla la mail: dovrebbe essere come nome@esempio.it.»                                                                                                                                                                                          |
| Password vuota                                        | «Scrivi la password per entrare.», fuoco sulla password                                                                                                                                                                                             |
| Giusta                                                | `signInWithPassword` dal browser; il pulsante mostra «Accesso in corso»; poi destinazione (§9)                                                                                                                                                      |
| Mail o password sbagliate (anche mail che non esiste) | avviso in cima al modulo «Mail o password non corrispondono. Riprova, oppure scegli una password nuova.» (domanda 2); password svuotata, fuoco solo sulla password; **nessun campo segnato come sbagliato** (`aria-invalid` assente su tutti e due) |
| Mail non confermata                                   | si apre «Conferma la tua mail» (§5.3) con quell'indirizzo; «Manda di nuovo la mail» subito attivo                                                                                                                                                   |
| Troppi tentativi (429)                                | avviso «Troppi tentativi di fila. Aspetta qualche minuto e riprova.»                                                                                                                                                                                |
| Rete o server                                         | avviso «Non siamo riusciti a farti entrare. Controlla la connessione e riprova.» con «Riprova» (riprova con gli stessi dati)                                                                                                                        |

La password non passa mai dal nostro server; mail e password mai nell'URL, nei log, in `localStorage`. Il modulo ha `method="post"` e `action="/accesso/mail/invio"` (rotta di oggi, che non legge niente) e i campi senza `name` (LEZIONI).

### 4.5 Apple e Google

- Tocco: `startOAuthSignIn(provider)`; il pulsante toccato mostra «Accesso con Apple in corso» / «Accesso con Google in corso»; gli altri pulsanti e «Entra» sono disattivati finché si resta sulla pagina. Tornando indietro dal fornitore (pagina dalla cache) nessun pulsante resta in caricamento.
- Senza rete al tocco: avviso subito, nessun viaggio.
- Ritorno con errore (`?errore=google|apple|accesso`, `&annullato=1`): avviso in cima al foglio con i testi di oggi (`accessErrorText`): «Accesso con Google non riuscito. Controlla la connessione e riprova.», annullato «Accesso con Google annullato. Riprova o scegli un altro modo per entrare.»; il fuoco va sull'avviso; il modulo resta usabile. Un avviso alla volta: uno nuovo sostituisce il vecchio.
- Il nome (e il cognome, risposta 76) arrivano dal fornitore (`full_name`, trigger di oggi `handle_new_user`). Nessun campo in più.
- Chi entra così la prima volta non ha dato i consensi: va a `/accesso/consensi` (§8).

### 4.6 «Questo telefono non è solo mio» (risposta 180)

- C'è nel browser, nell'app installata (`display-mode: standalone`) e nel guscio nativo (decisione di Francesco del 29/12, #1192). Solo sotto 900 px (domanda 3).
- Spenta in partenza; si accende con tocco o Spazio (casella vera, nome accessibile «Questo telefono non è solo mio», descrizione «Non resti dentro a lungo: ti chiediamo di nuovo la password più spesso.»). Il testo non promette l'uscita alla chiusura del browser, perché alcuni browser del telefono ripristinano i cookie di sessione alla riapertura (S10).
- Accesa al momento di entrare (con la mail, Apple o Google):
  - i cookie della sessione di Supabase sono cookie di sessione (senza `Expires` né `Max-Age`): di solito, chiuso il browser, si è fuori; restano tali anche quando la sessione si rinnova;
  - la sessione ha in più un limite di durata deciso sul server (S10, decisione del coordinatore; il valore lo fissa la sicurezza), dopo il quale si torna a `/accesso`;
  - si scrive il cookie `fn-telefono-condiviso=1`, anch'esso di sessione, `SameSite=Lax`, `Secure`, `path=/`, leggibile dal browser (non contiene dati personali né token);
  - `canKeepLocalCopy()` di Oggi (#534 §9.2) è falsa se questo cookie c'è: è il «dato che lo dice» chiesto da Oggi.
- Spenta: comportamento di oggi (si resta dentro 30 giorni); il cookie `fn-telefono-condiviso` viene tolto.
- Ogni uscita toglie il cookie (funzione unica di uscita).

### 4.7 Dati locali

All'apertura di `/accesso` si cancellano i dati locali come oggi (ricerche recenti, istantanea di Oggi `clearTodaySnapshot()`, mail ricordata di §6.1), tranne `fn-accesso-entrata`.

## 5. Crea il tuo account (`/accesso/crea-account`)

### 5.1 Elementi

1. Freccia «Indietro» → `/accesso` (telefono). Al computer non c'è: il ritorno è il «Torna all'accesso» sotto il pulsante **(default, la tavola non lo mostra: domanda 10)**.
2. h1 «Crea il tuo account»; sotto «Ti mandiamo una mail per confermare l'indirizzo. Poi prepari la casa in quattro passi.»
3. Tre campi uniti: «Il tuo nome» (`autocomplete=given-name`, massimo 100 caratteri), «La tua mail» (`autocomplete=email`), «Password» (`autocomplete=new-password`, con l'occhio). Sotto, sempre visibile, «Almeno 8 caratteri».
4. Tre caselle tonde, tutte spente all'apertura:
   - «Ho letto l'informativa sulla privacy e accetto i termini d'uso», con i link «Informativa» (`/privacy`) e «Termini» (`/termini`) che si aprono in una scheda nuova (domanda 11) — **necessaria**;
   - «Ho almeno 18 anni», nota «Gli account sono per gli adulti. I figli li aggiungi tu, senza account.» — **necessaria**;
   - «Mandatemi le novità dell'app per mail», nota «Facoltativo. Al massimo una al mese. Puoi smettere quando vuoi.» (legale N2) — facoltativa. Riguarda solo le nuove funzioni dell'app, non le offerte di Plus (decisione del coordinatore): se un giorno comprenderà offerte, cambia il testo e il consenso si chiede di nuovo.
5. «Crea account» (pieno, fisso in fondo sul telefono): **spento finché le due necessarie non sono accese** (mn1-12); la terza non conta. Spento = `disabled` con la ragione leggibile: `aria-describedby` verso un testo nascosto «Per continuare servono le prime due spunte.» **(default, testo da far rivedere)**.

### 5.2 Invio

Controlli in ordine (fuoco sul primo campo sbagliato, nessuna richiesta):

| Campo    | Regola                                                                  | Errore                                                                                                                                                                                |
| -------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nome     | tolti gli spazi ai lati, da 1 a 100 caratteri (`profiles.display_name`) | vuoto: «Scrivi il tuo nome.» **(default, testo non disegnato)**                                                                                                                       |
| Mail     | come §4.4                                                               | vuota: «Scrivi la tua mail per registrarti.»; non valida: come §4.4                                                                                                                   |
| Password | 8–72 caratteri, mai tagliata                                            | vuota: «Scegli una password per registrarti.»; corta: «Troppo corta: servono almeno 8 caratteri.» (tavola computer 05); lunga: «La password è troppo lunga: al massimo 72 caratteri.» |

Poi `signUp` dal browser con `emailRedirectTo` di oggi e `options.data`:

```
{ name: "<nome>",
  consents: { terms_version_id: <id o null>, privacy_version_id: <id o null>,
              adult: true, product_news: <true|false> } }
```

- Gli id vengono da `get_legal_versions()` letta dal server all'apertura della pagina; `null` per un documento senza versione pubblicata (oggi la tabella è vuota finché A24 #147 non pubblica i testi). Se la lettura fallisce, la pagina manda `null` e il database non scrive i consensi: chi entra li darà in `/accesso/consensi` (DB-4 regola 2).
- Il pulsante mostra «Creazione dell'account in corso»; i campi sono di sola lettura.

| Risposta                                   | Cosa succede                                                                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Riuscita, senza sessione (conferma attiva) | vista «Conferma la tua mail» (§5.3); il contatore di «Manda di nuovo la mail» parte                                            |
| Riuscita con sessione (conferma spenta)    | destinazione (§9)                                                                                                              |
| Mail già registrata                        | **uguale alla riuscita** (nessuno scopre chi è iscritto)                                                                       |
| `weak_password`                            | sotto la password «Questa password è troppo facile da indovinare: scegline una più lunga.»                                     |
| 429                                        | **uguale alla riuscita** (CA-S3: stessa vista e stesso testo per ogni mail, anche limitata)                                    |
| Rete o server                              | avviso «Non siamo riusciti a creare l'account. Controlla la connessione e riprova.» con «Riprova»; i campi e le spunte restano |

Dopo la riuscita la pagina chiama l'endpoint di A23 §4.3 che ricorda la mail in un cookie HttpOnly (solo la mail, mai la password) per «Mandami un link nuovo» del link scaduto (dipendenza A23).

### 5.3 Vista «Conferma la tua mail»

Stessa pagina, senza cambiare indirizzo (la mail sta solo nella memoria della pagina: con un ricaricamento si torna al modulo vuoto, come oggi #327). Il fuoco va sul titolo.

1. Freccia «Indietro» → `/accesso`.
2. Icona della busta (decorativa), h1 «Conferma la tua mail».
3. «Ti abbiamo scritto a **{mail}**. Apri il link che trovi nella mail: torni qui e prepari la casa.»
4. Riga «Manda di nuovo la mail»: spenta per **40 secondi** dall'ultimo invio, con la nota «Puoi chiederla tra {N} secondi» (1 → «1 secondo») che scende ogni secondo; a 0 la nota sparisce e la riga si tocca. Tocco: `resend({ type: "signup" })`; poi messaggio «Mail rimandata: usa quella più recente.» e il contatore riparte. 429 vale come riuscita. Rete: avviso «Non siamo riusciti a mandare la mail. Controlla la connessione e riprova.».
5. Riga «Cambia indirizzo» → torna al modulo con nome e mail già scritti, password vuota, spunte come prima, fuoco nella mail.
6. «Non la trovi? Guarda nella posta indesiderata.»
7. «Apri la posta» (contorno, in fondo): solo dove esiste la funzione nativa (guscio); **nel browser non c'è** (domanda 4).

### 5.4 Dopo il link della mail

Il link (`token_hash`, funziona anche su un altro apparecchio) apre la pagina di oggi col pulsante «Conferma l'indirizzo» (`/accesso/conferma-mail`), poi `/accesso/mail-confermata` e «Continua» → destinazione (§9): per un account nuovo senza invito è `/onboarding` (A21). Testi e comportamento di queste due pagine non cambiano; la forma diventa quella nuova (domanda 8).

**Dopo la conferma (CA-S14b, decisione del coordinatore dopo la prova di CA-S13):** per un account creato con mail e password, chi conferma sceglie (o conferma) la propria password prima di entrare, e ogni altra sessione dell'account si chiude; poi nome e consensi si rivedono in `/accesso/consensi` (§8) prima della prima entrata. La pagina della password ha la forma di «Scegli una nuova password» (§7) **(default, forma: designer)**. Così un'altra persona che ha registrato lo stesso indirizzo prima della conferma non lascia nell'account le sue scelte (CA-S13, CA-S14).

## 6. Password dimenticata (`/accesso/password-dimenticata`)

### 6.1 Modulo

1. Freccia «Indietro» → `/accesso` (telefono); al computer «Torna all'accesso» è un link sotto il pulsante.
2. h1 «Hai dimenticato la password?»; «Scrivi la mail del tuo account: ti mandiamo un link per sceglierne una nuova.»
3. Campo «La tua mail», già scritto se in `/accesso` c'era una mail: passa con `sessionStorage` (chiave `fn-accesso-mail`), letta e **cancellata** all'apertura; mai nell'URL. Fuoco nel campo.
4. «Mandami il link» (pieno; Invio).

Errori: vuota «Scrivi la tua mail per ricevere il link.»; non valida come §4.4; rete «Non siamo riusciti a mandare il link. Controlla la connessione e riprova.» con «Riprova».

### 6.2 Vista «Guarda la posta»

Dopo `resetPasswordForEmail` (redirect di oggi), **qualunque sia la risposta tranne l'errore di rete** (anche mail senza account o 429):

1. Freccia «Indietro» → `/accesso`; busta; h1 «Guarda la posta».
2. «Se c'è un account con **{mail}**, ti abbiamo mandato il link per scegliere una nuova password.»
3. «Manda di nuovo la mail» con l'attesa di 40 secondi, come §5.3 (messaggio dopo il reinvio: «Nuovo link mandato: usa quello più recente.»).
4. «Non la trovi? Guarda nella posta indesiderata.»
5. «Torna all'accesso» (contorno) → `/accesso`.

Anche qui la pagina chiama l'endpoint di A23 §4.3.

## 7. Scegli una nuova password (`/accesso/nuova-password`)

1. Telefono: X «Chiudi» in alto a sinistra: chiude la sessione di recupero (uscita unica) e porta a `/accesso` **(default, domanda 9)**. Al computer non c'è.
2. h1 «Scegli una nuova password»; «Vale da subito, su tutti i tuoi dispositivi.»
3. Campo «Nuova password» con l'occhio, `autocomplete=new-password`; sotto «Almeno 8 caratteri». Fuoco nel campo.
4. «Salva la password» (pieno; Invio).

| Caso                | Cosa succede                                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Vuota               | «Scrivi la nuova password.»                                                                                                              |
| Meno di 8           | campo segnato (`aria-invalid`), sotto «Troppo corta: servono almeno 8 caratteri.»; il fuoco resta nel campo                              |
| Più di 72           | testo «troppo lunga» di §5.2                                                                                                             |
| Uguale alla vecchia | «È la password che usavi già: scegline una diversa.»                                                                                     |
| Troppo facile       | testo `weak_password` di §5.2                                                                                                            |
| Sessione scaduta    | `/accesso/link-scaduto?tipo=password`                                                                                                    |
| 429                 | «Troppi tentativi di fila. Aspetta qualche minuto e riprova.»                                                                            |
| Rete                | «Non siamo riusciti a salvare la password. Controlla la connessione e riprova.»                                                          |
| Riuscita            | si entra: destinazione (§9) e messaggio «Nuova password salvata. Sei dentro.» in basso, 4 secondi, che non copre il contenuto da leggere |

Il testo della riga «Per l'account …» di oggi sparisce dalla pagina (la tavola non c'è; domanda 9). L'indirizzo dell'account si mostra invece nel messaggio di riuscita, che diventa «Nuova password salvata. Sei dentro come **{mail}**.» (S12, decisione del coordinatore): così dopo un link della mail resta chiaro con quale account si è dentro. Salvata la password, le altre sessioni dell'account si chiudono e il cookie di recupero si cancella (CA-S5).

## 8. Consensi mancanti (`/accesso/consensi`) — non disegnata

DB-4 regola 3: chi entra con Apple o Google, e gli account creati prima dei consensi, li danno dopo. Senza una pagina chi entra con Apple o Google non accetta mai «Ho almeno 18 anni». **Default (domanda 1):**

- Ci arriva chi ha la sessione e `get_my_consents()` dà `required_ok = false`, dal punto unico della destinazione (§9). Conserva un `next` sicuro (es. `/invito/colore`).
- Contenuto: h1 «Ancora un passo» e testo «Prima di entrare ci servono le prime due spunte. La terza è facoltativa.» (designer); le stesse tre caselle, con gli stessi testi, note e link «Informativa» (`/privacy`) e «Termini» (`/termini`) di §5.1, spente (legale B2); «Continua» spento finché le due necessarie non sono accese; «Esci» (uscita unica, solo `POST`).
- Dopo la conferma di un account creato con mail e password (CA-S14b) la pagina mostra anche il campo «Il tuo nome», già scritto e modificabile, con le regole di §5.2 **(default, forma: designer)**.
- Solo con sessione (guardia sul server, senza sessione → `/accesso`), `Cache-Control: no-store`, nessun id o scelta nell'URL (CA-S8).
- «Continua»: `accept_required_consents(<id terms o null>, <id privacy o null>, true)`, poi, se la terza è accesa, `set_consent('product_news_email', true, 'signup')`. Poi destinazione. 22023 (versione cambiata nel frattempo): la pagina rilegge le versioni e mostra «Le condizioni sono appena cambiate: leggile e conferma di nuovo.» **(default)**. Rete: avviso con «Riprova».
- Si mostrano solo le scelte dell'account corrente; i consensi non si leggono mai per altri.

## 9. Destinazione dopo l'entrata

Un solo punto (`resolveDestination`, `src/lib/auth`): 1) se `required_ok` è falso → `/accesso/consensi` (col `next`); 2) `next` sicuro; 3) Nest → `/oggi`; senza Nest con cookie d'invito → `/invito/colore`; altrimenti `/onboarding`. Se la lettura dei consensi fallisce si prosegue come oggi (il controllo si rifà alla prossima entrata). Il controllo dei consensi vale solo all'entrata, non a ogni pagina (domanda 12).

## 10. Regole comuni

- **Nessuno scopre chi è iscritto:** crea account, password dimenticata e reinvii rispondono uguale con mail esistente, inesistente o limitata.
- **Errori ai campi:** il testo sotto il campo è collegato con `aria-describedby`, il campo ha `aria-invalid`; gli avvisi della pagina hanno `role="alert"` (errori) o `status`. Un solo fuoco alla volta.
- **Un'azione alla volta:** durante un invio i pulsanti della pagina sono disattivati; doppio tocco = una richiesta.
- **Area di tocco:** almeno 44 × 44 per pulsanti, caselle, occhio, freccia.
- **Testi:** tutti in `src/lib/i18n/messages/it.ts` (CA-i18n); quelli scritti da Fable o qui «default» li rivede l'agente dei contenuti (risposta 78).
- **Privacy:** mail, nome e password mai in URL, log, analytics, messaggi d'errore tecnici, `localStorage`. Dato personale nuovo: nessuno oltre al nome dell'adulto (già in `profiles.display_name`) e ai consensi (DB-4). La mail in `sessionStorage` di §6.1 vive fino alla pagina dopo.
- **Fuso:** nessuna data mostrata; i conteggi sono in secondi.
- **Metadati dell'account (CA-S15):** nessun codice dell'app legge `user_metadata` o `raw_user_meta_data` per decidere o mostrare qualcosa; nome e consensi si leggono solo da `profiles` e dalle RPC di DB-4.
- **Intestazioni (CA-S9):** tutte le pagine `/accesso/*` di questo requisito con `Cache-Control: no-store`; i marchi di Apple e Google sono file dell'app (nessuna richiesta a terzi); i link in una scheda nuova hanno `rel="noopener noreferrer"`.

## 11. Criteri di accettazione

Utenti: ogni test crea e cancella il proprio utente (LEZIONI); «Marco» = account confermato con Nest e consensi dati; Supabase intercettato dove scritto. Telefono = 390 × 844, computer = 1280 × 800.

**Accesso**

- CA-1: Dato un visitatore senza sessione al telefono, quando apre `/accesso`, allora un solo `h1` è «La casa, in un posto solo.» e nell'ordine del DOM ci sono: campo «La tua mail», campo «Password», «Password dimenticata?», «Entra», «oppure», «Continua con Apple», «Continua con Google», link «Crea un account» (`/accesso/crea-account`), link «Apri il link che ti hanno mandato» (`/invito`), link «Termini d'uso» (`/termini`) e «Informativa sulla privacy» (`/privacy`).
- CA-2: Dato un visitatore al computer, quando apre `/accesso`, allora l'`h1` è «Entra», la frase «La casa, in un posto solo.» è dentro un elemento `aria-hidden`, c'è il link «Creane uno» (`/accesso/crea-account`), c'è una riga con il link «Informativa sulla privacy» (`/privacy`) e il link «Termini d'uso» (`/termini`) che nell'ordine del DOM viene dopo «Continua con Google» e prima della fine del modulo (legale B1), non ci sono «Apri il link che ti hanno mandato» né la casella «Questo telefono non è solo mio», e il fuoco è nel campo della mail.
- CA-3: Dato Marco con la sessione, quando apre `/accesso`, `/accesso/crea-account` o `/accesso/password-dimenticata`, allora arriva a `/oggi`.
- CA-4: Dato Marco senza sessione, quando scrive mail e password giuste e preme Invio, allora arriva a `/oggi`, e nessuna richiesta verso il dominio dell'app (registro di rete) contiene la mail o la password, né nell'URL né nel corpo.
- CA-5: Dato un visitatore, quando prova a entrare con la password sbagliata di Marco e poi con una mail senza account, allora le due volte compare lo stesso avviso «Mail o password non corrispondono. Riprova, oppure scegli una password nuova.», il campo password è vuoto e ha il fuoco, e nessuno dei due campi ha `aria-invalid="true"`.
- CA-6: Dati i campi vuoti, quando si preme «Entra», allora sotto la mail compare «Scrivi la tua mail per entrare.», il fuoco è nella mail e non parte nessuna richiesta a Supabase.
- CA-7: Data la mail «marco@esempio» e una password, quando si preme «Entra», allora compare «Controlla la mail: dovrebbe essere come nome@esempio.it.» e non parte nessuna richiesta.
- CA-8: Dato l'endpoint del token di Supabase che risponde 500, quando si preme «Entra», allora compare «Non siamo riusciti a farti entrare. Controlla la connessione e riprova.» con «Riprova», e la mail resta scritta.
- CA-9: Dato un account con mail non confermata, quando si entra con la sua password giusta, allora compaiono l'`h1` «Conferma la tua mail», la mail nel testo e «Manda di nuovo la mail» attivo.
- CA-10: Data una password scritta, quando si tocca l'occhio, allora il campo diventa `type="text"` e il nome accessibile diventa «Nascondi la password»; dopo l'invio il campo torna `type="password"`.
- CA-11: Data la mail scritta in `/accesso`, quando si tocca «Password dimenticata?», allora `/accesso/password-dimenticata` si apre con quella mail nel campo, l'URL non la contiene e dopo un ricaricamento il campo è vuoto.
- CA-12: Dato `/accesso` con la richiesta al fornitore intercettata, quando si tocca «Continua con Google», allora il pulsante mostra «Accesso con Google in corso» e «Continua con Apple» ed «Entra» sono disattivati.
- CA-13: Dato `/accesso?errore=google`, quando la pagina si apre, allora prima dei campi c'è l'avviso «Accesso con Google non riuscito. Controlla la connessione e riprova.» con il fuoco; con `&annullato=1` il testo è «Accesso con Google annullato. Riprova o scegli un altro modo per entrare.»
- CA-14: Dato un telefono senza la chiave `fn-accesso-entrata`, quando si apre `/accesso`, allora la chiave vale `"1"` dopo l'apertura; alla seconda apertura (e sempre con `prefers-reduced-motion: reduce`) il campo della mail è visibile e cliccabile entro 300 ms.
- CA-15: Dato il telefono nel browser o nell'app installata (`display-mode: standalone`), quando si apre `/accesso`, allora c'è la casella «Questo telefono non è solo mio», non spuntata, con la descrizione «Non resti dentro a lungo: ti chiediamo di nuovo la password più spesso.» (S10). Nell'app installata, entrando con la casella accesa, si scrive `fn-telefono-condiviso=1` senza scadenza (decisione del 29/12, #1192).
- CA-16: Dato Marco che entra con la casella accesa, quando l'accesso riesce, allora i cookie della sessione e `fn-telefono-condiviso=1` non hanno scadenza (cookie di sessione) e `canKeepLocalCopy()` è falsa; con la casella spenta, allora `fn-telefono-condiviso` non c'è e i cookie della sessione hanno una scadenza.
- CA-17: Data una ricerca recente e un'istantanea di Oggi salvate, quando si apre `/accesso`, allora non ci sono più, e `fn-accesso-entrata` resta.

**Crea il tuo account**

- CA-18: Dato un visitatore al telefono, quando apre `/accesso/crea-account`, allora vede l'`h1` «Crea il tuo account», i campi «Il tuo nome», «La tua mail», «Password», il testo «Almeno 8 caratteri», le tre caselle non spuntate con i loro testi, i link «Informativa» (`/privacy`) e «Termini» (`/termini`) con `target="_blank"`, e «Crea account» disattivato.
- CA-19: Dato il modulo, quando si spuntano solo la prima e la terza casella, allora «Crea account» resta disattivato; spuntate la prima e la seconda, allora è attivo.
- CA-20: Dato il modulo compilato con «Marco», una mail nuova, «casa2026!», le due necessarie spuntate e la terza no, quando si preme «Crea account» (Supabase intercettato), allora la richiesta di registrazione ha `data.name = "Marco"` e `data.consents` con `adult: true`, `product_news: false` e gli id di `get_legal_versions()` (o `null` se non ce ne sono), e compare «Conferma la tua mail» con «Ti abbiamo scritto a» e la mail.
- CA-21: Dato un account creato da CA-20 e confermato (Supabase locale), quando si leggono i suoi dati, allora `profiles.display_name` è «Marco» e `get_my_consents()` dà `terms_and_privacy` e `adult` accettati e `product_news_email` falso, con `required_ok` vero.
- CA-22: Dato il nome fatto solo di spazi, quando si preme «Crea account», allora sotto il nome compare «Scrivi il tuo nome.», il fuoco è nel nome e non parte nessuna richiesta; il campo non accetta più di 100 caratteri.
- CA-23: Data la password «casa123» (7 caratteri), quando si preme «Crea account», allora sotto la password compare «Troppo corta: servono almeno 8 caratteri.», il campo ha `aria-invalid="true"` e non parte nessuna richiesta.
- CA-24: Data la mail di Marco, già registrata, quando si crea l'account, allora compare la stessa vista «Conferma la tua mail» di CA-20, con lo stesso testo.
- CA-25: Dato l'endpoint di registrazione che risponde 500, quando si preme «Crea account», allora compare «Non siamo riusciti a creare l'account. Controlla la connessione e riprova.» e nome, mail, password e spunte restano.
- CA-26: Data la vista «Conferma la tua mail», quando si ricarica la pagina, allora si vede il modulo vuoto e la mail non è nell'URL, in `localStorage` né in `sessionStorage`.

**Conferma la tua mail**

- CA-27: Data la vista appena aperta (orologio fermo), quando passano 39 secondi, allora «Manda di nuovo la mail» è disattivato e la nota dice «Puoi chiederla tra 1 secondo»; a 40 secondi è attivo e la nota non c'è.
- CA-28: Dato «Manda di nuovo la mail» attivo, quando lo si tocca (risposta 200, e in un secondo test 429), allora parte una richiesta di reinvio, compare «Mail rimandata: usa quella più recente.» e il pulsante torna disattivato con «Puoi chiederla tra 40 secondi».
- CA-29: Data la vista, quando si tocca «Cambia indirizzo», allora torna il modulo con nome e mail scritti, password vuota, le spunte come prima e il fuoco nella mail.
- CA-30: Data la vista nel browser, allora non c'è il pulsante «Apri la posta», e la freccia «Indietro» porta a `/accesso`.
- CA-31: Dato un account appena creato senza Nest e senza invito, quando si apre il link della mail di conferma e si toccano «Conferma l'indirizzo» e poi «Continua», allora si arriva a `/onboarding`.

**Password dimenticata**

- CA-32: Dato un visitatore al computer, quando apre `/accesso/password-dimenticata`, allora l'`h1` è «Hai dimenticato la password?», la scena dice «Succede.» (`aria-hidden`), c'è il link «Torna all'accesso» sotto «Mandami il link» e il fuoco è nel campo.
- CA-33: Data la mail di Marco, quando si preme «Mandami il link», allora compaiono l'`h1` «Guarda la posta», il testo «Se c'è un account con» seguito dalla mail, «Manda di nuovo la mail» disattivato per 40 secondi e «Torna all'accesso» verso `/accesso`.
- CA-34: Data una mail senza account, e in un secondo test una risposta 429, quando si preme «Mandami il link», allora la vista e i testi sono identici a CA-33.
- CA-35: Dato il campo vuoto, quando si preme «Mandami il link», allora compare «Scrivi la tua mail per ricevere il link.» e non parte nessuna richiesta; dato l'endpoint che risponde 500, allora compare «Non siamo riusciti a mandare il link. Controlla la connessione e riprova.»

**Nuova password**

- CA-36: Dato un visitatore senza sessione di recupero, quando apre `/accesso/nuova-password`, allora arriva a `/accesso/link-scaduto?tipo=password`.
- CA-37: Data la sessione di recupero di Marco al telefono, quando apre la pagina, allora vede la X «Chiudi», l'`h1` «Scegli una nuova password», «Vale da subito, su tutti i tuoi dispositivi.», il campo «Nuova password» con il fuoco, «Almeno 8 caratteri» e «Salva la password».
- CA-38: Data la password «casa12» (6 caratteri), quando si preme «Salva la password», allora compare «Troppo corta: servono almeno 8 caratteri.», il campo ha `aria-invalid="true"` e il fuoco, e non parte nessuna richiesta.
- CA-39: Data una password nuova valida, quando si preme «Salva la password», allora si arriva a `/oggi` con il messaggio «Nuova password salvata. Sei dentro come» seguito dalla mail di Marco (S12), che sparisce dopo 4 secondi; poi l'accesso con la vecchia password dà l'avviso di CA-5 e con la nuova riesce.
- CA-40: Data la stessa password di prima, quando si salva, allora compare «È la password che usavi già: scegline una diversa.»; dato l'endpoint che risponde 500, allora compare «Non siamo riusciti a salvare la password. Controlla la connessione e riprova.»
- CA-41: Data la sessione di recupero, quando si tocca la X, allora non c'è più la sessione e si è su `/accesso`.

**Consensi mancanti**

- CA-42: Dato un account confermato senza consensi, quando entra con mail e password, allora arriva a `/accesso/consensi` con le tre caselle non spuntate e «Continua» disattivato finché le prime due non sono spuntate.
- CA-42b: Dato un account senza consensi su `/accesso/consensi`, allora la prima casella contiene i link «Informativa» (`/privacy`) e «Termini» (`/termini`) con `target="_blank"`, e le tre caselle hanno gli stessi testi e note di `/accesso/crea-account` (legale B2).
- CA-43: Dato lo stesso account con le due necessarie e la terza spuntate, quando tocca «Continua», allora `get_my_consents()` dà `required_ok` vero e `product_news_email` vero, e arriva a `/onboarding` (o a `/oggi` se ha un Nest).
- CA-44: Dato un account senza consensi che arriva con `next=/invito/colore`, quando dà i consensi, allora arriva a `/invito/colore`.
- CA-45: Dato `accept_required_consents` che risponde 500, quando si tocca «Continua», allora compare un avviso d'errore con «Riprova» e si resta su `/accesso/consensi`.
- CA-46: Dato Marco con `required_ok` vero, quando entra, allora non passa da `/accesso/consensi`.

**Isolamento e privacy**

- CA-47: Dato l'adulto del nucleo B senza consensi e Marco del nucleo A con tutti e tre i consensi accesi, quando l'adulto di B apre `/accesso/consensi`, allora le sue caselle sono tutte spente e nessuna risposta di rete contiene id, mail o scelte di Marco.
- CA-48: Dato Marco che entra dopo aver usato «Password dimenticata?» sullo stesso browser, quando poi esce e un altro adulto apre `/accesso/password-dimenticata`, allora il campo è vuoto.
- CA-49: Dati tutti i percorsi di CA-4, CA-20, CA-33 e CA-39, quando si registrano URL, console e `localStorage`, allora non contengono mail, nome o password.

**Sicurezza** (revisione di sicurezza e decisioni del coordinatore del 20/12; tutti bloccanti per la PR di A20)

- CA-S1 `next` sicuro a ogni passaggio: ogni `next` (in `/accesso`, in `/accesso/consensi`, dopo «Continua», dopo l'accesso dal browser) passa da `safeNextPath` sul server prima di ogni redirect o navigazione, mai preso dallo stato della pagina senza ricontrollo. L'indirizzo `/accesso/consensi?next=…` lo costruisce solo `resolveDestination`: `safeNextPath` non accetta `/accesso/consensi` come `next` arrivato da fuori. Test: dominio esterno, `//`, `/\`, forme codificate, `javascript:`, `/invito/<codice>` e un `next` verso `/accesso/consensi` → destinazione predefinita.
- CA-S2 Indirizzi di ritorno: `emailRedirectTo` e il ritorno di `resetPasswordForEmail` sono l'origine dell'app più un percorso fisso, mai un valore preso da parametri. In produzione l'elenco degli indirizzi di ritorno consentiti di Supabase contiene solo indirizzi esatti dell'app (verifica dell'infrastruttura).
- CA-S3 Nessuno scopre chi è iscritto, anche col limite: «Crea account» con mail nuova, già registrata, non confermata o limitata (429) mostra la stessa vista e lo stesso testo; lo stesso per «Manda di nuovo la mail» e «Password dimenticata»; anche l'endpoint di A23 §4.3 risponde uguale per ogni mail.
- CA-S4 Limiti veri sul server: l'attesa di 40 s è solo interfaccia; restano il tetto orario di mail del progetto e il limite di tentativi di accesso di Supabase Auth (da verificare in produzione). L'endpoint di A23 accetta solo `POST` dalla stessa origine, con lunghezza massima della mail, e non manda mail.
- CA-S5 Dato Marco con una sessione aperta in un secondo contesto, quando salva una nuova password, allora quella sessione non è più valida e il cookie di recupero non c'è più.
- CA-S6 Con `fn-telefono-condiviso=1` i cookie della sessione restano senza scadenza in ogni punto che li scrive (client del browser, client del server, rinnovo nel proxy, ritorno di Apple e Google, conferma della mail e recupero, compreso il cookie del verificatore), anche dopo un rinnovo forzato dal server e dal browser; il cookie conta solo col valore esatto `1`; sul telefono condiviso anche gli altri cookie del percorso (mail ricordata di A23, recupero) sono senza scadenza.
- CA-S7 Uscita unica completa: l'uscita (anche la X di «Nuova password» e «Esci» dei consensi) è solo `POST` dalla stessa origine e toglie sessione, `fn-telefono-condiviso`, mail ricordata di A23, cookie di recupero e cookie dell'invito. Dopo «Esci», un secondo adulto sullo stesso browser non eredita niente del primo (destinazione, mail, invito). La parte che riguarda il codice di oggi va in una issue a parte (decisione del coordinatore).
- CA-S8 `/accesso/consensi`: solo con sessione (senza → `/accesso`); mostra e scrive solo i consensi dell'account corrente con le RPC di DB-4; `Cache-Control: no-store`; nessun id o scelta nell'URL.
- CA-S9 Intestazioni: tutte le pagine `/accesso/*` di questo requisito hanno `Cache-Control: no-store`; `/accesso/nuova-password` ha `Referrer-Policy` `no-referrer` o `same-origin`; nessuna richiesta a terzi dalle pagine di accesso (marchi di Apple e Google serviti dall'app); i link in scheda nuova hanno `rel="noopener noreferrer"`.
- CA-S13 Dati due `signUp` con lo stesso indirizzo non confermato e nome, consensi e password diversi (Supabase locale), quando l'indirizzo si conferma, allora nell'account valgono solo i dati originali o quelli confermati dal titolare (CA-S14b); il test della prova resta come test permanente di A20 e il risultato si scrive nella PR.
- CA-S14b Dato un account creato con mail e password, quando si apre il link di conferma, allora prima di entrare si sceglie (o conferma) la password, ogni altra sessione dell'account si chiude, e nome e consensi si rivedono in `/accesso/consensi` prima della prima entrata. La stessa verifica con Apple e Google si fa in anteprima prima del lancio (in CI i fornitori sono spenti).
- CA-S15 Nessun codice dell'app legge `user_metadata` o `raw_user_meta_data` per decidere o mostrare qualcosa; nome e consensi si leggono solo da `profiles` e dalle RPC di DB-4; i trigger che leggono i metadati restano solo all'inserimento.

**Comuni**

- CA-i18n: tutti i testi dell'area sono in `src/lib/i18n/messages/it.ts`, nessun testo scritto nei componenti.
- CA-50: Dato ciascuna pagina di questo requisito al telefono e al computer, in tema chiaro e scuro, quando si esegue axe, allora non ci sono violazioni serious o critical e c'è un solo `h1`.

## 12. Dati e dipendenze

**Letti e scritti (nomi reali):**

- `auth.users` tramite Supabase Auth (`signUp`, `signInWithPassword`, `signInWithOAuth`, `resend`, `resetPasswordForEmail`, `updateUser`); `raw_user_meta_data.name` e `.consents`.
- `profiles.display_name` (scritto dal trigger `handle_new_user`, 1–100 caratteri).
- `public.get_legal_versions()` (lettura, anche `anon`), `public.get_my_consents()`, `public.accept_required_consents(p_terms_version_id, p_privacy_version_id, p_adult)`, `public.set_consent(p_kind, p_granted, p_source)`; trigger `private.record_signup_consents` (DB-4, già su `main`).
- `current_household_id()` (destinazione).

**Richieste db:** nessuna migrazione. Serve però che **seed e fixture dei test diano i consensi** agli utenti di prova (`scripts/seed-test-users.ts`, `supabase/seed.sql`, `tests/fixtures/auth.ts`): altrimenti, con §9, ogni accesso dei test finisce in `/accesso/consensi`. Va fatto prima o insieme ad A20 (chi lo fa lo decide il coordinatore; il seed SQL è dell'architetto dati).

**Richieste condivise:**

- **C1 Scena a due metà** (`src/components/ui/`): componente unico con prop `title` e `lead`, metà destra come `children`; tema (fondo di marca fisso), `aria-hidden`, regole di larghezza 900/1280 e altezza 600. Lo usano A20, A22 (#555, «Marco ti aspetta in Casa Bianchi.»), A23 (#556, «Succede.»), A21 (#554).
- **C2 Telefono condiviso** (`src/lib/supabase/`, `src/lib/auth/`): cookie della sessione senza scadenza quando c'è `fn-telefono-condiviso`, anche ai rinnovi lato server e browser; `isSharedDevice()` letta da `canKeepLocalCopy()` (#534 §9.2); la funzione unica di uscita toglie il cookie.
- **C3 Destinazione** (`src/lib/auth/destination.ts`): controllo `required_ok` → `/accesso/consensi` col `next` (§9); `safeNextPath` deve accettare `/accesso/consensi`.
- **C4 Casella tonda con titolo, nota e link** (Componenti 2.0), se non esiste già; separatore «oppure» (se A22 non l'ha già fatto).
- **C5 Funzione `openMailApp()`** in `src/lib/` (sul web dice «non disponibile», nel guscio apre l'app di posta): solo se si vuole «Apri la posta» nel guscio; altrimenti niente.
- **C6 Testi** in `src/lib/i18n/messages/it.ts` (chiavi `accesso.*`).
- **C7 Dati locali:** la funzione che li cancella all'apertura di `/accesso` tiene `fn-accesso-entrata` e cancella `fn-accesso-mail`.

**Altre dipendenze:** A23 #556 §4.3 (endpoint che ricorda la mail per il link scaduto); B4 #563 (mail di conferma: vedi domanda 6); configurazione di Supabase in produzione: «Manda di nuovo» ogni 40 s richiede che il limite di frequenza per utente sia al massimo 40 s (agente infrastruttura); durata dei link: Supabase ha una sola durata per tutti i link della mail, mentre le mail dicono 30 minuti (password) e 24 ore (conferma) — da decidere con B4 e A23, nessun testo di A20 dipende da questo.

**Test da aggiornare** (LEZIONI «Pagina ridisegnata»): `tests/e2e/accesso-*.spec.ts`, `login.spec.ts`, `campo-password.spec.ts`, `conferma-link.spec.ts`, `auth-confirm.spec.ts`, `tests/a11y/accesso-password.spec.ts`, `login.spec.ts`, `pezzi-accesso-461.spec.ts`, `conferma-*.spec.ts`, `tests/visual/login.spec.ts`, `accesso-password.spec.ts`, `pezzi-accesso-461.spec.ts`, `conferma-*.spec.ts` e le fixture `accesso-*`, `visual-login*`. Cercare anche «Registrati», «Controlla la posta», «Ti abbiamo scritto».

## 13. Risposte per A22 e A23

- **Metà sinistra con la frase come prop:** sì, richiesta C1 (`title`, `lead`). A20 la usa con tre frasi (§3).
- **Riga legale per chi entra con Apple o Google:** i consensi veri si danno in `/accesso/consensi` (§8) alla prima entrata, da qualunque pagina si parta (anche dall'invito, col `next`). La riga legale è solo informativa e ha il testo neutro di §4.1 (legale N1); A22 la tiene sul telefono e, come l'accesso, anche al computer sotto Apple e Google (legale B1).
- **Conferma da un altro apparecchio (A22 domanda 9):** il link della mail usa `token_hash` e funziona su un altro apparecchio, ma lì il cookie dell'invito non c'è e si finisce in `/onboarding`. A20 non lo risolve (non disegnato); resta com'è.

## 14. Domande aperte (nessuna bloccante)

1. **Consensi per chi entra con Apple o Google** (e per gli account di prima): la pagina non è disegnata. Default: `/accesso/consensi` (§8) con le tre caselle di «Crea account», forma dal designer. Senza, nessuno di loro dichiara di avere 18 anni.
2. **Testo dell'errore di accesso:** il telefono (Passo 5) dice «La mail o la password non sono giuste. Riprova, oppure scegli una nuova password.» con i campi rossi; il computer (Passo 12) «Mail o password non corrispondono. Riprova, oppure scegli una password nuova.» senza campi rossi. Default: vale il Passo 12 per tutte e due le forme, un testo solo.
3. **«Questo telefono non è solo mio» al computer:** disegnata solo sul telefono. Default: solo sotto 900 px. Alternativa: anche al computer con un testo diverso («Questo computer non è solo mio»). **Decisione del coordinatore:** solo sotto 900 px.
4. **«Apri la posta» nel browser:** il web non sa aprire la casella di posta. Default: nel browser il pulsante non c'è (regola «la funzione non si vede a metà»); nel guscio con C5.
5. **«Apri il link che ti hanno mandato»** è disegnato come un link ma non dice dove porta. Default: `/invito`, che mostra l'invito se il link è già stato aperto su questo browser, altrimenti la pagina di A22/A23 per chi non ha un invito.
6. **Codice nella mail di conferma** (mn1-05: «Oppure scrivi questo codice nell'app»): «Conferma la tua mail» non ha un campo per il codice. Default: A20 non lo aggiunge; B4 #563 non mette il codice finché una pagina non lo accetta.
7. **Chi crea l'account con una mail già registrata** vede «Ti abbiamo scritto» ma non riceve niente. Oggi c'è una riga «Hai già un account con questa mail? Allora non ti arriva niente»; il disegno nuovo no. Default: si segue il disegno.
8. **Pagine col pulsante del link e «Mail confermata»:** non sono nel disegno nuovo. Default: restano (servono contro i programmi di posta che aprono i link), con la forma nuova; testi invariati.
9. **Nuova password:** la X non dice dove porta e il disegno toglie «Per l'account {mail}». Default: la X fa uscire e porta all'accesso; l'indirizzo non si mostra nella pagina. **Decisione (S12):** l'indirizzo si mostra nel messaggio di riuscita (§7).
10. **«Crea il tuo account» al computer** non ha né freccia né link per tornare. Default: «Torna all'accesso» sotto il pulsante, come nelle pagine della password.
11. **Link a Informativa e Termini** da «Crea account»: in una scheda nuova, così il modulo non si perde. Default: sì.
12. **Consensi chiesti solo all'entrata** (non a ogni pagina): chi ha già una sessione aperta li darà alla prossima entrata. Default: sì; A19 #552 potrà chiederli anche dentro l'app.
13. **Attesa di «Manda di nuovo»:** 40 secondi (tavole e nota del telefono); la nota del computer dice «un minuto». Default: 40 secondi ovunque.
