// Stato della partita: quali aree sono rivelate, i tratti di pennello e la posizione
// della vista dei giocatori, per ogni mappa di un'avventura.

export const VERSIONE_STATO = 1;

export function statoVuoto(avventura) {
  return { versione: VERSIONE_STATO, avventura, mappaAttiva: null, mappe: {}, aggiornato: null };
}

export function statoInizialeMappa(def) {
  return {
    rivelate: def.aree.filter((a) => a.visibileAllInizio).map((a) => a.id),
    tratti: [],
    ultimoCambio: {},
    seq: 0,
    vista: {
      cx: def.vistaIniziale?.[0] ?? def.griglia.colonne / 2,
      cy: def.vistaIniziale?.[1] ?? def.griglia.righe / 2,
      rot: def.rotazioneIniziale ?? 0,
    },
  };
}

export function assicuraMappa(stato, def) {
  if (!stato.mappe[def.id]) stato.mappe[def.id] = statoInizialeMappa(def);
  const m = stato.mappe[def.id];
  m.tratti ??= []; m.ultimoCambio ??= {}; m.seq ??= 0;
  return m;
}

export function alternaArea(statoMappa, id, forza) {
  const insieme = new Set(statoMappa.rivelate);
  const rivela = forza ?? !insieme.has(id);
  if (rivela) insieme.add(id); else insieme.delete(id);
  statoMappa.rivelate = [...insieme];
  statoMappa.seq += 1;
  statoMappa.ultimoCambio[id] = statoMappa.seq;
  return rivela;
}

export function nuovoTratto(statoMappa, modo, raggio, punto) {
  statoMappa.seq += 1;
  const t = { m: modo, r: raggio, p: [punto], s: statoMappa.seq };
  statoMappa.tratti.push(t);
  return t;
}

// Copia locale nel browser (riserva in caso di chiusura improvvisa o assenza di rete).
const chiaveLocale = (avv) => `mapfinder:stato:${avv}`;

export function leggiLocale(avventura) {
  try {
    const v = JSON.parse(localStorage.getItem(chiaveLocale(avventura)));
    return v && v.dati ? v : null;
  } catch { return null; }
}

export function scriviLocale(avventura, dati, sporco) {
  localStorage.setItem(chiaveLocale(avventura), JSON.stringify({ dati, sporco, salvatoIl: Date.now() }));
}

export function valida(dati) {
  return dati && typeof dati === 'object' && dati.mappe && typeof dati.mappe === 'object' && dati.avventura;
}
