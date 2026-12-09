// node test/bottino.test.mjs
import assert from 'node:assert/strict';
import { percentualeVendita, vendi, aggiungiManuale, assicuraBottino } from '../js/bottino.js';

// Regole: metà del Prezzo; gemme, oggetti d'arte e materie prime a prezzo intero (Manuale di gioco pag. 512)
assert.equal(percentualeVendita({ nome: 'pozione guaritrice minore' }), 50);
assert.equal(percentualeVendita({ nome: 'gemma di ametista' }), 100);
assert.equal(percentualeVendita({ nome: "oggetto d'arte: calice d'argento" }), 100);
assert.equal(percentualeVendita({ nome: 'lingotto di ferro freddo' }), 100);
assert.equal(percentualeVendita({ nome: 'gemma della paura', livello: 4 }), 50);   // oggetto magico, non una gemma da vendere

{
  const stato = { bottino: [
    { chiave: 'a', nome: 'freccia', quantita: 10, chi: 'Kyra' },
    { chiave: 'b', nome: 'spada', chi: 'Kyra' },
  ] };
  assert.equal(vendi(stato, 'a', 4), 4);
  assert.equal(stato.bottino.find((b) => b.chiave === 'a').quantita, 6);
  assert.equal(vendi(stato, 'a', 99), 6);           // non si vende più di quanto c'è
  assert.equal(stato.bottino.some((b) => b.chiave === 'a'), false);
  assert.equal(vendi(stato, 'b', 1), 1);
  assert.equal(stato.bottino.length, 0);
  assert.equal(vendi(stato, 'zzz', 1), 0);
}

{
  const stato = {};
  const v = aggiungiManuale(stato, { nome: 'corda', livello: 0, prezzo: '5 ma', catalogo: 'corda' }, 2, 'Kyra', 'otari');
  assert.equal(v.origine, 'manuale');
  assert.equal(v.chi, 'Kyra');
  assert.equal(v.quantita, 2);
  assert.equal(v.catalogo, 'corda');
  assert.equal(v.identificato, true);
  assert.match(v.chiave, /^manuale\//);
  const w = aggiungiManuale(stato, { nome: 'corda' }, 1, 'Kyra', 'otari');
  assert.notEqual(v.chiave, w.chiave);
  assert.equal(w.quantita, undefined);              // un pezzo solo: niente "(1)"
  assert.equal(assicuraBottino(stato).length, 2);
}
console.log('test bottino: tutto ok');
