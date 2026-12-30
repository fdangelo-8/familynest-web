# F7a · App installabile sul telefono · specifica grafica (#148)

Designer, 09/12/2026. Va letta con la issue #148 (requisito, CA-1…CA-23, domande 1–9). Qui c'è solo quello che lì non c'è: icone, colori del manifest, barra di stato, aree sicure, passaggio dallo splash del sistema, misure dell'invito e della pagina «Senza rete», testi nuovi, accessibilità.

**Fonti:** `telefono/pagine-mancanti-p7/mn1-41`, `mn1-42`, `mn1-43` e `note.md`; `computer/web-da-telefono/02`, `03`, `08`, `11` e `note.md`; `telefono/ritocchi-p6/rt1-24`; marchio 5A di `src/components/ui/Brand/Brand.tsx`; splash di F6 in `docs/specifiche/507-splash-scena-grafica.md`; tema scuro in `docs/specifiche/634-tema-scuro.md` (riga su #623, `theme-color`). Misure prese dalle PNG a 390 px (file a 780), tolleranza 2 px.

**Nessun colore nuovo.** Tutti i valori qui sotto sono già nella tavolozza (`docs/design/tavolozza.md`) e nei token.

---

## 1. Icona sulla Home

### Disegno

È l'icona di `mn1-41` e `mn1-43`: il segno 5A di `Brand` su un quadrato pieno. Niente scritta, niente ombra, niente gradiente.

| Parte          | Valore                                                                                                                                 | Da dove                                                                    |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Fondo          | `#0F3D44`, pieno fino ai bordi                                                                                                         | `--color-logo-a` del tema chiaro (`--c-accento` della tavolozza); `mn1-43` |
| Tetto          | tracciato `SIGN_ROOF`, `#F2F6F3`                                                                                                       | `--color-logo-a-notte`                                                     |
| Secondo tratto | tracciato `SIGN_SECOND`, `#8FD0CB`, disegnato sopra il tetto                                                                           | `--color-logo-b-notte`                                                     |
| Tratto         | `stroke-width` 11 nelle unità del segno, estremità e giunzioni tonde (come `.marchio__tetto`)                                          | `components.css`                                                           |
| Misura         | il riquadro del segno (`viewBox` `15.5 14.5 65 67`) largo il **37,1 %** del lato, alto in proporzione (38,2 %), centrato nei due versi | `mn1-43`: 46 × 48 px su 124                                                |

Il segno sta già dentro la zona sicura delle icone `maskable` (cerchio centrato con diametro 80 % del lato): la metà della diagonale del segno è il 26,7 % del lato, il raggio della zona il 40 %. Per questo **lo stesso disegno** vale per `any`, `maskable` e iPhone, e cambiano solo gli angoli.

Modello a 512 (lo sviluppatore ne ricava i PNG; i colori stanno solo nel file dell'immagine, non nel CSS):

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0F3D44"/> <!-- any: rx="115" -->
  <g transform="translate(161 158.1) scale(2.9231) translate(-15.5 -14.5)"
     fill="none" stroke-width="11" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 60V38a18 18 0 0 1 36 0v22" stroke="#F2F6F3"/>
    <path d="M39 36v22a18 18 0 0 0 36 0V36" stroke="#8FD0CB"/>
  </g>
</svg>
```

Per le altre misure si scala tutto il disegno: il segno resta largo il 37,1 % del lato e centrato.

### File

PNG sRGB a 8 bit. Nomi in inglese, cartella `public/icons/` (non i file `icon`/`apple-icon` di Next.js nella radice: quelli finirebbero anche su `/desideri`, vedi §11).

| File                                 | Misura    | `purpose` / uso                        | Angoli                                                                                                                      |
| ------------------------------------ | --------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `public/icons/icon-192.png`          | 192 × 192 | `any`                                  | arrotondati, raggio 43 (22,5 % come in `mn1-43`), fuori trasparente                                                         |
| `public/icons/icon-512.png`          | 512 × 512 | `any`                                  | arrotondati, raggio 115, fuori trasparente                                                                                  |
| `public/icons/icon-maskable-512.png` | 512 × 512 | `maskable`                             | quadrato pieno: la forma la dà il telefono                                                                                  |
| `public/icons/apple-touch-icon.png`  | 180 × 180 | `apple-touch-icon`                     | quadrato pieno, **opaco** (iPhone riempie di nero la trasparenza e arrotonda da sé)                                         |
| `src/app/favicon.ico`                | 16 e 32   | icona della scheda, in tutte le pagine | arrotondati (22,5 %); qui il segno è largo il 62 % del lato, altrimenti a 16 px non si legge (misura ricavata dal designer) |

Niente icone `monochrome`: l'icona piccola delle notifiche è di F8 (#508).

### Chiaro e scuro

Un solo gruppo di icone per i due temi. Il manifest e `apple-touch-icon` non hanno una versione per il buio che i telefoni leggano in modo affidabile, e non serve: il fondo è già scuro, il segno chiaro si legge su ogni sfondo della Home (`mn1-43`). Con le icone «scure» o «colorate» di iPhone, il telefono ricava da solo la sua versione da questa.

## 2. Nome

- `name`, `short_name` e `apple-mobile-web-app-title`: `BRAND.full` («FamilyNest», 10 caratteri). Sotto l'icona ci sta intero su iPhone e Android (`mn1-43`). Va bene finché il nome resta entro 12 caratteri (domanda D-F7a-5).
- Nessuna altra scritta: l'icona non ripete il nome.

## 3. Colori del manifest e `theme-color`

| Dove                                                     | Valore    | Token                                 | Perché                                                                                                                                |
| -------------------------------------------------------- | --------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Manifest `background_color`                              | `#0B2A31` | `--color-notte` (uguale nei due temi) | è il fondo dello splash di F6: lo splash di Android e quello dell'app hanno lo stesso colore, senza stacco (§6)                       |
| Manifest `theme_color`                                   | `#0B2A31` | `--color-notte`                       | Android lo usa solo all'avvio, prima che la pagina dia il suo `theme-color`; così la barra di stato resta scura sopra lo splash scuro |
| `meta[name=theme-color]` `(prefers-color-scheme: light)` | `#FFFFFF` | `--color-carta` chiaro                | la cima delle pagine è bianca (pagine bianche di Fable)                                                                               |
| `meta[name=theme-color]` `(prefers-color-scheme: dark)`  | `#0F1819` | `--color-carta` scuro                 | la cima delle pagine al buio                                                                                                          |

**Aspetto scelto dalla persona** (634, riga su #623). Le due `meta` ci sono sempre, con il loro `media` (CA-3). Il contenuto segue il tema effettivo:

- aspetto «sistema» e le pagine di `(pubblico)` che le hanno (accesso, invito, `/termini`, `/privacy`, «Senza rete»; elenco in §11): `#FFFFFF` e `#0F1819`, come sopra;
- aspetto «chiaro» o «scuro» scelto in Impostazioni: il server scrive in **tutte e due** il colore del tema scelto, lo stesso di `data-aspetto`. Quando la persona cambia aspetto senza ricaricare, la pagina aggiorna il `content` delle due `meta` nello stesso momento in cui cambia `data-aspetto`.

Lo splash di F6 non cambia il `theme-color` (domanda D-F7a-1).

## 4. Barra di stato

### iPhone · `apple-mobile-web-app-status-bar-style: default`

Il requisito proponeva `black-translucent` (domanda 6), per far passare lo splash e la scena di Oggi sotto la barra. Lo scarto, e la domanda **D-F7a-1** lo porta a Francesco:

- con `black-translucent` l'orologio e la batteria sono **sempre bianchi**, su ogni pagina. Le pagine di Fable sono bianche in tema chiaro: su Calendario, Casa, Spazi, accesso, fogli alti l'orologio sparirebbe (1,00:1). Anche sulla scena di Oggi si legge male: bianco sul cielo del pomeriggio `#86C8EE` 1,82:1, su quello del mattino `#BFE3F2` 1,36:1. Funzionerebbe solo al buio e sullo splash;
- con `default` la pagina comincia sotto la barra. iPhone disegna la barra con il `theme-color` del §3 e sceglie da sé il colore del testo: testo scuro sul bianco in chiaro, chiaro su `#0F1819` al buio. Si legge su ogni pagina, ed è lo stesso risultato di Android.

Cosa si perde con `default`, in tema chiaro: per i 1,4–2,9 s dello splash c'è una fascia bianca sopra il fondo notte, e su Oggi la scena comincia sotto una fascia bianca. Al buio la fascia `#0F1819` sopra la notte `#0B2A31` quasi non si vede (1,19:1).

**Deroga a due specifiche unite, solo su iPhone in tema chiaro.** Con `default` non valgono alla lettera `docs/specifiche/507-splash-scena-grafica.md` riga 25 (fondo dello splash «su tutto lo schermo, zona sicura compresa») e `docs/specifiche/534-oggi-grafica.md` riga 28 (scena «dal bordo dello schermo»): lì splash e scena cominciano sotto la barra di stato, e sopra c'è la fascia bianca. Tester e revisore non la segnalano come difetto. Su Android e al buio non cambia niente di visibile. La scelta resta una domanda per Francesco (D-F7a-1), da portargli nella #148 prima che parta lo sviluppo; finché non risponde vale `default`.

### Android · nessuna `meta` propria

Nell'app installata (`display: standalone`) la barra di stato prende il `theme-color` della pagina (§3); Android sceglie icone scure sul bianco e chiare sul `#0F1819`. All'avvio, prima della pagina, vale `theme_color` del manifest (`#0B2A31`, icone chiare).

### Riepilogo

| Momento            | iPhone, chiaro                                                 | iPhone, scuro           | Android, chiaro         | Android, scuro          |
| ------------------ | -------------------------------------------------------------- | ----------------------- | ----------------------- | ----------------------- |
| Avvio del sistema  | schermata di iPhone (§6)                                       | schermata di iPhone     | `#0B2A31`, icone chiare | `#0B2A31`, icone chiare |
| Splash di F6       | fascia `#FFFFFF`, testo scuro                                  | `#0F1819`, testo chiaro | `#FFFFFF`, icone scure  | `#0F1819`, icone chiare |
| Pagine             | `#FFFFFF`, testo scuro                                         | `#0F1819`, testo chiaro | `#FFFFFF`, icone scure  | `#0F1819`, icone chiare |
| Scheda del browser | barra del browser, con il `theme-color` dove il browser lo usa | idem                    | idem                    | idem                    |

## 5. Aree sicure

- `viewport-fit=cover` resta (c'è già in `RootDocument`). Si usano solo le quattro variabili di F5: `--area-sicura-alto`, `-basso`, `-sinistra`, `-destra`. Nessun `env(safe-area-*)` scritto nei pezzi nuovi, nessun valore che supponga zero.
- Con `default` su iPhone in verticale l'area in alto vale 0 (la pagina comincia sotto la barra), quella in basso l'altezza della barretta della Home. In orizzontale (nessun `orientation`) ci sono anche sinistra e destra, per la tacca. Su Android dipende dal telefono.
- Le barre di F5, i fogli di F4c e lo splash di F6 usano già le variabili: con questa scelta non cambia niente. Se Francesco sceglie `black-translucent` (D-F7a-1), basta cambiare la `meta`: le barre aggiungono già l'area in alto.
- Pezzi nuovi di F7a: la pagina «Senza rete» (§8) aggiunge le quattro aree ai suoi margini; il piede dell'invito le prende dal foglio di F4c.

## 6. Dallo splash del sistema allo splash dell'app

| Telefono                | Che cosa si vede                                                                                                                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Android                 | Il sistema mostra `background_color` `#0B2A31` con l'icona al centro (su Android 12 e successivi in un cerchio). Poi la pagina disegna lo splash di F6 sullo stesso `#0B2A31`: l'icona sparisce e il segno di F6 si disegna sullo stesso fondo. Nessun cambio di colore. |
| iPhone                  | Niente schermate di avvio (`apple-touch-startup-image`, domanda 9): iPhone mostra la sua schermata vuota, poi al primo disegno lo splash di F6. In tema chiaro può esserci un attimo di bianco prima del fondo notte: accettato con il default 9.                        |
| Prima che F6 sia unito  | Dopo lo splash del sistema si vede subito la pagina (lo scheletro di Oggi, bianco in chiaro). Lo stacco dal fondo scuro resta finché F6 non arriva; F7a non lo copre con niente di suo.                                                                                  |
| Riapertura dallo sfondo | Nessuno splash del sistema: decide F6 (507 §1).                                                                                                                                                                                                                          |

## 7. Invito ad aggiungere l'icona

È nel requisito (punto 6): foglio piccolo di F4c (`Sheet`, titolo al centro, X a sinistra), forme `mn1-41` e `mn1-42`. Le regole su chi lo vede e quando sono quelle del requisito. Qui ci sono solo le parti del corpo, che il foglio di F4c non ha. Sul computer e sul tablet in orizzontale non c'è, quindi esiste solo la disposizione a 390.

### Corpo comune: il riquadro con l'icona

Blocco `.invito-icona` (nome di classe nuovo, §11).

| Parte                     | Misure e stile                                                                                                                                                                                                                                                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.invito-icona__riquadro` | griglia `var(--size-icona-app) minmax(0, 1fr)`, `gap: var(--space-4)`, `align-items: center`                                                                                                                                                                                                                                              |
| `.invito-icona__icona`    | `var(--size-icona-app)` × `var(--size-icona-app)` (56), raggio `--radius-pulsante` (14), fondo `--color-icona-app`; dentro, il segno di `Brand` largo `--size-icona-m` (20), centrato, con i tratti `--color-logo-a-notte` e `--color-logo-b-notte` in **tutti e due i temi** (è l'icona vera, uguale su ogni Home). `aria-hidden="true"` |
| `.invito-icona__nome`     | `BRAND.full`, 600 `--text-corpo-forte-*`, `--color-inchiostro-2` (in `mn1-41` il nome è grigio, non nero)                                                                                                                                                                                                                                 |
| `.invito-icona__riga`     | sotto il nome: «Si apre come un'app, a tutto schermo» (Android) o «Su iPhone si fa in due tocchi» (iPhone); 400 `--text-corpo-*`, `--color-inchiostro-2`                                                                                                                                                                                  |

### Forma Android (`mn1-41`)

- `.invito-icona__testo` a `--space-5` sotto il riquadro (`mn1-41`: riquadro fino a 689, riga del testo da circa 707): «Così la trovi con un tocco, a tutto schermo.», 400 `--text-corpo-*`, `--color-inchiostro-2`. La tavola dice «… e ricevi gli avvisi»: per decisione di Francesco del 29/12 la frase sugli avvisi torna con le notifiche (F8).
- Piede `SheetFooter`: «Non adesso» a sinistra (`button.btn-link`, livello 4, area 44) e «Aggiungi alla Home» a destra (livello 1).

### Forma iPhone (`mn1-42`)

- `ol.invito-icona__passi` con `role="list"` (con `list-style: none` Safari e VoiceOver tolgono il ruolo di elenco, e questa forma è proprio per Safari), a `--space-6` sotto il riquadro, senza numeri visibili (`list-style: none`), `gap: var(--space-6)` tra i due passi.
- `li.invito-icona__passo`: griglia `var(--size-icona-l) minmax(0, 1fr)`, `gap: var(--space-5)`, `align-items: center`. Icona 24 (`.icona--l`) `--color-inchiostro`, `aria-hidden`: `share` per il primo passo, `circle-plus` per il secondo (due icone nuove nello sprite, §11). Testo 400 `--text-controllo-*` (16/22), `--color-inchiostro`: a 390 ogni passo sta su una riga, come nella tavola.
- Piede: un solo pulsante livello 1 a tutta larghezza, «Ho capito».

### Stati

| Stato                    | Che cosa si vede                                                                                                                                                                                                           |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normale                  | come sopra; entra e esce come ogni foglio di F4c                                                                                                                                                                           |
| In attesa della risposta | dopo «Aggiungi alla Home» si apre la finestra del browser. Il pulsante resta in caricamento (`.spinner`, stesso testo, `aria-busy="true"`, stessa larghezza) e il foglio è `locked` finché arriva la risposta a `prompt()` |
| Accettato                | il foglio si chiude. Niente toast: il telefono dice già che l'icona è stata aggiunta                                                                                                                                       |
| Rifiutato nella finestra | il foglio si chiude come con «Non adesso»; niente messaggi                                                                                                                                                                 |
| Errore                   | se `prompt()` non parte (evento scaduto) il foglio si chiude come con «Non adesso», senza messaggi: è un invito, non un'azione chiesta                                                                                     |
| Vuoto, disabilitato      | non ci sono                                                                                                                                                                                                                |
| Movimento ridotto        | il foglio entra con la dissolvenza di F4c                                                                                                                                                                                  |
| Testo al 200 %           | l'icona resta 56; nome, riga, testo e passi vanno a capo nella colonna; i pulsanti del piede vanno a capo come in F4c                                                                                                      |
| Tema scuro               | fondo del foglio `--color-superficie` scuro; il riquadro dell'icona resta `#0F3D44` (1,30:1 sul foglio, ma è decorativo: il segno chiaro si legge, 10,87:1 sul riquadro)                                                   |

## 8. Pagina «Senza rete»

Pagina statica in `(pubblico)`, senza sessione, senza barra di navigazione. Due forme, scelte con `isInstalledApp()`. Classe del contenitore `main.senza-rete` (§11). Fondo `--color-carta`, temi chiaro e scuro dai token.

### Nella scheda del browser (`web-da-telefono/11`)

| Parte            | Misure e stile (390)                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Margini          | `padding-block-start: calc(var(--space-12) + var(--space-3) + var(--area-sicura-alto))` (60: sulla tavola dalla fine della barra del browser, a 94, al marchio, a 154,5; vedi anche `web-da-telefono/01`); `padding-inline: calc(var(--space-8) + var(--area-sicura-sinistra))` e `calc(var(--space-8) + var(--area-sicura-destra))`; in fondo `calc(var(--space-8) + var(--area-sicura-basso))`                                                                    |
| Marchio          | `Brand` con il segno e la scritta (oggi `<Brand mark />`, con F6 `mark="barra"`), solo la parte `.marchio__intero`, alta 30 come nella tavola: `.senza-rete__marchio .marchio__intero { height: calc(var(--size-icona-l) + var(--space-1) + var(--space-half)) }` (al posto dei 26 della barra laterale) e `.senza-rete__marchio .marchio__segno { display: none }`. Non è un link. Sulla tavola il riquadro del marchio va da 154,5 a 184,5 (inchiostro 159–181,5) |
| Gruppo del testo | `.senza-rete__gruppo` a `calc(2 * var(--space-16) + var(--space-6))` (152) sotto il marchio. Ricontrollato con il marchio alto 30: sulla tavola la riga dell'occhiello (15/24) comincia a circa 334, cioè 150 sotto il marchio. Il margine in alto è quello della riga «Margini»: da 94 a 154,5                                                                                                                                                                     |
| Occhiello        | «Senza rete», 600 `--text-sezione-*`, `--color-inchiostro-2`; è un `p`, non un titolo                                                                                                                                                                                                                                                                                                                                                                               |
| Titolo           | `h1` «Qui serve la connessione», 700 `--text-titolo-pagina-*`, `--color-inchiostro`, `--space-2` sotto l'occhiello                                                                                                                                                                                                                                                                                                                                                  |
| Testo            | 400 `--text-sottotitolo-*` (17/25), `--color-inchiostro-2`, `--space-3` sotto il titolo                                                                                                                                                                                                                                                                                                                                                                             |
| «Riprova»        | `Button` livello 1 a tutta larghezza, `--space-6` sotto il testo                                                                                                                                                                                                                                                                                                                                                                                                    |

### Nell'app installata, niente di salvato (`rt1-24`, default 5)

Senza scena e senza saluto. La barra in basso segue `docs/specifiche/691-dati-telefono-grafica.md` §3.1 (riga «Copia valida su un indirizzo diverso da `/oggi`») e la sua domanda 6 (D-F7a-4):

- finché F7b non è unita, niente barra: senza copia ogni voce riporterebbe a questa pagina;
- con F7b e una copia valida di Oggi sul telefono, c'è la barra in basso di F5 (`.nav-basso`) come in `rt1-24`: con «Oggi» si va a Oggi e lì si vede la copia. Nessun pulsante nuovo. La pagina tiene in fondo lo spazio della barra, come le pagine di `(app)`;
- margini in alto e ai lati come quelli di Oggi: `padding-block-start: calc(var(--space-8) + var(--area-sicura-alto))`, `padding-inline: calc(var(--space-6) + var(--area-sicura-sinistra))` e `calc(var(--space-6) + var(--area-sicura-destra))`;
- data del telefono, 400 `--text-sottotitolo-*`, `--color-inchiostro-2` (come in 534 §2), formattata con le funzioni di `src/lib/` («Mercoledì 17 novembre»);
- `--space-12` sotto la data, `PageError`: icona `wifi-off` in `--color-inchiostro` (scura come nella tavola, non rossa), `headingLevel={1}` (qui l'h1 è il titolo dell'errore, perché manca il saluto), «Riprova» livello 2.

### Stati comuni alle due forme

| Stato                          | Che cosa si vede                                                                                                                                                                                                                                                            |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normale                        | come sopra                                                                                                                                                                                                                                                                  |
| «Riprova» toccato              | il pulsante va in caricamento (`.spinner`, stesso testo, `aria-busy="true"`) finché si sa se la rete c'è. Se manca, torna normale e un testo nascosto in `role="status"` dice «Ancora senza rete»; nessun messaggio visibile (CA-12). Se c'è, si carica l'indirizzo chiesto |
| Rete tornata (evento `online`) | si carica l'indirizzo chiesto, senza animazioni proprie                                                                                                                                                                                                                     |
| Caricamento, vuoto, successo   | non ci sono: la pagina è già nel telefono                                                                                                                                                                                                                                   |
| Testo al 200 %                 | titolo e testo vanno a capo; il gruppo scende e la pagina scorre in verticale                                                                                                                                                                                               |

### Da 900 px (computer, 1280)

La pagina può comparire anche nella scheda del browser del computer. Marchio in alto a sinistra con gli stessi margini; `.senza-rete__gruppo` largo al massimo `--size-dialogo` (400), centrato in orizzontale e in verticale nello spazio sotto il marchio. La forma installata usa `pagina-desktop--centrata`, come la pagina inesistente «Qui non c'è niente» (`systemPages.notFound`, `docs/specifiche/556-pagine-sistema.md`).

## 9. Testi

In `messages/it.ts`, con `{app}` da `BRAND`. Quelli del requisito (punti 5 e 6) restano identici. Quelli nuovi:

| Dove                                          | Testo                                                 |
| --------------------------------------------- | ----------------------------------------------------- |
| X dell'invito                                 | `aria-label` «Chiudi» (standard)                      |
| «Aggiungi alla Home» in attesa                | stesso testo, con lo spinner                          |
| Titolo del documento «Senza rete»             | `pageTitle("Senza rete")` («Senza rete · FamilyNest») |
| Testo nascosto dopo «Riprova» senza rete      | «Ancora senza rete»                                   |
| Nome sotto l'icona e nel riquadro dell'invito | `BRAND.full`, mai scritto a mano                      |

## 10. Accessibilità

| Elemento                                                        | Rapporto                   |
| --------------------------------------------------------------- | -------------------------- |
| Tetto `#F2F6F3` / secondo tratto `#8FD0CB` su `#0F3D44`         | 10,87:1 / 6,80:1 (grafica) |
| Riquadro `#0F3D44` su foglio chiaro `#FFFFFF`                   | 11,86:1                    |
| Riquadro su foglio scuro `#1A2729`                              | 1,30:1, decorativo         |
| `--color-inchiostro-2` su `--color-carta` / superficie (chiaro) | 5,86:1                     |
| `--color-inchiostro-2` su `#0F1819` / `#1A2729` (scuro)         | 9,42:1 / 8,04:1            |
| `--color-inchiostro` su bianco / su `#1A2729`                   | 15,76:1 / 13,49:1          |
| `--color-latte` su `--color-pieno` (chiaro / scuro)             | 15,76:1 / 4,82:1           |

- **Invito:** `role="dialog"` con nome «Tieni FamilyNest sulla Home» (il titolo del foglio). Fuoco iniziale come F4c (nessun campo, quindi il titolo), resta dentro, alla chiusura torna dov'era. Ordine: X, poi «Non adesso», poi «Aggiungi alla Home» (iPhone: X, «Ho capito»). Il riquadro dell'icona e le icone dei passi sono `aria-hidden`; i passi sono un elenco ordinato con `role="list"`, quindi il lettore di schermo dice «elenco, 2 elementi».
- **«Senza rete»:** un solo `h1` per forma. Il marchio è `role="img"` con nome «FamilyNest». Il fuoco parte dall'inizio della pagina. `PageError` ha `role="alert"`: su una pagina appena caricata va bene, lo annuncia una volta.
- **Aree di tocco:** X 44, «Non adesso» 44 (regola di `.btn-link`), pulsanti pieni alti 52, «Riprova» 52 o 44. Nessun controllo più piccolo.
- **Movimento:** niente di nuovo oltre ai fogli di F4c.

## 11. Pezzi condivisi

Tutti nella `richiesta-condivisa` di F7a, insieme a quelli già elencati nel requisito.

- **Icone:** i cinque file del §1 (`public/icons/*`, `src/app/favicon.ico`), fatti dal modello SVG del §1. Il favicon vale in tutte le pagine, anche su `/desideri`: è l'icona della scheda, non l'installazione. Manifest, `apple-touch-icon`, `apple-mobile-web-app-*` e `mobile-web-app-capable` invece **no** su `/desideri` (D2): si mettono nei metadati dei layout di `(app)`, `onboarding`, `/accesso`, `/invito/*` e della pagina «Senza rete», non nella radice. Le due `theme-color` vanno in quelle stesse pagine **e anche** su `/termini` e `/privacy`, che l'app installata apre da `/accesso` (`src/components/accesso/parts.tsx`): senza, Android userebbe il `theme_color` del manifest (`#0B2A31`) e metterebbe una fascia scura sopra una pagina bianca. Su `/desideri` niente, come chiede il requisito.
- **Manifest** (`src/app/manifest.ts`): `theme_color` e `background_color` `#0B2A31`, icone del §1 con `sizes`, `type: "image/png"` e `purpose`.
- **Meta:** `apple-mobile-web-app-status-bar-style` `default` (§4); due `theme-color` con i valori del §3, che seguono l'aspetto scelto.
- **Token** (in `src/app/globals.css` e `docs/agenti/design/token.css`, solo in `:root`, uguali nei due temi):

  | Token               | Valore    | Uso                                                                                           |
  | ------------------- | --------- | --------------------------------------------------------------------------------------------- |
  | `--size-icona-app`  | `56px`    | riquadro dell'icona nell'invito                                                               |
  | `--color-icona-app` | `#0f3d44` | fondo dell'icona dell'app; stesso valore di `--color-logo-a` in chiaro, ma fisso nei due temi |

- **Icone dello sprite:** `share` e `circle-plus`, copiate identiche da `lucide-static` 0.460.0 (`<symbol id="i-share">`, `<symbol id="i-circle-plus">`) e aggiunte a `IconName`.
- **Classi** in `components.css`: `.invito-icona` con `__riquadro`, `__icona`, `__nome`, `__riga`, `__testo`, `__passi`, `__passo`; `.senza-rete` con `__marchio`, `__gruppo`, `__occhiello`, `__titolo`, `__testo`, `__data`.
- **Skill e galleria:** la stessa PR aggiunge `InstallSheet` (le due forme) a `riferimento/componenti.md`, una riga a `riferimento/registro.md` e un esempio per forma in `Gallery.tsx`, con la stessa struttura e lo stesso testo dell'uso in Oggi. La pagina «Senza rete» ha un esempio per forma. In più registra in `riferimento/token.md` i due token nuovi (`--size-icona-app`, `--color-icona-app`) e le due icone dello sprite (`share`, `circle-plus`; il conteggio passa da 83 a 85). Questa PR di specifica non tocca la skill.

## 12. Domande aperte

Nessuna bloccante: senza risposta si va avanti con il default.

- **D-F7a-1 · Barra di stato su iPhone** (cambia il default della domanda 6). `black-translucent` fa passare splash e scena sotto la barra, ma l'orologio bianco sparisce sulle pagine bianche in chiaro (§4). Per tenerlo servirebbe una fascia scura sotto la barra in ogni pagina, che il design non ha (sarebbe una `proposta-design`). Con `default` si deroga a 507 grafica riga 25 e 534 grafica riga 28 su iPhone in tema chiaro (§4). **Default:** `default`, finché Francesco non decide; la domanda va a lui nella #148 prima dello sviluppo. Se sceglie `black-translucent`, cambia solo la `meta`, e lo splash potrebbe cambiare il `theme-color` per la sua durata.
- **D-F7a-2 · Fondo dell'icona.** Con `--color-notte` (`#0B2A31`) al posto di `#0F3D44`, su Android l'icona dello splash del sistema si fonderebbe con il fondo e lo splash di F6 partirebbe identico, senza cerchio. La differenza tra i due colori è 1,27:1. **Default:** `#0F3D44`, come le tavole di Fable.
- **D-F7a-3 · iPhone con iOS 26.** In Safari «Condividi» è dentro il menu «⋯» della barra, non sempre a vista. Il testo di Fable («Tocca «Condividi» nella barra del browser») resta vero, ma può non bastare. **Default:** il testo di Fable; se le prove a mano mostrano che non si trova, una proposta di testo a parte.
- **D-F7a-4 · Barra in basso nella pagina «Senza rete» installata.** Allineata alla 691 (§3.1 e domanda 6): con F7b e una copia valida c'è la barra di F5 come in `rt1-24`, per andare a Oggi e vedere la copia. Prima di F7b, o senza copia, ogni voce riporterebbe alla stessa pagina. **Default:** barra solo con F7b e una copia valida; senza, niente barra (§8).
- **D-F7a-5 · Nome definitivo.** Se supera 12 caratteri, sotto l'icona viene tagliato: servirebbe uno `short_name` più corto in `BRAND`. **Default:** `BRAND.full` per tutti e due.
- **D-F7a-6 · Favicon.** Fable non lo disegna. **Default:** quello del §1, con il segno largo il 62 % del lato.

**Prove a mano da aggiungere a quelle del requisito:** colore e leggibilità della barra di stato in chiaro e al buio, su Oggi e su Calendario, con aspetto «sistema» e con aspetto scelto; su iPhone, che con `default` il fondo della barra segua davvero la `theme-color` (il comportamento è cambiato tra le versioni di iOS); splash del sistema di Android senza stacchi di colore; icona su Home chiare e scure, e con le icone colorate di iPhone.
