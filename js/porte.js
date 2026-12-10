// Porte segnate dal master: la TV le ridisegna ben visibili, aperte o chiuse.
// Si tracciano trascinando da un capo all'altro, così prendono posizione e larghezza esatte della mappa
// (le porte disegnate non stanno sempre sulle linee della griglia e possono essere larghe più quadretti).
// Stanno in stato.porte["<mappa>"] = [{ id, a: [x, y], b: [x, y], aperta }], in quadretti.

import { puntoInPoligono } from './geometria.js';

const QUARTO = (n) => Math.round(n * 4) / 4;
export const aggancia = ([x, y]) => [QUARTO(x), QUARTO(y)];

// Le porte del primo sistema ({ x, y, v }: un quadretto sul bordo della griglia) diventano segmenti.
function converti(p) {
  if (p.a) return p;
  const { x, y, v } = p;
  delete p.x; delete p.y; delete p.v;
  Object.assign(p, v ? { a: [x, y - 0.5], b: [x, y + 0.5] } : { a: [x - 0.5, y], b: [x + 0.5, y] });
  return p;
}

export function assicuraPorte(stato, mappa) {
  stato.porte ??= {};
  stato.porte[mappa] ??= [];
  stato.porte[mappa].forEach(converti);
  return stato.porte[mappa];
}

// Quasi orizzontale o quasi verticale? Allora la raddrizza (il capo b si allinea ad a).
function raddrizza(a, b) {
  const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
  if (dy <= dx * 0.25) return [b[0], a[1]];
  if (dx <= dy * 0.25) return [a[0], b[1]];
  return b;
}

// Nuova porta da a a b (punti del trascinamento); null se è troppo corta (era solo un clic).
export function nuovaPorta(stato, mappa, da, a) {
  const pa = aggancia(da);
  const pb = raddrizza(pa, aggancia(a));
  if (Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) < 0.4) return null;
  const p = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, a: pa, b: pb, aperta: false };
  assicuraPorte(stato, mappa).push(p);
  return p;
}

function distanzaSegmento([x, y], a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
  return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
}

// La porta sotto il punto: { porta, estremo: 'a' | 'b' | null } (estremo = vicino a un capo), o null.
export function trovaPorta(stato, mappa, punto, soglia = 0.35) {
  let meglio = null, d0 = Infinity;
  for (const porta of assicuraPorte(stato, mappa)) {
    const d = distanzaSegmento(punto, porta.a, porta.b);
    if (d <= soglia && d < d0) { d0 = d; meglio = porta; }
  }
  if (!meglio) return null;
  const vicino = (q) => Math.hypot(q[0] - punto[0], q[1] - punto[1]) <= 0.3;
  return { porta: meglio, estremo: vicino(meglio.a) ? 'a' : vicino(meglio.b) ? 'b' : null };
}

// Sposta tutta la porta di [dx, dy] (a quarti di quadretto).
export function spostaPorta(p, [dx, dy]) {
  const d = aggancia([dx, dy]);
  p.a = [p.a[0] + d[0], p.a[1] + d[1]];
  p.b = [p.b[0] + d[0], p.b[1] + d[1]];
}

// Allunga/accorcia o gira la porta trascinandone un capo.
export function spostaEstremo(p, quale, punto) {
  const altro = quale === 'a' ? p.b : p.a;
  p[quale] = raddrizza(altro, aggancia(punto));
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

// Le porte da mostrare ai giocatori: quelle con almeno un lato scoperto (guardando dal centro, di qua e di là).
export function porteVisibili(porte, def, sm) {
  return (porte ?? []).map((p) => converti({ ...p })).filter((p) => {
    const cx = (p.a[0] + p.b[0]) / 2, cy = (p.a[1] + p.b[1]) / 2;
    const l = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) || 1;
    const nx = -(p.b[1] - p.a[1]) / l * 0.35, ny = (p.b[0] - p.a[0]) / l * 0.35;
    return [[cx + nx, cy + ny], [cx - nx, cy - ny]].some((q) => scoperto(q, def, sm));
  });
}

// Disegno della porta in coordinate della mappa (1 = un quadretto). Serve a master e TV.
// alone: sfocatura del bagliore in pixel dello schermo (l'ombra del canvas non segue la scala), 0 = niente.
export function disegnaPorta(ctx, porta, { alone = 0, capi = false } = {}) {
  const p = converti({ ...porta });
  const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
  if (L < 0.05) return;
  const S = 0.26;                                     // spessore in quadretti
  const doppia = L > 1.5;                              // porte larghe: due ante
  ctx.save();
  ctx.translate((p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2);
  ctx.rotate(Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]));   // la porta corre lungo l'asse x
  if (alone) { ctx.shadowColor = 'rgba(255,214,120,.95)'; ctx.shadowBlur = alone; }
  if (!p.aperta) {
    ctx.fillStyle = '#9a6a35';
    ctx.strokeStyle = '#fff4d6';
    ctx.lineWidth = 0.07;
    ctx.beginPath(); ctx.rect(-L / 2, -S / 2, L, S); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(60,35,12,.8)'; ctx.lineWidth = 0.035;   // assi del legno
    ctx.beginPath();
    const assi = Math.max(2, Math.round(L * 3));
    for (let i = 1; i < assi; i++) { const x = -L / 2 + (L * i) / assi; ctx.moveTo(x, -S / 2); ctx.lineTo(x, S / 2); }
    ctx.stroke();
    if (doppia) { ctx.strokeStyle = '#fff4d6'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(0, -S / 2); ctx.lineTo(0, S / 2); ctx.stroke(); }
    ctx.fillStyle = '#ffd36b';                                         // maniglie
    for (const x of doppia ? [-0.12, 0.12] : [L * 0.3]) { ctx.beginPath(); ctx.arc(x, 0, 0.05, 0, Math.PI * 2); ctx.fill(); }
  } else {
    // Aperta: il telaio tratteggiato e le ante girate sui cardini
    ctx.setLineDash([0.1, 0.08]);
    ctx.strokeStyle = 'rgba(255,244,214,.9)'; ctx.lineWidth = 0.06;
    ctx.beginPath(); ctx.moveTo(-L / 2, 0); ctx.lineTo(L / 2, 0); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#9a6a35'; ctx.strokeStyle = '#fff4d6'; ctx.lineWidth = 0.05;
    const anta = doppia ? L / 2 : L;
    const cardini = doppia ? [-L / 2, L / 2 - S * 0.55] : [-L / 2];
    for (const x of cardini) { ctx.beginPath(); ctx.rect(x, -anta * 0.95, S * 0.55, anta * 0.95); ctx.fill(); ctx.stroke(); }
  }
  ctx.restore();
  if (capi) {                                           // maniglie dei capi, per allungarla o girarla
    ctx.save();
    ctx.fillStyle = '#ffd36b'; ctx.strokeStyle = '#1a1206'; ctx.lineWidth = 0.04;
    for (const q of [p.a, p.b]) { ctx.beginPath(); ctx.arc(q[0], q[1], 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
}
