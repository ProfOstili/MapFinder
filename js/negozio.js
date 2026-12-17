// Negozi di Otari: merce della settimana, acquisti e ordini. Solo calcoli, niente pagina.
// Il catalogo viene da avventure/<avv>/negozi.json (cartella dati); lo stato sta in stato.negozio.
// Progetto: docs/superpowers/specs/2026-12-08-negozio-otari-design.md

import { momento } from './orologio.js';
import { oggi } from './diario.js';
import { assicuraBottino, formattaMo } from './bottino.js';

export const CATEGORIE = [
  { id: 'armi', nome: 'Armi' }, { id: 'armature', nome: 'Armature e scudi' }, { id: 'munizioni', nome: 'Munizioni' },
  { id: 'pozioni', nome: 'Pozioni ed elisir' }, { id: 'alchemici', nome: 'Alchemici' }, { id: 'pergamene', nome: 'Pergamene' },
  { id: 'bacchette', nome: 'Bacchette' }, { id: 'talismani', nome: 'Talismani' }, { id: 'rune', nome: 'Rune' },
  { id: 'magici', nome: 'Oggetti magici' }, { id: 'equipaggiamento', nome: 'Equipaggiamento' },
];
const GIORNO = 1440;
const SCARTO_ANNI = 2700;

export function assicuraNegozio(stato) {
  const n = stato.negozio ?? (stato.negozio = {});
  if (n.settimana === undefined) n.settimana = null;
  if (!Array.isArray(n.merce)) n.merce = [];
  if (!Array.isArray(n.ordini)) n.ordini = [];
  if (!Number.isFinite(n.limiteOrdini)) n.limiteOrdini = 10;
  return n;
}

// Settimane da Lunadì a Soledì, contate da un lunedì fisso (5 gennaio 1970, giorno 4 dall'epoca).
export function numeroSettimana(tempo) {
  const m = momento(tempo);
  const giorni = Date.UTC(m.anno - SCARTO_ANNI, m.mese, m.giorno) / 86400000;
  return Math.floor((giorni - 4) / 7);
}

// Per ogni negozio: 6 + livello oggetti a rotazione, pescati senza ripetizioni con peso 2^(−livello/2).
export function estraiMerce(catalogo, rnd = Math.random) {
  const merce = [];
  for (const neg of catalogo.negozi) {
    const mucchio = catalogo.oggetti.filter((o) => !o.base && o.negozi.includes(neg.id));
    const quanti = Math.min(6 + neg.livello, mucchio.length);
    for (let i = 0; i < quanti; i++) {
      const pesi = mucchio.map((o) => 2 ** (-o.livello / 2));
      let r = rnd() * pesi.reduce((a, b) => a + b, 0);
      let k = 0;
      while (k < mucchio.length - 1 && r >= pesi[k]) { r -= pesi[k]; k++; }
      const [o] = mucchio.splice(k, 1);
      merce.push({ id: o.id, negozio: neg.id, quantita: o.monouso ? 1 + Math.floor(rnd() * 4) : 1 });
    }
  }
  return merce;
}

// Rifà la merce la prima volta e quando l'orologio entra in una settimana successiva (mai all'indietro).
export function aggiornaSettimana(stato, catalogo, tempo, rnd = Math.random) {
  const n = assicuraNegozio(stato);
  const sett = numeroSettimana(tempo);
  if (n.settimana !== null && sett <= n.settimana) return false;
  n.merce = estraiMerce(catalogo, rnd);
  n.settimana = sett;
  return true;
}

export function nuovaMerce(stato, catalogo, tempo, rnd = Math.random) {
  const n = assicuraNegozio(stato);
  n.merce = estraiMerce(catalogo, rnd);
  n.settimana = numeroSettimana(tempo);
}

const perId = (catalogo) => {
  if (!catalogo._perId) {
    Object.defineProperty(catalogo, '_perId', { value: new Map(catalogo.oggetti.map((o) => [o.id, o])), enumerable: false });
  }
  return catalogo._perId;
};
const negozioDi = (catalogo, id) => catalogo.negozi.find((x) => x.id === id);

// [{oggetto, negozio, quantita}]: la merce base (quantita null) e quella a rotazione con pezzi rimasti.
export function merceInVendita(catalogo, statoNegozio) {
  const righe = [];
  for (const o of catalogo.oggetti) {
    if (!o.base) continue;
    for (const id of o.negozi) { const negozio = negozioDi(catalogo, id); if (negozio) righe.push({ oggetto: o, negozio, quantita: null }); }
  }
  for (const m of statoNegozio.merce ?? []) {
    const o = perId(catalogo).get(m.id);
    const negozio = negozioDi(catalogo, m.negozio);
    if (o && negozio && m.quantita > 0) righe.push({ oggetto: o, negozio, quantita: m.quantita });
  }
  return righe;
}

// Righe di merceInVendita raggruppate per oggetto: { oggetto, quantita, righe }. quantita è la somma delle copie,
// o null se almeno un negozio lo ha sempre (oggetti di base). Le righe restano nell'ordine di arrivo.
export function raggruppaPerOggetto(righe) {
  const gruppi = new Map();
  for (const r of righe) {
    const g = gruppi.get(r.oggetto.id) ?? { oggetto: r.oggetto, quantita: 0, righe: [] };
    g.righe.push(r);
    g.quantita = g.quantita === null || r.quantita == null ? null : g.quantita + r.quantita;
    gruppi.set(r.oggetto.id, g);
  }
  return [...gruppi.values()];
}

// Oggetti da ordinare: fino a limiteOrdini, non in vendita questa settimana; negozi dal livello più alto.
export function ordinabili(catalogo, statoNegozio) {
  const inVendita = new Set(merceInVendita(catalogo, statoNegozio).map((r) => r.oggetto.id));
  const limite = statoNegozio.limiteOrdini ?? 10;
  const righe = [];
  for (const o of catalogo.oggetti) {
    if (o.livello > limite || inVendita.has(o.id) || !o.ordinabile?.length) continue;
    const negozi = o.ordinabile.map((id) => negozioDi(catalogo, id)).filter(Boolean).sort((a, b) => b.livello - a.livello);
    if (negozi.length) righe.push({ oggetto: o, negozi });
  }
  return righe;
}

export const giorniConsegna = (livello, rnd = Math.random) => (livello <= 5 ? 1 + Math.floor(rnd() * 4) : 7);
export const prezzoOrdineMr = (prezzoMr) => Math.round(prezzoMr * 1.1);
export const testoPrezzo = (mr) => formattaMo(mr / 100);

const idUnico = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function voceAcquisto(oggetto, negozio, quantita, chi, prezzo) {
  const v = {
    chiave: `acquisto/${idUnico()}`, origine: 'acquisto', catalogo: oggetto.id, mappa: 'otari', area: negozio.area,
    nome: oggetto.nome, livello: oggetto.livello, prezzo, quantita, chi, identificato: true, preso: oggi(), rif: [],
  };
  if (oggetto.variante) v.variante = oggetto.variante;
  return v;
}

// Compra `quantita` pezzi; null se i pezzi non bastano. Restituisce la nuova voce del bottino.
export function compra(stato, catalogo, { id, negozio }, quantita, chi) {
  const n = assicuraNegozio(stato);
  const oggetto = perId(catalogo).get(id);
  const neg = negozioDi(catalogo, negozio);
  if (!oggetto || !neg || !(quantita >= 1)) return null;
  if (!oggetto.base) {
    const m = n.merce.find((x) => x.id === id && x.negozio === negozio);
    if (!m || m.quantita < quantita) return null;
    m.quantita -= quantita;
  } else if (!oggetto.negozi.includes(negozio)) return null;
  const voce = voceAcquisto(oggetto, neg, quantita, chi, oggetto.prezzo);
  assicuraBottino(stato).push(voce);
  return voce;
}

export function ordina(stato, oggetto, negozio, chi, minutiOra, giorni) {
  const ordine = {
    id: `o${idUnico()}`, oggetto: oggetto.id, nome: oggetto.nome, variante: oggetto.variante ?? null,
    livello: oggetto.livello, negozio: negozio.id, area: negozio.area, chi,
    prezzo: testoPrezzo(prezzoOrdineMr(oggetto.prezzoMr)), ordinatoA: minutiOra, arrivoA: minutiOra + giorni * GIORNO,
    consegnato: false, avvisato: false,
  };
  assicuraNegozio(stato).ordini.push(ordine);
  return ordine;
}

export function ordiniDaAvvisare(stato, minutiOra) {
  return assicuraNegozio(stato).ordini.filter((o) => !o.consegnato && !o.avvisato && o.arrivoA <= minutiOra);
}

// Consegna un ordine arrivato: entra nel bottino come un acquisto (anche se l'oggetto non è più nel catalogo).
export function consegna(stato, catalogo, idOrdine) {
  const o = assicuraNegozio(stato).ordini.find((x) => x.id === idOrdine);
  if (!o || o.consegnato) return null;
  const oggetto = perId(catalogo).get(o.oggetto) ?? { id: o.oggetto, nome: o.nome, variante: o.variante, livello: o.livello };
  const negozio = negozioDi(catalogo, o.negozio) ?? { id: o.negozio, area: o.area };
  const voce = voceAcquisto(oggetto, negozio, 1, o.chi, o.prezzo);
  assicuraBottino(stato).push(voce);
  o.consegnato = true;
  return voce;
}

export function annullaOrdine(stato, idOrdine) {
  const n = assicuraNegozio(stato);
  n.ordini = n.ordini.filter((o) => o.id !== idOrdine);
}
