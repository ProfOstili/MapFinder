// Accesso minimo all'API REST di GitHub per leggere e scrivere file del repo.
// Il token (fine-grained, permesso "Contents: read and write" solo su questo repo)
// resta nel localStorage del browser del master e non viene mai scritto nel repo.

const CHIAVE_TOKEN = 'mapfinder:token';

export function leggiToken() { return localStorage.getItem(CHIAVE_TOKEN) || ''; }
export function scriviToken(t) {
  if (t) localStorage.setItem(CHIAVE_TOKEN, t.trim()); else localStorage.removeItem(CHIAVE_TOKEN);
}

function aBase64(testo) {
  const byte = new TextEncoder().encode(testo);
  let s = '';
  for (let i = 0; i < byte.length; i += 0x8000) s += String.fromCharCode(...byte.subarray(i, i + 0x8000));
  return btoa(s);
}

function daBase64(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const byte = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(byte);
}

export class ErroreGitHub extends Error {
  constructor(stato, messaggio) { super(messaggio); this.stato = stato; }
}

export class GitHub {
  constructor(proprietario, repo) {
    this.base = `https://api.github.com/repos/${proprietario}/${repo}`;
  }

  get token() { return leggiToken(); }

  async richiesta(metodo, percorso, corpo) {
    const intestazioni = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (this.token) intestazioni.Authorization = `Bearer ${this.token}`;
    if (corpo) intestazioni['Content-Type'] = 'application/json';
    let r;
    try {
      r = await fetch(this.base + percorso, { method: metodo, headers: intestazioni, body: corpo ? JSON.stringify(corpo) : undefined, cache: 'no-store' });
    } catch {
      throw new ErroreGitHub(0, 'Connessione assente: impossibile raggiungere GitHub');
    }
    if (r.status === 204) return null;
    const dati = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = {
        401: 'Token non valido o scaduto',
        403: 'Permessi insufficienti (il token deve poter scrivere i contenuti del repo)',
        404: 'Non trovato',
      }[r.status] ?? (dati?.message || `Errore GitHub ${r.status}`);
      throw new ErroreGitHub(r.status, msg);
    }
    return dati;
  }

  async infoRepo() { return this.richiesta('GET', ''); }

  async ramoPredefinito() {
    if (!this._ramo) this._ramo = (await this.infoRepo()).default_branch;
    return this._ramo;
  }

  async leggiFile(percorso, ramo) {
    try {
      const d = await this.richiesta('GET', `/contents/${percorso}?ref=${encodeURIComponent(ramo)}`);
      return { testo: daBase64(d.content), sha: d.sha };
    } catch (e) {
      if (e.stato === 404) return null;
      throw e;
    }
  }

  async scriviFile(percorso, ramo, testo, messaggio, sha) {
    const corpo = { message: messaggio, content: aBase64(testo), branch: ramo };
    if (sha) corpo.sha = sha;
    const d = await this.richiesta('PUT', `/contents/${percorso}`, corpo);
    return d.content.sha;
  }

  async esisteRamo(ramo) {
    try { await this.richiesta('GET', `/git/ref/heads/${encodeURIComponent(ramo)}`); return true; }
    catch (e) { if (e.stato === 404) return false; throw e; }
  }

  // Crea un branch "orfano" (senza la storia del codice) che contiene solo un LEGGIMI.
  async creaRamoOrfano(ramo, leggimi) {
    const albero = await this.richiesta('POST', '/git/trees', {
      tree: [{ path: 'LEGGIMI.md', mode: '100644', type: 'blob', content: leggimi }],
    });
    const commit = await this.richiesta('POST', '/git/commits', {
      message: 'Crea il branch dei salvataggi di MapFinder', tree: albero.sha, parents: [],
    });
    await this.richiesta('POST', '/git/refs', { ref: `refs/heads/${ramo}`, sha: commit.sha });
  }
}
