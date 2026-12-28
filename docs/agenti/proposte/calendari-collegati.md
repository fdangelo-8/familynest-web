# Proposta · Calendari collegati: la visibilità dentro la riga del calendario (A12 #545)

Designer, 28/12/2026. Proposta, non approvata: lo sviluppo di A12 segue `cb1-39` e la specifica `docs/specifiche/545-calendari-collegati-grafica.md`.

## Il problema

Nella pagina di un account (`cb1-39`) c'è un solo blocco «Come si vede «Lavoro»» per tutti i calendari. Per cambiare la visibilità di «Personale» bisogna toccare la riga «Personale» fuori dall'interruttore. Niente nella pagina dice che la riga si tocca: niente freccia, niente fondo, niente frase. Chi ha due calendari accesi rischia di pensare che la scelta valga per tutti e due, oppure di cambiare «Lavoro» credendo di cambiare «Personale».

## Prima

Righe con l'interruttore; sotto, un blocco con l'etichetta che nomina il calendario e due segmenti. La riga scelta non si distingue dalle altre.

## Dopo (due strade, una basta)

- **A · Valore nella riga.** Ogni calendario acceso ha a destra, prima dell'interruttore, il valore attuale scritto in grigio («Titolo» o «Occupato»), come le scelte veloci delle righe 2.0 (`telefono.md`, «Righe con freccia sottile B»). Un tocco sul valore apre un foglio piccolo con le due schede «Con il titolo» / «Solo «occupato»» (`ChoiceGroup`, F4b). Il blocco sotto l'elenco sparisce.
- **B · Un blocco per calendario.** Sotto l'elenco, un blocco «Come si vede …» per ogni calendario acceso, uno dopo l'altro. Più lungo, ma senza gesti da scoprire.

Consiglio A: la pagina resta corta, la scelta sta accanto a ciò che cambia, e i segmenti tornano a fare solo da «cambio di vista», come dice la regola di F4b.

## Cosa cambia per lo sviluppo

Con A spariscono `ListRow selected`/`onSelect` (P4) e il blocco con l'etichetta; serve un foglio con `ChoiceGroup`. I testi della riga sotto il titolo restano. Nessun dato nuovo.
