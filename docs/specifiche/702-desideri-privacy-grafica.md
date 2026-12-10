# #702 · Lista desideri pubblica: rimando all'informativa privacy · specifica grafica

Designer, 10/12/2026. Riguarda `/desideri/[codice]` com'è oggi su `main` (mockup `docs/mockup/23-lista-desideri-pubblica.html`, codice `src/components/desideri/`). Il mockup e le tavole di Fable (`docs/design/*/web-da-telefono-e-senza-account-p12-16/p17-01-*`) non disegnano né il rimando né la riga sulla conservazione del nome: qui si definiscono solo queste due parti. **Nessun token nuovo, nessuna classe nuova, nessun componente condiviso nuovo:** si riusano `.t-nota`, `.t-secondario`, `.legale__link` (`riferimento/componenti.md`, riga di `.legale__link`, #11) e la prop `help` di `TextField`.

## 1. Il rimando a `/privacy` sulla pagina

### Modello

È la frase legale su fondo chiaro che c'è già nell'accesso da computer: `p.t-nota.t-secondario` con dentro un `a.legale__link` (`LegalLine` in `src/components/accesso/parts.tsx`). Qui c'è solo il link alla privacy: chi apre la lista non accetta nessun termine, quindi niente «Continuando accetti» e niente link ai Termini.

```tsx
<p className="t-nota t-secondario">
  Per sapere come usiamo i dati, leggi l&apos;
  <Link className="legale__link" href="/privacy">
    Informativa sulla privacy
  </Link>
  .
</p>
```

- Testo esatto: «Per sapere come usiamo i dati, leggi l'Informativa sulla privacy.» con il link solo su «Informativa sulla privacy» (maiuscola come in `LegalLine`: è il titolo della pagina `/privacy`).
- `next/link`, stessa scheda, nessun `target`. Il `referrer: "no-referrer"` della pagina resta: `/privacy` non riceve il codice della lista.
- Un solo elemento per pagina, fuori dalle due disposizioni `pubblica-solo-mobile` / `pubblica-solo-desktop` (niente doppioni, niente `id` doppi). Conviene un componente della pagina, per esempio `src/components/desideri/PrivacyLine.tsx`, usato dai quattro punti qui sotto.

### Posizione: ultimo figlio di `main`, in ogni stato

`main` è `.pagina` (sotto 1024 px) o `.pagina-desktop` (da 1024 px): una griglia a una colonna con `gap: var(--space-6)`. La riga è **l'ultimo figlio di `main`**, quindi sta 24 px (`--space-6`) sotto l'ultimo blocco senza regole nuove, allineata a sinistra con il contenuto.

| Stato                               | File                                               | Che cosa c'è sopra la riga                                                              |
| ----------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Caricamento (apertura della pagina) | `src/app/(pubblico)/desideri/[codice]/loading.tsx` | `PublicSkeleton`. La riga è testo vero, **fuori** dal `SkeletonGroup` (non `aria-busy`) |
| Caricamento (lettura nel browser)   | `PublicWishlistPage`, `status: "loading"`          | `PublicSkeleton`, come sopra                                                            |
| Normale, con idee                   | `PublicWishlistPage`, `status: "active"`           | mobile: la riga «Lista creata con…» (`.marchio`); desktop: il blocco `.colonne`         |
| Vuoto («Ancora nessuna idea»)       | come sopra                                         | mobile: `.marchio`; desktop: il blocco `.colonne` con lo stato vuoto                    |
| Senza connessione (avviso in testa) | come sopra                                         | invariato: l'avviso sta in testa, la riga resta in fondo                                |
| Foglio «Lo regalo io» aperto        | come sopra                                         | la riga è dietro il velo, inerte come il resto della pagina (vedi §2 per il foglio)     |
| Errore di pagina                    | `PublicWishlistPage`, `status: "error"`            | `PageError` con «Riprova»                                                               |
| Lista non più attiva                | `PublicWishlistPage`, `status: "inactive"`         | `PageError` «Questa lista non è più attiva» con «Chiudi»                                |
| Codice non valido                   | `src/app/(pubblico)/desideri/not-found.tsx`        | `PageError` «Questa pagina non c'è»                                                     |

Il testo è lo stesso in tutti gli stati: non cita né il nome né la lista, quindi va bene anche dove la lista non si vede.

### 390 px (fino a 1023 px)

- Normale e vuoto: in fondo alla pagina, sotto «Lista creata con FamilyNest», a 24 px. Si legge come il piede della pagina: marchio e poi privacy, tutti e due `.t-nota.t-secondario`. Sotto resta il padding di `.cornice-pubblica > .pagina` (`--space-6` + area sicura): la riga non tocca la barra del browser.
- Errore, non più attiva, codice non valido: sotto il blocco di `PageError` (che oggi è allineato a sinistra, `components.css` «Errore di pagina: icona nuda… tutto a sinistra»), a 24 px.
- Caricamento: sotto le tre righe scheletro.
- Da 768 a 1023 px la colonna è larga al massimo `--grid-colonna-stretta`: la riga la segue.

### 1280 px (da 1024 px)

- Normale e vuoto: sotto tutto il blocco a due colonne (`.colonne.colonne--menu`), a 24 px, allineata al bordo sinistro del contenuto (stesso bordo del titolo). **Non** dentro la colonna di sinistra accanto al marchio: lì finirebbe a metà altezza della pagina, sopra le schede, e non sarebbe il piede.
- Errore, non più attiva, codice non valido: `main` è `.pagina-desktop--centrata`; la riga sta sotto `PageError` nella stessa colonna stretta, allineata a sinistra come il titolo.
- Caricamento: sotto lo scheletro a due colonne.
- La riga non ha larghezza massima propria: è corta e sta su una riga sola a 1280 px.

### Tema scuro

Nessuna regola in più: `--color-inchiostro-2` su `--color-carta` vale il token di ciascun tema, il link eredita il colore (`color: inherit`).

## 2. La riga vicino al nome nel foglio «Lo regalo io»

### Dove

Nel campo «Come ti chiami?» di `GiveSheet` c'è già il testo d'aiuto (`help`, `p.campo__aiuto`, 13/18 `--color-inchiostro-2`) «Lo vedranno solo i genitori. {figlio} no.». La riga nuova **sostituisce quel testo**, nello stesso posto e con lo stesso componente: niente paragrafo in più, niente icona. Il campo la collega già con `aria-describedby`, quindi il lettore di schermo la legge entrando nel campo.

Testo esatto (`help`):

> «Lo vedono solo i genitori di {figlio}, {figlio} no. Lo cancelliamo 30 giorni dopo il compleanno.»

Esempio: «Lo vedono solo i genitori di Sofia, Sofia no. Lo cancelliamo 30 giorni dopo il compleanno.»

- «I genitori» resta la parola del mockup e del resto della pagina (toast «I genitori lo sapranno, {figlio} no.», errore del nome «Scrivi il tuo nome, così i genitori sanno chi lo regala.»): stessa parola per la stessa cosa. Vedi la domanda in §5.
- «30 giorni dopo il compleanno» viene dalla pulizia quotidiana già nel database (migrazione `20261105101659_schedule_wishlist_cleanup.sql`, #259: la prenotazione con il nome si cancella dal giorno X+31 dell'occasione X). La pagina oggi crea link solo per il compleanno.
- Con l'errore del nome visibile, l'aiuto resta sopra l'errore come oggi (`FieldShell` li mostra tutti e due).

### Il link alla privacy dentro il foglio

Il foglio è modale: il piede della pagina dietro il velo non si raggiunge. Sotto il campo, prima dell'eventuale `Alert`, nel `form.modulo-foglio`:

```tsx
<p className="t-nota t-secondario">
  <a className="legale__link" href="/privacy" target="_blank" rel="noopener">
    Informativa sulla privacy
    <VisuallyHidden>, si apre in una nuova scheda</VisuallyHidden>
  </a>
</p>
```

- Testo visibile: «Informativa sulla privacy». Nome accessibile: «Informativa sulla privacy, si apre in una nuova scheda» (comincia con il testo visibile: niente `label-content-name-mismatch`). Stesso schema del titolo che porta al negozio (`Title` in `PublicWishlistPage.tsx`).
- **Nuova scheda di proposito:** nella stessa scheda si perderebbero il foglio e il nome già scritto. `rel="noopener"`; il referrer resta vuoto per la meta della pagina.
- Distanza dal campo: `.modulo-foglio` è `display: contents`, quindi vale il `gap: var(--space-4)` di `.foglio__contenuto` (16 px), nessuna regola nuova.
- Durante il salvataggio (`locked`) il link resta attivo: non cambia niente nel foglio.

### 390 px e 1280 px

- 390 px: foglio dal basso (`Sheet`), larghezza piena; testo d'aiuto su due o tre righe, link su una riga. Il bottone «Lo regalo io» resta nel piede fisso del foglio, sotto.
- 1280 px: modale centrata (da 1024 px, `useIsDesktop`); stesso contenuto, stesso ordine. Nessuna differenza oltre al contenitore.

## 3. Accessibilità

| Punto                        | Valore                                                                                                                                                                                                                                                                |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contrasto, chiaro            | `--color-inchiostro-2` `#55686C` su `--color-carta` / `--color-superficie` `#FFFFFF`: 5,86:1                                                                                                                                                                          |
| Contrasto, scuro             | `#A9C0BF` su `--color-carta` `#0F1819`: 9,42:1; su `--color-superficie` `#1A2729` (foglio): 8,04:1                                                                                                                                                                    |
| Link riconoscibile           | sottolineato (`.legale__link`), non solo per colore (WCAG 1.4.1)                                                                                                                                                                                                      |
| Area di tocco                | link dentro una frase o una riga di testo: eccezione «in linea» già prevista per `.legale__link`, nessun `::before`. Nel piede è l'unico controllo nel raggio di 24 px (sopra c'è testo o `--space-6` di vuoto), quindi rispetta anche lo spazio minimo di WCAG 2.5.8 |
| Fuoco                        | anello globale `:focus-visible` (`--color-fuoco`), nessuna regola nuova                                                                                                                                                                                               |
| Ordine del fuoco, pagina     | ultimo elemento della pagina: dopo l'ultimo «Lo regalo io» / titolo-link del negozio (normale), dopo «Riprova» (errore), dopo «Chiudi» (non più attiva), dopo «Torna a Oggi» (codice non valido). In caricamento è l'unico elemento con il fuoco                      |
| Ordine del fuoco, foglio     | X «Chiudi» → campo «Come ti chiami?» → «Informativa sulla privacy» → (desktop) «Annulla» → «Lo regalo io». Il fuoco iniziale resta dov'è oggi                                                                                                                         |
| Lettore di schermo           | l'aiuto del campo si legge con il campo (`aria-describedby`); la riga del piede è un normale paragrafo, nessun ruolo o landmark nuovo                                                                                                                                 |
| Testo ingrandito 200% (#313) | testo in rem dei token; la frase va a capo, nessun `nowrap`, nessun puntino                                                                                                                                                                                           |
| Movimento                    | nessuno                                                                                                                                                                                                                                                               |

## 4. Che cosa non cambia

Marchio «Lista creata con FamilyNest», testi della testa, righe e schede, toast, errori del foglio, `PublicSkeleton`, metadati `noindex` e `no-referrer`. Nessun test visivo esistente cambia nella parte alta della pagina; cambiano i riferimenti di `/desideri/[codice]` in tutti gli stati (riga in fondo) e del foglio (aiuto e link): il tester visivo li rigenera nella PR.

## 5. Domande aperte (non bloccanti per la grafica)

1. **Per l'agente legale-privacy e l'analista:** dal database il nome lo leggono tutti gli adulti con account del Nest (policy `wishlist_reservations_select`), non solo i genitori. Se nel Nest può esserci un altro adulto (per esempio una nonna con account), «i genitori» non è esatto per un'informativa. In quel caso il testo diventa «Lo vedono solo gli adulti di casa di {figlio}, {figlio} no. Lo cancelliamo 30 giorni dopo il compleanno.», e per coerenza vanno cambiati nella stessa PR anche il toast e l'errore del nome. La forma grafica non cambia.
2. Il nome resta anche in questo browser (`localStorage`, per riproporlo la volta dopo). Non lo scrivo nella riga, che resta breve: lo spiega l'informativa.
