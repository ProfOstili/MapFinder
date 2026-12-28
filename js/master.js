// Vista del master: controlla cosa vedono i giocatori sulla TV.
import './installa.js';

import { CONFIG } from './config.js';
import {
  caricaIndice, caricaDefinizione, caricaDescrizioni, caricaMostri, caricaSessione, caricaOggetti, caricaNegozi, trovaMappa, caricaImmagineMappa,
} from './dati.js';
import {
  supportata, cartellaRicordata, permesso, usaCartella, scegliCartella, cartellaAperta, esiste, scriviFile, scriviJSON,
  cartellaBackupRicordata, scegliCartellaBackup, ricordaCartellaBackup, cercaCartellaDati,
} from './cartella.js';
import { puntoInPoligono, centroide, riquadro, ruota, tracciaPoligono } from './geometria.js';
import { creaTelaNebbia, calcolaNebbia } from './nebbia.js';
import {
  statoVuoto, assicuraMappa, alternaArea, nuovoTratto, statoInizialeMappa, leggiLocale, scriviLocale, valida,
} from './stato.js';
import { Salvataggio } from './salvataggio.js';
import { Backup, leggiImpostazioni, scriviImpostazioni } from './backup.js';
import { leggiCalibrazione, scriviCalibrazione, pxPerQuadretto, limitaZoom } from './calibrazione.js';
import { Editor } from './editor.js';
import { creaImmagineGiocatori } from './immagine.js';
import {
  assicuraDiario, noteArea, conteggiMappa, aggiungiNota, eliminaNota, ricordaAutore, rinominaAreaNelDiario,
  piuRecentiPrima, dataLeggibile, oggi, AUTORE_PREDEFINITO,
} from './diario.js';
import { DURATA_PING, disegnaPing } from './ping.js';
import { righeStat as righeScheda, righeOggetto, simboliAzioni, dividiNome } from './schede.js';
import { assicuraSessione, spunta, conteggio, grassetti, STATI_QUEST, statoQuest, impostaQuest, appuntiQuest, scriviAppunti } from './sessione.js';
import { aggiornaCalendario, daMostrare, chiudiAvviso, rinvia, fase, segni } from './quest.js';
import { assicuraPorte, nuovaPorta, porteVisibili, disegnaPorta, trovaPorta, spostaPorta, spostaEstremo, togliPorta, aggancia } from './porte.js';
import { informazioni as infoRicordare, falsita as falsitaRicordare } from './ricordare.js';
import { assicuraIniziativa, aggiungiPersonaggi, aggiungiMostri, ordinati, inizia, avanti, togli, imposta, vistaTV,
  modPercezione, finisci, pfScheda, impostaPf, cambiaPf } from './iniziativa.js';
import { personaggi, usiPersonaggio, aggiungiPersonaggio, rinominaPersonaggio, togliPersonaggio } from './gruppo.js';
import {
  assicuraBottino, chiaveOggetto, trovaPreso, assegna, valoreInMo, formattaMo, percentualeVendita, vendi, aggiungiManuale,
} from './bottino.js';
import {
  MESI, VELOCITA, assicuraTempo, momento, fasciaDi, fasciaSuccessiva, limitiFascia, testoData, testoOra, datiTV,
} from './orologio.js';
import {
  CATEGORIE, assicuraNegozio, aggiornaSettimana, nuovaMerce, merceInVendita, ordinabili, giorniConsegna, prezzoOrdineMr,
  testoPrezzo, compra, ordina, ordiniDaAvvisare, consegna, annullaOrdine,
  raggruppaPerOggetto,
} from './negozio.js';

const $ = (id) => document.getElementById(id);
const tela = $('tela');
const ctx = tela.getContext('2d');
const canale = new BroadcastChannel(CONFIG.canale);

const app = {
  indice: null,
  avventura: null,          // voce dell'indice
  stato: null,              // dati della partita (salvati nella cartella)
  mappa: null,              // voce dell'indice della mappa attiva
  def: null,                // definizione aree della mappa attiva
  immagine: null,
  nebbia: null,
  modo: 'rivela',
  raggio: 1.5,
  panoramica: false,
  mostraCalibrazione: false,
  calibrazione: leggiCalibrazione(),
  giocatori: null,          // { larghezza, altezza, dpr, visto }
  vista: { s: 10, ox: 0, oy: 0 }, // vista del master: schermo = p * s + o (pixel CSS)
  salvataggio: null,
  editor: null,
  descrizioni: null,        // testi dell'avventura della mappa attiva (descrizioni.json), se ci sono
  mostri: null,             // schede complete dei mostri dell'avventura (mostri.json), se ci sono
  mostriDa: null,           // cartella da cui sono state lette
  oggetti: null,            // schede degli oggetti del tesoro (oggetti.json), se ci sono
  negozi: null,             // catalogo dei negozi di Otari (negozi.json), se c'è
  scheda: 'aree',           // pannello laterale: 'aree' | 'diario' | 'livello' | 'bottino' | 'iniziativa'
  areaNote: null,           // id dell'area di cui il pannello mostra le note
  cartiglio: null,          // id dell'area le cui note sono mostrate sulla TV
  bozzaNota: { testo: '', autore: AUTORE_PREDEFINITO, data: '' },
  notaInModifica: null,     // id della nota in corso di modifica
};

// ---------------------------------------------------------------- avvisi

export function avviso(testo, errore = false, durata = 4500) {
  const d = document.createElement('div');
  d.className = 'avviso' + (errore ? ' errore' : '');
  d.textContent = testo;
  $('avvisi').append(d);
  setTimeout(() => d.remove(), durata);
}

// ---------------------------------------------------------------- utilità

const statoMappa = () => assicuraMappa(app.stato, app.def);
const naturale = (a, b) => a.localeCompare(b, 'it', { numeric: true });

function aMappa(e) {
  const r = tela.getBoundingClientRect();
  return [(e.clientX - r.left - app.vista.ox) / app.vista.s, (e.clientY - r.top - app.vista.oy) / app.vista.s];
}

function areaSotto(p, { includiEsterno = false } = {}) {
  let migliore = null, punteggio = Infinity;
  for (const a of app.def.aree) {
    if (!includiEsterno && a.livello === 0) continue;
    if (!puntoInPoligono(p, a.poligono)) continue;
    const r = riquadro(a.poligono);
    // Livello più alto prima; a parità, l'area più piccola.
    const v = -a.livello * 1e6 + (r.x1 - r.x0) * (r.y1 - r.y0);
    if (v < punteggio) { punteggio = v; migliore = a; }
  }
  return migliore;
}

function collegamentoSotto(p) {
  return (app.def.collegamenti ?? []).find((c) => Math.hypot(c.pos[0] - p[0], c.pos[1] - p[1]) < Math.max(0.8, 14 / app.vista.s));
}

const nomeArea = (a) => (a.numero != null ? `${a.numero} · ${a.nome}` : a.nome);

function posizioneEtichetta(a) { return a.etichetta ?? centroide(a.poligono); }

// Dimensione della TV in quadretti (larghezza, altezza dello schermo, non ruotate).
function ppqTV() { return pxPerQuadretto(app.calibrazione, app.giocatori?.schermo); }

function dimensioniTV() {
  const ppq = ppqTV();
  const g = app.giocatori;
  const larghezza = g ? g.larghezza * g.dpr : app.calibrazione.larghezza;
  const altezza = g ? g.altezza * g.dpr : app.calibrazione.altezza;
  return [larghezza / ppq, altezza / ppq];
}

function poligonoTV() {
  const { cx, cy, rot } = statoMappa().vista;
  const [w, h] = dimensioniTV();
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map((q) => {
    const [x, y] = ruota(q, -rot);
    return [cx + x, cy + y];
  });
}

// ---------------------------------------------------------------- comunicazione con la TV

let invioPianificato = false;
function inviaScena(istantaneo = false) {
  if (!app.def) return;
  const messaggio = () => ({
    tipo: 'scena', def: app.def, cartella: app.mappa.cartella, statoMappa: statoMappa(),
    calibrazione: app.calibrazione, panoramica: app.panoramica, mostraCalibrazione: app.mostraCalibrazione, istantaneo,
    note: conteggiMappa(app.stato, app.def.id), cartiglio: datiCartiglio(), immagine: app.immagine?.blob ?? null,
    tempo: datiTV(assicuraTempo(app.stato)),
    porte: porteVisibili(assicuraPorte(app.stato, app.def.id), app.def, statoMappa()),
  });
  if (istantaneo) { canale.postMessage(messaggio()); return; }
  if (invioPianificato) return;
  invioPianificato = true;
  requestAnimationFrame(() => { invioPianificato = false; canale.postMessage(messaggio()); });
}

// Note da mostrare sulla TV: solo se l'area è già stata rivelata.
function datiCartiglio() {
  if (!app.cartiglio) return null;
  const a = app.def.aree.find((x) => x.id === app.cartiglio);
  if (!a || !statoMappa().rivelate.includes(a.id)) return null;
  const voci = noteArea(app.stato, app.def.id, a.id).map(({ data, autore, testo }) => ({ data: dataLeggibile(data), autore, testo }));
  return voci.length ? { area: a.id, titolo: `Diario di viaggio · ${nomeArea(a)}`, voci } : null;
}

canale.onmessage = (e) => {
  const m = e.data;
  if (m?.tipo === 'ciao') { inviaScena(true); inviaNegozio(); inviaIniziativa(); }
  if (m?.tipo === 'ping-visto' && m.id === attesaPing?.id) {
    clearTimeout(attesaPing.timer);
    attesaPing = null;
    if (m.altraMappa) { inviaScena(true); avviso("La TV mostrava un'altra mappa: ora è aggiornata, rifai il ping", true, 6000); }
  }
  if (m?.tipo === 'dimensioni') {
    const g = app.giocatori;
    const nuovo = !g || g.larghezza !== m.larghezza || g.altezza !== m.altezza || g.dpr !== m.dpr
      || g.schermo?.larghezza !== m.schermo?.larghezza || g.schermo?.altezza !== m.schermo?.altezza;
    app.giocatori = { larghezza: m.larghezza, altezza: m.altezza, dpr: m.dpr, schermo: m.schermo, visto: Date.now() };
    if (nuovo && $('dlgCalibrazione').open) apriCalibrazione();
    aggiornaSpiaGiocatori();
    if (nuovo) ridisegna();
  }
};

function aggiornaSpiaGiocatori() {
  const g = app.giocatori;
  const attiva = g && Date.now() - g.visto < 8000;
  const spia = $('statoGiocatori');
  spia.className = 'spia' + (attiva ? ' ok' : '');
  spia.textContent = attiva ? `● TV ${Math.round(g.larghezza * g.dpr)}×${Math.round(g.altezza * g.dpr)}` : '○ TV non collegata';
}
setInterval(aggiornaSpiaGiocatori, 2000);

// ---------------------------------------------------------------- modifiche allo stato

// Da chiamare dopo ogni modifica allo stato della partita.
export function statoCambiato({ nebbia = true, salva = true } = {}) {
  if (nebbia) calcolaNebbia(app.nebbia, app.def, statoMappa());
  if (salva) app.salvataggio.segnaModifica();
  controllaQuest();
  ridisegna();
  inviaScena();
  aggiornaPannello();
}

function alterna(area) {
  const rivelata = alternaArea(statoMappa(), area.id);
  statoCambiato();
  if (area.tipo === 'segreto' && rivelata) avviso(`${area.nome} scoperta`);
}

function centraTV(p) {
  const v = statoMappa().vista;
  v.cx = Math.round(p[0] * 2) / 2;
  v.cy = Math.round(p[1] * 2) / 2;
  statoCambiato({ nebbia: false });
}

function ruotaTV(delta) {
  const v = statoMappa().vista;
  v.rot = (((v.rot + delta) % 360) + 360) % 360;
  statoCambiato({ nebbia: false });
}

// ---------------------------------------------------------------- disegno

let disegnoPianificato = false;
export function ridisegna() {
  if (disegnoPianificato) return;
  disegnoPianificato = true;
  requestAnimationFrame(disegna);
}

let cursore = null; // ultima posizione del mouse sulla mappa

function disegna() {
  disegnoPianificato = false;
  posizionaPergamene();
  const dpr = window.devicePixelRatio || 1;
  const r = tela.getBoundingClientRect();
  const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
  if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0c0e';
  ctx.fillRect(0, 0, w, h);
  if (!app.def || !app.immagine) return;

  const { s, ox, oy } = app.vista;
  const px = 1 / s; // un pixel CSS in quadretti
  const { colonne, righe } = app.def.griglia;
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
  ctx.drawImage(app.immagine, 0, 0, colonne, righe);
  ctx.globalAlpha = 0.6;
  ctx.drawImage(app.nebbia, 0, 0, colonne, righe);
  ctx.globalAlpha = 1;

  const sm = statoMappa();
  const rivelate = new Set(sm.rivelate);
  const modifica = app.modo === 'modifica';

  // Contorni delle aree
  for (const a of app.def.aree) {
    if ((a.livello === 0 || a.tipo === 'luogo') && !modifica) continue;
    const vis = rivelate.has(a.id);
    tracciaPoligono(ctx, a.poligono);
    if (a.tipo === 'segreto' && !vis && !modifica) {
      // porta segreta ancora chiusa: ben visibile (solo al master, la TV non la mostra)
      ctx.fillStyle = 'rgba(232,80,240,.35)';
      ctx.fill();
      ctx.save();
      ctx.shadowColor = '#ff7af5'; ctx.shadowBlur = 8 * px;
      ctx.lineWidth = 3.5 * px; ctx.setLineDash([]); ctx.strokeStyle = '#ff7af5';
      ctx.stroke();
      ctx.restore();
      continue;
    }
    ctx.lineWidth = (a.tipo === 'segreto' ? 2 : 1.25) * px;
    ctx.setLineDash(a.tipo === 'segreto' ? [4 * px, 3 * px] : []);
    ctx.strokeStyle = a.tipo === 'segreto' ? 'rgba(211,111,224,.95)'
      : vis ? 'rgba(95,211,95,.55)' : 'rgba(224,96,90,.45)';
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Porte segnate: sempre visibili al master, evidenziate mentre si usa lo strumento Porte
  if (!modifica) {
    const conPorte = app.modo === 'porte';
    for (const porta of assicuraPorte(app.stato, app.def.id)) disegnaPorta(ctx, porta, { alone: conPorte ? 0.4 * s * dpr : 0, capi: conPorte });
    if (app.portaInCorso) disegnaPorta(ctx, app.portaInCorso, { alone: 0.4 * s * dpr, capi: true });
  }

  const aperta = app.areaNote && app.def.aree.find((a) => a.id === app.areaNote);
  if (aperta && !modifica) {
    tracciaPoligono(ctx, aperta.poligono);
    ctx.lineWidth = 3 * px; ctx.strokeStyle = 'rgba(233,216,176,.95)'; ctx.stroke();
  }

  // Etichette (con il numero di note del diario)
  const note = conteggiMappa(app.stato, app.def.id);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const a of app.def.aree) {
    if (a.livello === 0 && !modifica) continue;
    const [x, y] = posizioneEtichetta(a);
    const vis = rivelate.has(a.id);
    if (a.tipo === 'luogo') {
      disegnaLuogo(ctx, a, x, y, px, vis);
      const n = note[a.id];
      if (n) {
        ctx.font = `bold ${10 * px}px system-ui, sans-serif`;
        ctx.fillStyle = 'rgba(179,38,30,.95)';
        const t = `✒️${n}`; const nw = ctx.measureText(t).width + 6 * px;
        ctx.beginPath(); ctx.roundRect(x + 13 * px, y - 8 * px, nw, 16 * px, 4 * px); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(t, x + 13 * px + nw / 2, y + 0.5 * px);
      }
      continue;
    }
    const chiusa = a.tipo === 'segreto' && !vis;
    const fs = (a.tipo === 'segreto' && !chiusa ? 11 : 13) * px;
    ctx.font = `bold ${fs}px system-ui, sans-serif`;
    const testo = chiusa ? `🚪 ${a.id}` : a.id;
    const tw = ctx.measureText(testo).width + 8 * px;
    ctx.fillStyle = chiusa ? 'rgba(150,25,140,.95)' : vis ? 'rgba(20,60,20,.85)' : 'rgba(0,0,0,.75)';
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, y - fs * 0.75, tw, fs * 1.5, 4 * px);
    ctx.fill();
    ctx.fillStyle = chiusa ? '#fff' : a.tipo === 'segreto' ? '#f0b5f8' : vis ? '#fff' : '#aaa';
    ctx.fillText(testo, x, y + 0.5 * px);
    const n = note[a.id];
    if (n) {
      const nx = x + tw / 2 + 2 * px, ny = y - fs * 0.75;
      const t = `✒️${n}`;
      ctx.font = `bold ${10 * px}px system-ui, sans-serif`;
      const nw = ctx.measureText(t).width + 6 * px;
      const tv = app.cartiglio === a.id;
      ctx.fillStyle = tv ? 'rgba(217,164,65,.95)' : 'rgba(179,38,30,.95)';
      ctx.beginPath(); ctx.roundRect(nx, ny, nw, fs * 1.5, 4 * px); ctx.fill();
      ctx.fillStyle = tv ? '#3b2a12' : '#fff';
      ctx.fillText(t, nx + nw / 2, y + 0.5 * px);
    }
  }

  disegnaSegni(ctx, px, modifica);

  // Collegamenti ad altre mappe
  for (const c of app.def.collegamenti ?? []) {
    const [x, y] = c.pos;
    const rr = Math.max(0.45, 9 * px);
    ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2);
    ctx.fillStyle = c.mappa ? 'rgba(217,164,65,.95)' : 'rgba(120,120,120,.9)';
    ctx.fill();
    ctx.fillStyle = '#1a1a1a';
    ctx.font = `bold ${rr * 1.3}px system-ui, sans-serif`;
    ctx.fillText('⇅', x, y + rr * 0.05);
    ctx.font = `bold ${11 * px}px system-ui, sans-serif`;
    ctx.fillStyle = c.mappa ? '#f3d48f' : '#bbb';
    ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineWidth = 3 * px;
    ctx.strokeText(c.etichetta, x, y + rr + 8 * px);
    ctx.fillText(c.etichetta, x, y + rr + 8 * px);
  }

  // Rettangolo della TV
  if (!modifica) {
    const tv = poligonoTV();
    tracciaPoligono(ctx, tv);
    ctx.fillStyle = app.panoramica ? 'rgba(217,164,65,.04)' : 'rgba(217,164,65,.08)';
    ctx.fill();
    ctx.lineWidth = 2.5 * px;
    ctx.setLineDash(app.panoramica ? [8 * px, 6 * px] : []);
    ctx.strokeStyle = 'rgba(217,164,65,.95)';
    ctx.stroke();
    ctx.setLineDash([]);
    // Lato "alto" dello schermo TV (per capire l'orientamento)
    ctx.beginPath(); ctx.moveTo(...tv[0]); ctx.lineTo(...tv[1]);
    ctx.lineWidth = 6 * px; ctx.stroke();
    // Scritta "TV" appena dentro il lato alto dello schermo
    const [mx, my] = [(tv[0][0] + tv[1][0]) / 2, (tv[0][1] + tv[1][1]) / 2];
    const [cx, cy] = [(tv[0][0] + tv[2][0]) / 2, (tv[0][1] + tv[2][1]) / 2];
    const d = Math.hypot(cx - mx, cy - my) || 1;
    const k = 14 * px / d;
    ctx.font = `bold ${12 * px}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(217,164,65,.95)';
    ctx.fillText(app.panoramica ? 'TV · panoramica attiva' : 'TV (lato alto)', mx + (cx - mx) * k, my + (cy - my) * k);
  }

  // Anteprima del pennello
  if (cursore && app.modo.startsWith('pennello')) {
    ctx.beginPath(); ctx.arc(cursore[0], cursore[1], app.raggio, 0, Math.PI * 2);
    ctx.lineWidth = 1.5 * px;
    ctx.strokeStyle = app.modo === 'pennello-r' ? 'rgba(255,255,255,.9)' : 'rgba(0,0,0,.9)';
    ctx.stroke();
  }

  if (modifica) app.editor.disegna(ctx, px);

  // Ping in corso (anche la TV li mostra)
  if (app.pings?.length) {
    const ora = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    app.pings = app.pings.filter((q) => disegnaPing(ctx, (q.x * s + ox) * dpr, (q.y * s + oy) * dpr, ora - q.inizio, Math.max(22 * dpr, 1.4 * s * dpr)));
    if (app.pings.length) ridisegna();
  }
}

let attesaPing = null;   // { id, timer }: ping non ancora confermato dalla TV
// Indica un punto ai giocatori: cerchi che pulsano sulla TV e sulla mappa del master.
function ping([x, y]) {
  app.pings = [...(app.pings ?? []), { x, y, inizio: performance.now() }];
  const id = `${Date.now()}-${Math.random()}`;
  canale.postMessage({ tipo: 'ping', id, mappa: app.def.id, x, y });
  // La TV conferma quando l'ha disegnato: se non lo fa, il master sa perché i giocatori non lo vedono.
  clearTimeout(attesaPing?.timer);
  attesaPing = { id, timer: setTimeout(() => {
    attesaPing = null;
    const collegata = app.giocatori && Date.now() - app.giocatori.visto < 8000;
    avviso(collegata
      ? 'La finestra dei giocatori non ha mostrato il ping: ricaricala con F5 (o premi "Finestra giocatori")'
      : 'I giocatori non vedono il ping: la loro finestra non è collegata. Premi "Finestra giocatori"', true, 9000);
  }, 2500) };
  armaPing(false);
  ridisegna();
}
function armaPing(si) {
  app.pingArmato = si;
  $('ping').classList.toggle('attivo', si);
  tela.style.cursor = si ? 'crosshair' : '';
}
$('ping').onclick = () => armaPing(!app.pingArmato);

// Luogo di una mappa di città: bollino col numero e nome sopra (tenue se non ancora mostrato).
function disegnaLuogo(c, a, x, y, px, vis) {
  const r = 11 * px;
  c.save();
  c.globalAlpha = vis ? 1 : 0.55;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = vis ? '#7a2e1a' : '#333';
  c.fill();
  c.lineWidth = 2 * px; c.strokeStyle = vis ? '#f3e3bd' : '#999'; c.stroke();
  c.fillStyle = '#fff';
  c.font = `bold ${12 * px}px system-ui, sans-serif`;
  c.fillText(String(a.numero ?? a.id), x, y + 0.5 * px);
  c.font = `bold ${11 * px}px system-ui, sans-serif`;
  c.lineWidth = 3 * px; c.strokeStyle = 'rgba(0,0,0,.85)';
  c.strokeText(a.nome, x, y - r - 8 * px);
  c.fillStyle = vis ? '#ffe9b8' : '#ccc';
  c.fillText(a.nome, x, y - r - 8 * px);
  c.restore();
}

// Segni delle quest: ! dorato (inizio), ✓ verde (fine), ◆ azzurro (collegamento). Solo sul master.
const SEGNI = {
  inizio: { testo: '!', nome: 'Fa partire', fondo: '#f2c14e', colore: '#2a1c00' },
  fine: { testo: '✓', nome: 'Risolve', fondo: '#2f9e44', colore: '#fff' },
  tappa: { testo: '◆', nome: 'Collegata', fondo: '#1f6fa8', colore: '#fff' },
};
const segniArea = (area, mappa = app.def.id) => (app.sessione?.quest ? segni(app.stato, app.sessione.quest, { mappa, area }) : []);

function disegnaSegni(c, px, modifica) {
  app.segniMappa = [];
  if (modifica) return;
  const r = 9 * px;
  c.save();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const a of app.def.aree) {
    const lista = segniArea(a.id);
    if (!lista.length) continue;
    const [x, y] = posizioneEtichetta(a);
    const yy = a.tipo === 'luogo' ? y + 23 * px : y - 21 * px;
    lista.forEach((s, i) => {
      const xx = x + (i - (lista.length - 1) / 2) * 20 * px, stile = SEGNI[s.tipo];
      c.beginPath(); c.arc(xx, yy, r, 0, Math.PI * 2);
      c.fillStyle = stile.fondo; c.fill();
      c.lineWidth = 1.5 * px; c.strokeStyle = '#111'; c.stroke();
      c.fillStyle = stile.colore; c.font = `bold ${(s.tipo === 'tappa' ? 10 : 13) * px}px system-ui, sans-serif`;
      c.fillText(stile.testo, xx, yy + 0.5 * px);
      app.segniMappa.push({ x: xx, y: yy, r, segno: s });
    });
  }
  c.restore();
}

const segnoSotto = ([x, y]) => app.segniMappa?.find((s) => Math.hypot(s.x - x, s.y - y) <= s.r * 1.15)?.segno ?? null;
const titoloSegno = (s) => `${SEGNI[s.tipo].nome}: ${s.quest.titolo}. ${s.testo ?? ''} Clic: apri la quest`;

function pulsanteSegno(s) {
  const b = h('button', { className: `segno-quest ${s.tipo}`, textContent: SEGNI[s.tipo].testo, title: titoloSegno(s),
    onclick: (e) => { e.stopPropagation(); e.preventDefault(); apriQuest(s.quest.id); } });
  b.setAttribute('aria-label', titoloSegno(s));
  return b;
}

function adattaVista() {
  const r = tela.getBoundingClientRect();
  const { colonne, righe } = app.def.griglia;
  const s = Math.min(r.width / colonne, r.height / righe) * 0.96;
  app.vista = { s, ox: (r.width - colonne * s) / 2, oy: (r.height - righe * s) / 2 };
}

new ResizeObserver(() => ridisegna()).observe(tela);

// ---------------------------------------------------------------- pannello laterale

// Piccolo aiuto per creare elementi: h('div', { className: 'x', onclick }, figli...)
function h(tag, prop = {}, ...figli) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(prop)) if (v !== undefined) el[k] = v;
  el.append(...figli.filter((f) => f != null));
  return el;
}

function aggiornaPannello() {
  if (!app.def) return;
  if (app.modo === 'modifica') { app.editor.aggiornaPannello($('pannello')); return; }
  const p = $('pannello');
  const attivo = document.activeElement;
  // Non ricostruire il pannello mentre si scrive una nota: si perderebbe il cursore.
  if (attivo && p.contains(attivo) && attivo.matches('textarea, input[type=text], input[type=date]')) {
    aggiornaPannello.rimandato = true;
    return;
  }
  aggiornaPannello.rimandato = false;
  const scroll = p.scrollTop;
  p.replaceChildren();
  const schede = h('div', { className: 'schede' });
  const elenco = [['aree', 'Aree'], ['diario', `Diario (${assicuraDiario(app.stato).length})`]];
  if (app.descrizioni?.intro) elenco.push(['livello', '📖 Livello']);
  const presi = assicuraBottino(app.stato).length;
  if (app.oggetti || presi) elenco.push(['bottino', `💰 ${presi}`]);
  elenco.push(['iniziativa', '⚔️']);
  inviaIniziativa();
  for (const [id, testo] of elenco) {
    schede.append(h('button', {
      textContent: testo,
      className: app.scheda === id && !app.areaNote ? 'attivo' : '',
      title: id === 'bottino' ? 'Bottino del gruppo: chi porta cosa, oggetti da identificare e da trovare'
        : id === 'iniziativa' ? 'Iniziativa: ordine dei turni dello scontro' : undefined,
      onclick: () => { app.scheda = id; app.areaNote = null; app.notaInModifica = null; aggiornaPannello(); ridisegna(); },
    }));
  }
  p.append(schede);
  const area = app.areaNote && app.def.aree.find((x) => x.id === app.areaNote);
  // Con i testi dell'avventura il pannello si allarga per leggerli comodamente
  p.classList.toggle('largo', !!((area && descrizioneArea(area)) || (!area && ['livello', 'bottino'].includes(app.scheda))));
  if (area) pannelloNote(p, area);
  else if (app.scheda === 'diario') pannelloDiario(p);
  else if (app.scheda === 'livello' && app.descrizioni?.intro) pannelloLivello(p);
  else if (app.scheda === 'bottino') pannelloBottino(p);
  else if (app.scheda === 'iniziativa') pannelloIniziativa(p);
  else pannelloAree(p);
  p.scrollTop = scroll;
}

// ---------------------------------------------------------------- testi dell'avventura

// Descrizione di un'area: per id, per alias (es. B8a -> B8) o togliendo la lettera finale.
function descrizioneArea(a) {
  const d = app.descrizioni?.stanze;
  if (!d) return null;
  return d[a.id] ?? d[app.descrizioni.alias?.[a.id]] ?? d[a.id.replace(/[a-z]$/, '')] ?? null;
}

// Nome nell'elenco del master: con il titolo della stanza se l'area non ne ha uno suo.
// (Sulla TV resta nomeArea: i titoli del libro possono svelare troppo.)
function nomeMaster(a) {
  const d = descrizioneArea(a);
  return d && a.nome === a.id ? `${a.id} · ${d.titolo}` : nomeArea(a);
}

// Testo di una sezione (stanza o introduzione del livello) con mostri e oggetti cliccabili.
// sezione: codice della sezione in descrizioni.json (per sapere da dove viene un oggetto preso).
function testoAvventura(s, sezione = null) {
  const box = h('div', { className: 'avventura' });
  const oggetti = vociOggetti(s, sezione);
  const nomi = [...nomiMostri(s.blocchi ?? []).map(([n, b]) => [n, () => apriMostro(b), 'mostro', 'Statistiche complete']),
    ...oggetti].sort((x, y) => y[0].length - x[0].length);
  const testo = (t) => collega(t, nomi);
  for (const b of s.blocchi ?? []) {
    if (b.tipo === 'leggere') box.append(h('div', { className: 'da-leggere' }, testo(b.testo)));
    else if (b.tipo === 'scheda') box.append(schedaAvventura(b, oggetti, () => apriSchedaStat(b))); else if (b.tipo === 'riquadro') {
      box.append(h('div', { className: 'riquadro' }, h('b', { textContent: b.titolo }), h('div', {}, testo(b.testo))));
    } else box.append(h('p', {}, testo(b.testo)));
  }
  return box;
}

// ---------------------------------------------------------------- mostri (mostri.json)

const PAROLE_TRATTI = /\b(UNICA|UNICO|NON COMUNE|RARA|RARO|COMPLESSO|TRAPPOLA|MECCANICO|MAGICO|INFESTAZIONE)\b/;
const NOMI_TROPPO_COMUNI = new Set(['ombra', 'lupo', 'fantasma popolano', 'evangelista']);

// Nomi con cui la stanza cita i suoi mostri: "MITFLIT (3)", "MIMNIVIX · RAGNI DEI SOGNI (2)", più il nome nel manuale.
function nomiMostri(blocchi) {
  const schede = blocchi.filter((b) => b.tipo === 'scheda' && b.rif?.some((r) => app.mostri?.mostri?.[r]));
  const nomi = [];
  const aggiungi = (n, b) => { if (n.length > 2 && !nomi.some(([x]) => x === n)) nomi.push([n, b]); };
  // prima i nomi delle schede dell'avventura, poi quelli del manuale (a parità di nome vince la scheda)
  for (const b of schede) {
    for (const parte of b.nome.split('·')) {
      const n = parte.replace(/\(\d+\)/g, '').trim();
      if (n && !PAROLE_TRATTI.test(n)) aggiungi(n.toLowerCase(), b);
    }
  }
  for (const b of schede) {
    for (const r of b.rif) {
      const n = app.mostri.mostri[r]?.nome?.toLowerCase();
      if (n && !NOMI_TROPPO_COMUNI.has(n)) aggiungi(n, b);
    }
  }
  return nomi;
}

// Testo con dei nomi cliccabili. voci: [[nome in minuscolo, azione, classe del link, titolo]], i più lunghi prima.
function collega(testo, voci) {
  if (!voci.length || !testo) return testo ?? '';
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[’']/g, "['’]").replace(/\s+/g, '\\s+');
  const re = new RegExp(`(?<![\\p{L}\\d+])(${voci.map(([n]) => esc(n)).join('|')})(?![\\p{L}\\d])`, 'giu');
  const uguale = (s) => s.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
  const fr = document.createDocumentFragment();
  let da = 0;
  for (const m of testo.matchAll(re)) {
    const voce = voci.find(([n]) => uguale(n) === uguale(m[0]));
    if (!voce) continue;
    fr.append(testo.slice(da, m.index), h('a', { className: voce[2], textContent: m[0], href: '#',
      title: voce[3], onclick: (e) => { e.preventDefault(); voce[1](); } }));
    da = m.index + m[0].length;
  }
  fr.append(testo.slice(da));
  return fr;
}

// ---------------------------------------------------------------- oggetti del tesoro (oggetti.json)

// Link degli oggetti di una sezione: il testo esatto con cui la stanza li cita.
function vociOggetti(s, sezione) {
  if (!app.oggetti || !s.oggetti?.length) return [];
  return s.oggetti.filter((o) => o.rif?.length).map((o) => [o.testo.toLowerCase(),
    () => apriOggetto(o, sezione && sezione !== 'intro' ? { mappa: app.def.id, sezione } : null), 'oggetto',
    'Scheda dell\'oggetto e prova per identificarlo']);
}

const maiuscola = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

// Prova di un tiro contro una CD con i quattro gradi di successo. esiti: testi "Successo …", "Fallimento …".
// onGrado (facoltativo) riceve il grado 0–3, o null se il tiro è vuoto.
function rigaTiro(cd, esiti, mancante, onGrado) {
  const esito = h('div', { className: 'esito' });
  const tiro = h('input', { type: 'number', placeholder: 'tiro', title: 'Risultato della prova (dado + modificatore)' });
  const naturale = h('select', { title: 'Risultato del dado' },
    h('option', { value: '', textContent: 'dado normale' }), h('option', { value: '20', textContent: '20 naturale' }),
    h('option', { value: '1', textContent: '1 naturale' }));
  const nomi = ['Fallimento Critico', 'Fallimento', 'Successo', 'Successo Critico'];
  const trova = (g) => (esiti ?? []).find((t) => t.startsWith(nomi[g] + ' ') && !t.startsWith(nomi[g] + ' Critico'));
  const calcola = () => {
    const n = Number(tiro.value);
    if (tiro.value === '') { esito.replaceChildren(); onGrado?.(null); return; }
    let grado = n >= cd + 10 ? 3 : n >= cd ? 2 : n <= cd - 10 ? 0 : 1;
    if (naturale.value === '20') grado = Math.min(3, grado + 1);
    if (naturale.value === '1') grado = Math.max(0, grado - 1);
    const regola = trova(grado);
    esito.className = `esito esito-${grado}`;
    esito.replaceChildren(h('b', { textContent: nomi[grado] }), ' ',
      regola ? regola.slice(nomi[grado].length + 1) : mancante(grado, trova));
    onGrado?.(grado);
  };
  tiro.oninput = calcola;
  naturale.onchange = calcola;
  return [h('div', { className: 'riga-tiro' }, 'Il giocatore ha fatto ', tiro, naturale), esito];
}

const TRADIZIONI_INCANTESIMO = { arcan: 'Arcano', divin: 'Religione', occult: 'Occultismo', primev: 'Natura' };

// Identificare Magia (pag. 238) o Identificare Alchimia (pag. 244): CD per livello + rarità.
function provaIdentificare(o, schede, regole) {
  const tratti = new Set(schede.flatMap((s) => s.tratti ?? []));
  const alchemico = tratti.has('ALCHEMICO');
  const incantesimi = schede.filter((s) => s.grado?.startsWith('Incantesimo') || s.grado === 'Trucchetto');
  const magico = tratti.has('MAGICO') || incantesimi.length > 0 || [...tratti].some((t) => regole.tradizioni?.[t]);
  const box = h('div', { className: 'ricordare' });
  if (!alchemico && !magico) {
    box.append(h('b', { textContent: 'Oggetto comune' }), h('div', { textContent: 'Non è magico né alchemico: non serve identificarlo.' }));
    return box;
  }
  box.append(h('b', { textContent: alchemico ? 'Identificare Alchimia' : 'Identificare Magia' }));
  const livello = o.livello ?? schede[0]?.livello ?? 0;
  const rarita = Object.entries(regole.rarita ?? {}).find(([k]) => tratti.has(k));
  const base = regole.cdPerLivello?.[String(livello)];
  if (base == null) return box;
  const cd = base + (rarita?.[1] ?? 0);
  let abilita;
  if (alchemico) abilita = ['Artigianato (servono gli attrezzi da alchimista)'];
  else {
    const daTratti = [...tratti].map((t) => regole.tradizioni?.[t]).filter(Boolean);
    // pergamene e bacchette: le tradizioni dell'incantesimo
    const daIncantesimi = incantesimi.flatMap((s) => {
      const voce = s.voci?.find((v) => v[0]?.[0]?.startsWith('Tradizioni'));
      return voce ? Object.entries(TRADIZIONI_INCANTESIMO).filter(([k]) => voce[1]?.[0]?.includes(k)).map(([, v]) => v) : [];
    });
    abilita = [...new Set([...daTratti, ...daIncantesimi])];
    if (!abilita.length) abilita = [...new Set(Object.values(regole.tradizioni ?? {}))];
  }
  box.append(h('div', {}, h('span', { className: 'cd', textContent: `CD ${cd}` }),
    ` oggetto di livello ${livello}${rarita ? ` (${rarita[0].toLowerCase()} +${rarita[1]})` : ''} · ${abilita.join(', ')}`));
  box.append(...rigaTiro(cd, alchemico ? regole.esitiAlchimia : regole.esitiMagia, (g, trova) => {
    if (g === 3) return trova(2)?.replace(/^Successo /, '') ?? '';
    return '';
  }));
  box.append(h('p', { className: 'nota', textContent: alchemico
    ? 'Richiede 10 minuti. Chi ha creato l\'oggetto o lo conosce bene lo riconosce senza prova.'
    : 'Richiede 10 minuti e va prima notata la magia (es. individuazione del magico). Fallimento: niente nuovo tentativo per 1 giorno.' }));
  if (regole.fonte) box.append(h('div', { className: 'fonte', textContent: regole.fonte }));
  return box;
}

// Finestra con le schede dell'oggetto, il prezzo e la prova per identificarlo.
// dove: { mappa, sezione } se l'oggetto si trova in una stanza (per segnare chi lo prende).
function apriOggetto(o, dove = null) {
  const dati = app.oggetti;
  if (!dati) return;
  const regole = dati.regole ?? {};
  const schede = (o.rif ?? []).map((r) => dati.oggetti[r]).filter(Boolean);
  if (!schede.length) return;
  const corpo = $('corpoMostro');
  const disegna = () => {
    corpo.replaceChildren();
    const livello = o.livello ?? schede[0].livello;
    corpo.append(h('h2', {}, `${maiuscola(o.nome)} `, h('span', { className: 'grado-mostro', textContent: `Oggetto ${livello}` })));
    const info = [o.quantita ? `quantità ${o.quantita}` : null, o.variante ? `tipo ${o.variante}` : null,
      o.prezzo ? `prezzo ${o.prezzo}${o.quantita ? ' l\'uno' : ''}` : null].filter(Boolean);
    if (schede.length > 1) info.push(`nel manuale: ${schede.map((s) => s.nome).join(' + ')}`);
    if (info.length) corpo.append(h('p', { className: 'nota', textContent: maiuscola(info.join(' · ')) }));

    const preso = dove && trovaPreso(app.stato, chiaveOggetto(dove.mappa, dove.sezione, o.nome));
    if (dove) {
      const riga = h('div', { className: 'riga-bottino' }, 'Preso da ', selettorePossessore(preso?.chi ?? '', (chi) => {
        assegna(app.stato, { mappa: dove.mappa, sezione: dove.sezione, oggetto: o }, chi);
        bottinoCambiato(); disegna();
      }));
      if (preso) {
        riga.append(h('label', { className: 'spunta' }, h('input', { type: 'checkbox', checked: preso.identificato,
          onchange: (e) => { preso.identificato = e.target.checked; bottinoCambiato(); } }), 'identificato'));
      }
      corpo.append(riga);
    }
    corpo.append(provaIdentificare(o, schede, regole));
    for (const s of schede) {
      const evidenzia = o.variante && s === schede[0] ? `Tipo ${o.variante};` : null;
      corpo.append(h('div', { className: 'scheda-manuale scheda-oggetto' },
        h('div', { className: 'testata' }, h('b', { textContent: s.nome.toUpperCase() }), h('span', { textContent: s.grado })),
        rigaTratti(s.tratti),
        h('div', { className: 'corpo' }, ...righeStat(s.voci).map((el) => {
          if (evidenzia && el.textContent.includes(evidenzia)) el.classList.add('evidenziata');
          return el;
        })),
        h('div', { className: 'fonte', textContent: s.fonte })));
    }
  };
  disegna();
  const dlg = $('dlgMostro');
  if (!dlg.open) dlg.showModal();
  corpo.scrollTop = 0;
}

// Menu "chi l'ha preso": nessuno, i nomi già usati nel diario, un nome nuovo.
function selettorePossessore(valore, onchange, { acquisto = false } = {}) {
  const sel = h('select', { title: 'Chi ha preso l\'oggetto' }, h('option', { value: '', textContent: acquisto ? '— togli dal bottino —' : '— nella stanza —' }));
  assicuraDiario(app.stato);
  const nomi = [...app.stato.autori];
  if (valore && !nomi.includes(valore)) nomi.push(valore);
  for (const nome of nomi) sel.append(h('option', { value: nome, textContent: nome, selected: nome === valore }));
  sel.append(h('option', { value: '__nuovo', textContent: 'Nuovo nome…' }));
  sel.onchange = () => {
    if (sel.value === '__nuovo') {
      const nome = prompt('Nome del personaggio:')?.trim();
      if (!nome) { sel.value = valore; return; }
      ricordaAutore(app.stato, nome);
      onchange(nome);
      return;
    }
    onchange(sel.value);
  };
  return sel;
}

function bottinoCambiato() {
  app.salvataggio.segnaModifica();
  aggiornaPannello();
}

// Tesoro di una stanza, sotto la sua descrizione: chi ha preso cosa.
function tesoroStanza(desc, sezione) {
  const oggetti = (desc.oggetti ?? []).filter((o) => o.rif?.length && app.oggetti);
  if (!oggetti.length) return null;
  const box = h('div', { className: 'tesoro' }, h('h3', { textContent: `💰 Tesoro (${oggetti.length})` }));
  for (const o of oggetti) {
    const dove = { mappa: app.def.id, sezione };
    const preso = trovaPreso(app.stato, chiaveOggetto(dove.mappa, sezione, o.nome));
    box.append(h('div', { className: 'oggetto-tesoro' + (preso ? ' preso' : '') },
      h('a', { href: '#', className: 'oggetto', textContent: maiuscola(o.nome) + (o.quantita ? ` (${o.quantita})` : ''),
        title: 'Scheda dell\'oggetto e prova per identificarlo', onclick: (e) => { e.preventDefault(); apriOggetto(o, dove); } }),
      h('span', { className: 'dettagli', textContent: [o.livello != null ? `liv. ${o.livello}` : null, o.prezzo].filter(Boolean).join(' · ') }),
      selettorePossessore(preso?.chi ?? '', (chi) => { assegna(app.stato, { ...dove, oggetto: o }, chi); bottinoCambiato(); })));
  }
  return box;
}

// Scheda "💰": oggetti presi divisi per chi li porta, poi quelli ancora da trovare in questa mappa.
// ---------------------------------------------------------------- iniziativa

function inviaIniziativa() {
  canale.postMessage({ tipo: 'iniziativa', iniziativa: app.stato ? vistaTV(app.stato) : null });
}

function iniziativaCambiata() {
  app.salvataggio.segnaModifica();
  aggiornaPannello();
}

function pannelloIniziativa(p) {
  const ini = assicuraIniziativa(app.stato);
  const inCorso = !!ini.corrente;
  const sez = h('div', { className: 'sezione iniziativa' }, h('h3', { textContent: inCorso ? `Iniziativa · round ${ini.round}` : 'Iniziativa' }));

  // Comandi dello scontro
  const comandi = h('div', { className: 'comandi-iniziativa' });
  const pg = personaggi(app.stato);
  comandi.append(h('button', { textContent: '＋ Personaggi', disabled: !pg.length,
    title: pg.length ? 'Aggiunge tutti i personaggi del gruppo: poi scrivi il loro tiro' : 'Nessun personaggio: aggiungili da ☰ → Personaggi del gruppo',
    onclick: () => { aggiungiPersonaggi(app.stato, pg); iniziativaCambiata(); } }));
  if (!inCorso) comandi.append(h('button', { textContent: '▶ Inizia', className: 'primario', disabled: !ini.voci.length,
    title: 'Comincia dal primo in ordine e mostra i turni sulla TV', onclick: () => { inizia(app.stato); iniziativaCambiata(); } }));
  else comandi.append(h('button', { textContent: 'Turno successivo ⏭', className: 'primario', onclick: () => { avanti(app.stato); iniziativaCambiata(); } }));
  if (ini.voci.length) comandi.append(h('button', { textContent: 'Fine scontro', title: "Svuota l'elenco e lo toglie dalla TV",
    onclick: () => { if (confirm('Chiudere lo scontro e svuotare l\'elenco?')) { finisci(app.stato); iniziativaCambiata(); } } }));
  sez.append(comandi);
  const sotto = h('input', { type: 'checkbox', checked: !!ini.sottoOra,
    onchange: (e) => { ini.sottoOra = e.target.checked; iniziativaCambiata(); } });
  sez.append(h('label', { className: 'opzione-ini', title: "Sulla TV l'elenco dei turni va in alto a sinistra, sotto il riquadro con l'ora, invece che a destra" },
    sotto, ' Sulla TV sotto il giorno e la notte'));

  // Aggiungi mostro: cerca tra i mostri dell'avventura oppure scrivi un nome libero
  const mostri = Object.entries(app.mostri?.mostri ?? {});
  const lista = h('datalist', { id: 'listaMostriIni' }, ...mostri.map(([, m]) => h('option', { value: m.nome, label: m.grado })));
  const nome = h('input', { type: 'text', placeholder: 'Mostro (cerca o scrivi)…', autocomplete: 'off' });
  nome.setAttribute('list', 'listaMostriIni');
  const quanti = h('input', { type: 'number', min: 1, max: 20, value: 1, title: 'Quanti' });
  const aggiungi = () => {
    const testo = nome.value.trim();
    if (!testo) { nome.focus(); return; }
    const trovato = mostri.find(([, m]) => m.nome.toLowerCase() === testo.toLowerCase());
    const mostro = trovato ? { nome: trovato[1].nome, chiave: trovato[0], perc: modPercezione(trovato[1]), pf: pfScheda(trovato[1]) } : { nome: testo };
    aggiungiMostri(app.stato, mostro, Math.max(1, Math.min(20, Number(quanti.value) || 1)));
    iniziativaCambiata();
  };
  nome.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); aggiungi(); } };
  sez.append(h('div', { className: 'aggiungi-mostro' }, lista, nome, quanti,
    h('button', { textContent: '＋ Mostro', title: "Tira d20 + Percezione (correggi il valore se c'è da usare Furtività o altro)", onclick: aggiungi })));

  if (!ini.voci.length) sez.append(h('p', { className: 'nota', textContent: 'Aggiungi i personaggi e i mostri. I mostri restano "???" sulla TV finché non premi 👁.' }));

  for (const v of ordinati(app.stato)) {
    const mostro = v.tipo === 'mostro';
    const valore = h('input', { type: 'number', className: 'valore-ini', value: v.valore ?? '', placeholder: '–', title: 'Iniziativa',
      onchange: (e) => { imposta(app.stato, v.id, { valore: e.target.value === '' ? null : Number(e.target.value) }); iniziativaCambiata(); } });
    const scheda = mostro && v.chiave && app.mostri?.mostri?.[v.chiave];
    const etichetta = scheda
      ? h('button', { className: 'link', textContent: v.nome, title: 'Statistiche', onclick: () => apriMostro({ nome: v.nome, rif: [v.chiave] }) })
      : h('span', { textContent: v.nome });
    const aTerra = v.pf === 0;
    sez.append(h('div', { className: 'riga-ini' + (aTerra ? ' a-terra' : '') + (v.id === ini.corrente ? ' corrente' : '') + (mostro ? ' mostro' : '') },
      h('span', { className: 'turno', textContent: v.id === ini.corrente ? '▶' : '' }),
      valore, etichetta,
      mostro ? h('button', { className: 'svela' + (v.svelato ? ' attivo' : ''), textContent: '👁',
        title: v.svelato ? 'I giocatori vedono il nome: clic per tornare a "???"' : 'I giocatori vedono "???": clic per svelare il nome',
        onclick: () => { imposta(app.stato, v.id, { svelato: !v.svelato }); iniziativaCambiata(); } }) : h('span'),
      h('button', { className: 'togli', textContent: '✕', title: "Togli dall'iniziativa", onclick: () => { togli(app.stato, v.id); iniziativaCambiata(); } }),
      rigaPf(v)));
  }
  p.append(sez);
}

// Punti ferita di un combattente: attuali / massimi, e un numero da togliere (danni) o aggiungere (cure).
function rigaPf(v) {
  const numero = (e) => (e.target.value === '' ? null : Number(e.target.value));
  const campo = (chiave, title) => h('input', { type: 'number', min: 0, className: 'valore-pf', value: v[chiave] ?? '', placeholder: '–', title,
    onchange: (e) => { impostaPf(app.stato, v.id, { [chiave]: numero(e) }); iniziativaCambiata(); } });
  const segnati = v.pf != null;
  const quanto = h('input', { type: 'number', min: 1, className: 'valore-pf', placeholder: 'n°', disabled: !segnati,
    title: segnati ? 'Quanti: poi − Danni (o Invio) oppure ＋ Cura' : 'Scrivi prima i punti ferita' });
  const applica = (segno) => {
    const n = Math.abs(Number(quanto.value));
    if (!n) { quanto.focus(); return; }
    cambiaPf(app.stato, v.id, segno * n);
    iniziativaCambiata();
  };
  quanto.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); applica(-1); } };
  const quota = segnati && v.pfMax ? v.pf / v.pfMax : 1;
  return h('div', { className: 'riga-pf' + (quota <= 0.25 ? ' grave' : quota <= 0.5 ? ' ferito' : '') },
    h('span', { textContent: 'PF' }), campo('pf', 'Punti ferita attuali'), h('span', { textContent: '/' }), campo('pfMax', 'Punti ferita massimi'),
    quanto,
    h('button', { textContent: '− Danni', disabled: !segnati, onclick: () => applica(-1) }),
    h('button', { textContent: '＋ Cura', disabled: !segnati, onclick: () => applica(1) }));
}

function pannelloBottino(p) {
  const bottino = assicuraBottino(app.stato);
  const sez = h('div', { className: 'sezione bottino' }, h('h3', { textContent: 'Bottino del gruppo' },
    h('button', { className: 'aggiungi-oggetto', textContent: '＋ Aggiungi', title: 'Aggiungi a mano un oggetto al bottino, cercandolo nel catalogo', onclick: apriAggiungiOggetto })));
  const nomiMappe = Object.fromEntries(app.avventura.mappe.map((m) => [m.id, m.nome]));
  if (!bottino.length) sez.append(h('p', { className: 'nota', textContent: 'Nessun oggetto preso. Apri una stanza (📖) e scegli chi prende gli oggetti del suo tesoro.' }));
  const perChi = new Map();
  for (const b of bottino) perChi.set(b.chi, [...(perChi.get(b.chi) ?? []), b]);
  for (const [chi, voci] of perChi) {
    const totale = voci.reduce((t, b) => t + (valoreInMo(b.prezzo) ?? 0) * (b.quantita ?? 1), 0);
    sez.append(h('div', { className: 'chi' }, h('b', { textContent: chi }),
      totale ? h('span', { className: 'nota', textContent: `valore ${formattaMo(totale)}` }) : null));
    for (const b of voci) {
      const apri = (e) => { e.preventDefault(); if (b.catalogo) apriSchedaCatalogo(app.negozi?.oggetti.find((o) => o.id === b.catalogo) ?? b); else apriOggetto(b, b.origine ? null : { mappa: b.mappa, sezione: b.area }); };
      const comprato = b.origine === 'acquisto' || b.origine === 'manuale';
      sez.append(h('div', { className: 'oggetto-tesoro' + (b.identificato ? ' identificato' : '') },
        h('input', { type: 'checkbox', checked: b.identificato, title: 'Identificato',
          onchange: (e) => { b.identificato = e.target.checked; bottinoCambiato(); } }),
        h('a', { href: '#', className: 'oggetto', textContent: maiuscola(b.nome) + (comprato && b.variante ? ` ${b.variante}` : '') + (b.quantita ? ` (${b.quantita})` : ''), onclick: apri }),
        h('span', { className: 'dettagli', textContent: [b.livello != null ? `liv. ${b.livello}` : null, b.prezzo].filter(Boolean).join(' · ') }),
        comprato
          ? h('span', { className: 'luogo', textContent: b.origine === 'manuale' ? '✍' : '🛒', title: b.origine === 'manuale' ? 'Aggiunto a mano' : `Comprato a Otari (${b.area})` })
          : h('button', { className: 'luogo', textContent: b.area, title: `Trovato in ${b.area} (${nomiMappe[b.mappa] ?? b.mappa}): apri la stanza`,
            onclick: () => vaiAllaSezione(b.mappa, b.area) }),
        selettorePossessore(b.chi, (nuovo) => {
          if (!comprato) { assegna(app.stato, { mappa: b.mappa, sezione: b.area, oggetto: b }, nuovo); bottinoCambiato(); return; }
          if (nuovo) { b.chi = nuovo; bottinoCambiato(); return; }
          if (!confirm(`Togliere ${maiuscola(b.nome)} dal bottino di ${b.chi}?`)) { aggiornaPannello(); return; }
          app.stato.bottino = assicuraBottino(app.stato).filter((x) => x.chiave !== b.chiave);
          bottinoCambiato();
        }, { acquisto: comprato }),
        h('button', { className: 'vendi', textContent: '💰', title: 'Vendi (metà del prezzo, o prezzo intero per gemme e opere d\'arte)', onclick: () => confermaVendita(b) })));
    }
  }
  const daNonIdentificare = bottino.filter((b) => !b.identificato).length;
  if (bottino.length) sez.append(h('p', { className: 'nota', textContent: `${daNonIdentificare} oggett${daNonIdentificare === 1 ? 'o' : 'i'} ancora da identificare.` }));

  // Ancora da trovare in questa mappa
  const stanze = Object.entries(app.descrizioni?.stanze ?? {}).filter(([, s]) => s.oggetti?.length);
  const mancanti = stanze.flatMap(([codice, s]) => s.oggetti.filter((o) => o.rif?.length
    && !trovaPreso(app.stato, chiaveOggetto(app.def.id, codice, o.nome))).map((o) => [codice, o]));
  if (app.oggetti && stanze.length) {
    sez.append(h('h3', { textContent: `Da trovare in questa mappa (${mancanti.length})` }));
    if (!mancanti.length) sez.append(h('p', { className: 'nota', textContent: 'Il gruppo ha preso tutto il tesoro di questa mappa.' }));
    for (const [codice, o] of mancanti) {
      sez.append(h('div', { className: 'oggetto-tesoro da-trovare' },
        h('button', { className: 'luogo', textContent: codice, title: 'Apri la stanza', onclick: () => vaiAllaSezione(app.def.id, codice) }),
        h('a', { href: '#', className: 'oggetto', textContent: maiuscola(o.nome) + (o.quantita ? ` (${o.quantita})` : ''),
          onclick: (e) => { e.preventDefault(); apriOggetto(o, { mappa: app.def.id, sezione: codice }); } }),
        h('span', { className: 'dettagli', textContent: [o.livello != null ? `liv. ${o.livello}` : null, o.prezzo].filter(Boolean).join(' · ') })));
    }
  }
  p.append(sez);
}

// Apre l'area che usa il testo della sezione (anche su un'altra mappa).
async function vaiAllaSezione(mappa, sezione) {
  if (mappa !== app.def.id) {
    if (!trovaMappa(app.indice, app.avventura.id, mappa)) { avviso('Mappa non trovata', true); return; }
    await apriMappa(mappa);
  }
  const a = app.def.aree.find((x) => x.id === sezione)
    ?? app.def.aree.find((x) => descrizioneArea(x) === app.descrizioni?.stanze?.[sezione]);
  if (!a) { avviso(`Nessuna area ${sezione} su questa mappa`, true); return; }
  apriNote(a.id);
  centraVistaMaster(posizioneEtichetta(a));
}

function righeStat(voci) {
  return voci.map((v) => h('div', { className: 'voce' },
    ...v.map(([t, stile]) => (stile === 'b' ? h('b', { textContent: t }) : stile === 'i' ? h('i', { textContent: t }) : t))));
}

// Finestra con le statistiche complete, Ricordare Conoscenze e gli adattamenti élite/debole.
function apriMostro(scheda) {
  const dati = app.mostri;
  const regole = dati.regole ?? {};
  const voci = (scheda.rif ?? []).map((r) => dati.mostri[r]).filter(Boolean);
  if (!voci.length) return;
  const corpo = $('corpoMostro');
  corpo.replaceChildren();

  const grado = scheda.grado ?? voci[0].grado;
  const livello = Number(/-?\d+/.exec(grado)?.[0] ?? 0);
  corpo.append(h('h2', {}, `${scheda.nome} `, h('span', { className: 'grado-mostro', textContent: grado })));
  if (voci.length > 1 || !/^\S+$/.test(voci[0].nome) || !scheda.nome.toLowerCase().startsWith(voci[0].nome.toLowerCase())) {
    corpo.append(h('p', { className: 'nota', textContent: `Nel manuale: ${voci.map((v) => `${v.nome} (${v.grado})`).join(' + ')}. `
      + (/UNIC/.test(scheda.nome) ? 'Le statistiche proprie di questo PNG sono nella scheda dell\'avventura; qui c\'è la creatura su cui si basa.' : '') }));
  }

  if (scheda.adattamento && regole[scheda.adattamento]) {
    corpo.append(h('div', { className: 'adattamento' },
      h('b', { textContent: scheda.adattamento === 'elite' ? 'Versione d\'élite: applica alla scheda del manuale' : 'Versione debole: applica alla scheda del manuale' }),
      h('ul', {}, ...regole[scheda.adattamento].map((r) => h('li', { textContent: r }))),
      h('div', { className: 'fonte', textContent: regole.fonteAdattamenti ?? '' })));
  }

  const aspetto = voci.find((v) => v.aspetto)?.aspetto;
  if (aspetto) corpo.append(h('div', { className: 'aspetto' }, h('b', { textContent: '👁 Da narrare quando lo vedono' }), h('p', { textContent: aspetto })));
  corpo.append(ricordareConoscenze(scheda, voci, livello, regole));
  if (scheda.testo) corpo.append(h('h3', { className: 'titoletto', textContent: "Nell'avventura" }), schedaAvventura(scheda),
    h('h3', { className: 'titoletto', textContent: 'Nel manuale' }));

  for (const v of voci) {
    corpo.append(h('div', { className: 'scheda-manuale' },
      h('div', { className: 'testata' }, h('b', { textContent: v.nome.toUpperCase() }), h('span', { textContent: v.grado })),
      rigaTratti(v.tratti),
      h('div', { className: 'corpo' }, ...righeStat(v.voci)),
      h('div', { className: 'fonte', textContent: v.fonte })));
  }
  if (mostraInPagina(corpo, `${scheda.nome} — ${grado}`)) return;
  const dlg = $('dlgMostro');
  if (!dlg.open) dlg.showModal();
  corpo.scrollTop = 0;
}

function ricordareConoscenze(scheda, voci, livello, regole) {
  const testoTratti = [scheda.nome.toUpperCase(), ...voci.flatMap((v) => v.tratti ?? [])].join(' | ');
  const rarita = Object.entries(regole.rarita ?? {}).find(([k]) => new RegExp(`\\b${k}\\b`).test(testoTratti));
  const base = regole.cdPerLivello?.[String(livello)];
  const box = h('div', { className: 'ricordare' }, h('b', { textContent: 'Ricordare Conoscenze' }));
  if (base == null) return box;
  const cd = base + (rarita?.[1] ?? 0);
  const abilita = [...new Set(Object.entries(regole.abilita ?? {})
    .filter(([k]) => new RegExp(`(^|[ |])${k}($|[ |])`).test(testoTratti))
    .flatMap(([, v]) => v.split(', ')))];
  box.append(
    h('div', {}, h('span', { className: 'cd', textContent: `CD ${cd}` }),
      ` livello ${livello}${rarita ? ` (${rarita[0].toLowerCase()} +${rarita[1]})` : ''}`
      + (abilita.length ? ` · ${abilita.join(', ')}` : '') + ' · oppure una Sapienza adatta'),
  );
  // Cosa dire ai giocatori, preso dalla scheda (Manuale di gioco pag. 507)
  const scheda0 = voci[0];
  const info = infoRicordare(scheda0), note = info.filter((i) => i.tipo === 'nota'), menoNote = info.filter((i) => i.tipo === 'meno nota');
  const consiglio = h('div', { className: 'cosa-dire' });
  const elenco = (titolo, righe) => [h('div', { className: 'titoletto-dire', textContent: titolo }),
    h('ul', {}, ...righe.map((t) => h('li', { textContent: t })))];
  const mostraConsiglio = (g) => {
    consiglio.replaceChildren();
    if (g == null) return;
    consiglio.append(h('b', { textContent: '🗣 Cosa dire ai giocatori' }));
    if (g === 3) consiglio.append(h('p', { textContent: 'Una caratteristica nota e una meno conosciuta (scegline una per elenco).' }),
      ...elenco('Più note', note.map((i) => i.testo)), ...elenco('Meno conosciute', menoNote.map((i) => i.testo)));
    else if (g === 2) consiglio.append(h('p', { textContent: 'Una caratteristica nota: scegline una.' }), ...elenco('Più note', note.map((i) => i.testo)));
    else if (g === 1) consiglio.append(h('p', { textContent: 'Non ricorda nulla di utile: non dire niente sul mostro.' }));
    else consiglio.append(h('p', { textContent: 'Digli una cosa sbagliata, come se fosse vera. Per esempio:' }),
      h('ul', {}, ...falsitaRicordare(scheda0).map((t) => h('li', { textContent: t }))));
  };
  box.append(...rigaTiro(cd, regole.esiti, () => 'Non ricorda nulla di utile (nessuna informazione).', mostraConsiglio), consiglio);
  if (regole.identificare) box.append(h('p', { className: 'nota', textContent: regole.identificare }));
  if (regole.fonteRicordare) box.append(h('div', { className: 'fonte', textContent: regole.fonteRicordare }));
  return box;
}

function intestazioneAvventura(s, codice) {
  return h('div', { className: 'titolo-avventura' },
    h('span', { textContent: codice ? `${codice}. ${s.titolo}` : s.titolo }),
    s.minaccia ? h('span', { className: 'minaccia', textContent: `Minaccia ${s.minaccia}` }) : null,
    s.pagina ? h('span', { className: 'pagina', textContent: `pag. ${s.pagina}` }) : null);
}

function pannelloLivello(p) {
  const s = app.descrizioni.intro;
  p.append(h('div', { className: 'sezione' }, intestazioneAvventura(s), testoAvventura(s, 'intro')));
}

function pannelloAree(p) {
  const sm = statoMappa();
  const rivelate = new Set(sm.rivelate);
  const note = conteggiMappa(app.stato, app.def.id);
  const gruppi = [
    ['Luoghi', app.def.aree.filter((a) => a.tipo === 'luogo')],
    // Stanze ed esterni in un'unica lista in ordine (A1, A2, A3 … A17, A18 …).
    ['Aree', app.def.aree.filter((a) => a.tipo !== 'segreto' && a.tipo !== 'luogo')],
    ['Porte segrete', app.def.aree.filter((a) => a.tipo === 'segreto')],
  ];
  for (const [titolo, aree] of gruppi) {
    if (!aree.length) continue;
    const sez = h('div', { className: 'sezione' }, h('h3', { textContent: titolo }));
    for (const a of [...aree].sort((x, y) => naturale(x.id, y.id))) {
      const riga = h('div', { className: 'area' + (rivelate.has(a.id) ? ' rivelata' : ''), title: 'Clic: rivela/nascondi' });
      const n = note[a.id] ?? 0;
      const diario = h('button', {
        className: 'bottone-note' + (n ? ' con-note' : ''),
        textContent: n ? `✒️ ${n}` : '✒️',
        title: n ? `Diario: ${n} not${n === 1 ? 'a' : 'e'}` : 'Scrivi nel diario',
        onclick: (e) => { e.stopPropagation(); apriNote(a.id); },
      });
      const centra = h('button', { textContent: '⌖', title: 'Centra la TV su questa area',
        onclick: (e) => { e.stopPropagation(); centraTV(posizioneEtichetta(a)); } });
      const leggi = descrizioneArea(a) ? h('button', { textContent: '📖', title: 'Leggi la descrizione',
        onclick: (e) => { e.stopPropagation(); apriNote(a.id); } }) : null;
      const nome = nomeMaster(a);
      riga.append(...[h('span', { className: 'punto' }), h('span', { className: 'nome', textContent: nome, title: nome }), ...segniArea(a.id).map(pulsanteSegno), leggi, diario, centra].filter(Boolean));
      riga.onclick = () => alterna(a);
      sez.append(riga);
    }
    p.append(sez);
  }
  p.append(h('p', { className: 'nota',
    textContent: `Rivelate: ${sm.rivelate.length} su ${app.def.aree.length}. Tratti di pennello: ${sm.tratti.length}.` }));
}

function apriNote(areaId) {
  app.areaNote = areaId;
  app.notaInModifica = null;
  aggiornaPannello();
  ridisegna();
}

function mostraCartiglio(areaId) {
  app.cartiglio = areaId;
  inviaScena(true);
  ridisegna();
  aggiornaPannello();
}

function selettoreAutore(valore, onchange) {
  const sel = h('select');
  const nomi = [...app.stato.autori];
  if (valore && !nomi.includes(valore)) nomi.push(valore);
  for (const nome of nomi) sel.append(h('option', { value: nome, textContent: nome, selected: nome === valore }));
  sel.append(h('option', { value: '__nuovo', textContent: 'Nuovo nome…' }));
  sel.onchange = () => {
    if (sel.value === '__nuovo') {
      const nome = prompt('Nome del personaggio o del giocatore:')?.trim();
      if (nome) { ricordaAutore(app.stato, nome); app.salvataggio.segnaModifica(); }
      const scelto = nome || valore;
      sel.replaceWith(selettoreAutore(scelto, onchange));
      onchange(scelto);
      return;
    }
    onchange(sel.value);
  };
  return sel;
}

function diarioCambiato() {
  app.salvataggio.segnaModifica();
  ridisegna();
  inviaScena();
  aggiornaPannello();
}

function pannelloNote(p, a) {
  const rivelata = statoMappa().rivelate.includes(a.id);
  const note = noteArea(app.stato, app.def.id, a.id);
  const sez = h('div', { className: 'sezione diario' });
  sez.append(h('button', { className: 'indietro', textContent: '← Aree', onclick: () => { app.areaNote = null; app.notaInModifica = null; aggiornaPannello(); ridisegna(); } }));
  const quest = segniArea(a.id);
  if (quest.length) sez.append(h('div', { className: 'quest-stanza' }, ...quest.map((s) => h('div', {}, pulsanteSegno(s),
    h('span', {}, h('b', { textContent: s.quest.titolo }), ` ${s.testo ?? ''}`)))));
  const desc = descrizioneArea(a);
  if (desc) {
    const codice = app.descrizioni.stanze[a.id] ? a.id : Object.keys(app.descrizioni.stanze).find((k) => app.descrizioni.stanze[k] === desc);
    sez.append(h('details', { className: 'descrizione', open: !app.descrizioneChiusa,
      ontoggle: (e) => { app.descrizioneChiusa = !e.target.open; } },
      h('summary', {}, intestazioneAvventura(desc, codice)), testoAvventura(desc, codice)));
    sez.append(tesoroStanza(desc, codice) ?? '');
  }
  sez.append(h('h3', { textContent: `Diario · ${nomeArea(a)}` }));

  // Mostra sulla TV
  const sullaTV = app.cartiglio === a.id;
  const tv = h('button', {
    className: 'mostra-tv' + (sullaTV ? ' attivo' : ''),
    textContent: sullaTV ? 'Nascondi dalla TV' : 'Mostra sulla TV',
    disabled: !note.length || (!rivelata && !sullaTV),
    onclick: () => mostraCartiglio(sullaTV ? null : a.id),
  });
  sez.append(tv);
  if (!rivelata) sez.append(h('p', { className: 'nota', textContent: 'Area ancora buia: le sue note non compaiono sulla TV finché non la riveli.' }));

  // Elenco delle note
  if (!note.length) sez.append(h('p', { className: 'nota', textContent: 'Nessuna nota per quest\'area.' }));
  for (const n of note) {
    if (app.notaInModifica === n.id) { sez.append(moduloNota(a, n)); continue; }
    sez.append(h('div', { className: 'voce-diario' },
      h('div', { className: 'intestazione' },
        h('span', { className: 'data', textContent: dataLeggibile(n.data) }),
        h('span', { className: 'autore', textContent: n.autore }),
        h('button', { textContent: '✎', title: 'Modifica', onclick: () => { app.notaInModifica = n.id; aggiornaPannello(); } }),
        h('button', { textContent: '🗑', title: 'Elimina', onclick: () => {
          if (!confirm('Eliminare questa nota dal diario?')) return;
          eliminaNota(app.stato, n.id);
          diarioCambiato();
        } }),
      ),
      h('div', { className: 'testo', textContent: n.testo }),
    ));
  }
  if (!app.notaInModifica) sez.append(moduloNota(a, null));
  sez.append(noteGM(a));
  p.append(sez);
}

// Note private del GM sull'area: non vanno nel diario né sulla TV. stato.noteGM["<mappa>/<area>"] = testo.
function noteGM(a) {
  const chiave = `${app.def.id}/${a.id}`;
  const testo = h('textarea', { rows: 6, className: 'note-gm', placeholder: 'Appunti solo per te: cosa preparare, cosa è successo, cosa ricordare…',
    value: app.stato.noteGM?.[chiave] ?? '' });
  testo.oninput = () => {
    app.stato.noteGM ??= {};
    if (testo.value.trim()) app.stato.noteGM[chiave] = testo.value; else delete app.stato.noteGM[chiave];
    app.salvataggio.segnaModifica();
  };
  testo.onblur = () => { if (aggiornaPannello.rimandato) setTimeout(aggiornaPannello); };
  return h('div', { className: 'modulo-nota note-gm-box' }, h('h3', { textContent: '🔒 Note del GM' }), testo);
}

// Modulo per scrivere una nuova nota (nota = null) o modificarne una esistente.
function moduloNota(a, nota) {
  const b = nota ? { testo: nota.testo, autore: nota.autore, data: nota.data } : app.bozzaNota;
  if (!b.data) b.data = oggi();
  const testo = h('textarea', { rows: 4, placeholder: 'Cosa hanno scoperto o vissuto qui i personaggi?', value: b.testo });
  testo.oninput = () => { b.testo = testo.value; };
  const data = h('input', { type: 'date', value: b.data });
  data.onchange = () => { b.data = data.value || oggi(); };
  const fine = () => { if (aggiornaPannello.rimandato) setTimeout(aggiornaPannello); };
  testo.onblur = fine; data.onblur = fine;
  const conferma = h('button', { className: 'primario', textContent: nota ? 'Salva nota' : 'Aggiungi al diario' });
  conferma.onclick = () => {
    if (!b.testo.trim()) { avviso('Scrivi prima il testo della nota', true); testo.focus(); return; }
    if (nota) {
      Object.assign(nota, { testo: b.testo.trim(), autore: b.autore, data: b.data || oggi() });
      app.notaInModifica = null;
    } else {
      aggiungiNota(app.stato, { mappa: app.def.id, area: a.id, ...b });
      app.bozzaNota = { testo: '', autore: b.autore, data: '' };
    }
    document.activeElement?.blur();
    diarioCambiato();
  };
  const modulo = h('div', { className: 'modulo-nota' },
    h('h3', { textContent: nota ? 'Modifica nota' : 'Nuova nota' }),
    testo,
    h('div', { className: 'riga' },
      selettoreAutore(b.autore, (v) => { b.autore = v; }),
      data,
    ),
    h('div', { className: 'riga' }, conferma,
      nota ? h('button', { textContent: 'Annulla', onclick: () => { app.notaInModifica = null; aggiornaPannello(); } }) : null),
  );
  return modulo;
}

function pannelloDiario(p) {
  const note = [...assicuraDiario(app.stato)].sort(piuRecentiPrima);
  const sez = h('div', { className: 'sezione diario' }, h('h3', { textContent: 'Diario di viaggio' }));
  if (!note.length) {
    sez.append(h('p', { className: 'nota', textContent: 'Il diario è vuoto. Apri un\'area (pulsante ✒️ nella scheda Aree) per scrivere la prima nota.' }));
  }
  const nomiMappe = Object.fromEntries(app.avventura.mappe.map((m) => [m.id, m.nome]));
  let giorno = null;
  for (const n of note) {
    if (n.data !== giorno) { giorno = n.data; sez.append(h('div', { className: 'giorno', textContent: dataLeggibile(n.data) })); }
    const voce = h('div', { className: 'voce-diario cliccabile', title: 'Apri quest\'area' },
      h('div', { className: 'intestazione' },
        h('span', { className: 'luogo', textContent: n.area }),
        h('span', { className: 'autore', textContent: n.autore }),
      ),
      h('div', { className: 'testo', textContent: n.testo }),
      n.mappa !== app.def.id ? h('div', { className: 'nota', textContent: nomiMappe[n.mappa] ?? n.mappa }) : null,
    );
    voce.onclick = async () => {
      if (n.mappa !== app.def.id) {
        if (!trovaMappa(app.indice, app.avventura.id, n.mappa)) { avviso('Mappa non trovata', true); return; }
        await apriMappa(n.mappa);
      }
      const a = app.def.aree.find((x) => x.id === n.area);
      if (a) { apriNote(a.id); centraVistaMaster(posizioneEtichetta(a)); }
    };
    sez.append(voce);
  }
  p.append(sez);
}

// Porta l'area al centro della vista del master (non della TV).
function centraVistaMaster([x, y]) {
  const r = tela.getBoundingClientRect();
  app.vista.ox = r.width / 2 - x * app.vista.s;
  app.vista.oy = r.height / 2 - y * app.vista.s;
  ridisegna();
}

// ---------------------------------------------------------------- interazione col mouse

let trascina = null;      // { tipo, ... }
let clicInAttesa = null;  // timer del clic singolo (per distinguerlo dal doppio clic)

tela.addEventListener('contextmenu', (e) => e.preventDefault());

tela.addEventListener('pointerdown', (e) => {
  if (!app.def) return;
  tela.setPointerCapture(e.pointerId);
  const p = aMappa(e);
  const base = { x: e.clientX, y: e.clientY, ox: app.vista.ox, oy: app.vista.oy, mosso: false };
  if (e.button === 1 || e.button === 2) { trascina = { tipo: 'pan', ...base }; return; }
  if (e.button === 0 && (e.altKey || app.pingArmato)) { e.preventDefault(); ping(p); trascina = null; return; }

  if (app.modo === 'modifica') {
    if (app.editor.premi(p, e)) { trascina = { tipo: 'editor', ...base }; return; }
    trascina = { tipo: 'pan', ...base };
    return;
  }
  if (app.modo === 'porte') {
    chiudiMenuPorta();
    const sotto = trovaPorta(app.stato, app.def.id, p);
    if (sotto && e.shiftKey) { togliPorta(app.stato, app.def.id, sotto.porta.id); statoCambiato({ nebbia: false }); avviso('Porta tolta'); return; }
    // Su un capo: trascinalo per allungarla o girarla. Sulla porta: trascinala per spostarla, clic per il menu.
    if (sotto?.estremo) { trascina = { tipo: 'capoPorta', porta: sotto.porta, quale: sotto.estremo, ...base }; return; }
    if (sotto) { trascina = { tipo: 'porta', porta: sotto.porta, da: p, a0: sotto.porta.a, b0: sotto.porta.b, ...base }; return; }
    // Altrove: trascina da un capo all'altro della porta disegnata sulla mappa
    trascina = { tipo: 'nuovaPorta', da: p, ...base };
    return;
  }
  if (app.modo.startsWith('pennello')) {
    nuovoTratto(statoMappa(), app.modo === 'pennello-r' ? 'r' : 'c', app.raggio, arrotonda(p));
    trascina = { tipo: 'pennello', ...base };
    statoCambiato();
    return;
  }
  if (puntoInPoligono(p, poligonoTV()) && !collegamentoSotto(p)) {
    const v = statoMappa().vista;
    trascina = { tipo: 'tv', ...base, dx: p[0] - v.cx, dy: p[1] - v.cy };
    return;
  }
  trascina = { tipo: 'clic', ...base };
});

const arrotonda = ([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100];

tela.addEventListener('pointermove', (e) => {
  if (!app.def) return;
  const p = aMappa(e);
  cursore = p;
  if (!trascina) {
    if (app.modo.startsWith('pennello')) ridisegna();
    if (app.modo === 'modifica') app.editor.passa(p);
    aggiornaCursore(p);
    return;
  }
  const dx = e.clientX - trascina.x, dy = e.clientY - trascina.y;
  if (Math.hypot(dx, dy) > 4) trascina.mosso = true;
  switch (trascina.tipo) {
    case 'nuovaPorta':
      app.portaInCorso = trascina.mosso ? { a: aggancia(trascina.da), b: aggancia(p), aperta: false } : null;
      ridisegna();
      break;
    case 'capoPorta':
      if (trascina.mosso) { spostaEstremo(trascina.porta, trascina.quale, p); statoCambiato({ nebbia: false, salva: false }); }
      break;
    case 'clic':
      if (trascina.mosso) trascina.tipo = 'pan';
      else break;
      // fallthrough
    case 'pan':
      app.vista.ox = trascina.ox + dx;
      app.vista.oy = trascina.oy + dy;
      ridisegna();
      break;
    case 'tv': {
      const v = statoMappa().vista;
      v.cx = Math.round((p[0] - trascina.dx) * 4) / 4;
      v.cy = Math.round((p[1] - trascina.dy) * 4) / 4;
      statoCambiato({ nebbia: false, salva: false });
      break;
    }
    case 'pennello': {
      const t = statoMappa().tratti.at(-1);
      const ultimo = t.p.at(-1);
      if (Math.hypot(p[0] - ultimo[0], p[1] - ultimo[1]) > app.raggio * 0.25) {
        t.p.push(arrotonda(p));
        statoCambiato({ salva: false });
      } else ridisegna();
      break;
    }
    case 'editor':
      app.editor.trascina(p, e);
      break;
    case 'porta':
      if (trascina.mosso) {
        Object.assign(trascina.porta, { a: trascina.a0, b: trascina.b0 });
        spostaPorta(trascina.porta, [p[0] - trascina.da[0], p[1] - trascina.da[1]]);
        statoCambiato({ nebbia: false, salva: false });
      }
      break;
  }
});

tela.addEventListener('pointerup', (e) => {
  if (!trascina) return;
  const t = trascina;
  trascina = null;
  const p = aMappa(e);
  if (t.tipo === 'tv' && t.mosso) app.salvataggio.segnaModifica();
  if (t.tipo === 'pennello') app.salvataggio.segnaModifica();
  if (t.tipo === 'editor') app.editor.rilascia(p, e);
  if (t.tipo === 'nuovaPorta') {
    app.portaInCorso = null;
    if (t.mosso && nuovaPorta(app.stato, app.def.id, t.da, p)) { statoCambiato({ nebbia: false }); avviso('Porta segnata'); }
    else { ridisegna(); if (!t.mosso) avviso('Per segnare una porta trascina da un capo all\'altro della porta sulla mappa'); }
  }
  if (t.tipo === 'capoPorta' && t.mosso) app.salvataggio.segnaModifica();
  if (t.tipo === 'porta') { if (t.mosso) app.salvataggio.segnaModifica(); else apriMenuPorta(t.porta, e.clientX, e.clientY); }
  if (t.tipo === 'clic' || (t.tipo === 'tv' && !t.mosso)) clic(p);
});

tela.addEventListener('pointerleave', () => { cursore = null; ridisegna(); });

function clic(p) {
  const s = segnoSotto(p);
  if (s) { apriQuest(s.quest.id); return; }
  const c = collegamentoSotto(p);
  if (c) { vaiACollegamento(c); return; }
  const a = areaSotto(p);
  if (!a) return;
  clearTimeout(clicInAttesa);
  clicInAttesa = setTimeout(() => { clicInAttesa = null; alterna(a); }, 260);
}

tela.addEventListener('dblclick', (e) => {
  if (!app.def) return;
  const p = aMappa(e);
  if (app.modo === 'modifica') { app.editor.doppioClic(p, e); return; }
  if (app.modo !== 'rivela') return;
  clearTimeout(clicInAttesa); clicInAttesa = null;
  if (segnoSotto(p) || collegamentoSotto(p)) return;
  const a = areaSotto(p);
  centraTV(a ? posizioneEtichetta(a) : p);
});

tela.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = tela.getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  const f = Math.exp(-e.deltaY * 0.0015);
  const s = Math.min(200, Math.max(3, app.vista.s * f));
  const k = s / app.vista.s;
  app.vista.ox = mx - (mx - app.vista.ox) * k;
  app.vista.oy = my - (my - app.vista.oy) * k;
  app.vista.s = s;
  ridisegna();
}, { passive: false });

function aggiornaCursore(p) {
  let c = 'default';
  if (app.modo === 'porte') { const s = trovaPorta(app.stato, app.def.id, p); c = s?.estremo ? 'grab' : s ? 'pointer' : 'crosshair'; }
  else if (app.modo.startsWith('pennello')) c = 'crosshair';
  else if (app.modo === 'modifica') c = app.editor.cursore(p);
  else if (collegamentoSotto(p) || areaSotto(p)) c = 'pointer';
  if (app.modo === 'rivela' && puntoInPoligono(p, poligonoTV()) && !collegamentoSotto(p)) c = 'move';
  const segno = app.modo === 'rivela' ? segnoSotto(p) : null;
  if (segno) c = 'pointer';
  tela.title = segno ? titoloSegno(segno) : '';
  tela.style.cursor = c;
}

const AIUTI = {
  rivela: 'Clic su un\'area: rivela/nascondi · Doppio clic: centra la TV · Trascina il riquadro TV per spostarlo · Frecce: sposta la TV · + / −: zoom TV (0 = scala reale) · Rotella: zoom mappa · Tasto destro: sposta la mappa',
  'pennello-r': 'Trascina per rivelare a mano · Rotella: zoom · Tasto destro: sposta la mappa',
  'pennello-c': 'Trascina per ricoprire col buio · Rotella: zoom · Tasto destro: sposta la mappa',
  porte: 'Trascina da un capo all\'altro della porta: la segni · Clic su una porta: menu (apri/chiudi, togli) · Trascina la porta: spostala · Trascina un pallino: allungala o girala · Tasto destro: sposta la mappa',
  modifica: 'Clic: seleziona area · Trascina i vertici · Doppio clic su un lato: nuovo vertice · Maiusc+clic su un vertice: eliminalo · Alt+trascina: sposta l\'area · Trascina il ✚: sposta l\'etichetta',
};

// Menu di una porta segnata: compare dove si è cliccato.
function apriMenuPorta(porta, x, y) {
  chiudiMenuPorta();
  const fatto = (azione) => () => { azione(); chiudiMenuPorta(); statoCambiato({ nebbia: false }); };
  const menu = h('div', { id: 'menuPorta' },
    h('button', { textContent: porta.aperta ? '🚪 Chiudi' : '🚪 Apri', onclick: fatto(() => { porta.aperta = !porta.aperta; }) }),
    h('button', { textContent: '🗑 Togli', onclick: fatto(() => togliPorta(app.stato, app.def.id, porta.id)) }));
  menu.style.left = `${x + 8}px`;
  menu.style.top = `${y + 8}px`;
  document.body.append(menu);
}
function chiudiMenuPorta() { document.getElementById('menuPorta')?.remove(); }
addEventListener('pointerdown', (e) => { if (!e.target.closest?.('#menuPorta, #tela')) chiudiMenuPorta(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') chiudiMenuPorta(); });

function impostaModo(m) {
  chiudiMenuPorta();
  if (app.modo === 'modifica' && m !== 'modifica') app.editor.esci();
  app.modo = m;
  for (const b of document.querySelectorAll('#strumenti [data-modo]')) b.classList.toggle('attivo', b.dataset.modo === m);
  $('aiuto').textContent = AIUTI[m];
  aggiornaPannello();
  ridisegna();
}

// ---------------------------------------------------------------- tastiera

addEventListener('keydown', (e) => {
  if ($('dlgSessione').open && !e.target.closest?.('select') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault();
    giraSessione(e.key === 'ArrowLeft' ? -1 : 1);
    return;
  }
  // Con una finestra aperta i tasti non devono muovere la TV né avviare il tempo, anche se il focus è altrove.
  if (document.querySelector('dialog[open]') || e.target.closest?.('input, select, textarea, dialog')) return;
  if (app.modo === 'modifica' && app.editor.tasto(e)) { e.preventDefault(); return; }
  if (e.key === '+' || e.key === '=') { impostaZoom(app.calibrazione.correzione * 1.1); return; }
  if (e.key === '-' || e.key === '_') { impostaZoom(app.calibrazione.correzione / 1.1); return; }
  if (e.key === '0') { impostaZoom(1); return; }
  if ((e.key === 'p' || e.key === 'P') && app.def && app.modo !== 'modifica') { armaPing(!app.pingArmato); return; }
  if (e.key === 'Escape' && app.pingArmato) { armaPing(false); return; }
  if (e.key === ' ' && app.stato && app.modo !== 'modifica') { e.preventDefault(); avviaTempo(!orologio.via); return; }
  const modi = { 1: 'rivela', 2: 'pennello-r', 3: 'pennello-c', 4: 'modifica', 5: 'porte' };
  if (modi[e.key]) { impostaModo(modi[e.key]); return; }
  const frecce = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (frecce[e.key] && app.def && app.modo !== 'modifica') {
    e.preventDefault();
    const v = statoMappa().vista;
    // Le frecce seguono l'orientamento della TV (come la vedono i giocatori).
    const [dx, dy] = ruota(frecce[e.key], -v.rot);
    const passo = e.shiftKey ? 5 : 1;
    v.cx += Math.round(dx) * passo; v.cy += Math.round(dy) * passo;
    statoCambiato({ nebbia: false });
  }
});

// ---------------------------------------------------------------- orologio di gioco (orologio.js)

const orologio = { via: false, ultimo: 0, ultimoSalvataggio: 0, inviatoTV: null, chiestoAvvio: false };
const tempo = () => assicuraTempo(app.stato);

function aggiornaOrologio() {
  if (!app.stato || !app.salvataggio) return;
  const t = tempo();
  const m = momento(t);
  const f = fasciaDi(m.minutiGiorno);
  $('orologio').hidden = false;
  $('comandiTempo').hidden = false;
  $('tempoVia').textContent = orologio.via ? '⏸' : '▶';
  $('tempoVia').classList.toggle('attivo', orologio.via);
  $('tempoTesto').textContent = `${f.icona} ${testoData(m)} · ${testoOra(m)} · ${f.nome} · Giorno ${m.giornoCampagna}`;
  if (document.activeElement !== $('tempoCursore')) $('tempoCursore').value = m.minutiGiorno;
  $('tempoVelocita').value = String(t.velocita);
  inviaTempo();
  controllaNegozio();
  controllaQuest();
  if (!orologio.chiestoAvvio) chiediAvvioTempo();
}

// A ogni avvio dell'app, la prima volta che compare l'orologio: chiede se far scorrere il tempo.
function chiediAvvioTempo() {
  orologio.chiestoAvvio = true;
  if (orologio.via) return;
  const t = tempo();
  const m = momento(t);
  $('avvioTempoTesto').textContent = `Nel gioco è ${testoData(m)}, ore ${testoOra(m)}. `
    + `Il tempo scorre a ${t.velocita}′ di gioco per ogni minuto reale; si ferma con ▶ o con la barra spaziatrice.`;
  $('avvioTempoSi').onclick = () => { $('dlgAvvioTempo').close(); avviaTempo(true); };
  $('avvioTempoNo').onclick = () => $('dlgAvvioTempo').close();
  if (!$('dlgAvvioTempo').open) $('dlgAvvioTempo').showModal();
}

// Alla TV va solo ciò che cambia quello che vede (fascia, data, buio), non ogni minuto.
function inviaTempo() {
  const d = datiTV(tempo());
  const chiave = JSON.stringify(d);
  if (chiave === orologio.inviatoTV) return;
  orologio.inviatoTV = chiave;
  canale.postMessage({ tipo: 'tempo', tempo: d });
}

function tempoCambiato({ salva = true } = {}) {
  if (salva) { app.salvataggio.segnaModifica(); orologio.ultimoSalvataggio = Date.now(); }
  aggiornaOrologio();
}

function impostaMinuti(minuti) {
  tempo().minuti = Math.max(0, minuti);
  orologio.ultimo = performance.now();
  tempoCambiato();
}

function avviaTempo(via) {
  orologio.via = via;
  orologio.ultimo = performance.now();
  tempoCambiato();
}

// Un tic al secondo: il tempo avanza secondo la velocità; a fine fascia si ferma e chiede.
function ticOrologio() {
  if (!orologio.via || !app.stato) return;
  const ora = performance.now();
  const t = tempo();
  const passati = ((ora - orologio.ultimo) / 60000) * t.velocita;
  orologio.ultimo = ora;
  const { fine } = limitiFascia(t.minuti);
  if (t.minuti + passati >= fine - 1) {
    t.minuti = fine - 1;
    orologio.via = false;
    tempoCambiato();
    chiediFascia();
    return;
  }
  t.minuti += passati;
  tempoCambiato({ salva: Date.now() - orologio.ultimoSalvataggio > 10000 });
}
setInterval(ticOrologio, 1000);

function chiediFascia() {
  const t = tempo();
  const { inizio, fine } = limitiFascia(t.minuti);
  const attuale = fasciaDi(momento(t).minutiGiorno);
  const prossima = fasciaSuccessiva(attuale);
  $('fasciaTitolo').textContent = `${prossima.icona} Sta per arrivare: ${prossima.nome}`;
  $('fasciaTesto').textContent = `${attuale.nome} è finita (sono le ${testoOra(momento(t))}). `
    + `Il tempo è fermo: passi a ${prossima.nome.toLowerCase()} o ricominci il conteggio di ${attuale.nome.toLowerCase()}?`;
  $('fasciaPassa').textContent = `${prossima.icona} Passa a: ${prossima.nome}`;
  $('fasciaRicomincia').textContent = `↺ Ricomincia: ${attuale.nome}`;
  $('fasciaPassa').onclick = () => { $('dlgFascia').close(); t.minuti = fine; avviaTempo(true); };
  $('fasciaRicomincia').onclick = () => { $('dlgFascia').close(); t.minuti = inizio; avviaTempo(true); };
  $('fasciaFermo').onclick = () => $('dlgFascia').close();
  if (!$('dlgFascia').open) $('dlgFascia').showModal();
}

$('tempoVia').onclick = () => avviaTempo(!orologio.via);
for (const v of VELOCITA) $('tempoVelocita').append(h('option', { value: String(v), textContent: `${v}′ al minuto` }));
$('tempoVelocita').onchange = (e) => { tempo().velocita = Number(e.target.value); tempoCambiato(); };
$('tempoCursore').oninput = (e) => {
  const t = tempo();
  impostaMinuti(Math.floor(t.minuti / 1440) * 1440 + Number(e.target.value));
};
$('tempoCursore').onchange = () => $('tempoCursore').blur();
for (const b of document.querySelectorAll('[data-salto]')) {
  b.onclick = () => {
    const t = tempo();
    const s = b.dataset.salto;
    if (s === 'riposo') impostaMinuti(t.minuti + 8 * 60);
    else if (s === 'giorno') impostaMinuti((Math.floor(t.minuti / 1440) + 1) * 1440 + 5 * 60);
    else impostaMinuti(t.minuti + Number(s));
  };
}

// Opzioni nel menu: data d'inizio della campagna e TV.
function compilaOpzioniTempo() {
  if (!app.stato) return;
  const t = tempo();
  const [a, m, g] = t.dataIniziale.split('-').map(Number);
  const mese = $('tempoMeseIniz');
  if (!mese.options.length) MESI.forEach((n, i) => mese.append(h('option', { value: String(i + 1), textContent: n })));
  $('tempoGiornoIniz').value = g; mese.value = String(m); $('tempoAnnoIniz').value = a;
  $('tempoTV').checked = t.mostraSuTV;
  $('limiteOrdini').value = assicuraNegozio(app.stato).limiteOrdini;
}
function cambiaDataIniziale() {
  const g = Number($('tempoGiornoIniz').value), m = Number($('tempoMeseIniz').value), a = Number($('tempoAnnoIniz').value);
  const prova = new Date(Date.UTC(2000, m - 1, g));
  prova.setUTCFullYear(a - 2700);
  if (!g || !a || prova.getUTCMonth() !== m - 1) { avviso('Data non valida', true); compilaOpzioniTempo(); return; }
  tempo().dataIniziale = `${String(a).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(g).padStart(2, '0')}`;
  tempoCambiato();
}
for (const id of ['tempoGiornoIniz', 'tempoMeseIniz', 'tempoAnnoIniz']) $(id).onchange = cambiaDataIniziale;
$('tempoTV').onchange = (e) => { tempo().mostraSuTV = e.target.checked; tempoCambiato(); };

// ---------------------------------------------------------------- mappe

function popolaSelettore() {
  const sel = $('selMappa');
  sel.replaceChildren();
  for (const avv of app.indice.avventure) {
    const g = document.createElement('optgroup');
    g.label = avv.nome;
    for (const m of avv.mappe) {
      const o = document.createElement('option');
      o.value = `${avv.id}/${m.id}`;
      o.textContent = m.nome;
      g.append(o);
    }
    sel.append(g);
  }
}

const chiaveBozza = (avv, mappa) => `mapfinder:bozza-aree:${avv}/${mappa}`;

async function apriMappa(mappaId, { segna = true } = {}) {
  const voce = trovaMappa(app.indice, app.avventura.id, mappaId);
  if (!voce) { avviso(`Mappa "${mappaId}" non trovata`, true); return; }
  let def;
  const bozza = localStorage.getItem(chiaveBozza(app.avventura.id, mappaId));
  if (bozza) {
    def = JSON.parse(bozza);
    avviso('Uso le modifiche alle aree non ancora salvate', false, 6000);
  } else {
    def = await caricaDefinizione(voce.cartella);
  }
  const descrizioni = await caricaDescrizioni(voce.cartella);
  const cartellaAvventura = voce.cartella.replace(/[^/]+\/?$/, '');
  if (app.mostriDa !== cartellaAvventura) {
    app.mostri = await caricaMostri(cartellaAvventura);
    app.oggetti = await caricaOggetti(cartellaAvventura);
    app.negozi = await caricaNegozi(cartellaAvventura);
    app.sessione = await caricaSessione(cartellaAvventura);
    $('apriSessione').hidden = !app.sessione;
    app.mostriDa = cartellaAvventura;
  }
  let immagine;
  try {
    immagine = await caricaImmagineMappa(voce.cartella, def);
  } catch (e) {
    avviso(`${voce.nome}: ${e.message}`, true, 10000);
    return;
  }
  if (app.def && app.def.id !== def.id) app.mappaPrecedente = app.def.id;
  if (app.def?.id !== def.id) { app.cartiglio = null; app.areaNote = null; app.notaInModifica = null; }
  app.mappa = voce;
  app.def = def;
  app.descrizioni = descrizioni;
  if (app.scheda === 'livello' && !descrizioni?.intro) app.scheda = 'aree';
  assicuraDiario(app.stato);
  app.immagine = immagine;
  app.nebbia = creaTelaNebbia(def);
  app.editor.apri(def, !!bozza);
  const cambiata = app.stato.mappaAttiva !== mappaId;
  app.stato.mappaAttiva = mappaId;
  assicuraMappa(app.stato, def);
  calcolaNebbia(app.nebbia, def, statoMappa());
  $('selMappa').value = `${app.avventura.id}/${mappaId}`;
  adattaVista();
  ridisegna();
  inviaScena(true);
  aggiornaPannello();
  aggiornaPulsantiMappe();
  aggiornaOrologio();
  if (cambiata && segna) app.salvataggio.segnaModifica();
}

// Pulsanti in alto a destra per le mappe "rapide" (es. la città): il secondo clic torna indietro.
function popolaPulsantiMappe() {
  const box = $('pulsantiMappe');
  box.replaceChildren();
  for (const m of app.avventura?.mappe ?? []) {
    if (!m.pulsante) continue;
    const b = document.createElement('button');
    b.textContent = m.pulsante;
    b.dataset.mappa = m.id;
    b.className = 'interruttore';
    b.title = `Mostra la mappa: ${m.nome} (di nuovo per tornare indietro)`;
    b.onclick = () => {
      if (app.def?.id === m.id) {
        const indietro = app.mappaPrecedente && app.mappaPrecedente !== m.id ? app.mappaPrecedente : app.avventura.mappe.find((x) => !x.pulsante)?.id;
        if (indietro) apriMappa(indietro);
      } else apriMappa(m.id);
    };
    box.append(b);
  }
  aggiornaPulsantiMappe();
}

function aggiornaPulsantiMappe() {
  for (const b of $('pulsantiMappe').children) b.classList.toggle('attivo', b.dataset.mappa === app.def?.id);
  aggiornaPulsanteNegozio();
  aggiornaPergamene();
}

function vaiACollegamento(c) {
  if (!c.mappa) { avviso(`${c.etichetta}: mappa non ancora disponibile`); return; }
  apriMappa(c.mappa);
}

$('selMappa').addEventListener('change', async (e) => {
  const [avvId, mappaId] = e.target.value.split('/');
  if (avvId !== app.avventura.id) {
    if (app.salvataggio.sporco) await app.salvataggio.salvaOra();
    await caricaAvventura(avvId, mappaId);
  } else {
    apriMappa(mappaId);
  }
});

// ---------------------------------------------------------------- salvataggio: interfaccia

function formattaTempo(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function aggiornaSalvataggio() {
  const sv = app.salvataggio;
  if (!sv) return;
  const testo = $('testoSalvataggio');
  const barra = $('barraTimer').firstElementChild;
  const mancano = sv.secondiMancanti();
  let t, classe = '', frazione = 0;
  if (sv.inCorso) {
    t = '⏳ Salvataggio…';
  } else if (sv.errore) {
    t = `⚠ ${sv.errore}${mancano != null ? ` · riprovo tra ${formattaTempo(mancano)}` : ''}`;
    classe = 'errore';
  } else if (sv.sporco && mancano != null) {
    t = `Salvataggio automatico tra ${formattaTempo(mancano)}`;
    frazione = mancano / CONFIG.intervalloSalvataggioSec;
  } else if (sv.ultimoSalvataggio) {
    t = `✓ Salvato alle ${sv.ultimoSalvataggio.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
    classe = 'ok';
  } else {
    t = '✓ Nessuna modifica da salvare';
    classe = 'ok';
  }
  testo.textContent = t;
  testo.className = classe;
  barra.style.width = `${Math.round(frazione * 100)}%`;
  $('salvaOra').disabled = sv.inCorso;
}

$('salvaOra').onclick = async () => {
  if (await app.salvataggio.salvaOra()) {
    avviso('Partita salvata nella cartella');
    app.backup?.controlla();
  }
  else if (app.salvataggio.errore) avviso(app.salvataggio.errore, true);
};

addEventListener('beforeunload', (e) => {
  if (app.salvataggio?.sporco || app.editor?.modificato) { e.preventDefault(); e.returnValue = ''; }
});

// ---------------------------------------------------------------- caricamento avventura e stato

async function caricaAvventura(avvId, mappaId) {
  app.avventura = app.indice.avventure.find((a) => a.id === avvId) ?? app.indice.avventure[0];
  localStorage.setItem('mapfinder:avventura', app.avventura.id);
  app.salvataggio && clearInterval(app.salvataggio.timer);
  app.salvataggio = new Salvataggio({
    avventura: app.avventura.id, leggiDati: () => app.stato, aggiornaInterfaccia: aggiornaSalvataggio,
  });

  const locale = leggiLocale(app.avventura.id);
  let remoto = null;
  try {
    remoto = await app.salvataggio.leggiFile();
    if (remoto && !valida(remoto)) remoto = null;
  } catch (e) {
    avviso(`Non riesco a leggere il salvataggio (${e.message}): uso la copia nel browser`, true, 8000);
  }
  // Vince la copia più recente: il file nella cartella o la riserva nel browser.
  const dalBrowser = locale && valida(locale.dati) && locale.dati.avventura === app.avventura.id ? locale.dati : null;
  if (dalBrowser && (!remoto || (dalBrowser.aggiornato ?? '') > (remoto.aggiornato ?? ''))) {
    app.stato = dalBrowser;
    app.salvataggio.sporco = true;
    avviso('Ripreso lo stato più recente salvato nel browser: verrà scritto nella cartella', false, 7000);
  } else if (remoto) {
    app.stato = remoto;
    scriviLocale(app.avventura.id, remoto, false);
  } else {
    app.stato = statoVuoto(app.avventura.id);
  }
  popolaPulsantiMappe();
  const primo = app.avventura.mappe[0].id;
  const scelta = mappaId ?? (trovaMappa(app.indice, app.avventura.id, app.stato.mappaAttiva) ? app.stato.mappaAttiva : primo);
  await apriMappa(scelta, { segna: !!mappaId });
  // Se la mappa salvata non si è aperta (es. immagine mancante), apri la prima.
  if (!app.def) await apriMappa(app.avventura.mappe.find((m) => !m.pulsante)?.id ?? primo, { segna: false });
  aggiornaSalvataggio();
  apriSessioneAllAvvio();
}

// ---------------------------------------------------------------- diario del master (sessione.js)

// Una volta per avvio, dopo la domanda sul tempo.
let sessioneMostrata = false;
function apriSessioneAllAvvio() {
  if (sessioneMostrata || !app.sessione) return;
  sessioneMostrata = true;
  if ($('dlgAvvioTempo').open) $('dlgAvvioTempo').addEventListener('close', apriSessione, { once: true });
  else apriSessione();
}

function apriSessione() {
  if (!app.sessione) return;
  disegnaSessione();
  if (!$('dlgSessione').open) $('dlgSessione').showModal();
  mostraAvvisiQuest();
}

function apriQuest(id) {
  const i = app.sessione.pagine.findIndex((p) => p.quest === id);
  if (i < 0) return;
  vaiPaginaSessione(i);
  apriSessione();
}

// ---- calendario delle quest (quest.js): inneschi, arrivi e avvisi a schermo

const quandoGioco = (minuti) => { const m = momento({ ...tempo(), minuti }); return `Giorno ${m.giornoCampagna}, ore ${testoOra(m)}`; };

function controllaQuest() {
  const quest = app.sessione?.quest;
  if (!quest || !app.stato) return;
  assicuraSessione(app.stato, app.sessione);
  const { innescati, cambiato } = aggiornaCalendario(app.stato, quest, tempo().minuti);
  for (const e of innescati) if (!e.promemoria) avviso(`❗ Innescata la quest "${e.titolo}": arriva ${quandoGioco(e.alle)}`, false, 9000);
  if (cambiato) {
    app.salvataggio.segnaModifica();
    if ($('dlgSessione').open) ridisegnaSessioneFerma();
  }
  aggiornaAvvisiQuest();
}

function questCambiata() {
  app.salvataggio.segnaModifica();
  controllaQuest();
  if ($('dlgSessione').open) ridisegnaSessioneFerma();
  ridisegna();
  aggiornaPannello();
}

function ridisegnaSessioneFerma() {
  const alto = $('sesPagina').scrollTop;
  // Se il master sta scrivendo gli appunti, il cursore resta dov'era.
  const a = document.activeElement, cursore = a?.id === 'appuntiQuest' ? [a.selectionStart, a.selectionEnd] : null;
  disegnaSessione();
  if (cursore) { $('appuntiQuest')?.focus(); $('appuntiQuest')?.setSelectionRange(...cursore); }
  $('sesPagina').scrollTop = alto;
}

let avvisiQuestVisti = '';
function aggiornaAvvisiQuest() {
  const box = $('avvisiQuest');
  const lista = daMostrare(app.stato, app.sessione.quest);
  const nuove = app.sessione.quest.filter((q) => fase(app.stato, q) === 'arrivata').length;
  $('apriSessione').textContent = nuove ? `📓 Diario del master · ❗ ${nuove}` : '📓 Diario del master';
  const chiave = lista.map((e) => e.chiave).join();
  if (chiave === avvisiQuestVisti) { mostraAvvisiQuest(); return; }
  avvisiQuestVisti = chiave;
  box.replaceChildren(...lista.map((e) => h('div', { className: 'avviso-quest' },
    h('h4', { textContent: e.promemoria ? `🔔 ${e.titolo}` : `❗ Nuova quest: ${e.titolo}` }),
    e.promemoria ? h('div', { className: 'nota', textContent: `Quest ${e.quest.titolo}` }) : null,
    h('p', { textContent: e.testo }),
    h('div', { className: 'azioni' },
      h('button', { className: 'primario', textContent: 'Apri la quest', onclick: () => { chiudiAvviso(app.stato, e.chiave); questCambiata(); apriQuest(e.quest.id); } }),
      e.promemoria ? null : h('button', { textContent: 'Affidata', title: 'I giocatori hanno accettato: segna la quest come affidata', onclick: () => { impostaQuest(app.stato, e.quest.id, 'affidata'); questCambiata(); } }),
      h('button', { textContent: 'Ricordamelo domani', title: 'Ricompare tra 24 ore di gioco', onclick: () => { rinvia(app.stato, e.chiave, tempo().minuti); questCambiata(); } }),
      h('button', { textContent: 'Chiudi ✕', title: e.promemoria ? 'Letto' : 'La quest resta tra quelle da affidare, nel diario', onclick: () => { chiudiAvviso(app.stato, e.chiave); questCambiata(); } })))));
  mostraAvvisiQuest();
}

// Con una finestra aperta l'avviso non sarebbe cliccabile: aspetta che si chiuda.
function mostraAvvisiQuest() {
  const box = $('avvisiQuest');
  const si = box.childElementCount > 0 && !document.querySelector('dialog[open]');
  if (si !== box.matches(':popover-open')) box.togglePopover(si);
}
document.addEventListener('close', (e) => { if (e.target.matches?.('dialog')) mostraAvvisiQuest(); }, true);

function vaiPaginaSessione(n) {
  const s = assicuraSessione(app.stato, app.sessione);
  const nuova = Math.max(0, Math.min(app.sessione.pagine.length - 1, n));
  if (nuova === s.pagina) return;
  s.pagina = nuova;
  app.salvataggio.segnaModifica();
  disegnaSessione();
  $('sesPagina').scrollTop = 0;
}

const livelliAperti = new Set();
function disegnaSessione() {
  const d = app.sessione;
  const s = assicuraSessione(app.stato, d);
  const pagina = d.pagine[s.pagina];
  const testo = (t) => grassetti(t).map(([x, forte]) => (forte ? h('b', { textContent: x }) : x));
  const conta = (i) => { const c = conteggio(app.stato, d, i); return c.totale ? `${c.fatte}/${c.totale}` : ''; };
  $('sesTitolo').textContent = d.titolo;
  // Indice: una riga per gruppo di pagine (senza gruppo = la sessione); le quest hanno un pallino col loro stato.
  const indice = $('sesIndice');
  const conte = {};
  const pulsante = (p, i) => h('button', { className: i === s.pagina ? 'attivo' : '', onclick: () => vaiPaginaSessione(i) },
    p.quest ? h('span', { className: `pallino-quest ${statoQuest(app.stato, p.quest)}`, title: STATI_QUEST.find((x) => x.id === statoQuest(app.stato, p.quest)).nome }) : null,
    p.titolo, ' ', (conte[i] = h('span', { className: 'conta', textContent: conta(i) })));
  const gruppi = [...new Set(d.pagine.map((p) => p.gruppo ?? ''))];
  // Le quest possono essere decine: in riga solo quelle attive o appena arrivate, le altre dalla tendina.
  const questDi = (p) => d.quest?.find((q) => q.id === p.quest);
  const inIndice = (p, i) => !questDi(p) || i === s.pagina || ['attiva', 'arrivata'].includes(fase(app.stato, questDi(p)));
  const scegliQuest = (g) => {
    const pagine = d.pagine.map((p, i) => ({ p, i, q: questDi(p) })).filter((x) => x.q && x.p.gruppo === g);
    const livelli = [...new Set(pagine.map((x) => x.q.livello ?? 0))];
    const sel = h('select', { title: 'Tutte le quest, per livello', onchange: () => vaiPaginaSessione(Number(sel.value)) },
      h('option', { value: '', textContent: 'Vai a una quest…' }),
      ...livelli.map((l) => {
        const gr = h('optgroup', {}, ...pagine.filter((x) => (x.q.livello ?? 0) === l).map((x) => h('option', { value: x.i, textContent: x.q.titolo })));
        gr.label = l ? `Livello ${l}` : 'Altre';
        return gr;
      }));
    sel.setAttribute('aria-label', 'Vai a una quest');
    return sel;
  };
  indice.replaceChildren(...gruppi.map((g) => h('div', { className: 'gruppo-pagine' },
    gruppi.length > 1 ? h('span', { className: 'nota', textContent: g || 'Sessione' }) : null,
    ...d.pagine.map((p, i) => [p, i]).filter(([p, i]) => (p.gruppo ?? '') === g && inIndice(p, i)).map(([p, i]) => pulsante(p, i)),
    g && d.quest ? scegliQuest(g) : null)));
  const scegliStato = (id, titolo) => {
    const sel = h('select', { className: `stato-quest ${statoQuest(app.stato, id)}`, title: `Stato della quest: ${titolo}` },
      ...STATI_QUEST.map((x) => h('option', { value: x.id, textContent: x.nome })));
    sel.setAttribute('aria-label', `Stato della quest ${titolo}`);
    sel.value = statoQuest(app.stato, id);
    sel.onchange = () => {
      impostaQuest(app.stato, id, sel.value);
      questCambiata();
    };
    return sel;
  };
  const TIPI = { trama: 'Trama', manuale: 'Manuale', inventata: 'Inventata' };
  const schedaQuest = (q) => h('div', { className: `riga-quest ${statoQuest(app.stato, q.id)}` },
    h('div', {},
      h('button', { className: 'link', textContent: q.titolo, onclick: () => vaiPaginaSessione(d.pagine.findIndex((p) => p.quest === q.id)) }),
      q.tipo ? h('span', { className: `tipo-quest ${q.tipo}`, textContent: TIPI[q.tipo] ?? q.tipo }) : null,
      h('div', {}, q.quando),
      fase(app.stato, q) === 'prevista' ? h('div', { className: 'in-arrivo', textContent: `⏳ In calendario: ${quandoGioco(app.stato.calendarioQuest[q.id].alle)}` })
        : fase(app.stato, q) === 'futura' && q.innesco ? h('div', { className: 'in-arrivo', textContent: `Si attiva: ${q.innesco}` }) : null,
      q.legame || q.fonte ? h('div', { className: 'nota', textContent: [q.legame && `Background: ${q.legame}`, q.fonte && `Manuale, ${q.fonte}`].filter(Boolean).join(' · ') }) : null,
      appuntiQuest(app.stato, q).trim() ? h('div', { className: 'appunti-breve', textContent: `✎ ${appuntiQuest(app.stato, q).trim()}` }) : null),
    scegliStato(q.id, q.titolo));
  const FASI = [['attiva', '▶ Attive'], ['arrivata', '❗ Arrivate, da affidare'], ['prevista', '⏳ In calendario'], ['futura', '○ Non ancora innescate'], ['conclusa', '✓ Concluse']];
  const elencoQuest = () => FASI.flatMap(([f, titolo]) => {
    const lista = (d.quest ?? []).filter((q) => fase(app.stato, q) === f);
    if (!lista.length) return [];
    // Le quest lontane stanno chiuse, un livello alla volta.
    const livelli = [...new Set(lista.map((q) => q.livello ?? 0))];
    const righe = f === 'futura' && livelli.length > 1
      ? livelli.map((l) => {
        const sue = lista.filter((q) => (q.livello ?? 0) === l);
        const chiave = `${l}`;
        const det = h('details', { className: 'quest-livello', open: livelliAperti.has(chiave) },
          h('summary', { textContent: `${l ? `Livello ${l}` : 'Altre'} (${sue.length})` }), ...sue.map(schedaQuest));
        det.ontoggle = () => (det.open ? livelliAperti.add(chiave) : livelliAperti.delete(chiave));
        return det;
      }) : lista.map(schedaQuest);
    return [h('h4', { textContent: `${titolo} (${lista.length})` }), ...righe];
  });
  const segniVoce = (v) => (d.quest ? [...segni(app.stato, d.quest, { voce: v.id }), ...(pagina.gruppo ? [] : segniArea(v.id, 'livello1'))] : []);
  const voce = (v) => {
    const casella = h('input', { type: 'checkbox', checked: !!s.fatte[v.id] });
    const riga = h('li', { className: s.fatte[v.id] ? 'fatta' : '' }, h('label', {}, casella, h('span', {}, ...testo(v.testo)), ...segniVoce(v).map(pulsanteSegno)));
    casella.onchange = () => {
      spunta(app.stato, d, v.id, casella.checked);
      app.salvataggio.segnaModifica();
      setTimeout(controllaQuest);
      riga.className = casella.checked ? 'fatta' : '';
      for (const [i, span] of Object.entries(conte)) span.textContent = conta(Number(i));
    };
    return riga;
  };
  const boxAppunti = (q) => {
    const campo = h('textarea', { id: 'appuntiQuest', rows: 4, value: appuntiQuest(app.stato, q),
      placeholder: 'Cosa hanno fatto i giocatori, chi è vivo, chi è morto, cosa hai in mente per dopo…',
      oninput: () => { scriviAppunti(app.stato, q.id, campo.value); app.salvataggio.segnaModifica(); } });
    return h('div', { className: 'appunti-quest' },
      h('label', { htmlFor: 'appuntiQuest', textContent: '✎ Com\'è andata nella tua partita' }), campo);
  };
  $('sesPagina').replaceChildren(...[
    h('div', { className: 'testa-pagina' }, h('h3', { textContent: pagina.titolo }), pagina.quest ? scegliStato(pagina.quest, pagina.titolo) : null),
    pagina.intro ? h('p', {}, ...testo(pagina.intro)) : null,
    questDi(pagina) ? boxAppunti(questDi(pagina)) : null,
    ...pagina.blocchi.flatMap((b) => [
      b.titolo ? h('h4', { textContent: b.titolo }) : null,
      b.testo ? h('p', {}, ...testo(b.testo)) : null,
      b.leggere ? h('blockquote', { className: 'da-leggere', textContent: b.leggere.replaceAll('*', '') }) : null,
      b.punti ? h('ul', { className: 'punti' }, ...b.punti.map((t) => h('li', {}, ...testo(t)))) : null,
      b.elencoQuest ? h('div', {}, ...elencoQuest()) : null,
      b.voci ? h(b.numerato ? 'ol' : 'ul', {}, ...b.voci.map(voce)) : null,
    ]),
    d.fonte && s.pagina === d.pagine.findLastIndex((p) => !p.gruppo) ? h('p', { className: 'nota', textContent: `Fonti: ${d.fonte}` }) : null,
  ].filter(Boolean));
  $('sesNumero').textContent = `Pagina ${s.pagina + 1} di ${d.pagine.length}`;
  $('sesPrec').disabled = s.pagina === 0;
  $('sesSucc').disabled = s.pagina === d.pagine.length - 1;
}

const giraSessione = (passo) => vaiPaginaSessione(app.stato.sessione.pagina + passo);
$('apriSessione').onclick = apriSessione;
$('sesPrec').onclick = () => giraSessione(-1);
$('sesSucc').onclick = () => giraSessione(1);
$('sesChiudi').onclick = () => $('dlgSessione').close();

// ---------------------------------------------------------------- barra e finestre di dialogo

for (const b of document.querySelectorAll('#strumenti [data-modo]')) b.onclick = () => impostaModo(b.dataset.modo);
$('raggio').oninput = (e) => {
  app.raggio = Number(e.target.value);
  $('raggioVal').textContent = String(app.raggio).replace('.', ',');
  ridisegna();
};
$('ruotaSx').onclick = () => ruotaTV(-90);
$('ruotaDx').onclick = () => ruotaTV(90);
$('panoramica').onclick = () => {
  app.panoramica = !app.panoramica;
  $('panoramica').classList.toggle('attivo', app.panoramica);
  ridisegna(); inviaScena();
};
$('apriGiocatori').onclick = () => {
  const f = window.open('giocatori.html', 'mapfinder-giocatori', 'popup,width=1366,height=768');
  if (!f) avviso('Il browser ha bloccato la finestra: consenti i popup per questo sito', true);
  else avviso('Trascina la nuova finestra sulla TV e premi F11 per lo schermo intero', false, 7000);
};

// Immagine per i giocatori (mappa esplorata + diario)
let immagineCreata = null; // { blob, url, nome }
$('creaImmagine').onclick = () => {
  if (!app.def) return;
  if (app.modo === 'modifica') { avviso('Esci prima dalla modifica delle aree', true); return; }
  const tela = creaImmagineGiocatori({
    def: app.def, immagine: app.immagine, nebbia: app.nebbia, statoMappa: statoMappa(), stato: app.stato,
    titolo: `Diario di viaggio – ${app.mappa.nome}`,
    sottotitolo: `${app.avventura.nome} · ${dataLeggibile(oggi())}`,
  });
  tela.toBlob((blob) => {
    if (!blob) { avviso('Non sono riuscito a creare l\'immagine', true); return; }
    if (immagineCreata) URL.revokeObjectURL(immagineCreata.url);
    immagineCreata = { blob, url: URL.createObjectURL(blob), nome: `diario-${app.avventura.id}-${app.def.id}-${oggi()}.png` };
    const img = document.createElement('img');
    img.src = immagineCreata.url;
    img.alt = 'Anteprima dell\'immagine per i giocatori';
    $('anteprimaImmagine').replaceChildren(img);
    $('copiaImmagine').hidden = !(navigator.clipboard && window.ClipboardItem);
    $('dlgImmagine').showModal();
  }, 'image/png');
};
$('scaricaImmagine').onclick = () => {
  if (!immagineCreata) return;
  const a = document.createElement('a');
  a.href = immagineCreata.url; a.download = immagineCreata.nome; a.click();
};
$('copiaImmagine').onclick = async () => {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': immagineCreata.blob })]);
    avviso('Immagine copiata: incollala dove vuoi (es. WhatsApp Web)');
  } catch (e) {
    avviso(`Copia non riuscita: ${e.message}`, true);
  }
};

$('apriMenu').onclick = () => { compilaOpzioniTempo(); $('dlgMenu').showModal(); };
$('mnuCalibrazione').onclick = () => { $('dlgMenu').close(); apriCalibrazione(); };

// ---- personaggi del gruppo (gruppo.js)

function apriGruppo() {
  if (!app.stato) { avviso("Apri prima una mappa dell'avventura", true); return; }
  $('dlgMenu').close();
  disegnaGruppo();
  $('nuovoPersonaggio').value = '';
  $('dlgGruppo').showModal();
  $('nuovoPersonaggio').focus();
}

function gruppoCambiato() {
  diarioCambiato();
  disegnaGruppo();
}

function disegnaGruppo() {
  const lista = $('listaGruppo');
  lista.replaceChildren();
  const nomi = personaggi(app.stato);
  if (!nomi.length) lista.append(h('p', { className: 'nota', textContent: 'Nessun personaggio: aggiungili qui sotto.' }));
  for (const nome of nomi) {
    const u = usiPersonaggio(app.stato, nome);
    const usi = [u.note && `${u.note} ${u.note === 1 ? 'nota' : 'note'}`, u.oggetti && `${u.oggetti} ${u.oggetti === 1 ? 'oggetto' : 'oggetti'}`]
      .filter(Boolean).join(' · ');
    const campo = h('input', { type: 'text', value: nome, maxLength: 40, title: 'Scrivi il nuovo nome e premi Invio' });
    const rinomina = () => {
      const errore = rinominaPersonaggio(app.stato, nome, campo.value);
      if (errore) { avviso(errore, true); campo.value = nome; return; }
      if (campo.value.trim() !== nome) gruppoCambiato();
    };
    campo.onchange = rinomina;
    campo.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); campo.blur(); } };
    const togli = h('button', { className: 'pericolo', textContent: '✕', title: 'Togli dal gruppo' });
    togli.onclick = () => {
      const resta = usi ? `
${nome} resta nelle note e negli oggetti che ha già (${usi}).` : '';
      if (!confirm(`Togliere ${nome} dal gruppo?${resta}`)) return;
      togliPersonaggio(app.stato, nome);
      gruppoCambiato();
    };
    lista.append(h('div', { className: 'personaggio' }, campo, h('span', { className: 'usi', textContent: usi }), togli));
  }
}

function nuovoPersonaggio() {
  const errore = aggiungiPersonaggio(app.stato, $('nuovoPersonaggio').value);
  if (errore) { avviso(errore, true); return; }
  $('nuovoPersonaggio').value = '';
  gruppoCambiato();
  $('nuovoPersonaggio').focus();
}

$('mnuGruppo').onclick = apriGruppo;
$('aggiungiPersonaggio').onclick = nuovoPersonaggio;
$('nuovoPersonaggio').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); nuovoPersonaggio(); } };
async function cambiaCartella() {
  $('dlgMenu').close();
  if (app.salvataggio?.sporco && !(await app.salvataggio.salvaOra())) {
    if (!confirm('La partita non è stata salvata. Cambiare cartella lo stesso?')) return;
  }
  try { await scegliCartella(); } catch { return; }
  location.reload();
}
$('mnuCartella').onclick = cambiaCartella;
$('cambiaCartella').onclick = cambiaCartella;

// Nome della cartella dati in uso, accanto al menu delle mappe.
function mostraCartella() {
  const nome = cartellaAperta()?.name;
  const b = $('cambiaCartella');
  b.textContent = nome ? `📁 ${nome}` : '📁 Cartella…';
  b.title = nome ? `Cartella dati in uso: "${nome}". Clic per sceglierne un'altra` : 'Scegli la cartella dati';
}
$('mnuEsporta').onclick = () => {
  const blob = new Blob([JSON.stringify(app.stato, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mapfinder-${app.avventura.id}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('mnuImporta').onclick = () => $('fileImporta').click();
$('fileImporta').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const dati = JSON.parse(await f.text());
    if (!valida(dati)) throw new Error('file non valido');
    if (dati.avventura !== app.avventura.id) throw new Error(`il file è dell'avventura "${dati.avventura}"`);
    if (!confirm('Sostituire lo stato attuale con quello del file?')) return;
    app.stato = dati;
    $('dlgMenu').close();
    await apriMappa(trovaMappa(app.indice, app.avventura.id, dati.mappaAttiva) ? dati.mappaAttiva : app.avventura.mappe[0].id, { segna: false });
    app.salvataggio.segnaModifica();
    avviso('Stato importato');
  } catch (err) {
    avviso(`Importazione non riuscita: ${err.message}`, true);
  }
};
$('mnuReset').onclick = () => {
  if (!confirm(`Riportare "${app.mappa.nome}" allo stato iniziale? Tutte le aree esplorate torneranno buie.`)) return;
  app.stato.mappe[app.def.id] = statoInizialeMappa(app.def);
  for (const porta of assicuraPorte(app.stato, app.def.id)) porta.aperta = false;   // le porte restano segnate, ma chiuse
  $('dlgMenu').close();
  statoCambiato();
  inviaScena(true);
  avviso('Mappa riportata allo stato iniziale');
};

// Calibrazione
function apriCalibrazione() {
  const c = app.calibrazione;
  $('calPollici').value = c.pollici;
  const sch = app.giocatori?.schermo;
  $('calLarghezza').value = sch?.larghezza ?? c.larghezza;
  $('calAltezza').value = sch?.altezza ?? c.altezza;
  $('calLarghezza').disabled = $('calAltezza').disabled = !!sch;
  $('calRilevata').textContent = sch
    ? `Risoluzione rilevata automaticamente dalla finestra giocatori: ${sch.larghezza} × ${sch.altezza}.`
    : 'Apri la finestra giocatori sulla TV: la risoluzione verrà rilevata da sola.';
  $('calCorrezione').value = c.correzione;
  $('calMostra').checked = app.mostraCalibrazione;
  aggiornaInfoCalibrazione();
  $('dlgCalibrazione').showModal();
}
function aggiornaInfoCalibrazione() {
  const c = app.calibrazione;
  $('calCorrezioneVal').textContent = `${(c.correzione * 100).toFixed(1).replace('.', ',')}%`;
  const ppq = ppqTV();
  const [w, h] = dimensioniTV();
  $('calInfo').textContent = `${ppq.toFixed(1).replace('.', ',')} pixel per quadretto · la TV mostra circa ${w.toFixed(1).replace('.', ',')} × ${h.toFixed(1).replace('.', ',')} quadretti.`;
}
function calibrazioneCambiata() {
  const c = app.calibrazione;
  c.pollici = Number($('calPollici').value) || c.pollici;
  if (!app.giocatori?.schermo) {
    c.larghezza = Number($('calLarghezza').value) || c.larghezza;
    c.altezza = Number($('calAltezza').value) || c.altezza;
  }
  c.correzione = limitaZoom(Number($('calCorrezione').value) || 1);
  salvaCalibrazione();
}
function salvaCalibrazione() {
  scriviCalibrazione(app.calibrazione);
  aggiornaInfoCalibrazione();
  aggiornaZoom();
  ridisegna(); inviaScena(true);
}
// Zoom della TV: moltiplica la scala reale (100% = 1 quadretto per pollice).
function impostaZoom(z) {
  app.calibrazione.correzione = limitaZoom(z);
  $('calCorrezione').value = app.calibrazione.correzione;
  salvaCalibrazione();
}
function aggiornaZoom() {
  $('zoomVal').textContent = `${Math.round(app.calibrazione.correzione * 100)}%`;
}
$('zoomMeno').onclick = () => impostaZoom(app.calibrazione.correzione / 1.1);
$('zoomPiu').onclick = () => impostaZoom(app.calibrazione.correzione * 1.1);
$('zoomVal').onclick = () => impostaZoom(1);
aggiornaZoom();
for (const id of ['calPollici', 'calLarghezza', 'calAltezza', 'calCorrezione']) $(id).oninput = calibrazioneCambiata;
$('calMeno').onclick = () => impostaZoom(app.calibrazione.correzione - 0.005);
$('calPiu').onclick = () => impostaZoom(app.calibrazione.correzione + 0.005);
$('calMostra').onchange = (e) => { app.mostraCalibrazione = e.target.checked; inviaScena(true); };
$('dlgCalibrazione').addEventListener('close', () => {
  if (app.mostraCalibrazione) { app.mostraCalibrazione = false; inviaScena(true); }
});

// ---------------------------------------------------------------- backup

let erroreBackupMostrato = null;
function aggiornaBackup() {
  const b = app.backup;
  if (!b) return;
  const quando = b.ultimo ? new Date(b.ultimo).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'mai';
  $('testoSalvataggio').title = `Ultimo backup: ${quando} · ${b.nomeDestinazione}`;
  if (b.errore && b.errore !== erroreBackupMostrato) { avviso(b.errore, true, 9000); }
  erroreBackupMostrato = b.errore;
  if ($('dlgBackup').open) {
    $('bkDove').textContent = b.nomeDestinazione;
    $('bkStato').textContent = b.inCorso ? '⏳ Backup in corso…' : b.errore ? `⚠ ${b.errore}` : `Ultimo backup: ${quando}`;
    $('bkOra').disabled = b.inCorso;
    $('bkInterna').hidden = !b.destinazioneEsterna;
  }
}

async function apriBackup() {
  const i = leggiImpostazioni();
  $('bkIntervallo').value = String(i.intervalloMin);
  $('bkTieni').value = String(i.tieni);
  $('dlgBackup').showModal();
  aggiornaBackup();
  const lista = await app.backup.elenco();
  $('bkElenco').replaceChildren(...(lista.length ? lista : ['(nessuno)']).map((n) => {
    const li = document.createElement('li'); li.textContent = n; return li;
  }));
}

$('mnuBackup').onclick = () => { $('dlgMenu').close(); apriBackup(); };
$('bkIntervallo').onchange = (e) => scriviImpostazioni({ ...leggiImpostazioni(), intervalloMin: Number(e.target.value) });
$('bkTieni').onchange = (e) => scriviImpostazioni({ ...leggiImpostazioni(), tieni: Number(e.target.value) });
$('bkScegli').onclick = async () => {
  try {
    const h = await scegliCartellaBackup();
    if (await h.isSameEntry(cartellaAperta())) {
      await ricordaCartellaBackup(null);
      avviso('Scegli una cartella diversa dalla cartella MapFinder', true);
      return;
    }
    app.backup.destinazioneEsterna = h;
    app.backup.errore = null;
    apriBackup();
  } catch (e) { if (e.name !== 'AbortError') avviso(e.message, true); }
};
$('bkInterna').onclick = async () => {
  await ricordaCartellaBackup(null);
  app.backup.destinazioneEsterna = null;
  app.backup.errore = null;
  apriBackup();
};
$('bkOra').onclick = async () => {
  if (app.salvataggio?.sporco) await app.salvataggio.salvaOra();
  if (app.backup.destinazioneEsterna) await permesso(app.backup.destinazioneEsterna, true).catch(() => {});
  if (await app.backup.esegui()) { avviso('Backup fatto'); apriBackup(); }
};

// ---------------------------------------------------------------- nuova mappa

const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'mappa';

let nuovaImmagine = null; // { file, larghezza, altezza }

function apriNuovaMappa() {
  const sel = $('nmAvventura');
  sel.replaceChildren();
  for (const a of app.indice.avventure) sel.append(new Option(a.nome, a.id, false, a.id === app.avventura?.id));
  sel.append(new Option('➕ Nuova avventura…', '__nuova'));
  if (!app.indice.avventure.length) sel.value = '__nuova';
  $('nmCampoNuovaAvv').hidden = sel.value !== '__nuova';
  for (const id of ['nmNome', 'nmNomeAvv', 'nmColonne', 'nmFile']) $(id).value = '';
  $('nmVisibile').checked = false; $('nmPulsante').checked = false;
  $('nmInfo').textContent = '';
  nuovaImmagine = null;
  $('dlgNuovaMappa').showModal();
}

function aggiornaInfoNuovaMappa() {
  const c = Number($('nmColonne').value);
  if (!nuovaImmagine) { $('nmInfo').textContent = ''; return; }
  const { larghezza, altezza } = nuovaImmagine;
  $('nmInfo').textContent = c > 0
    ? `Immagine ${larghezza}×${altezza} px → ${c} × ${Math.round(altezza / (larghezza / c) * 10) / 10} quadretti (${Math.round(larghezza / c)} px per quadretto).`
    : `Immagine ${larghezza}×${altezza} px.`;
}

$('nmAvventura').onchange = (e) => { $('nmCampoNuovaAvv').hidden = e.target.value !== '__nuova'; };
$('nmColonne').oninput = aggiornaInfoNuovaMappa;
$('nmFile').onchange = async (e) => {
  const f = e.target.files[0];
  nuovaImmagine = null;
  if (!f) { aggiornaInfoNuovaMappa(); return; }
  try {
    const bmp = await createImageBitmap(f);
    nuovaImmagine = { file: f, larghezza: bmp.width, altezza: bmp.height };
    bmp.close();
    if (!$('nmColonne').value) $('nmColonne').value = Math.round(nuovaImmagine.larghezza / 50);
    if (!$('nmNome').value) $('nmNome').value = f.name.replace(/\.[^.]+$/, '');
  } catch {
    avviso('Questo file non sembra un\'immagine', true);
  }
  aggiornaInfoNuovaMappa();
};

$('nmCrea').onclick = async () => {
  const nome = $('nmNome').value.trim();
  const colonne = Number($('nmColonne').value);
  if (!nuovaImmagine) { avviso('Scegli l\'immagine della mappa', true); return; }
  if (!nome) { avviso('Scrivi il nome della mappa', true); return; }
  if (!(colonne > 0)) { avviso('Indica la larghezza in quadretti', true); return; }
  let avv;
  if ($('nmAvventura').value === '__nuova') {
    const nomeAvv = $('nmNomeAvv').value.trim();
    if (!nomeAvv) { avviso('Scrivi il nome della nuova avventura', true); return; }
    let id = slug(nomeAvv);
    while (app.indice.avventure.some((a) => a.id === id)) id += '-2';
    avv = { id, nome: nomeAvv, mappe: [] };
  } else {
    avv = app.indice.avventure.find((a) => a.id === $('nmAvventura').value);
  }
  let id = slug(nome);
  while (avv.mappe.some((m) => m.id === id)) id += '-2';
  const cartella = `avventure/${avv.id}/${id}/`;
  const ext = (nuovaImmagine.file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'png').toLowerCase();
  const { larghezza, altezza } = nuovaImmagine;
  const righe = Math.round(altezza / (larghezza / colonne) * 1000) / 1000;
  const def = {
    id, nome, immagine: `mappa.${ext}`,
    griglia: { colonne, righe },
    rotazioneIniziale: 0,
    vistaIniziale: [colonne / 2, Math.round(righe / 2 * 100) / 100],
    aree: [{
      id: 'TUTTA', nome: 'Tutta la mappa', tipo: 'esterno', livello: 0,
      visibileAllInizio: $('nmVisibile').checked, poligono: [[0, 0], [colonne, 0], [colonne, righe], [0, righe]],
    }],
    collegamenti: [],
  };
  const voce = { id, nome, cartella };
  if ($('nmPulsante').checked) voce.pulsante = `📍 ${nome}`;
  try {
    $('nmCrea').disabled = true;
    await scriviFile(cartella + def.immagine, nuovaImmagine.file);
    await scriviJSON(cartella + 'aree.json', def);
    avv.mappe.push(voce);
    if (!app.indice.avventure.includes(avv)) app.indice.avventure.push(avv);
    await scriviJSON('indice.json', app.indice);
  } catch (e) {
    avviso(`Non sono riuscito a creare la mappa: ${e.message}`, true, 10000);
    return;
  } finally {
    $('nmCrea').disabled = false;
  }
  $('dlgNuovaMappa').close();
  $('benvenutoVuoto').hidden = true;
  popolaSelettore();
  if (app.avventura?.id === avv.id && app.stato) {
    app.avventura = avv;
    popolaPulsantiMappe();
    await apriMappa(id);
  } else {
    if (app.salvataggio?.sporco) await app.salvataggio.salvaOra();
    await caricaAvventura(avv.id, id);
  }
  avviso('Mappa creata. Ora disegna le aree con "Modifica aree" (tasto 4) e premi "Salva aree".', false, 10000);
};

$('mnuNuovaMappa').onclick = () => { $('dlgMenu').close(); apriNuovaMappa(); };
$('primaMappa').onclick = () => apriNuovaMappa();

// ---------------------------------------------------------------- avvio

app.editor = new Editor({
  avviso,
  ridisegna,
  statoMappa,
  rinominaNelDiario: (vecchio, nuovo) => {
    rinominaAreaNelDiario(app.stato, app.def.id, vecchio, nuovo);
    if (app.cartiglio === vecchio) app.cartiglio = nuovo;
  },
  areeCambiate: () => {
    calcolaNebbia(app.nebbia, app.def, statoMappa());
    ridisegna();
    inviaScena();
  },
  salvaBozza: (def) => localStorage.setItem(chiaveBozza(app.avventura.id, def.id), JSON.stringify(def)),
  eliminaBozza: (def) => localStorage.removeItem(chiaveBozza(app.avventura.id, def.id)),
  cartella: () => app.mappa.cartella,
  ricarica: () => apriMappa(app.def.id, { segna: false }),
  aggiornaPannello: () => aggiornaPannello(),
});

// Schermata iniziale: serve la cartella MapFinder sul PC.
async function chiediCartella() {
  const scherma = $('benvenuto');
  const msg = $('benvenutoMsg');
  const bott = $('benvenutoBottoni');
  bott.replaceChildren();
  if (!supportata()) {
    msg.textContent = 'Questo browser non può aprire cartelle del PC. Usa Google Chrome o Microsoft Edge su computer.';
    scherma.hidden = false;
    return new Promise(() => {});
  }
  const ricordata = await cartellaRicordata();
  // Cartella spostata, rinominata o cancellata dopo l'ultima volta: va scelta di nuovo.
  const sparita = `La cartella "${ricordata?.name}" non si trova più: forse l'hai spostata, rinominata o cancellata. Scegli dove si trova adesso.`;
  let persa = false;
  if (ricordata && (await permesso(ricordata).catch(() => false))) {
    if (await esisteAncora(ricordata)) { await usaCartella(ricordata); return; }
    persa = true;
  }
  msg.textContent = persa ? sparita : ricordata
    ? `Riapri la cartella "${ricordata.name}" per continuare (il browser chiede il permesso a ogni avvio).`
    : 'Scegli la cartella MapFinder sul tuo PC: contiene mappe, aree e salvataggi. Se non ce l\'hai ancora, creane una vuota.';
  scherma.hidden = false;
  return new Promise((fine) => {
    const bottone = (testo, primario, azione) => {
      const b = document.createElement('button');
      b.textContent = testo;
      if (primario) b.className = 'primario';
      b.onclick = async () => {
        try { await azione(); scherma.hidden = true; fine(); } catch (e) {
          if (e.name !== 'AbortError') avviso(e.message, true);
        }
      };
      bott.append(b);
    };
    if (ricordata && !persa) {
      bottone(`Riapri "${ricordata.name}"`, true, async () => {
        if (!(await permesso(ricordata, true).catch(() => false))) throw new Error('Permesso negato');
        if (!(await esisteAncora(ricordata))) {
          msg.textContent = sparita;
          bott.firstChild.remove();
          bott.firstChild.className = 'primario';
          throw new Error(sparita);
        }
        await usaCartella(ricordata);
        // Nello stesso clic, riattiva anche la cartella di backup esterna (se c'è).
        const bk = await cartellaBackupRicordata();
        if (bk) await permesso(bk, true).catch(() => {});
      });
    }
    bottone(ricordata ? 'Scegli un\'altra cartella…' : 'Apri cartella MapFinder…', !ricordata || persa, () => scegliCartella());
  });
}

// false solo se la cartella non c'è più (spostata o cancellata); senza permesso non si può sapere.
async function esisteAncora(h) {
  try {
    for await (const _ of h.keys()) break;
    return true;
  } catch (e) {
    return e.name !== 'NotFoundError';
  }
}

async function avvia() {
  try {
    await chiediCartella();
    // Se le mappe sono in una sottocartella (es. zip estratto in "MapFinder-dati\MapFinder"), usa quella.
    const scelta = cartellaAperta();
    const dati = await cercaCartellaDati(scelta);
    if (dati && !(await dati.isSameEntry(scelta))) {
      await usaCartella(dati);
      avviso(`Le mappe erano nella sottocartella "${dati.name}": uso quella`, false, 7000);
    }
    mostraCartella();
    app.backup = new Backup({ aggiorna: aggiornaBackup });
    app.backup.avvia().catch((e) => console.error(e));
    // Cartella nuova: l'indice si crea con la prima mappa.
    app.indice = (await esiste('indice.json')) ? await caricaIndice() : { avventure: [] };
    app.indice.avventure ??= [];
    popolaSelettore();
    impostaModo('rivela');
    if (!app.indice.avventure.some((a) => a.mappe?.length)) {
      $('benvenutoVuoto').hidden = false;
      return;
    }
    const ultima = localStorage.getItem('mapfinder:avventura');
    const avv = app.indice.avventure.find((a) => a.id === ultima && a.mappe?.length) ?? app.indice.avventure.find((a) => a.mappe?.length);
    await caricaAvventura(avv.id);
  } catch (e) {
    console.error(e);
    avviso(`Errore all'avvio: ${e.message}`, true, 20000);
  }
}

avvia();

// Per i test automatici.
window.__mapfinder = app;

// ---------------------------------------------------------------- negozi di Otari (negozio.js)

const RIGHE_TV = 12;
const ui = { scheda: 'pozioni', filtro: '', cerca: '', pagina: 0, tv: false };

function inOtari() { return app.def?.id === 'otari' && !!app.negozi; }

// Chiamata a ogni aggiornamento dell'orologio: settimana nuova e ordini arrivati.
function controllaNegozio() {
  if (!app.negozi || !app.stato) return;
  const n = assicuraNegozio(app.stato);
  const primaVolta = n.settimana === null;
  let cambiato = false;
  if (aggiornaSettimana(app.stato, app.negozi, tempo())) {
    cambiato = true;
    if (!primaVolta) avviso('🛒 Nuova merce a Otari', false, 8000);
    if ($('dlgNegozio').open) disegnaNegozio();
  }
  for (const o of ordiniDaAvvisare(app.stato, tempo().minuti)) {
    o.avvisato = true;
    cambiato = true;
    // Su Otari lo annuncia la pergamena sul negozio; altrove basta un avviso.
    if (!inOtari()) avviso(`📦 È arrivato ${nomeOggetto(o)} per ${o.chi} alla ${nomeNegozio(o.negozio)}`, false, 12000);
  }
  if (cambiato) app.salvataggio.segnaModifica();
  aggiornaPulsanteNegozio();
  aggiornaPergamene();
}

function aggiornaPulsanteNegozio() {
  const b = $('apriNegozio');
  b.hidden = !inOtari();
  const arrivati = app.stato && app.negozi ? assicuraNegozio(app.stato).ordini.filter((o) => o.avvisato && !o.consegnato).length : 0;
  b.textContent = arrivati ? `🛒 Negozio · 📦 ${arrivati}` : '🛒 Negozio';
}

// ---- pergamene d'arrivo sulla mappa di Otari: una per negozio, finché il master non consegna o chiude
const pergamene = new Map();   // area -> elemento

function aggiornaPergamene() {
  const box = $('pergamene');
  const ordini = inOtari() ? assicuraNegozio(app.stato).ordini.filter((o) => o.avvisato && !o.consegnato && !o.pergamenaChiusa) : [];
  const perArea = new Map();
  for (const o of ordini) perArea.set(o.area, [...(perArea.get(o.area) ?? []), o]);
  for (const [area, el] of pergamene) if (!perArea.has(area)) { el.remove(); pergamene.delete(area); }
  for (const [area, lista] of perArea) {
    const chiave = lista.map((o) => o.id).join();
    let el = pergamene.get(area);
    if (el?.dataset.chiave === chiave) continue;
    el?.remove();
    el = h('div', { className: 'pergamena' }, h('div', { className: 'foglio' },
      h('h4', { textContent: `📦 ${nomeNegozio(lista[0].negozio)}` }),
      ...lista.map((o) => h('p', {}, 'È arrivato ', h('b', { textContent: nomeOggetto(o) }), ` per ${o.chi}.`)),
      h('div', { className: 'azioni' },
        h('button', { textContent: 'Consegna', title: 'Mette gli oggetti nel bottino di chi li ha ordinati', onclick: () => {
          for (const o of lista) consegna(app.stato, app.negozi, o.id);
          negozioCambiato(); aggiornaPergamene();
          avviso(`Consegnato: ${lista.map(nomeOggetto).join(', ')}. È nel bottino`);
        } }),
        h('button', { className: 'chiudi', textContent: 'Chiudi ✕', title: "Nasconde la pergamena: l'ordine resta da consegnare nel negozio", onclick: () => {
          for (const o of lista) o.pergamenaChiusa = true;
          app.salvataggio.segnaModifica(); aggiornaPergamene();
        } }))),
      h('div', { className: 'punta' }));
    el.dataset.chiave = chiave;
    box.append(el);
    pergamene.set(area, el);
  }
  posizionaPergamene();
}

function posizionaPergamene() {
  for (const [area, el] of pergamene) {
    const a = app.def?.aree.find((x) => x.id === area);
    el.hidden = !a;
    if (!a) continue;
    const [x, y] = posizioneEtichetta(a);
    el.style.left = `${x * app.vista.s + app.vista.ox}px`;
    el.style.top = `${y * app.vista.s + app.vista.oy - 10}px`;
  }
}

const nomeNegozio = (id) => app.negozi?.negozi.find((x) => x.id === id)?.nome ?? id;
// Nome da mostrare: niente variante uguale al nome ("Ombra (ombra)"); le rune finiscono con "(runa)",
// così si trovano cercando "runa". Gli ordini non hanno la categoria: si prende dal catalogo.
function nomeOggetto(o) {
  const cat = o.categoria ?? app.negozi?.oggetti.find((x) => x.id === (o.oggetto ?? o.id))?.categoria;
  let nome = o.nome, v = o.variante;
  const norm = (s) => s.toLowerCase().replace(/’/g, "'");
  if (v && norm(v) === norm(nome)) v = null;
  if (v && cat === 'rune' && norm(v).startsWith(norm(nome))) { nome = v; v = null; }
  return maiuscola(nome) + (v ? ` (${v})` : '') + (cat === 'rune' ? ' (runa)' : '');
}

function inizioSettimana() {
  const t = tempo();
  const m = momento(t);
  return testoData(momento({ ...t, minuti: t.minuti - m.settimana * 1440 - m.minutiGiorno }));
}

function righeFiltrate(righe) {
  const cerca = ui.cerca.trim().toLowerCase();
  return righe.filter((r) => (!ui.filtro || (r.negozio?.id ?? r.negozi?.[0]?.id) === ui.filtro || r.negozi?.some((x) => x.id === ui.filtro))
    && (!cerca || nomeOggetto(r.oggetto).toLowerCase().includes(cerca)));
}

function apriNegozio() {
  if (!app.negozi) return;
  const sel = $('negFiltro');
  sel.replaceChildren(h('option', { value: '', textContent: 'Tutti i negozi' }),
    ...app.negozi.negozi.map((n) => h('option', { value: n.id, textContent: `${n.nome} (liv. ${n.livello})` })));
  sel.value = ui.filtro;
  $('negCerca').value = ui.cerca;
  $('negTV').checked = ui.tv;
  disegnaNegozio();
  $('dlgNegozio').showModal();
  inviaNegozio();   // disegnaNegozio ha mandato la merce a finestra ancora chiusa
}

function disegnaNegozio() {
  const n = assicuraNegozio(app.stato);
  $('negSettimana').textContent = `· settimana di ${inizioSettimana()}`;
  const inVendita = righeFiltrate(merceInVendita(app.negozi, n));
  const schede = $('negSchede');
  schede.replaceChildren();
  const arrivati = n.ordini.filter((o) => o.avvisato && !o.consegnato).length;
  const gruppi = raggruppaPerOggetto(inVendita);
  const voci = [...CATEGORIE.map((c) => [c.id, `${c.nome} ${gruppi.filter((g) => g.oggetto.categoria === c.id).length}`]),
    ['ordina', '📜 Ordina'], ['ordini', `📦 Ordini ${n.ordini.filter((o) => !o.consegnato).length}${arrivati ? ` (${arrivati} arrivati)` : ''}`]];
  for (const [id, testo] of voci) {
    schede.append(h('button', { textContent: testo, className: ui.scheda === id ? 'attivo' : '',
      onclick: () => { ui.scheda = id; ui.pagina = 0; disegnaNegozio(); inviaNegozio(); } }));
  }
  const elenco = $('negElenco');
  elenco.replaceChildren();
  if (ui.scheda === 'ordina') elenco.append(tabellaOrdina(n));
  else if (ui.scheda === 'ordini') elenco.append(tabellaOrdini(n));
  else elenco.append(tabellaVendita(inVendita.filter((r) => r.oggetto.categoria === ui.scheda)));
  const pagine = paginaTV().pagine;
  $('negPagina').textContent = ui.tv && pagine > 1 ? `${ui.pagina + 1}/${pagine}` : '';
  inviaNegozio();
}

const bottoneScheda = (o) => h('button', { textContent: '📘', title: 'Scheda dell\'oggetto', onclick: () => apriSchedaCatalogo(o) });

// Una riga per oggetto: le copie sono sommate; se lo vendono più negozi si sceglie da quale con il menu.
function tabellaVendita(righe) {
  if (!righe.length) return h('p', { className: 'nota', textContent: 'Niente in vendita in questa categoria (con questi filtri).' });
  const gruppi = raggruppaPerOggetto(righe)
    .sort((a, b) => a.oggetto.livello - b.oggetto.livello || a.oggetto.nome.localeCompare(b.oggetto.nome));
  return h('table', {}, h('tr', {}, ...['Oggetto', 'Liv.', 'Prezzo', 'Negozio', 'Pezzi', ''].map((t) => h('th', { textContent: t }))),
    ...gruppi.map((g) => {
      const conPezzi = (r) => r.negozio.nome + (r.quantita != null && g.righe.length > 1 ? ` (${r.quantita})` : '');
      const sel = g.righe.length > 1
        ? h('select', { title: 'Lo vendono più negozi: scegli da quale comprare' }, ...g.righe.map((r, i) => h('option', { value: i, textContent: conPezzi(r) })))
        : null;
      const scelta = () => g.righe[sel ? Number(sel.value) : 0];
      return h('tr', {},
        h('td', { textContent: nomeOggetto(g.oggetto) }), h('td', { className: 'num', textContent: g.oggetto.livello }),
        h('td', { className: 'num', textContent: g.oggetto.prezzo }), h('td', {}, sel ?? g.righe[0].negozio.nome),
        h('td', { className: 'num', textContent: g.quantita ?? '' }),
        h('td', {}, bottoneScheda(g.oggetto), h('button', { textContent: 'Compra', onclick: () => confermaAcquisto(scelta()) })));
    }));
}

function tabellaOrdina(n) {
  const righe = righeFiltrate(ordinabili(app.negozi, n));
  if (!ui.cerca.trim()) {
    return h('p', { className: 'nota', textContent: `Scrivi nel campo "Cerca…" il nome dell'oggetto da ordinare (${righe.length} oggetti ordinabili fino al ${n.limiteOrdini}° livello; il limite si cambia nel menu ☰).` });
  }
  const mostrate = righe.sort((a, b) => a.oggetto.livello - b.oggetto.livello).slice(0, 80);
  return h('table', {}, h('tr', {}, ...['Oggetto', 'Liv.', 'Prezzo + 10%', 'Ordina presso', ''].map((t) => h('th', { textContent: t }))),
    ...mostrate.map((r) => {
      const sel = h('select', {}, ...r.negozi.map((x) => h('option', { value: x.id, textContent: x.nome })));
      return h('tr', {}, h('td', { textContent: nomeOggetto(r.oggetto) }), h('td', { className: 'num', textContent: r.oggetto.livello }),
        h('td', { className: 'num', textContent: testoPrezzo(prezzoOrdineMr(r.oggetto.prezzoMr)) }), h('td', {}, sel),
        h('td', {}, bottoneScheda(r.oggetto), h('button', { textContent: 'Ordina',
          onclick: () => confermaOrdine(r.oggetto, r.negozi.find((x) => x.id === sel.value)) })));
    }));
}

function tabellaOrdini(n) {
  const aperti = n.ordini.filter((o) => !o.consegnato).sort((a, b) => a.arrivoA - b.arrivoA);
  if (!aperti.length) return h('p', { className: 'nota', textContent: 'Nessun ordine in corso.' });
  const ora = tempo().minuti;
  return h('table', {}, h('tr', {}, ...['Oggetto', 'Per', 'Negozio', 'Prezzo', 'Arrivo', ''].map((t) => h('th', { textContent: t }))),
    ...aperti.map((o) => {
      const arrivato = o.arrivoA <= ora;
      const azione = arrivato
        ? h('button', { className: 'primario', textContent: 'Consegna', onclick: () => {
          consegna(app.stato, app.negozi, o.id); negozioCambiato(); avviso(`${nomeOggetto(o)} consegnato a ${o.chi}: è nel bottino`); } })
        : h('button', { className: 'pericolo', textContent: 'Annulla', onclick: () => {
          if (!confirm(`Annullare l'ordine di ${nomeOggetto(o)} per ${o.chi}?\nRicorda di restituire ${o.prezzo} sulla scheda di ${o.chi}.`)) return;
          annullaOrdine(app.stato, o.id); negozioCambiato(); } });
      return h('tr', { className: arrivato ? 'arrivato' : '' }, h('td', { textContent: nomeOggetto(o) }), h('td', { textContent: o.chi }),
        h('td', { textContent: nomeNegozio(o.negozio) }), h('td', { className: 'num', textContent: o.prezzo }),
        h('td', { textContent: arrivato ? 'arrivato' : testoData(momento({ ...tempo(), minuti: o.arrivoA })) }), h('td', {}, azione));
    }));
}

function negozioCambiato() {
  app.salvataggio.segnaModifica();
  aggiornaPulsanteNegozio();
  aggiornaPergamene();
  aggiornaPannello();
  if ($('dlgNegozio').open) disegnaNegozio();
}

// Finestra di conferma comune ad acquisti e ordini.
function conferma(titolo, corpo, testoSi, onSi) {
  $('cnTitolo').textContent = titolo;
  $('cnCorpo').replaceChildren(...corpo);
  $('cnSi').textContent = testoSi;
  $('cnSi').onclick = () => { if (onSi() !== false) $('dlgConfermaNegozio').close(); };
  $('cnNo').onclick = () => $('dlgConfermaNegozio').close();
  $('dlgConfermaNegozio').showModal();
}

function selettoreCompratore(onchange) {
  let scelto = personaggi(app.stato)[0] ?? AUTORE_PREDEFINITO;
  const box = h('span');
  const metti = () => box.replaceChildren(selettoreAutore(scelto, (nome) => { scelto = nome; onchange?.(nome); metti(); }));
  metti();
  return { el: box, valore: () => scelto };
}

function confermaAcquisto(r) {
  const o = r.oggetto;
  const max = r.quantita ?? 20;
  const quanti = h('input', { type: 'number', min: 1, max, value: 1 });
  const totale = h('div', { className: 'grande' });
  const aggiorna = () => { totale.textContent = `Totale: ${testoPrezzo(o.prezzoMr * (Number(quanti.value) || 0))}`; };
  quanti.oninput = aggiorna;
  aggiorna();
  const chi = selettoreCompratore();
  conferma(`Comprare ${nomeOggetto(o)}?`, [
    h('div', { textContent: `${r.negozio.nome} · livello ${o.livello} · ${o.prezzo} l'uno` }),
    h('label', { className: 'riga' }, `Quanti? (massimo ${max}) `, quanti),
    h('label', { className: 'riga' }, 'Chi compra? ', chi.el), totale,
  ], 'Compra', () => {
    const q = Math.floor(Number(quanti.value));
    if (!(q >= 1 && q <= max)) { avviso(`Scegli da 1 a ${max} pezzi`, true); return false; }
    const voce = compra(app.stato, app.negozi, { id: o.id, negozio: r.negozio.id }, q, chi.valore());
    if (!voce) { avviso('Non ci sono abbastanza pezzi', true); return false; }
    negozioCambiato();
    avviso(`Togli ${testoPrezzo(o.prezzoMr * q)} dalla scheda di ${voce.chi}`, false, 10000);
    return true;
  });
}

function confermaOrdine(o, negozio) {
  const giorni = giorniConsegna(o.livello);
  const t = tempo();
  const arrivo = testoData(momento({ ...t, minuti: t.minuti + giorni * 1440 }));
  const prezzo = testoPrezzo(prezzoOrdineMr(o.prezzoMr));
  const chi = selettoreCompratore();
  conferma(`Ordinare ${nomeOggetto(o)}?`, [
    h('div', { textContent: `Presso ${negozio.nome} · livello ${o.livello}` }),
    h('div', { className: 'grande', textContent: `${prezzo} (prezzo + 10% di spedizione)` }),
    h('div', { textContent: `Arriva tra ${giorni} giorn${giorni === 1 ? 'o' : 'i'}: ${arrivo}` }),
    h('label', { className: 'riga' }, 'Per chi? ', chi.el),
  ], 'Ordina', () => {
    ordina(app.stato, o, negozio, chi.valore(), tempo().minuti, giorni);
    negozioCambiato();
    avviso(`Ordinato. Togli ${prezzo} dalla scheda di ${chi.valore()}`, false, 10000);
    return true;
  });
}

// Scheda dell'oggetto dal catalogo dei negozi (stessa finestra delle schede dei mostri).
function apriSchedaCatalogo(o) {
  const s = app.negozi?.schede?.[o.scheda];
  if (!s) { avviso('Scheda non disponibile', true); return; }
  const corpo = $('corpoMostro');
  corpo.replaceChildren(
    h('h2', {}, `${nomeOggetto(o)} `, h('span', { className: 'grado-mostro', textContent: `Oggetto ${o.livello}` })),
    h('p', { className: 'nota', textContent: [o.prezzo, CATEGORIE.find((c) => c.id === o.categoria)?.nome].filter(Boolean).join(' · ') }),
    h('div', { className: 'scheda-manuale scheda-oggetto' },
      h('div', { className: 'testata' }, h('b', { textContent: s.nome.toUpperCase() })),
      rigaTratti(s.tratti),
      h('div', { className: 'corpo' },
        ...Object.entries(s.campi ?? {}).map(([k, v]) => h('p', {}, h('b', { textContent: `${k} ` }), simboliAzioni(v))),
        ...(s.paragrafi ?? []).map((p) => h('div', { className: 'paragrafo' }, ...righeOggetto(p).map((r) =>
          h('div', { className: `riga-${r.tipo}` }, ...r.parti.map(([t, grassetto]) => (grassetto ? h('b', { textContent: t }) : t))))))),
      h('div', { className: 'fonte', textContent: s.fonte })));
  if (!$('dlgMostro').open) $('dlgMostro').showModal();
  corpo.scrollTop = 0;
}

// ---- merce sulla TV
function paginaTV() {
  const cat = CATEGORIE.find((c) => c.id === ui.scheda);
  if (!cat || !app.negozi || !app.stato) return { cat: null, righe: [], pagine: 1 };
  const righe = raggruppaPerOggetto(righeFiltrate(merceInVendita(app.negozi, assicuraNegozio(app.stato)))
    .filter((r) => r.oggetto.categoria === cat.id))
    .sort((a, b) => a.oggetto.livello - b.oggetto.livello || a.oggetto.nome.localeCompare(b.oggetto.nome));
  const pagine = Math.max(1, Math.ceil(righe.length / RIGHE_TV));
  ui.pagina = Math.min(ui.pagina, pagine - 1);
  return { cat, righe: righe.slice(ui.pagina * RIGHE_TV, (ui.pagina + 1) * RIGHE_TV), pagine };
}

function inviaNegozio() {
  const aperto = ui.tv && $('dlgNegozio').open && inOtari();
  const { cat, righe, pagine } = aperto ? paginaTV() : { cat: null, righe: [], pagine: 1 };
  canale.postMessage({ tipo: 'negozio', negozio: {
    aperto: aperto && !!cat, categoria: cat?.nome ?? '', settimana: aperto ? `settimana di ${inizioSettimana()}` : '',
    pagina: ui.pagina, pagine,
    righe: righe.map((r) => ({ nome: nomeOggetto(r.oggetto), livello: r.oggetto.livello, prezzo: r.oggetto.prezzo,
      negozio: r.righe.map((x) => x.negozio.nome).join(', '), quantita: r.quantita })),
  } });
}

$('apriNegozio').onclick = apriNegozio;
$('negFiltro').onchange = (e) => { ui.filtro = e.target.value; ui.pagina = 0; disegnaNegozio(); };
$('negCerca').oninput = (e) => { ui.cerca = e.target.value; ui.pagina = 0; disegnaNegozio(); };
$('negTV').onchange = (e) => { ui.tv = e.target.checked; ui.pagina = 0; disegnaNegozio(); };
$('negPrec').onclick = () => { ui.pagina = Math.max(0, ui.pagina - 1); disegnaNegozio(); };
$('negSucc').onclick = () => { ui.pagina = Math.min(paginaTV().pagine - 1, ui.pagina + 1); disegnaNegozio(); };
$('negNuovaMerce').onclick = () => {
  if (!confirm('Estrarre subito nuova merce a rotazione in tutti i negozi? Quella attuale sparisce.')) return;
  nuovaMerce(app.stato, app.negozi, tempo());
  ui.pagina = 0;
  negozioCambiato();
};
$('dlgNegozio').addEventListener('close', inviaNegozio);
inviaNegozio();   // se il master si ricarica, la TV non deve restare sul negozio
$('limiteOrdini').onchange = (e) => {
  const v = Math.round(Number(e.target.value));
  if (!(v >= 1 && v <= 20)) { avviso('Il livello massimo va da 1 a 20', true); e.target.value = assicuraNegozio(app.stato).limiteOrdini; return; }
  assicuraNegozio(app.stato).limiteOrdini = v;
  app.salvataggio.segnaModifica();
};

// ---------------------------------------------------------------- bottino: vendere e aggiungere a mano

function confermaVendita(b) {
  const max = b.quantita ?? 1;
  const quanti = h('input', { type: 'number', min: 1, max, value: max });
  const prezzo = h('input', { type: 'number', min: 0, step: '0.01', value: valoreInMo(b.prezzo) ?? '' });
  const perc = h('input', { type: 'number', min: 0, max: 200, step: 5, value: percentualeVendita(b) });
  const tot = h('div', { className: 'grande' });
  const ricavo = () => Math.round((Number(prezzo.value) || 0) * (Number(quanti.value) || 0) * (Number(perc.value) || 0)) / 100;
  const aggiorna = () => { tot.textContent = `Ricavo: ${formattaMo(ricavo())}`; };
  for (const x of [quanti, prezzo, perc]) x.oninput = aggiorna;
  aggiorna();
  conferma(`Vendere ${maiuscola(b.nome)}${b.variante && b.origine ? ` ${b.variante}` : ''}?`, [
    h('div', { className: 'nota', textContent: 'Regola: metà del Prezzo; gemme, opere d\'arte e materie prime a Prezzo intero (Manuale di gioco pag. 512). Dopo la contrattazione cambia la percentuale.' }),
    max > 1 ? h('label', { className: 'riga' }, `Quanti? (ne ha ${max}) `, quanti) : null,
    h('label', { className: 'riga' }, 'Prezzo pieno di un pezzo (mo) ', prezzo),
    h('label', { className: 'riga' }, 'Percentuale del prezzo ', perc, ' %'),
    tot,
  ].filter(Boolean), 'Vendi', () => {
    const q = Math.floor(Number(quanti.value));
    if (!(q >= 1 && q <= max)) { avviso(`Scegli da 1 a ${max} pezzi`, true); return false; }
    if (!(Number(prezzo.value) > 0)) { avviso('Scrivi il prezzo pieno dell\'oggetto', true); return false; }
    const incasso = ricavo();
    vendi(app.stato, b.chiave, q);
    bottinoCambiato();
    avviso(`Aggiungi ${formattaMo(incasso)} sulla scheda di ${b.chi}`, false, 10000);
    return true;
  });
}

// Elenco in cui cercare: catalogo dei negozi e tesoro dell'avventura.
function oggettiCercabili() {
  const nelCatalogo = new Set((app.negozi?.oggetti ?? []).map((o) => o.nome.toLowerCase()));
  return [
    ...(app.negozi?.oggetti ?? []).map((o) => ({ testo: nomeOggetto(o), dettagli: `liv. ${o.livello} · ${o.prezzo}`,
      voce: { nome: o.nome, variante: o.variante, livello: o.livello, prezzo: o.prezzo, catalogo: o.id } })),
    ...Object.entries(app.oggetti?.oggetti ?? {}).filter(([, o]) => !nelCatalogo.has(o.nome.toLowerCase())).map(([id, o]) => ({ testo: maiuscola(o.nome),
      dettagli: [o.livello != null ? `liv. ${o.livello}` : null, o.prezzo, 'avventura'].filter(Boolean).join(' · '),
      voce: { nome: o.nome, livello: o.livello, prezzo: o.prezzo, rif: [id] } })),
  ];
}

function apriAggiungiOggetto() {
  const tutti = oggettiCercabili();
  let scelto = null;
  const cerca = h('input', { type: 'text', placeholder: 'Cerca nel catalogo… (o scrivi il nome di un oggetto libero)' });
  const elenco = h('div', { className: 'lista-aggiungi' });
  const prezzoLibero = h('input', { type: 'text', placeholder: 'es. 12 mo' });
  const libero = h('label', { className: 'riga', hidden: true }, 'Prezzo (facoltativo) ', prezzoLibero);
  const quanti = h('input', { type: 'number', min: 1, max: 999, value: 1 });
  const chi = selettoreCompratore();
  const disegnaElenco = () => {
    const q = cerca.value.trim().toLowerCase();
    const trovati = q ? tutti.filter((x) => x.testo.toLowerCase().includes(q)).slice(0, 40) : [];
    elenco.replaceChildren(...trovati.map((x) => h('div', { className: 'voce' + (scelto === x ? ' scelto' : ''),
      onclick: () => { scelto = x; disegnaElenco(); } }, h('span', { textContent: x.testo }), h('span', { className: 'nota', textContent: x.dettagli }))));
    if (q && !trovati.length) elenco.append(h('p', { className: 'nota', textContent: `Niente nel catalogo: si aggiunge "${cerca.value.trim()}" come oggetto libero.` }));
    libero.hidden = !q || !!scelto;
  };
  cerca.oninput = () => { scelto = null; disegnaElenco(); };
  conferma('Aggiungere un oggetto al bottino', [cerca, elenco, libero,
    h('label', { className: 'riga' }, 'Quanti? ', quanti), h('label', { className: 'riga' }, 'Chi lo prende? ', chi.el)], 'Aggiungi', () => {
    const nome = cerca.value.trim();
    if (!scelto && !nome) { avviso('Cerca un oggetto o scrivine il nome', true); return false; }
    const q = Math.floor(Number(quanti.value));
    if (!(q >= 1)) { avviso('Scegli quanti pezzi', true); return false; }
    const voce = scelto ? scelto.voce : { nome, prezzo: prezzoLibero.value.trim() || undefined };
    aggiungiManuale(app.stato, voce, q, chi.valore(), app.def?.id ?? '');
    bottinoCambiato();
    avviso(`${scelto ? scelto.testo : nome} aggiunto al bottino di ${chi.valore()}`);
    return true;
  });
  $('dlgConfermaNegozio').classList.add('largo');
  $('dlgConfermaNegozio').addEventListener('close', () => $('dlgConfermaNegozio').classList.remove('largo'), { once: true });
  cerca.focus();
}

// Le schede complete dei mostri si leggono meglio in una finestra a parte (riusata a ogni clic).
let finestraSchede = null;
function mostraInPagina(corpo, titolo) {
  if (!finestraSchede || finestraSchede.closed) finestraSchede = window.open('', 'mapfinder-schede', 'width=820,height=960');
  const w = finestraSchede;
  if (!w) return false;   // finestre bloccate: si usa la finestra interna
  if (!w.document.getElementById('dlgMostro')) {
    w.document.write(`<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>Scheda</title><style>html,body{height:auto;overflow:auto;display:block}body{padding:18px 24px}#dlgMostro{width:auto;max-width:860px;max-height:none;margin:0 auto;font-size:15px;line-height:1.5;border:0;position:static;display:block}</style>
</head><body><div id="dlgMostro"></div></body></html>`);
    w.document.close();
  }
  // Lo stile dell'app si copia dentro la pagina: collegandolo come file a volte non si caricava e la scheda usciva spoglia.
  let stile = w.document.getElementById('stileApp');
  if (!stile) {
    stile = w.document.createElement('style');
    stile.id = 'stileApp';
    w.document.head.prepend(stile);
  }
  stile.textContent = [...document.styleSheets].flatMap((f) => [...f.cssRules]).map((x) => x.cssText).join('\n');
  const box = w.document.getElementById('dlgMostro');
  box.replaceChildren(...[...corpo.childNodes].map((n) => w.document.adoptNode(n)));
  w.document.title = titolo;
  w.scrollTo(0, 0);
  w.focus();
  return true;
}

// ---------------------------------------------------------------- schede dell'avventura (mostri, PNG, pericoli)

const CLASSE_TRATTO = (t) => (t === 'NON COMUNE' ? 't-non-comune' : /^RAR[AO]$/.test(t) ? 't-rara' : /^UNIC[AO]$/.test(t) ? 't-unica'
  : /^(LB|NB|CB|LN|N|CN|LM|NM|CM)$/.test(t) ? 't-allineamento'
    : /^(MINUSCOL|PICCOL|MEDI|GRANDE|ENORME|MASTODONTIC)/.test(t) ? 't-taglia' : '');

// Etichette dei tratti; lo spazio tra l'una e l'altra le tiene separate anche copiando il testo.
function rigaTratti(tratti, classe = () => '') {
  if (!tratti?.length) return null;
  return h('div', { className: 'tratti' }, ...tratti.flatMap((t) => [h('span', { className: classe(t), textContent: t }), ' ']));
}

// Scheda formattata come nel manuale: nome e grado, tratti colorati, una riga per sezione con i grassetti.
function schedaAvventura(b, oggetti = [], onApri = null) {
  const { nome, tratti } = dividiNome(b.nome);
  const completa = b.rif?.some((r) => app.mostri?.mostri?.[r]);
  return h('div', { className: 'scheda-pf' },
    h('div', { className: 'testata' },
      onApri ? h('button', { className: 'nome-scheda', textContent: nome, title: 'Apri la scheda in una pagina a parte', onclick: onApri }) : h('b', { textContent: nome }),
      h('span', {}, b.grado ?? '', onApri ? h('button', { className: 'apri-mostro', textContent: completa ? '📘' : '↗',
        title: completa ? 'Scheda e statistiche complete dal manuale, in una pagina a parte' : 'Apri la scheda in una pagina a parte', onclick: onApri }) : null)),
    rigaTratti(tratti, CLASSE_TRATTO),
    h('div', { className: 'corpo' }, ...righeScheda(b.testo).map((r) => (r.tipo === 'linea' ? h('hr')
      : h('div', { className: r.tipo === 'esito' ? 'esito-riga' : 'voce' },
        ...r.parti.map(([t, grassetto]) => (grassetto ? h('b', { textContent: t }) : collega(t, oggetti))))))));
}

// Clic su una scheda dell'avventura: con le statistiche del manuale apre quelle, altrimenti la sola scheda.
function apriSchedaStat(b) {
  if (b.rif?.some((r) => app.mostri?.mostri?.[r])) { apriMostro(b); return; }
  const corpo = $('corpoMostro');
  corpo.replaceChildren(schedaAvventura(b));
  if (mostraInPagina(corpo, `${dividiNome(b.nome).nome} — ${b.grado ?? ''}`)) return;
  if (!$('dlgMostro').open) $('dlgMostro').showModal();
  corpo.scrollTop = 0;
}
