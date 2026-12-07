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
  "autori": ["Gruppo", "Nome PG"]
}
```

`diario` e `autori` sono facoltativi: gli stati salvati prima del diario restano validi.
