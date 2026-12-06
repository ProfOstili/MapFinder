# MapFinder

Proietta le mappe di Pathfinder su una TV sdraiata sul tavolo, con il **fog of war**
controllato dal master: le aree inesplorate restano buie finché il master non le rivela.

- **Vista master** (`index.html`): la usi tu sul portatile. Vedi tutta la mappa con le aree
  (A1, A2…), riveli o nascondi con un clic, sposti il riquadro della TV, salvi la partita.
- **Vista giocatori** (`giocatori.html`): la finestra da mettere a schermo intero sulla TV.
  Mappa in scala reale (1 quadretto = 2,54 cm) e buio pieno sulle zone non esplorate.

## Come si usa al tavolo

1. Collega la TV via HDMI in modalità **Estendi** (Windows: `Win + P` → *Estendi*).
2. Apri MapFinder in Chrome o Edge: `https://profostili.github.io/MapFinder/`.
3. Premi **Finestra giocatori**, trascina la finestra sulla TV e premi **F11**.
4. La prima volta: menu **☰ → Calibrazione TV** (vedi sotto) e **☰ → Token GitHub**.

### Comandi della vista master

| Azione | Come |
|---|---|
| Rivelare / nascondere un'area | clic sull'area (o sulla voce nella lista a destra) |
| Centrare la TV su un'area | doppio clic sull'area (o il pulsante ⌖ nella lista) |
| Spostare la vista della TV | trascina il riquadro giallo, oppure le frecce (Maiusc = 5 quadretti) |
| Zoom della vista TV | pulsanti **− 100% +** nella barra, o tasti `+` / `-` (`0` o clic sul valore = scala reale) |
| Ruotare la vista della TV | pulsanti ⟲ ⟳ |
| Mostrare tutta la parte esplorata | **Panoramica** (premi di nuovo per tornare alla scala reale) |
| Rivelare/coprire a mano | **Pennello: rivela** / **Pennello: copri** (raggio regolabile) |
| Cambiare mappa | menu in alto a sinistra, oppure clic sulle icone ⇅ "Verso …" |
| Zoom / spostare la mappa del master | rotella / tasto destro trascinato |
| Cambiare strumento | tasti `1` rivela, `2` pennello rivela, `3` pennello copri, `4` modifica aree |

Le **porte segrete** (S1, S2…) sono coperte sulla TV da una "toppa" di muro finché non le riveli.

### Calibrazione TV

Apri prima la finestra giocatori sulla TV: la risoluzione viene rilevata da sola (anche con la
duplicazione senza fili di una Fire TV Stick, dove Windows manda di solito 1920×1080).
Poi menu **☰ → Calibrazione TV**: controlla i pollici (preimpostati: 32"), spunta *Mostra il quadrato
di prova sulla TV*, appoggia un righello e usa − / + finché il quadrato non misura **12,7 cm** per lato.
Lo stesso valore è lo **zoom TV** della barra in alto: 100% = scala reale. I valori restano salvati nel browser.

### TV senza cavo (Fire TV Stick)

1. Fire TV: *Impostazioni → Schermo e audio → Attiva duplicazione schermo*.
2. PC: `Win + K` → scegli la Fire Stick, poi `Win + P` → **Estendi**.
3. Trascina la finestra giocatori sulla TV e premi F11. C'è circa mezzo secondo di ritardo.

### Salvataggio della partita

- Ogni modifica viene copiata subito nel browser (così non si perde nulla se Chrome si chiude).
- Se ci sono modifiche, parte un **conto alla rovescia di 10 minuti** (in alto a destra):
  allo zero lo stato viene salvato nel repo, nel file `stato/<avventura>.json` del branch **`stato`**.
- **Salva ora** salva subito e azzera il timer.
- All'apertura l'app riprende dall'ultimo stato salvato.
- Menu **☰**: esporta/importa lo stato come file di backup, reset della mappa corrente.

### Correggere le aree

Strumento **Modifica aree** (tasto `4`): seleziona un'area, trascina i vertici, doppio clic su un lato
per aggiungere un vertice, Maiusc+clic per toglierlo, Alt+trascina per spostare tutta l'area.
Puoi anche creare aree nuove, rinominarle, cambiare tipo/livello e decidere se sono visibili all'inizio.
Le modifiche restano in bozza nel browser finché premi **Salva aree su GitHub** (scrive
`avventure/<avventura>/<mappa>/aree.json` sul branch principale; il sito si aggiorna in 1-2 minuti).

## Configurazione iniziale (una volta sola)

### 1. Repo pubblico e GitHub Pages

1. Su GitHub apri il repo → **Settings → General** → in fondo *Danger Zone* → **Change visibility → Public**.
2. **Settings → Pages** → *Build and deployment* → Source: **Deploy from a branch** →
   Branch: il branch principale (es. `main`), cartella **/ (root)** → **Save**.
3. Dopo un paio di minuti il sito è su `https://profostili.github.io/MapFinder/`.

### 2. Token per il salvataggio

1. Vai su <https://github.com/settings/personal-access-tokens/new> (*Fine-grained token*).
2. Nome `MapFinder`, scadenza a piacere.
3. **Repository access** → *Only select repositories* → `MapFinder`.
4. **Permissions → Repository permissions → Contents → Read and write**. Nient'altro.
5. Genera e copia il token (`github_pat_…`), poi in MapFinder: **☰ → Token GitHub** → incolla → *Salva e verifica*.

Il token resta solo nel browser del tuo PC: non finisce mai nel codice né nel repo.
Chi apre il sito senza token può vedere la mappa, ma non può salvare nulla.

## Struttura

```
index.html, giocatori.html     viste master e giocatori
css/stile.css
js/                            codice (JavaScript puro, nessuna compilazione)
avventure/indice.json          elenco avventure e mappe
avventure/<avv>/<mappa>/       mappa.webp + aree.json
docs/progetto.md               decisioni di progetto
```

Il formato di `aree.json` e il funzionamento del fog of war sono descritti in [docs/progetto.md](docs/progetto.md).

## Crediti

Mappa del livello 1 di Pallidaluce: *Gauntlight Keep* di [narchymaps](https://ko-fi.com/narchymaps),
asset di [Forgotten Adventures](https://www.forgottenadventures.net). Mappa fanmade, usata per gioco personale.
I PDF delle avventure **non** sono nel repo.
