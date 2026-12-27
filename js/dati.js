// Caricamento dell'indice delle avventure, delle definizioni delle aree e delle immagini
// dalla cartella MapFinder sul PC (vedi cartella.js).

import { unisciDiario } from './sessione.js';
import { leggiJSON, leggiFile } from './cartella.js';

const cacheImmagini = new Map();

export function caricaIndice() { return leggiJSON('indice.json'); }

export function caricaDefinizione(cartella) { return leggiJSON(`${cartella}aree.json`); }

// Testi dell'avventura per il master (facoltativo): descrizioni.json accanto ad aree.json.
// { "intro": { titolo, blocchi }, "stanze": { "A1": { titolo, minaccia, pagina, blocchi } }, "alias": { "B8a": "B8" } }
export async function caricaDescrizioni(cartella) {
  try { return await leggiJSON(`${cartella}descrizioni.json`); } catch { return null; }
}

// Schede complete dei mostri citati nell'avventura (facoltativo): avventure/<avv>/mostri.json.
// { "mostri": { id: { nome, grado, tratti, fonte, voci: [[[testo, 'b'|'i'|''], …], …] } }, "regole": { … } }
// Facoltativo anche aspetti.json: { id: "descrizione da narrare quando i giocatori vedono la creatura" } → scheda.aspetto.
export async function caricaMostri(cartellaAvventura) {
  let dati;
  try { dati = await leggiJSON(`${cartellaAvventura}mostri.json`); } catch { return null; }
  try {
    const aspetti = await leggiJSON(`${cartellaAvventura}aspetti.json`);
    for (const [id, testo] of Object.entries(aspetti)) if (dati.mostri?.[id]) dati.mostri[id].aspetto = testo;
  } catch { /* nessuna descrizione */ }
  return dati;
}

// Diario del master per la prossima sessione (facoltativo): avventure/<avv>/sessione.json (vedi sessione.js),
// più le quest di tutta la campagna in quest.json { quest, pagine }, che restano quando il diario cambia.
export async function caricaSessione(cartellaAvventura) {
  const leggi = async (file) => { try { return await leggiJSON(`${cartellaAvventura}${file}`); } catch { return null; } };
  return unisciDiario(await leggi('sessione.json'), await leggi('quest.json'));
}

// Schede degli oggetti del tesoro (facoltativo): avventure/<avv>/oggetti.json.
// { "oggetti": { id: { nome, grado, livello, tratti, fonte, prezzo?, varianti?, voci } }, "regole": { cdPerLivello, … } }
// Le stanze in descrizioni.json elencano i loro oggetti: "oggetti": [{ testo, nome, rif, variante?, livello?, prezzo?, quantita? }].
export async function caricaOggetti(cartellaAvventura) {
  try { return await leggiJSON(`${cartellaAvventura}oggetti.json`); } catch { return null; }
}

// Catalogo dei negozi (facoltativo): avventure/<avv>/negozi.json, generato da negozi.py nella cartella dati.
export async function caricaNegozi(cartellaAvventura) {
  try { return await leggiJSON(`${cartellaAvventura}negozi.json`); } catch { return null; }
}

export function immagineDaBlob(blob) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { img.blob = blob; ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('File immagine non valido')); };
    img.src = url;
  });
}

// Immagine della mappa (con la proprietà .blob, da inviare alla finestra della TV).
export function caricaImmagineMappa(cartella, def) {
  const percorso = cartella + def.immagine;
  if (!cacheImmagini.has(percorso)) {
    cacheImmagini.set(percorso, leggiFile(percorso).then(immagineDaBlob)
      .catch((e) => { cacheImmagini.delete(percorso); throw e; }));
  }
  return cacheImmagini.get(percorso);
}

export function dimenticaImmagine(percorso) { cacheImmagini.delete(percorso); }

export function trovaMappa(indice, avventuraId, mappaId) {
  const avv = indice.avventure.find((a) => a.id === avventuraId);
  return avv?.mappe.find((m) => m.id === mappaId) ?? null;
}
