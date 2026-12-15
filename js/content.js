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
};

export async function loadContent() {
  const keys = Object.keys(AREAS);
  const results = await Promise.all(keys.map(async k => {
    try {
      const r = await fetch(`content/${k}.json`, { cache: 'no-cache' });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  }));
  keys.forEach((k, i) => { if (results[i]) C.areas[k] = results[i]; });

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
