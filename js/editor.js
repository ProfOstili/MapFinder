// Editor delle aree: permette al master di correggere i poligoni preparati per ogni mappa.
// Le modifiche restano come "bozza" nel browser finché non si preme "Salva aree su GitHub",
// che scrive il file aree.json sul branch principale del repo.

import { puntoInPoligono, distanzaDaSegmento, riquadro, centroide, tracciaPoligono } from './geometria.js';
import { leggiToken } from './github.js';

const naturale = (a, b) => a.localeCompare(b, 'it', { numeric: true });
const tondo = (v, passo) => Math.round(v / passo) * passo;

export class Editor {
  constructor(api) {
    this.api = api;
    this.def = null;
    this.sel = null;          // id dell'area selezionata
    this.nuovo = null;        // punti dell'area in creazione
    this.drag = null;
    this.hover = null;
    this.px = 0.1;            // un pixel dello schermo, in quadretti (aggiornato a ogni disegno)
    this.aggancio = false;    // aggancio alla griglia (mezzo quadretto)
    this.modificato = false;
  }

  apri(def, modificato) {
    this.def = def;
    this.modificato = modificato;
    this.sel = null;
    this.nuovo = null;
    this.drag = null;
  }

  esci() { this.nuovo = null; this.sel = null; this.drag = null; }

  get area() { return this.def?.aree.find((a) => a.id === this.sel) ?? null; }

  aggancia([x, y]) {
    const passo = this.aggancio ? 0.5 : 0.05;
    return [Number(tondo(x, passo).toFixed(2)), Number(tondo(y, passo).toFixed(2))];
  }

  verticeVicino(a, p) {
    let migliore = -1, dmin = 9 * this.px;
    a.poligono.forEach(([x, y], i) => {
      const d = Math.hypot(x - p[0], y - p[1]);
      if (d < dmin) { dmin = d; migliore = i; }
    });
    return migliore;
  }

  etichettaVicina(a, p) {
    const [x, y] = a.etichetta ?? centroide(a.poligono);
    return Math.hypot(x - p[0], y - p[1]) < 10 * this.px;
  }

  areaSotto(p) {
    let migliore = null, punteggio = Infinity;
    for (const a of this.def.aree) {
      if (!puntoInPoligono(p, a.poligono)) continue;
      const r = riquadro(a.poligono);
      const v = -a.livello * 1e6 + (r.x1 - r.x0) * (r.y1 - r.y0);
      if (v < punteggio) { punteggio = v; migliore = a; }
    }
    return migliore;
  }

  // ------------------------------------------------------------ mouse

  premi(p, e) {
    if (this.nuovo) {
      this.nuovo.push(this.aggancia(p));
      this.api.ridisegna();
      return true;
    }
    const a = this.area;
    if (a) {
      const i = this.verticeVicino(a, p);
      if (i >= 0) {
        if (e.shiftKey) {
          if (a.poligono.length > 3) { a.poligono.splice(i, 1); this.cambiato(true); }
          else this.api.avviso('Un\'area deve avere almeno 3 vertici', true);
        } else {
          this.drag = { tipo: 'vertice', i };
        }
        return true;
      }
      if (this.etichettaVicina(a, p)) { this.drag = { tipo: 'etichetta' }; return true; }
      if (e.altKey && puntoInPoligono(p, a.poligono)) {
        this.drag = { tipo: 'sposta', da: p, originale: a.poligono.map((q) => [...q]), etichetta: a.etichetta && [...a.etichetta] };
        return true;
      }
    }
    const b = this.areaSotto(p);
    if (!b) {
      if (this.sel) { this.sel = null; this.api.aggiornaPannello(); this.api.ridisegna(); }
      return false;
    }
    if (b.id !== this.sel) {
      this.sel = b.id;
      this.api.aggiornaPannello();
      this.api.ridisegna();
    }
    if (e.altKey) {
      this.drag = { tipo: 'sposta', da: p, originale: b.poligono.map((q) => [...q]), etichetta: b.etichetta && [...b.etichetta] };
    }
    return true;
  }

  trascina(p) {
    const a = this.area;
    if (!this.drag || !a) return;
    if (this.drag.tipo === 'vertice') {
      a.poligono[this.drag.i] = this.aggancia(p);
    } else if (this.drag.tipo === 'etichetta') {
      a.etichetta = [Number(p[0].toFixed(2)), Number(p[1].toFixed(2))];
    } else if (this.drag.tipo === 'sposta') {
      const passo = this.aggancio ? 0.5 : 0.05;
      const dx = tondo(p[0] - this.drag.da[0], passo), dy = tondo(p[1] - this.drag.da[1], passo);
      a.poligono = this.drag.originale.map(([x, y]) => [Number((x + dx).toFixed(2)), Number((y + dy).toFixed(2))]);
      if (this.drag.etichetta) a.etichetta = [Number((this.drag.etichetta[0] + dx).toFixed(2)), Number((this.drag.etichetta[1] + dy).toFixed(2))];
    }
    this.drag.mosso = true;
    this.api.areeCambiate();
  }

  rilascia() {
    if (this.drag?.mosso) this.cambiato(false);
    this.drag = null;
  }

  doppioClic(p) {
    if (this.nuovo) { this.concludiNuova(); return; }
    const a = this.area;
    if (!a) return;
    let migliore = null;
    a.poligono.forEach((q, i) => {
      const r = distanzaDaSegmento(p, q, a.poligono[(i + 1) % a.poligono.length]);
      if (r.d < 10 * this.px && (!migliore || r.d < migliore.d)) migliore = { ...r, i };
    });
    if (migliore) {
      a.poligono.splice(migliore.i + 1, 0, this.aggancia(migliore.punto));
      this.cambiato(true);
    }
  }

  passa(p) {
    this.hover = p;
    if (this.nuovo) this.api.ridisegna();
  }

  cursore(p) {
    if (this.nuovo) return 'crosshair';
    const a = this.area;
    if (a && (this.verticeVicino(a, p) >= 0 || this.etichettaVicina(a, p))) return 'move';
    return this.areaSotto(p) ? 'pointer' : 'default';
  }

  tasto(e) {
    if (e.key === 'Escape') {
      if (this.nuovo) this.nuovo = null; else this.sel = null;
      this.api.aggiornaPannello(); this.api.ridisegna();
      return true;
    }
    if (e.key === 'Enter' && this.nuovo) { this.concludiNuova(); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.area && !this.nuovo) { this.eliminaArea(); return true; }
    return false;
  }

  // ------------------------------------------------------------ operazioni

  cambiato(aggiornaTutto) {
    this.modificato = true;
    this.api.salvaBozza(this.def);
    this.api.areeCambiate();
    if (aggiornaTutto !== undefined) this.api.aggiornaPannello();
  }

  iniziaNuova() {
    this.nuovo = [];
    this.sel = null;
    this.api.avviso('Clicca i vertici della nuova area; doppio clic o Invio per finire, Esc per annullare', false, 7000);
    this.api.aggiornaPannello();
    this.api.ridisegna();
  }

  concludiNuova() {
    const punti = this.nuovo;
    this.nuovo = null;
    if (!punti || punti.length < 3) {
      this.api.avviso('Servono almeno 3 vertici', true);
      this.api.ridisegna();
      return;
    }
    const usati = new Set(this.def.aree.map((a) => a.id));
    let n = 1;
    while (usati.has(`N${n}`)) n++;
    let id = prompt('Codice della nuova area (es. A26):', `N${n}`)?.trim();
    if (!id) { this.api.ridisegna(); return; }
    if (usati.has(id)) { this.api.avviso(`Esiste già un'area "${id}"`, true); this.api.ridisegna(); return; }
    this.def.aree.push({ id, nome: id, tipo: 'stanza', livello: 2, visibileAllInizio: false, poligono: punti });
    this.sel = id;
    this.cambiato(true);
  }

  eliminaArea() {
    const a = this.area;
    if (!a || !confirm(`Eliminare l'area ${a.id}?`)) return;
    this.def.aree = this.def.aree.filter((x) => x !== a);
    const sm = this.api.statoMappa();
    sm.rivelate = sm.rivelate.filter((id) => id !== a.id);
    delete sm.ultimoCambio[a.id];
    this.sel = null;
    this.cambiato(true);
  }

  rinomina(a, nuovoId) {
    nuovoId = nuovoId.trim();
    if (!nuovoId || nuovoId === a.id) return true;
    if (this.def.aree.some((x) => x.id === nuovoId)) { this.api.avviso(`Esiste già un'area "${nuovoId}"`, true); return false; }
    const sm = this.api.statoMappa();
    sm.rivelate = sm.rivelate.map((id) => (id === a.id ? nuovoId : id));
    if (a.id in sm.ultimoCambio) { sm.ultimoCambio[nuovoId] = sm.ultimoCambio[a.id]; delete sm.ultimoCambio[a.id]; }
    this.api.rinominaNelDiario?.(a.id, nuovoId);
    if (a.nome === a.id) a.nome = nuovoId;
    a.id = nuovoId;
    this.sel = nuovoId;
    return true;
  }

  testo() { return JSON.stringify(this.def, null, 1) + '\n'; }

  async salvaSuGitHub() {
    if (!leggiToken()) { this.api.avviso('Imposta prima il token GitHub (menu ☰)', true); return; }
    const percorso = `${this.api.cartella()}aree.json`;
    try {
      const gh = this.api.github;
      const ramo = await gh.ramoPredefinito();
      const attuale = await gh.leggiFile(percorso, ramo);
      await gh.scriviFile(percorso, ramo, this.testo(), `Aggiorna le aree di ${this.def.nome}`, attuale?.sha);
      this.modificato = false;
      this.api.eliminaBozza(this.def);
      this.api.aggiornaPannello();
      this.api.avviso('Aree salvate su GitHub. Il sito si aggiorna entro un paio di minuti.', false, 8000);
    } catch (e) {
      this.api.avviso(`Salvataggio aree non riuscito: ${e.message}`, true, 8000);
    }
  }

  scarica() {
    const blob = new Blob([this.testo()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'aree.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  scarta() {
    if (!confirm('Scartare tutte le modifiche alle aree non salvate su GitHub?')) return;
    this.api.eliminaBozza(this.def);
    this.modificato = false;
    this.api.ricarica();
  }

  // ------------------------------------------------------------ disegno

  disegna(ctx, px) {
    this.px = px;
    const a = this.area;
    if (a) {
      tracciaPoligono(ctx, a.poligono);
      ctx.fillStyle = 'rgba(217,164,65,.18)';
      ctx.fill();
      ctx.lineWidth = 2 * px;
      ctx.strokeStyle = '#d9a441';
      ctx.stroke();
      for (const [x, y] of a.poligono) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(x - 4 * px, y - 4 * px, 8 * px, 8 * px);
        ctx.strokeStyle = '#000'; ctx.lineWidth = 1 * px;
        ctx.strokeRect(x - 4 * px, y - 4 * px, 8 * px, 8 * px);
      }
      const [ex, ey] = a.etichetta ?? centroide(a.poligono);
      ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2 * px;
      ctx.beginPath();
      ctx.moveTo(ex - 9 * px, ey); ctx.lineTo(ex + 9 * px, ey);
      ctx.moveTo(ex, ey - 9 * px); ctx.lineTo(ex, ey + 9 * px);
      ctx.stroke();
    }
    if (this.nuovo) {
      const punti = this.hover ? [...this.nuovo, this.aggancia(this.hover)] : this.nuovo;
      ctx.beginPath();
      punti.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.strokeStyle = '#7fd3ff'; ctx.lineWidth = 2 * px;
      ctx.setLineDash([5 * px, 4 * px]); ctx.stroke(); ctx.setLineDash([]);
      for (const [x, y] of this.nuovo) {
        ctx.fillStyle = '#7fd3ff';
        ctx.fillRect(x - 3 * px, y - 3 * px, 6 * px, 6 * px);
      }
    }
  }

  // ------------------------------------------------------------ pannello

  aggiornaPannello(el) {
    el.replaceChildren();
    const h = (tag, props = {}, ...figli) => {
      const n = document.createElement(tag);
      Object.assign(n, props);
      n.append(...figli);
      return n;
    };

    if (this.modificato) {
      el.append(h('div', { className: 'avviso-modifiche', textContent: 'Aree modificate: non ancora salvate su GitHub (la bozza resta nel browser).' }));
    }
    const azioni = h('div', { className: 'sezione colonna' },
      h('button', { textContent: '＋ Nuova area', onclick: () => this.iniziaNuova() }),
      h('label', { className: 'spunta' },
        h('input', { type: 'checkbox', checked: this.aggancio, onchange: (e) => { this.aggancio = e.target.checked; } }),
        'Aggancia a ½ quadretto'),
      h('button', { textContent: 'Salva aree su GitHub', disabled: !this.modificato, onclick: () => this.salvaSuGitHub() }),
      h('button', { textContent: 'Scarica aree.json', onclick: () => this.scarica() }),
      h('button', { className: 'pericolo', textContent: 'Scarta modifiche', disabled: !this.modificato, onclick: () => this.scarta() }),
    );
    el.append(azioni);

    const a = this.area;
    if (a) {
      const sez = h('div', { className: 'sezione' }, h('h3', { textContent: `Area ${a.id}` }));
      const campo = (etichetta, input) => h('div', { className: 'campo' }, h('label', { textContent: etichetta }), input);
      sez.append(
        campo('Codice', h('input', { type: 'text', value: a.id, onchange: (e) => { if (this.rinomina(a, e.target.value)) this.cambiato(true); else e.target.value = a.id; } })),
        campo('Nome mostrato al master', h('input', { type: 'text', value: a.nome, onchange: (e) => { a.nome = e.target.value || a.id; this.cambiato(true); } })),
      );
      const tipo = h('select', { onchange: (e) => {
        a.tipo = e.target.value;
        a.livello = { esterno: a.livello === 0 ? 0 : 1, stanza: 2, segreto: 3, luogo: 2 }[a.tipo];
        if (a.tipo === 'segreto' && !a.toppa) a.toppa = { da: [0, 1] };
        this.cambiato(true);
      } });
      for (const [v, t] of [['stanza', 'Stanza'], ['esterno', 'Esterno'], ['segreto', 'Porta segreta'], ['luogo', 'Luogo (solo nome, senza buio)']]) {
        tipo.append(h('option', { value: v, textContent: t, selected: a.tipo === v }));
      }
      sez.append(campo('Tipo', tipo));
      sez.append(campo('Livello (0 esterno base · 1 esterni · 2 stanze · 3 segreti)',
        h('input', { type: 'number', min: 0, max: 9, step: 1, value: a.livello, onchange: (e) => { a.livello = Number(e.target.value) || 0; this.cambiato(true); } })));
      sez.append(h('label', { className: 'spunta' },
        h('input', { type: 'checkbox', checked: !!a.visibileAllInizio, onchange: (e) => { a.visibileAllInizio = e.target.checked; this.cambiato(true); } }),
        'Visibile all\'inizio'));
      if (a.tipo === 'segreto') {
        const da = a.toppa?.da ?? [0, 1];
        const num = (i) => h('input', { type: 'number', step: 0.1, value: da[i], style: 'width:70px', onchange: (e) => {
          a.toppa = { da: [i === 0 ? Number(e.target.value) : da[0], i === 1 ? Number(e.target.value) : da[1]] };
          this.cambiato(true);
        } });
        sez.append(campo('Toppa: copia il muro spostato di (x, y) quadretti', h('div', { className: 'riga' }, num(0), num(1))));
      }
      sez.append(h('p', { className: 'nota', textContent: `${a.poligono.length} vertici.` }));
      sez.append(h('button', { className: 'pericolo', textContent: 'Elimina area', onclick: () => this.eliminaArea() }));
      el.append(sez);
    } else if (!this.nuovo) {
      el.append(h('p', { className: 'nota', textContent: 'Clicca un\'area sulla mappa (o nella lista) per modificarla.' }));
    }

    const lista = h('div', { className: 'sezione' }, h('h3', { textContent: 'Tutte le aree' }));
    for (const x of [...this.def.aree].sort((p, q) => naturale(p.id, q.id))) {
      const riga = h('div', { className: 'area' + (x.id === this.sel ? ' selezionata' : '') },
        h('span', { className: 'nome', textContent: x.nome }));
      riga.onclick = () => { this.sel = x.id; this.nuovo = null; this.api.aggiornaPannello(); this.api.ridisegna(); };
      lista.append(riga);
    }
    el.append(lista);
  }
}
