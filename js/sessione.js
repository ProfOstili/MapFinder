// Diario del master: cosa fare nella prossima sessione, a pagine, con le voci da barrare.
// I testi stanno in avventure/<avventura>/sessione.json (cartella dati, mai nel repository);
// in stato.sessione si salvano solo pagina aperta e voci barrate, in stato.quest lo stato delle quest. Non va mai alla TV.

// Un diario con un altro id è una nuova sessione: pagina e spunte ripartono da zero.
export function assicuraSessione(stato, diario) {
  if (stato.sessione?.id !== diario.id) stato.sessione = { id: diario.id, pagina: 0, fatte: {} };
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

// "**così** e così" → [["così", true], [" e così", false]]
export function grassetti(testo) {
  return testo.split('**').map((t, i) => [t, i % 2 === 1]).filter(([t]) => t);
}
