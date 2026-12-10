// Ping: cerchi rossi che pulsano su un punto della mappa, per indicarlo ai giocatori.
// Usato dal master (sulla sua mappa) e dalla TV.

export const DURATA_PING = 3500;   // millisecondi

// Disegna un ping in coordinate dello schermo (x, y in pixel). eta: ms dall'inizio; unita: raggio base in pixel.
// Restituisce false quando il ping è finito.
export function disegnaPing(ctx, x, y, eta, unita) {
  if (eta < 0 || eta > DURATA_PING) return false;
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
