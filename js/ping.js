// Ping: cerchi rossi che pulsano su un punto della mappa, per indicarlo ai giocatori.
// Usato dal master (sulla sua mappa) e dalla TV.

export const DURATA_PING = 3500;   // millisecondi

// Un punto fuori dallo schermo (w × h) si riporta sul bordo, a "margine" pixel, con l'angolo verso cui si trova.
// Dentro lo schermo resta dov'è e angolo è null.
export function alBordo(x, y, w, h, margine) {
  if (x >= 0 && y >= 0 && x <= w && y <= h) return { x, y, angolo: null };
  const bx = Math.min(w - margine, Math.max(margine, x)), by = Math.min(h - margine, Math.max(margine, y));
  return { x: bx, y: by, angolo: Math.atan2(y - by, x - bx) };
}

// Freccia accanto al ping, verso il punto indicato fuori dallo schermo.
export function disegnaFreccia(ctx, x, y, angolo, unita) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angolo);
  ctx.beginPath();
  ctx.moveTo(unita * 1.3, 0);
  ctx.lineTo(unita * 0.5, -unita * 0.55);
  ctx.lineTo(unita * 0.5, unita * 0.55);
  ctx.closePath();
  ctx.fillStyle = 'rgb(255,60,40)';
  ctx.fill();
  ctx.lineWidth = Math.max(2, unita * 0.08);
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.restore();
}

// Disegna un ping in coordinate dello schermo (x, y in pixel). eta: ms dall'inizio; unita: raggio base in pixel.
// Restituisce false quando il ping è finito.
export function disegnaPing(ctx, x, y, eta, unita) {
  // L'ora del fotogramma può essere un po' prima dell'arrivo del ping: è appena nato, non finito.
  eta = Math.max(0, eta);
  if (eta > DURATA_PING) return false;
  const svanisce = eta > DURATA_PING - 600 ? (DURATA_PING - eta) / 600 : 1;
  ctx.save();
  for (let k = 0; k < 3; k++) {
    const f = ((eta / 1000) - k / 3) % 1;
    if (f < 0) continue;
    ctx.beginPath();
    ctx.arc(x, y, unita * (0.25 + f * 1.6), 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2, unita * 0.16 * (1 - f));
    ctx.strokeStyle = `rgba(255,60,40,${(1 - f) * svanisce})`;
    ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.shadowBlur = unita * 0.15;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x, y, unita * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255,60,40,${0.95 * svanisce})`;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, unita * 0.06);
  ctx.strokeStyle = `rgba(255,255,255,${svanisce})`;
  ctx.stroke();
  ctx.restore();
  return true;
}
