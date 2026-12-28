// node test/ping.test.mjs
import assert from 'node:assert/strict';
import { DURATA_PING, disegnaPing, alBordo } from '../js/ping.js';

const ctx = new Proxy({}, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, v) => { o[k] = v; return true; } });
assert.equal(disegnaPing(ctx, 0, 0, -8, 30), true);               // fotogramma datato prima del ping: non va perso
assert.equal(disegnaPing(ctx, 0, 0, 0, 30), true);
assert.equal(disegnaPing(ctx, 0, 0, DURATA_PING, 30), true);
assert.equal(disegnaPing(ctx, 0, 0, DURATA_PING + 1, 30), false);  // finito
// Fuori dallo schermo: sul bordo, con la direzione
assert.deepEqual(alBordo(10, 20, 100, 80, 15), { x: 10, y: 20, angolo: null });
assert.deepEqual(alBordo(500, 40, 100, 80, 15), { x: 85, y: 40, angolo: 0 });
assert.deepEqual(alBordo(50, -300, 100, 80, 15), { x: 50, y: 15, angolo: -Math.PI / 2 });
console.log('ping: ok');
