// Vista dei giocatori: mappa in scala reale (1 quadretto = 1 pollice) con il buio
// sulle aree non esplorate. Riceve tutto dalla finestra del master tramite BroadcastChannel.
import './installa.js';

import { CONFIG } from './config.js';
import { immagineDaBlob } from './dati.js';
import { disegnaPing, alBordo, disegnaFreccia } from './ping.js';
import { disegnaPorta } from './porte.js';
import { creaTelaNebbia, calcolaNebbia, disegnaToppe, riquadroEsplorato, PX_PER_QUADRETTO_NEBBIA } from './nebbia.js';
import { pxPerQuadretto } from './calibrazione.js';
import { centroide, tracciaPoligono } from './geometria.js';

const tela = document.getElementById('tela');
const ctx = tela.getContext('2d');
const attesa = document.getElementById('attesa');
const canale = new BroadcastChannel(CONFIG.canale);

const DURATA_DISSOLVENZA = 1000;
const DURATA_MOVIMENTO = 450;
const DURATA_CARTIGLIO = 350;

let scena = null;         // ultimo messaggio "scena" dal master
let immagine = null;
let urlImmagine = null;
let nebbia = null, nebbiaVecchia = null;
let inizioDissolvenza = 0;
let vistaAttuale = null, vistaPartenza = null, vistaArrivo = null, inizioMovimento = 0;
let richiestaDisegno = false;
let chiaveCartiglio = null, inizioCartiglio = 0;
let tempo = null;         // fascia del giorno e buio dal master (orologio di gioco)
let pings = [];           // punti indicati dal master (messaggio 'ping')
let iniziativa = null;     // ordine dei turni (messaggio 'iniziativa'): i mostri non svelati arrivano già come "???"
let negozio = null;       // merce del negozio di Otari da mostrare (messaggio 'negozio')
let telaBuio = null;      // aree all'aperto della mappa, da velare di notte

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
  if (tempo?.mostra && tempo.buio > 0 && telaBuio) {
    ctx.globalAlpha = tempo.buio;
    ctx.drawImage(telaBuio, 0, 0, colonne, righe);
    ctx.globalAlpha = 1;
  }
  ctx.drawImage(nebbia, 0, 0, colonne, righe);
  const td = (ora - inizioDissolvenza) / DURATA_DISSOLVENZA;
  if (nebbiaVecchia && td < 1) {
    ctx.globalAlpha = 1 - td;
    ctx.drawImage(nebbiaVecchia, 0, 0, colonne, righe);
    ctx.globalAlpha = 1;
  }
  // Porte segnate dal master (solo quelle accanto a parti scoperte): più visibili del disegno della mappa
  for (const porta of scena.porte ?? []) disegnaPorta(ctx, porta, { alone: Math.max(6, 0.35 * v.scala) });
  disegnaLuoghi(v, w, h);
  disegnaIconeNote(v, w, h);
  const trasfMappa = ctx.getTransform();
  const fondoOra = tempo?.mostra ? disegnaFascia(w, h) : 0;
  const tc = (ora - inizioCartiglio) / DURATA_CARTIGLIO;
  if (scena.cartiglio) disegnaCartiglio(w, h, Math.min(1, Math.max(0, tc)));
  if (iniziativa) disegnaIniziativa(w, h, fondoOra);
  if (pings.length) disegnaPings(trasfMappa, v, w, h, ora);   // sopra i riquadri, che altrimenti li coprirebbero
  if (negozio?.aperto) disegnaNegozio(w, h);

  if (scena.mostraCalibrazione) disegnaQuadratoProva(w, h);

  const inMovimento = ora - inizioMovimento < DURATA_MOVIMENTO;
  if (inMovimento || (nebbiaVecchia && td < 1) || (scena.cartiglio && tc < 1) || pings.length) pianifica();
}

// Punti indicati dal master; quelli fuori dall'inquadratura compaiono sul bordo con una freccia.
function disegnaPings(m, v, w, h, ora) {
  const unita = Math.max(30 * (window.devicePixelRatio || 1), 1.6 * v.scala);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  pings = pings.filter((q) => {
    if (q.inizio === null && ora - q.arrivo > 8000) return false;   // finestra rimasta ferma a lungo: ormai è vecchio
    q.inizio ??= ora;   // parte dal primo fotogramma disegnato: con la TV lenta non scade prima di vedersi
    const p = m.transformPoint(new DOMPoint(q.x, q.y));
    const b = alBordo(p.x, p.y, w, h, unita * 1.5);
    const vivo = disegnaPing(ctx, b.x, b.y, ora - q.inizio, unita);
    if (vivo && !q.visto) { q.visto = true; canale.postMessage({ tipo: 'ping-visto', id: q.id }); }
    if (vivo && b.angolo !== null) disegnaFreccia(ctx, b.x, b.y, b.angolo, unita);
    return vivo;
  });
  ctx.restore();
}

// Luoghi (mappe di città) già mostrati dal master: bollino col numero e nome sopra.
function disegnaLuoghi(v, w, h) {
  const rivelate = new Set(scena.statoMappa.rivelate);
  const luoghi = scena.def.aree.filter((a) => a.tipo === 'luogo' && rivelate.has(a.id));
  if (!luoghi.length) return;
  const m = ctx.getTransform();
  const dpr = window.devicePixelRatio || 1;
  const r = Math.min(22 * dpr, Math.max(12 * dpr, 0.32 * v.scala));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textAlign = 'center';
  for (const a of luoghi) {
    const [x, y] = a.etichetta ?? centroide(a.poligono);
    const q = m.transformPoint(new DOMPoint(x, y));
    if (q.x < -200 * dpr || q.y < -100 * dpr || q.x > w + 200 * dpr || q.y > h + 100 * dpr) continue;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = r * 0.5;
    ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#7a2e1a'; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = r * 0.15; ctx.strokeStyle = '#f3e3bd'; ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff8e6';
    ctx.font = `bold ${r * 1.1}px system-ui, sans-serif`;
    ctx.fillText(String(a.numero ?? a.id), q.x, q.y + r * 0.05);
    ctx.textBaseline = 'bottom';
    ctx.font = `bold ${r * 1.15}px Georgia, 'Times New Roman', serif`;
    ctx.lineJoin = 'round'; ctx.lineWidth = r * 0.35; ctx.strokeStyle = 'rgba(0,0,0,.85)';
    ctx.strokeText(a.nome, q.x, q.y - r * 1.25);
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText(a.nome, q.x, q.y - r * 1.25);
    ctx.restore();
  }
  ctx.setTransform(m);
}

// Icona della penna sulle aree già esplorate che hanno note nel diario.
function disegnaIconeNote(v, w, h) {
  const note = scena.note ?? {};
  const rivelate = new Set(scena.statoMappa.rivelate);
  const m = ctx.getTransform();
  const dpr = window.devicePixelRatio || 1;
  const lato = Math.min(56 * dpr, Math.max(22 * dpr, 0.9 * v.scala));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const a of scena.def.aree) {
    if (!note[a.id] || !rivelate.has(a.id)) continue;
    const [x, y] = a.etichetta ?? centroide(a.poligono);
    const q = m.transformPoint(new DOMPoint(x, y));
    if (q.x < -lato || q.y < -lato || q.x > w + lato || q.y > h + lato) continue;
    disegnaPenna(q.x, q.y, lato, scena.cartiglio?.area === a.id);
  }
  ctx.setTransform(m);
}

// Penna (il diario dei giocatori) dentro un tondo rosso.
function disegnaPenna(x, y, lato, evidenziata) {
  const r = lato * 0.42;
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = 'rgba(0,0,0,.6)';
  ctx.shadowBlur = lato * 0.25;
  ctx.fillStyle = '#b3261e';
  ctx.strokeStyle = evidenziata ? '#f2c14e' : '#f3e3bf';
  ctx.lineWidth = Math.max(1.5, lato * (evidenziata ? 0.09 : 0.05));
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();
  // penna inclinata: corpo scuro, pennino dorato verso il basso a sinistra
  ctx.rotate(Math.PI / 4);
  const l = r * 1.35, s = r * 0.2;
  ctx.fillStyle = '#f6e7c4';
  ctx.beginPath();
  ctx.roundRect(-s, -l / 2, s * 2, l * 0.68, s * 0.6);
  ctx.fill();
  ctx.fillStyle = '#d9a441';
  ctx.beginPath();
  ctx.moveTo(-s, l * 0.18);
  ctx.lineTo(s, l * 0.18);
  ctx.lineTo(0, l / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3b2a1a';
  ctx.lineWidth = Math.max(1, lato * 0.03);
  ctx.beginPath();
  ctx.moveTo(0, l * 0.24);
  ctx.lineTo(0, l * 0.44);
  ctx.stroke();
  ctx.restore();
}

function aCapo(testo, larghezza) {
  const righe = [];
  for (const paragrafo of String(testo).split('\n')) {
    let riga = '';
    for (const parola of paragrafo.split(/\s+/)) {
      if (!parola) continue;
      const prova = riga ? `${riga} ${parola}` : parola;
      if (ctx.measureText(prova).width <= larghezza || !riga) riga = prova;
      else { righe.push(riga); riga = parola; }
    }
    righe.push(riga);
  }
  return righe;
}

// Cartiglio di pergamena con le note di un'area, al centro dello schermo.
function disegnaCartiglio(w, h, t) {
  const c = scena.cartiglio;
  const dpr = window.devicePixelRatio || 1;
  const fs = Math.max(16 * dpr, Math.min(h / 34, 30 * dpr));
  const pad = fs * 1.2;
  const larg = Math.min(w * 0.7, fs * 34);
  const interno = larg - pad * 2;
  const font = (peso, k = 1) => `${peso} ${fs * k}px Georgia, 'Times New Roman', serif`;
  const altMax = h * 0.84;

  // Prepara le righe finché c'è spazio.
  const blocchi = [];
  let alt = pad * 2 + fs * 1.9;
  let mostrate = 0;
  for (const voce of c.voci) {
    ctx.font = font('normal');
    const righe = aCapo(voce.testo, interno);
    const a = fs * 1.15 + righe.length * fs * 1.3 + fs * 0.7;
    if (alt + a > altMax - fs * 1.6 && mostrate > 0) break;
    blocchi.push({ voce, righe: alt + a > altMax ? righe.slice(0, Math.max(1, Math.floor((altMax - alt - fs * 2) / (fs * 1.3)))) : righe });
    alt += a;
    mostrate++;
  }
  const restanti = c.voci.length - mostrate;
  if (restanti > 0) alt += fs * 1.4;
  alt = Math.min(alt, altMax);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = t;
  const x0 = (w - larg) / 2, y0 = (h - alt) / 2 + (1 - t) * fs;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(0, 0, w, h);
  ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = fs;
  const grad = ctx.createLinearGradient(0, y0, 0, y0 + alt);
  grad.addColorStop(0, '#efe0bb'); grad.addColorStop(1, '#ddc897');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(x0, y0, larg, alt, fs * 0.4); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = Math.max(2, fs * 0.12);
  ctx.stroke();
  // rotoli in alto e in basso
  ctx.fillStyle = '#c9b27f';
  for (const yy of [y0, y0 + alt]) {
    ctx.beginPath(); ctx.roundRect(x0 - fs * 0.4, yy - fs * 0.35, larg + fs * 0.8, fs * 0.7, fs * 0.35); ctx.fill(); ctx.stroke();
  }

  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  let y = y0 + pad;
  ctx.fillStyle = '#4a2f10';
  ctx.font = font('bold', 1.15);
  ctx.fillText(c.titolo, x0 + pad, y, interno);
  y += fs * 1.9;
  for (const { voce, righe } of blocchi) {
    ctx.font = font('italic', 0.8);
    ctx.fillStyle = '#7a5a2a';
    ctx.fillText(`${voce.data} · ${voce.autore}`, x0 + pad, y, interno);
    y += fs * 1.15;
    ctx.font = font('normal');
    ctx.fillStyle = '#2e1f0c';
    for (const r of righe) { ctx.fillText(r, x0 + pad, y); y += fs * 1.3; }
    y += fs * 0.7;
  }
  if (restanti > 0) {
    ctx.font = font('italic', 0.85);
    ctx.fillStyle = '#7a5a2a';
    ctx.fillText(`…e altre ${restanti} not${restanti === 1 ? 'a' : 'e'}`, x0 + pad, y, interno);
  }
  ctx.restore();
}

// Aree all'aperto (tipo "esterno") senza le stanze e le porte segrete: è la parte che si scurisce.
function creaTelaBuio(def) {
  const esterni = def.aree.filter((a) => a.tipo === 'esterno');
  if (!esterni.length) return null;
  const c = creaTelaNebbia(def);
  const g = c.getContext('2d');
  const S = PX_PER_QUADRETTO_NEBBIA;
  g.setTransform(S, 0, 0, S, 0, 0);
  g.fillStyle = '#060a24';
  for (const a of esterni) { tracciaPoligono(g, a.poligono); g.fill(); }
  g.globalCompositeOperation = 'destination-out';
  for (const a of def.aree.filter((x) => x.tipo === 'stanza' || x.tipo === 'segreto')) { tracciaPoligono(g, a.poligono); g.fill(); }
  return c;
}

// Riquadro in alto a sinistra: "🌇 Sera · 3 Gozran · Giorno 3".
function disegnaFascia(w, h) {
  const dpr = window.devicePixelRatio || 1;
  const fs = Math.max(15 * dpr, Math.min(h / 40, 26 * dpr));
  const testo = `${tempo.icona} ${tempo.fascia}`;
  const sotto = `${tempo.data} · Giorno ${tempo.giorno}`;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = `bold ${fs}px Georgia, 'Times New Roman', serif`;
  const l1 = ctx.measureText(testo).width;
  ctx.font = `italic ${fs * 0.72}px Georgia, 'Times New Roman', serif`;
  const l2 = ctx.measureText(sotto).width;
  const pad = fs * 0.6, larg = Math.max(l1, l2) + pad * 2, alt = fs * 2.3 + pad;
  const x0 = fs * 0.8, y0 = fs * 0.8;
  ctx.fillStyle = 'rgba(20,16,10,.72)';
  ctx.strokeStyle = 'rgba(217,164,65,.8)';
  ctx.lineWidth = Math.max(1.5, fs * 0.08);
  ctx.beginPath(); ctx.roundRect(x0, y0, larg, alt, fs * 0.35); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillStyle = '#f3e3bf';
  ctx.font = `bold ${fs}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(testo, x0 + pad, y0 + pad * 0.8);
  ctx.fillStyle = '#d8c08e';
  ctx.font = `italic ${fs * 0.72}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(sotto, x0 + pad, y0 + pad * 0.8 + fs * 1.3);
  ctx.restore();
  return y0 + alt;   // dove finisce il riquadro: l'iniziativa può mettersi sotto
}

// Riquadro con la merce del negozio: una categoria, una pagina alla volta (il master la sceglie).
// Colonna dei turni in alto a destra, o sotto il riquadro del giorno se il master lo sceglie (fondoOra: dove finisce
// quel riquadro, 0 se non c'è). Chi agisce è evidenziato.
function disegnaIniziativa(w, h, fondoOra = 0) {
  const dpr = window.devicePixelRatio || 1;
  const righe = iniziativa.righe ?? [];
  const spazio = h - (iniziativa.sottoOra ? fondoOra : 0);   // sotto il riquadro del giorno c'è meno posto
  const fs = Math.max(12 * dpr, Math.min(spazio / (righe.length * 1.6 + 5), 26 * dpr));
  const larg = fs * 11, riga = fs * 1.55, pad = fs * 0.7;
  const alt = pad * 2 + fs * 1.6 + righe.length * riga;
  const margine = Math.max(15 * dpr, Math.min(h / 40, 26 * dpr)) * 0.8;   // lo stesso del riquadro del giorno
  const x0 = iniziativa.sottoOra ? margine : w - larg - fs * 0.8;
  const y0 = iniziativa.sottoOra ? (fondoOra || 0) + margine : fs * 0.8;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(20,16,10,.88)';
  ctx.strokeStyle = 'rgba(217,164,65,.9)';
  ctx.lineWidth = Math.max(2, fs * 0.08);
  ctx.beginPath(); ctx.roundRect(x0, y0, larg, alt, fs * 0.5); ctx.fill(); ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3e3bf';
  ctx.font = `bold ${fs * 1.05}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(`⚔️ Round ${iniziativa.round}`, x0 + pad, y0 + pad + fs * 0.6);
  let y = y0 + pad + fs * 1.6;
  righe.forEach((r, i) => {
    const cy = y + riga / 2;
    if (r.corrente) {
      ctx.fillStyle = 'rgba(217,164,65,.9)';
      ctx.beginPath(); ctx.roundRect(x0 + pad * 0.4, y + riga * 0.08, larg - pad * 0.8, riga * 0.84, fs * 0.3); ctx.fill();
    }
    ctx.fillStyle = r.corrente ? '#1a1206' : r.tipo === 'mostro' ? '#f0a29b' : '#f3e3bf';
    ctx.font = `${r.corrente ? 'bold ' : ''}${fs}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(`${i + 1}. ${r.nome}`, x0 + pad, cy, larg - pad * 2);
    y += riga;
  });
  ctx.restore();
}

function disegnaNegozio(w, h) {
  const dpr = window.devicePixelRatio || 1;
  const fs = Math.max(16 * dpr, Math.min(h / 34, 30 * dpr));
  const righe = negozio.righe ?? [];
  const larg = Math.min(w * 0.9, fs * 42), alt = fs * (4.2 + Math.max(1, righe.length) * 1.45);
  const x0 = (w - larg) / 2, y0 = Math.max(fs, (h - alt) / 2);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(20,16,10,.92)';
  ctx.strokeStyle = 'rgba(217,164,65,.9)';
  ctx.lineWidth = Math.max(2, fs * 0.1);
  ctx.beginPath(); ctx.roundRect(x0, y0, larg, alt, fs * 0.5); ctx.fill(); ctx.stroke();
  const pad = fs * 0.9;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3e3bf';
  ctx.font = `bold ${fs * 1.2}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(`🛒 Otari — ${negozio.categoria}`, x0 + pad, y0 + pad * 0.8);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#d8c08e';
  ctx.font = `italic ${fs * 0.75}px Georgia, 'Times New Roman', serif`;
  const pagine = negozio.pagine > 1 ? ` · pagina ${negozio.pagina + 1} di ${negozio.pagine}` : '';
  ctx.fillText(`${negozio.settimana}${pagine}`, x0 + larg - pad, y0 + pad);
  const colonne = [0, 0.56, 0.66, 0.79].map((f) => x0 + pad + f * (larg - pad * 2));
  let y = y0 + fs * 3;
  ctx.textAlign = 'left';
  if (!righe.length) {
    ctx.fillStyle = '#d8c08e';
    ctx.font = `italic ${fs}px Georgia, 'Times New Roman', serif`;
    ctx.fillText('Niente in vendita in questa categoria.', colonne[0], y);
  }
  for (const r of righe) {
    ctx.fillStyle = '#f3e3bf';
    ctx.font = `${fs}px Georgia, 'Times New Roman', serif`;
    const nome = r.nome + (r.quantita ? ` ×${r.quantita}` : '');
    ctx.fillText(nome, colonne[0], y, colonne[1] - colonne[0] - fs * 0.5);
    ctx.fillStyle = '#d8c08e';
    ctx.fillText(`liv. ${r.livello}`, colonne[1], y);
    ctx.fillText(r.prezzo, colonne[2], y);
    ctx.font = `italic ${fs * 0.85}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(r.negozio, colonne[3], y + fs * 0.1, x0 + larg - pad - colonne[3]);
    y += fs * 1.45;
  }
  ctx.restore();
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
  if (s.tempo) tempo = s.tempo;
  if (cambioMappa) telaBuio = creaTelaBuio(s.def);
  attesa.style.display = 'none';
  const chiave = s.cartiglio ? JSON.stringify(s.cartiglio) : null;
  if (chiave !== chiaveCartiglio) {
    // Animazione solo quando il cartiglio compare (non a ogni modifica del testo).
    if (!chiaveCartiglio && chiave) inizioCartiglio = performance.now();
    chiaveCartiglio = chiave;
  }
  if (url !== urlImmagine) {
    urlImmagine = url;
    if (immagine?.src.startsWith('blob:')) URL.revokeObjectURL(immagine.src);
    immagine = null;
    // L'immagine arriva dal master (che la legge dalla cartella sul PC).
    if (!s.immagine) { urlImmagine = null; return; }
    let img;
    try {
      img = await immagineDaBlob(s.immagine);
    } catch (e) {
      if (url !== urlImmagine) return;
      urlImmagine = null;
      attesa.textContent = e.message;
      attesa.style.display = '';
      return;
    }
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
  if (m?.tipo === 'tempo') { tempo = m.tempo; pianifica(); }
  if (m?.tipo === 'ping') {
    if (m.mappa === scena?.def?.id) { pings.push({ id: m.id, x: m.x, y: m.y, arrivo: performance.now(), inizio: null }); pianifica(); }
    else canale.postMessage({ tipo: 'ping-visto', id: m.id, altraMappa: true });   // il master rimanda la scena
  }
  if (m?.tipo === 'iniziativa') { iniziativa = m.iniziativa; pianifica(); }
  if (m?.tipo === 'negozio') { negozio = m.negozio; pianifica(); }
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
