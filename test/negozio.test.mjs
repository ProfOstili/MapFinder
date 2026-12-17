// Test del modulo puro js/negozio.js. Uso: node test/negozio.test.mjs
import assert from 'node:assert/strict';
import {
  CATEGORIE, assicuraNegozio, numeroSettimana, estraiMerce, aggiornaSettimana, nuovaMerce, merceInVendita,
  ordinabili, giorniConsegna, prezzoOrdineMr, testoPrezzo, compra, ordina, ordiniDaAvvisare, consegna, annullaOrdine,
} from '../js/negozio.js';

// Generatore deterministico (LCG) per test ripetibili.
function lcg(seme = 1) {
  let s = seme;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

const negozi = [
  { id: 'piccolo', nome: 'Bottega', area: 'L1', livello: 2, categorie: ['pozioni', 'equipaggiamento'] },
  { id: 'grande', nome: 'Emporio', area: 'L2', livello: 5, categorie: ['pozioni', 'magici', 'equipaggiamento'] },
];
const oggetti = [
  { id: 'corda', nome: 'Corda', variante: null, livello: 0, prezzo: '5 ma', prezzoMr: 50, categoria: 'equipaggiamento', monouso: false, base: true, negozi: ['piccolo', 'grande'], ordinabile: ['piccolo', 'grande'], scheda: 's1' },
];
for (let l = 1; l <= 10; l++) {
  oggetti.push({ id: `pozione-${l}`, nome: `Pozione ${l}`, variante: null, livello: l, prezzo: `${l * 10} mo`, prezzoMr: l * 1000, categoria: 'pozioni', monouso: true, base: false, negozi: ['piccolo', 'grande'], ordinabile: ['piccolo', 'grande'], scheda: 's2' });
}
for (let l = 1; l <= 9; l++) {
  oggetti.push({ id: `anello-${l}`, nome: `Anello ${l}`, variante: null, livello: l, prezzo: `${l * 100} mo`, prezzoMr: l * 10000, categoria: 'magici', monouso: false, base: false, negozi: l <= 5 ? ['grande'] : [], ordinabile: ['grande'], scheda: 's3' });
}
oggetti.push({ id: 'anello-15', nome: 'Anello 15', variante: null, livello: 15, prezzo: '9.000 mo', prezzoMr: 900000, categoria: 'magici', monouso: false, base: false, negozi: [], ordinabile: ['grande', 'piccolo'], scheda: 's3' });
const catalogo = { negozi, oggetti, schede: {} };
const rotanti = (n) => oggetti.filter((o) => !o.base && o.negozi.includes(n));
const tempo = (minuti) => ({ dataIniziale: '4721-04-01', minuti, velocita: 5, mostraSuTV: true });
const statoNuovo = () => ({ tempo: tempo(480), bottino: [] });

// categorie
assert.equal(CATEGORIE.length, 11);
assert.deepEqual(CATEGORIE.map((c) => c.id), ['armi', 'armature', 'munizioni', 'pozioni', 'alchemici', 'pergamene', 'bacchette', 'talismani', 'rune', 'magici', 'equipaggiamento']);

// assicuraNegozio su uno stato vecchio
assert.deepEqual(assicuraNegozio({}), { settimana: null, merce: [], ordini: [], limiteOrdini: 10 });

// numeroSettimana: Votodì 1 Gozran e Soledì 4 Gozran stessa settimana, Lunadì 5 Gozran la successiva
const w = numeroSettimana(tempo(0));
assert.equal(numeroSettimana(tempo(3 * 1440 + 1439)), w);
assert.equal(numeroSettimana(tempo(4 * 1440)), w + 1);

// estraiMerce
{
  const merce = estraiMerce(catalogo, lcg(7));
  for (const n of negozi) {
    const qui = merce.filter((m) => m.negozio === n.id);
    assert.equal(qui.length, Math.min(6 + n.livello, rotanti(n.id).length), `conteggio ${n.id}`);
    assert.equal(new Set(qui.map((m) => m.id)).size, qui.length, `ripetuti ${n.id}`);
    for (const m of qui) {
      const o = oggetti.find((x) => x.id === m.id);
      assert.equal(o.base, false);
      if (o.monouso) assert.ok(m.quantita >= 1 && m.quantita <= 4); else assert.equal(m.quantita, 1);
    }
  }
  // i livelli bassi escono più spesso
  const rnd = lcg(3); let somma = 0, conta = 0;
  for (let i = 0; i < 200; i++) for (const m of estraiMerce(catalogo, rnd)) if (m.negozio === 'piccolo') { somma += oggetti.find((x) => x.id === m.id).livello; conta++; }
  const mediaPool = rotanti('piccolo').reduce((s, o) => s + o.livello, 0) / rotanti('piccolo').length;
  assert.ok(somma / conta < mediaPool, `media estratta ${somma / conta} non minore di ${mediaPool}`);
}

// aggiornaSettimana
{
  const s = statoNuovo();
  assert.equal(aggiornaSettimana(s, catalogo, s.tempo, lcg(1)), true);
  const prima = JSON.stringify(s.negozio.merce);
  assert.equal(aggiornaSettimana(s, catalogo, s.tempo, lcg(2)), false);
  assert.equal(JSON.stringify(s.negozio.merce), prima);
  s.tempo.minuti += 3 * 7 * 1440;
  assert.equal(aggiornaSettimana(s, catalogo, s.tempo, lcg(2)), true);
  assert.equal(aggiornaSettimana(s, catalogo, s.tempo, lcg(3)), false);
  const dopo = JSON.stringify(s.negozio.merce);
  s.tempo.minuti -= 2 * 7 * 1440;                 // orologio riportato indietro
  assert.equal(aggiornaSettimana(s, catalogo, s.tempo, lcg(4)), false);
  assert.equal(JSON.stringify(s.negozio.merce), dopo);
  nuovaMerce(s, catalogo, s.tempo, lcg(9));
  assert.equal(s.negozio.settimana, numeroSettimana(s.tempo));
}

// merceInVendita
{
  const s = statoNuovo();
  const n = assicuraNegozio(s);
  n.merce = [{ id: 'pozione-1', negozio: 'piccolo', quantita: 2 }, { id: 'pozione-2', negozio: 'piccolo', quantita: 0 },
    { id: 'sparito', negozio: 'piccolo', quantita: 3 }];
  const v = merceInVendita(catalogo, n);
  assert.ok(v.some((r) => r.oggetto.id === 'corda' && r.negozio.id === 'piccolo' && r.quantita === null));
  assert.ok(v.some((r) => r.oggetto.id === 'corda' && r.negozio.id === 'grande'));
  assert.ok(v.some((r) => r.oggetto.id === 'pozione-1' && r.quantita === 2));
  assert.ok(!v.some((r) => r.oggetto.id === 'pozione-2'));
  assert.ok(!v.some((r) => r.oggetto?.id === 'sparito'));

  // ordinabili
  n.limiteOrdini = 10;
  const ord = ordinabili(catalogo, n);
  assert.ok(!ord.some((r) => r.oggetto.id === 'anello-15'), 'oltre il limite');
  assert.ok(!ord.some((r) => r.oggetto.id === 'pozione-1'), 'già in vendita');
  assert.ok(!ord.some((r) => r.oggetto.id === 'corda'), 'merce base in vendita');
  assert.ok(ord.some((r) => r.oggetto.id === 'anello-9'));
  n.limiteOrdini = 20;
  const a15 = ordinabili(catalogo, n).find((r) => r.oggetto.id === 'anello-15');
  assert.deepEqual(a15.negozi.map((x) => x.id), ['grande', 'piccolo']);
}

// consegna e prezzi
assert.equal(giorniConsegna(5, () => 0), 1);
assert.equal(giorniConsegna(5, () => 0.99), 4);
assert.equal(giorniConsegna(6, () => 0), 7);
assert.equal(prezzoOrdineMr(1000), 1100);
assert.equal(testoPrezzo(1100), '11 mo');

// compra
{
  const s = statoNuovo();
  const n = assicuraNegozio(s);
  n.merce = [{ id: 'pozione-1', negozio: 'piccolo', quantita: 3 }];
  const v1 = compra(s, catalogo, { id: 'pozione-1', negozio: 'piccolo' }, 2, 'Kyra');
  assert.equal(n.merce[0].quantita, 1);
  assert.ok(v1.chiave.startsWith('acquisto/'));
  assert.equal(v1.origine, 'acquisto'); assert.equal(v1.identificato, true); assert.equal(v1.chi, 'Kyra');
  assert.equal(v1.quantita, 2); assert.equal(v1.area, 'L1'); assert.equal(v1.mappa, 'otari'); assert.equal(v1.catalogo, 'pozione-1');
  const v2 = compra(s, catalogo, { id: 'pozione-1', negozio: 'piccolo' }, 1, 'Kyra');
  assert.notEqual(v1.chiave, v2.chiave);
  assert.equal(s.bottino.length, 2);
  assert.equal(compra(s, catalogo, { id: 'pozione-1', negozio: 'piccolo' }, 1, 'Kyra'), null, 'esaurito');
  assert.equal(s.bottino.length, 2);
  const corda = compra(s, catalogo, { id: 'corda', negozio: 'grande' }, 5, 'Quinn');
  assert.equal(corda.quantita, 5);
}

// ordini
{
  const s = statoNuovo();
  const o = ordina(s, oggetti.find((x) => x.id === 'anello-9'), negozi[1], 'Kyra', 1000, 7);
  assert.equal(o.arrivoA, 1000 + 7 * 1440);
  assert.equal(o.prezzo, testoPrezzo(prezzoOrdineMr(90000)));
  assert.equal(ordiniDaAvvisare(s, o.arrivoA - 1).length, 0);
  assert.equal(ordiniDaAvvisare(s, o.arrivoA).length, 1);
  o.avvisato = true;
  assert.equal(ordiniDaAvvisare(s, o.arrivoA + 5000).length, 0);
  // consegna anche se l'oggetto non è più nel catalogo
  const senza = { ...catalogo, oggetti: oggetti.filter((x) => x.id !== 'anello-9') };
  const voce = consegna(s, senza, o.id);
  assert.equal(o.consegnato, true);
  assert.equal(voce.nome, 'Anello 9'); assert.equal(voce.chi, 'Kyra'); assert.equal(s.bottino.length, 1);
  const o2 = ordina(s, oggetti.find((x) => x.id === 'anello-8'), negozi[1], 'Quinn', 0, 7);
  annullaOrdine(s, o2.id);
  assert.ok(!s.negozio.ordini.some((x) => x.id === o2.id));
}

// Prezzi con decimali (ordini +10%) letti dal totale del bottino
{
  const { valoreInMo } = await import('../js/bottino.js');
  assert.ok(Math.abs(valoreInMo(testoPrezzo(prezzoOrdineMr(440))) - 4.84) < 1e-9);
  assert.equal(valoreInMo('1.358,02 mo'), 1358.02);
  assert.equal(valoreInMo('1.000 mo'), 1000);
  assert.equal(valoreInMo('5 ma'), 0.5);
}

// Lo stesso oggetto venduto in più negozi: una riga sola, con le copie sommate
{
  const { raggruppaPerOggetto } = await import('../js/negozio.js');
  const spada = { id: 'spada' }, pozione = { id: 'pozione' };
  const g = raggruppaPerOggetto([
    { oggetto: pozione, negozio: { id: 'a', nome: 'A' }, quantita: 2 },
    { oggetto: spada, negozio: { id: 'a', nome: 'A' }, quantita: null },
    { oggetto: pozione, negozio: { id: 'b', nome: 'B' }, quantita: 3 },
  ]);
  assert.equal(g.length, 2);
  const p = g.find((x) => x.oggetto === pozione);
  assert.equal(p.quantita, 5);
  assert.deepEqual(p.righe.map((r) => r.negozio.id), ['a', 'b']);
  assert.equal(g.find((x) => x.oggetto === spada).quantita, null);   // sempre disponibile: niente numero
  const misto = raggruppaPerOggetto([{ oggetto: spada, negozio: { id: 'a' }, quantita: 1 }, { oggetto: spada, negozio: { id: 'b' }, quantita: null }]);
  assert.equal(misto[0].quantita, null);                              // se un negozio ne ha sempre, non c'è un limite
}

console.log('test negozio: tutto ok');
