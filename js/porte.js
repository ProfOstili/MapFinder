// Porte segnate dal master con un clic: la TV le ridisegna ben visibili, aperte o chiuse.
// Stanno in stato.porte["<mappa>"] = [{ id, x, y, v, aperta }]: (x, y) è il centro della porta in quadretti,
// sul bordo tra due quadretti; v = verticale (sulla linea x intera), altrimenti orizzontale (linea y intera).

import { puntoInPoligono } from './geometria.js';

export function assicuraPorte(stato, mappa) {
  stato.porte ??= {};
  stato.porte[mappa] ??= [];
  return stato.porte[mappa];
}

// Il bordo di quadretto più vicino al punto cliccato.
export function agganciaPorta([x, y]) {
  const dx = Math.abs(x - Math.round(x)), dy = Math.abs(y - Math.round(y));
  return dx <= dy
    ? { x: Math.round(x), y: Math.floor(y) + 0.5, v: true }
    : { x: Math.floor(x) + 0.5, y: Math.round(y), v: false };
}

const vicina = (porte, [x, y], soglia = 0.5) => porte.findIndex((p) => Math.hypot(p.x - x, p.y - y) <= soglia);

// Clic dello strumento Porta: sulla porta la apre/chiude (o la toglie con togli), altrove ne aggiunge una chiusa.
// Restituisce 'aggiunta' | 'aperta' | 'chiusa' | 'tolta' | null.
export function clicPorta(stato, mappa, punto, { togli = false } = {}) {
  const porte = assicuraPorte(stato, mappa);
  const i = vicina(porte, punto);
  if (i >= 0) {
    if (togli) { porte.splice(i, 1); return 'tolta'; }
    porte[i].aperta = !porte[i].aperta;
    return porte[i].aperta ? 'aperta' : 'chiusa';
  }
  if (togli) return null;
  const a = agganciaPorta(punto);
  if (vicina(porte, [a.x, a.y], 0.1) >= 0) return null;
  porte.push({ id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, ...a, aperta: false });
  return 'aggiunta';
}

export function trovaPorta(stato, mappa, punto) {
  const porte = assicuraPorte(stato, mappa);
  return porte[vicina(porte, punto)];
}

// Gira di 90° restando sul bordo dei quadretti; girarla due volte la riporta dov'era.
export function giraPorta(p) {
  if (p.v) Object.assign(p, { x: p.x + 0.5, y: p.y - 0.5, v: false });
  else Object.assign(p, { x: p.x - 0.5, y: p.y + 0.5, v: true });
}

// Trascinata: si riaggancia al bordo più vicino al cursore (e ne prende il verso).
export function spostaPorta(p, punto) {
  Object.assign(p, agganciaPorta(punto));
}

export function togliPorta(stato, mappa, id) {
  const porte = assicuraPorte(stato, mappa);
  const i = porte.findIndex((p) => p.id === id);
  if (i >= 0) porte.splice(i, 1);
}

// Il punto è scoperto? Vale l'ultimo evento che lo riguarda: area rivelata/nascosta o tratto di pennello.
function scoperto(punto, def, sm) {
  const rivelate = new Set(sm.rivelate ?? []);
  let seq = -1, si = false;
  for (const a of def.aree) {
    if (a.tipo === 'luogo' || !a.poligono || !puntoInPoligono(punto, a.poligono)) continue;
    const s = sm.ultimoCambio?.[a.id] ?? 0;
    if (s >= seq && (rivelate.has(a.id) || s > 0)) { seq = s; si = rivelate.has(a.id); }
  }
  for (const t of sm.tratti ?? []) {
    if (t.s < seq) continue;
    if (t.p.some((q) => Math.hypot(q[0] - punto[0], q[1] - punto[1]) <= t.r)) { seq = t.s; si = t.m === 'r'; }
  }
  return si;
}

// Le porte da mostrare ai giocatori: quelle con almeno un lato scoperto.
export function porteVisibili(porte, def, sm) {
  return (porte ?? []).filter((p) => {
    const lati = p.v ? [[p.x - 0.35, p.y], [p.x + 0.35, p.y]] : [[p.x, p.y - 0.35], [p.x, p.y + 0.35]];
    return lati.some((q) => scoperto(q, def, sm));
  });
}

// Disegno della porta in coordinate della mappa (1 = un quadretto). Serve a master e TV.
// alone: sfocatura del bagliore in pixel dello schermo (l'ombra del canvas non segue la scala), 0 = niente.
export function disegnaPorta(ctx, p, { alone = 0 } = {}) {
  ctx.save();
  ctx.translate(p.x, p.y);
  if (!p.v) ctx.rotate(Math.PI / 2);          // disegnata verticale, poi ruotata
  const L = 0.92, S = 0.26;                    // lunghezza e spessore in quadretti
  if (alone) { ctx.shadowColor = 'rgba(255,214,120,.95)'; ctx.shadowBlur = alone; }
  if (!p.aperta) {
    ctx.fillStyle = '#9a6a35';
    ctx.strokeStyle = '#fff4d6';
    ctx.lineWidth = 0.07;
    ctx.beginPath(); ctx.rect(-S / 2, -L / 2, S, L); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(60,35,12,.8)'; ctx.lineWidth = 0.035;   // assi del legno
    ctx.beginPath(); ctx.moveTo(-S / 2, -L / 6); ctx.lineTo(S / 2, -L / 6); ctx.moveTo(-S / 2, L / 6); ctx.lineTo(S / 2, L / 6); ctx.stroke();
    ctx.fillStyle = '#ffd36b';                                         // maniglia
    ctx.beginPath(); ctx.arc(0, L * 0.3, 0.05, 0, Math.PI * 2); ctx.fill();
  } else {
    // Aperta: il telaio tratteggiato e l'anta girata sul cardine
    ctx.setLineDash([0.1, 0.08]);
    ctx.strokeStyle = 'rgba(255,244,214,.9)'; ctx.lineWidth = 0.06;
    ctx.beginPath(); ctx.moveTo(0, -L / 2); ctx.lineTo(0, L / 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#9a6a35'; ctx.strokeStyle = '#fff4d6'; ctx.lineWidth = 0.05;
    ctx.beginPath(); ctx.rect(0, -L / 2 - S * 0.15, L * 0.95, S * 0.55); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
