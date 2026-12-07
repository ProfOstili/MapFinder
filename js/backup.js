// Backup automatico della cartella MapFinder.
// Ogni tanto (se ci sono state modifiche) copia indice, mappe, aree e salvataggi in una
// cartella datata: nella sottocartella "backup" della cartella MapFinder oppure in una
// cartella scelta dal master (es. dentro OneDrive, così finisce anche nel cloud).
// Tiene solo gli ultimi N backup.

import {
  cartellaAperta, copiaCartella, modifiche, cartellaBackupRicordata, permesso,
} from './cartella.js';

const CHIAVE = 'mapfinder:backup';
const PREFISSO = 'MapFinder-';
export const SOTTOCARTELLA = 'backup';

export function leggiImpostazioni() {
  try { return { intervalloMin: 30, tieni: 10, ...JSON.parse(localStorage.getItem(CHIAVE)) }; } catch {
    return { intervalloMin: 30, tieni: 10 };
  }
}
export function scriviImpostazioni(i) { localStorage.setItem(CHIAVE, JSON.stringify(i)); }

const z = (n) => String(n).padStart(2, '0');
function nomeBackup(d = new Date()) {
  return `${PREFISSO}${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}-${z(d.getMinutes())}-${z(d.getSeconds())}`;
}

export class Backup {
  constructor({ aggiorna }) {
    this.aggiorna = aggiorna;     // callback per l'interfaccia
    this.inCorso = false;
    this.errore = null;
    this.destinazioneEsterna = null;  // handle della cartella scelta, se c'è
    this.ultimo = Number(localStorage.getItem(CHIAVE + ':ultimo')) || 0;
    this.timer = null;
  }

  // Da chiamare dopo l'apertura della cartella MapFinder.
  async avvia() {
    const h = await cartellaBackupRicordata();
    if (h) {
      this.destinazioneEsterna = h;
      if (!(await permesso(h))) this.errore = `Serve il permesso sulla cartella di backup "${h.name}": aprila dal menu ☰ → Backup`;
    }
    this.timer = setInterval(() => this.controlla(), 60 * 1000);
    // Un backup all'inizio della sessione, se l'ultimo è vecchio: protegge da errori durante la partita.
    await this.controlla({ ancheSenzaModifiche: true });
  }

  get nomeDestinazione() {
    return this.destinazioneEsterna ? this.destinazioneEsterna.name : `${cartellaAperta()?.name ?? 'MapFinder'}\\${SOTTOCARTELLA}`;
  }

  async controlla({ ancheSenzaModifiche = false } = {}) {
    const { intervalloMin } = leggiImpostazioni();
    if (!intervalloMin) return;
    const scaduto = Date.now() - this.ultimo >= intervalloMin * 60 * 1000;
    if (scaduto && (modifiche.dalBackup || ancheSenzaModifiche)) await this.esegui();
  }

  async destinazione() {
    if (this.destinazioneEsterna) {
      if (!(await permesso(this.destinazioneEsterna))) {
        throw new Error(`manca il permesso sulla cartella "${this.destinazioneEsterna.name}" (menu ☰ → Backup)`);
      }
      return this.destinazioneEsterna;
    }
    return cartellaAperta().getDirectoryHandle(SOTTOCARTELLA, { create: true });
  }

  async esegui() {
    if (this.inCorso || !cartellaAperta()) return false;
    this.inCorso = true;
    this.aggiorna();
    try {
      const radice = cartellaAperta();
      const dest = await this.destinazione();
      if (await dest.isSameEntry(radice)) throw new Error('la cartella di backup non può essere la cartella MapFinder stessa');
      modifiche.dalBackup = false;
      const nome = nomeBackup();
      const cartella = await dest.getDirectoryHandle(nome, { create: true });
      await copiaCartella(radice, cartella, (n) => n === SOTTOCARTELLA || n.startsWith(PREFISSO) || n.endsWith('.crswap'));
      await this.pota(dest);
      this.ultimo = Date.now();
      localStorage.setItem(CHIAVE + ':ultimo', String(this.ultimo));
      this.errore = null;
      return true;
    } catch (e) {
      modifiche.dalBackup = true;
      this.errore = `Backup non riuscito: ${e.message}`;
      return false;
    } finally {
      this.inCorso = false;
      this.aggiorna();
    }
  }

  // Elimina i backup più vecchi oltre il numero da tenere.
  async pota(dest) {
    const { tieni } = leggiImpostazioni();
    const nomi = [];
    for await (const [n, h] of dest.entries()) if (h.kind === 'directory' && n.startsWith(PREFISSO)) nomi.push(n);
    nomi.sort();
    for (const n of nomi.slice(0, Math.max(0, nomi.length - tieni))) await dest.removeEntry(n, { recursive: true });
  }

  async elenco() {
    try {
      const dest = await this.destinazione();
      const nomi = [];
      for await (const [n, h] of dest.entries()) if (h.kind === 'directory' && n.startsWith(PREFISSO)) nomi.push(n);
      return nomi.sort().reverse();
    } catch { return []; }
  }
}
