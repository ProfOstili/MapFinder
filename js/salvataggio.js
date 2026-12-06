// Salvataggio dello stato della partita sul branch "stato" del repo.
// - Ogni modifica aggiorna subito la copia locale nel browser.
// - Se ci sono modifiche non salvate parte un conto alla rovescia (10 minuti):
//   allo scadere lo stato viene scritto nel repo. "Salva ora" salva subito.

import { CONFIG } from './config.js';
import { scriviLocale } from './stato.js';

const LEGGIMI = `# Salvataggi di MapFinder

Questo branch contiene solo i file di stato delle partite (\`stato/<avventura>.json\`),
scritti automaticamente dall'app. Il codice è sul branch principale.
`;

export class Salvataggio {
  constructor({ github, avventura, leggiDati, aggiornaInterfaccia }) {
    this.github = github;
    this.avventura = avventura;
    this.leggiDati = leggiDati;
    this.aggiornaInterfaccia = aggiornaInterfaccia;
    this.sporco = false;
    this.scadenza = null;       // timestamp del prossimo salvataggio automatico
    this.inCorso = false;
    this.errore = null;
    this.sha = null;
    this.ultimoSalvataggio = null;
    this.timer = setInterval(() => this.tic(), 1000);
  }

  get percorso() { return `stato/${this.avventura}.json`; }

  async leggiRemoto() {
    const f = await this.github.leggiFile(this.percorso, CONFIG.ramoStato);
    if (!f) return null;
    this.sha = f.sha;
    return JSON.parse(f.testo);
  }

  segnaModifica() {
    const dati = this.leggiDati();
    dati.aggiornato = new Date().toISOString();
    this.sporco = true;
    scriviLocale(this.avventura, dati, true);
    if (!this.scadenza && this.github.token) this.scadenza = Date.now() + CONFIG.intervalloSalvataggioSec * 1000;
    this.aggiornaInterfaccia();
  }

  secondiMancanti() {
    return this.scadenza ? Math.max(0, Math.ceil((this.scadenza - Date.now()) / 1000)) : null;
  }

  tic() {
    if (this.sporco && !this.scadenza && this.github.token) {
      this.scadenza = Date.now() + CONFIG.intervalloSalvataggioSec * 1000;
    }
    if (this.scadenza && Date.now() >= this.scadenza && !this.inCorso) this.salvaOra();
    this.aggiornaInterfaccia();
  }

  async salvaOra() {
    if (this.inCorso) return;
    if (!this.github.token) {
      this.errore = 'Manca il token GitHub: lo stato è salvato solo nel browser';
      this.aggiornaInterfaccia();
      return false;
    }
    this.inCorso = true;
    this.errore = null;
    this.aggiornaInterfaccia();
    const dati = this.leggiDati();
    const testo = JSON.stringify(dati, null, 1);
    const messaggio = `Salvataggio ${this.avventura} – ${new Date().toLocaleString('it-IT')}`;
    try {
      if (!this.verificatoRamo) {
        if (!(await this.github.esisteRamo(CONFIG.ramoStato))) {
          await this.github.creaRamoOrfano(CONFIG.ramoStato, LEGGIMI);
        }
        this.verificatoRamo = true;
      }
      if (!this.sha) this.sha = (await this.github.leggiFile(this.percorso, CONFIG.ramoStato))?.sha ?? null;
      try {
        this.sha = await this.github.scriviFile(this.percorso, CONFIG.ramoStato, testo, messaggio, this.sha);
      } catch (e) {
        if (e.stato !== 409 && e.stato !== 422) throw e;
        // Lo sha non è più quello attuale: rileggo e riprovo una volta.
        this.sha = (await this.github.leggiFile(this.percorso, CONFIG.ramoStato))?.sha ?? null;
        this.sha = await this.github.scriviFile(this.percorso, CONFIG.ramoStato, testo, messaggio, this.sha);
      }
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
      this.errore = e.message;
      this.scadenza = Date.now() + CONFIG.riprovaDopoErroreSec * 1000;
      return false;
    } finally {
      this.inCorso = false;
      this.aggiornaInterfaccia();
    }
  }
}
