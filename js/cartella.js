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

// Cartella di backup scelta dal master (facoltativa; altrimenti la sottocartella "backup").
export async function cartellaBackupRicordata() {
  try { return (await idb('readonly', (s) => s.get('backup'))) ?? null; } catch { return null; }
}
export async function ricordaCartellaBackup(handle) {
  await idb('readwrite', (s) => (handle ? s.put(handle, 'backup') : s.delete('backup')));
}
export async function scegliCartellaBackup() {
  const h = await window.showDirectoryPicker({ id: 'mapfinder-backup', mode: 'readwrite', startIn: 'documents' });
  await ricordaCartellaBackup(h);
  return h;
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

// Ogni scrittura nella cartella segna che c'è qualcosa di nuovo da copiare nel backup.
export const modifiche = { dalBackup: false };

export async function scriviFile(percorso, contenuto) {
  const w = await (await fileHandle(percorso, true)).createWritable();
  await w.write(contenuto);
  await w.close();
  modifiche.dalBackup = true;
}

// Copia ricorsiva di una cartella (salta i nomi per cui escludi() è vero).
export async function copiaCartella(da, a, escludi = () => false) {
  for await (const [nome, h] of da.entries()) {
    if (escludi(nome)) continue;
    if (h.kind === 'directory') {
      await copiaCartella(h, await a.getDirectoryHandle(nome, { create: true }));
    } else {
      const w = await (await a.getFileHandle(nome, { create: true })).createWritable();
      await w.write(await h.getFile());
      await w.close();
    }
  }
}

// Cerca la vera cartella dati dentro quella scelta (es. lo zip estratto crea
// "MapFinder-dati\MapFinder"): la prima con un indice.json che contiene mappe.
export async function cercaCartellaDati(cartella, profondita = 2) {
  try {
    const f = await (await cartella.getFileHandle('indice.json')).getFile();
    const indice = JSON.parse(await f.text());
    if (indice.avventure?.some((a) => a.mappe?.length)) return cartella;
  } catch { /* nessun indice valido qui */ }
  if (profondita <= 0) return null;
  for await (const [nome, h] of cartella.entries()) {
    if (h.kind !== 'directory' || nome === 'backup' || nome.startsWith('MapFinder-2')) continue;
    const trovata = await cercaCartellaDati(h, profondita - 1);
    if (trovata) return trovata;
  }
  return null;
}

export const scriviJSON = (percorso, dati) => scriviFile(percorso, JSON.stringify(dati, null, 1) + '\n');
