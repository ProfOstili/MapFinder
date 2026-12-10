// node test/iniziativa.test.mjs
import assert from 'node:assert/strict';
import { assicuraIniziativa, aggiungiPersonaggi, aggiungiMostri, ordinati, inizia, avanti, togli,
  imposta, vistaTV, modPercezione, finisci } from '../js/iniziativa.js';

// Percezione dalla scheda del Bestiario (meno tipografico compreso)
assert.equal(modPercezione({ voci: [[['Percezione', 'b'], [' +9; scurovisione', '']]] }), 9);
assert.equal(modPercezione({ voci: [[['Percezione', 'b'], [' –1', '']]] }), -1);
assert.equal(modPercezione({ voci: [] }), 0);

{
  const s = {};
  const ini = assicuraIniziativa(s);
  assert.deepEqual(ini.voci, []);
  aggiungiPersonaggi(s, ['Kyra', 'Ezren']);
  aggiungiPersonaggi(s, ['Kyra']);                       // niente doppioni
  assert.equal(ini.voci.length, 2);
  assert.equal(ini.voci[0].valore, null);                // il giocatore tira: valore da scrivere

  let tiri = [10, 15, 3];
  aggiungiMostri(s, { nome: 'Goblin', chiave: 'b1-goblin', perc: 2 }, 3, () => tiri.shift());
  assert.deepEqual(ini.voci.slice(2).map((v) => [v.nome, v.valore, v.svelato]),
    [['Goblin 1', 12, false], ['Goblin 2', 17, false], ['Goblin 3', 5, false]]);
  aggiungiMostri(s, { nome: 'Goblin', chiave: 'b1-goblin', perc: 2 }, 1, () => 1);
  assert.equal(ini.voci.at(-1).nome, 'Goblin 4');        // la numerazione continua
  aggiungiMostri(s, { nome: 'Orco' }, 1, () => 7);       // mostro libero, senza scheda
  assert.equal(ini.voci.at(-1).nome, 'Orco');
  assert.equal(ini.voci.at(-1).valore, 7);

  const kyra = ini.voci[0], ezren = ini.voci[1];
  imposta(s, kyra.id, { valore: 17 });
  imposta(s, ezren.id, { valore: 20 });
  // A parità il mostro agisce prima del personaggio (Manuale di gioco)
  assert.deepEqual(ordinati(s).map((v) => v.nome), ['Ezren', 'Goblin 2', 'Kyra', 'Goblin 1', 'Orco', 'Goblin 3', 'Goblin 4']);

  // Prima dell'inizio la TV non mostra nulla
  assert.equal(vistaTV(s), null);
  inizia(s);
  assert.equal(ini.corrente, ezren.id);
  assert.equal(ini.round, 1);
  let tv = vistaTV(s);
  assert.equal(tv.round, 1);
  assert.deepEqual(tv.righe.slice(0, 3).map((r) => [r.nome, r.corrente]), [['Ezren', true], ['???', false], ['Kyra', false]]);
  assert.ok(!('valore' in tv.righe[0]));                 // ai giocatori non arrivano i valori

  const g2 = ini.voci.find((v) => v.nome === 'Goblin 2');
  imposta(s, g2.id, { svelato: true });
  assert.equal(vistaTV(s).righe[1].nome, 'Goblin 2');

  for (let i = 0; i < 7; i++) avanti(s);                 // un giro completo
  assert.equal(ini.round, 2);
  assert.equal(ini.corrente, ezren.id);

  avanti(s);                                             // tocca a Goblin 2
  togli(s, g2.id);                                       // muore nel suo turno: passa al successivo
  assert.equal(ini.corrente, kyra.id);
  assert.equal(ini.voci.some((v) => v.id === g2.id), false);

  // Chi non ha ancora un valore va in fondo
  aggiungiPersonaggi(s, ['Seelah']);
  assert.equal(ordinati(s).at(-1).nome, 'Seelah');

  s.iniziativa.sottoOra = true;
  assert.equal(vistaTV(s).sottoOra, true);           // la TV sa dove mettere l'elenco
  finisci(s);
  assert.equal(s.iniziativa.sottoOra, true);          // la scelta resta per lo scontro dopo
  assert.deepEqual(assicuraIniziativa(s).voci, []);
  assert.equal(vistaTV(s), null);
}
console.log('iniziativa: ok');
