// Accesso alla cartella "MapFinder" sul PC del master (File System Access API, Chrome/Edge).
// La cartella contiene tutto il materiale: indice.json, avventure/<avv>/<mappa>/ (immagine +
// aree.json) e salvataggi/<avv>.json. L'handle viene ricordato in IndexedDB.

const DB = 'mapfinder-cartella';

function apriDB() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('handle');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

async function idb(modo, fn) {
  const db = await apriDB();
  try {
    return await new Promise((ok, ko) => {
      const t = db.transaction('handle', modo);
      const r = fn(t.objectStore('handle'));
      t.oncomplete = () => ok(r.result);
      t.onerror = () => ko(t.error);
    });
  } finally { db.close(); }
}

export const supportata = () => typeof window.showDirectoryPicker === 'function';

let radice = null;

export const cartellaAperta = () => radice;

// Handle ricordato dall'ultima volta (può servire un clic per riavere il permesso).
export async function cartellaRicordata() {
  try { return (await idb('readonly', (s) => s.get('radice'))) ?? null; } catch { return null; }
}

export async function permesso(handle, chiedi = false) {
  const opz = { mode: 'readwrite' };
  if ((await handle.queryPermission(opz)) === 'granted') return true;
  if (!chiedi) return false;
  return (await handle.requestPermission(opz)) === 'granted';
}

export async function usaCartella(handle) {
  radice = handle;
  await idb('readwrite', (s) => s.put(handle, 'radice'));
}

export async function scegliCartella() {
  const h = await window.showDirectoryPicker({ id: 'mapfinder', mode: 'readwrite', startIn: 'documents' });
  await usaCartella(h);
  return h;
}

// ---------------------------------------------------------------- file

function parti(percorso) { return percorso.split('/').filter(Boolean); }

async function cartellaDi(percorso, crea) {
  let d = radice;
  if (!d) throw new Error('Nessuna cartella MapFinder aperta');
  for (const p of parti(percorso)) d = await d.getDirectoryHandle(p, { create: crea });
  return d;
}

async function fileHandle(percorso, crea = false) {
  const p = parti(percorso);
  const nome = p.pop();
  const d = await cartellaDi(p.join('/'), crea);
  return d.getFileHandle(nome, { create: crea });
}

export class FileMancante extends Error {}

export async function leggiFile(percorso) {
  try {
    return await (await fileHandle(percorso)).getFile();
  } catch (e) {
    if (e.name === 'NotFoundError' || e.name === 'TypeMismatchError') throw new FileMancante(`File mancante nella cartella: ${percorso}`);
    throw e;
  }
}

export async function esiste(percorso) {
  try { await fileHandle(percorso); return true; } catch { return false; }
}

export async function leggiTesto(percorso) { return (await leggiFile(percorso)).text(); }
export async function leggiJSON(percorso) { return JSON.parse(await leggiTesto(percorso)); }

export async function scriviFile(percorso, contenuto) {
  const w = await (await fileHandle(percorso, true)).createWritable();
  await w.write(contenuto);
  await w.close();
}

export const scriviJSON = (percorso, dati) => scriviFile(percorso, JSON.stringify(dati, null, 1) + '\n');
