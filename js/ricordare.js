// Ricordare Conoscenze su un mostro (Manuale di gioco pag. 240 e 507): cosa può dire il master ai giocatori.
// Successo: una caratteristica nota; successo critico: anche una meno conosciuta (come una debolezza
// o l'innesco di una reazione); fallimento critico: un'informazione sbagliata.
// Le schede sono quelle di mostri.json: voci = righe di parti [testo, grassetto].

const TECNICHE = /^(Percezione|Lingue|Abilità|For|Des|Cos|Int|Sag|Car|CA|PF|Oggetti|Velocità|Mischia|Distanza|Successo|Fallimento|Successo Critico|Fallimento Critico|Incantesimi.*|Trucchetti.*|Rituali|Tiro Salvezza|Fase \d+|Durata Massima|Durata)$/;
const TS = { Temp: 'Tempra', Rifl: 'Riflessi', Vol: 'Volontà' };
const ALLINEAMENTI = new Set(['LB', 'NB', 'CB', 'LN', 'N', 'CN', 'LM', 'NM', 'CM']);
const TAGLIE = new Set(['MINUSCOLA', 'PICCOLA', 'MEDIA', 'GRANDE', 'ENORME', 'MASTODONTICA']);
const RARITA = new Set(['NON COMUNE', 'RARA', 'UNICA']);

const testoVoce = (v) => v.map((p) => p[0]).join('').replace(/\s+/g, ' ').trim();
const chiave = (v) => v[0]?.[0]?.trim() ?? '';
const corpo = (v) => testoVoce(v.slice(1)).replace(/^[;:,]\s*/, '');

// Il valore dopo un'etichetta in grassetto dentro la riga (es. "Debolezze" → "fuoco 5").
function campo(v, nome) {
  const i = v.findIndex((p) => p[1] && p[0].trim() === nome);
  if (i < 0) return null;
  const parti = [];
  for (const p of v.slice(i + 1)) { if (p[1]) break; parti.push(p[0]); }
  return parti.join('').replace(/[;,.\s]+$/, '').trim() || null;
}

// Prima frase (o poco più) di una capacità.
function breve(t, max = 170) {
  const frase = /^(.+?[.!?])(\s|$)/.exec(t)?.[1] ?? t;
  return frase.length > max ? frase.slice(0, max - 1).trimEnd() + '…' : frase;
}

function tiriSalvezza(scheda) {
  const riga = scheda.voci.find((v) => chiave(v) === 'CA');
  if (!riga) return [];
  return Object.entries(TS).map(([k, nome]) => [nome, Number((campo(riga, k) ?? '').replace(/[–−]/, '-').match(/-?\+?\d+/)?.[0])])
    .filter(([, n]) => Number.isFinite(n));
}

// Elenco di { testo, tipo: 'nota' | 'meno nota' }.
export function informazioni(scheda) {
  const info = [];
  const nota = (testo) => info.push({ testo, tipo: 'nota' });
  const menoNota = (testo) => info.push({ testo, tipo: 'meno nota' });

  const tipi = (scheda.tratti ?? []).filter((t) => !ALLINEAMENTI.has(t) && !TAGLIE.has(t) && !RARITA.has(t));
  const taglia = (scheda.tratti ?? []).find((t) => TAGLIE.has(t));
  if (tipi.length) nota(`È una creatura: ${tipi.map((t) => t.toLowerCase()).join(', ')}${taglia ? ` (taglia ${taglia.toLowerCase()})` : ''}.`);

  const vel = scheda.voci.find((v) => chiave(v) === 'Velocità');
  if (vel) nota(`Si muove: ${corpo(vel)}.`);
  const attacchi = scheda.voci.filter((v) => ['Mischia', 'Distanza'].includes(chiave(v)))
    .map((v) => /[◆⤾◇]*\s*([^+(;]+?)\s*[+–-]\d/.exec(corpo(v))?.[1]?.trim()).filter(Boolean);
  if (attacchi.length) nota(`Attacca con: ${[...new Set(attacchi)].join(', ')}.`);

  const pf = scheda.voci.find((v) => chiave(v) === 'PF');
  if (pf) {
    const imm = campo(pf, 'Immunità'), res = campo(pf, 'Resistenze'), deb = campo(pf, 'Debolezze');
    if (imm) nota(`Immunità: ${imm}.`);
    if (res) nota(`Resistenze: ${res}.`);
    if (deb) menoNota(`Debolezze: ${deb}.`);
  }

  for (const v of scheda.voci) {
    const k = chiave(v);
    if (!k || TECNICHE.test(k)) continue;
    const t = corpo(v);
    if (/^⤾/.test(t) || /Innesco/.test(t)) {
      const innesco = campo(v, 'Innesco') ?? /Innesco\s+(.+?)(;|\.|\s+Effetto|$)/.exec(t)?.[1];
      menoNota(`${k} (reazione)${innesco ? ` — Innesco: ${innesco}` : `: ${breve(t.replace(/^⤾\s*/, ''))}`}`);
    } else nota(`${k}: ${breve(t.replace(/^[◆◇]+\s*/, ''))}`);
  }

  const ts = tiriSalvezza(scheda);
  if (ts.length === 3) {
    const ord = [...ts].sort((a, b) => b[1] - a[1]);
    if (ord[0][1] > ord[1][1]) menoNota(`Il suo tiro salvezza più alto è ${ord[0][0]} (+${ord[0][1]}).`);
    if (ord[2][1] < ord[1][1]) menoNota(`È debole su ${ord[2][0]}: è il suo tiro salvezza più basso (${ord[2][1] >= 0 ? '+' : ''}${ord[2][1]}).`);
  }
  return info;
}

const ENERGIE = [['fuoco', 'al fuoco'], ['freddo', 'al freddo'], ['elettricità', "all'elettricità"], ['acido', "all'acido"], ['sonor', 'ai danni sonori'], ['veleno', 'al veleno']];

// Suggerimenti di informazioni sbagliate per il fallimento critico (mai vere per questa scheda).
export function falsita(scheda) {
  const out = [];
  const ts = tiriSalvezza(scheda);
  if (ts.length === 3) {
    const ord = [...ts].sort((a, b) => b[1] - a[1]);
    out.push(`Che il suo tiro salvezza più forte è ${ord[2][0]} (in realtà è il più basso).`);
    out.push(`Che è vulnerabile su ${ord[0][0]} (in realtà è il suo tiro salvezza più alto).`);
  }
  const pf = scheda.voci.find((v) => chiave(v) === 'PF');
  const difese = pf ? testoVoce(pf).toLowerCase() : '';
  const finta = ENERGIE.find(([e]) => !difese.includes(e));
  if (finta) out.push(`Che è debole ${finta[1]} (non è vero).`);
  const imm = pf && campo(pf, 'Immunità');
  if (imm) out.push(`Che ${imm.split(/,\s*/)[0]} funziona benissimo contro di lui (in realtà ne è immune).`);
  return out;
}
