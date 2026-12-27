// Test del modulo puro js/sessione.js. Uso: node test/sessione.test.mjs
import assert from 'node:assert/strict';
import { assicuraSessione, spunta, conteggio, grassetti, statoQuest, impostaQuest } from '../js/sessione.js';

const diario = { id: 'uno', pagine: [
  { titolo: 'Ordine', blocchi: [{ voci: [{ id: 'A19', testo: 'x' }, { id: 'A20', testo: 'y' }] }] },
  { titolo: 'Stanze', blocchi: [{ testo: 'solo testo' }, { voci: [{ id: 'A19', testo: 'x lungo' }] }] },
] };
const stato = {};
const s = assicuraSessione(stato, diario);
assert.deepEqual(s, { id: 'uno', pagina: 0, fatte: {} });

// la stessa voce su due pagine si barra insieme
spunta(stato, diario, 'A19', true);
assert.deepEqual(conteggio(stato, diario, 0), { fatte: 1, totale: 2 });
assert.deepEqual(conteggio(stato, diario, 1), { fatte: 1, totale: 1 });
spunta(stato, diario, 'A19', false);
assert.deepEqual(stato.sessione.fatte, {});

// stessa sessione: spunte e pagina restano; pagina fuori elenco riportata dentro
spunta(stato, diario, 'A20', true); stato.sessione.pagina = 9;
assert.equal(assicuraSessione(stato, diario).pagina, 1);
assert.equal(stato.sessione.fatte.A20, true);
// diario di una nuova sessione: si riparte da zero
assert.deepEqual(assicuraSessione(stato, { ...diario, id: 'due' }), { id: 'due', pagina: 0, fatte: {} });

assert.deepEqual(grassetti('**A19 Studio** e poi'), [['A19 Studio', true], [' e poi', false]]);
assert.deepEqual(grassetti('niente'), [['niente', false]]);
// stato delle quest: predefinito "da affidare", resta quando cambia sessione
assert.equal(statoQuest(stato, 'q1'), 'da-affidare');
impostaQuest(stato, 'q1', 'affidata');
assicuraSessione(stato, { ...diario, id: 'tre' });
assert.equal(statoQuest(stato, 'q1'), 'affidata');
assert.throws(() => impostaQuest(stato, 'q1', 'boh'));
console.log('test sessione: tutto ok');
