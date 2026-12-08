// Orologio di gioco con il calendario di Golarion (Manuale di gioco, pag. 419).
// Solo calcoli, niente pagina: lo usano il master (barra dell'orologio) e la TV (fascia e buio).
//
// stato.tempo = { dataIniziale: "4721-04-01", minuti, velocita, mostraSuTV }
// minuti = minuti di gioco trascorsi dalla mezzanotte della data iniziale (anche con decimali).
// Mesi, durata e giorni della settimana seguono il calendario terrestre con l'anno + 2700
// (4719 CA = 2019, come indica il manuale).

export const MESI = ['Abadius', 'Calistril', 'Pharast', 'Gozran', 'Desnus', 'Sarenith',
  'Erastus', 'Arodus', 'Rova', 'Lamashan', 'Neth', 'Kuthona'];
export const GIORNI = ['Lunadì', 'Lavordì', 'Prosperodì', 'Votodì', 'Fuocodì', 'Astrodì', 'Soledì'];
export const FASCE = [
  { id: 'alba', nome: 'Alba', icona: '🌅', da: 5, a: 7 },
  { id: 'mattina', nome: 'Mattina', icona: '☀️', da: 7, a: 12 },
  { id: 'pomeriggio', nome: 'Pomeriggio', icona: '🌤️', da: 12, a: 18 },
  { id: 'sera', nome: 'Sera', icona: '🌇', da: 18, a: 21 },
  { id: 'notte', nome: 'Notte', icona: '🌙', da: 21, a: 5 },
];
export const VELOCITA = [1, 2, 5, 10, 15, 30];   // minuti di gioco per minuto reale
export const BUIO_MASSIMO = 0.65;
const SCARTO_ANNI = 2700;
const GIORNO = 1440;

export function assicuraTempo(stato) {
  const t = stato.tempo && typeof stato.tempo === 'object' ? stato.tempo : (stato.tempo = {});
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.dataIniziale ?? '')) t.dataIniziale = '4721-04-01';
  if (!Number.isFinite(t.minuti) || t.minuti < 0) t.minuti = 8 * 60;
  if (!VELOCITA.includes(t.velocita)) t.velocita = 5;
  if (typeof t.mostraSuTV !== 'boolean') t.mostraSuTV = true;
  return t;
}

function inizioUTC(dataIniziale) {
  const [a, m, g] = dataIniziale.split('-').map(Number);
  const d = new Date(Date.UTC(2000, m - 1, g));
  d.setUTCFullYear(a - SCARTO_ANNI);
  return d.getTime();
}

export function momento(tempo) {
  const min = Math.floor(tempo.minuti);
  const d = new Date(inizioUTC(tempo.dataIniziale) + min * 60000);
  const minutiGiorno = d.getUTCHours() * 60 + d.getUTCMinutes();
  return {
    anno: d.getUTCFullYear() + SCARTO_ANNI, mese: d.getUTCMonth(), giorno: d.getUTCDate(),
    settimana: (d.getUTCDay() + 6) % 7, ora: d.getUTCHours(), minuto: d.getUTCMinutes(), minutiGiorno,
    giornoCampagna: Math.floor(min / GIORNO) + 1,
  };
}

// La data iniziale parte a mezzanotte, quindi i minuti del giorno sono minuti % 1440.
export function fasciaDi(minutiGiorno) {
  const h = minutiGiorno / 60;
  return FASCE.find((f) => (f.da < f.a ? h >= f.da && h < f.a : h >= f.da || h < f.a));
}

// Inizio e fine (minuti assoluti) della fascia in corso.
export function limitiFascia(minuti) {
  const m = Math.floor(minuti);
  const giorno = Math.floor(m / GIORNO) * GIORNO;
  const f = fasciaDi(m - giorno);
  if (f.da < f.a) return { inizio: giorno + f.da * 60, fine: giorno + f.a * 60 };
  // Notte: dalle 21 alle 5 del giorno dopo
  return m - giorno >= f.da * 60
    ? { inizio: giorno + f.da * 60, fine: giorno + GIORNO + f.a * 60 }
    : { inizio: giorno - GIORNO + f.da * 60, fine: giorno + f.a * 60 };
}

export function fasciaSuccessiva(fascia) {
  return FASCE[(FASCE.indexOf(fascia) + 1) % FASCE.length];
}

// Buio sugli esterni: 0 di giorno, sale dalle 17 alle 21, massimo fino alle 4, scende fino alle 7.
export function buioDi(minutiGiorno) {
  const h = minutiGiorno / 60;
  const liscio = (x) => x * x * (3 - 2 * x);
  if (h >= 7 && h < 17) return 0;
  if (h >= 17 && h < 21) return BUIO_MASSIMO * liscio((h - 17) / 4);
  if (h >= 4 && h < 7) return BUIO_MASSIMO * liscio((7 - h) / 3);
  return BUIO_MASSIMO;
}

export const testoData = (m) => `${GIORNI[m.settimana]} ${m.giorno} ${MESI[m.mese]} ${m.anno} CA`;
export const testoOra = (m) => `${String(m.ora).padStart(2, '0')}:${String(m.minuto).padStart(2, '0')}`;

// Quello che la TV deve sapere (niente ore e minuti: i giocatori vedono la fascia).
export function datiTV(tempo) {
  const m = momento(tempo);
  const f = fasciaDi(m.minutiGiorno);
  return {
    mostra: tempo.mostraSuTV, fascia: f.nome, icona: f.icona, data: `${m.giorno} ${MESI[m.mese]}`,
    giorno: m.giornoCampagna, buio: Math.round(buioDi(m.minutiGiorno) * 100) / 100,
  };
}
