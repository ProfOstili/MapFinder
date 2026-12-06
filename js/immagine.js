// Immagine "ricordo" per i giocatori: la mappa vista dall'alto con solo le zone
// esplorate e, a fianco, il diario di viaggio delle aree rivelate.

import { centroide } from './geometria.js';
import { disegnaToppe, riquadroEsplorato } from './nebbia.js';
import { noteArea, dataLeggibile } from './diario.js';

const PPQ = 50;                 // pixel per quadretto (risoluzione delle mappe)
const LATO_MAX_MAPPA = 2400;    // lato massimo della parte di mappa, in pixel
const LARGHEZZA_COLONNA = 900;
const SOGLIA_LUNGA = 180;       // oltre questi caratteri una nota diventa un elenco puntato
const MAX_PUNTI = 4;
const MAX_PUNTO = 110;

const naturale = (a, b) => a.localeCompare(b, 'it', { numeric: true });

// Riassunto automatico di una nota lunga: le prime frasi, una per punto, accorciate.
// Non è un riassunto "intelligente": tiene le frasi in ordine e taglia il resto.
export function riassumi(testo) {
  const pulito = testo.replace(/\s+/g, ' ').trim();
  if (pulito.length <= SOGLIA_LUNGA) return { breve: pulito };
  const frasi = (testo.match(/[^.!?;\n]+[.!?;]*/g) ?? [pulito])
    .map((f) => f.replace(/\s+/g, ' ').trim().replace(/[.;]$/, ''))
    .filter((f) => f.length > 2);
  const punti = frasi.slice(0, MAX_PUNTI).map((f) => (f.length > MAX_PUNTO ? f.slice(0, f.lastIndexOf(' ', MAX_PUNTO - 1) > 40 ? f.lastIndexOf(' ', MAX_PUNTO - 1) : MAX_PUNTO - 1) + '…' : f));
  if (frasi.length > MAX_PUNTI) punti[punti.length - 1] += ' …';
  return { punti };
}

function aCapo(ctx, testo, larghezza) {
  const righe = [];
  let riga = '';
  for (const parola of testo.split(/\s+/)) {
    if (!parola) continue;
    const prova = riga ? `${riga} ${parola}` : parola;
    if (ctx.measureText(prova).width <= larghezza || !riga) riga = prova;
    else { righe.push(riga); riga = parola; }
  }
  if (riga) righe.push(riga);
  return righe;
}

const FONT = (peso, px) => `${peso} ${px}px Georgia, 'Times New Roman', serif`;

// Prepara (o disegna, se disegna = true) la colonna del diario; restituisce l'altezza.
function colonnaDiario(ctx, x0, y0, larghezza, voci, titolo, sottotitolo, disegna) {
  const pad = 44;
  const interno = larghezza - pad * 2;
  let y = y0 + pad;
  const testo = (t, x, font, colore) => {
    if (disegna) { ctx.font = font; ctx.fillStyle = colore; ctx.fillText(t, x, y); }
  };
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  ctx.font = FONT('bold', 44);
  for (const r of aCapo(ctx, titolo, interno)) { testo(r, x0 + pad, FONT('bold', 44), '#4a2f10'); y += 52; }
  ctx.font = FONT('italic', 26);
  for (const r of aCapo(ctx, sottotitolo, interno)) { testo(r, x0 + pad, FONT('italic', 26), '#7a5a2a'); y += 34; }
  y += 18;
  if (disegna) {
    ctx.strokeStyle = '#a5844f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0 + pad, y); ctx.lineTo(x0 + larghezza - pad, y); ctx.stroke();
  }
  y += 26;

  if (!voci.length) {
    ctx.font = FONT('italic', 28);
    for (const r of aCapo(ctx, 'Il diario di questo luogo è ancora vuoto.', interno)) { testo(r, x0 + pad, FONT('italic', 28), '#7a5a2a'); y += 38; }
  }
  for (const { area, note } of voci) {
    // Intestazione dell'area con il numero che compare anche sulla mappa
    const sigla = String(area.numero ?? area.id);
    if (disegna) disegnaBollino(ctx, x0 + pad + 22, y + 20, sigla, 22);
    ctx.font = FONT('bold', 32);
    const larghezzaBollino = Math.max(44, ctx.measureText(sigla).width * 0.8 + 24);
    testo(area.nome === area.id ? '' : area.nome, x0 + pad + larghezzaBollino + 14, FONT('bold', 32), '#4a2f10');
    y += 54;
    for (const n of note) {
      testo(`${dataLeggibile(n.data)} · ${n.autore}`, x0 + pad, FONT('italic', 24), '#7a5a2a');
      y += 34;
      const r = riassumi(n.testo);
      ctx.font = FONT('normal', 28);
      if (r.breve) {
        for (const riga of aCapo(ctx, r.breve, interno)) { testo(riga, x0 + pad, FONT('normal', 28), '#2e1f0c'); y += 37; }
      } else {
        for (const p of r.punti) {
          const righe = aCapo(ctx, p, interno - 34);
          testo('•', x0 + pad + 6, FONT('bold', 28), '#8a5a1a');
          for (const riga of righe) { testo(riga, x0 + pad + 34, FONT('normal', 28), '#2e1f0c'); y += 37; }
          y += 4;
        }
      }
      y += 18;
    }
    y += 16;
  }
  return y + pad - y0;
}

function disegnaBollino(ctx, x, y, testo, raggio) {
  ctx.save();
  ctx.font = `bold ${raggio * 1.05}px system-ui, sans-serif`;
  const w = Math.max(raggio * 2, ctx.measureText(testo).width + raggio * 0.9);
  ctx.beginPath();
  ctx.roundRect(x - raggio, y - raggio, w, raggio * 2, raggio);
  ctx.fillStyle = '#7a2e1a';
  ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = raggio * 0.4;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#f3e3bd'; ctx.lineWidth = raggio * 0.14; ctx.stroke();
  ctx.fillStyle = '#fff8e6';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(testo, x - raggio + w / 2, y + raggio * 0.06);
  ctx.restore();
}

/**
 * Crea l'immagine per i giocatori della mappa attiva.
 * Solo le aree rivelate compaiono, e solo le loro note.
 */
export function creaImmagineGiocatori({ def, immagine, nebbia, statoMappa, stato, titolo, sottotitolo }) {
  const { colonne, righe } = def.griglia;
  const rivelate = new Set(statoMappa.rivelate);
  const r = riquadroEsplorato(def, statoMappa) ?? { x0: 0, y0: 0, x1: colonne, y1: righe };
  const m = 1; // margine in quadretti
  const x0 = Math.max(0, Math.floor(r.x0) - m), y0 = Math.max(0, Math.floor(r.y0) - m);
  const x1 = Math.min(colonne, Math.ceil(r.x1) + m), y1 = Math.min(righe, Math.ceil(r.y1) + m);
  const scala = Math.min(PPQ, LATO_MAX_MAPPA / Math.max(x1 - x0, y1 - y0));
  const wMappa = Math.round((x1 - x0) * scala), hMappa = Math.round((y1 - y0) * scala);

  const voci = def.aree
    .filter((a) => rivelate.has(a.id))
    .map((a) => ({ area: a, note: noteArea(stato, def.id, a.id).reverse() })) // dalla più vecchia
    .filter((v) => v.note.length)
    .sort((a, b) => naturale(a.area.id, b.area.id));

  const tela = document.createElement('canvas');
  const ctx = tela.getContext('2d');
  const bordo = 40;
  const hColonna = colonnaDiario(ctx, 0, 0, LARGHEZZA_COLONNA, voci, titolo, sottotitolo, false);
  tela.width = bordo * 3 + wMappa + LARGHEZZA_COLONNA;
  tela.height = bordo * 2 + Math.max(hMappa, hColonna);

  // Sfondo
  ctx.fillStyle = '#17120c';
  ctx.fillRect(0, 0, tela.width, tela.height);

  // Mappa con il buio dei giocatori
  const ym = bordo + Math.max(0, (tela.height - bordo * 2 - hMappa) / 2);
  ctx.save();
  ctx.beginPath(); ctx.rect(bordo, ym, wMappa, hMappa); ctx.clip();
  ctx.setTransform(scala, 0, 0, scala, bordo - x0 * scala, ym - y0 * scala);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(immagine, 0, 0, colonne, righe);
  disegnaToppe(ctx, def, statoMappa, immagine);
  ctx.drawImage(nebbia, 0, 0, colonne, righe);
  ctx.restore();
  ctx.strokeStyle = '#a5844f'; ctx.lineWidth = 4;
  ctx.strokeRect(bordo - 2, ym - 2, wMappa + 4, hMappa + 4);

  // Bollini delle aree con note e dei luoghi già mostrati (con il nome sopra)
  const raggio = Math.max(16, Math.min(26, scala * 0.45));
  const daSegnare = new Set(voci.map((v) => v.area));
  for (const a of def.aree) if (a.tipo === 'luogo' && rivelate.has(a.id)) daSegnare.add(a);
  for (const area of daSegnare) {
    const [x, y] = area.etichetta ?? centroide(area.poligono);
    const px = bordo + (x - x0) * scala, py = ym + (y - y0) * scala;
    const sigla = String(area.numero ?? area.id);
    ctx.save();
    ctx.font = `bold ${raggio * 1.05}px system-ui, sans-serif`;
    const w = Math.max(raggio * 2, ctx.measureText(sigla).width + raggio * 0.9);
    if (area.tipo === 'luogo') {
      ctx.font = `bold ${raggio * 1.1}px Georgia, serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.lineWidth = raggio * 0.3; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineJoin = 'round';
      ctx.strokeText(area.nome, px, py - raggio * 1.2);
      ctx.fillStyle = '#ffe9b8'; ctx.fillText(area.nome, px, py - raggio * 1.2);
    }
    ctx.restore();
    disegnaBollino(ctx, px - w / 2 + raggio, py, sigla, raggio);
  }

  // Colonna di pergamena
  const xc = bordo * 2 + wMappa, yc = bordo;
  const hc = tela.height - bordo * 2;
  const grad = ctx.createLinearGradient(0, yc, 0, yc + hc);
  grad.addColorStop(0, '#efe0bb'); grad.addColorStop(1, '#dcc794');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(xc, yc, LARGHEZZA_COLONNA, hc, 14); ctx.fill();
  ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 4; ctx.stroke();
  colonnaDiario(ctx, xc, yc, LARGHEZZA_COLONNA, voci, titolo, sottotitolo, true);
  return tela;
}
