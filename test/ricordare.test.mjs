// node test/ricordare.test.mjs
import assert from 'node:assert/strict';
import { informazioni, falsita } from '../js/ricordare.js';

const nebbia = { nome: 'Nebbia vampirica', tratti: ['NM', 'MEDIA', 'ABERRAZIONE'], voci: [
  [['Percezione', 'b'], [' +9; percezione del sangue (impreciso) 18 metri, scurovisione', '']],
  [['CA', 'b'], [' 20; ', ''], ['Temp', 'b'], [' +8, ', ''], ['Rifl', 'b'], [' +12, ', ''], ['Vol', 'b'], [' +6', '']],
  [['PF', 'b'], [' 35; ', ''], ['Immunità', 'b'], [' precisione; ', ''], ['Debolezze', 'b'], [' fuoco 5; ', ''], ['Resistenze', 'b'], [' fisico 5', '']],
  [['Forma Nebbiosa', 'b'], [' Il corpo è formato da una nebbia rossa. Può passare dalle fessure.', '']],
  [['Velocità', 'b'], [' volare 12 metri', '']],
  [['Mischia', 'b'], [' ◆ tentacolo +12 (agile); ', ''], ['Danni', 'b'], [' 1d8 perforanti', '']],
  [['Prosciugare Sangue', 'b'], [' ⤾ Innesco Una creatura vivente adiacente subisce danni. Effetto La nebbia beve.', '']],
] };

const info = informazioni(nebbia);
const testi = (tipo) => info.filter((i) => i.tipo === tipo).map((i) => i.testo);
// Più note: che cos'è, come si muove, come attacca, le capacità speciali
assert.ok(testi('nota').some((t) => /aberrazione/i.test(t)));
assert.ok(testi('nota').some((t) => /volare 12 metri/.test(t)));
assert.ok(testi('nota').some((t) => /tentacolo/.test(t)));
assert.ok(testi('nota').some((t) => t.startsWith('Forma Nebbiosa: Il corpo è formato da una nebbia rossa.')));
assert.ok(testi('nota').some((t) => /Immunità: precisione/.test(t)));
assert.ok(testi('nota').some((t) => /Resistenze: fisico 5/.test(t)));
// Meno note: debolezze, tiri salvezza migliori e peggiori, inneschi delle reazioni
assert.ok(testi('meno nota').some((t) => /Debolezze: fuoco 5/.test(t)));
assert.ok(testi('meno nota').some((t) => /Volontà/.test(t) && /debole|basso/i.test(t)));
assert.ok(testi('meno nota').some((t) => /Riflessi/.test(t)));
assert.ok(testi('meno nota').some((t) => /Prosciugare Sangue/.test(t) && /Innesco/.test(t)));
// Percezione, CA, PF e le righe tecniche non diventano "informazioni"
assert.ok(!info.some((i) => /^(Percezione|CA|PF)\b/.test(i.testo)));

// Fallimento critico: suggerimenti sbagliati, mai veri
const f = falsita(nebbia);
assert.ok(f.length >= 2);
assert.ok(f.some((t) => /Volontà/.test(t) && /forte|alto/.test(t)));   // il TS peggiore spacciato per il migliore
assert.ok(!f.some((t) => /debole al fuoco/.test(t)));
console.log('ricordare: ok');
