import assert from 'node:assert/strict';
import { scadenza, aggiornaCalendario, daMostrare, chiudiAvviso, rinvia, fase, segni } from '../js/quest.js';
import { impostaQuest } from '../js/sessione.js';

const G = 1440, h = (g, o) => (g - 1) * G + o * 60;
assert.equal(scadenza(h(3, 21), { ora: 8 }), h(4, 8));
assert.equal(scadenza(h(4, 1), { ora: 8 }), h(4, 8), "dopo mezzanotte: lo stesso mattino");
assert.equal(scadenza(h(3, 8), { ora: 8, giorni: 1 }), h(5, 8));
assert.equal(scadenza(100), 100);

const quest = [
  { id: 'a', titolo: 'A', avvio: [{ se: [{ mappa: 'm', area: 'A1' }], ora: 9 }], luoghi: [
    { mappa: 'm', area: 'A1', tipo: 'inizio' }, { mappa: 'm', area: 'A2', tipo: 'fine' }, { mappa: 'm', area: 'A2', tipo: 'tappa' }],
  promemoria: [{ id: 'x', se: [{ quest: 'a', stato: ['affidata'] }], ora: 8, giorni: 1, soloSe: ['affidata'] }] },
  { id: 'b', titolo: 'B', avvio: [{ se: [{ quest: 'a', stato: ['completata'] }], ora: 7 }, { se: [{ voce: 'v' }], giorni: 3, ora: 7 }] },
  { id: 'c', titolo: 'C', avvio: [{ data: { giorno: 3, ora: 18 } }] },
];
const stato = { mappe: { m: { rivelate: [] } }, sessione: { fatte: {} } };
const passa = (m) => aggiornaCalendario(stato, quest, m);
const chiavi = (l) => l.map((e) => e.chiave);

// a data fissa: prevista, poi arrivata; una sola volta
assert.deepEqual(chiavi(passa(h(3, 10)).innescati), ['c']);
assert.equal(fase(stato, quest[2]), 'prevista');
assert.deepEqual(chiavi(passa(h(3, 21)).arrivati), ['c']);
assert.deepEqual(passa(h(3, 22)), { innescati: [], arrivati: [], cambiato: false });
assert.deepEqual(chiavi(daMostrare(stato, quest)), ['c']);
rinvia(stato, 'c', h(3, 22));
assert.deepEqual(chiavi(daMostrare(stato, quest)), []);
passa(h(4, 1));
assert.equal(stato.calendarioQuest.c.alle, h(4, 22), 'il rinvio resta');
passa(h(4, 22));
chiudiAvviso(stato, 'c');
assert.equal(fase(stato, quest[2]), 'arrivata');
assert.deepEqual(chiavi(daMostrare(stato, quest)), []);

// visita di una stanza, annullata e rifatta
stato.mappe.m.rivelate.push('A1');
assert.deepEqual(chiavi(passa(h(5, 1)).innescati), ['a']);
stato.mappe.m.rivelate.pop();
passa(h(5, 2));
assert.equal(fase(stato, quest[0]), 'futura');
stato.mappe.m.rivelate.push('A1');
passa(h(5, 3));
assert.deepEqual(chiavi(passa(h(5, 9)).arrivati), ['a']);

// promemoria solo da affidata; affidare chiude l'avviso
impostaQuest(stato, 'a', 'affidata');
assert.deepEqual(chiavi(passa(h(5, 10)).innescati), ['a:x']);
assert.equal(stato.calendarioQuest['a:x'].alle, h(7, 8));
assert.deepEqual(daMostrare(stato, quest), []);
assert.deepEqual(segni(stato, quest, { mappa: 'm', area: 'A1' }), []);
assert.deepEqual(segni(stato, quest, { mappa: 'm', area: 'A2' }).map((s) => s.tipo), ['fine', 'tappa']);

// tra due inneschi (il secondo diventa vero dopo) vince il più vicino
stato.sessione.fatte.v = true;
passa(h(5, 11));
assert.equal(stato.calendarioQuest.b.alle, h(9, 7));
impostaQuest(stato, 'a', 'completata');
passa(h(7, 12));
assert.equal(stato.calendarioQuest['a:x'], undefined);
assert.equal(stato.calendarioQuest.b.alle, h(8, 7), 'contato da quando la prima è finita');
assert.deepEqual(segni(stato, quest, { mappa: 'm', area: 'A2' }).map((s) => s.tipo), ['tappa']);

// luogo "attesa": il segno c'è solo mentre la quest è disponibile o in corso
{
  const q = [{ id: 'p', titolo: 'P', avvio: [{ se: [{ mappa: 'm', area: 'Z' }], giorni: 0, ora: 8 }], luoghi: [{ mappa: 'o', area: 'L1', tipo: 'tappa', attesa: true }] }];
  const s = { mappe: { m: { rivelate: [] } } }, n = () => segni(s, q, { mappa: 'o', area: 'L1' }).length;
  assert.equal(n(), 0);
  s.mappe.m.rivelate.push('Z');
  aggiornaCalendario(s, q, 0); assert.equal(n(), 0);
  aggiornaCalendario(s, q, 480); assert.equal(n(), 1);
  impostaQuest(s, 'p', 'affidata'); assert.equal(n(), 1);
  impostaQuest(s, 'p', 'completata'); assert.equal(n(), 0);
}
console.log('test quest: tutto ok');
