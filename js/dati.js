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
