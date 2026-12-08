# Negozi di Otari e ordini – progetto

Approvato dall'utente (il master) l'8 dicembre 2026.

## Perché

Il master vuole che i giocatori si leghino a Otari e alla vita del villaggio, non solo al dungeon. Quando il
gruppo è in paese, i giocatori devono poter vedere sulla TV cosa si vende, diviso per tipo e con il negozio
che lo vende. Quello che non c'è si ordina e arriva dopo qualche giorno di gioco: l'attesa si deve sentire,
appoggiandosi all'orologio di gioco già fatto (`docs/superpowers/specs/2026-12-08-orologio-di-gioco-design.md`).
Questo progetto comprende anche il "generatore di oggetti per i negozi" chiesto dal master: la merce
che cambia ogni settimana.

## Obiettivi

- Sulla mappa di Otari compare un pulsante 🛒 Negozio. Apre la merce della settimana, divisa per categoria,
  con livello, prezzo e negozio di ogni oggetto.
- Il master può mostrare la merce sulla TV, una categoria alla volta.
- La merce comune c'è sempre. Gli oggetti magici e alchemici cambiano ogni settimana di gioco, oppure quando
  il master preme "Nuova merce".
- Acquisti e ordini registrati nel bottino del gruppo, a nome dell'eroe che compra.
- Ordini con data di arrivo legata all'orologio, e avviso al master quando la merce arriva.

## Non obiettivi (per ora)

- I soldi: restano sulle schede dei personaggi. L'app mostra il prezzo da togliere, non tiene borse.
- Vendere oggetti ai negozi.
- Sconti e supporto dei PNG (tratto Sconto, Fare impressione), costruzioni nel villaggio, lavori e quest:
  sono in `D:\CLAUDE\MapFinder\DA_FARE.md`, da riprendere dopo.
- Oggetti non comuni, rari e unici: non si vendono né si ordinano. Se il master vuole darne uno, lo
  assegna dal bottino come oggi.
- Giocatori che sfogliano il catalogo dal proprio telefono: l'app non ha un server, si usa la TV.

## Anti-obiettivi

- Acquisti fatti per sbaglio: ogni acquisto e ogni ordine passa da una conferma che mostra oggetto, eroe,
  prezzo e (per gli ordini) data di arrivo.
- Lentezza al tavolo: comprare una pozione deve costare al master pochi clic.
- Merce che cambia senza che il master se ne accorga: quando cambia la settimana l'app lo dice.
- Testi dei manuali o dell'avventura nel repository pubblico.

## Vincoli

- I testi dei manuali e dell'avventura stanno solo nella cartella dati `MapFinder-dati` (fuori da git).
  Il catalogo, i nomi dei negozi con le loro merci e le schede degli oggetti vanno in un file generato lì.
- L'app resta JavaScript senza librerie, con le due finestre che parlano via BroadcastChannel come oggi.
- Fonti delle regole:
  - Otari è un insediamento di 4° livello: oggetti monouso in vendita fino al 10° livello (AV pag. 10).
  - Ogni negozio ha il suo livello e le sue merci (AV pagg. 12–16).
  - Oggetti permanenti fino al livello dell'insediamento o del negozio (Manuale di gioco pag. 506;
    Guida del GM pagg. 135–136).
  - Si compra a prezzo pieno (Manuale di gioco pag. 503).

## Approcci considerati

1. **Catalogo generato nella cartella dati, merce estratta dall'app (scelto).** Uno script Python legge i
   manuali e scrive l'elenco di tutto ciò che ogni negozio può vendere. L'app estrae la merce della
   settimana e la salva nella partita. Funziona da solo durante la sessione e segue l'orologio.
2. **Liste scritte a mano per ogni negozio.** Scartato: non cambierebbero da sole ogni settimana.
3. **Script da lanciare ogni settimana che produce la merce.** Scartato: costringe il master a uscire
   dall'app durante la sessione.

## Il catalogo (cartella dati)

Nuovo script `MapFinder-dati/estrazione-av/strumenti/negozi.py`, che scrive
`MapFinder-dati/MapFinder/avventure/av/negozi.json`. Legge i pack di Pathforge (solo lettura) come
`oggetti.py` e ne riusa le funzioni (lettura delle varianti "Tipo …; Livello …; Prezzo …", prezzi di
pergamene e bacchette).

**Negozi.** Lo script contiene la tabella dei negozi di Otari che vendono oggetti. Per ognuno:
- id;
- nome;
- area della mappa di Otari (id `L…` in `otari/aree.json`);
- livello;
- PNG;
- categorie di merce, ricavate dalla riga "Merci" dell'avventura;
- per le pergamene, le tradizioni;
- l'elenco degli oggetti "sempre presenti" particolari. Per esempio il tempio vende sempre le versioni +1
  delle armi preferite delle divinità, come dice il libro.

Locande e taverne che vendono solo pasti e alloggio restano fuori.

**Oggetti.** Una voce per ogni variante vendibile: "Elisir della vita minore" e "inferiore" sono due voci.
Ogni voce ha:
- id stabile;
- nome e variante;
- livello;
- prezzo in testo e in monete di rame;
- categoria;
- tratti;
- `monouso` (vero/falso);
- `base` (vero/falso);
- `negozi`: i negozi che lo possono avere in vendita, secondo le regole di disponibilità qui sotto;
- `ordinabile`: i negozi presso cui si può ordinare, cioè quelli che trattano la sua categoria,
  a qualunque livello;
- fonte e pagina;
- paragrafi della scheda.

**Regole**, applicate dallo script:
- nel catalogo entrano solo oggetti comuni, di qualunque livello: quello che non si vende a Otari si
  può ordinare dalla grande città, ed è proprio lo scopo degli ordini;
- `negozi` (in vendita): l'oggetto rientra nelle categorie del negozio, e in più i monouso devono avere
  livello ≤ 10 e i permanenti livello ≤ livello del negozio;
- `ordinabile`: l'oggetto rientra nelle categorie del negozio, senza limite di livello. Il limite lo
  mette l'app con `limiteOrdini`.

**Categorie** (sono anche le schede dell'interfaccia, in quest'ordine):
1. Armi
2. Armature e scudi
3. Munizioni
4. Pozioni ed elisir
5. Alchemici: bombe, veleni, oli, strumenti alchemici
6. Pergamene
7. Bacchette
8. Talismani
9. Rune
10. Oggetti magici: indossati, tenuti e altri
11. Equipaggiamento: avventura, cibo, attrezzi

**Armi e armature magiche.** Il catalogo non combina ogni arma e armatura con le rune: le rune si
comprano come oggetti a sé (categoria Rune). Le uniche armi già magiche sono quelle "sempre presenti"
del tempio (armi preferite +1), scritte a mano nella tabella dei negozi con livello e prezzo della
runa di potenziamento +1 più il prezzo dell'arma base (*scelta di Claude*).

**Pergamene e bacchette** si generano dagli incantesimi dei pack (campo Tradizioni), esclusi i trucchetti.
- Pergamene: livello = 2 × grado − 1, quindi gradi da 1 a 5 per stare entro il 10°. Prezzo dalla tabella
  già usata in `oggetti.py`.
- Bacchette: livello e prezzo dalla voce "Bacchetta magica", e sono permanenti (quindi entro il livello del
  negozio).

**Base o a rotazione.**
- `base`: merce comune sempre disponibile e senza limiti. Comprende l'equipaggiamento d'avventura, le armi,
  le armature, gli scudi e le munizioni non magici, il cibo e i "sempre presenti" dei negozi.
- Tutto il resto è a rotazione.

## La merce della settimana (app)

Nuovo modulo puro `js/negozio.js`, senza pagina, testato con uno script Node come `orologio.js`.
- **Settimana di gioco:** va da Lunadì a Soledì. Il numero della settimana si calcola dalla data
  dell'orologio.
- **Merce a rotazione:** per ogni negozio si estraggono 6 + livello del negozio oggetti dalla sua parte a
  rotazione, senza ripetizioni. I livelli bassi escono più spesso: il peso si dimezza ogni 2 livelli
  (*scelta di Claude*).
- **Quantità:** monouso 1d4 pezzi, permanenti 1 pezzo (*scelta di Claude*).
- **Quando si rifà:**
  - la prima volta;
  - quando l'orologio entra in una settimana nuova, anche saltandone diverse (si rifà una volta sola);
  - quando il master preme "Nuova merce", dopo una conferma.

  Ogni cambio di settimana mostra al master un avviso "Nuova merce a Otari".
- **Casualità:** la funzione di estrazione riceve il generatore di numeri casuali come parametro, così i
  test sono ripetibili.

## Stato salvato

Nella partita (`salvataggi/<avv>.json`), dentro `stato.negozio`:

```
{
  settimana: <numero>,
  merce: [{ id, negozio, quantita }],
  ordini: [{ id, oggetto, nome, negozio, chi, prezzo, ordinatoA, arrivoA, consegnato }],
  limiteOrdini: 10
}
```

- `ordinatoA` e `arrivoA` sono minuti di gioco nella stessa scala di `stato.tempo.minuti`.
- `limiteOrdini` è il livello massimo ordinabile: 10 di predefinito, modificabile nel menu ☰ da 1 a 20
  (*scelta di Claude*).
- La merce base non si salva: viene dal catalogo.
- `docs/formato-dati.md` va aggiornato con `negozio.json` e `stato.negozio`.

## Interfaccia del master

**Pulsante 🛒 Negozio.** Sta nella prima riga della barra, accanto al pulsante della mappa di Otari. Si vede
solo quando è aperta la mappa di Otari e il file `negozi.json` esiste. Ha un segnalino quando c'è un
ordine arrivato.

**Finestra Negozio** (dialogo come quelli delle schede).
- **In alto:**
  - settimana corrente (es. "Settimana di Lunadì 3 Gozran 4721");
  - pulsante "Nuova merce";
  - interruttore "Mostra sulla TV".
- **Filtri:** schede per categoria con il numero di oggetti, un filtro per negozio ("Tutti i negozi") e un
  campo di ricerca.
- **Righe:** nome e variante, livello, prezzo, negozio, pezzi rimasti (vuoto per la merce base),
  📘 per la scheda dell'oggetto (riusa la finestra delle schede del bottino), "Compra".
- **Scheda "Ordina":** cerca nel catalogo intero gli oggetti comuni fino a `limiteOrdini` che non sono in
  vendita questa settimana. Per ciascuno, "Ordina" presso un negozio che tratta quella categoria. Se sono
  più d'uno, il master sceglie; di predefinito quello di livello più alto.
- **Scheda "Ordini":**
  - ordini in corso con data di arrivo;
  - "Annulla" (con conferma e promemoria di restituire i soldi sulla scheda);
  - ordini arrivati con "Consegna".

**Conferma d'acquisto.**
- Mostra:
  - oggetto, negozio, prezzo unitario e totale;
  - "Quanti?", da 1 ai pezzi rimasti; per la merce base fino a 20;
  - "Chi compra?" con i personaggi del gruppo (☰ → Personaggi del gruppo, cioè `stato.autori`) più
    "Nuovo nome…".
- Confermando:
  - i pezzi scendono della quantità comprata, solo per la merce a rotazione;
  - l'acquisto entra nel bottino come una voce nuova, a nome dell'eroe. È già identificato e porta
    livello, prezzo, `quantita`, mappa `otari`, area del negozio e `origine: "acquisto"`;
  - compare il promemoria "Togli <totale> dalla scheda di <eroe>".
- Ogni acquisto è una voce a sé, con una chiave unica (`acquisto/<id>`): due pozioni comprate in
  momenti diversi non si sovrappongono (*scelta di Claude*). Nel bottino, per le voci comprate il menu
  "chi" non offre "— nella stanza —" ma "— togli dal bottino —", che chiede conferma.

**Conferma d'ordine.**
- I giorni di consegna si tirano prima di mostrare la conferma, così il master vede la data esatta:
  - fino al 5° livello: 1d4 giorni;
  - oltre il 5°: 7 giorni.
- Il prezzo è quello pieno più il 10% per la spedizione (*scelta di Claude*, proposta al master e non
  contestata).
- Annullando la conferma non si salva nulla.

**Arrivo.**
- Quando l'orologio supera `arrivoA`, l'app avvisa il master: "📦 È arrivato <oggetto> per <eroe> alla
  <negozio>". L'avviso compare una volta per ordine, su qualunque mappa.
- "Consegna" mette l'oggetto nel bottino come un acquisto.

## Vista sulla TV

- Nuovo messaggio BroadcastChannel `negozio`:

  ```
  { aperto, categoria, settimana, pagina, pagine, righe: [{ nome, livello, prezzo, negozio, quantita }] }
  ```

  Il master lo rimanda quando la TV dice `ciao`.
- La TV disegna sopra la mappa un riquadro grande e leggibile da lontano:
  - titolo "🛒 Otari — <categoria>" e data;
  - righe con nome, livello, prezzo, negozio.

  Niente schede degli oggetti e niente ordini: i giocatori vedono solo la merce in vendita.
- Se le righe non entrano, la TV mostra "pagina x di y". Il master cambia pagina con ‹ › nella sua
  finestra (*scelta di Claude*).
- Il riquadro si chiude quando il master spegne "Mostra sulla TV" o chiude la finestra Negozio.

## Lasciato al costruttore

- Aspetto grafico del riquadro sulla TV e della finestra Negozio, in linea con lo stile esistente.
- Struttura interna di `negozio.js` e degli id degli oggetti, purché stabili tra una generazione del
  catalogo e l'altra.
- Come lo script attribuisce ogni oggetto dei pack a una categoria (tratti, campo Categoria, pagina),
  purché il risultato rispetti l'elenco delle categorie.
- Come provare l'interfaccia con la cartella finta (`finta_cartella.js`).
