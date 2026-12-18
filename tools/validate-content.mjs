#!/usr/bin/env node
// Prüft die Inhaltsdateien gegen content/SCHEMA.md.
// Aufruf: node tools/validate-content.mjs [datei.json ...]
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const AREAS = ['allgemein', 'koeln', 'bvb'];
const TIERS = ['muss', 'sollte', 'kann'];
const files = process.argv.slice(2).length
  ? process.argv.slice(2).filter(f => !f.includes('koepfe'))
  : AREAS.map(a => join(root, 'content', `${a}.json`)).filter(existsSync);

const errors = [];
const warnings = [];
const seen = new Set();
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);
const isStr = v => typeof v === 'string' && v.trim().length > 0;

function uniqueId(where, id) {
  if (!isStr(id)) return err(where, 'id fehlt');
  if (seen.has(id)) err(where, `doppelte id "${id}"`);
  seen.add(id);
}

function checkOptions(where, c) {
  if (!Array.isArray(c.options) || c.options.length < 3 || c.options.length > 4)
    return err(where, 'options braucht 3–4 Einträge');
  if (!c.options.every(isStr)) err(where, 'leere Option');
  if (new Set(c.options.map(o => o.trim().toLowerCase())).size !== c.options.length)
    err(where, 'Optionen nicht eindeutig');
  if (!Number.isInteger(c.answer) || c.answer < 0 || c.answer >= c.options.length)
    err(where, 'answer ist kein gültiger Index');
}

function checkCard(where, c, lessonId) {
  uniqueId(where, c.id);
  if (isStr(c.id) && !c.id.startsWith(lessonId + '-')) err(where, `id muss mit "${lessonId}-" beginnen`);
  if (!isStr(c.q)) err(where, 'q fehlt');
  switch (c.type) {
    case 'mc': checkOptions(where, c); break;
    case 'cloze':
      checkOptions(where, c);
      if (isStr(c.q) && c.q.split('___').length !== 2) err(where, 'cloze braucht genau ein "___"');
      break;
    case 'tf': if (typeof c.answer !== 'boolean') err(where, 'answer muss true/false sein'); break;
    case 'order':
      if (!Array.isArray(c.items) || c.items.length < 3 || c.items.length > 5) err(where, 'items braucht 3–5 Einträge');
      else if (new Set(c.items).size !== c.items.length) err(where, 'items nicht eindeutig');
      break;
    case 'match':
      if (!Array.isArray(c.pairs) || c.pairs.length < 3 || c.pairs.length > 4) err(where, 'pairs braucht 3–4 Paare');
      else {
        if (!c.pairs.every(p => Array.isArray(p) && p.length === 2 && p.every(isStr))) err(where, 'Paar ungültig');
        const l = c.pairs.map(p => p[0]), r = c.pairs.map(p => p[1]);
        if (new Set(l).size !== l.length || new Set(r).size !== r.length) err(where, 'Paare nicht eindeutig');
      }
      break;
    case 'flash': if (!isStr(c.a)) err(where, 'a fehlt'); break;
    default: err(where, `unbekannter type "${c.type}"`);
  }
  if (!isStr(c.explain) && c.type !== 'flash') warn(where, 'explain fehlt');
}

const summary = [];
for (const file of files) {
  let data;
  try { data = JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { err(file, `kein gültiges JSON: ${e.message}`); continue; }
  const f = data.area || file;
  if (!AREAS.includes(data.area)) err(f, 'area ungültig');
  if (!isStr(data.title)) err(f, 'title fehlt');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.stand || '')) err(f, 'stand muss YYYY-MM-DD sein');
  if (!Array.isArray(data.lessons) || !data.lessons.length) { err(f, 'lessons fehlt'); continue; }

  const tierCards = { muss: 0, sollte: 0, kann: 0 };
  let cards = 0;
  data.lessons.forEach((l, i) => {
    const w = `${f}/lesson[${i}]${l.id ? ' ' + l.id : ''}`;
    uniqueId(w, l.id);
    if (isStr(l.id) && !new RegExp(`^${data.area}-\\d{2}$`).test(l.id)) err(w, `id muss "${data.area}-NN" sein`);
    if (!TIERS.includes(l.tier)) err(w, 'tier ungültig');
    if (!isStr(l.title)) err(w, 'title fehlt');
    if (!isStr(l.icon)) warn(w, 'icon fehlt');
    if (!Array.isArray(l.story) || l.story.length < 2 || l.story.length > 5) err(w, 'story braucht 2–5 Karten');
    else l.story.forEach((s, j) => {
      if (!isStr(s.h) || !isStr(s.t)) err(`${w}/story[${j}]`, 'h und t nötig');
      else if (s.t.length > 600) err(`${w}/story[${j}]`, `Text zu lang (${s.t.length} > 600)`);
    });
    if (!Array.isArray(l.cards) || l.cards.length < 4 || l.cards.length > 8) err(w, 'cards braucht 4–8 Karten');
    (l.cards || []).forEach((c, j) => checkCard(`${w}/card[${j}]`, c, l.id));
    if (!Array.isArray(l.sources) || !l.sources.length) warn(w, 'sources fehlt');
    cards += (l.cards || []).length;
    if (TIERS.includes(l.tier)) tierCards[l.tier] += (l.cards || []).length;
  });

  const st = data.smalltalk || {};
  (st.terms || []).forEach((t, i) => { const w = `${f}/terms[${i}]`; uniqueId(w, t.id); if (!isStr(t.term) || !isStr(t.meaning)) err(w, 'term und meaning nötig'); });
  (st.phrases || []).forEach((p, i) => { const w = `${f}/phrases[${i}]`; uniqueId(w, p.id); if (!isStr(p.situation) || !isStr(p.say)) err(w, 'situation und say nötig'); });
  (st.donts || []).forEach((d, i) => { const w = `${f}/donts[${i}]`; uniqueId(w, d.id); if (!isStr(d.dont) || !isStr(d.why)) err(w, 'dont und why nötig'); });
  if ((st.terms || []).length < 4) warn(f, 'weniger als 4 Smalltalk-Begriffe (Quiz braucht Ablenker)');

  summary.push(`${data.area}: ${data.lessons.length} Lektionen, ${cards} Karten ` +
    `(muss ${tierCards.muss} / sollte ${tierCards.sollte} / kann ${tierCards.kann}), ` +
    `${(st.terms || []).length} Begriffe, ${(st.phrases || []).length} Sätze, ${(st.donts || []).length} No-Gos`);
}

// ---------- Köpfe ----------
const GROUPS = ['trainer', 'fuehrung', 'tor', 'abwehr', 'mittelfeld', 'sturm', 'verband', 'klub'];
const peopleFiles = process.argv.slice(2).length
  ? process.argv.slice(2).filter(f => f.includes('koepfe'))
  : AREAS.map(a => join(root, 'content', 'koepfe', `${a}.json`)).filter(existsSync);
for (const file of peopleFiles) {
  let data;
  try { data = JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { err(file, `kein gültiges JSON: ${e.message}`); continue; }
  const f = `koepfe/${data.area || file}`;
  if (!AREAS.includes(data.area)) err(f, 'area ungültig');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.stand || '')) err(f, 'stand muss YYYY-MM-DD sein');
  if (!Array.isArray(data.people) || data.people.length < 6) { err(f, 'people braucht mindestens 6 Einträge'); continue; }
  const names = new Set();
  data.people.forEach((p, i) => {
    const w = `${f}/people[${i}]${p.name ? ' ' + p.name : ''}`;
    uniqueId(w, p.id);
    if (isStr(p.id) && !p.id.startsWith(`${data.area}-k-`)) err(w, `id muss mit "${data.area}-k-" beginnen`);
    if (!isStr(p.name)) err(w, 'name fehlt');
    else { if (names.has(p.name)) err(w, 'Name doppelt'); names.add(p.name); }
    if (!GROUPS.includes(p.group)) err(w, `group ungültig (${GROUPS.join(', ')})`);
    if (!isStr(p.role)) err(w, 'role fehlt'); else if (p.role.length > 60) err(w, `role zu lang (${p.role.length} > 60)`);
    if (!isStr(p.fact)) err(w, 'fact fehlt'); else if (p.fact.length > 200) err(w, `fact zu lang (${p.fact.length} > 200)`);
    if (data.area === 'allgemein' && !isStr(p.club)) err(w, 'club fehlt (bei allgemein Pflicht)');
    if (p.number !== undefined && !(Number.isInteger(p.number) && p.number > 0 && p.number < 100)) err(w, 'number ungültig');
    if (p.key !== undefined && typeof p.key !== 'boolean') err(w, 'key muss true/false sein');
    if (!Array.isArray(p.sources) || !p.sources.length) warn(w, 'sources fehlt');
  });
  const roles = new Set(data.people.map(p => p.role));
  if (roles.size < 4) err(f, 'mindestens 4 verschiedene Rollen nötig (Ablenker)');
  summary.push(`koepfe/${data.area}: ${data.people.length} Personen (${data.people.filter(p => p.key).length} key), ` +
    GROUPS.map(g => [g, data.people.filter(p => p.group === g).length]).filter(x => x[1]).map(x => x.join(' ')).join(', '));
}

// Fotos: nur frei lizenziert, mit Urheber, Lizenz und Quelle; Datei muss vorhanden sein
const FOTOS = join(root, 'content', 'koepfe', 'fotos.json');
if (existsSync(FOTOS)) {
  const fotos = JSON.parse(readFileSync(FOTOS, 'utf8')).photos || {};
  const personIds = new Set(AREAS.flatMap(a => {
    const fp = join(root, 'content', 'koepfe', `${a}.json`);
    return existsSync(fp) ? JSON.parse(readFileSync(fp, 'utf8')).people.map(p => p.id) : [];
  }));
  const FREE = /^(cc0|public domain|pd|cc[ -]by(-sa)?([ -]\d(\.\d)?)?( [a-z-]+)?)$/i;
  let n = 0;
  for (const [id, ph] of Object.entries(fotos)) {
    const w = `koepfe/fotos/${id}`;
    if (!personIds.has(id)) err(w, 'keine Person mit dieser id');
    if (!ph.src) continue;
    n++;
    if (!existsSync(join(root, ph.src))) err(w, `Datei fehlt: ${ph.src}`);
    if (!isStr(ph.author)) err(w, 'author fehlt');
    if (!FREE.test(ph.license || '')) err(w, `Lizenz nicht frei: ${ph.license}`);
    if (!/^https:\/\/commons\.wikimedia\.org\//.test(ph.page || '')) err(w, 'page (Commons-Seite) fehlt');
  }
  summary.push(`koepfe/fotos: ${n} Fotos für ${personIds.size} Personen`);
}

summary.forEach(s => console.log('✓', s));
warnings.forEach(w => console.log('⚠', w));
errors.forEach(e => console.log('✗', e));
console.log(errors.length ? `\n${errors.length} Fehler` : '\nKeine Fehler.');
process.exit(errors.length ? 1 : 0);
