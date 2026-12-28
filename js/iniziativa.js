// Iniziativa degli scontri: personaggi e mostri in ordine di turno.
// Sta in stato.iniziativa e si salva con la partita. Il master vede tutto; la TV riceve vistaTV(),
// dove i mostri non ancora svelati si chiamano "???" e né i valori né i punti ferita compaiono.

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

// Punti ferita massimi dalla scheda ("PF 35; …"), o null se la scheda non li riporta.
export function pfScheda(scheda) {
  for (const voce of scheda?.voci ?? []) {
    const i = voce.findIndex((p) => p[0].trim() === 'PF');
    const m = i >= 0 && /\d+/.exec(voce.slice(i + 1).map((p) => p[0]).join(''));
    if (m) return Number(m[0]);
  }
  return null;
}

// I punti ferita dei personaggi restano da uno scontro all'altro in stato.pfGruppo[nome] = { pf, pfMax }.
function ricordaPf(stato, v) {
  if (v.tipo === 'pg') (stato.pfGruppo ??= {})[v.nome] = { pf: v.pf, pfMax: v.pfMax };
}

const intero = (n) => (n === null || n === '' || !Number.isFinite(Number(n)) ? null : Math.max(0, Math.round(Number(n))));

// Scrive a mano i punti ferita attuali e/o massimi (null = non segnati). Scritto il massimo, chi non ha
// ancora un valore attuale parte pieno.
export function impostaPf(stato, id, { pf, pfMax }) {
  const v = assicuraIniziativa(stato).voci.find((x) => x.id === id);
  if (!v) return;
  if (pfMax !== undefined) { v.pfMax = intero(pfMax); v.pf ??= v.pfMax; }
  if (pf !== undefined) v.pf = intero(pf);
  if (v.pfMax != null && v.pf != null) v.pf = Math.min(v.pf, v.pfMax);
  ricordaPf(stato, v);
}

// delta negativo = danni, positivo = cure: mai sotto 0 né sopra il massimo.
export function cambiaPf(stato, id, delta) {
  const v = assicuraIniziativa(stato).voci.find((x) => x.id === id);
  if (v && v.pf != null) impostaPf(stato, id, { pf: v.pf + delta });
}

export function aggiungiPersonaggi(stato, nomi) {
  const ini = assicuraIniziativa(stato);
  for (const nome of nomi) {
    if (ini.voci.some((v) => v.tipo === 'pg' && v.nome === nome)) continue;
    ini.voci.push({ id: nuovoId(), tipo: 'pg', nome, valore: null,
      pf: stato.pfGruppo?.[nome]?.pf ?? null, pfMax: stato.pfGruppo?.[nome]?.pfMax ?? null });
  }
}

// mostro: { nome, chiave?, perc?, pf? }. Con più copie (o se ce n'è già uno uguale) i nomi si numerano: "Goblin 1, 2…".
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
      chiave: mostro.chiave ?? null, valore: tiro() + (mostro.perc ?? 0), svelato: false,
      pf: mostro.pf ?? null, pfMax: mostro.pf ?? null });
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
