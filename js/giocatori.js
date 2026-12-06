// Vista dei giocatori: mappa in scala reale (1 quadretto = 1 pollice) con il buio
// sulle aree non esplorate. Riceve tutto dalla finestra del master tramite BroadcastChannel.

import { CONFIG } from './config.js';
import { caricaImmagine } from './dati.js';
import { creaTelaNebbia, calcolaNebbia, disegnaToppe, riquadroEsplorato } from './nebbia.js';
import { pxPerQuadretto } from './calibrazione.js';

const tela = document.getElementById('tela');
const ctx = tela.getContext('2d');
const attesa = document.getElementById('attesa');
const canale = new BroadcastChannel(CONFIG.canale);

const DURATA_DISSOLVENZA = 1000;
const DURATA_MOVIMENTO = 450;

let scena = null;         // ultimo messaggio "scena" dal master
let immagine = null;
let urlImmagine = null;
let nebbia = null, nebbiaVecchia = null;
let inizioDissolvenza = 0;
let vistaAttuale = null, vistaPartenza = null, vistaArrivo = null, inizioMovimento = 0;
let richiestaDisegno = false;

function dimensioni() {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
  if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
  return { w, h, dpr };
}

// Risoluzione fisica dello schermo su cui si trova la finestra (la TV).
function schermoFisico() {
  const dpr = window.devicePixelRatio || 1;
  return { larghezza: Math.round(screen.width * dpr), altezza: Math.round(screen.height * dpr) };
}

function inviaDimensioni() {
  canale.postMessage({ tipo: 'dimensioni', larghezza: innerWidth, altezza: innerHeight, dpr: window.devicePixelRatio || 1, schermo: schermoFisico() });
}

// Vista "obiettivo" (centro, rotazione, scala in pixel fisici per quadretto).
function vistaObiettivo() {
  const { w, h } = dimensioni();
  const s = scena;
  const v = s.statoMappa.vista;
  const scalaReale = pxPerQuadretto(s.calibrazione, schermoFisico());
  if (s.panoramica) {
    const { colonne, righe } = s.def.griglia;
    const r = riquadroEsplorato(s.def, s.statoMappa) ?? { x0: 0, y0: 0, x1: colonne, y1: righe };
    const ruotata = Math.abs(v.rot % 180) === 90;
    const lw = (r.x1 - r.x0) + 2, lh = (r.y1 - r.y0) + 2;
    const [bw, bh] = ruotata ? [lh, lw] : [lw, lh];
    const scala = Math.min(scalaReale, Math.min(w / bw, h / bh));
    return { cx: (r.x0 + r.x1) / 2, cy: (r.y0 + r.y1) / 2, rot: v.rot, scala };
  }
  return { cx: v.cx, cy: v.cy, rot: v.rot, scala: scalaReale };
}

const facilita = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function vistaCorrente(ora) {
  if (!vistaArrivo) return null;
  const t = Math.min(1, (ora - inizioMovimento) / DURATA_MOVIMENTO);
  if (t >= 1 || !vistaPartenza) return (vistaAttuale = vistaArrivo);
  const k = facilita(t);
  const mix = (a, b) => a + (b - a) * k;
  // Rotazione: niente animazione (cambia a scatti di 90°).
  vistaAttuale = {
    cx: mix(vistaPartenza.cx, vistaArrivo.cx), cy: mix(vistaPartenza.cy, vistaArrivo.cy),
    rot: vistaArrivo.rot, scala: mix(vistaPartenza.scala, vistaArrivo.scala),
  };
  return vistaAttuale;
}

function disegna(ora) {
  richiestaDisegno = false;
  const { w, h } = dimensioni();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  if (!scena || !immagine || !nebbia) return;
  const v = vistaCorrente(ora);
  const { colonne, righe } = scena.def.griglia;

  ctx.translate(w / 2, h / 2);
  ctx.rotate((v.rot * Math.PI) / 180);
  ctx.scale(v.scala, v.scala);
  ctx.translate(-v.cx, -v.cy);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(immagine, 0, 0, colonne, righe);
  disegnaToppe(ctx, scena.def, scena.statoMappa, immagine);
  ctx.drawImage(nebbia, 0, 0, colonne, righe);
  const td = (ora - inizioDissolvenza) / DURATA_DISSOLVENZA;
  if (nebbiaVecchia && td < 1) {
    ctx.globalAlpha = 1 - td;
    ctx.drawImage(nebbiaVecchia, 0, 0, colonne, righe);
    ctx.globalAlpha = 1;
  }

  if (scena.mostraCalibrazione) disegnaQuadratoProva(w, h);

  const inMovimento = ora - inizioMovimento < DURATA_MOVIMENTO;
  if (inMovimento || (nebbiaVecchia && td < 1)) pianifica();
}

function disegnaQuadratoProva(w, h) {
  const lato = 5 * pxPerQuadretto(scena.calibrazione, schermoFisico());
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.fillRect(w / 2 - lato / 2 - 20, h / 2 - lato / 2 - 50, lato + 40, lato + 70);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.strokeRect(w / 2 - lato / 2, h / 2 - lato / 2, lato, lato);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const d = (lato / 5) * i;
    ctx.beginPath();
    ctx.moveTo(w / 2 - lato / 2 + d, h / 2 - lato / 2); ctx.lineTo(w / 2 - lato / 2 + d, h / 2 + lato / 2);
    ctx.moveTo(w / 2 - lato / 2, h / 2 - lato / 2 + d); ctx.lineTo(w / 2 + lato / 2, h / 2 - lato / 2 + d);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.font = `${Math.round(16 * (window.devicePixelRatio || 1))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(scena.calibrazione.correzione === 1
    ? 'Il quadrato deve misurare 12,7 cm per lato (5 quadretti da 2,54 cm)'
    : `Quadrato di 5 quadretti · zoom ${Math.round(scena.calibrazione.correzione * 100)}%`, w / 2, h / 2 - lato / 2 - 18);
}

function pianifica() {
  if (!richiestaDisegno) { richiestaDisegno = true; requestAnimationFrame(disegna); }
}

async function ricevi(s) {
  const cambioMappa = !scena || scena.def.id !== s.def.id || scena.cartella !== s.cartella;
  const url = s.cartella + s.def.immagine;
  scena = s;
  attesa.style.display = 'none';
  if (url !== urlImmagine) {
    urlImmagine = url;
    immagine = null;
    const img = await caricaImmagine(url);
    if (url !== urlImmagine) return;
    immagine = img;
  }
  // Nebbia: la vecchia resta per la dissolvenza.
  if (!nebbia || cambioMappa || nebbia.width !== creaTelaNebbia(s.def).width) {
    nebbia = creaTelaNebbia(s.def);
    nebbiaVecchia = null;
  } else {
    nebbiaVecchia ??= creaTelaNebbia(s.def);
    const cv = nebbiaVecchia.getContext('2d');
    cv.clearRect(0, 0, nebbiaVecchia.width, nebbiaVecchia.height);
    cv.drawImage(nebbia, 0, 0);
    inizioDissolvenza = s.istantaneo ? -Infinity : performance.now();
  }
  calcolaNebbia(nebbia, s.def, s.statoMappa);

  const obiettivo = vistaObiettivo();
  const stessa = vistaArrivo && ['cx', 'cy', 'rot', 'scala'].every((k) => Math.abs(vistaArrivo[k] - obiettivo[k]) < 1e-6);
  if (!stessa) {
    vistaPartenza = cambioMappa || !vistaAttuale || vistaAttuale.rot !== obiettivo.rot ? null : { ...vistaAttuale };
    vistaArrivo = obiettivo;
    inizioMovimento = performance.now();
  }
  pianifica();
}

canale.onmessage = (e) => {
  const m = e.data;
  if (m?.tipo === 'scena') ricevi(m);
  if (m?.tipo === 'chi-ce') inviaDimensioni();
};

addEventListener('resize', () => {
  inviaDimensioni();
  if (scena) { vistaArrivo = vistaObiettivo(); vistaPartenza = null; }
  pianifica();
});

canale.postMessage({ tipo: 'ciao' });
inviaDimensioni();
setInterval(inviaDimensioni, 3000);
