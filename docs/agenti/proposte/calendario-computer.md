# Proposta ritirata · Calendario sul computer: strisce del fine settimana col testo grande

Designer, 22/12/2026, da #671 (A4c). **Ritirata lo stesso giorno, prima di arrivare a Francesco: non serve una `proposta-design`.**

La proposta voleva allargare le strisce del fine settimana col testo grande, perché «dom» al 200% non sta in 44 px. Quel caso però non si presenta mai.

- L'area del contenuto è larga al massimo 1136 px (`--size-contenuto-max`, F5 §1). La griglia con le strisce c'è solo fino a 40rem, quindi fino al testo al 177% circa. Al 200% si vede sempre l'elenco di A4.
- Misurato con Figtree, «dom» 400 è largo 2,02 em: 36 px al 150% e 43 px al 177,5%, che è il massimo raggiungibile. Sta sempre nei 44 px della striscia.

Le strisce restano larghe 44 px come nella tavola `docs/design/computer/calendario-p12-16/02` (risposta 177). Dettagli nel §4.4 di `docs/specifiche/671-calendario-computer-grafica.md`.
