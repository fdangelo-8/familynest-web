---
name: privacy-e-dati-minori
description: Regole di privacy FamilyNest per dati di famiglie e bambini (GDPR, minori). Usala quando scrivi requisiti, schema dati, codice o revisioni che riguardano dati personali, profili dei figli, condivisione, log, analytics o cancellazione account.
---

# Privacy e dati dei minori

FamilyNest tratta dati di famiglie con bambini piccoli. Un errore qui non è un bug estetico: è un danno reale e un problema legale (GDPR, dati di minori). Nel dubbio si sceglie l'opzione più protettiva e si segnala a Francesco.

## Principi

1. **Minimizzazione:** si raccoglie solo ciò che serve a una funzione visibile all'utente. Ogni nuovo campo personale va giustificato nel requisito.
2. **Isolamento per nucleo:** un dato familiare è visibile solo ai membri di quel nucleo. Nessuna eccezione senza decisione esplicita di Francesco.
3. **I bambini non sono utenti:** i profili dei figli sono dati gestiti dagli adulti del nucleo. Nessun account, email o login per i minori.
4. **Trasparenza:** l'utente sa cosa condivide e con chi prima di farlo.
5. **Diritto all'oblio:** cancellare l'account deve cancellare davvero.

## Profili dei figli: campi ammessi

- Nome o soprannome, data di nascita (o solo anno), colore/avatar, note libere brevi.
- Scuola: nome della scuola, classe, orario; maestra: nome, materia, telefono (decisione D1 di Francesco).
- Taglie (scarpe, vestiti, pigiama).
- **Non** si raccolgono: codice fiscale, documenti, indirizzo della scuola, **qualsiasi dato sanitario** (pediatra, certificati medici, allergie, diagnosi, farmaci, vaccini), foto del volto per impostazione predefinita, posizione.
- Le decisioni di Francesco in `docs/mockup/DECISIONI.md` prevalgono sul mockup: la sezione Salute del profilo figlio e il campo Pediatra non si sviluppano.
- Se un requisito chiede uno di questi dati, l'analista lo segnala come domanda bloccante a Francesco.

## Condivisione

- Invitare qualcuno nel nucleo è un'azione esplicita, con conferma e chiara indicazione di cosa vedrà.
- Gli inviti scadono e si possono revocare.
- Nessun contenuto del nucleo è pubblico o accessibile tramite link senza login, **con due sole eccezioni**, decise in `docs/mockup/DECISIONI.md`:
  - la lista desideri pubblica, alle condizioni di D2 (codice casuale ≥128 bit, scadenza e disattivazione, solo nome del figlio, occasione e idee regalo, `noindex`);
  - la pagina dell'aiutante (nonni e babysitter), alle condizioni di D9 (codice casuale ≥128 bit solo nel percorso, scadenza di al massimo 13 mesi e spegnimento, solo gli impegni affidati dei prossimi 7 giorni, mai dati dei profili, `noindex`, `no-referrer`, `no-store`, solo `POST`).

  Nessun'altra pagina pubblica senza nuova decisione di Francesco.

- Le proposte di «Proponi qualcosa» (D10) non sono pubbliche: dopo la lettura del team le vedono solo gli utenti con un account, senza il nome dell'autore né il suo Nest, con voti anonimi. Quelle non pubblicate le vede solo l'autore.

## Prima del lancio

- La lista desideri pubblica non va online finché la pagina `/privacy` non ha la sezione «chi regala».
- «Segnala» delle proposte resta nascosto finché non c'è una mail di contatto.

## Log, errori e analytics

- Mai scrivere nei log, nei messaggi di errore o negli eventi analytics: nomi dei figli, date di nascita, email, testi liberi inseriti dall'utente, token.
- Negli analytics si usano solo identificativi anonimi ed eventi generici (es. `event_created`), mai contenuti.
- I messaggi di errore all'utente non mostrano dettagli tecnici o dati di altri.

## Cancellazione

- La cancellazione dell'account rimuove l'utente da tutti i nuclei; un nucleo senza più membri viene cancellato con tutti i suoi dati (`on delete cascade`).
- Nessun "soft delete" di dati personali senza scadenza documentata.

## Checklist per il revisore

- [ ] Nessun nuovo dato personale non previsto dal requisito
- [ ] Ogni nuova tabella ha `household_id` e RLS con test di isolamento
- [ ] Nessun dato personale in log, errori, analytics, URL o query string
- [ ] Nessun dato di minori oltre ai campi ammessi
- [ ] Azioni di condivisione esplicite e reversibili
- [ ] Nessun dato sanitario di minori, in nessuna forma
- [ ] Pagina pubblica della lista desideri conforme a tutte le condizioni D2
- [ ] Pagina dell'aiutante conforme a tutte le condizioni D9
