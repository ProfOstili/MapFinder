// Calibrazione della scala della TV: 1 quadretto della mappa = 1 pollice (2,54 cm).
// Valori salvati solo nel browser del master: dipendono dalla TV, non dalla partita.

const CHIAVE = 'mapfinder:calibrazione';
export const CALIBRAZIONE_PREDEFINITA = { pollici: 32, larghezza: 1366, altezza: 768, correzione: 1 };

export function leggiCalibrazione() {
  try { return { ...CALIBRAZIONE_PREDEFINITA, ...JSON.parse(localStorage.getItem(CHIAVE)) }; }
  catch { return { ...CALIBRAZIONE_PREDEFINITA }; }
}

export function scriviCalibrazione(c) { localStorage.setItem(CHIAVE, JSON.stringify(c)); }

// Pixel fisici dello schermo per pollice, cioè per quadretto.
export function pxPerQuadretto(c) {
  return (Math.hypot(c.larghezza, c.altezza) / c.pollici) * c.correzione;
}
