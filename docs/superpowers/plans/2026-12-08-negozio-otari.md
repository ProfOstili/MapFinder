# Negozi di Otari e ordini – piano di realizzazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** negozio di Otari nell'app: catalogo generato dai manuali, merce che cambia ogni settimana di gioco,
acquisti e ordini con conferma registrati nel bottino, ordini legati all'orologio, merce mostrata sulla TV.

**Architecture:**
- Uno script Python nella cartella dati genera `negozi.json`: negozi, oggetti e schede. Non va in git.
- Un modulo puro `js/negozio.js` (senza DOM, provato con Node) contiene la merce della settimana, gli
  acquisti e gli ordini.
- `master.js` aggiunge il pulsante 🛒, la finestra Negozio, le conferme e gli avvisi; `giocatori.js`
  disegna il riquadro della merce.

**Tech Stack:** JavaScript ES modules nel browser, BroadcastChannel, Canvas 2D; Node per i test;
Python + pack JSON di Pathforge per il catalogo.

**Spec:** `docs/superpowers/specs/2026-12-08-negozio-otari-design.md`

## Global Constraints

- Nessun testo dei manuali o dell'avventura in git. `negozi.json` e `negozi.py` stanno in `MapFinder-dati/`.
  Il PDF dell'avventura ha una filigrana con dati personali: non va mai riportata.
- I pack di Pathforge (`D:\CLAUDE\Progetto_Pathforge\dati\pack\*.json`) si leggono e non si modificano.
- Solo oggetti comuni. In vendita: monouso fino al 10°, permanenti fino al livello del negozio.
  Da ordinare: qualunque livello, fino a `limiteOrdini` (predefinito 10, da 1 a 20).
- Merce a rotazione per negozio: 6 + livello del negozio. Il peso dimezza ogni 2 livelli (peso = 2^(−livello/2)).
  Quantità: monouso 1d4, permanenti 1.
- Settimana di gioco: da Lunadì a Soledì.
- Consegna: fino al 5° livello 1d4 giorni, oltre il 5° 7 giorni. Prezzo dell'ordine: pieno + 10%.
- Ogni acquisto e ogni ordine passa da una conferma. I soldi restano sulle schede: l'app mostra solo
  il promemoria "Togli <totale> dalla scheda di <eroe>".
- "Chi compra" = personaggi del gruppo (`stato.autori`, `js/gruppo.js`) più "Nuovo nome…".
- Categorie, in quest'ordine. Gli id servono al codice:
  - `armi`: Armi
  - `armature`: Armature e scudi
  - `munizioni`: Munizioni
  - `pozioni`: Pozioni ed elisir
  - `alchemici`: Alchemici
  - `pergamene`: Pergamene
  - `bacchette`: Bacchette
  - `talismani`: Talismani
  - `rune`: Rune
  - `magici`: Oggetti magici
  - `equipaggiamento`: Equipaggiamento
- Test: il repo non ha un sistema di test. I test del modulo puro vanno in `test/negozio.test.mjs` e si
  lanciano con `node test/negozio.test.mjs`.
- Prova dell'interfaccia: pagina temporanea `MapFinder-dati/prova.html`, copia di `index.html` con
  `../` davanti a css, manifest e icone, e con `<script src="estrazione-av/strumenti/finta_cartella.js">`
  prima di `../js/master.js`. Nell'app si sceglie "Scegli un'altra cartella…". La pagina si cancella
  dopo la prova.

## Review Focus

- Orologio riportato indietro (cursore trascinato o data iniziale cambiata): la merce non si rifà se la
  settimana è *minore* di quella salvata, e gli ordini già avvisati non si avvisano di nuovo
  (test nel Task 2).
- `negozi.json` assente o mappa diversa da Otari: niente pulsante, niente errori, e il controllo della
  settimana non si rompe (prova nel Task 3).
- Catalogo rigenerato con id cambiati: la merce salvata con id sconosciuti si ignora. Gli ordini restano
  visibili e consegnabili perché hanno nome e prezzo propri (test nel Task 2).
- Quantità chiesta maggiore dei pezzi rimasti: l'acquisto si rifiuta (test nel Task 2; il campo
  "Quanti?" ha `max` nel Task 4).
- TV aperta dopo che la merce è già mostrata: al `ciao` riceve subito il riquadro (prova nel Task 5).

---

### Task 1: catalogo `negozi.json` (cartella dati, non in git)

**Files:**
- Create `MapFinder-dati/estrazione-av/strumenti/negozi.py` (importa le funzioni di `oggetti.py`).
- Create `MapFinder-dati/estrazione-av/strumenti/controlla_negozi.py`.
- Output `MapFinder-dati/MapFinder/avventure/av/negozi.json`.

**Interfaces – Produces** (formato di `negozi.json`):

```
{ "negozi":  [{ "id", "nome", "area", "livello", "png", "categorie": [id…], "limiti": {categoria: [valori del campo Categoria]}?, "tradizioni": [..]? }],
  "oggetti": [{ "id", "nome", "variante", "livello", "prezzo", "prezzoMr", "categoria", "tratti", "monouso",
                "base", "negozi": [id…], "ordinabile": [id…], "scheda" }],
  "schede":  { schedaId: { "nome", "tratti", "paragrafi", "fonte" } } }
```

- `id` è stabile: slug di nome + variante, più il grado per pergamene e bacchette.
- `scheda` punta alla voce del pack (o all'incantesimo, per pergamene e bacchette), così il testo non si
  ripete per ogni variante.

**Negozi** (livelli e PNG dalle pagine 12–16 dell'avventura; `area` = id `L…` cercato per nome in
`otari/aree.json`). La traduzione delle merci in categorie è un'approssimazione, *scelta di Claude*:
- **Meraviglie di Wrin (5):** equipaggiamento, bacchette, magici, pozioni, talismani.
- **Lame per Radure (5):** armi, armature.
- **Guarnigione di Otari (4):** armi, armature, munizioni, rune, talismani.
- **Mercato di Otari (2):** equipaggiamento, armi, armature.
  - limiti: armi solo `Arma semplice`; armature solo `Armatura leggera` e `Senz'armatura`, più gli scudi.
- **Botti del Corvo (4):** alchemici, pozioni, pergamene.
  - tradizioni: divina.
- **Storie Bizzarre (4):** pergamene.
  - tradizioni: arcana, occulta.
- **Angolino del Furfante (5):** alchemici, equipaggiamento.
- **Biblioteca del Fiore dell'Alba (5):** pozioni, pergamene, magici.
  - tradizioni: divina.
  - sempre presenti: le quattro armi preferite +1 indicate dall'avventura (pag. 16). Prezzo = runa di potenziamento +1
    più l'arma base; livello 2.
- **Stagno dell'Anello di Pietre (4):** pergamene, magici, equipaggiamento.
  - tradizioni: primeva.

**Regole dello script:**
- Pergamene e bacchette solo al grado base dell'incantesimo, esclusi i trucchetti.
  - Pergamena: livello 2 × grado − 1, prezzo da `PREZZO_PERGAMENA`.
  - Bacchetta: livello e prezzo dalla voce "BACCHETTA MAGICA" per quel grado.
- `base` = vero per oggetti non `MAGICO` e non `ALCHEMICO` nelle categorie armi, armature, munizioni ed
  equipaggiamento, e per i "sempre presenti".
- Oggetti senza prezzo leggibile: si scartano e si contano.

- [ ] Scrivi `controlla_negozi.py`. Deve verificare su `negozi.json`:
  - ogni `categoria` è nell'elenco dei Global Constraints;
  - nessun `tratti` contiene NON COMUNE, RARO o UNICO;
  - per ogni oggetto e ogni negozio in `negozi`: se `monouso`, `livello ≤ 10`, altrimenti
    `livello ≤ negozio.livello`; e la categoria è nelle categorie del negozio;
  - `prezzoMr > 0`;
  - gli `id` sono unici e ogni `scheda` esiste in `schede`;
  - "Elisir della vita (minore)" è in vendita alla Botti del Corvo;
  - una pergamena divina di grado 1 è ordinabile alla Biblioteca;
  - stampa, per ogni negozio, il numero di oggetti base e a rotazione.
- [ ] Lancialo prima di `negozi.py`: deve fallire perché il file non c'è.
- [ ] Scrivi `negozi.py` ed eseguilo con il venv e `python -I`.
- [ ] Rilancia `controlla_negozi.py`: tutto ok. Ogni negozio deve avere almeno un oggetto a rotazione.
- [ ] Niente commit: è tutto nella cartella dati. Aggiungi una riga per `negozi.json` alla tabella di
  `D:\CLAUDE\MapFinder\CLAUDE.md`.

### Task 2: modulo `js/negozio.js`

**Files:**
- Create `js/negozio.js` e `test/negozio.test.mjs`.
- Modify `sw.js` (aggiungi `js/negozio.js`) e `docs/formato-dati.md` (`negozi.json` e `stato.negozio`, con
  `avvisato`).

**Interfaces – Consumes:**
- `momento(tempo)` da `orologio.js`: per `anno`, `mese` (da 0) e `giorno`.
- `oggi()` da `diario.js`.
- `formattaMo(mo)` da `bottino.js`.

**Interfaces – Produces:**
- `CATEGORIE: {id, nome}[]` (11, nell'ordine dei Global Constraints).
- `assicuraNegozio(stato) -> {settimana: number|null, merce: [], ordini: [], limiteOrdini: 10}`.
- `numeroSettimana(tempo) -> number`.
  - `giorni = Date.UTC(anno − 2700, mese, giorno) / 86400000`
  - risultato: `Math.floor((giorni − 4) / 7)` (il 5/1/1970 era un lunedì).
- `estraiMerce(catalogo, rnd = Math.random) -> [{id, negozio, quantita}]`.
- `aggiornaSettimana(stato, catalogo, tempo, rnd) -> boolean`.
  - Rifà la merce se `settimana` è null o minore della settimana corrente.
  - Restituisce vero se l'ha rifatta.
- `nuovaMerce(stato, catalogo, tempo, rnd)`: rifà sempre la merce (pulsante "Nuova merce").
- `merceInVendita(catalogo, statoNegozio) -> [{oggetto, negozio, quantita}]`.
  - La merce base è per ogni negozio in `oggetto.negozi`, con `quantita` null.
  - Gli id sconosciuti e le quantità a 0 si ignorano.
- `ordinabili(catalogo, statoNegozio) -> [{oggetto, negozi: [negozio…]}]`.
  - Solo `livello ≤ limiteOrdini`, `ordinabile` non vuoto e oggetti non in vendita questa settimana.
  - Negozi ordinati per livello decrescente.
- `giorniConsegna(livello, rnd) -> number`.
- `prezzoOrdineMr(prezzoMr) -> Math.round(prezzoMr * 1.1)`.
- `testoPrezzo(mr) -> string` (`formattaMo(mr / 100)`).
- `compra(stato, catalogo, {id, negozio}, quantita, chi) -> vocebottino | null` (null se i pezzi non bastano).
  - Voce: `{chiave: 'acquisto/<id unico>', origine: 'acquisto', catalogo: id, mappa: 'otari', area: negozio.area,
    nome, variante, livello, prezzo, quantita, chi, identificato: true, preso: oggi(), rif: []}`.
- `ordina(stato, oggetto, negozio, chi, minutiOra, giorni) -> ordine`.
  - Ordine: `{id, oggetto: id, nome, negozio: negozio.id, chi, prezzo, ordinatoA, arrivoA: minutiOra + giorni*1440,
    consegnato: false, avvisato: false}`.
- `ordiniDaAvvisare(stato, minutiOra) -> ordine[]`: ordini non consegnati e non avvisati con `arrivoA ≤ minutiOra`.
- `consegna(stato, catalogo, idOrdine) -> vocebottino`.
- `annullaOrdine(stato, idOrdine)`.

**Test** (in `test/negozio.test.mjs`, con un catalogo finto: 2 negozi di livello 2 e 5, una dozzina di
oggetti tra base, monouso e permanenti, e un `rnd` deterministico tipo LCG):

- [ ] Scrivi i test:
  - `numeroSettimana`:
    - `{dataIniziale:'4721-04-01', minuti:0}` (Votodì) e minuti 3·1440 (Soledì 4 Gozran): stesso numero;
    - minuti 4·1440 (Lunadì 5 Gozran): numero + 1.
  - `estraiMerce`:
    - per negozio, min(6 + livello, oggetti a rotazione) voci senza id ripetuti;
    - nessun oggetto `base`;
    - quantità tra 1 e 4 per i monouso, 1 per i permanenti;
    - su 200 estrazioni con un `rnd` deterministico, il livello medio estratto è minore della media
      degli oggetti disponibili.
  - `aggiornaSettimana`:
    - stessa settimana: falso, merce identica;
    - +3 settimane: vero una volta, poi falso;
    - settimana minore: falso, merce identica.
  - `merceInVendita`:
    - contiene la merce base con `quantita` null;
    - ignora un id che non esiste nel catalogo e le quantità 0.
  - `ordinabili`:
    - esclude `livello > limiteOrdini` e gli oggetti in vendita;
    - negozi in ordine di livello decrescente.
  - Consegna e prezzo:
    - `giorniConsegna(5, () => 0)` vale 1, `giorniConsegna(5, () => 0.99)` vale 4;
    - `giorniConsegna(6, rnd)` vale 7;
    - `prezzoOrdineMr(1000)` vale 1100.
  - `compra`:
    - i pezzi scendono e la voce ha chiave `acquisto/…`, `origine: 'acquisto'`, `identificato: true`;
    - due acquisti uguali danno due voci distinte;
    - quantità maggiore dei pezzi rimasti: null, niente cambia.
  - Ordini:
    - `ordina` imposta `arrivoA` a ora + giorni·1440;
    - `ordiniDaAvvisare` lo trova esattamente ad `arrivoA`, non prima;
    - dopo `avvisato = true` non lo trova più, nemmeno con l'orologio riportato indietro e poi avanti;
    - `consegna` aggiunge al bottino e segna `consegnato`, anche se l'id dell'oggetto non è più nel
      catalogo;
    - `annullaOrdine` lo toglie.
  - `assicuraNegozio({})` restituisce i valori predefiniti.
- [ ] `node test/negozio.test.mjs`: deve fallire perché il modulo non c'è.
- [ ] Implementa `js/negozio.js`. L'estrazione pesata senza ripetizioni pesca un oggetto alla volta in
  proporzione al peso e lo toglie dal mucchio.
- [ ] `node test/negozio.test.mjs`: tutto verde.
- [ ] Commit: `js/negozio.js`, `test/negozio.test.mjs`, `sw.js`, `docs/formato-dati.md`.

### Task 3: pulsante 🛒 e finestra Negozio (sola consultazione)

**Files:**
- Modify `js/dati.js`: `caricaNegozi(cartellaAvventura)` legge `negozi.json` e restituisce null se manca,
  come `caricaOggetti`.
- Modify `js/master.js`, `index.html` e `css/stile.css`.

**Interfaces – Consumes:** Task 2. **Produces:**
- `app.negozi` (il catalogo, o null);
- `apriNegozio()`;
- `aggiornaNegozio()`, chiamata da `tempoCambiato`;
- `apriSchedaCatalogo(oggetto)`.

- [ ] Carica `app.negozi` accanto a `app.oggetti` in `apriMappa`.
- [ ] Pulsante `#apriNegozio` "🛒 Negozio" nella prima riga, dentro `#salvataggio` prima di `#pulsantiMappe`.
  Si vede solo se `app.def?.id === 'otari'` e `app.negozi` esiste.
- [ ] `aggiornaNegozio()`: se `app.negozi` esiste, chiama
  `aggiornaSettimana(app.stato, app.negozi, tempo(), Math.random)`. Se restituisce vero e non era la prima
  estrazione: `avviso('🛒 Nuova merce a Otari')` e salvataggio. Va chiamata anche alla fine di `apriMappa`.
- [ ] `<dialog id="dlgNegozio">`:
  - in alto: "Settimana di <Lunadì … >", "Nuova merce" (con `confirm`), interruttore "Mostra sulla TV"
    (si collega nel Task 5);
  - schede per categoria con il numero di oggetti, più le schede "Ordina" e "Ordini" (riempite nel Task 4);
  - filtro per negozio ("Tutti i negozi") e campo di ricerca;
  - righe: nome e variante, livello, prezzo, negozio, pezzi (vuoto per la base), 📘, "Compra" (collegato
    nel Task 4).
- [ ] `apriSchedaCatalogo(o)`: usa `dlgMostro`/`corpoMostro` come `apriOggetto`, con la scheda presa da
  `app.negozi.schede[o.scheda]`.
- [ ] Menu ☰, sezione dell'orologio: campo "Livello massimo degli ordini" (1–20) su `stato.negozio.limiteOrdini`.
- [ ] Prova con `prova.html`:
  - sulla mappa di Otari il pulsante c'è, su Livello 1 no;
  - le schede mostrano i conteggi e il 📘 apre la scheda;
  - con "Giorno dopo" premuto 7 volte compare "Nuova merce a Otari";
  - rinominando di nascosto `negozi.json` il pulsante sparisce, senza errori in console.
- [ ] Commit: `js/dati.js`, `js/master.js`, `index.html`, `css/stile.css`.

### Task 4: acquisti, ordini e arrivi

**Files:** Modify `js/master.js`, `index.html` (dialogo di conferma `#dlgConfermaNegozio`) e `css/stile.css`.

**Interfaces – Consumes:**
- da Task 2: `compra`, `ordina`, `ordinabili`, `giorniConsegna`, `prezzoOrdineMr`, `ordiniDaAvvisare`,
  `consegna`, `annullaOrdine`, `testoPrezzo`;
- `selettorePossessore` (già in `master.js`).

- [ ] **Compra.** Conferma con oggetto, negozio, prezzo unitario e totale, "Quanti?" e "Chi compra?".
  - "Quanti?" ha `min` 1 e `max` uguale ai pezzi rimasti (20 per la base). Il totale si aggiorna mentre
    cambia.
  - Confermando: `compra(...)`, salvataggio, `avviso('Togli <totale> dalla scheda di <eroe>')`.
- [ ] **Ordina.**
  - Elenco di `ordinabili` con ricerca. Selettore del negozio se ce n'è più d'uno; di predefinito il primo.
  - Prima della conferma si tirano i giorni con `giorniConsegna`. La conferma mostra prezzo + 10%,
    giorni e data d'arrivo scritta con `testoData`.
  - Annullando la conferma non si salva nulla.
- [ ] **Ordini.**
  - In corso: data d'arrivo e "Annulla", con `confirm` e promemoria di restituire i soldi.
  - Arrivati: "Consegna".
- [ ] **Arrivi.** In `tempoCambiato`, per ogni ordine di `ordiniDaAvvisare(stato, tempo().minuti)`:
  - avviso "📦 È arrivato <oggetto> per <eroe> alla <negozio>";
  - `avvisato = true` e salvataggio;
  - segnalino sul pulsante 🛒 finché ci sono ordini arrivati e non consegnati.
- [ ] **Bottino.**
  - Per le voci con `origine === 'acquisto'`, il selettore "chi" offre "— togli dal bottino —" al posto
    di "— nella stanza —". Toglierle chiede conferma e tocca solo quella voce, cercata per `chiave`.
  - Il 📘 delle voci con `catalogo` apre `apriSchedaCatalogo`.
- [ ] Prova con `prova.html`:
  - comprare 2 pezzi riduce i pezzi e il bottino mostra la voce a nome dell'eroe;
  - due acquisti danno due voci;
  - un ordine di livello 3 arriva entro 4 giorni (con "Giorno dopo"), l'avviso compare una volta e
    "Consegna" lo mette nel bottino;
  - rinominare l'eroe dal menu ☰ aggiorna l'ordine.
- [ ] Commit.

### Task 5: merce sulla TV

**Files:** Modify `js/master.js`, `js/giocatori.js` e `css/stile.css` (se serve).

**Interfaces – Produces:** messaggio
`{tipo: 'negozio', negozio: {aperto, categoria, settimana, pagina, pagine, righe: [{nome, livello, prezzo, negozio, quantita}]}}`.

- [ ] Master: `inviaNegozio()` parte quando:
  - si accende o spegne "Mostra sulla TV";
  - cambia la categoria, il filtro o la pagina (‹ › nella finestra, 12 righe per pagina);
  - si fa un acquisto;
  - si chiude `dlgNegozio` (con `aperto: false`).

  Al messaggio `ciao` della TV rimanda anche il negozio.
- [ ] TV: con `aperto` vero disegna sopra la mappa (dopo nebbia e fascia) un riquadro scuro centrato:
  - titolo "🛒 Otari — <categoria>" e data;
  - righe: nome, livello, prezzo, negozio, con caratteri grandi;
  - "pagina x di y" se `pagine > 1`.

  Niente schede e niente ordini.
- [ ] Prova con `prova.html` e la TV in una seconda scheda (`/giocatori.html`):
  - il riquadro compare e cambia categoria;
  - aprendo la TV *dopo* aver acceso "Mostra sulla TV", il riquadro compare subito;
  - chiudendo la finestra Negozio sparisce.
- [ ] Commit. Cancella `MapFinder-dati/prova.html`.
