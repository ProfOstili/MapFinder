# Orologio di gioco – piano di realizzazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** orologio di gioco con calendario di Golarion: barra del master che scorre, avviso a fine fascia,
fascia e buio sugli esterni nella finestra dei giocatori.

**Architecture:** un modulo puro `js/orologio.js` (calendario, fasce, buio; nessun DOM, provabile con Node);
il master tiene `stato.tempo`, fa scorrere l'orologio e manda alla TV un messaggio `tempo` piccolo (e lo
stesso oggetto dentro `scena`); la TV disegna velatura e riquadro.

**Tech Stack:** JavaScript ES modules nel browser, Canvas 2D, BroadcastChannel; Node per i test del modulo puro.

**Spec:** `docs/superpowers/specs/2026-12-08-orologio-di-gioco-design.md`

## Global Constraints

- Mesi: Abadius, Calistril, Pharast, Gozran, Desnus, Sarenith, Erastus, Arodus, Rova, Lamashan, Neth, Kuthona.
- Giorni: Lunadì, Lavordì, Prosperodì, Votodì, Fuocodì, Astrodì, Soledì (lunedì…domenica).
- Anno CA = anno terrestre + 2700; data iniziale predefinita 1 Gozran 4721 CA (`"4721-04-01"`).
- Fasce: Alba 5–7, Mattina 7–12, Pomeriggio 12–18, Sera 18–21, Notte 21–5.
- Velocità: 1, 2, 5, 10, 15, 30 minuti di gioco per minuto reale; predefinita 5. L'orologio parte fermo.
- Buio massimo circa 0,65; solo aree `esterno` meno le aree `stanza`/`segreto`.
- Nessun testo dei manuali nel repository (solo nomi di mesi e giorni).

## Review Focus

- Notte che attraversa la mezzanotte: fascia, fine fascia e "Ricomincia la Notte" devono restare coerenti (01:00 è Notte iniziata alle 21 del giorno prima).
- Stati salvati senza `tempo`: devono caricarsi e prendere i valori predefiniti.
- Fine mese, fine anno e 29 Calistril negli anni bisestili (4720 CA = 2020).
- Velocità alta (30×) con il tic di un secondo: non deve saltare la fine fascia senza fermarsi.
- TV aperta dopo l'avvio: deve ricevere subito fascia e buio (dentro il messaggio `scena`).

---

### Task 1: modulo `js/orologio.js`

**Files:** Create `js/orologio.js`; test: script Node nella cartella temporanea (il repo non ha un sistema di test).

**Interfaces – Produces:**
- `MESI: string[12]`, `GIORNI: string[7]`, `FASCE: {id, nome, icona, da, a}[]` (ore), `VELOCITA: number[]`
- `assicuraTempo(stato) -> {dataIniziale, minuti, velocita, mostraSuTV}` (minuti dalla mezzanotte della data iniziale; predefiniti `"4721-04-01"`, 480, 5, true)
- `momento(tempo) -> {anno, mese, giorno, settimana, ora, minuto, minutiGiorno, giornoCampagna}`
- `fasciaDi(minutiGiorno) -> fascia`, `limitiFascia(minuti) -> {inizio, fine}` (minuti assoluti)
- `buioDi(minutiGiorno) -> number` (0…0,65)
- `testoData(m) -> "Prosperodì 3 Gozran 4721 CA"`, `testoOra(m) -> "08:05"`
- `datiTV(tempo) -> {fascia, icona, data: "3 Gozran", giorno, buio}`

- [ ] Test: `momento` di `{dataIniziale:"4721-04-01", minuti:0}` → 1 Gozran 4721, Votodì (1/4/2021 era giovedì), giornoCampagna 1; minuti 1440·30 → 1 Desnus; `"4720-02-28"` + 1440 → 29 Calistril; `fasciaDi(60).id === 'notte'`, `fasciaDi(300).id === 'alba'`; `limitiFascia(1440+60)` → inizio 1260, fine 1740; `buioDi(720) === 0`, `buioDi(0) ≈ 0.65`.
- [ ] Implementare con `Date.UTC(anno-2700, …)` in UTC.
- [ ] Test verdi con Node.

### Task 2: barra dell'orologio del master

**Files:** Modify `index.html` (gruppo `#orologio` nella barra; data iniziale e "Mostra sulla TV" nel menu), `js/master.js`, `css/stile.css`, `sw.js` (aggiungere `js/orologio.js`).

**Interfaces – Consumes:** Task 1. **Produces:** `inviaTempo()` (manda `{tipo:'tempo', tempo: datiTV(...)}`), campo `tempo` nel messaggio `scena`.

- [ ] Barra: avvio/pausa (tasto spazio), testo data · ora · fascia · Giorno N, cursore della giornata (0–1439), velocità, +10 min, +1 ora, Riposo 8 ore, Giorno dopo (alle 5:00, inizio dell'Alba del giorno seguente).
- [ ] Scorrimento con un tic al secondo; salvataggio (`segnaModifica`) al più ogni 10 s mentre scorre e a ogni comando.
- [ ] Verifica nel browser.

### Task 3: avviso a fine fascia

**Files:** `index.html` (`<dialog id="dlgFascia">`), `js/master.js`.

- [ ] In scorrimento, se il tic supera `limitiFascia(minuti).fine`, l'orologio si ferma a `fine - 1` e apre il dialogo: "Passa alla <fascia successiva>" (minuti = fine, riprende) / "Ricomincia <fascia attuale>" (minuti = inizio, riprende) / "Resta fermo".
- [ ] Verifica nel browser con velocità 30×.

### Task 4: TV

**Files:** `js/giocatori.js`.

- [ ] Tela del buio per mappa (come la nebbia): esterni pieni, stanze e porte segrete tolte; disegnata dopo le toppe e prima della nebbia con alpha = buio, colore blu notte.
- [ ] Riquadro in alto a sinistra: icona, fascia, data breve, Giorno N.
- [ ] Messaggio `tempo` aggiorna solo questi dati e ridisegna.
- [ ] Verifica con la finestra giocatori aperta.

### Task 5: documentazione

- [ ] `docs/formato-dati.md`: `tempo` nello stato.
