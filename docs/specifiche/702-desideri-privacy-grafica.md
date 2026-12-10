# #702 · Lista desideri pubblica: rimando all'informativa privacy · specifica grafica

Designer, 10/12/2026, allineata al requisito nel corpo della #702 e al parere di legale-privacy (commento del 10/12). Riguarda `/desideri/[codice]` com'è oggi su `main` (mockup `docs/mockup/23-lista-desideri-pubblica.html`, codice `src/components/desideri/`). Il mockup non disegna né il link né la riga sul nome: qui si definiscono solo queste parti. **Nessun token nuovo, nessuna classe nuova, nessun componente condiviso nuovo.** «Link L» è il link del requisito: testo «Informativa sulla privacy», nome accessibile «Informativa sulla privacy, si apre in una nuova scheda», `href="/privacy"`.

## 1. Link L nella pagina

### Forma

Un link da solo, con la classe di link esistente che ha già l'area da 44 px: `.btn-link` + `.btn-link--secondario` (`min-height: var(--size-tocco)`, `::before` da 44 px per la larghezza, `--text-controllo-*`, `--weight-forte`, colore `--color-inchiostro-2`, sottolineato). È lo stesso aspetto di «Annulla» nel foglio.

```tsx
<p>
  <a
    className="btn-link btn-link--secondario"
    href="/privacy"
    target="_blank"
    rel="noopener noreferrer"
  >
    Informativa sulla privacy
    <VisuallyHidden>, si apre in una nuova scheda</VisuallyHidden>
  </a>
</p>
```

- Il `<p>` senza classe serve a tenere il link alla sua larghezza: dentro la griglia di `main` un elemento `inline-flex` si allargherebbe a tutta la riga.
- Il link si scrive con `<a>` e non con `next/link`, perché si apre in una nuova scheda. Il nome accessibile comincia con il testo visibile, quindi axe non segnala `label-content-name-mismatch`. Lo schema è lo stesso del titolo che porta al negozio (`Title` in `PublicWishlistPage.tsx`).
- Conviene un solo componente della pagina, per esempio `src/components/desideri/PrivacyLink.tsx`, usato da `loading.tsx` e da `PublicWishlistPage`. Il link del foglio (§2) ha una forma diversa.
- Questa forma non è quella proposta nel requisito (`.legale` / `.legale__link`): vedi la domanda 1 in §5.

### Posizione: ultimo figlio di `main`, fuori dallo stato

`main` è `.pagina` (sotto 1024 px) o `.pagina-desktop` (da 1024 px): è una griglia a una colonna con `gap: var(--space-6)`. Il `<p>` del link è sempre **l'ultimo figlio di `main`**. Sta 24 px sotto l'ultimo blocco e non servono regole nuove.

- In `PublicWishlistPage` il link si scrive **dopo** i quattro rami di `state.status`, fuori da ogni condizione. Non dipende dallo stato, quindi è nell'HTML del server (primo disegno, stato `loading`) e resta lo stesso nodo quando arriva la lista, quando si segna un regalo o quando la pagina va offline. Non sparisce e non si ricrea, perciò il fuoco non si perde.
- In `loading.tsx` lo stesso `<p>` sta dopo `PublicSkeleton`, fuori dallo `SkeletonGroup`, quindi non sta dentro l'area `aria-busy`. `loading.tsx` e lo scheletro del client hanno lo stesso DOM, perciò il link resta al pixel nel passaggio dall'uno all'altro.
- Quando arriva la lista, il link resta l'ultimo elemento e scende sotto il contenuto vero. Non può restare allo stesso pixel senza stare in cima o fisso in basso, e né l'una né l'altra cosa è nel mockup: vedi la domanda 2.
- Non sta dentro `pubblica-solo-mobile` o `pubblica-solo-desktop`, quindi se ne vede sempre uno e c'è un solo `id`.

Che cosa c'è sopra il link, stato per stato:

| Stato                                                     | 390 e 900 px                           | 1280 px                                    |
| --------------------------------------------------------- | -------------------------------------- | ------------------------------------------ |
| Caricamento (`loading.tsx` e client)                      | tre righe scheletro                    | scheletro a due colonne                    |
| Con idee, tutto preso, dopo un regalo segnato             | «Lista creata con FamilyNest»          | il blocco `.colonne.colonne--menu`         |
| Vuota («Ancora nessuna idea»)                             | «Lista creata con FamilyNest»          | il blocco a due colonne con lo stato vuoto |
| Offline                                                   | come «con idee»; l'avviso sta in testa | come «con idee»                            |
| Errore (con «Riprova»)                                    | `PageError`                            | `PageError` nella colonna stretta          |
| Non più attiva (scaduta, spenta, sconosciuta, malformata) | `PageError` con «Chiudi»               | `PageError` nella colonna stretta          |
| Foglio «Lo regalo io» aperto                              | dietro il velo, inerte                 | dietro il velo, inerte                     |

`/desideri` senza codice (`desideri/not-found.tsx`) **non** ha il link (domanda 5 del requisito).

### Larghezze

- **390 px:** colonna piena con i margini di `.pagina`. Il link è allineato a sinistra. Il suo testo rientra di 4 px (`--space-1`, padding di `.btn-link`) rispetto al bordo del testo sopra, come ogni `.btn-link` da solo. Sotto il link restano `--space-6` più l'area sicura (`.cornice-pubblica > .pagina`): non tocca la barra del browser.
- **900 px:** la pagina pubblica usa ancora la disposizione stretta (le due disposizioni cambiano a 1024 px). Dal 768 px la colonna è centrata e larga al massimo `--grid-colonna-stretta`, e il link la segue a sinistra. Il guscio a 900 px è «icone», quindi il foglio è una finestra al centro (§2).
- **1280 px:** il link sta sotto tutto il blocco a due colonne, allineato al bordo sinistro del contenuto (quello del titolo). Non va nella colonna di sinistra accanto al marchio, dove finirebbe a metà pagina sopra le schede. Negli stati errore e non più attiva (`.pagina-desktop--centrata`) sta sotto `PageError`, nella stessa colonna stretta.

### Chiaro e scuro

Non serve nessuna regola in più. `--color-inchiostro-2` su `--color-carta` vale 5,86:1 in chiaro (`#55686C` su `#FFFFFF`) e 9,42:1 in scuro (`#A9C0BF` su `#0F1819`). La sottolineatura distingue il link senza affidarsi al colore. Passaggio del mouse e premuto non cambiano niente, come per ogni `.btn-link`. Il fuoco usa l'anello globale `--color-fuoco`.

## 2. Il foglio «Lo regalo io»

### Testo d'aiuto del campo

È la prop `help` di `TextField`, già nello stesso posto (`p.campo__aiuto`, `--text-nota-*`, `--color-inchiostro-2`) e già in `aria-describedby`:

> «Lo vedono solo gli adulti di casa, {figlio} no. Lo cancelliamo 30 giorni dopo il compleanno.»

Con l'errore visibile l'aiuto resta sopra l'errore, come oggi (`FieldShell` li mostra tutti e due).

### Errore del nome

Si usa lo stesso testo nel browser (`NAME_ERROR`) e con `invalid_name`:

> «Scrivi il tuo nome, così gli adulti di casa sanno chi lo regala.»

### Riga con il link

Testo deciso dal coordinatore sul parere di legale-privacy (punto 1.4):

> «Chi siamo e i tuoi diritti: Informativa sulla privacy.»

Il link è solo su «Informativa sulla privacy».

```tsx
<p className="t-nota t-secondario">
  Chi siamo e i tuoi diritti:{" "}
  <a
    className="legale__link"
    href="/privacy"
    target="_blank"
    rel="noopener noreferrer"
  >
    Informativa sulla privacy
    <VisuallyHidden>, si apre in una nuova scheda</VisuallyHidden>
  </a>
  .
</p>
```

- **Dove:** nel `form.modulo-foglio`, subito dopo il `TextField` (quindi sotto l'aiuto e l'eventuale errore) e prima dell'`Alert` d'errore. `.modulo-foglio` è `display: contents`, quindi la distanza è il `gap: var(--space-4)` di `.foglio__contenuto` (16 px).
- **Forma:** la frase legale su fondo chiaro già in uso nell'accesso da computer (`p.t-nota.t-secondario` + `a.legale__link`, `riferimento/componenti.md`). È un link dentro una frase: vedi la domanda 3 sull'area di tocco.
- Aprirlo non chiude il foglio e non svuota il campo. Durante il salvataggio (`locked`) resta attivo.
- **Larghezze:** a 390 px è un foglio dal basso a tutta larghezza. A 900 e 1280 px è una finestra al centro, con lo stesso contenuto nello stesso ordine. Fondo `--color-superficie`: `--color-inchiostro-2` vale 5,86:1 in chiaro e 8,04:1 in scuro (`#A9C0BF` su `#1A2729`).
- **Fuoco:** X «Chiudi» → campo «Come ti chiami?» → link L del foglio → «Annulla» (solo da 900 px) → «Lo regalo io». Il fuoco resta intrappolato nel foglio, come oggi.

### Toast dopo il regalo

Prima riga invariata («Segnato a tuo nome.»), seconda riga:

> «Gli adulti di casa lo sapranno, {figlio} no.»

### Come vanno a capo a 390 px

Sono stime: Figtree non c'è in questo ambiente, ho contato circa 0,5 em per carattere. Il tester le verifica sui riferimenti. Nessuno di questi testi ha `nowrap` né puntini (#313).

| Testo                                  | Larghezza utile                                                    | Con «Mia»                                                                   | Con un nome lungo (es. «Maria Vittoria»)          |
| -------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------- | ------------------------------------------------- |
| Aiuto del campo (13 px, 88 caratteri)  | 342 px (390 − 2 × `--space-6`)                                     | 2 righe, la seconda comincia da «Lo cancelliamo» o poco prima               | 2 righe, 3 al massimo con un nome molto lungo     |
| Errore del nome (13 px, 64 caratteri)  | circa 322 px (icona 16 + `--space-1`)                              | 2 righe; l'icona resta centrata sul blocco, come oggi                       | uguale: non contiene il nome                      |
| Riga con il link (13 px, 55 caratteri) | 342 px                                                             | 1 riga; se va a capo, si spezza tra le parole del link e resta sottolineato | uguale                                            |
| Toast, seconda parte (16 px)           | circa 278 px (342 − padding `--space-4` × 2 − icona e `--space-3`) | 2 righe in tutto, come oggi («I genitori…» erano già 2)                     | 3 righe; il toast cresce in altezza, niente tagli |

Il foglio scorre dentro `.foglio__corpo` e il bottone resta nel piede fisso, quindi la riga in più non nasconde niente.

## 3. Accessibilità

- **Area di tocco:** il link L della pagina misura almeno 44 × 44 px a ogni larghezza (`min-height` e `::before` di `.btn-link`), e lo stesso vale in CA-10. Il link del foglio è dentro una frase: vedi la domanda 3.
- **Contrasti:** quelli di §1 e §2. Il testo non usa mai `--color-inchiostro-3`.
- **Ordine del fuoco nella pagina:** il link L è l'ultimo elemento. Viene dopo l'ultimo «Lo regalo io» o titolo con link al negozio, dopo «Riprova» nello stato errore e dopo «Chiudi» nello stato non più attiva. In caricamento è l'unico elemento che prende il fuoco.
- **Lettori di schermo:** il link annuncia la nuova scheda. Nessun ruolo e nessun landmark nuovi.
- **Testo ingrandito al 200%:** i testi sono in rem e vanno a capo. `.btn-link` ha `min-height` e non `height`.
- **Movimento:** nessuno.

## 4. Riferimenti visivi che cambiano

In `tests/visual/lista-desideri.spec.ts` cambiano tutti i riferimenti `pubblica-*`, in `__screenshots__/mobile/` (390 px) e in `__screenshots__/desktop/` (1280 px; le varianti `-768` esistono solo in `desktop/`).

| Riferimento                                                                                                                                                        | Che cosa cambia                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `pubblica-normale`, `-con-foto`, `-tutto-preso`, `-vuota`, `-non-attiva`, `-errore`, `-caricamento`, `-offline`, `pubblica-normale-768`, `pubblica-non-attiva-768` | link L in fondo                                 |
| `pubblica-regalo-segnato`                                                                                                                                          | link L in fondo e seconda riga del toast        |
| `pubblica-foglio`, `pubblica-foglio-768`                                                                                                                           | aiuto nuovo e riga con il link                  |
| `pubblica-foglio-errore`                                                                                                                                           | aiuto, errore del nome nuovo e riga con il link |

Fanno 11 file in `mobile/` e 14 in `desktop/`. I riferimenti della lista dentro l'app (`lista-*`, `foglio-*`, `blocco-*`, ...) non cambiano.

**Nuovi, da decidere al tester visivo:** oggi non ci sono riferimenti della pagina pubblica a 900 px né al buio. Il requisito chiede 900 px e i due temi, quindi propongo `pubblica-normale-900` e `pubblica-foglio-900` (finestra al centro con la disposizione stretta), più `pubblica-normale-scuro` e `pubblica-foglio-scuro` a 390 e 1280 px.

## 5. Domande (non bloccanti; si sviluppa con il default)

1. **Classe del link della pagina.** Il requisito propone `.legale` / `.legale__link`. `.legale` però è la frase delle schermate notte: colore `--color-latte-2` su fondo scuro, testo centrato. Sulla pagina bianca della lista non si leggerebbe. `.legale__link`, da solo, è un link dentro una frase, senza l'area da 44 px (eccezione «in linea» del design system), quindi non rispetta CA-10. **Default:** `a.btn-link.btn-link--secondario`, la classe esistente con l'area da 44 px. Per il coordinatore: va bene così?
2. **«Stessa posizione» in caricamento e a lista arrivata.** La intendo così: stesso posto nella struttura (ultimo elemento di `main`), stesso pixel tra `loading.tsx` e lo scheletro del client, e nessuna comparsa, sparizione o doppione quando arriva la lista. Il link scende con il contenuto. Tenerlo allo stesso pixel vorrebbe dire metterlo in cima alla pagina o in una barra fissa, cosa che il mockup non ha e che darebbe al link più peso del titolo. **Default:** l'interpretazione qui sopra. Se il requisito intendeva lo stesso pixel, serve una proposta di design.
3. **Area di tocco del link nel foglio.** La riga «Chi siamo e i tuoi diritti: Informativa sulla privacy.» è una frase con il link dentro. Il design system esclude questi link dai 44 px (eccezione «in linea», come `LegalLine`), e CA-10 misura solo il link della pagina. Per avere 44 px servirebbe un link da solo, cioè un'altra frase. **Default:** eccezione «in linea». Tra il link e il campo ci sono il testo d'aiuto e lo spazio di 16 px, e sotto c'è l'eventuale avviso o il piede del foglio: nessun altro controllo nel raggio di 12 px dal centro del link, quindi WCAG 2.5.8 è rispettato. Se il requisito vuole 44 px anche qui, il link diventa un `.btn-link--secondario` sotto una riga senza link: per il coordinatore.
