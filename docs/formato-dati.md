# Formato dei dati

L'app legge e scrive una cartella sul PC del master (File System Access API, Chrome/Edge),
ricordata nel browser. Niente mappe o salvataggi nel repo.

```
indice.json                          avventure e mappe
avventure/<avventura>/<mappa>/       immagine della mappa + aree.json
salvataggi/<avventura>.json          stato della partita
backup/MapFinder-<data_ora>/         backup automatici (o in una cartella scelta dal master)
```

## Formato `indice.json`

```json
{ "avventure": [ { "id": "mia-avventura", "nome": "Mia avventura", "mappe": [
  { "id": "livello1", "nome": "Livello 1", "cartella": "avventure/mia-avventura/livello1/" },
  { "id": "citta", "nome": "Città", "cartella": "avventure/mia-avventura/citta/", "pulsante": "🏘 Città" }
] } ] }
```

`pulsante` crea un pulsante rapido in alto a destra per aprire quella mappa.

## Formato `aree.json`

Coordinate in **quadretti** (0,0 = angolo in alto a sinistra della mappa), indipendenti dalla risoluzione.

```json
{
  "id": "livello1",
  "nome": "Livello 1",
  "immagine": "mappa.webp",
  "griglia": { "colonne": 44, "righe": 57 },
  "rotazioneIniziale": 90,
  "vistaIniziale": [20, 48],
  "aree": [
    { "id": "A4", "nome": "A4", "tipo": "stanza", "livello": 2, "visibileAllInizio": false,
      "poligono": [[18.8, 23.4], [24.4, 23.4], "…"], "etichetta": [24, 29.5] },
    { "id": "S1", "nome": "S1", "tipo": "segreto", "livello": 3,
      "poligono": ["…"], "toppa": { "da": [0, 1.4] } }
  ],
  "collegamenti": [ { "id": "verso-torre", "etichetta": "Verso la torre", "pos": [22.9, 18.4], "mappa": "torre" } ]
}
```

- `tipo`: `stanza`, `esterno`, `segreto` o `luogo` (luogo: non oscura nulla; rivelato mostra `numero` e nome sulla TV).
- `livello`: 0 esterno di base (tutta la mappa), 1 strutture esterne, 2 stanze, 3 porte segrete.
- `toppa.da`: per le porte segrete, da dove copiare il muro (spostamento in quadretti).
- `collegamenti[].mappa`: id di un'altra mappa della stessa avventura, oppure `null` se non ancora disponibile.

## Testi dell'avventura (`descrizioni.json`, facoltativo)

Accanto ad `aree.json` può esserci `descrizioni.json` con i testi del modulo, visibili **solo al master**:
la descrizione compare in cima al pannello dell'area (pulsante 📖 nell'elenco) e l'introduzione del
livello nella scheda "📖 Livello". Non va mai messo nel repository: i testi sono protetti da copyright.

```json
{
  "intro": { "titolo": "Capitolo 1", "blocchi": ["…"] },
  "stanze": {
    "A1": { "titolo": "Entrata", "minaccia": "Bassa 1", "pagina": 24, "blocchi": [
      { "tipo": "leggere", "testo": "Testo da leggere ai giocatori" },
      { "tipo": "master", "testo": "Note per il master" },
      { "tipo": "scheda", "nome": "MOSTRO", "grado": "Creatura 1", "testo": "Statistiche…" },
      { "tipo": "riquadro", "titolo": "TESORO", "testo": "…" }
    ] }
  },
  "alias": { "B8a": "B8" }
}
```

Un'area senza voce propria usa quella dell'`alias` oppure quella del suo id senza la lettera finale
(B9c → B9).

### Schede dei mostri (`avventure/<avventura>/mostri.json`, facoltativo)

Una scheda (`"tipo": "scheda"`) può rimandare alle statistiche complete con `"rif": ["id", …]` e indicare
`"adattamento": "elite"` o `"debole"`. Le statistiche stanno in un solo file per avventura, anche questo
mai nel repository (testi dei manuali):

```json
{
  "mostri": {
    "b1-mitflit": { "nome": "Mitflit", "grado": "Creatura -1", "tratti": ["LM", "PICCOLA", "FATATO"],
      "fonte": "Manuale, pag. 201", "voci": [ [["Percezione ", "b"], ["+4; scurovisione", ""]] ] }
  },
  "regole": {
    "cdPerLivello": { "-1": 13, "0": 14, "1": 15 }, "rarita": { "NON COMUNE": 2, "RARA": 5, "UNICA": 10 },
    "abilita": { "FATATO": "Natura" }, "esiti": ["Successo …"], "identificare": "…",
    "elite": ["…"], "debole": ["…"]
  }
}
```

`voci` è l'elenco delle righe della scheda; ogni riga è una lista di pezzi `[testo, stile]` con stile `b`
(grassetto), `i` (corsivo) o vuoto. Nel pannello del master il nome della scheda e i nomi dei mostri nel
testo diventano cliccabili e aprono le statistiche complete, la CD per Ricordare Conoscenze (livello,
rarità, abilità per tratto) con l'esito del tiro e gli adattamenti élite/debole.

Accanto può stare `aspetti.json` (facoltativo): `{ "b1-mitflit": "descrizione da narrare…" }`. Ogni testo va in
`scheda.aspetto` e compare in cima alla finestra del mostro ("👁 Da narrare quando lo vedono").

### Oggetti del tesoro (`avventure/<avventura>/oggetti.json`, facoltativo)

Ogni sezione di `descrizioni.json` (anche `intro`) può elencare gli oggetti che contiene:

```json
"oggetti": [
  { "testo": "falcioni +1", "nome": "falcione +1", "rif": ["mdg-falcione", "mdg-potenziamento-dell-arma"],
    "livello": 2 },
  { "testo": "ampolle d’acido moderate", "nome": "ampolla d’acido moderata", "rif": ["mdg-ampolla-d-acido"],
    "variante": "moderato", "livello": 3, "prezzo": "10 mo", "quantita": 2 }
]
```

`testo` è come la stanza cita l'oggetto (diventa un link), `rif` le schede da mostrare (oggetto, rune,
materiale, incantesimo di bacchette e pergamene), `variante` il "Tipo" evidenziato nella scheda. Le schede
stanno in `oggetti.json`, anche questo mai nel repository:

```json
{
  "oggetti": {
    "mdg-ampolla-d-acido": { "nome": "Ampolla d’acido", "grado": "Oggetto 1", "livello": 1,
      "tratti": ["ALCHEMICO", "BOMBA"], "fonte": "…, pag. 545", "prezzo": "3 mo",
      "varianti": { "moderato": { "livello": 3, "prezzo": "10 mo" } }, "voci": [ [["Uso ", "b"], ["…", ""]] ] }
  },
  "regole": {
    "cdPerLivello": { "1": 15 }, "rarita": { "NON COMUNE": 2 }, "tradizioni": { "ARCANO": "Arcano" },
    "esitiMagia": ["Successo …"], "esitiAlchimia": ["Successo …"], "fonte": "…"
  }
}
```

Nel pannello dell'area il riquadro "💰 Tesoro" elenca gli oggetti della stanza con chi li ha presi; la
finestra dell'oggetto mostra le schede e la CD per Identificare Magia (abilità dalla tradizione, o
dall'incantesimo per bacchette e pergamene) o Identificare Alchimia, con l'esito del tiro. La scheda "💰"
del pannello raccoglie il bottino per personaggio e gli oggetti ancora da trovare nella mappa.

### Negozi di Otari (`avventure/<avventura>/negozi.json`, facoltativo)

Generato da `negozi.py` nella cartella dati (contiene i testi dei manuali: mai nel repository).

```json
{ "negozi":  [{ "id": "botti", "nome": "…", "area": "L10", "livello": 4, "png": "…",
                "categorie": ["alchemici", "pozioni", "pergamene"], "tradizioni": ["divina"] }],
  "oggetti": [{ "id": "elisir-della-vita-minore", "nome": "Elisir della vita", "variante": "minore", "livello": 1,
                "prezzo": "3 mo", "prezzoMr": 300, "categoria": "pozioni", "tratti": ["ALCHEMICO", "…"],
                "monouso": true, "base": false, "negozi": ["botti"], "ordinabile": ["botti"], "scheda": "…" }],
  "schede":  { "<id scheda>": { "nome": "…", "tratti": [], "campi": {}, "paragrafi": [], "fonte": "Manuale di gioco, pag. …" } } }
```

`negozi`: dove l'oggetto può essere in vendita (monouso fino al 10°, permanenti fino al livello del negozio).
`ordinabile`: dove si può ordinare, a qualunque livello. `base`: merce comune sempre disponibile; il resto
gira ogni settimana di gioco (`js/negozio.js`). Categorie: armi, armature, munizioni, pozioni, alchemici,
pergamene, bacchette, talismani, rune, magici, equipaggiamento.

## Come si calcola il buio

1. Si parte da tutto nero.
2. Livello per livello, dal più basso: le aree nascoste vengono annerite, poi quelle rivelate vengono
   "bucate". Nello stesso livello vince la rivelata (muri condivisi). Le porte segrete nascoste non
   anneriscono nulla: le copre la toppa.
3. I tratti di pennello si applicano sopra, in ordine cronologico. Un clic successivo su un'area
   azzera i tratti dentro quell'area.

## Formato dello stato (`salvataggi/<avventura>.json`)

```json
{
  "versione": 1, "avventura": "mia-avventura", "mappaAttiva": "livello1", "aggiornato": "2026-12-06T19:00:00Z",
  "mappe": {
    "livello1": {
      "rivelate": ["A3", "A2", "A1"],
      "tratti": [{ "m": "r", "r": 1.5, "p": [[12, 35], [17, 36]], "s": 4 }],
      "ultimoCambio": { "A1": 3 }, "seq": 4,
      "vista": { "cx": 20, "cy": 48, "rot": 90 }
    }
  },
  "diario": [
    { "id": "nm3x1abcd", "mappa": "livello1", "area": "A2", "testo": "…",
      "autore": "Gruppo", "data": "2026-12-06", "creato": "2026-12-06T19:05:00.000Z" }
  ],
  "autori": ["Gruppo", "Nome PG"],
  "bottino": [
    { "chiave": "livello6/F24/kukri del salasso", "mappa": "livello6", "area": "F24", "nome": "kukri del salasso",
      "rif": ["mdg-kukri-del-salasso"], "livello": 6, "prezzo": "240 mo", "chi": "Gruppo",
      "identificato": false, "preso": "2026-12-08" }
  ],
  "noteGM": { "livello1/A18": "Appunti del GM su quest'area" },
  "porte": { "livello1": [{ "id": "…", "a": [30.5, 19], "b": [32.5, 19], "aperta": false }] },
  "iniziativa": { "round": 2, "corrente": "id…", "voci": [
    { "id": "…", "tipo": "pg", "nome": "Nome PG", "valore": 18, "pf": 14, "pfMax": 20 },
    { "id": "…", "tipo": "mostro", "base": "Mitflit", "nome": "Mitflit 2", "chiave": "b1-mitflit", "valore": 15, "svelato": false, "pf": 10, "pfMax": 10 } ] },
  "pfGruppo": { "Nome PG": { "pf": 14, "pfMax": 20 } },
  "tempo": { "dataIniziale": "4721-04-01", "minuti": 1965.5, "velocita": 5, "mostraSuTV": true },
  "negozio": {
    "settimana": 2779, "limiteOrdini": 10,
    "merce": [{ "id": "elisir-della-vita-minore", "negozio": "botti", "quantita": 3 }],
    "ordini": [{ "id": "o…", "oggetto": "…", "nome": "…", "variante": null, "livello": 6, "negozio": "wrin", "area": "L4",
                 "chi": "Nome PG", "prezzo": "275 mo", "ordinatoA": 1965, "arrivoA": 12045,
                 "consegnato": false, "avvisato": false }]
  }
}
```

`diario`, `autori` e `bottino` sono facoltativi: gli stati salvati prima restano validi.
`porte` (`js/porte.js`): porte segnate dal master con lo strumento 🚪 Porte, trascinando da un capo all'altro;
`a` e `b` sono i capi in quadretti (a quarti). Le porte del primo formato (`x`, `y`, `v`) si convertono da sole.
La TV riceve nella scena solo quelle accanto a parti scoperte.
`iniziativa` (`js/iniziativa.js`) è lo scontro in corso: `corrente` è l'id di chi agisce (null = non iniziato,
la TV non mostra nulla); i mostri con `svelato: false` arrivano alla TV come "???", senza i valori.
`pf`/`pfMax` (null = non segnati) li vede solo il master; quelli dei mostri partono dalla scheda, quelli dei
personaggi restano da uno scontro all'altro in `pfGruppo`. Nel `bottino`
`area` è la sezione dei testi (E23 anche per le aree E23a…E23e) e i nomi di `chi` sono quelli di `autori`.
`autori` è anche l'elenco dei personaggi del gruppo, gestito da ☰ → Personaggi del gruppo (`js/gruppo.js`):
rinominare un personaggio aggiorna `diario[].autore`, `bottino[].chi` e `negozio.ordini[].chi`.
Le voci del bottino comprate al negozio hanno `chiave` `acquisto/<id>`, `origine: "acquisto"`, `catalogo`
(id in `negozi.json`) e `quantita`. Quelle aggiunte a mano hanno `chiave` `manuale/…` e `origine: "manuale"`.

`negozio` (facoltativo): `settimana` è il numero della settimana di gioco (Lunadì–Soledì) della merce in
`merce`; la merce si rifà quando l'orologio entra in una settimana successiva o con "Nuova merce".
`ordini[].ordinatoA`/`arrivoA` sono minuti di gioco come `tempo.minuti`; `avvisato` evita di ripetere
l'avviso d'arrivo; `pergamenaChiusa` (facoltativo) nasconde la pergamena d'arrivo sulla mappa di Otari.

`tempo` è l'orologio di gioco (facoltativo): `minuti` di gioco trascorsi dalla mezzanotte di `dataIniziale`
(anno nel Calendario di Absalom), `velocita` in minuti di gioco per minuto reale. Mesi e giorni della
settimana sono quelli di Golarion (Manuale di gioco, pag. 419); durata dei mesi e giorno della settimana
seguono il calendario terrestre con l'anno + 2700. Fasce: alba 5–7, mattina 7–12, pomeriggio 12–18,
sera 18–21, notte 21–5. La TV riceve solo fascia, data breve, giorno della campagna e buio (messaggio
`tempo` e campo `tempo` della scena) e vela le aree `esterno` meno le stanze.

### Diario del master (`avventure/<avventura>/sessione.json`, facoltativo)

Si apre a ogni avvio (e da "📓 Diario del master"); non va mai alla TV. `**testo**` è grassetto.

```json
{ "id": "sessione-12", "titolo": "…", "fonte": "…",
  "pagine": [{ "titolo": "…", "intro": "…", "blocchi": [
    { "titolo": "…", "testo": "…", "numerato": true, "voci": [{ "id": "A19", "testo": "**A19** …" }] } ] }] }
```

Voci con lo stesso `id` su pagine diverse si barrano insieme. Nel salvataggio resta solo
`"sessione": { "id": "sessione-12", "pagina": 0, "fatte": { "A19": true } }`: cambiando `id` al diario le spunte ripartono da zero,
tranne quelle delle pagine con `gruppo` e quelle che innescano una quest.

Un blocco può avere anche `leggere` (testo da leggere ai giocatori), `punti` (elenco senza caselle) ed `elencoQuest: true`
(tutte le quest con il loro stato). `"quest": [{ "id": "q1", "titolo": "…", "quando": "…", "legame": "…" }]` elenca le quest
nell'ordine consigliato; la pagina di una quest ha `"quest": "q1"` e `"gruppo"` la mette in una riga a parte dell'indice.
Nel salvataggio: `"quest": { "q1": "da-affidare" | "affidata" | "completata" | "fallita" }`, che resta anche cambiando sessione.

**Quest della campagna** (`avventure/<avventura>/quest.json`, facoltativo): `{ "quest": [...], "pagine": [...] }`, stesso formato,
unite al diario al caricamento; restano quando `sessione.json` cambia. Campi facoltativi di una quest: `livello` (raggruppa
la tendina e le quest non ancora innescate), `tipo` (`trama`, `manuale`, `inventata`), `fonte` (pagina del manuale), `legame`,
`appunti` (testo iniziale degli appunti). Quelli scritti dal master stanno nel salvataggio: `"appuntiQuest": { "id": "testo" }`.

**Calendario delle quest** (`js/quest.js`). Ogni quest può avere:
- `avvio`: inneschi, vale il primo che scade. `{ "data": { "giorno": 3, "ora": 18 } }` oppure `{ "se": [condizioni], "giorni": 1, "ora": 7 }`:
  basta una condizione vera; arriva alla prima volta che batte quell'ora, più i giorni; senza `ora` subito.
  Condizioni: `{ "mappa", "area" }` (stanza rivelata), `{ "voce" }` (voce del diario spuntata), `{ "quest", "stato": [...] }`.
- `innesco` (testo per l'elenco) e `avviso` (testo della pergamena).
- `luoghi`: `{ "mappa", "area" | "voce", "tipo": "inizio" | "fine" | "tappa", "testo", "attesa" }`, i segni !, ✓ e ◆; con `attesa: true` solo mentre la quest è disponibile o in corso.
- `promemoria`: `{ "id", "se", "giorni", "ora", "soloSe": [stati], "titolo", "testo" }`, avvisi mentre la quest va avanti.

Nel salvataggio: `"calendarioQuest": { "q6": { "dal", "alle", "arrivata", "chiusa" } }`, in minuti di gioco.
