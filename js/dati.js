// Caricamento dell'indice delle avventure, delle definizioni delle aree e delle immagini.

const cacheImmagini = new Map();

export async function caricaIndice() {
  const r = await fetch(`avventure/indice.json?v=${Date.now()}`);
  if (!r.ok) throw new Error(`Impossibile leggere avventure/indice.json (${r.status})`);
  return r.json();
}

export async function caricaDefinizione(cartella) {
  const r = await fetch(`${cartella}aree.json?v=${Date.now()}`);
  if (!r.ok) throw new Error(`Impossibile leggere ${cartella}aree.json (${r.status})`);
  return r.json();
}

export function caricaImmagine(url) {
  if (!cacheImmagini.has(url)) {
    cacheImmagini.set(url, new Promise((ok, ko) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => { cacheImmagini.delete(url); ko(new Error(`Immagine non trovata: ${url}`)); };
      img.src = url;
    }));
  }
  return cacheImmagini.get(url);
}

export function trovaMappa(indice, avventuraId, mappaId) {
  const avv = indice.avventure.find((a) => a.id === avventuraId);
  return avv?.mappe.find((m) => m.id === mappaId) ?? null;
}

// ---------------------------------------------------------------- immagini solo nel browser
// Le mappe ufficiali (a pagamento) non stanno nel repo pubblico: il master le carica una
// volta da file e restano nel browser (IndexedDB), leggibili anche dalla finestra della TV.

function apriDB() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('mapfinder', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('immagini');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

async function operazione(modo, fn) {
  const db = await apriDB();
  try {
    return await new Promise((ok, ko) => {
      const t = db.transaction('immagini', modo);
      const r = fn(t.objectStore('immagini'));
      t.oncomplete = () => ok(r.result);
      t.onerror = () => ko(t.error);
    });
  } finally { db.close(); }
}

export const chiaveImmagineLocale = (cartella, def) => cartella + def.immagine;
export const leggiImmagineLocale = (chiave) => operazione('readonly', (s) => s.get(chiave));
export const salvaImmagineLocale = (chiave, blob) => operazione('readwrite', (s) => s.put(blob, chiave));

export class ImmagineMancante extends Error {}

// Immagine della mappa: dal sito o, per le mappe con immagineLocale, dal browser.
export async function caricaImmagineMappa(cartella, def) {
  if (!def.immagineLocale) return caricaImmagine(cartella + def.immagine);
  const chiave = 'locale:' + chiaveImmagineLocale(cartella, def);
  if (!cacheImmagini.has(chiave)) {
    cacheImmagini.set(chiave, (async () => {
      const blob = await leggiImmagineLocale(chiaveImmagineLocale(cartella, def));
      if (!blob) throw new ImmagineMancante(`L'immagine di "${def.nome}" non è ancora stata caricata in questo browser`);
      const url = URL.createObjectURL(blob);
      return new Promise((ok, ko) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = () => ko(new Error('File immagine non valido'));
        img.src = url;
      });
    })().catch((e) => { cacheImmagini.delete(chiave); throw e; }));
  }
  return cacheImmagini.get(chiave);
}

export function dimenticaImmagineLocale(cartella, def) {
  cacheImmagini.delete('locale:' + chiaveImmagineLocale(cartella, def));
}
