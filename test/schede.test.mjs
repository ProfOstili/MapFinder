// node test/schede.test.mjs
import assert from 'node:assert/strict';
import { righeStat, righeOggetto, simboliAzioni, dividiNome } from '../js/schede.js';

const testo = (r) => r.parti.map(([t]) => t).join('');
const grassetti = (r) => r.parti.filter(([, b]) => b).map(([t]) => t.trim());

// Pericolo (come A11): una riga per sezione, esiti rientrati, azioni con il simbolo
{
  const r = righeStat('Furtività +23 (esperto)\nDescrizione Un’immagine sorge,\nemette luce.\nDisattivare Furto CD 22 (addestrato) per ripulire\nCA 19; Temp +6, Rifl +9, Vol +12 PF 50; Immunità colpi critici; Debolezze positivo 5; Resistenze fisico 5 (eccetto tocco fantasma)\nRaggio di Pallidaluce [reaction] (luce, necromanzia) Innesco Una creatura vivente termina il turno; Effetto Un’immagine sorge. Successo Critico La creatura non è influenzata. Successo La creatura subisce 1d8 danni negativi. Fallimento La creatura subisce 1d8+6 danni ed\nè abbagliata.\nFallimento Critico La creatura subisce 2d8+6 danni.\nRoutine (1 azione) L’immagine apre la bocca');
  const voci = r.filter((x) => x.tipo !== 'linea');
  assert.deepEqual(voci.map((x) => grassetti(x)[0]), ['Furtività', 'Descrizione', 'Disattivare', 'CA', 'PF', 'Raggio di Pallidaluce ⤾',
    'Successo Critico', 'Successo', 'Fallimento', 'Fallimento Critico', 'Routine']);
  assert.equal(testo(voci[1]), 'Descrizione Un’immagine sorge, emette luce.');   // a capo del PDF tolti
  assert.deepEqual(grassetti(voci[3]), ['CA', 'Temp', 'Rifl', 'Vol']);
  assert.deepEqual(grassetti(voci[4]), ['PF', 'Immunità', 'Debolezze', 'Resistenze']);
  assert.deepEqual(grassetti(voci[5]), ['Raggio di Pallidaluce ⤾', 'Innesco', 'Effetto']);
  assert.equal(voci[6].tipo, 'esito');
  assert.equal(voci[10].tipo, 'riga');
  assert.ok(r.some((x) => x.tipo === 'linea'));                                    // separatori come nel manuale
}

// Creatura (come il centauro)
{
  const r = righeStat('Percezione +9; scurovisione Lingue Comune, Elfico Abilità Atletica +11, Diplomazia +6 For +4, Des +2, Cos +1, Int +0, Sag +2, Car +1 Oggetti corsaletto, lancia (3) CA 20 (22 con lo scudo alzato), Temp +8, Rifl +9, Vol +9 PF 40 Parare con lo Scudo [reaction] Velocità 12 metri Mischia [one-action] zoccolo +9 (agile), Danni 1d10+4 contundenti Distanza [one-action] lancia +9 (lancio 6 metri), Danni 1d6+4 perforanti Travolgere [three-actions] Media o inferiore, zoccolo, CD 18');
  const voci = r.filter((x) => x.tipo !== 'linea');
  assert.deepEqual(voci.map((x) => grassetti(x)[0]), ['Percezione', 'Lingue', 'Abilità', 'For', 'Oggetti', 'CA', 'PF', 'Parare con lo Scudo ⤾',
    'Velocità', 'Mischia ◆', 'Distanza ◆', 'Travolgere ◆◆◆']);
  assert.deepEqual(grassetti(voci[3]), ['For', 'Des', 'Cos', 'Int', 'Sag', 'Car']);
  assert.deepEqual(grassetti(voci[9]), ['Mischia ◆', 'Danni']);
}

// Nome: "SANGUE DI BELCORRA · COMPLESSO INFESTAZIONE" -> nome e tratti; un secondo nome resta nel nome
assert.deepEqual(dividiNome('SANGUE DI BELCORRA · COMPLESSO INFESTAZIONE'), { nome: 'SANGUE DI BELCORRA', tratti: ['COMPLESSO', 'INFESTAZIONE'] });
assert.deepEqual(dividiNome('MIMNIVIX · RAGNI DEI SOGNI (2)'), { nome: 'MIMNIVIX · RAGNI DEI SOGNI (2)', tratti: [] });
assert.deepEqual(dividiNome('SIGNOR BECCO · UNICA LEGA ANIMA PRIVO DI INTELLETTO').tratti, ['UNICA', 'LEGA ANIMA', 'PRIVO DI INTELLETTO']);
assert.deepEqual(dividiNome('BELCORRA · UNICA'), { nome: 'BELCORRA', tratti: ['UNICA'] });
assert.deepEqual(dividiNome('CULTISTA · NON COMUNE CM MEDIA GHOUL NON MORTO').tratti, ['NON COMUNE', 'CM', 'MEDIA', 'GHOUL', 'NON MORTO']);
assert.deepEqual(righeStat('Morso Perverso [one-action]Requisiti Nella sua ultima azione').at(-1).parti.filter(([, b]) => b).map(([x]) => x), ['Morso Perverso ◆', 'Requisiti']);

// Oggetti: ogni tipo/livello su una riga sua, con nome, livello e prezzo in grassetto
{
  const r = righeOggetto('Recuperi Punti Ferita. Tipo minore; Livello 1; Prezzo 4 mo Guarisce 1d8. Tipo inferiore ; Livello 3; Prezzo 1.200 mo + 14 mo per Volume; Requisiti di Fabbricazione Ferro.');
  assert.deepEqual(r.map((x) => x.tipo), ['riga', 'tipo', 'tipo', 'riga']);
  assert.deepEqual(r.slice(1).map((x) => grassetti(x)[0]), ['Tipo minore; Livello 1; Prezzo 4 mo',
    'Tipo inferiore; Livello 3; Prezzo 1.200 mo + 14 mo per Volume', 'Requisiti di Fabbricazione']);
  assert.equal(testo(r[1]).trim(), 'Tipo minore; Livello 1; Prezzo 4 mo Guarisce 1d8.');
  assert.equal(righeOggetto('Tipo di Drago Arma a Soffio (TS). Un successo qualsiasi').length, 1);
  assert.equal(simboliAzioni('[one-action] Interagire'), '◆ Interagire');
}
console.log('test schede: tutto ok');
{
  const r = righeStat('Abilità Acrobazia +5, Furtività +5 PF 115; Immunità paura Risucchio Vischari recupera 20 PF (in caso di fallimento) Incantesimi Innati Divini CD 22, attacco +14');
  assert.deepEqual(r.map((x) => x.parti.find(([, b]) => b)?.[0]), ['Abilità', 'PF', 'Incantesimi Innati Divini']);
  assert.equal(r.at(-1).parti.map(([x]) => x).join(''), 'Incantesimi Innati Divini CD 22, attacco +14');
  const m = righeStat('Morso Perverso [one-action]Requisiti Nella sua');
  assert.equal(m[0].parti.map(([x]) => x).join(''), 'Morso Perverso ◆ Requisiti Nella sua');
  console.log('test schede (2): tutto ok');
}
