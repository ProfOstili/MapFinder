// Bottino del gruppo: gli oggetti del tesoro che i personaggi hanno preso, chi li porta
// e se li hanno già identificati. Vive nello stato della partita (stato.bottino) e si salva con esso.
//
// Voce: { chiave, mappa, area, nome, rif, variante?, livello?, prezzo?, quantita?, chi, identificato, preso }
// chiave = "<mappa>/<sezione dei testi>/<nome>": lo stesso oggetto resta preso anche se la stanza
// è divisa in più aree sulla mappa (es. E23a…E23e usano il testo di E23).

import { oggi } from './diario.js';

export function assicuraBottino(stato) {
  if (!Array.isArray(stato.bottino)) stato.bottino = [];
  return stato.bottino;
}

export const chiaveOggetto = (mappa, sezione, nome) => `${mappa}/${sezione}/${nome}`;

export function trovaPreso(stato, chiave) {
  return assicuraBottino(stato).find((b) => b.chiave === chiave) ?? null;
}

// Assegna l'oggetto a qualcuno (chi = '' lo rimette nella stanza).
export function assegna(stato, { mappa, sezione, oggetto }, chi) {
  const chiave = chiaveOggetto(mappa, sezione, oggetto.nome);
  const voce = trovaPreso(stato, chiave);
  if (!chi) {
    stato.bottino = assicuraBottino(stato).filter((b) => b.chiave !== chiave);
    return null;
  }
  if (voce) { voce.chi = chi; return voce; }
  const nuova = {
    chiave, mappa, area: sezione, nome: oggetto.nome, rif: oggetto.rif ?? [], chi, identificato: false, preso: oggi(),
  };
  for (const k of ['variante', 'livello', 'prezzo', 'quantita']) if (oggetto[k] != null) nuova[k] = oggetto[k];
  assicuraBottino(stato).push(nuova);
  return nuova;
}

// "1.500 mo" -> 1500, "3 ma" -> 0.3, "5 mr" -> 0.05 (monete d'oro); null se non si legge.
export function valoreInMo(prezzo) {
  // Formato italiano: punto per le migliaia, virgola per i decimali ("1.358,02 mo").
  const m = /([\d.,]+)\s*m([oar])/.exec(prezzo ?? '');
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, '').replace(',', '.'));
  return n * { o: 1, a: 0.1, r: 0.01 }[m[2]];
}

export function formattaMo(v) {
  return `${v.toLocaleString('it-IT', { maximumFractionDigits: 2 })} mo`;
}
