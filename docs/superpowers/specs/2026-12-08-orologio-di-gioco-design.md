# Orologio di gioco – progetto

Approvato dall'utente (il master) l'8 dicembre 2026.

## Perché

Il master vuole che i giocatori *sentano* passare il tempo: la giornata che avanza, la notte che arriva,
l'attesa di giorni per un oggetto ordinato nella grande città. È anche la base dei lavori successivi:
luoghi di Otari (lavori, quest) e negozi con oggetti da ordinare, che contano i giorni.

## Obiettivi

- Lato master: un orologio con data ufficiale di Golarion, che scorre da solo quando il master lo avvia,
  con velocità regolabile, pausa e salti rapidi.
- Lato TV: la fascia del giorno in sovrimpressione e le aree all'aperto che si scuriscono verso la notte.
- Avviso al cambio di fascia: il master sceglie se passare alla fascia successiva o ricominciare quella attuale.

## Non obiettivi (per ora)

- Ordini, lavori, quest e scadenze: arrivano con il progetto di Otari, appoggiandosi a questo orologio.
- Fonti di luce (torce, incantesimi di luce) e meteo.
- Ora esatta sulla TV: i giocatori vedono la fascia e il giorno, non i minuti.

## Anti-obiettivi

- Mappa illeggibile di notte: il buio è una velatura, non un nero.
- Tempo che scorre durante un combattimento o una discussione al tavolo senza che il master lo voglia:
  l'orologio parte fermo e si ferma con un clic o un tasto.
- Cambi di fascia a sorpresa: in scorrimento automatico l'orologio si ferma a fine fascia e chiede.

## Calendario (Manuale di gioco, pag. 419)

- Mesi: Abadius, Calistril, Pharast, Gozran, Desnus, Sarenith, Erastus, Arodus, Rova, Lamashan, Neth,
  Kuthona (come gennaio…dicembre).
- Giorni della settimana: Lunadì, Lavordì, Prosperodì, Votodì, Fuocodì, Astrodì, Soledì (come lunedì…domenica).
- Anno: Calendario di Absalom (CA). Abomination Vaults si svolge nel 4721 CA (pag. 6 dell'avventura).
- *Scelta di Claude:* durata dei mesi, anni bisestili e giorno della settimana seguono il calendario
  terrestre con l'anno spostato di 2700 (4719 CA ↔ 2019, come indica il manuale): basta l'oggetto Date
  di JavaScript in UTC. Data iniziale predefinita: 1 Gozran 4721 CA, modificabile dal master.

## Fasce del giorno

| Fascia | Ore |
|---|---|
| Alba | 5–7 |
| Mattina | 7–12 |
| Pomeriggio | 12–18 |
| Sera | 18–21 |
| Notte | 21–5 |

## Approcci considerati

1. **Orologio nello stato della partita, TV che riceve la fascia e un valore di buio** (scelto): il master
   calcola tutto, la TV disegna solo velatura e riquadro. Si salva con la partita, vale per tutte le mappe
   dell'avventura.
2. Orologio separato per mappa: scartato, il tempo è uno solo per il gruppo.
3. Buio calcolato dalla TV in base all'ora: scartato, la TV resta "stupida" come oggi (riceve la scena).

## Come funziona

**Stato** (`stato.tempo`, facoltativo): `{ minuti, velocita, fermoAFineFascia }`, dove `minuti` sono i minuti
di gioco trascorsi dalla mezzanotte della data iniziale (`dataIniziale: "4721-04-01"` nello stesso oggetto).
Il conteggio "Giorno N" della campagna parte da 1 alla data iniziale.

**Master**
- Barra dell'orologio sopra la mappa: data ("Prosperodì 3 Gozran 4721 CA"), ora, fascia, Giorno N;
  avvio/pausa (tasto spazio), velocità (predefinita 5 minuti di gioco per minuto reale; 1, 2, 5, 10, 15, 30),
  salti: +10 min, +1 ora, Riposo 8 ore, Giorno dopo (all'alba), e un cursore della giornata
  trascinabile per spostare l'ora a mano.
- In scorrimento automatico, all'arrivo a fine fascia l'orologio si ferma e mostra: "Sta per arrivare la Sera.
  Passare alla Sera?" con *Passa alla Sera* / *Ricomincia il Pomeriggio* (torna all'inizio della fascia
  attuale). Con salti e cursore non chiede nulla.
- Impostazioni (menu ☰): data iniziale e attivazione dell'effetto sulla TV.

**TV**
- Riquadro in un angolo: icona e nome della fascia, data breve e "Giorno N" (es. "☀ Pomeriggio · 3 Gozran ·
  Giorno 3").
- Velatura blu scuro sulle aree all'aperto: tutte le aree di tipo `esterno` (a Otari l'intera mappa; nei
  livelli solo le zone esterne). I sotterranei non cambiano. Intensità continua secondo l'ora: 0 di giorno,
  sale tra le 17 e le 21, massima (circa 0,65) a notte fonda, scende all'alba.

## Lasciato al costruttore

Colori e forma esatti del riquadro, curva del buio, aspetto della barra del master, scorciatoie oltre allo
spazio, verifica nel browser con la cartella finta.
