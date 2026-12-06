# MapFinder – documento di progetto

Decisioni prese con il master prima dello sviluppo (dicembre 2026).

## Obiettivo

Mostrare le mappe di un'avventura di Pathfinder su una **TV 32" (1366×768) sdraiata sul tavolo**,
con le miniature sopra, nascondendo le aree inesplorate. Il master decide cosa rivelare
(es. "aprono la porta di A3" → clic su A3).

## Scelte principali

| Tema | Decisione |
|---|---|
| Piattaforma | App web, JavaScript puro senza build, pubblicata con GitHub Pages (repo pubblico). Chrome/Edge su Windows, TV in modalità *Estendi*. |
| Finestre | Master (`index.html`) e giocatori (`giocatori.html`), sincronizzate con `BroadcastChannel` (stessa origine). |
| Aree | Preparate da Claude per ogni mappa a partire dal PDF GM (che **non** va nel repo), corrette dal master con l'editor integrato. |
| Mappe | Versioni "player" senza etichette (fanmade, riutilizzabili), in WEBP. Servite a 50 px/quadretto (la TV ne mostra ~49). |
| Scala | 1 quadretto = 1 pollice. Calibrazione: pollici + risoluzione + regolazione fine col righello, salvata nel browser. |
| Vista TV | Riquadro trascinabile nella vista master, zoom bloccato sulla scala reale, rotazione a 90°, "Panoramica" temporanea. |
| Fog | Giocatori: nero pieno con dissolvenza di ~1 s. Master: mappa scurita, etichette, clic = rivela/nascondi, doppio clic = centra la TV. |
| Pennello | Rivela e copri, raggio regolabile. |
| Porte segrete | Elementi separati (S1…), coperti sulla TV da una toppa di muro finché non scoperte. |
| Muri di confine | Fanno parte di entrambe le aree e compaiono con la prima delle due rivelata. |
| Esterno | Tutto buio all'inizio, anche A3 (terreno e acqua attorno al forte) e le zone all'aperto come A2, A17, A18: le rivela il master. Nel pannello stanze ed esterni stanno in un'unica lista ordinata. |
| Collegamenti | Icone "Verso A25/B1/B6" che aprono la mappa collegata. |
| Salvataggio | `stato/<avventura>.json` sul branch orfano `stato`, via API GitHub con token fine-grained nel browser. Timer di 10 minuti che parte solo con modifiche non salvate, "Salva ora", copia locale di riserva, avviso alla chiusura, esporta/importa. Un solo stato per avventura. |
| Aree modificate | "Salva aree" scrive `aree.json` sul branch principale (manuale). |
| Diario di viaggio | Note dei personaggi per area, con data e autore (elenco di nomi ricordato, predefinito "Gruppo"). Per ora le scrive solo il master; tutti leggono tutto. Sulla TV: icona di pergamena sulle aree rivelate con note e cartiglio a richiesta ("Mostra sulla TV"). Scheda "Diario" con tutte le note. Salvate nello stato della partita. Fase 2 (da fare): note scritte dai giocatori dal telefono. |
| Mappe a pagamento | Le mappe ufficiali (es. Otari) non vanno nel repo pubblico: `aree.json` ha `"immagineLocale": true` e l'immagine sta nell'IndexedDB del browser del master, caricata una volta da file. In `indice.json` il campo `pulsante` crea il pulsante rapido in alto a destra. |
| Luoghi | Tipo di area `luogo` (con `numero`): non oscura nulla; quando è rivelato la TV mostra il numero e il nome sopra. |
| Fuori dall'MVP | Segnalini, iniziativa, linea di vista, effetti, più slot di salvataggio. |

## Formato `aree.json`

Coordinate in **quadretti** (0,0 = angolo in alto a sinistra della mappa), indipendenti dalla risoluzione.

```json
{
  "id": "livello1",
  "nome": "Livello 1 – Rovine di Pallidaluce",
  "immagine": "mappa.webp",
  "griglia": { "colonne": 44, "righe": 57 },
  "rotazioneIniziale": 90,
  "vistaIniziale": [20, 48],
  "aree": [
    { "id": "A4", "nome": "A4", "tipo": "stanza", "livello": 2, "visibileAllInizio": false,
      "poligono": [[18.8, 23.4], [24.4, 23.4], "…"], "etichetta": [24, 29.5] },
    { "id": "S1", "nome": "S1 – Porta segreta A4/A7", "tipo": "segreto", "livello": 3,
      "poligono": ["…"], "toppa": { "da": [0, 1.4] } }
  ],
  "collegamenti": [ { "id": "verso-a25", "etichetta": "Verso A25", "pos": [22.9, 18.4], "mappa": "a25" } ]
}
```

- `tipo`: `stanza`, `esterno` o `segreto`.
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

## Formato dello stato (`stato/<avventura>.json`)

```json
{
  "versione": 1, "avventura": "av", "mappaAttiva": "livello1", "aggiornato": "2026-12-06T19:00:00Z",
  "mappe": {
    "livello1": {
      "rivelate": ["A3", "A2", "A1"],
      "tratti": [{ "m": "r", "r": 1.5, "p": [[12, 35], [17, 36]], "s": 4 }],
      "ultimoCambio": { "A1": 3 }, "seq": 4,
      "vista": { "cx": 20, "cy": 48, "rot": 90 }
    }
  },
  "diario": [
    { "id": "nm3x1abcd", "mappa": "livello1", "area": "A2", "testo": "Statua spezzata…",
      "autore": "Gruppo", "data": "2026-12-06", "creato": "2026-12-06T19:05:00.000Z" }
  ],
  "autori": ["Gruppo", "Valeros"]
}
```

`diario` e `autori` sono facoltativi: gli stati salvati prima del diario restano validi.

## Mappe presenti

| Mappa | Griglia | Note |
|---|---|---|
| AV – Livello 1, Rovine di Pallidaluce | 44×57 | A1–A24, isola nord, S1–S3. Tutto buio all'inizio. Collegamenti verso A25 e livello 2 (B1, B6). |
| AV – A25, Cima della torre | 13×12 | Inserto della mappa del livello 1. |
| AV – Livello 2, Alloggi della servitù | 34×42 | B1–B35 (B8a/B8b stanzini, B9c celle), corridoi K1–K3, porte segrete S1–S7. Tutto buio all'inizio. Collegamenti verso A21/A12 (livello 1); C1, C7, C10, C22 in attesa del livello 3. |
| AV – Otari (città) | 15×19,6 | Mappa ufficiale, immagine solo nel browser. Luoghi L1–L20 (numeri 1–20 della legenda), tutti nascosti all'inizio; mappa tutta visibile. Collegamento al Forte Pallidaluce (livello 1). |

## Aggiungere una nuova mappa

1. Mappa player in `avventure/<avv>/<mappa>/mappa.webp` (ritagliata, ~50 px per quadretto).
2. `aree.json` con le aree (le prepara Claude dal PDF GM; poi si correggono con l'editor).
3. Voce in `avventure/indice.json`.
