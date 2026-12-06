// Diario di viaggio dei giocatori: note datate legate a un'area di una mappa.
// Vive nello stato della partita (stato.diario, stato.autori) e si salva con esso.

export const AUTORE_PREDEFINITO = 'Gruppo';

export function oggi() {
  const d = new Date();
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function assicuraDiario(stato) {
  if (!Array.isArray(stato.diario)) stato.diario = [];
  if (!Array.isArray(stato.autori) || !stato.autori.length) stato.autori = [AUTORE_PREDEFINITO];
  if (!stato.autori.includes(AUTORE_PREDEFINITO)) stato.autori.unshift(AUTORE_PREDEFINITO);
  return stato.diario;
}

// Ordine cronologico inverso: data della nota, poi momento di creazione.
export const piuRecentiPrima = (a, b) => (b.data + b.creato).localeCompare(a.data + a.creato);

export function noteArea(stato, mappa, area) {
  return assicuraDiario(stato).filter((n) => n.mappa === mappa && n.area === area).sort(piuRecentiPrima);
}

export function conteggiMappa(stato, mappa) {
  const c = {};
  for (const n of assicuraDiario(stato)) if (n.mappa === mappa) c[n.area] = (c[n.area] ?? 0) + 1;
  return c;
}

export function aggiungiNota(stato, { mappa, area, testo, autore, data }) {
  const nota = {
    id: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    mappa, area, testo: testo.trim(), autore: autore || AUTORE_PREDEFINITO, data: data || oggi(),
    creato: new Date().toISOString(),
  };
  assicuraDiario(stato).push(nota);
  ricordaAutore(stato, nota.autore);
  return nota;
}

export function eliminaNota(stato, id) {
  stato.diario = assicuraDiario(stato).filter((n) => n.id !== id);
}

export function ricordaAutore(stato, nome) {
  assicuraDiario(stato);
  nome = (nome ?? '').trim();
  if (nome && !stato.autori.includes(nome)) stato.autori.push(nome);
}

export function rinominaAreaNelDiario(stato, mappa, vecchio, nuovo) {
  for (const n of assicuraDiario(stato)) if (n.mappa === mappa && n.area === vecchio) n.area = nuovo;
}

// "2026-12-06" -> "6 dic 2026"
const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
export function dataLeggibile(iso) {
  const [a, m, g] = (iso ?? '').split('-').map(Number);
  if (!a || !m || !g) return iso ?? '';
  return `${g} ${MESI[m - 1]} ${a}`;
}
