// node test/porte.test.mjs
import assert from 'node:assert/strict';
import { assicuraPorte, aggancia, nuovaPorta, trovaPorta, spostaPorta, spostaEstremo, togliPorta, porteVisibili } from '../js/porte.js';

// Aggancio a quarti di quadretto: le porte delle mappe non stanno sempre sulle linee della griglia
assert.deepEqual(aggancia([5.13, 3.6]), [5.25, 3.5]);

{
  const s = {};
  // Porta larga due quadretti, tracciata un po' storta: viene raddrizzata in orizzontale
  const p = nuovaPorta(s, 'm', [10.1, 7.55], [12.05, 7.6]);
  assert.deepEqual([p.a, p.b], [[10, 7.5], [12, 7.5]]);
  assert.equal(p.aperta, false);
  assert.equal(nuovaPorta(s, 'm', [3, 3], [3.1, 3.05]), null);       // troppo corta: era un clic
  // Verticale
  const q = nuovaPorta(s, 'm', [20.5, 1], [20.4, 2.9]);
  assert.deepEqual([q.a, q.b], [[20.5, 1], [20.5, 3]]);

  // Trovarla: vicino al segmento; vicino a un capo dice quale
  assert.equal(trovaPorta(s, 'm', [11, 7.7]).porta, p);
  assert.equal(trovaPorta(s, 'm', [11, 7.7]).estremo, null);
  assert.equal(trovaPorta(s, 'm', [12.1, 7.5]).estremo, 'b');
  assert.equal(trovaPorta(s, 'm', [11, 9]), null);

  // Spostarla tutta, allungarla da un capo
  spostaPorta(p, [0.5, -0.27]);
  assert.deepEqual([p.a, p.b], [[10.5, 7.25], [12.5, 7.25]]);
  spostaEstremo(p, 'b', [13.1, 7.3]);
  assert.deepEqual(p.b, [13, 7.25]);

  togliPorta(s, 'm', p.id);
  assert.equal(assicuraPorte(s, 'm').length, 1);
}

// Le porte segnate con il sistema di prima (x, y, v) si convertono da sole
{
  const s = { porte: { m: [{ id: 'x', x: 5, y: 3.5, v: true, aperta: true }, { id: 'y', x: 7.5, y: 3, v: false, aperta: false }] } };
  const porte = assicuraPorte(s, 'm');
  assert.deepEqual(porte.map((p) => [p.a, p.b, p.aperta]), [[[5, 3], [5, 4], true], [[7, 3], [8, 3], false]]);
  assert.ok(!('x' in porte[0]));
}

// Sulla TV solo le porte accanto a una parte scoperta (aree rivelate o pennello)
{
  const def = { aree: [
    { id: 'A1', tipo: 'stanza', poligono: [[0, 0], [5, 0], [5, 5], [0, 5]] },
    { id: 'A2', tipo: 'stanza', poligono: [[5, 0], [10, 0], [10, 5], [5, 5]] },
  ] };
  const porte = [{ id: 'p1', a: [5, 2], b: [5, 3], aperta: false },
                 { id: 'p2', a: [7, 5], b: [8, 5], aperta: true },
                 { id: 'p3', a: [20, 20], b: [21, 20], aperta: false }];
  const sm = { rivelate: ['A1'], ultimoCambio: { A1: 1 }, tratti: [], seq: 1 };
  assert.deepEqual(porteVisibili(porte, def, sm).map((p) => p.id), ['p1']);
  sm.tratti.push({ m: 'r', r: 1.5, p: [[20.5, 19.5]], s: 2 });
  assert.deepEqual(porteVisibili(porte, def, sm).map((p) => p.id), ['p1', 'p3']);
  sm.tratti.push({ m: 'c', r: 3, p: [[20.5, 20]], s: 3 });
  assert.deepEqual(porteVisibili(porte, def, sm).map((p) => p.id), ['p1']);
  sm.rivelate = []; sm.ultimoCambio.A1 = 4;
  assert.deepEqual(porteVisibili(porte, def, sm).map((p) => p.id), []);
}
console.log('porte: ok');
