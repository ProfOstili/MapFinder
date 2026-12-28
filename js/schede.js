// Schede di mostri, PNG e pericoli dell'avventura: il testo estratto dal PDF (una riga sola o a capo
// sparsi) diventa righe come nel manuale, con le parole chiave in grassetto e i simboli delle azioni.

const AZIONI = { 'one-action': '◆', 'two-actions': '◆◆', 'three-actions': '◆◆◆', reaction: '⤾', 'free-action': '◇' };

// Parole che aprono una riga nuova; quelle in LINEA_PRIMA hanno anche una linea sopra (sezioni del manuale).
const RIGA = ['Percezione', 'Lingue', 'Abilità', 'Oggetti', 'CA', 'PF', 'Velocità', 'Furtività', 'Descrizione',
  'Disattivare', 'Ripristino', 'Routine', 'Iniziativa', 'Rituali'];
const LINEA_PRIMA = new Set(['CA', 'Disattivare', 'Velocità', 'Routine', 'Ripristino']);
// Parole in grassetto dentro la riga.
const IN_RIGA = ['Temp', 'Rifl', 'Vol', 'Immunità', 'Debolezze', 'Resistenze', 'Danni', 'Innesco', 'Effetto',
  'Frequenza', 'Requisiti', 'Attivazione', 'Durezza'];
const CONNETTIVI = new Set(['di', 'del', 'della', 'dello', 'dei', 'degli', 'delle', 'con', 'lo', 'la', 'il', 'le', 'gli',
  'in', 'a', 'e', 'da', 'su', 'per', 'd’', "d'", 'nel', 'nella', 'al', 'alla', 'sul', 'sulla']);

const prima = '(?<=^|[\\s;,(])';
const dopo = '(?=\\s|$)';
const parole = (l) => l.join('|');

// Restituisce [{ tipo: 'riga' | 'esito' | 'linea', parti: [[testo, grassetto]] }].
export function righeStat(testo) {
  const t = (testo ?? '')
    .replace(/\[([a-z-]+)\]/g, (m, k) => (AZIONI[k] ? ` ${AZIONI[k]} ` : m))
    .replace(/\s+/g, ' ')
    .trim();
  const eventi = [];
  const cerca = (re, tipo, gruppo = 0) => {
    for (const m of t.matchAll(re)) eventi.push({ da: m.index, a: m.index + m[gruppo].length, tipo, parola: m[gruppo] });
  };

  // Azioni con nome: le parole con l'iniziale maiuscola (e i connettivi) subito prima del simbolo.
  for (const m of t.matchAll(/◆◆◆|◆◆|◆|⤾|◇/g)) {
    const prec = t.slice(0, m.index).trimEnd();
    const pezzi = prec.split(' ');
    let n = 0;
    for (let i = pezzi.length - 1; i >= 0; i--) {
      const w = pezzi[i];
      if (/^[A-ZÀ-Ý][\p{L}’']*$/u.test(w) || (CONNETTIVI.has(w) && n > 0)) n++;
      else break;
    }
    while (n > 0 && CONNETTIVI.has(pezzi[pezzi.length - n])) n--;
    if (!n) continue;
    const nome = pezzi.slice(-n).join(' ');
    const da = prec.length - nome.length;
    eventi.push({ da, a: m.index + m[0].length, tipo: 'azione', parola: nome });
  }
  cerca(new RegExp(`${prima}(${parole(RIGA)})${dopo}`, 'gu'), 'riga');
  cerca(new RegExp(`${prima}For(?= [+−–-]\\d)`, 'gu'), 'riga');
  cerca(new RegExp(`${prima}Incantesimi(?: [A-ZÀ-Ý][\\p{Ll}]+)+`, 'gu'), 'riga');
  // Falsi inizi: "10 PF (in caso…)" in una frase, "Furtività +5" nell'elenco delle abilità.
  const finto = (e) => (e.parola === 'PF' && !/^PF \d/.test(t.slice(e.da)))
    || (e.parola === 'CA' && !/^CA \d/.test(t.slice(e.da)))
    || (e.parola === 'Furtività' && t.slice(Math.max(0, e.da - 2), e.da) === ', ');
  for (let i = eventi.length - 1; i >= 0; i--) if (eventi[i].tipo === 'riga' && finto(eventi[i])) eventi.splice(i, 1);
  cerca(new RegExp(`${prima}(Successo Critico|Fallimento Critico|Successo|Fallimento)${dopo}`, 'gu'), 'esito');
  cerca(new RegExp(`${prima}(${parole(IN_RIGA)})${dopo}`, 'gu'), 'in');
  cerca(new RegExp(`${prima}(Des|Cos|Int|Sag|Car)(?= [+−–-]\\d)`, 'gu'), 'in');

  // Eventi in ordine; a parità di inizio vince il più lungo, e quelli sovrapposti si scartano.
  eventi.sort((x, y) => x.da - y.da || (y.a - y.da) - (x.a - x.da));
  const tenuti = [];
  for (const e of eventi) if (!tenuti.length || e.da >= tenuti.at(-1).a) tenuti.push(e);

  const haVelocita = tenuti.some((e) => e.parola === 'Velocità');
  const righe = [];
  let riga = null;
  let vistoPF = false, lineaAzioni = false;
  const nuova = (tipo) => { riga = { tipo, parti: [] }; righe.push(riga); };
  const testoLibero = (da, a) => {
    const s = t.slice(da, a);
    if (!s) return;
    if (!s.trim()) { if (riga) riga.parti.push([' ', false]); return; }
    if (!riga) nuova('riga');
    riga.parti.push([s, false]);
  };
  let pos = 0;
  for (const e of tenuti) {
    testoLibero(pos, e.da);
    if (e.tipo !== 'in') {
      let linea = LINEA_PRIMA.has(e.parola);
      if (e.tipo === 'azione' && vistoPF && !haVelocita && !lineaAzioni) { linea = true; lineaAzioni = true; }
      if (e.parola === 'PF') vistoPF = true;
      if (linea && righe.length) righe.push({ tipo: 'linea', parti: [] });
      nuova(e.tipo === 'esito' ? 'esito' : 'riga');
    } else if (!riga) nuova('riga');
    riga.parti.push([t.slice(e.da, e.a), true]);
    pos = e.a;
  }
  testoLibero(pos, t.length);
  for (const r of righe) {
    const ultima = r.parti.at(-1);
    if (ultima) ultima[0] = ultima[0].trimEnd();
  }
  return righe;
}

// "SANGUE DI BELCORRA · COMPLESSO INFESTAZIONE" -> { nome, tratti }; le parti che non sono tratti restano nel nome.
// Una parte è di tratti se contiene una rarità, un allineamento, una taglia o una parola da pericolo.
const SEGNO_TRATTI = /(?:^| )(?:NON COMUNE|UNICA|UNICO|RARA|RARO|COMPLESSO|TRAPPOLA|MECCANICO|MAGICO|INFESTAZIONE|AMBIENTALE|LB|NB|CB|LN|N|CN|LM|NM|CM|MINUSCOLA|MINUSCOLO|PICCOLA|PICCOLO|MEDIA|MEDIO|GRANDE|ENORME|MASTODONTICA|MASTODONTICO)(?= |$)/;
export function dividiNome(nomeIntero) {
  const parti = nomeIntero.split(' · ');
  const nome = [], tratti = [];
  for (const [i, p] of parti.entries()) {
    if (i > 0 && !/[\d(]/.test(p) && SEGNO_TRATTI.test(p.trim())) tratti.push(...p.trim().match(/NON COMUNE|NON MORTO|LEGA ANIMA|PRIVO DI INTELLETTO|\S+/g));
    else nome.push(p);
  }
  return { nome: nome.join(' · '), tratti };
}

// Simboli delle azioni al posto di [one-action], [reaction]…
export const simboliAzioni = (testo) => (testo ?? '')
  .replace(/\[([a-z-]+)\]/g, (m, k) => (AZIONI[k] ? ` ${AZIONI[k]} ` : m)).replace(/\s+/g, ' ').trim();

const TIPO_OGGETTO = 'Tipo [^;.]{1,80}; (?:Livello \\d+(?: \\([^)]{1,20}\\))?(?:; )?)?(?:Prezzo [\\d.]+ m[oarp](?: \\+ [\\d.]+ m[oarp] per Volume)?)?';
const INIZIO_FRASE = '(?<=^|[.;)] |[.;)])';
const RIGA_OGGETTO = new RegExp([
  `(?<tipo>(?<=^|\\s)(?=Tipo [^;.]{1,80}; (?:Livello|Prezzo) \\d)${TIPO_OGGETTO})`,
  `(?<riga>(?<=^|\\s)(?:Requisiti di Fabbricazione|Intensificato \\([^)]{1,12}\\))|${INIZIO_FRASE}(?:Attivazione|Beneficio|Svantaggio|Fase \\d+)(?=\\s))`,
  `(?<esito>${INIZIO_FRASE}(?:Successo Critico|Fallimento Critico|Successo|Fallimento)(?= [A-ZÀ-Ý]))`,
  `(?<dentro>${INIZIO_FRASE}(?:Effetto|Frequenza|Innesco|Requisiti|Tiro Salvezza|Latenza|Durata Massima)(?= [\\p{L}\\d]))`,
].join('|'), 'gu');

// Paragrafo della scheda di un oggetto -> righe come in righeStat: una per ogni tipo/livello, attivazione, esito…
// Le righe 'tipo' hanno in grassetto nome, livello e prezzo.
export function righeOggetto(paragrafo) {
  const t = simboliAzioni(paragrafo).replace(/ ([;,])/g, '$1');
  const righe = [{ tipo: 'riga', parti: [] }];
  const aggiungi = (s, grassetto) => { if (s) righe.at(-1).parti.push([s, grassetto]); };
  let pos = 0;
  for (const m of t.matchAll(RIGA_OGGETTO)) {
    aggiungi(t.slice(pos, m.index), false);
    if (!m.groups.dentro) righe.push({ tipo: m.groups.tipo ? 'tipo' : m.groups.esito ? 'esito' : 'riga', parti: [] });
    aggiungi(m[0], true);
    pos = m.index + m[0].length;
  }
  aggiungi(t.slice(pos), false);
  return righe.filter((r) => r.parti.some(([s]) => s.trim()));
}
