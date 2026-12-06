// Calcolo del "fog of war".
//
// Regole:
//  1. Le aree sono divise in livelli (0 = esterno principale, 1 = strutture esterne,
//     2 = stanze, 3 = porte segrete). Si dipinge livello per livello, dal più basso:
//     prima le aree nascoste (nero), poi quelle rivelate (trasparente). Dentro lo stesso
//     livello vince quindi la rivelata: i muri e le porte in comune tra due stanze
//     compaiono con la prima delle due che viene rivelata.
//  2. Le porte segrete nascoste non oscurano nulla: sulla mappa dei giocatori vengono
//     coperte da una "toppa" di muro (vedi disegnaToppe).
//  3. Il pennello lavora sopra le aree in ordine cronologico: un tratto vale finché
//     un clic successivo su un'area che lo contiene non lo "azzera" in quella zona.

import { tracciaPoligono } from './geometria.js';

export const PX_PER_QUADRETTO_NEBBIA = 24;

function nuovaTela(l, a) {
  const c = document.createElement('canvas');
  c.width = l; c.height = a;
  return c;
}

export function creaTelaNebbia(def) {
  const S = PX_PER_QUADRETTO_NEBBIA;
  return nuovaTela(Math.ceil(def.griglia.colonne * S), Math.ceil(def.griglia.righe * S));
}

function tracciaTratto(ctx, tratto) {
  const p = tratto.p;
  ctx.lineWidth = tratto.r * 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (p.length === 1) {
    ctx.beginPath();
    ctx.arc(p[0][0], p[0][1], tratto.r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

let telaRivela = null, telaCopri = null;

export function calcolaNebbia(tela, def, statoMappa) {
  const S = PX_PER_QUADRETTO_NEBBIA;
  const ctx = tela.getContext('2d');
  const { colonne, righe } = def.griglia;
  ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, colonne, righe);

  const rivelate = new Set(statoMappa.rivelate);
  const livelli = [...new Set(def.aree.map((a) => a.livello))].sort((a, b) => a - b);
  for (const liv of livelli) {
    const aree = def.aree.filter((a) => a.livello === liv);
    ctx.globalCompositeOperation = 'source-over';
    for (const a of aree) {
      if (!rivelate.has(a.id) && a.tipo !== 'segreto' && a.tipo !== 'luogo') { tracciaPoligono(ctx, a.poligono); ctx.fill(); }
    }
    ctx.globalCompositeOperation = 'destination-out';
    for (const a of aree) {
      if (rivelate.has(a.id) && a.tipo !== 'luogo') { tracciaPoligono(ctx, a.poligono); ctx.fill(); }
    }
  }

  // Pennello: maschere "rivela" e "copri", ricostruite in ordine cronologico.
  const tratti = statoMappa.tratti ?? [];
  if (tratti.length) {
    if (!telaRivela || telaRivela.width !== tela.width || telaRivela.height !== tela.height) {
      telaRivela = nuovaTela(tela.width, tela.height);
      telaCopri = nuovaTela(tela.width, tela.height);
    }
    const cr = telaRivela.getContext('2d'), cc = telaCopri.getContext('2d');
    for (const c of [cr, cc]) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, tela.width, tela.height);
      c.setTransform(S, 0, 0, S, 0, 0);
      c.fillStyle = c.strokeStyle = '#000';
    }
    const ultimi = statoMappa.ultimoCambio ?? {};
    const primoTratto = Math.min(...tratti.map((t) => t.s ?? 0));
    const eventi = [
      ...tratti.map((t) => ({ s: t.s ?? 0, tratto: t })),
      ...Object.entries(ultimi)
        .filter(([, s]) => s > primoTratto)
        .map(([id, s]) => ({ s, area: def.aree.find((a) => a.id === id) }))
        .filter((e) => e.area && e.area.tipo !== 'luogo'),
    ].sort((a, b) => a.s - b.s);
    for (const e of eventi) {
      if (e.tratto) {
        const [su, via] = e.tratto.m === 'r' ? [cr, cc] : [cc, cr];
        su.globalCompositeOperation = 'source-over'; tracciaTratto(su, e.tratto);
        via.globalCompositeOperation = 'destination-out'; tracciaTratto(via, e.tratto);
      } else {
        for (const c of [cr, cc]) {
          c.globalCompositeOperation = 'destination-out';
          tracciaPoligono(c, e.area.poligono); c.fill();
        }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(telaRivela, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(telaCopri, 0, 0);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// Disegna, sopra la mappa, le "toppe" di muro che nascondono le porte segrete non ancora
// scoperte. Il contesto deve essere già trasformato in coordinate "quadretti".
export function disegnaToppe(ctx, def, statoMappa, immagine) {
  const rivelate = new Set(statoMappa.rivelate);
  const { colonne, righe } = def.griglia;
  for (const a of def.aree) {
    if (a.tipo !== 'segreto' || rivelate.has(a.id) || !a.toppa) continue;
    ctx.save();
    tracciaPoligono(ctx, a.poligono);
    ctx.clip();
    if (a.toppa.da) {
      const [dx, dy] = a.toppa.da;
      ctx.drawImage(immagine, -dx, -dy, colonne, righe);
    } else {
      ctx.fillStyle = a.toppa.colore ?? '#2e2e2e';
      ctx.fillRect(0, 0, colonne, righe);
    }
    ctx.restore();
  }
}

// Riquadro (in quadretti) della parte esplorata: aree rivelate di livello > 0 e tratti
// di pennello "rivela". Restituisce null se non c'è niente.
export function riquadroEsplorato(def, statoMappa) {
  const punti = [];
  const rivelate = new Set(statoMappa.rivelate);
  for (const a of def.aree) if (a.livello > 0 && a.tipo !== 'luogo' && rivelate.has(a.id)) punti.push(...a.poligono);
  for (const t of statoMappa.tratti ?? []) {
    if (t.m !== 'r') continue;
    for (const [x, y] of t.p) punti.push([x - t.r, y - t.r], [x + t.r, y + t.r]);
  }
  if (!punti.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of punti) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1 };
}
