// Salvataggio dello stato della partita nella cartella MapFinder: salvataggi/<avventura>.json
// - Ogni modifica aggiorna subito la copia di riserva nel browser.
// - Se ci sono modifiche non salvate parte un conto alla rovescia (10 minuti):
//   allo scadere lo stato viene scritto nel file. "Salva ora" salva subito.

import { CONFIG } from './config.js';
import { scriviLocale } from './stato.js';
import { leggiJSON, scriviJSON, FileMancante } from './cartella.js';

export class Salvataggio {
  constructor({ avventura, leggiDati, aggiornaInterfaccia }) {
    this.avventura = avventura;
    this.leggiDati = leggiDati;
    this.aggiornaInterfaccia = aggiornaInterfaccia;
    this.sporco = false;
    this.scadenza = null;       // timestamp del prossimo salvataggio automatico
    this.inCorso = false;
    this.errore = null;
    this.ultimoSalvataggio = null;
    this.timer = setInterval(() => this.tic(), 1000);
  }

  get percorso() { return `salvataggi/${this.avventura}.json`; }

  async leggiFile() {
    try { return await leggiJSON(this.percorso); } catch (e) {
      if (e instanceof FileMancante) return null;
      throw e;
    }
  }

  segnaModifica() {
    const dati = this.leggiDati();
    dati.aggiornato = new Date().toISOString();
    this.sporco = true;
    scriviLocale(this.avventura, dati, true);
    this.scadenza ??= Date.now() + CONFIG.intervalloSalvataggioSec * 1000;
    this.aggiornaInterfaccia();
  }

  secondiMancanti() {
    return this.scadenza ? Math.max(0, Math.ceil((this.scadenza - Date.now()) / 1000)) : null;
  }

  tic() {
    if (this.sporco && !this.scadenza) this.scadenza = Date.now() + CONFIG.intervalloSalvataggioSec * 1000;
    if (this.scadenza && Date.now() >= this.scadenza && !this.inCorso) this.salvaOra();
    this.aggiornaInterfaccia();
  }

  async salvaOra() {
    if (this.inCorso) return false;
    this.inCorso = true;
    this.errore = null;
    this.aggiornaInterfaccia();
    const dati = this.leggiDati();
    try {
      await scriviJSON(this.percorso, dati);
      // Se nel frattempo non ci sono state altre modifiche, siamo in pari.
      if (this.leggiDati().aggiornato === dati.aggiornato) {
        this.sporco = false;
        this.scadenza = null;
        scriviLocale(this.avventura, dati, false);
      } else {
        this.scadenza = Date.now() + CONFIG.intervalloSalvataggioSec * 1000;
      }
      this.ultimoSalvataggio = new Date();
      return true;
    } catch (e) {
      this.errore = e.name === 'NotAllowedError' ? 'Permesso sulla cartella negato: ricarica la pagina e riapri la cartella' : e.message;
      this.scadenza = Date.now() + CONFIG.riprovaDopoErroreSec * 1000;
      return false;
    } finally {
      this.inCorso = false;
      this.aggiornaInterfaccia();
    }
  }
}
