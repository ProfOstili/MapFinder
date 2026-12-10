// node test/porte.test.mjs
import assert from 'node:assert/strict';
import { agganciaPorta, clicPorta, assicuraPorte, porteVisibili } from '../js/porte.js';

// La porta si aggancia al bordo di quadretto più vicino, con il verso giusto
assert.deepEqual(agganciaPorta([5.1, 3.6]), { x: 5, y: 3.5, v: true });     // vicino alla linea verticale x=5
assert.deepEqual(agganciaPorta([7.4, 2.95]), { x: 7.5, y: 3, v: false });   // vicino alla linea orizzontale y=3

{
  const s = {};
  assert.equal(clicPorta(s, 'livello1', [5.1, 3.6]), 'aggiunta');
  const porte = assicuraPorte(s, 'livello1');
  assert.equal(porte.length, 1);
  assert.equal(porte[0].aperta, false);
  assert.equal(clicPorta(s, 'livello1', [5.0, 3.4]), 'aperta');            // clic sulla stessa porta: si apre
  assert.equal(porte[0].aperta, true);
  assert.equal(clicPorta(s, 'livello1', [4.95, 3.5]), 'chiusa');
  assert.equal(clicPorta(s, 'livello1', [5, 3.5], { togli: true }), 'tolta');
  assert.equal(assicuraPorte(s, 'livello1').length, 0);
  assert.equal(clicPorta(s, 'livello1', [9, 9], { togli: true }), null);   // niente da togliere
}

// Sulla TV solo le porte accanto a una parte scoperta (aree rivelate o pennello)
{
  const def = { aree: [
    { id: 'A1', tipo: 'stanza', poligono: [[0, 0], [5, 0], [5, 5], [0, 5]] },
    { id: 'A2', tipo: 'stanza', poligono: [[5, 0], [10, 0], [10, 5], [5, 5]] },
  ] };
  const porte = [{ id: 'p1', x: 5, y: 2.5, v: true, aperta: false },   // tra A1 e A2
                 { id: 'p2', x: 7.5, y: 5, v: false, aperta: true },   // sotto A2
                 { id: 'p3', x: 20.5, y: 20, v: false, aperta: false }];
  const sm = { rivelate: ['A1'], ultimoCambio: { A1: 1 }, tratti: [], seq: 1 };
  assert.deepEqual(porteVisibili(porte, def, sm).map((p) => p.id), ['p1']);
  // Il pennello scopre la zona della terza porta, poi la ricopre
  sm.tratti.push({ m: 'r', r: 1.5, p: [[20.5, 19.5]], s: 2 });
  assert.deepEqual(porteVisibili(porte, def, sm).map((p) => p.id), ['p1', 'p3']);
  sm.tratti.push({ m: 'c', r: 3, p: [[20.5, 20]], s: 3 });
  assert.deepEqual(porteVisibili(porte, def, sm).map((p) => p.id), ['p1']);
  // A1 nascosta di nuovo dopo il pennello: la porta p1 sparisce
  sm.rivelate = []; sm.ultimoCambio.A1 = 4;
  assert.deepEqual(porteVisibili(porte, def, sm).map((p) => p.id), []);
}
console.log('porte: ok');

// Trovare, girare, spostare e togliere una porta
import { trovaPorta, giraPorta, spostaPorta, togliPorta } from '../js/porte.js';
{
  const s = {};
  clicPorta(s, 'm', [5.1, 3.6]);                                   // verticale in (5, 3.5)
  const p = trovaPorta(s, 'm', [5.2, 3.4]);
  assert.ok(p);
  assert.equal(trovaPorta(s, 'm', [8, 8]), undefined);
  giraPorta(p);                                                     // orizzontale, sempre sul bordo dei quadretti
  assert.deepEqual([p.x, p.y, p.v], [5.5, 3, false]);
  giraPorta(p);                                                     // e si torna com'era
  assert.deepEqual([p.x, p.y, p.v], [5, 3.5, true]);
  spostaPorta(p, [7.4, 2.95]);                                      // trascinata: si riaggancia con il verso giusto
  assert.deepEqual([p.x, p.y, p.v], [7.5, 3, false]);
  togliPorta(s, 'm', p.id);
  assert.equal(assicuraPorte(s, 'm').length, 0);
}
console.log('porte (gira/sposta): ok');
