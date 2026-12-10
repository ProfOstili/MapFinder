// Iniziativa degli scontri: personaggi e mostri in ordine di turno.
// Sta in stato.iniziativa e si salva con la partita. Il master vede tutto; la TV riceve vistaTV(),
// dove i mostri non ancora svelati si chiamano "???" e i valori non compaiono.

export function assicuraIniziativa(stato) {
  stato.iniziativa ??= { voci: [], round: 1, corrente: null };
  return stato.iniziativa;
}

const nuovoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const d20 = () => 1 + Math.floor(Math.random() * 20);

// Modificatore di Percezione dalla scheda di mostri.json (prima voce "Percezione +N").
export function modPercezione(scheda) {
  const voce = (scheda?.voci ?? []).find((v) => v[0]?.[0] === 'Percezione');
  const m = voce && /([+\-–−])\s*(\d+)/.exec(voce.slice(1).map((p) => p[0]).join(''));
  return m ? (m[1] === '+' ? 1 : -1) * Number(m[2]) : 0;
}

export function aggiungiPersonaggi(stato, nomi) {
  const ini = assicuraIniziativa(stato);
  for (const nome of nomi) {
    if (ini.voci.some((v) => v.tipo === 'pg' && v.nome === nome)) continue;
    ini.voci.push({ id: nuovoId(), tipo: 'pg', nome, valore: null });
  }
}

// mostro: { nome, chiave?, perc? }. Con più copie (o se ce n'è già uno uguale) i nomi si numerano: "Goblin 1, 2…".
export function aggiungiMostri(stato, mostro, quanti = 1, tiro = d20) {
  const ini = assicuraIniziativa(stato);
  const base = mostro.nome.trim();
  const stessi = ini.voci.filter((v) => v.tipo === 'mostro' && v.base === base);
  if (stessi.length === 1 && stessi[0].nome === base) stessi[0].nome = `${base} 1`;
  const numera = quanti > 1 || stessi.length > 0;
  let n = stessi.length;
  for (let i = 0; i < quanti; i++) {
    n++;
    ini.voci.push({ id: nuovoId(), tipo: 'mostro', base, nome: numera ? `${base} ${n}` : base,
      chiave: mostro.chiave ?? null, valore: tiro() + (mostro.perc ?? 0), svelato: false });
  }
}

// Ordine dei turni: valore più alto prima; a parità i mostri prima dei personaggi; senza valore in fondo.
export function ordinati(stato) {
  const voci = assicuraIniziativa(stato).voci;
  return voci.map((v, i) => [v, i]).sort(([a, i], [b, j]) =>
    (b.valore ?? -Infinity) - (a.valore ?? -Infinity)
    || (a.tipo === 'mostro' ? 0 : 1) - (b.tipo === 'mostro' ? 0 : 1)
    || i - j).map(([v]) => v);
}

export function imposta(stato, id, campi) {
  const v = assicuraIniziativa(stato).voci.find((x) => x.id === id);
  if (v) Object.assign(v, campi);
}

export function inizia(stato) {
  const ini = assicuraIniziativa(stato);
  ini.round = 1;
  ini.corrente = ordinati(stato)[0]?.id ?? null;
}

export function avanti(stato) {
  const ini = assicuraIniziativa(stato);
  const ord = ordinati(stato);
  if (!ord.length) { ini.corrente = null; return; }
  const i = ord.findIndex((v) => v.id === ini.corrente);
  if (i === ord.length - 1) ini.round++;
  ini.corrente = ord[(i + 1) % ord.length].id;
}

export function togli(stato, id) {
  const ini = assicuraIniziativa(stato);
  if (ini.corrente === id) {
    const ord = ordinati(stato);
    const i = ord.findIndex((v) => v.id === id);
    ini.corrente = ord.length > 1 ? ord[(i + 1) % ord.length].id : null;
  }
  ini.voci = ini.voci.filter((v) => v.id !== id);
}

export function finisci(stato) {
  stato.iniziativa = { voci: [], round: 1, corrente: null, sottoOra: !!stato.iniziativa?.sottoOra };
}

// Quello che vedono i giocatori, o null se lo scontro non è iniziato.
export function vistaTV(stato) {
  const ini = assicuraIniziativa(stato);
  if (!ini.corrente || !ini.voci.length) return null;
  return { round: ini.round, sottoOra: !!ini.sottoOra, righe: ordinati(stato).map((v) => ({
    nome: v.tipo === 'mostro' && !v.svelato ? '???' : v.nome,
    tipo: v.tipo, corrente: v.id === ini.corrente,
  })) };
}
