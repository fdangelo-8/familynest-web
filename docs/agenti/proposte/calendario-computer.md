# Proposta · Calendario sul computer: strisce del fine settimana col testo grande

Designer, 22/12/2026, da #671 (A4c) e dal test visivo della PR #908. **Non è nella specifica**: lo sviluppo resta fedele alla tavola `docs/design/computer/calendario-p12-16/02` (strisce di 44 px, risposta 177) finché Francesco non decide.

## Cosa non va

Col pannello aperto sabato e domenica sono strisce larghe 44 px, con il giorno breve e il numero (12 px). Con il testo del sistema al 200% le lettere diventano 24 px: «sab» ci sta, «dom» è largo circa 48 px e va a capo dentro la parola («do» / «m»). La regola della #327 lo accetta, ma si legge male proprio nel punto in cui serve capire a colpo d'occhio quale giorno è chiuso.

Succede solo su schermi larghi (da circa 1840 px) con il testo al 200%: sotto, la settimana passa già all'elenco di A4.

## Cosa cambierei

- **Prima:** striscia larga sempre `--size-tocco` (44 px).
- **Dopo:** striscia larga `max(var(--size-tocco), 2.25rem)`. Al 100% resta 44 px (2.25rem = 36 px), quindi la tavola e CA-16 non cambiano di un pixel; al 150% è 54 px, al 200% 72 px, e «dom» resta intero. Le cinque colonne dei giorni perdono al massimo 56 px in tutto, solo col testo grande.

## Perché

Il fine settimana chiuso deve restare riconoscibile anche per chi usa il testo grande. Nessun colore o token nuovo: cambia solo la larghezza, e solo quando il testo cresce.
