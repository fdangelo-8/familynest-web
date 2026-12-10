# #715 · Notifiche di compleanni e ricorrenze · specifica grafica

Designer, 10/12/2026. Qui c'è solo quello che il requisito della issue e le tavole non dicono: l'icona `cake`, la riga con «Prepara la lista» e «Dopo», i suoi stati, l'interruttore «Compleanni» nelle impostazioni. Testi delle righe, dati e criteri sono nel requisito (#715, commento dell'analista del 10/12, e le decisioni del coordinatore).

Fonti: `docs/design/telefono/funzioni-fase-c/cc1-05` (avviso a 30 giorni), `cc1-04` (la torta), `app-fase-b/cb1-45` (riga «Compleanni»), il vecchio mockup `docs/mockup/24-notifiche.html` (la pagina di oggi: `.riga-notifica`, `.icona-riquadro`, bottoni `btn--piccolo`) e il codice di `origin/main` (`src/components/notifiche/`, `src/app/components.css`).

**La pagina Notifiche resta quella di oggi.** Le tavole di Fable sulle notifiche (`telefono/notifiche/`, `computer/…/08`) non sono ancora costruite: questa issue aggiunge righe alla pagina com'è, con le sue classi. Quando la pagina passerà al design di Fable (righe a filo, pulsante quieto, icone nude), queste righe la seguiranno senza decisioni nuove.

## 1. Icona `cake`

- **Lucide `cake` 0.460.0, copiata identica**, come `chevron-up` (Animali, #460). Va in `src/components/ui/Icon/icon-paths.ts` in ordine alfabetico, dopo `briefcase` e prima di `calendar`, nel formato del file:

```ts
  cake: '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8" /> <path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1" /> <path d="M2 21h20" /> <path d="M7 8v3" /> <path d="M12 8v3" /> <path d="M17 8v3" /> <path d="M7 4h.01" /> <path d="M12 4h.01" /> <path d="M17 4h.01" />',
```

- Tratto, taglie e colore come tutte le icone dello sprite: `currentColor`, `stroke-width: var(--border-medio)`, 20 px nella riga (`.icona`), sempre `aria-hidden="true"`.
- **Differenza dalla tavola, dichiarata.** La torta di Fable (`cc1-04`, `cb1-45`) ha una sola candela con la fiamma e niente linea del piatto. In Lucide non c'è una torta così: in 0.460.0 e nell'ultima versione (1.89.0) ci sono solo `cake` (tre candeline e il piatto) e `cake-slice` (una fetta). La regola dello sprite è «copiate identiche da Lucide», quindi vale `cake`: stessa forma a strati con l'onda, si riconosce come la torta della tavola. Disegnare la torta di Fable a mano vorrebbe dire un'icona fuori dal set: non entra nello sprite. Se Francesco la preferisce, si apre una `proposta-design`.
- Le specifiche 534 (riquadro Compleanni di Oggi), 537 (Mese) e 549 (Spazi, oggi con `calendar` al suo posto in `src/components/spazi/model.ts`) chiedono la stessa icona con lo stesso nome: con questa PR la trovano già nello sprite. Questa issue non cambia Spazi.

## 2. Righe dei compleanni e delle ricorrenze

### 2.1 Cosa c'è in ogni riga

Le righe A–D del requisito sono `li.riga-notifica` come le altre:

- inizio: `span.icona-riquadro` (senza `--insieme`) con `cake`;
- testo: `p.riga-notifica__testo` con `id` da `rowTextId`, «Nuova. » nascosto se non letta, solo `{nome}` / `{chi}` in `<b>`. Nessun `.t-allerta`: un compleanno vicino non è urgente (il rosso solo per errori e urgente);
- fine: `.riga-notifica__ora` (di solito «9:00»);
- punto «Nuova» (`.is-nuova::after`) come le altre.

B, C, D finiscono qui: nessun `.riga-notifica__azioni`. A ha le azioni del §2.2.

### 2.2 Le azioni di A: la scheda di cc1-05 diventa una riga

In `cc1-05` l'avviso è una scheda a sé con titolo, frase e due bottoni. Nella pagina diventa una riga dell'elenco: il titolo e la data diventano la frase della riga (testi del requisito), la seconda frase sulla lista non c'è (decisione 2 del coordinatore), i bottoni vanno in `.riga-notifica__azioni` sotto il testo, come «Fatto» e «Apri».

| Ordine | Bottone            | Componente                                                                  | Classi                        |
| ------ | ------------------ | --------------------------------------------------------------------------- | ----------------------------- |
| 1      | «Prepara la lista» | `Button variant="secondary" small href="/figli/{id}/lista-desideri"` (link) | `.btn-secondary.btn--piccolo` |
| 2      | «Dopo»             | `Button variant="link" loading={…} inactive={!online}` (`button`)           | `.btn-link`                   |

- Entrambi con `aria-describedby` = `id` del testo della riga. Nome accessibile = testo visibile, niente `aria-label` (axe `label-content-name-mismatch`, LEZIONI).
- **«Prepara la lista» è `secondary`, non quieto come nella tavola.** In `cc1-05` il bottone è grigio pieno (`.btn-quieto`), ma nella pagina di oggi tutti i secondi bottoni delle righe («Apri», «Vedi l'impegno») sono `.btn-secondary.btn--piccolo`. Nella stessa lista vale la regola della pagina. «Dopo» sottolineato come nella tavola.
- **Nessuna icona** nei due bottoni (la tavola non ne ha).

### 2.3 CSS condiviso: `.riga-notifica` e `.riga-notifica__azioni`

Oggi `.riga-notifica__azioni` è `display: flex; gap: var(--space-2)` con l'allineamento predefinito (`stretch`). Con un `.btn-link` (`min-height: var(--size-tocco)`, 44) accanto a un `.btn--piccolo` (`min-height: var(--size-controllo)`, 40), il secondo verrebbe stirato a 44 px. Due righe aggiunte alla regola esistente, con il commento `/* #715 */`:

```css
.riga-notifica__azioni {
  display: flex;
  flex-wrap: wrap; /* #715: testo grande, due bottoni su due righe */
  align-items: center; /* #715: «Prepara la lista» resta 40, «Dopo» 44 */
  gap: var(--space-2);
  margin-top: var(--space-2);
}
```

E la colonna del testo della riga, che oggi è `1fr`, passa a `minmax(0, 1fr)` (regola #313; serve qui perché il titolo di una ricorrenza «Altro» è libero e può essere una parola lunga):

```css
.riga-notifica {
  grid-template-columns: var(--size-bottone-icona) minmax(
      0,
      1fr
    ) auto; /* #313, #715 */
}
```

Al 100% nessuna riga esistente cambia di un pixel: i loro bottoni hanno tutti la stessa altezza e stanno su una riga sola.

### 2.4 Stati della riga A

| Stato                         | Cosa si vede                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Con «Dopo»                    | `days_before = 30`, `snoozed_at` nullo, d ≥ 24: i due bottoni.                                                                                                                                                                                                                                                                                                                                    |
| Senza «Dopo»                  | Avviso a 23 giorni, già rimandato, d < 24: solo «Prepara la lista», allineato a sinistra dove sta sempre. Nessun segnaposto al posto di «Dopo», nessun testo che spiega perché manca.                                                                                                                                                                                                             |
| «Dopo» in corso               | `.btn-link.is-caricamento`: `.spinner` 16 px prima di «Dopo», testo a `--opacity-passato`, `aria-busy="true"` e `aria-disabled="true"` a piena opacità (regola `.is-caricamento[aria-disabled="true"]`), un secondo tocco non fa niente. Come «Riprova» negli altri avvisi. «Dopo» è l'ultimo della riga: si allarga a destra, «Prepara la lista» non si sposta. «Prepara la lista» resta attivo. |
| Riuscito                      | «Dopo» sparisce subito, senza animazione (anche senza riduzione del movimento: è un bottone che se ne va, non un elemento che si sposta). Fuoco su «Prepara la lista». Toast «Te lo ricordiamo tra una settimana.» senza icona e **senza «Annulla»**: non c'è una funzione che annulli il rinvio. La riga non cambia testo, resta dove sta.                                                       |
| Non più rimandabile (`55000`) | «Dopo» sparisce. Sotto la scheda della sezione `Alert variant="errore"`, icona `circle-alert`, «Questo avviso non si può più rimandare.», `tabIndex={-1}` e fuoco sull'avviso (il bottone che aveva il fuoco non c'è più), come «Questa cosa da fare non c'è più».                                                                                                                                |
| Errore di rete                | «Dopo» resta, con il fuoco. Sotto la scheda della sezione `Alert variant="errore"`, icona `wifi-off`, «Non siamo riusciti a rimandare l'avviso. Controlla la connessione e riprova.».                                                                                                                                                                                                             |
| Errore del server             | Come sopra, icona `circle-alert`, «Non siamo riusciti a rimandare l'avviso per un problema nostro. Riprova tra qualche minuto.».                                                                                                                                                                                                                                                                  |
| Avviso della sezione          | Uno per sezione, nello stesso posto degli errori di «Fatto» (`notices[section.key]`): uno nuovo sostituisce il vecchio; sparisce al tentativo successivo, come per «Fatto».                                                                                                                                                                                                                       |
| Senza rete                    | «Dopo» resta visibile, `aria-disabled="true"` (prop `inactive`), a `--opacity-disabilitato` come «Fatto»; il tocco non fa niente. In cima c'è già l'avviso offline della pagina. «Prepara la lista» resta com'è, come «Apri».                                                                                                                                                                     |
| Passaggio del mouse, premuto  | Le regole comuni: `.btn-secondary` da `--color-superficie` a `--color-carta`; `.btn-link` nessun cambio. Nessuno spostamento né ridimensionamento.                                                                                                                                                                                                                                                |
| Fuoco da tastiera             | Anello globale `--color-fuoco`, `--border-medio`, distanza `--space-half`, su ciascun bottone.                                                                                                                                                                                                                                                                                                    |
| Disabilitato                  | Non esiste: nessuno dei due bottoni è mai `disabled`.                                                                                                                                                                                                                                                                                                                                             |

Stati della pagina (caricamento, vuoto, errore di lettura) **non cambiano**: scheletri di `NotificationsLoading`, «Tutto tranquillo» con il testo di oggi (CA-21), `PageError` con «Riprova» (CA-22).

### 2.5 Telefono (390) e computer (1280)

- **390 px.** Colonna del testo della riga circa 224 px (342 di scheda, meno padding 2 × 16, riquadro 36, due spazi da 12, ora circa 26). «Prepara la lista» (circa 152) + 8 + «Dopo» (circa 48) = circa 208: stanno su una riga. Il testo «Tra 30 giorni **Sofia** compie 7 anni. Martedì 9 febbraio.» va su due o tre righe, come le altre.
- **1280 px.** La pagina centrata di oggi (`.pagina-desktop--centrata`, colonna 720): stessa riga, i bottoni restano a sinistra sotto il testo, niente si allarga. Nessuna differenza di disposizione dal telefono.
- **Testo al 200%.** Il testo va a capo; «Dopo» scende sotto «Prepara la lista» (`flex-wrap`, spazio `--space-2` anche in verticale); se serve, «Prepara la lista» va a capo dentro il bottone (`max-width: 100%` di `.btn-secondary`). Nessuno scorrimento orizzontale.

### 2.6 Chiaro e scuro

Nessun colore nuovo: tutto con i ruoli della tavolozza (#634), che cambiano da soli con `data-aspetto` e `prefers-color-scheme`.

| Segno                                                                    | Fondo                       | Chiaro  | Scuro   |
| ------------------------------------------------------------------------ | --------------------------- | ------- | ------- |
| testo della riga `--color-inchiostro-2`                                  | scheda `--color-superficie` | 5,86:1  | 8,04:1  |
| nome in `<b>` `--color-inchiostro`                                       | `--color-superficie`        | 15,76:1 | 13,49:1 |
| torta `--color-inchiostro`                                               | riquadro `--color-carta`    | 15,76:1 | 15,82:1 |
| «Prepara la lista», «Dopo» e il filo del secondario `--color-inchiostro` | `--color-superficie`        | 15,76:1 | 13,49:1 |
| anello `--color-fuoco`                                                   | `--color-superficie`        | 11,86:1 | 14,20:1 |
| punto «Nuova» `--color-allerta-pieno` (non testo, ≥ 3:1)                 | `--color-superficie`        | 6,54:1  | 3,17:1  |

Al buio il riquadro dell'icona (`--color-carta` su `--color-superficie`) è appena più scuro della scheda, come in tutte le righe a icona di oggi.

### 2.7 Accessibilità

- **Ordine del fuoco** in una riga A: «Prepara la lista», «Dopo», poi la riga dopo. Testo, icona e ora non prendono il fuoco. Dopo «Dopo» riuscito il fuoco va su «Prepara la lista»; con `55000` sull'avviso della sezione; con un errore resta su «Dopo».
- **Aree di tocco.** «Prepara la lista»: 40 di altezza, area di 44 con il `::before` di `.btn--piccolo`. «Dopo»: alto 44 (`--size-tocco`) e largo almeno 44 con il `::before` di `.btn-link`. Con `align-items: center` l'area di «Prepara la lista» sporge di 2 px sopra e sotto, quella di «Dopo» resta nei suoi 44: con 8 px tra i due non si sovrappongono, nemmeno quando vanno a capo.
- **Nomi.** «Prepara la lista» e «Dopo» da soli dicono poco: il testo della riga arriva con `aria-describedby` (CA-25). Esempio letto: «Dopo, pulsante. Tra 30 giorni Sofia compie 7 anni. Martedì 9 febbraio.».
- **Annunci.** Il toast si annuncia da sé (`ToastProvider`). L'avviso d'errore ha `role="alert"`.

## 3. Interruttore «Compleanni» nelle impostazioni

Decisione 3 del coordinatore: la riga 5c diventa visibile con questa issue. Non è specificata altrove (551 la nasconde). Dato: `notification_preferences.birthdays` (valore `birthdays` del tipo `notification_preference`, predefinito acceso, DB-11).

### 3.1 Se A18 (#551) è già unita: la riga 5c di `cb1-45`

- Posto: sezione «Nel riepilogo delle {19:00}», tra «Impegni cambiati dagli altri» (5b) e «Regali prenotati dalle liste» (5d), come la tavola. Al buio `accesso-profilo-impostazioni-p12-16/10`.
- `ListRow` 2.0 ferma (titolo 400) con `icon="cake"`, titolo «Compleanni», **nessuna riga sotto** (la tavola non ne ha), `trailing={<Toggle />}`. Misure, divisori e area di tocco come le altre righe della sezione (`551-impostazioni-grafica.md` §2).
- Nome dell'interruttore: «Compleanni». Stati come le altre righe (551 grafica §3): `aria-busy` mentre salva; errore → torna com'era e sotto la sezione «Non siamo riusciti a cambiare la notifica «Compleanni». Controlla la connessione e riprova.» (rete) o «Non siamo riusciti a cambiare la notifica «Compleanni» per un problema nostro. Riprova tra qualche minuto.» (server).
- Scheletro: una riga con interruttore in più nella sezione (cerchio 24, barra, capsula 44 × 26).
- Il CA-12 di #551 va aggiornato: «Compleanni» c'è, acceso, tra impegni cambiati e regali (lo riporta il coordinatore).

### 3.2 Se #715 arriva prima di A18: la scheda di oggi

`NotificationSettings` (vecchia scheda con cinque interruttori) prende una sesta riga, stessa struttura delle altre: `span.icona-riquadro` con `cake`, `riga-lista__titolo` «Compleanni», nessuna `riga-lista__info`, `Toggle` con `aria-label` «Compleanni». **Posto: dopo «Spesa» e prima di «Liberi insieme»**, lo stesso ordine relativo di `cb1-45` (spesa, poi compleanni). Errori con i testi di §3.1, che sono già quelli della scheda (`errorText`). Decisione del designer, modificabile da Francesco; A18 poi la sposta nella sua sezione.

## 4. Componenti e richiesta condivisa

Nessun componente nuovo. Nella richiesta condivisa già prevista dal requisito (`richiesta-condivisa` su #715):

1. `cake` in `icon-paths.ts` (§1);
2. le due righe di `.riga-notifica__azioni` e la colonna `minmax(0, 1fr)` di `.riga-notifica` in `src/app/components.css` (§2.3);
3. nessun token nuovo, nessuna variante nuova di `Button`, `Alert`, `Toast`.

Skill aggiornata: `riferimento/componenti.md` («Pezzi comuni di Notifiche e Ricerca») e `riferimento/registro.md`.

## 5. Punti per il coordinatore (non bloccanti)

1. **«Prepara la lista» dopo il compleanno.** Con il requisito un avviso A a 23 giorni resta nell'elenco fino a 7 giorni dopo la data e tiene «Prepara la lista» anche quando il testo dice «Sofia ha compiuto 7 anni ieri.». Graficamente non è un problema; se si preferisce toglierlo per d < 0, è una riga del requisito.
2. **Torta di Fable** (una candela) fuori da Lucide: si usa `cake` (§1). Nessuna proposta aperta, a meno che Francesco non la chieda.
