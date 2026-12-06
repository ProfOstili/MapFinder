// Configurazione di MapFinder.
// Proprietario e nome del repo vengono ricavati dall'indirizzo di GitHub Pages
// (https://<proprietario>.github.io/<repo>/); altrimenti si usano i valori qui sotto.

const predefiniti = { proprietario: 'ProfOstili', repo: 'MapFinder' };

function daIndirizzo() {
  const host = location.hostname;
  if (host.endsWith('.github.io')) {
    const proprietario = host.slice(0, -'.github.io'.length);
    const repo = location.pathname.split('/').filter(Boolean)[0];
    if (proprietario && repo) return { proprietario, repo };
  }
  return predefiniti;
}

export const CONFIG = {
  ...daIndirizzo(),
  ramoStato: 'stato',                 // branch dedicato ai salvataggi della partita
  intervalloSalvataggioSec: 10 * 60,  // salvataggio automatico ogni 10 minuti
  riprovaDopoErroreSec: 60,
  canale: 'mapfinder',
};
