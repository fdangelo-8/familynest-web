# Proposta · Mese del calendario: puntini e segni leggibili al sole

Designer, 21/12/2026, da #539 (A6). **Approvata da Francesco il 21/12/2026** (#970, opzione A: tutti e tre i punti). È nella specifica, `docs/specifiche/539-calendario-mese-grafica.md` §2.6, con i valori e i contrasti; questo file resta solo come storia.

## Cosa non va

Nel mese tre segni stanno sotto 3:1 sul bianco, la soglia di WCAG 1.4.11 per i segni che servono a capire:

- i puntini delle persone di 6 px, senza contorno: menta (Sofia) 1,79:1, ambra (Biscotto) 2,17:1, glicine (Laura) 2,22:1, corallo (Marco) 2,79:1;
- il quadrato «niente scuola», `#E2E9E5` sul bianco: 1,23:1;
- il fondo giallo «Liberi insieme», `#FCEFC0`: 1,15:1.

Il nome di ogni giorno e la sezione del giorno scelto dicono tutto per esteso, quindi nessuno resta senza l'informazione. Ma il mese serve a guardare il calendario di colpo, anche al sole o con la luminosità bassa: lì un puntino menta di 6 px e un quadrato quasi bianco si perdono. La pagina di oggi aveva un filo grigio attorno ai punti (#189); il disegno nuovo l'ha tolto.

## Cosa cambierei

1. **Puntini.** Prima: tondo di 6 px del colore della persona. Dopo: stesso tondo con un filo interno di 1 px `--color-filo-campo` (3,19:1), come i punti di oggi. Il colore della persona resta riconoscibile.
2. **Quadrato «niente scuola».** Prima: quadrato pieno `--color-scelta-tenue`. Dopo: stesso fondo con un filo di 1 px `--color-filo-campo`, così la forma quadrata si vede anche quando il grigio non si vede. Nella legenda lo stesso filo.
3. **Giallo «Liberi insieme».** Prima: disco `--color-insieme`. Dopo: disco con un filo di 1 px `--color-insieme-bordo` (`#A38009`, oltre 3:1), lo stesso filo che il giallo ha già nelle altre pagine.

Nessun colore nuovo: solo token che ci sono già. Le misure non cambiano.

## Perché

Il mese è la vista per scegliere il giorno libero o capire quando manca la scuola: deve reggere un'occhiata veloce, non solo la lettura con il lettore di schermo. Tre fili sottili non cambiano il carattere delle tavole di Fable.
