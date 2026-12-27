// Calendario delle quest: quando arrivano, i promemoria e i segni su stanze ed eventi.
// Solo calcoli, niente pagina. I dati stanno in sessione.json (d.quest); in stato.calendarioQuest
// c'è una voce per ogni avviso innescato: { dal, alle, arrivata, chiusa } in minuti di gioco
// (dal: quando è diventato vero ciascun innesco, per posizione).
// Chiave: "q6" per la quest, "q6:furto" per un suo promemoria.
import { statoQuest } from './sessione.js';

const GIORNO = 1440;

export function vera(stato, c) {
  if (c.area) return !!stato.mappe?.[c.mappa]?.rivelate?.includes(c.area);
  if (c.voce) return !!stato.sessione?.fatte?.[c.voce];
  if (c.quest) return c.stato.includes(statoQuest(stato, c.quest));
  return false;
}

// Senza ora: subito. Con l'ora: la prima volta che batte quell'ora, più i giorni indicati.
export function scadenza(minuti, { giorni = 0, ora } = {}) {
  if (ora === undefined) return minuti + giorni * GIORNO;
  let alle = Math.floor(minuti / GIORNO) * GIORNO + ora * 60;
  if (alle <= minuti) alle += GIORNO;
  return alle + giorni * GIORNO;
}

// Tra più inneschi veri vince il più vicino, ognuno contato da quando è diventato vero.
function previsione(stato, avvio, minuti, prima = {}) {
  const dal = {}, date = [];
  avvio.forEach((a, i) => {
    if (!a.data && !a.se?.some((c) => vera(stato, c))) return;
    dal[i] = prima[i] ?? minuti;
    date.push(a.data ? (a.data.giorno - 1) * GIORNO + a.data.ora * 60 : scadenza(dal[i], a));
  });
  return date.length ? { dal, alle: Math.min(...date) } : null;
}

export function eventi(quest) {
  return quest.flatMap((q) => [
    { chiave: q.id, quest: q, avvio: q.avvio ?? [], soloSe: ['da-affidare'], titolo: q.titolo, testo: q.avviso },
    ...(q.promemoria ?? []).map((p) => ({ chiave: `${q.id}:${p.id}`, quest: q, promemoria: true, avvio: [p], soloSe: p.soloSe, titolo: p.titolo, testo: p.testo })),
  ]);
}

// Aggiorna il calendario all'ora di gioco. Un innesco annullato (stanza ricoperta, spunta tolta)
// prima dell'arrivo toglie anche l'avviso. Restituisce gli eventi appena innescati e appena arrivati.
export function aggiornaCalendario(stato, quest, minuti) {
  const cal = (stato.calendarioQuest ??= {});
  const innescati = [], arrivati = [];
  let cambiato = false;
  for (const e of eventi(quest)) {
    let c = cal[e.chiave];
    if (c?.arrivata) continue;
    const valido = e.soloSe.includes(statoQuest(stato, e.quest.id));
    const nuovo = valido ? previsione(stato, e.avvio, minuti, c?.dal) : null;
    if (!nuovo) { if (c) { delete cal[e.chiave]; cambiato = true; } continue; }
    if (!c) {
      c = cal[e.chiave] = nuovo;
      cambiato = true;
      if (c.alle > minuti) innescati.push({ ...e, alle: c.alle });
    } else if (!c.rinviata && (c.alle !== nuovo.alle || Object.keys(c.dal).length !== Object.keys(nuovo.dal).length)) {
      Object.assign(c, nuovo); cambiato = true;
    }
    if (minuti >= c.alle) { c.arrivata = true; cambiato = true; arrivati.push(e); }
  }
  return { innescati, arrivati, cambiato };
}

// Avvisi da tenere a schermo finché il master non li chiude.
export function daMostrare(stato, quest) {
  return eventi(quest).filter((e) => {
    const c = stato.calendarioQuest?.[e.chiave];
    return c?.arrivata && !c.chiusa && e.soloSe.includes(statoQuest(stato, e.quest.id));
  });
}

export function chiudiAvviso(stato, chiave) { stato.calendarioQuest[chiave].chiusa = true; }

export function rinvia(stato, chiave, minuti) {
  stato.calendarioQuest[chiave] = { dal: stato.calendarioQuest[chiave].dal, alle: minuti + GIORNO, rinviata: true };
}

// Dove sta la quest nell'elenco: attiva, arrivata, prevista (con la data), futura, conclusa.
export function fase(stato, q) {
  const s = statoQuest(stato, q.id);
  if (s === 'affidata') return 'attiva';
  if (s !== 'da-affidare') return 'conclusa';
  const c = stato.calendarioQuest?.[q.id];
  return c?.arrivata ? 'arrivata' : c ? 'prevista' : 'futura';
}

// Segni di una stanza ({mappa, area}) o di una voce del diario ({voce}). L'inizio si vede finché
// la quest è da affidare, la fine finché non è conclusa, i collegamenti sempre. Con "attesa" (i luoghi
// del paese) il segno si vede solo mentre la quest è disponibile o in corso.
export function segni(stato, quest, { mappa, area, voce }) {
  return quest.flatMap((q) => (q.luoghi ?? [])
    .filter((l) => (voce ? l.voce === voce : l.area === area && l.mappa === mappa))
    .filter((l) => !l.attesa || ['arrivata', 'attiva'].includes(fase(stato, q)))
    .filter((l) => {
      const s = statoQuest(stato, q.id);
      return l.tipo === 'inizio' ? s === 'da-affidare' : l.tipo === 'fine' ? s === 'da-affidare' || s === 'affidata' : true;
    })
    .map((l) => ({ quest: q, tipo: l.tipo, testo: l.testo })));
}
