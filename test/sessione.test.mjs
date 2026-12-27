// Test del modulo puro js/sessione.js. Uso: node test/sessione.test.mjs
import assert from 'node:assert/strict';
import { assicuraSessione, spunta, conteggio, grassetti, statoQuest, impostaQuest, unisciDiario, appuntiQuest, scriviAppunti } from '../js/sessione.js';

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
// quest della campagna: si uniscono al diario e le loro spunte restano quando cambia sessione
const campagna = { quest: [{ id: 'm', avvio: [{ se: [{ voce: 'A20' }] }] }], pagine: [{ titolo: 'M', gruppo: 'Quest', quest: 'm', blocchi: [{ voci: [{ id: 'm-1', testo: 'x' }] }] }] };
const unito = unisciDiario(diario, campagna);
assert.equal(unito.pagine.length, 3);
assert.equal(unito.quest.length, 1);
assert.equal(unisciDiario(null, null), null);
assert.equal(unisciDiario(null, campagna).id, 'quest');
assert.equal(unisciDiario(diario, null).quest, undefined);
const st2 = {};
for (const v of ['A19', 'A20', 'm-1']) spunta(st2, unito, v, true);
assert.deepEqual(assicuraSessione(st2, { ...unito, id: 'due' }).fatte, { A20: true, 'm-1': true });
// appunti: valgono quelli dei dati finché il master non scrive; cancellati restano vuoti; durano oltre la sessione
const qa = { id: 'm', appunti: 'iniziale' };
assert.equal(appuntiQuest(st2, qa), 'iniziale');
assert.equal(appuntiQuest(st2, { id: 'n' }), '');
scriviAppunti(st2, 'm', 'vivo');
assicuraSessione(st2, { ...unito, id: 'tre' });
assert.equal(appuntiQuest(st2, qa), 'vivo');
scriviAppunti(st2, 'm', '');
assert.equal(appuntiQuest(st2, qa), '');
console.log('test sessione: tutto ok');
