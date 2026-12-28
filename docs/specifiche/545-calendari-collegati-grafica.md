# #545 · A12 Calendari collegati · specifica grafica

Designer, 28/12/2026. Qui c'è solo quello che le tavole non dicono: disposizione a 390 e a 1280 px, chiaro e buio, stati, pezzi nuovi, icone, testi nuovi, accessibilità. Regole, testi e dati sono nel requisito `545-calendari-collegati.md` (citato con «§») e nella issue. Il guscio segue `506-guscio-navigazione-grafica.md`, fogli e «Collega» seguono `505-fogli-conferme-data.md`. Le tavole sono a 2x: le misure qui sotto sono già divise per 2. **(designer)** = scelta mia che le tavole non fanno, modificabile da Francesco (domande in §9).

## 1. Tavole che valgono

| Parte                         | Telefono chiaro                               | Buio e computer                |
| ----------------------------- | --------------------------------------------- | ------------------------------ |
| Elenco `/calendari-collegati` | `app-fase-b/cb1-38`                           | non disegnati: §4 (buio), §2.5 |
| Errori nell'elenco            | `cb1-42`                                      | come sopra                     |
| Stato vuoto                   | `cb1-41`; avviso e «Riprova» da `sc1-14`      | come sopra                     |
| Foglio «Prima di collegare»   | `cb1-40`                                      | come sopra                     |
| Pagina dell'account           | `cb1-39` («occupata» si legge «occupato», §3) | come sopra                     |
| Riga «Collega» (forma 1)      | `scelte-p7/sc1-08`, `sc1-14`                  | F4c già nel codice             |

`sc1-09` (spunta «Collegato») non si vede in A12: dopo il ritorno dal servizio si arriva alla pagina dell'account, non si torna allo stato vuoto. Lo stato `connected` di `ConnectRow` resta del primo avvio (A21).

## 2. Disposizione

### 2.1 Elenco (telefono, fino a 899 px o alta meno di 600)

- Testata di dettaglio di F5, solo la freccia D («Indietro», verso `/nest` come oggi). Niente titolo nella testata, niente barra in basso.
- `h1` «Calendari collegati» 700 `--text-titolo-pagina-*`; sotto il testo 400 `--text-sottotitolo-*` `--color-inchiostro-2`, `--space-2` sopra (stessa testa di Impostazioni, 551 §2).
- **Avvisi in cima** (riconnessione, esito del ritorno, senza rete, salvataggio): uno sotto l'altro, `--space-3` tra loro, `--space-6` dopo il titolo. **Quando c'è almeno un avviso in cima il testo sotto il titolo non c'è, come in `cb1-42`** (designer, domanda 1): l'avviso prende il suo posto.
- **«Collegati»**: `.titolo-gruppo` (C9) con `h2` 700 `--text-titolo-sezione-*`, numero 400 `--color-inchiostro-2` e, a destra, `.btn-icona--pieno` con il +. `--space-10` sopra (dal testo o dall'ultimo avviso).
- **Righe degli account**: `List flush` e `ListRow` 2.0 con `href`, `icon` (`google` o `outlook`, §6), `title` (600), `text`, `arrow`; `tag` per «In ritardo» e «Da ricollegare» (`tagVariant="allerta"`, già di F4b). Il filo `--color-filo` sta solo tra le righe, non sopra la prima né sotto l'ultima.
- **«Come li vedono gli altri»**: `h2` 700 `--text-titolo-sezione-*`, `--space-10` sopra l'ultima riga degli account, `--space-2` sotto. Due righe ferme `ListRow` (titolo 400) con `icon` `eye` («Con il titolo») ed `eye-off` («Solo come «occupato»»), in `List flush` **senza filo** (P2, §5): `cb1-38` non ha il filo tra queste due righe.
- **Note sotto una sezione** («Ognuno collega i suoi…», «Quando un calendario è in ritardo…», «Si può fare anche dopo…»): `p` 400 `--text-piccolo-*` (14/20, come nelle tavole) `--color-inchiostro-2`, `--space-3` sopra. Con tutte e due le note (un account in ritardo e la sezione «Come li vedono gli altri»), la nota del ritardo sta subito sotto le righe degli account e l'altra sotto la sua sezione.
- In fondo: `--space-10` più l'area sicura.

### 2.2 Stato vuoto (cb1-41)

- Freccia e `h1` come sopra, **senza** il testo sotto il titolo (§2 del requisito).
- `.vuoto-nudo` (A7): icona `calendar` 32 (`--size-icona-xl`), `h2` «Nessun calendario collegato», testo 400 `--text-sottotitolo-*`. `--space-10` sopra l'icona.
- `ConnectList` con due `ConnectRow` (Google Calendar, poi Outlook), `--space-5` sotto il testo. Nota «Si può fare anche dopo…» come le note sopra.
- **Ritorno con errore nello stato vuoto** (`sc1-14`): l'avviso è quello di `ConnectList` (sopra le righe, `role="alert"`, icona `triangle-alert` come in `sc1-14` e `cb1-42`: P5), con il testo di oggi dell'esito e **senza azione**: l'azione è la pillola «Riprova» della riga. Le altre righe restano «Collega». Fanno eccezione `not_configured` (riprovare non serve): l'avviso di oggi sta in cima alla pagina e le due righe restano «Collega».
- «Riprova» manda **direttamente** al servizio (`ConnectForm`), senza riaprire «Prima di collegare» (designer, domanda 3): chi lo tocca ha appena letto il foglio. Durante l'invio la riga è `busy`.

### 2.3 Foglio del + e foglio «Prima di collegare»

- **Foglio del +** («Collega un altro calendario»): `Sheet` normale di F4c (sale dal basso, X a sinistra, titolo al centro 700 `--text-titolo-barra-*`), senza piede né azione. Corpo: `ConnectList` con le due righe `idle`. Un tocco su una riga chiude questo foglio (uscita di `--durata-rapida`) e poi apre «Prima di collegare»: mai due fogli insieme.
- **«Prima di collegare»** (`cb1-40`): `Sheet tall` con la variante **titolo grande** (P3, §5): la testata ha solo la X a sinistra; l'`h2` «Collega Outlook» sta sotto, a sinistra, 700 `--text-titolo-pagina-*`, alla stessa altezza dell'`h1` delle pagine di dettaglio (y 78 in `cb1-38` e in `cb1-40`).
  - Testo sotto 400 `--text-sottotitolo-*` `--color-inchiostro-2`, `--space-2` sopra.
  - «Prima di andare, che cosa succede»: `.titoletto-gruppo` (S1, `p`, non un titolo), `--space-6` sopra, `--space-1` sotto.
  - Quattro righe ferme in `List flush` senza filo (P2): icone `eye`, `eye-off`, `lock`, `link` (nude, 24, `--color-inchiostro`), titolo 400, riga sotto `--color-inchiostro-2`. Non sono controlli.
  - **Piede fisso** (`footer`, filo sopra, 14 sopra e 24 sotto come dalla #1028): `Button variant="primary"` a tutta larghezza con `icon="external-link"` prima del testo, «Continua su Microsoft»; sotto, a `--space-5`, la nota 400 `--text-piccolo-*` `--color-inchiostro-2`, a sinistra. Il piede non ha «Annulla»: si chiude con la X.
  - Il pulsante è il `submit` di `ConnectForm`; in attesa `loading` (rotella al posto dell'icona, testo a `--opacity-passato`, larghezza invariata) e il foglio è `locked` (X, Esc, velo e trascinamento non chiudono mentre parte la pagina del servizio).
  - Fuoco all'apertura sull'`h2` (`tabIndex={-1}`, `data-autofocus`): il foglio non ha campi e il lettore deve sentire il titolo prima del pulsante.

### 2.4 Pagina dell'account (cb1-39)

- Testata di dettaglio con la freccia verso `/calendari-collegati` (riga nuova in `app-routes.ts`, P7).
- `h1` «Google di Laura» come sopra; sotto, «laura.bianchi@esempio.it · aggiornato 3 minuti fa» 400 `--text-sottotitolo-*` `--color-inchiostro-2`, con `overflow-wrap: anywhere` (la mail lunga va a capo, mai tagliata).
- Avvisi in cima (riconnessione, senza rete) tra la riga sotto il titolo e la prima sezione, `--space-6` sopra. Qui la riga sotto il titolo **resta** (dice quale account è).
- «Quali calendari portare qui»: `h2` 700 `--text-titolo-sezione-*`, `--space-10` sopra, `--space-2` sotto. `List flush` con una `ListRow` per calendario: `icon="calendar"`, titolo 400, `text`, `trailing={<Toggle />}` (nome «Porta Lavoro»).
- **Scegliere il calendario del blocco sotto** (P4, §5): nelle righe dei calendari **accesi**, quando ce ne sono almeno due, icona e testo sono un `button` a sé (l'interruttore resta fuori), con `aria-pressed` vero sulla riga scelta. **Nessun fondo fisso sulla riga scelta** (designer, domanda 2): `cb1-39` non lo disegna e la scelta si legge nell'etichetta del blocco, «Come si vede «Lavoro»», subito sotto. Passaggio del mouse `--color-carta-2`, premuto `--color-premuto`, da bordo a bordo; anello del fuoco attorno al pulsante. Con un solo calendario acceso nessuna riga è un pulsante.
- **Blocco «Come si vede «Lavoro»»**: etichetta `.titoletto-gruppo` (S1, `p` con `id`), `--space-6` sopra l'ultima riga, `--space-2` sotto; `SegmentedControl` con `.selettore--vista` dentro `.contenitore-selettore`, a tutta larghezza, voci «Con il titolo» e «Solo «occupato»». Il gruppo ha `aria-labelledby` sull'etichetta, così il nome cambia con il calendario.
- **Errore di salvataggio** (CA-11): `Alert variant="errore"` con il testo di oggi, `--space-3` sotto il comando che non ha salvato (sotto l'elenco per un interruttore, sotto i segmenti per la visibilità), `role="alert"`; sparisce al primo salvataggio riuscito. Il comando torna com'era senza animazione.
- «Che cosa leggiamo»: `h2` come sopra, `--space-10` sopra; tre `ValueRow` senza azione (P1 di A18: etichetta 400 `--text-nota-*`, valore 400 `--text-sottotitolo-*`), filo tra le righe.
- **«Scollega l'account Google»**: `Button variant="pericolo"` (testo sottolineato rosso, area 44), a sinistra, `--space-10` sotto l'ultima riga; poi `--space-10` più l'area sicura. Apre `ConfirmDialog` di F4c con una sola azione: «Annulla» a sinistra, «Scollega» rosso pieno a destra.
- **Account senza calendari**: una `ListRow` ferma con `icon="calendar"`, «Nessun calendario in questo account» e la riga sotto; nessun blocco «Come si vede».
- **Calendario acceso che non si sincronizza** (`failing_since`): la riga sotto il titolo dice «Non si sincronizza dalle 13:10» in `.riga-lista__allerta` (`--color-allerta`, 600) al posto di «Gli altri vedono…».

### 2.5 Tablet e computer (da 900 px e alta almeno 600)

Nessuna tavola: adatto il telefono con `regole.md` e come A18 (551 §2). Valgono le tre pagine.

- **Tablet in verticale (fino a 899 px):** la pagina del telefono in una colonna di `--size-colonna-tablet` al centro; i fogli salgono dal basso larghi al massimo 640 (505 §2).
- **Computer:** barra laterale di F5 (profilo `aria-current="true"`, nessuna voce principale scelta). Barra in alto con il titolo «Calendari collegati» (`p`) su tutte e due le rotte; sulla pagina dell'account c'è anche la freccia verso `/calendari-collegati`. Nessun pulsante a destra della campanella.
- **Colonna:** il contenuto del telefono, senza testata, in una colonna `--size-colonna-media` (600) centrata nell'area, `--space-6` sotto la barra. Lo spazio in più resta ai lati.
- **Elenco:** il titolo della barra è uguale all'`h1`: si applica la regola C4 di 506 (barra `aria-hidden`, `h1` `.visivamente-nascosto`, fuoco sull'`h1`). La colonna comincia dal testo sotto il titolo (o dagli avvisi). Sulla pagina dell'account l'`h1` «Google di Laura» resta visibile.
- **Il +** di «Collegati» da computer è il + tondo a filo `.btn-icona--filo` (regola C9), con lo stesso nome.
- **Fogli → finestre:** il foglio del + e «Prima di collegare» sono `Sheet layout="finestra-media"` (480): titolo a sinistra 700 18/24 nella testata, X a destra. La variante titolo grande vale solo con la forma del telefono: nella finestra l'`h2` è quello della testata e non si ripete nel corpo. Il piede di «Prima di collegare» resta com'è (pulsante a tutta larghezza, nota sotto).
- Righe e voci tengono l'area di 44 px anche sul computer (risposta 217). Il passaggio del mouse sulle righe è quello di `ListRow` (`--color-carta-2`).

## 3. Stati

| Stato                         | Elenco                                                                                                                                                                                                                                                                                                                                                                   | Pagina dell'account                                                                                                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pieno                         | `cb1-38`                                                                                                                                                                                                                                                                                                                                                                 | `cb1-39`                                                                                                                                                                                               |
| Vuoto                         | `cb1-41` (§2.2)                                                                                                                                                                                                                                                                                                                                                          | non c'è; senza calendari: §2.4                                                                                                                                                                         |
| Caricamento                   | `loading.tsx` nuovo con la forma della pagina: freccia, `h1` e testo subito (fissi); `.skeleton` per titolo di «Collegati» (barra 40%), due righe (cerchio 24 e due barre 60% e 80%), titolo della sezione (barra 60%), due righe. Contenitore `aria-busy`, testo nascosto «Caricamento in corso». La barra laterale del vecchio `loading.tsx` (`SettingsMenu`) sparisce | `loading.tsx` della rotta: freccia; barra al posto dell'`h1` e della riga sotto (i testi sono dati); titolo «Quali calendari portare qui» subito; tre righe scheletro con una capsula 44 × 26 a destra |
| Sincronizzazione all'apertura | niente di visibile (§2 del requisito); quando arriva, testi e etichette cambiano senza animazione                                                                                                                                                                                                                                                                        | dopo l'accensione di un calendario: niente di visibile                                                                                                                                                 |
| Errore di lettura             | `PageError` 2.0 sotto l'`h1`, testi standard, «Riprova» e «Torna a Oggi»; nessuna riga                                                                                                                                                                                                                                                                                   | uguale                                                                                                                                                                                                 |
| Non trovata                   | —                                                                                                                                                                                                                                                                                                                                                                        | `SystemPage` «Pagina non trovata» (A23), senza dire se l'account esiste                                                                                                                                |
| Senza rete                    | `Alert variant="offline"` fermo in cima: «Sei offline.» + «Vedi i calendari aggiornati alle 15:40; per collegarli o cambiarli serve la connessione.» (testo di oggi, senza «Riprova»: l'avviso 2.0 riprova da solo). Inattivi (§8)                                                                                                                                       | uguale; inattivi interruttori, righe-pulsante, segmenti, «Scollega»                                                                                                                                    |
| Riconnessione                 | avviso in cima per account (`Alert variant="errore"`, `icon="triangle-alert"`, azione `.btn-link` «Collega di nuovo» sotto il testo); riga con «Da ricollegare» e «Accesso scaduto»                                                                                                                                                                                      | lo stesso avviso in cima                                                                                                                                                                               |
| In ritardo                    | etichetta «In ritardo», riga sotto di §3, nota sotto l'elenco, nessun avviso                                                                                                                                                                                                                                                                                             | nessun segno in più                                                                                                                                                                                    |
| Ritorno con errore            | avvisi di oggi in cima con il loro «Riprova» (diretto); nello stato vuoto §2.2                                                                                                                                                                                                                                                                                           | —                                                                                                                                                                                                      |
| In corso                      | «Collega di nuovo» e «Riprova» con la rotella (`Button loading`); riga `busy` nello stato vuoto                                                                                                                                                                                                                                                                          | interruttore: `ListRow saving` (`aria-busy`), secondo tocco ignorato; segmenti: la scelta nuova si vede subito; «Scollega» con la rotella nel dialogo                                                  |
| Successo                      | toast di oggi (`already_linked`, `relinked`, «Google scollegato.»); dopo lo scollegamento fuoco sull'`h1`                                                                                                                                                                                                                                                                | toast «Google collegato. Scegli quali calendari portare qui.» all'arrivo, fuoco sull'`h1`; spento → toast con «Annulla»; acceso e visibilità: nessun messaggio, il valore nuovo è la conferma          |
| Errore di salvataggio         | —                                                                                                                                                                                                                                                                                                                                                                        | §2.4                                                                                                                                                                                                   |
| Errore dello scollegamento    | —                                                                                                                                                                                                                                                                                                                                                                        | il dialogo resta aperto con l'avviso d'errore tra testo e pulsanti, fuoco sull'avviso (505 §3)                                                                                                         |

Il toast d'arrivo e quello dopo «Scollega» compaiono dopo la navigazione, con lo stesso meccanismo di oggi (cookie dell'esito o stato del router): mai sulla pagina che si lascia.

## 4. Tema scuro

Nessuna tavola al buio: valgono la tavolozza comune e le regole del tema scuro (`token.md`). Nessun colore nuovo, nessun colore scritto a mano.

- Pagina `--color-carta`, fogli e finestre `--color-superficie`, velo `--color-velo`.
- Testo e icone (anche `google` e `outlook`, che sono `currentColor`) `--color-inchiostro`; testi secondari `--color-inchiostro-2`; freccia sottile `--color-inchiostro-3` (decorativa).
- Il + pieno: `--color-azione` con il segno `--color-latte` (4,82:1 al buio). Pulsante «Continua su …»: `--color-pieno` con `--color-latte`.
- Pillola «Collega» a filo, bordo e testo `--color-inchiostro` (al buio chiari sul fondo scuro, 505 §4).
- Interruttore acceso `--color-pieno` (#1F7D8A al buio, 3,74:1 sul fondo); mai l'unico segno: c'è anche la riga sotto («Non portato»).
- Etichette «In ritardo» e «Da ricollegare»: `--color-allerta` su `--color-allerta-fondo`; avvisi d'errore e senza rete con lo stesso fondo e il testo `--color-inchiostro`.
- Segmenti: binario `--color-premuto`, voce scelta `--color-superficie` con `--shadow-controllo`, testo scelto `--color-inchiostro`, non scelto `--color-inchiostro-2`.
- Toast `--color-fumetto` con `--color-latte`.

## 5. Pezzi nuovi (PR `shared/calendari-collegati`, regola del 21/12)

Definiti nella skill (`componenti.md`, «Pezzi nuovi dei Calendari collegati (A12 #545)»). Solo token esistenti, nessun token nuovo.

| Pezzo  | Cosa                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P1** | Icone `google` e `outlook` in `icon-paths.ts` (solo aggiunta), disegni in §6. Nuovo nome in `IconName`. Sostituiscono `.logo-marchio` nelle pagine 2.0 di A12; `.logo-marchio` resta per chi lo usa ancora.                                                                                                                                                                                                                                                                         |
| **P2** | `List flush lines={false}` → `.lista--flush.lista--senza-filo`: niente filo tra le righe; ogni riga `padding-block: var(--space-3)` (passo misurato 66 in `cb1-38` e `cb1-40`, contro 71 delle righe con il filo). Solo righe ferme. Con un titolo o una riga sotto che va a capo la riga cresce; l'icona resta in alto, allineata alla prima riga del titolo.                                                                                                                      |
| **P3** | `Sheet titleSize="pagina"` → `.foglio--titolo-grande`, solo con la forma del telefono: la testata tiene solo la X; l'`h2` va nel corpo, primo figlio, 700 `--text-titolo-pagina-*` (tracking del titolo della pagina), a sinistra, va a capo, con la distanza della pagina di dettaglio dalla testata. Il nome del dialogo resta l'`h2`. Nella finestra da computer la prop non fa niente.                                                                                          |
| **P4** | `ListRow` ferma con `trailing` e le prop nuove `selected?: boolean` e `onSelect?: () => void`: icona e testo diventano `button.riga-lista__scegli` (area: dall'inizio della riga fino al `gap` prima del controllo, alta quanto la riga), con `aria-pressed={selected}` e `aria-controls`; il controllo a destra resta fratello, mai dentro il pulsante. Nessun fondo fisso per `selected`. Mouse e premuto come le righe-pulsante; `inactive` (senza rete) come `Toggle inactive`. |
| **P5** | `ConnectList`: icona dell'avviso `triangle-alert` (`sc1-14`), testo come oggi.                                                                                                                                                                                                                                                                                                                                                                                                      |
| **P6** | `ConnectRow inactive` (senza rete): pillola `aria-disabled="true"`, `--opacity-disabilitato`, nessun mouse né premuto; il tocco sulla riga non fa niente. La riga resta raggiungibile da tastiera.                                                                                                                                                                                                                                                                                  |
| **P7** | `app-routes.ts`: `/calendari-collegati/account/<uuid>` con testata di dettaglio (ripiego `/calendari-collegati`), da computer titolo «Calendari collegati» e freccia verso `/calendari-collegati`. Titoli del browser in §7.                                                                                                                                                                                                                                                        |

## 6. Icone `google` e `outlook`

Disegnate da me sulle tavole (`cb1-38`, `cb1-41`, `sc1-08`): non sono i marchi originali (niente colori, niente forme ufficiali), sono segni lineari nello stile di Lucide 0.460.0. Stesso trattamento delle altre icone: `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width` del componente (`--border-medio`), estremità e giunzioni arrotondate. Usate a 24 (`size="l"`), decorative (`aria-hidden`): il nome del servizio sta sempre scritto accanto.

```ts
  google:
    '<path d="M18.7 5.3A9.5 9.5 0 1 0 21.45 11H12v3.5h4.9A5.5 5.5 0 1 1 15.9 8.1Z" />',
  outlook:
    '<path d="M4 7.5a2 2 0 0 1 1.75-2l12-1.5A2 2 0 0 1 20 6v12a2 2 0 0 1-2.25 2l-12-1.5A2 2 0 0 1 4 16.5Z" /> <path d="M12 4.75v14.5" /> <path d="M4 12h16" />',
```

- **google:** la «G» a contorno doppio di `cb1-41`: arco esterno di raggio 9,5, arco interno di 5,5, taglio a 45° in alto a destra, barra orizzontale da metà a destra.
- **outlook:** la finestra a quattro riquadri vista di sbieco (lato sinistro più basso del destro), angoli arrotondati di 2, una croce in mezzo.
- Il tester visivo confronta il segno con le tavole a 24 px; se una curva non torna, la correggo io qui, non lo sviluppatore.

## 7. Testi nuovi (in `messages/it.ts`)

| Dove                                                   | Testo                                                                                                                 |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Titolo del browser, elenco                             | «Calendari collegati» (con `pageTitle`, come oggi)                                                                    |
| Titolo del browser, pagina dell'account                | «Account collegato» (CA-36: niente nome, servizio, mail o calendario)                                                 |
| Numero di «Collegati»                                  | dopo la cifra, nascosto: « account» (si legge «Collegati 2 account»)                                                  |
| Riga dell'account, nome del link                       | dal contenuto: titolo, riga sotto, etichetta («Google di Laura, 2 calendari · aggiornato 3 minuti fa»)                |
| Pulsante della riga di un calendario (P4), descrizione | nascosta, collegata con `aria-describedby`: «Sotto scegli come lo vedono gli altri.»                                  |
| Caricamento                                            | testo nascosto «Caricamento in corso»                                                                                 |
| Senza rete                                             | lead «Sei offline.»; testo «Vedi i calendari aggiornati alle {ora}; per collegarli o cambiarli serve la connessione.» |
| Chiusura dei fogli                                     | «Chiudi» (c'è già)                                                                                                    |

Nessun altro testo nuovo: avvisi, toast, dialogo e righe sono quelli di §3 del requisito. «Collegati» non ha parole al posto del numero quando è 1 («Collegati 1»): il numero conta solo i miei account (scostamento da `cb1-38`, §9 punto 6).

## 8. Accessibilità

**Contrasti** (WCAG 2.1, chiaro / buio):

| Coppia                                                                  | Chiaro  | Buio    |
| ----------------------------------------------------------------------- | ------- | ------- |
| `--color-inchiostro` su `--color-carta`                                 | 15,76:1 | 15,82:1 |
| `--color-inchiostro-2` su `--color-carta`                               | 5,86:1  | 9,42:1  |
| `--color-inchiostro-2` su `--color-superficie` (fogli)                  | 5,86:1  | 8,04:1  |
| `--color-allerta` su `--color-allerta-fondo` (etichette)                | 5,78:1  | 7,58:1  |
| `--color-inchiostro` su `--color-allerta-fondo` (avvisi)                | 13,92:1 | 13,34:1 |
| `--color-allerta` su `--color-carta` («Scollega», «Non si sincronizza») | 6,54:1  | 8,99:1  |
| `--color-latte` su `--color-azione` (+ pieno)                           | 11,86:1 | 4,82:1  |
| `--color-inchiostro-2` su `--color-premuto` (segmento non scelto)       | 5,06:1  | 6,58:1  |
| interruttore acceso `--color-pieno` su `--color-carta`                  | 15,76:1 | 3,74:1  |
| anello `--color-fuoco` su `--color-carta`                               | 11,86:1 | 16,65:1 |

Eccezioni già dichiarate e non peggiorate: interruttore spento, voce scelta del selettore (`--color-superficie` su `--color-premuto`, la scelta è detta anche da `aria-pressed` e dall'ombra della voce). Nessun segno nuovo sotto 3:1.

**Ordine del fuoco.** Elenco: «Indietro», avvisi in cima (la loro azione), +, righe degli account, poi niente («Come li vedono gli altri» e le note non sono controlli). Stato vuoto: «Indietro», pillola Google, pillola Outlook. Pagina dell'account: «Indietro», avviso, per ogni calendario pulsante della riga (se c'è) e interruttore, segmenti (una fermata, frecce tra le voci), «Scollega l'account Google». Fogli: all'apertura sull'`h2` (P3) o sulla prima riga (foglio del +); dentro il foglio X, righe o pulsante; alla chiusura il fuoco torna a chi l'ha aperto (CA-17); dal foglio del + a «Prima di collegare» il fuoco, alla chiusura, torna al +.

**Aree di tocco.** + 44; righe 64 e più; pillole 36 con l'area su tutta la riga (F4c); interruttore 44 con il `::before`; pulsante della riga (P4) alto quanto la riga e largo fino all'interruttore, senza sovrapporsi alla sua area (`gap` `--space-4`); segmenti 44; «Collega di nuovo» e «Scollega» 44 con il `::before`; X 44.

**Senza rete** (CA-28): + (`IconButton` con `aria-disabled`), pillole (P6), «Continua su …», «Collega di nuovo», «Riprova», interruttori (`Toggle inactive`), pulsanti delle righe (P4), segmenti (`aria-disabled` sulle voci) e «Scollega» sono inattivi con `aria-disabled` e `--opacity-disabilitato`: restano raggiungibili da tastiera, il tocco non fa niente. Le righe degli account restano link (la pagina dell'account si apre con i dati già letti).

**Testo grande (200%).** Titoli e righe vanno a capo; l'etichetta delle righe scende sotto il testo (regola di `ListRow tag`); il + resta a destra del titolo «Collegati»; i segmenti stanno in `.contenitore-selettore` e seguono la sua regola; la mail va a capo dove serve. Niente puntini.

**Movimento.** Nessuna animazione nuova: fogli, finestra, toast, interruttore e segmenti come in F4a–F4c. Passaggio tra il foglio del + e «Prima di collegare»: uscita del primo, poi entrata del secondo. Con movimento ridotto solo dissolvenze brevi.

## 9. Scostamenti dalle tavole e domande per Francesco

Nessuna bloccante: vale la scelta scritta finché Francesco non dice altro.

1. **Testo sotto il titolo con un avviso in cima** (§2.1): lo tolgo, come `cb1-42`. In alternativa resta sempre e l'avviso va sotto.
2. **Riga scelta nella pagina dell'account** (§2.4): nessun fondo, la scelta si legge nell'etichetta «Come si vede «…»» e in `aria-pressed`. In alternativa il fondo `--color-carta-2` di `ListRow current` (sotto 3:1, come la #1020). Il problema di fondo (il tocco sulla riga non si scopre) è nella proposta `docs/agenti/proposte/calendari-collegati.md`.
3. **«Riprova» nello stato vuoto** (§2.2): va dritto al servizio, senza il foglio. In alternativa riapre «Prima di collegare».
4. **Stile dell'avviso nello stato vuoto**: l'avviso di `ConnectList` è sempre rosso, anche per `denied`, che nell'elenco pieno resta l'avviso informativo di oggi. Lo accetto per non dare a `ConnectList` una variante in più.
5. **Icone dei servizi** (§6): disegni miei sulle tavole, non i marchi. Se Francesco vuole i loghi ufficiali servono le regole d'uso di Google e Microsoft (A24).
6. **Solo i miei account in «Collegati»** (scostamento dichiarato, non una domanda): `cb1-38` mostra «Collegati 2» con «Google di Laura» e «Outlook di Marco». Vale la decisione presa nella #545 (domanda 1, commento 8146222370; #34: «gli account sono personali»): nell'elenco ci sono solo gli account di chi guarda, e il numero conta solo quelli (per Laura «Collegati 1»). Gli altri adulti compaiono solo in «Come li vedono gli altri», con i nomi dei calendari. Il tester visivo confronta la riga di Laura con `cb1-38` e non cerca quella di Marco.
