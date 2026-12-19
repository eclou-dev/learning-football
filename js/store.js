// Lernstand: liegt ausschließlich im localStorage dieses Geräts.
const KEY = 'fussball-lernen-v1';

const fresh = () => ({
  v: 1,
  created: Date.now(),
  cards: {},     // kartenId -> { s, due, reps, lapses, ko, last }
  lessons: {},   // lektionId -> { done, score, total }
  days: {},      // 'YYYY-MM-DD' -> { n, ok }
  settings: { goal: 30 },
  songs: [],     // eigene Liedtexte: { id, title, text, created } – nur auf diesem Gerät
});

let state = fresh();

export function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && raw.v === 1) state = { ...fresh(), ...raw, settings: { ...fresh().settings, ...raw.settings } };
  } catch { state = fresh(); }
  return state;
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Speichern fehlgeschlagen', e); }
}

export const get = () => state;

export function dayKey(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function countAnswer(correct) {
  const k = dayKey();
  const d = (state.days[k] ||= { n: 0, ok: 0 });
  d.n++;
  if (correct) d.ok++;
}

export function today() {
  return state.days[dayKey()] || { n: 0, ok: 0 };
}

export function streak() {
  const d = new Date();
  if (!state.days[dayKey(d)]?.n) d.setDate(d.getDate() - 1); // heute noch nicht gelernt: Serie zählt bis gestern
  let n = 0;
  while (state.days[dayKey(d)]?.n) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export function exportData() {
  return JSON.stringify({ app: 'fussball-lernen', exported: new Date().toISOString(), state }, null, 1);
}

export function importData(text) {
  const obj = JSON.parse(text);
  const s = obj.state || obj;
  if (s?.v !== 1 || typeof s.cards !== 'object') throw new Error('Keine gültige Sicherung');
  state = { ...fresh(), ...s };
  save();
}

export function reset() {
  state = fresh();
  save();
}
