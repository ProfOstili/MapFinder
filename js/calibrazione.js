// Calibrazione della scala della TV: 1 quadretto della mappa = 1 pollice (2,54 cm).
// Valori salvati solo nel browser del master: dipendono dalla TV, non dalla partita.

const CHIAVE = 'mapfinder:calibrazione';
export const CALIBRAZIONE_PREDEFINITA = { pollici: 32, larghezza: 1366, altezza: 768, correzione: 1 };

export function leggiCalibrazione() {
  try { return { ...CALIBRAZIONE_PREDEFINITA, ...JSON.parse(localStorage.getItem(CHIAVE)) }; }
  catch { return { ...CALIBRAZIONE_PREDEFINITA }; }
}

export function scriviCalibrazione(c) { localStorage.setItem(CHIAVE, JSON.stringify(c)); }

export const ZOOM_MIN = 0.25, ZOOM_MAX = 4;

// Pixel fisici dello schermo per pollice, cioè per quadretto (moltiplicati per lo zoom).
// "schermo" è la risoluzione rilevata dalla finestra giocatori: se c'è, vale quella,
// perché con la duplicazione senza fili (es. Fire TV Stick) Windows invia alla TV una
// risoluzione diversa da quella del pannello.
export function pxPerQuadretto(c, schermo) {
  const w = schermo?.larghezza || c.larghezza, h = schermo?.altezza || c.altezza;
  return (Math.hypot(w, h) / c.pollici) * c.correzione;
}

export function limitaZoom(z) { return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 1000) / 1000)); }
