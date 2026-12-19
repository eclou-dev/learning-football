// Lädt die Lerninhalte (content/*.json) und baut Lernplan und Kartenindex.
export const AREAS = {
  koeln:     { key: 'koeln',     name: '1. FC Köln',           short: 'Köln',      weight: 45 },
  bvb:       { key: 'bvb',       name: 'Borussia Dortmund',    short: 'BVB',       weight: 30 },
  allgemein: { key: 'allgemein', name: 'Fußball in Deutschland', short: 'Allgemein', weight: 25 },
};
export const TIERS = {
  muss:   { key: 'muss',   name: 'Muss',   hint: 'Woche 1 – das Wichtigste für jedes Gespräch' },
  sollte: { key: 'sollte', name: 'Sollte', hint: 'Woche 2 – damit kannst du mitreden' },
  kann:   { key: 'kann',   name: 'Kann',   hint: 'Woche 3 – Details für echte Fans' },
};

export const C = {
  areas: {},        // area -> Datei-Inhalt
  lessons: [],      // alle Lektionen in Lernplan-Reihenfolge
  lessonById: {},
  cardById: {},     // kartenId -> { ...karte, area, lessonId }
  termCards: [],    // aus Smalltalk-Begriffen erzeugte Karten
  people: [],       // „Köpfe“: Trainer, Führung, Spieler
  peopleStand: {},  // area -> Stand der Köpfe-Liste
  personCards: [],  // aus den Köpfen erzeugte Karten
};

export const GROUPS = {
  trainer: 'Trainerteam', fuehrung: 'Führung', tor: 'Tor', abwehr: 'Abwehr',
  mittelfeld: 'Mittelfeld', sturm: 'Sturm', verband: 'Verband & Nationalteam', klub: 'Andere Klubs',
};

/** Rolle inkl. Verein (bei „Allgemein“ steht der Verein separat in club) */
export const credit = ph => ph ? `Foto: ${ph.author} · ${ph.license}` : '';
export const roleLabel = p => (p.club ? `${p.role} · ${p.club}` : p.role);

export async function loadContent() {
  const keys = Object.keys(AREAS);
  const results = await Promise.all(keys.map(async k => {
    try {
      const r = await fetch(`content/${k}.json`, { cache: 'no-cache' });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  }));
  keys.forEach((k, i) => { if (results[i]) C.areas[k] = results[i]; });

  const people = await Promise.all(keys.map(async k => {
    try {
      const r = await fetch(`content/koepfe/${k}.json`, { cache: 'no-cache' });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  }));
  keys.forEach((k, i) => {
    if (!people[i]) return;
    C.peopleStand[k] = people[i].stand;
    for (const p of people[i].people || []) C.people.push({ ...p, area: k });
  });
  // Fotos (Wikimedia Commons, frei lizenziert) mit Bildnachweis
  try {
    const r = await fetch('content/koepfe/fotos.json', { cache: 'no-cache' });
    const photos = r.ok ? (await r.json()).photos || {} : {};
    for (const p of C.people) if (photos[p.id]?.src) p.photo = photos[p.id];
  } catch { /* ohne Fotos weiter */ }
  buildPersonCards();

  for (const [area, data] of Object.entries(C.areas)) {
    for (const l of data.lessons || []) {
      l.area = area;
      C.lessonById[l.id] = l;
      for (const c of l.cards || []) C.cardById[c.id] = { ...c, area, lessonId: l.id, volatile: c.volatile || l.volatile };
    }
    for (const t of data.smalltalk?.terms || []) {
      const card = { id: `st:${t.id}`, type: 'term', area, term: t.term, meaning: t.meaning, example: t.example };
      C.cardById[card.id] = card;
      C.termCards.push(card);
    }
  }
  C.lessons = buildPlan();
  return C;
}

// Aus jeder Person entstehen Karten: „Welche Rolle hat …?“ und – wenn die Rolle eindeutig ist – „Wer ist …?“.
// Mit Foto zusätzlich: „Wer ist das?“ (Foto → Name) und „Welches Foto zeigt …?“ (Name → Foto).
function buildPersonCards() {
  for (const area of Object.keys(AREAS)) {
    const ps = C.people.filter(p => p.area === area);
    const count = {};
    ps.forEach(p => { count[roleLabel(p)] = (count[roleLabel(p)] || 0) + 1; });
    for (const p of ps) {
      const base = { area, person: p, volatile: true, key: !!p.key };
      const cards = [{ ...base, id: `kp:${p.id}:rolle`, type: 'person-role' }];
      if (count[roleLabel(p)] === 1) cards.push({ ...base, id: `kp:${p.id}:wer`, type: 'person-who' });
      if (p.photo) {
        cards.push({ ...base, id: `kp:${p.id}:foto`, type: 'person-photo' });
        // Name → Foto braucht mindestens drei weitere Fotos im selben Bereich
        if (ps.filter(o => o.photo).length >= 4) cards.push({ ...base, id: `kp:${p.id}:gesicht`, type: 'person-face' });
      }
      for (const c of cards) { C.cardById[c.id] = c; C.personCards.push(c); }
    }
  }
}

// Lernplan: erst alle „Muss“-Lektionen, dann „Sollte“, dann „Kann“.
// Innerhalb einer Stufe werden die Bereiche nach Gewicht gemischt (Köln 45 / BVB 30 / Allgemein 25).
function buildPlan() {
  const plan = [];
  for (const tier of Object.keys(TIERS)) {
    const queues = {};
    for (const [area, data] of Object.entries(C.areas)) {
      queues[area] = (data.lessons || []).filter(l => l.tier === tier);
    }
    const taken = Object.fromEntries(Object.keys(queues).map(a => [a, 0]));
    const total = Object.values(queues).reduce((n, q) => n + q.length, 0);
    for (let i = 0; i < total; i++) {
      let best = null, bestScore = Infinity;
      for (const a of Object.keys(queues)) {
        if (taken[a] >= queues[a].length) continue;
        // Anteil bereits eingeplanter Lektionen dieses Bereichs, relativ zu seiner Lektionszahl
        const score = (taken[a] + 0.5) / queues[a].length;
        if (score < bestScore) { bestScore = score; best = a; }
      }
      plan.push(queues[best][taken[best]++]);
    }
  }
  return plan;
}

export const lessonsOfArea = area => C.lessons.filter(l => l.area === area);

export function standLabel(area) {
  const s = C.areas[area]?.stand;
  if (!s) return '';
  const [y, m] = s.split('-').map(Number);
  const months = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
  return `Stand ${months[m - 1]} ${y}`;
}

export function lessonMinutes(l) {
  const sec = (l.story?.length || 0) * 35 + (l.cards?.length || 0) * 20;
  return Math.max(2, Math.round(sec / 60));
}

// ---------------------------------------------------------------- Eigene Lieder
// Jede Textzeile wird zu einer Karte „Wie geht es weiter?“ (vorherige Zeile als Hinweis).
// Gleiche Zeilen (Refrain) zählen nur einmal. Leere Zeilen trennen Strophen und sind keine Karten.
export const songLines = song => song.text.split(/\r?\n/).map(l => l.trim());

export function registerSongCards(songs) {
  for (const id of Object.keys(C.cardById)) if (id.startsWith('lied:')) delete C.cardById[id];
  for (const song of songs || []) {
    const lines = songLines(song);
    const seen = new Set();
    lines.forEach((line, i) => {
      if (!line || seen.has(line)) return;
      seen.add(line);
      let k = i - 1;
      while (k >= 0 && !lines[k]) k--;
      const id = `lied:${song.id}:${i}`;
      C.cardById[id] = { id, type: 'lyric', songId: song.id, title: song.title, idx: i, line, prev: k >= 0 ? lines[k] : '' };
    });
  }
}
export const songCards = song => Object.values(C.cardById).filter(c => c.type === 'lyric' && c.songId === song.id).sort((a, b) => a.idx - b.idx);
