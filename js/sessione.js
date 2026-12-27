// Diario del master: cosa fare nella prossima sessione, a pagine, con le voci da barrare.
// I testi stanno in avventure/<avventura>/sessione.json (cartella dati, mai nel repository);
// in stato.sessione si salvano solo pagina aperta e voci barrate, in stato.quest lo stato delle quest. Non va mai alla TV.

// Il diario della sessione più le quest della campagna (quest.json): uno dei due può mancare.
export function unisciDiario(sessione, campagna) {
  const pagine = [...(sessione?.pagine ?? []), ...(campagna?.pagine ?? [])];
  if (!pagine.length) return null;
  const quest = [...(sessione?.quest ?? []), ...(campagna?.quest ?? [])];
  return { id: 'quest', titolo: 'Quest', ...sessione, pagine, ...(quest.length ? { quest } : {}) };
}

// Voci che durano tutta la campagna: quelle delle pagine delle quest e quelle che innescano una quest.
function vociCampagna(diario) {
  const inneschi = (diario.quest ?? []).flatMap((q) => [...(q.avvio ?? []), ...(q.promemoria ?? [])]).flatMap((a) => a.se ?? []);
  return new Set([...diario.pagine.filter((p) => p.gruppo).flatMap((p) => p.blocchi.flatMap((b) => b.voci ?? [])).map((v) => v.id),
    ...inneschi.map((c) => c.voce).filter(Boolean)]);
}

// Un diario con un altro id è una nuova sessione: pagina e spunte ripartono da zero, tranne quelle delle quest.
export function assicuraSessione(stato, diario) {
  if (stato.sessione?.id !== diario.id) {
    const restano = vociCampagna(diario);
    const fatte = Object.fromEntries(Object.entries(stato.sessione?.fatte ?? {}).filter(([id]) => restano.has(id)));
    stato.sessione = { id: diario.id, pagina: 0, fatte };
  }
  const s = stato.sessione;
  s.fatte ??= {};
  s.pagina = Math.max(0, Math.min(diario.pagine.length - 1, s.pagina ?? 0));
  return s;
}

export function spunta(stato, diario, id, fatta) {
  const { fatte } = assicuraSessione(stato, diario);
  if (fatta) fatte[id] = true; else delete fatte[id];
}

export function conteggio(stato, diario, pagina) {
  const { fatte } = assicuraSessione(stato, diario);
  const voci = diario.pagine[pagina].blocchi.flatMap((b) => b.voci ?? []);
  return { fatte: voci.filter((v) => fatte[v.id]).length, totale: voci.length };
}

// Stato delle quest: sta in stato.quest, a parte, perché le quest durano più di una sessione.
export const STATI_QUEST = [
  { id: 'da-affidare', nome: 'Da affidare' }, { id: 'affidata', nome: 'Affidata' },
  { id: 'completata', nome: 'Completata' }, { id: 'fallita', nome: 'Fallita' },
];

export function statoQuest(stato, id) {
  const s = stato.quest?.[id];
  return STATI_QUEST.some((x) => x.id === s) ? s : 'da-affidare';
}

export function impostaQuest(stato, id, valore) {
  if (!STATI_QUEST.some((x) => x.id === valore)) throw new Error(`Stato non valido: ${valore}`);
  (stato.quest ??= {})[id] = valore;
}

// Appunti del master su com'è andata una quest: in stato.appuntiQuest. Finché non scrive nulla vale il testo
// iniziale dei dati (q.appunti); se cancella tutto resta vuoto.
export function appuntiQuest(stato, q) { return stato.appuntiQuest?.[q.id] ?? q.appunti ?? ''; }

export function scriviAppunti(stato, id, testo) { (stato.appuntiQuest ??= {})[id] = testo; }

// "**così** e così" → [["così", true], [" e così", false]]
export function grassetti(testo) {
  return testo.split('**').map((t, i) => [t, i % 2 === 1]).filter(([t]) => t);
}
