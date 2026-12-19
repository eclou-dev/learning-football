#!/usr/bin/env node
// Holt frei lizenzierte Fotos der „Köpfe“ von Wikimedia Commons (über Wikidata) samt Bildnachweis.
//
//   node tools/fetch-photos.mjs resolve    Sucht für Personen ohne Eintrag passende Wikidata-Einträge
//                                          und zeigt Kandidaten an. Treffer bitte prüfen, bevor sie bleiben.
//   node tools/fetch-photos.mjs download   Lädt für alle Einträge mit Wikidata-ID Bild und Lizenz
//                                          (Rohbild nach tools/.photo-cache/, Angaben nach fotos.json).
//   node tools/fetch-photos.mjs candidates Sucht auf Commons Fotos für Personen ohne Wikidata-Bild.
//   node tools/crop-photos.mjs             Schneidet die Rohbilder quadratisch zu (img/koepfe/<id>.jpg).
//
// Nur Bilder unter freien Lizenzen (CC0, Public Domain, CC BY, CC BY-SA) werden übernommen.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PEOPLE_DIR = join(root, 'content', 'koepfe');
const FOTOS = join(PEOPLE_DIR, 'fotos.json');
const CACHE = join(root, 'tools', '.photo-cache');
const UA = 'fussball-lern-app-fotos/1.0 (Bildnachweise fuer eine private Lern-App)';
const FREE = /^(cc0|public domain|pd|cc[ -]by(-sa)?[ -]?\d(\.\d)?( [a-z-]+)?|cc[ -]by(-sa)?)$/i;

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Wikimedia begrenzt Anfragen streng: Abstand halten und bei 429 die verlangte Wartezeit (Retry-After) einhalten
let last = 0;
async function politeFetch(url) {
  for (let attempt = 0; ; attempt++) {
    const wait = last + 1500 - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.ok) return res;
    if ((res.status === 429 || res.status >= 500) && attempt < 6) {
      const after = Number(res.headers.get('retry-after')) || 10 * 2 ** attempt;
      console.warn(`… HTTP ${res.status}, warte ${after} s`);
      await sleep((after + 1) * 1000);
      continue;
    }
    throw new Error(`HTTP ${res.status} für ${url}`);
  }
}
const getJson = async url => (await politeFetch(url)).json();
const stripHtml = s => (s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, ' ').trim();

function loadPeople() {
  const people = [];
  for (const f of readdirSync(PEOPLE_DIR).filter(f => f.endsWith('.json') && f !== 'fotos.json')) {
    const d = JSON.parse(readFileSync(join(PEOPLE_DIR, f), 'utf8'));
    for (const p of d.people || []) people.push({ ...p, area: d.area });
  }
  return people;
}
// Einträge mit "skip" (Begründung) wurden von Hand aussortiert und werden nicht erneut geladen.
const loadFotos = () => existsSync(FOTOS) ? JSON.parse(readFileSync(FOTOS, 'utf8')) : { photos: {} };
const saveFotos = d => writeFileSync(FOTOS, JSON.stringify(d, null, 1) + '\n');

const WD = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
const claimVal = (e, p) => e.claims?.[p]?.[0]?.mainsnak?.datavalue?.value;

const FOOTBALL = /fußball|football|soccer|trainer|funktionär|sportmanager|sportdirektor|manager|torwart|torhüter/i;
const describe = e => {
  const born = claimVal(e, 'P569')?.time?.slice(1, 11) || '';
  const desc = e.descriptions?.de?.value || e.descriptions?.en?.value || '';
  return { id: e.id, desc, born, image: claimVal(e, 'P18') || '' };
};

async function resolve() {
  const fotos = loadFotos();
  const open = loadPeople().filter(p => !fotos.photos[p.id]?.qid);
  // 1) gebündelt: Name = Titel des Artikels in der deutschen Wikipedia (bis 50 je Anfrage)
  for (let i = 0; i < open.length; i += 50) {
    const batch = open.slice(i, i + 50);
    const g = await getJson(WD + `action=wbgetentities&props=claims|descriptions|sitelinks&sitefilter=dewiki&languages=de|en`
      + `&sites=dewiki&titles=${encodeURIComponent(batch.map(p => p.name).join('|'))}`);
    for (const e of Object.values(g.entities || {})) {
      if (e.missing !== undefined) continue;
      const title = e.sitelinks?.dewiki?.title;
      const p = batch.find(x => x.name === title);
      const c = describe(e);
      if (!p) continue;
      const ok = FOOTBALL.test(c.desc);
      console.log(`${ok ? '✓' : '?'} ${p.id} (${p.name}, ${p.role}) → ${c.id} ${c.born} ${c.desc}${c.image ? ' [Bild]' : ' [kein Bild]'}`);
      if (ok) fotos.photos[p.id] = { qid: c.id };
    }
  }
  saveFotos(fotos);
  // 2) Rest einzeln über die Suche
  for (const p of open.filter(p => !fotos.photos[p.id]?.qid)) {
    const s = await getJson(WD + `action=wbsearchentities&type=item&limit=6&language=de&uselang=de&search=${encodeURIComponent(p.name)}`);
    const ids = (s.search || []).map(x => x.id);
    if (!ids.length) { console.log(`✗ ${p.id} (${p.name}): kein Wikidata-Treffer`); continue; }
    const g = await getJson(WD + `action=wbgetentities&props=claims|descriptions&languages=de|en&ids=${ids.join('|')}`);
    const cands = ids.map(id => describe(g.entities[id]));
    const fit = cands.find(c => FOOTBALL.test(c.desc));
    console.log(`${fit ? '✓' : '?'} ${p.id} (${p.name}, ${p.role}) [Suche]`);
    for (const c of cands) console.log(`    ${c === fit ? '→' : ' '} ${c.id}  ${c.born}  ${c.desc}${c.image ? '  [Bild]' : ''}`);
    if (fit) fotos.photos[p.id] = { qid: fit.id };
    saveFotos(fotos);
  }
}

// Gebündelt: Bildnamen (Wikidata) und Lizenzen (Commons) für bis zu 50 Personen je Anfrage.
// Vorschaubilder in einer Standardbreite (960 px), die Wikimedia bevorzugt ausliefert.
async function download() {
  const fotos = loadFotos();
  mkdirSync(CACHE, { recursive: true });
  const todo = Object.entries(fotos.photos).filter(([id, f]) => f.qid && !f.skip && !(f.src && existsSync(join(CACHE, `${id}.jpg`))));
  const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

  for (const part of chunks(todo.filter(([, f]) => !f.file), 50)) {
    const g = await getJson(WD + `action=wbgetentities&props=claims&ids=${part.map(([, f]) => f.qid).join('|')}`);
    for (const [id, f] of part) {
      f.file = claimVal(g.entities[f.qid] || {}, 'P18');
      if (!f.file) { console.log(`✗ ${id}: kein Bild bei ${f.qid}`); delete f.file; }
    }
  }
  const info = {};
  for (const part of chunks(todo.filter(([, f]) => f.file), 50)) {
    const r = await getJson('https://commons.wikimedia.org/w/api.php?format=json&action=query&prop=imageinfo'
      + `&iiprop=url|extmetadata&iiurlwidth=960&titles=${encodeURIComponent(part.map(([, f]) => 'File:' + f.file).join('|'))}`);
    const norm = Object.fromEntries((r.query.normalized || []).map(n => [n.to, n.from]));
    for (const pg of Object.values(r.query.pages)) info[(norm[pg.title] || pg.title).replace(/^File:/, '')] = pg.imageinfo?.[0];
  }
  for (const [id, f] of todo) {
    const ii = f.file && (info[f.file] || info[f.file.replace(/_/g, ' ')]);
    if (!ii) continue;
    const m = ii.extmetadata || {};
    const license = stripHtml(m.LicenseShortName?.value);
    if (!FREE.test(license)) { console.log(`✗ ${id}: Lizenz „${license}“ nicht frei genug – übersprungen`); continue; }
    const res = await politeFetch(ii.thumburl || ii.url);
    writeFileSync(join(CACHE, `${id}.jpg`), Buffer.from(await res.arrayBuffer()));
    Object.assign(f, {
      src: `img/koepfe/${id}.jpg`,
      author: stripHtml(m.Artist?.value).slice(0, 120) || 'unbekannt',
      license,
      licenseUrl: m.LicenseUrl?.value || '',
      page: ii.descriptionurl,
    });
    console.log(`✓ ${id}: ${f.file} (${license}, ${f.author})`);
    saveFotos(fotos);
  }
  saveFotos(fotos);
}

// Für Personen ohne Wikidata-Bild: Commons-Suche, bis zu 3 Kandidaten je Person als <id>~N.jpg
// in den Cache laden und in candidates.json auflisten. Passendes Bild dann von Hand als "file" eintragen.
async function candidates() {
  const fotos = loadFotos();
  mkdirSync(CACHE, { recursive: true });
  const people = loadPeople().filter(p => !fotos.photos[p.id]?.src && !fotos.photos[p.id]?.file);
  const list = {};
  for (const p of people) {
    const r = await getJson('https://commons.wikimedia.org/w/api.php?format=json&action=query&generator=search'
      + `&gsrnamespace=6&gsrlimit=3&gsrsearch=${encodeURIComponent(`"${p.name}" filetype:bitmap`)}`
      + '&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=500');
    const pages = Object.values(r.query?.pages || {}).sort((a, b) => a.index - b.index);
    list[p.id] = [];
    for (const [i, pg] of pages.entries()) {
      const ii = pg.imageinfo?.[0];
      const license = stripHtml(ii?.extmetadata?.LicenseShortName?.value);
      if (!ii || !FREE.test(license)) continue;
      const res = await politeFetch(ii.thumburl || ii.url);
      writeFileSync(join(CACHE, `${p.id}~${i + 1}.jpg`), Buffer.from(await res.arrayBuffer()));
      list[p.id].push({ n: i + 1, file: pg.title.replace(/^File:/, ''), license });
    }
    console.log(`${p.id} (${p.name}): ${list[p.id].map(c => c.file).join(' | ') || 'nichts gefunden'}`);
  }
  writeFileSync(join(CACHE, 'candidates.json'), JSON.stringify(list, null, 1) + '\n');
}

const cmd = process.argv[2];
if (cmd === 'resolve') await resolve();
else if (cmd === 'download') await download();
else if (cmd === 'candidates') await candidates();
else console.log('Aufruf: node tools/fetch-photos.mjs resolve|download|candidates');
