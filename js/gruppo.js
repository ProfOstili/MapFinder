// Personaggi del gruppo: i nomi usati da diario, bottino e acquisti.
// Stanno in stato.autori (insieme a "Gruppo", l'autore generico del diario) e si salvano con la partita.
// Rinominare un personaggio aggiorna anche le note e gli oggetti che lo citano.

import { assicuraDiario, AUTORE_PREDEFINITO } from './diario.js';

export function personaggi(stato) {
  assicuraDiario(stato);
  return stato.autori.filter((n) => n !== AUTORE_PREDEFINITO);
}

// Quante note del diario e quanti oggetti del bottino portano quel nome.
export function usiPersonaggio(stato, nome) {
  const note = assicuraDiario(stato).filter((n) => n.autore === nome).length;
  const oggetti = (stato.bottino ?? []).filter((b) => b.chi === nome).length;
  return { note, oggetti };
}

// Restituisce un messaggio d'errore, oppure '' se il nome va bene.
function controllaNome(stato, nome, escluso = null) {
  if (!nome) return 'Scrivi un nome.';
  if (nome === AUTORE_PREDEFINITO) return `"${AUTORE_PREDEFINITO}" è il nome per tutto il gruppo: scegline un altro.`;
  if (nome !== escluso && stato.autori.includes(nome)) return `C'è già un personaggio di nome "${nome}".`;
  return '';
}

export function aggiungiPersonaggio(stato, nome) {
  assicuraDiario(stato);
  nome = (nome ?? '').trim();
  const errore = controllaNome(stato, nome);
  if (!errore) stato.autori.push(nome);
  return errore;
}

export function rinominaPersonaggio(stato, vecchio, nuovo) {
  assicuraDiario(stato);
  nuovo = (nuovo ?? '').trim();
  if (nuovo === vecchio) return '';
  const errore = controllaNome(stato, nuovo, vecchio);
  if (errore) return errore;
  stato.autori = stato.autori.map((n) => (n === vecchio ? nuovo : n));
  for (const n of stato.diario) if (n.autore === vecchio) n.autore = nuovo;
  for (const b of stato.bottino ?? []) if (b.chi === vecchio) b.chi = nuovo;
  for (const o of stato.negozio?.ordini ?? []) if (o.chi === vecchio) o.chi = nuovo;
  for (const v of stato.iniziativa?.voci ?? []) if (v.tipo === 'pg' && v.nome === vecchio) v.nome = nuovo;
  if (stato.pfGruppo?.[vecchio]) { stato.pfGruppo[nuovo] = stato.pfGruppo[vecchio]; delete stato.pfGruppo[vecchio]; }
  return '';
}

// Toglie il nome dall'elenco: note e oggetti già assegnati lo conservano.
export function togliPersonaggio(stato, nome) {
  assicuraDiario(stato);
  stato.autori = stato.autori.filter((n) => n !== nome || n === AUTORE_PREDEFINITO);
}
