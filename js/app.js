import * as store from './store.js';
import { schedule, isDue, MASTERED, nextDueLabel } from './srs.js';
import { C, AREAS, TIERS, GROUPS, loadContent, standLabel, lessonMinutes, roleLabel, credit, registerSongCards, songCards, songLines } from './content.js';
import { renderCard } from './quiz.js';
import { esc, shuffle, el, toast, relTime, initialsOf } from './util.js';

const view = document.getElementById('view');
let cleanupFns = [];
const onLeave = fn => cleanupFns.push(fn);
const S = () => store.get();

// ---------------------------------------------------------------- Router
const routes = {
  heute: viewToday,
  pfad: viewPath,
  lektion: viewLesson,
  wiederholen: viewReview,
  smalltalk: viewSmalltalk,
  begriffe: viewTermPractice,
  schwach: viewWeakPractice,
  koepfe: viewPeople,
  'koepfe-ueben': viewPeoplePractice,
  bildnachweise: viewCredits,
  lieder: viewSongs,
  lied: viewSong,
  'lied-bearbeiten': viewSongEdit,
  'lied-ueben': viewSongPractice,
  news: viewNews,
  profil: viewProfile,
};

function route() {
  cleanupFns.splice(0).forEach(fn => fn());
  document.body.classList.remove('in-session');
  const [name, ...args] = (location.hash.replace(/^#\/?/, '') || 'heute').split('/');
  const fn = routes[name] || viewToday;
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.tab === name ||
    (name === 'lektion' && a.dataset.tab === 'pfad') || (['begriffe', 'lieder', 'lied', 'lied-bearbeiten', 'lied-ueben'].includes(name) && a.dataset.tab === 'smalltalk') || (['koepfe-ueben', 'bildnachweise'].includes(name) && a.dataset.tab === 'koepfe')));
  view.innerHTML = '';
  window.scrollTo(0, 0);
  fn(...args.map(decodeURIComponent));
}
const go = hash => { if (location.hash === hash) route(); else location.hash = hash; };

// ---------------------------------------------------------------- Helfer
const knownCards = () => Object.entries(S().cards).filter(([id]) => C.cardById[id]);
const dueCards = () => knownCards().filter(([, cs]) => isDue(cs)).map(([id]) => C.cardById[id]);
const nextLesson = () => C.lessons.find(l => !S().lessons[l.id]);
const lessonDone = l => !!S().lessons[l.id];
const lessonMastery = l => {
  const cards = l.cards || [];
  if (!cards.length) return 0;
  return cards.filter(c => (S().cards[c.id]?.s || 0) >= MASTERED).length / cards.length;
};
const areaChip = area => area ? `<span class="chip ${area}">${esc(AREAS[area]?.short || area)}</span>` : '<span class="chip">🎵 Lied</span>';

function lessonRow(l, { next = false } = {}) {
  const done = lessonDone(l);
  const m = Math.round(lessonMastery(l) * 100);
  const state = done ? (m >= 80 ? '⭐' : '✓') : next ? '▶' : '';
  return `
    <a class="card tap lesson-row ${l.area} ${done ? 'done' : ''} ${next ? 'next' : ''}" href="#/lektion/${encodeURIComponent(l.id)}">
      <div class="row">
        <div class="icon-bubble">${esc(l.icon || '⚽')}</div>
        <div class="grow">
          <div class="title">${esc(l.title)}</div>
          <div class="small muted">${areaChip(l.area)} ${TIERS[l.tier]?.name || ''} · ${lessonMinutes(l)} Min.
            ${done && m > 0 ? ` · ${m} % sitzen` : ''}${l.volatile ? ' · <span title="zeitabhängig">🕒</span>' : ''}</div>
        </div>
        <div class="state">${state}</div>
      </div>
    </a>`;
}

function ring(value, goal) {
  const r = 36, c = 2 * Math.PI * r, p = Math.min(1, goal ? value / goal : 0);
  return `<div class="ring">
    <svg width="84" height="84" viewBox="0 0 84 84">
      <circle cx="42" cy="42" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="9"/>
      <circle cx="42" cy="42" r="${r}" fill="none" stroke="var(--brand)" stroke-width="9" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/>
    </svg>
    <div class="lbl">${p >= 1 ? '✓' : `${value}`}<small>${p >= 1 ? 'geschafft' : `von ${goal}`}</small></div>
  </div>`;
}

function allPhrases() {
  return Object.entries(C.areas).flatMap(([area, d]) => (d.smalltalk?.phrases || []).map(p => ({ ...p, area })));
}

// ---------------------------------------------------------------- Heute
function viewToday() {
  const st = S();
  const t = store.today();
  const goal = st.settings.goal;
  const due = dueCards();
  const next = nextLesson();
  const streak = store.streak();
  const doneLessons = C.lessons.filter(lessonDone).length;
  const phrases = allPhrases();
  const tip = phrases.length ? phrases[[...store.dayKey()].reduce((n, ch) => n + ch.charCodeAt(0), 0) % phrases.length] : null;
  const newTerms = C.termCards.filter(c => !st.cards[c.id]).length;

  view.innerHTML = `
    <h1>Hallo! 👋</h1>
    <div class="card hero">
      ${ring(t.n, goal)}
      <div class="grow">
        <div class="streak">${streak ? `🔥 ${streak} ${streak === 1 ? 'Tag' : 'Tage'} in Folge` : 'Starte deine Serie!'}</div>
        <div class="small muted">Tagesziel: ${goal} Antworten (≈ 15 Min.)</div>
        <div class="small muted">${doneLessons} von ${C.lessons.length} Lektionen erledigt</div>
      </div>
    </div>

    ${due.length ? `
      <a class="card tap cta-card" href="#/wiederholen">
        <div class="row"><div class="icon-bubble">🔁</div>
          <div class="grow"><b>Wiederholen</b><div class="small muted">${due.length} ${due.length === 1 ? 'Karte ist' : 'Karten sind'} fällig – zuerst erledigen</div></div>
          <div>›</div></div>
      </a>` : ''}

    ${next ? `
      <div class="section-title">Als Nächstes</div>
      ${lessonRow(next, { next: true })}
    ` : `<div class="card"><b>🏆 Alle Lektionen geschafft!</b><p class="small muted">Bleib mit den täglichen Wiederholungen dran, damit alles sitzt.</p></div>`}

    ${C.personCards.length ? (() => {
      const learnedP = C.people.filter(p => st.cards[`kp:${p.id}:rolle`]).length;
      const faces = C.people.filter(p => p.photo && p.key).slice(0, 3);
      const icon = faces.length >= 3
        ? `<div class="face-stack">${faces.map(p => `<img src="${esc(p.photo.src)}" alt="">`).join('')}</div>`
        : '<div class="icon-bubble">👥</div>';
      return `
      <a class="card tap" href="#/koepfe-ueben/alle">
        <div class="row">${icon}
          <div class="grow"><b>Köpfe kennen</b><div class="small muted">Trainer, Stars & Bosse – ${learnedP} von ${C.people.length} gelernt</div></div><div>›</div></div>
      </a>`; })() : ''}

    ${newTerms && doneLessons >= 2 ? `
      <a class="card tap" href="#/begriffe">
        <div class="row"><div class="icon-bubble">🗣️</div>
          <div class="grow"><b>Fan-Sprache üben</b><div class="small muted">${newTerms} neue Smalltalk-Begriffe</div></div><div>›</div></div>
      </a>` : ''}

    ${tip ? `
      <div class="section-title">Smalltalk-Satz des Tages</div>
      <div class="card tip">
        <div class="small muted">${areaChip(tip.area)} ${esc(tip.situation)}</div>
        <div class="say">${esc(tip.say)}</div>
        ${tip.why ? `<div class="small muted">${esc(tip.why)}</div>` : ''}
      </div>` : ''}
  `;
}

// ---------------------------------------------------------------- Lernpfad
let pathFilter = 'alle';
function viewPath(filter) {
  if (filter) pathFilter = filter;
  const next = nextLesson();
  const list = C.lessons.filter(l => pathFilter === 'alle' || l.area === pathFilter);
  const filters = [['alle', 'Alle'], ...Object.values(AREAS).filter(a => C.areas[a.key]).map(a => [a.key, a.short])];
  view.innerHTML = `
    <h1>Lernpfad</h1>
    <p class="muted small">Empfohlene Reihenfolge: erst alle „Muss“-Lektionen, dann „Sollte“, dann „Kann“. Du kannst aber jede Lektion jederzeit öffnen.</p>
    <div class="segmented">${filters.map(([k, n]) => `<button data-f="${k}" class="${k === pathFilter ? 'active' : ''}">${esc(n)}</button>`).join('')}</div>
    ${Object.values(TIERS).map(tier => {
      const ls = list.filter(l => l.tier === tier.key);
      if (!ls.length) return '';
      const done = ls.filter(lessonDone).length;
      return `
        <div class="section-title tier-head"><span>${tier.name}</span><span>${done}/${ls.length}</span></div>
        <p class="small muted" style="margin:-4px 4px 10px">${tier.hint}</p>
        ${ls.map(l => lessonRow(l, { next: l === next })).join('')}`;
    }).join('')}
  `;
  view.querySelectorAll('.segmented button').forEach(b => b.onclick = () => { pathFilter = b.dataset.f; viewPath(); });
}

// ---------------------------------------------------------------- Lektion
function viewLesson(id) {
  const l = C.lessonById[id];
  if (!l) return go('#/pfad');
  document.body.classList.add('in-session');
  let i = 0;
  const n = l.story.length;

  const draw = () => {
    const s = l.story[i];
    const last = i === n - 1;
    view.innerHTML = `
      <div class="topbar">
        <button class="close" aria-label="Schließen">✕</button>
        <div class="bar ${l.area}"><span style="width:${((i + 1) / (n + 1)) * 100}%"></span></div>
      </div>
      <div class="card story-card ${l.area}">
        <div class="story-head">
          <div class="icon-bubble ${l.area}">${esc(l.icon || '⚽')}</div>
          <div class="grow"><div class="small muted">${esc(l.title)}</div><h2 style="margin:0">${esc(s.h)}</h2></div>
        </div>
        ${l.volatile ? `<p><span class="chip stand">🕒 ${esc(standLabel(l.area))}</span></p>` : ''}
        <div class="t">${esc(s.t).replace(/\n/g, '<br>')}</div>
        ${last && l.sources?.length ? `<details class="sources" style="margin-top:auto;padding-top:16px"><summary>Quellen</summary>${
          l.sources.map(u => `<div><a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a></div>`).join('')}</details>` : ''}
      </div>
      <div class="dots">${l.story.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
    `;
    view.querySelector('.close').onclick = () => go('#/pfad');
    setBar([
      ...(i > 0 ? [{ label: 'Zurück', cls: 'secondary', onClick: () => { i--; draw(); } }] : []),
      last
        ? { label: `Quiz starten (${l.cards.length})`, onClick: startQuiz }
        : { label: 'Weiter', onClick: () => { i++; draw(); } },
    ]);
  };

  const startQuiz = () => runSession({
    cards: shuffle(l.cards.map(c => C.cardById[c.id])),
    area: l.area,
    onFinish: res => {
      const prev = S().lessons[l.id];
      S().lessons[l.id] = { done: prev?.done || Date.now(), score: res.firstOk, total: res.total, last: Date.now() };
      store.save();
      const nl = nextLesson();
      resultScreen(res, {
        title: l.title,
        buttons: [
          ...(nl ? [{ label: 'Nächste Lektion', onClick: () => go(`#/lektion/${encodeURIComponent(nl.id)}`) }] : []),
          { label: 'Zum Lernpfad', cls: 'secondary', onClick: () => go('#/pfad') },
        ],
      });
    },
  });

  draw();
}

// Fester Button-Bereich unten (für Lektionen und Ergebnisse)
function setBar(buttons) {
  document.querySelector('.action-bar.page')?.remove();
  const bar = el('<div class="action-bar page"><div class="inner"><div class="btn-row"></div></div></div>');
  const row = bar.querySelector('.btn-row');
  for (const b of buttons) {
    const btn = el(`<button class="btn ${b.cls || ''}">${esc(b.label)}</button>`);
    btn.onclick = b.onClick;
    row.append(btn);
  }
  document.body.append(bar);
  onLeave(() => bar.remove());
}

// ---------------------------------------------------------------- Abfrage-Sitzung
function runSession({ cards, area, onFinish }) {
  document.querySelector('.action-bar.page')?.remove();
  document.body.classList.add('in-session');
  const queue = [...cards];
  const total = cards.length;
  const first = new Map();
  let solved = 0;
  let cleanupCard = null;
  onLeave(() => cleanupCard?.());

  view.innerHTML = `
    <div class="topbar">
      <button class="close" aria-label="Abbrechen">✕</button>
      <div class="bar ${area || ''}"><span style="width:0%"></span></div>
    </div>
    <div class="card qcard"></div>`;
  const bar = view.querySelector('.bar > span');
  const box = view.querySelector('.qcard');
  view.querySelector('.close').onclick = () => {
    if (confirm('Abbrechen? Deine bisherigen Antworten bleiben gespeichert.')) { cleanupCard?.(); go('#/heute'); }
  };

  const next = () => {
    bar.style.width = `${(solved / total) * 100}%`;
    if (!queue.length) {
      const firstOk = [...first.values()].filter(Boolean).length;
      return onFinish({ total, firstOk });
    }
    const card = queue.shift();
    window.scrollTo(0, 0);
    cleanupCard = renderCard(box, card, grade => {
      const st = S();
      st.cards[card.id] = schedule(st.cards[card.id], grade);
      store.countAnswer(grade > 0);
      if (!first.has(card.id)) first.set(card.id, grade > 0);
      store.save();
      if (grade === 0) queue.splice(Math.min(3, queue.length), 0, card); // falsche Karte kommt gleich nochmal
      else solved++;
      next();
    });
  };
  next();
}

function resultScreen({ total, firstOk }, { title, buttons }) {
  const pct = total ? Math.round((firstOk / total) * 100) : 100;
  const emoji = pct >= 90 ? '🏆' : pct >= 70 ? '💪' : pct >= 50 ? '👍' : '📚';
  const msg = pct >= 90 ? 'Hervorragend!' : pct >= 70 ? 'Stark!' : pct >= 50 ? 'Gut gemacht!' : 'Dranbleiben – die Wiederholung festigt das!';
  view.innerHTML = `
    <div class="result-big">${emoji}</div>
    <h1 style="text-align:center">${msg}</h1>
    ${title ? `<p class="muted" style="text-align:center">${esc(title)}</p>` : ''}
    <div class="stat-grid">
      <div class="stat"><b>${firstOk}/${total}</b><span>beim ersten Versuch richtig</span></div>
      <div class="stat"><b>${store.today().n}</b><span>Antworten heute (Ziel ${S().settings.goal})</span></div>
    </div>
    <p class="small muted" style="margin-top:14px">Falsch beantwortete Karten kommen in 10 Minuten wieder, richtige morgen – danach in wachsenden Abständen (3, 7, 14 … Tage).</p>
  `;
  setBar(buttons);
}

// ---------------------------------------------------------------- Wiederholen
function viewReview() {
  const due = dueCards();
  if (!due.length) {
    const upcoming = knownCards().map(([, cs]) => cs.due).sort((a, b) => a - b)[0];
    view.innerHTML = `
      <h1>Wiederholen</h1>
      <div class="card empty">✅ Nichts fällig.<br>
        <span class="small">${upcoming ? `Nächste Wiederholung: ${nextDueLabel({ due: upcoming })}` : 'Schließe eine Lektion ab, dann landen ihre Karten hier.'}</span></div>
      <a class="btn block" href="#/heute">Zurück</a>`;
    return;
  }
  // Themen mischen (Interleaving), höchstens 40 Karten pro Runde
  const cards = shuffle(due).slice(0, 40);
  runSession({
    cards,
    onFinish: res => resultScreen(res, {
      title: 'Wiederholung',
      buttons: [
        ...(dueCards().length ? [{ label: 'Weiter wiederholen', onClick: () => go('#/wiederholen') }] : []),
        { label: 'Fertig', cls: dueCards().length ? 'secondary' : '', onClick: () => go('#/heute') },
      ],
    }),
  });
}

// ---------------------------------------------------------------- Smalltalk
let stFilter = 'alle';
function viewSmalltalk() {
  const areas = Object.keys(C.areas).filter(a => stFilter === 'alle' || a === stFilter);
  const pick = key => areas.flatMap(a => (C.areas[a].smalltalk?.[key] || []).map(x => ({ ...x, area: a })));
  const terms = pick('terms').sort((a, b) => a.term.localeCompare(b.term, 'de'));
  const phrases = pick('phrases');
  const donts = pick('donts');
  const filters = [['alle', 'Alle'], ...Object.values(AREAS).filter(a => C.areas[a.key]).map(a => [a.key, a.short])];
  const learned = C.termCards.filter(c => S().cards[c.id]).length;

  view.innerHTML = `
    <h1>Smalltalk</h1>
    <p class="muted small">Fan-Sprache, Sätze für Gespräche und Fettnäpfchen, die du vermeiden solltest.</p>
    <div class="segmented">${filters.map(([k, n]) => `<button data-f="${k}" class="${k === stFilter ? 'active' : ''}">${esc(n)}</button>`).join('')}</div>

    <a class="card tap cta-card" href="#/begriffe/${stFilter}">
      <div class="row"><div class="icon-bubble">🗣️</div>
        <div class="grow"><b>Begriffe üben</b><div class="small muted">${learned} von ${C.termCards.length} Begriffen gelernt</div></div><div>›</div></div>
    </a>

    <a class="card tap" href="#/lieder">
      <div class="row"><div class="icon-bubble">🎵</div>
        <div class="grow"><b>Lieder lernen</b><div class="small muted">${S().songs?.length ? `${S().songs.length} ${S().songs.length === 1 ? 'Lied' : 'Lieder'} gespeichert` : 'Hymne und Fangesänge Zeile für Zeile auswendig lernen'}</div></div><div>›</div></div>
    </a>

    <div class="section-title">Begriffe (${terms.length})</div>
    <div class="card">${terms.map(t => `
      <details class="term"><summary><span>${esc(t.term)}</span></summary>
        <div class="meaning">${areaChip(t.area)} ${esc(t.meaning)}</div>
        ${t.example ? `<div class="small muted" style="margin-top:4px">„${esc(t.example)}“</div>` : ''}
      </details>`).join('') || '<div class="empty">Noch keine Begriffe.</div>'}</div>

    <div class="section-title">Sätze für Gespräche (${phrases.length})</div>
    ${phrases.map(p => `
      <div class="card">
        <div class="small muted">${areaChip(p.area)} ${esc(p.situation)}</div>
        <div class="say">${esc(p.say)}</div>
        ${p.why ? `<div class="small muted">${esc(p.why)}</div>` : ''}
      </div>`).join('')}

    <div class="section-title">Lieber nicht … (${donts.length})</div>
    ${donts.map(d => `
      <div class="card">
        <div>${areaChip(d.area)} <b>🚫 ${esc(d.dont)}</b></div>
        <div class="small muted" style="margin-top:4px">${esc(d.why)}</div>
      </div>`).join('')}
  `;
  view.querySelectorAll('.segmented button').forEach(b => b.onclick = () => { stFilter = b.dataset.f; viewSmalltalk(); });
}

function viewTermPractice(filter = 'alle') {
  const pool = C.termCards.filter(c => filter === 'alle' || c.area === filter);
  const st = S();
  const fresh = shuffle(pool.filter(c => !st.cards[c.id]));
  const due = shuffle(pool.filter(c => isDue(st.cards[c.id])));
  const cards = [...due, ...fresh].slice(0, 8);
  if (!cards.length) {
    view.innerHTML = `<h1>Begriffe üben</h1><div class="card empty">✅ Alle Begriffe gelernt und nichts fällig.<br><span class="small">Sie kommen in der Wiederholung wieder.</span></div>
      <a class="btn block" href="#/smalltalk">Zurück</a>`;
    return;
  }
  runSession({
    cards,
    onFinish: res => resultScreen(res, {
      title: 'Fan-Sprache',
      buttons: [
        { label: 'Noch eine Runde', onClick: () => go(`#/begriffe/${filter}`) },
        { label: 'Fertig', cls: 'secondary', onClick: () => go('#/smalltalk') },
      ],
    }),
  });
}

function cardLabel(c) {
  if (c.type === 'term') return `Begriff: ${c.term}`;
  if (c.type === 'person-role') return `Rolle von ${c.person.name}`;
  if (c.type === 'person-who') return `Wer ist „${roleLabel(c.person)}“?`;
  if (c.type === 'lyric') return `Liedzeile: ${c.title} – „${c.line}“`;
  if (c.type === 'person-photo') return `Foto erkennen: ${c.person.name}`;
  if (c.type === 'person-face') return `Gesicht zuordnen: ${c.person.name}`;
  return c.q || '';
}

function weakCards() {
  return knownCards().filter(([, cs]) => cs.ko > 0)
    .sort((a, b) => (b[1].ko + b[1].lapses) - (a[1].ko + a[1].lapses) || a[1].s - b[1].s)
    .map(([id, cs]) => ({ card: C.cardById[id], cs }));
}

function viewWeakPractice() {
  const cards = weakCards().slice(0, 10).map(w => w.card);
  if (!cards.length) return go('#/profil');
  runSession({
    cards: shuffle(cards),
    onFinish: res => resultScreen(res, { title: 'Schwachstellen', buttons: [{ label: 'Fertig', onClick: () => go('#/profil') }] }),
  });
}

// ---------------------------------------------------------------- Köpfe
let peopleFilter = 'koeln';
let peopleSearch = '';
let peopleMode = 'liste'; // liste | galerie
const initials = name => name.split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const avatar = p => p.photo
  ? `<button class="avatar photo" data-zoom="${esc(p.id)}" aria-label="Foto von ${esc(p.name)} vergrößern"><img src="${esc(p.photo.src)}" alt="" loading="lazy"></button>`
  : `<div class="icon-bubble ${p.area} avatar">${p.number ? esc(p.number) : esc(initials(p.name))}</div>`;

// Großes Foto mit Name, Rolle und Bildnachweis
function showPhoto(p) {
  const box = el(`
    <div class="photo-modal" role="dialog" aria-label="${esc(p.name)}">
      <div class="inner">
        <img src="${esc(p.photo.src)}" alt="${esc(p.name)}">
        <div class="pad">
          <b>${esc(p.name)}</b>${p.number ? ` <span class="muted">#${esc(p.number)}</span>` : ''}
          <div class="role">${esc(roleLabel(p))}</div>
          <div class="small" style="margin-top:6px">${esc(p.fact)}</div>
          <div class="credit"><a href="${esc(p.photo.page)}" target="_blank" rel="noopener">${esc(credit(p.photo))}</a></div>
          <button class="btn block" style="margin-top:12px">Schließen</button>
        </div>
      </div>
    </div>`);
  const close = () => box.remove();
  box.onclick = e => { if (e.target === box) close(); };
  box.querySelector('button').onclick = close;
  document.body.append(box);
}

function viewPeople() {
  const st = S();
  const filters = Object.values(AREAS).filter(a => C.people.some(p => p.area === a.key)).map(a => [a.key, a.short]);
  if (!C.people.length) {
    view.innerHTML = `<h1>Köpfe</h1><div class="card empty">Noch keine Personen hinterlegt.</div>`;
    return;
  }
  const inArea = C.people.filter(p => p.area === peopleFilter);
  const learned = C.people.filter(p => p.area === peopleFilter && st.cards[`kp:${p.id}:rolle`]).length;
  const stand = C.peopleStand[peopleFilter];
  const hasPhotos = C.people.some(p => p.photo);
  view.innerHTML = `
    <h1>Köpfe</h1>
    <p class="muted small">Wer ist wer – Trainer, Verantwortliche und die wichtigsten Spieler. ⭐ = unbedingt kennen.${hasPhotos ? ' Tippe auf ein Foto, um es groß zu sehen.' : ''}</p>
    <div class="segmented">${filters.map(([k, n]) => `<button data-f="${k}" class="${k === peopleFilter ? 'active' : ''}">${esc(n)}</button>`).join('')}</div>
    <a class="card tap cta-card" href="#/koepfe-ueben/${peopleFilter}">
      <div class="row"><div class="icon-bubble ${peopleFilter}">👥</div>
        <div class="grow"><b>Köpfe üben</b><div class="small muted">${learned} von ${inArea.length} gelernt${stand ? ` · 🕒 ${esc(standLabel(peopleFilter))}` : ''}</div></div><div>›</div></div>
    </a>
    ${hasPhotos ? `<div class="segmented mode">
      <button data-m="liste" class="${peopleMode === 'liste' ? 'active' : ''}">📋 Liste</button>
      <button data-m="galerie" class="${peopleMode === 'galerie' ? 'active' : ''}">🖼️ Gesichter-Test</button>
    </div>` : ''}
    ${peopleMode === 'liste' || !hasPhotos
      ? `<input type="search" class="search" placeholder="Name oder Rolle suchen …" value="${esc(peopleSearch)}" aria-label="Suchen">`
      : `<p class="small muted">Erkennst du sie? Tippe auf ein Gesicht, um Name und Rolle aufzudecken.</p>`}
    <div class="people-list"></div>
    ${hasPhotos ? `<p class="small muted center"><a href="#/bildnachweise">Bildnachweise</a> – Fotos von Wikimedia Commons unter freien Lizenzen</p>` : ''}
  `;
  const list = view.querySelector('.people-list');
  const drawList = () => {
    const q = peopleSearch.trim().toLowerCase();
    const ps = inArea.filter(p => !q || `${p.name} ${p.role} ${p.club || ''} ${p.nation || ''}`.toLowerCase().includes(q));
    list.innerHTML = Object.entries(GROUPS).map(([g, gName]) => {
      const gp = ps.filter(p => p.group === g);
      if (!gp.length) return '';
      return `<div class="section-title">${esc(gName)}</div>` + gp.map(p => {
        const cs = st.cards[`kp:${p.id}:rolle`];
        const meta = [p.number ? `#${p.number}` : '', p.nation, p.since ? `seit ${p.since}` : ''].filter(Boolean).join(' · ');
        return `
          <div class="card person ${p.area}">
            <div class="row" style="align-items:flex-start">
              ${avatar(p)}
              <div class="grow">
                <div class="row" style="gap:6px"><b class="grow">${esc(p.name)}${p.key ? ' <span title="unbedingt kennen">⭐</span>' : ''}</b>
                  ${cs ? `<span class="small muted">${cs.s >= MASTERED ? '✓ sitzt' : '✓'}</span>` : ''}</div>
                <div class="role">${esc(p.role)}${p.club ? ` <span class="muted">· ${esc(p.club)}</span>` : ''}</div>
                ${meta ? `<div class="small muted">${esc(meta)}</div>` : ''}
                <div class="small" style="margin-top:6px">${esc(p.fact)}</div>
              </div>
            </div>
          </div>`;
      }).join('');
    }).join('') || '<div class="card empty small">Keine Treffer.</div>';
    list.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => showPhoto(C.people.find(p => p.id === b.dataset.zoom)));
  };
  // Gesichter-Test: Fotos ohne Namen, Antippen deckt auf
  const drawGallery = () => {
    const ps = shuffle(inArea.filter(p => p.photo));
    list.innerHTML = `<div class="face-grid">${ps.map(p => `
      <button class="face" data-id="${esc(p.id)}">
        <img src="${esc(p.photo.src)}" alt="Wer ist das?" loading="lazy">
        <span class="face-cap"><b>${esc(p.name)}</b><span>${esc(p.role)}</span></span>
      </button>`).join('')}</div>`;
    list.querySelectorAll('.face').forEach(b => b.onclick = () => {
      if (b.classList.contains('open')) showPhoto(C.people.find(p => p.id === b.dataset.id));
      else b.classList.add('open');
    });
  };
  if (peopleMode === 'galerie' && hasPhotos) drawGallery(); else drawList();
  const search = view.querySelector('.search');
  if (search) search.oninput = e => { peopleSearch = e.target.value; drawList(); };
  view.querySelectorAll('.segmented button[data-f]').forEach(b => b.onclick = () => { peopleFilter = b.dataset.f; peopleSearch = ''; viewPeople(); });
  view.querySelectorAll('.segmented button[data-m]').forEach(b => b.onclick = () => { peopleMode = b.dataset.m; viewPeople(); });
}

function viewCredits() {
  const ps = C.people.filter(p => p.photo);
  view.innerHTML = `
    <h1>Bildnachweise</h1>
    <p class="small muted">Alle Fotos stammen von Wikimedia Commons und stehen unter freien Lizenzen.
      Für die App wurden sie quadratisch zugeschnitten und verkleinert; die Ausschnitte stehen unter derselben Lizenz wie das Original.</p>
    ${ps.map(p => `
      <div class="card row credit-row">
        <img src="${esc(p.photo.src)}" alt="" loading="lazy">
        <div class="grow small">
          <b>${esc(p.name)}</b><br>
          Urheber: ${esc(p.photo.author)}<br>
          Lizenz: ${p.photo.licenseUrl ? `<a href="${esc(p.photo.licenseUrl)}" target="_blank" rel="noopener">${esc(p.photo.license)}</a>` : esc(p.photo.license)}<br>
          <a href="${esc(p.photo.page)}" target="_blank" rel="noopener">Original auf Wikimedia Commons</a>
        </div>
      </div>`).join('') || '<div class="card empty">Keine Fotos hinterlegt.</div>'}
    <a class="btn block secondary" href="#/koepfe">Zurück zu den Köpfen</a>`;
}

function viewPeoplePractice(filter = 'alle') {
  const st = S();
  const pool = C.personCards.filter(c => filter === 'alle' || c.area === filter);
  const due = shuffle(pool.filter(c => isDue(st.cards[c.id])));
  const fresh = pool.filter(c => !st.cards[c.id]);
  // neue Karten: erst die „unbedingt kennen“-Personen; je Person erst „Wer ist das?“ (Foto),
  // dann die Rolle, dann Name → Foto und zuletzt „Wer hat diese Rolle?“
  const TYPE_RANK = { 'person-photo': 0, 'person-role': 1, 'person-face': 2, 'person-who': 3 };
  const rank = c => (c.key ? 0 : 4) + (TYPE_RANK[c.type] ?? 3);
  const freshSorted = shuffle(fresh).sort((a, b) => rank(a) - rank(b));
  const cards = [...due, ...freshSorted].slice(0, 12);
  const back = filter === 'alle' ? '#/heute' : '#/koepfe';
  if (!cards.length) {
    view.innerHTML = `<h1>Köpfe üben</h1><div class="card empty">✅ Alle Köpfe gelernt und nichts fällig.<br><span class="small">Sie kommen in der Wiederholung wieder.</span></div>
      <a class="btn block" href="${back}">Zurück</a>`;
    return;
  }
  runSession({
    cards: shuffle(cards),
    area: filter === 'alle' ? '' : filter,
    onFinish: res => resultScreen(res, {
      title: 'Köpfe',
      buttons: [
        { label: 'Noch eine Runde', onClick: () => go(`#/koepfe-ueben/${filter}`) },
        { label: 'Fertig', cls: 'secondary', onClick: () => go(back) },
      ],
    }),
  });
}

// ---------------------------------------------------------------- Lieder
// Liedtexte gibt die Nutzerin / der Nutzer selbst ein; sie bleiben nur auf diesem Gerät
// (urheberrechtlich geschützte Texte gehören nicht in die öffentliche App).
const songById = id => (S().songs || []).find(x => x.id === id);
const songProgress = song => {
  const cards = songCards(song);
  const st = S();
  return { total: cards.length, seen: cards.filter(c => st.cards[c.id]).length, sitzt: cards.filter(c => st.cards[c.id]?.s >= MASTERED).length };
};

function viewSongs() {
  const songs = S().songs || [];
  view.innerHTML = `
    <h1>Lieder lernen</h1>
    <p class="muted small">Füge den Text eines Lieds ein, zum Beispiel der FC-Hymne aus dem CD-Booklet oder von einer Liedtext-Seite.
      Der Text bleibt nur auf diesem Handy und wird nirgends hochgeladen.</p>
    ${songs.map(song => {
      const pr = songProgress(song);
      return `
      <a class="card tap" href="#/lied/${esc(song.id)}">
        <div class="row"><div class="icon-bubble">🎵</div>
          <div class="grow"><b>${esc(song.title)}</b><div class="small muted">${pr.total} Zeilen · ${pr.sitzt} sitzen · ${pr.seen} geübt</div></div><div>›</div></div>
      </a>`; }).join('') || '<div class="card empty small">Noch kein Lied gespeichert.</div>'}
    <a class="btn block" href="#/lied-bearbeiten/neu">＋ Lied hinzufügen</a>
    <a class="btn block secondary" href="#/smalltalk">Zurück</a>`;
}

function viewSongEdit(id) {
  const song = id && id !== 'neu' ? songById(id) : null;
  view.innerHTML = `
    <h1>${song ? 'Lied bearbeiten' : 'Lied hinzufügen'}</h1>
    <label class="small muted" for="song-title">Titel</label>
    <input id="song-title" class="search" maxlength="80" placeholder="z. B. FC-Hymne" value="${esc(song?.title || '')}">
    <label class="small muted" for="song-text">Text – eine Zeile pro Liedzeile, Leerzeile zwischen Strophen</label>
    <textarea id="song-text" class="song-text" rows="14" placeholder="Text hier einfügen …">${esc(song?.text || '')}</textarea>
    <p class="small muted">🔒 Wird nur auf diesem Gerät gespeichert (und in deiner Sicherungsdatei unter „Fortschritt“).</p>
    <button class="btn block save">Speichern</button>
    ${song ? '<button class="btn block danger del">Lied löschen</button>' : ''}
    <a class="btn block secondary" href="${song ? `#/lied/${esc(song.id)}` : '#/lieder'}">Abbrechen</a>`;
  const forget = sid => { const st = S(); for (const k of Object.keys(st.cards)) if (k.startsWith(`lied:${sid}:`)) delete st.cards[k]; };
  view.querySelector('.save').onclick = () => {
    const title = view.querySelector('#song-title').value.trim();
    const text = view.querySelector('#song-text').value.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
    if (!title || !text) { toast('Bitte Titel und Text eingeben'); return; }
    const st = S();
    st.songs ||= [];
    if (song) {
      if (song.text !== text) forget(song.id); // Zeilen haben sich geändert: Lernstand des Lieds neu beginnen
      Object.assign(song, { title, text });
    } else {
      st.songs.push({ id: `s${Date.now().toString(36)}`, title, text, created: Date.now() });
    }
    store.save();
    registerSongCards(st.songs);
    toast('Gespeichert');
    go(`#/lied/${song ? song.id : st.songs.at(-1).id}`);
  };
  view.querySelector('.del')?.addEventListener('click', () => {
    if (!confirm(`„${song.title}“ und den Lernstand dazu löschen?`)) return;
    const st = S();
    forget(song.id);
    st.songs = st.songs.filter(x => x.id !== song.id);
    store.save();
    registerSongCards(st.songs);
    go('#/lieder');
  });
}

let songMode = 'lesen';
let gapLevel = 1;
function viewSong(id) {
  const song = songById(id);
  if (!song) { go('#/lieder'); return; }
  const lines = songLines(song);
  const pr = songProgress(song);
  const due = songCards(song).filter(c => isDue(S().cards[c.id])).length;
  const MODES = [['lesen', '📖 Lesen'], ['buchstaben', '🔤 Anfangsbuchstaben'], ['luecken', '✏️ Lücken']];
  view.innerHTML = `
    <h1>${esc(song.title)}</h1>
    <p class="small muted">${pr.total} Zeilen · ${pr.sitzt} sitzen · ${pr.seen} geübt${due ? ` · ${due} fällig` : ''}</p>
    <a class="card tap cta-card" href="#/lied-ueben/${esc(song.id)}">
      <div class="row"><div class="icon-bubble">🎤</div>
        <div class="grow"><b>Zeile für Zeile üben</b><div class="small muted">Du siehst eine Zeile und sagst die nächste auswendig</div></div><div>›</div></div>
    </a>
    <div class="segmented">${MODES.map(([k, n]) => `<button data-m="${k}" class="${k === songMode ? 'active' : ''}">${n}</button>`).join('')}</div>
    ${songMode === 'luecken' ? `<div class="segmented">${[[1, 'Leicht'], [2, 'Mittel'], [3, 'Ganze Zeilen']].map(([k, n]) => `<button data-g="${k}" class="${k === gapLevel ? 'active' : ''}">${n}</button>`).join('')}</div>` : ''}
    <p class="small muted">${{ lesen: 'Lies laut mit – am besten zur Musik.', buchstaben: 'Nur die Anfangsbuchstaben: Tippe auf eine Zeile, um sie aufzudecken.', luecken: 'Tippe auf eine Lücke, um das Wort zu sehen.' }[songMode]}</p>
    <div class="card lyrics ${songMode}"></div>
    <a class="btn block secondary" href="#/lied-bearbeiten/${esc(song.id)}">Text bearbeiten</a>
    <a class="btn block secondary" href="#/lieder">Alle Lieder</a>`;
  const box = view.querySelector('.lyrics');
  // Lücken: Stufe 1 jedes 4. Wort, Stufe 2 jedes 2. Wort, Stufe 3 ganze Zeile – versetzt je Zeile
  const gapped = (line, li) => line.split(/\s+/).filter(Boolean).map((w, wi) => {
    const hide = gapLevel === 3 || (wi + li) % (gapLevel === 1 ? 4 : 2) === 0;
    return hide ? `<button class="gap" style="min-width:${Math.min(12, w.length) * 0.55}em" data-w="${esc(w)}"></button>` : esc(w);
  }).join(' ');
  box.innerHTML = lines.map((line, li) => {
    if (!line) return '<div class="stanza-break"></div>';
    if (songMode === 'buchstaben') return `<button class="lyric-row" data-full="${esc(line)}">${esc(initialsOf(line))}</button>`;
    if (songMode === 'luecken') return `<div class="lyric-row">${gapped(line, li)}</div>`;
    return `<div class="lyric-row">${esc(line)}</div>`;
  }).join('');
  box.querySelectorAll('button.lyric-row').forEach(b => b.onclick = () => {
    const open = b.classList.toggle('open');
    b.textContent = open ? b.dataset.full : initialsOf(b.dataset.full);
  });
  box.querySelectorAll('.gap').forEach(b => b.onclick = () => { b.textContent = b.dataset.w; b.classList.add('open'); });
  view.querySelectorAll('.segmented button[data-m]').forEach(b => b.onclick = () => { songMode = b.dataset.m; viewSong(id); });
  view.querySelectorAll('.segmented button[data-g]').forEach(b => b.onclick = () => { gapLevel = Number(b.dataset.g); viewSong(id); });
}

// Übung in Liedreihenfolge: erst fällige und neue Zeilen; wenn alles sitzt, das ganze Lied
function viewSongPractice(id) {
  const song = songById(id);
  if (!song) { go('#/lieder'); return; }
  const st = S();
  const all = songCards(song);
  const open = all.filter(c => !st.cards[c.id] || isDue(st.cards[c.id]));
  const cards = open.length ? open : all;
  if (!cards.length) { go(`#/lied/${id}`); return; }
  runSession({
    cards,
    onFinish: res => resultScreen(res, {
      title: song.title,
      buttons: [
        { label: 'Noch einmal', onClick: () => go(`#/lied-ueben/${id}`) },
        { label: 'Zum Lied', cls: 'secondary', onClick: () => go(`#/lied/${id}`) },
      ],
    }),
  });
}

// ---------------------------------------------------------------- News
const NEWS_SOURCES = {
  koeln: [
    ['fc.de – offizielle Vereinsseite', 'https://fc.de'],
    ['kicker – 1. FC Köln', 'https://www.kicker.de/1-fc-koeln/startseite'],
    ['EXPRESS – 1. FC Köln', 'https://www.express.de/sport/1-fc-koeln'],
    ['GEISSBLOG', 'https://geissblog.koeln'],
  ],
  bvb: [
    ['bvb.de – offizielle Vereinsseite', 'https://www.bvb.de'],
    ['kicker – Borussia Dortmund', 'https://www.kicker.de/borussia-dortmund/startseite'],
    ['Ruhr Nachrichten – BVB', 'https://www.ruhrnachrichten.de/bvb/'],
  ],
  allgemein: [
    ['Bundesliga-Tabelle', 'https://www.bundesliga.com/de/bundesliga/tabelle'],
    ['kicker – Bundesliga', 'https://www.kicker.de/bundesliga/startseite'],
    ['Sportschau – Fußball', 'https://www.sportschau.de/fussball'],
    ['DFB', 'https://www.dfb.de'],
  ],
};
let newsFilter = 'koeln';
async function viewNews() {
  const filters = Object.values(AREAS).map(a => [a.key, a.short]);
  view.innerHTML = `
    <h1>News</h1>
    <p class="muted small">Aktuelle Schlagzeilen zum Lesen – sie werden nicht abgefragt. Das Gelernte bleibt auf dem geprüften Stand.</p>
    <div class="segmented">${filters.map(([k, n]) => `<button data-f="${k}" class="${k === newsFilter ? 'active' : ''}">${esc(n)}</button>`).join('')}</div>
    <div class="card news-list"><div class="empty">Lade Schlagzeilen …</div></div>
    <div class="section-title">Direkt zu den Quellen</div>
    <div class="card">${NEWS_SOURCES[newsFilter].map(([n, u]) =>
      `<a class="news-item" href="${u}" target="_blank" rel="noopener"><div class="t">${esc(n)} ↗</div><div class="small muted">${esc(new URL(u).host)}</div></a>`).join('')}</div>
  `;
  view.querySelectorAll('.segmented button').forEach(b => b.onclick = () => { newsFilter = b.dataset.f; viewNews(); });

  const box = view.querySelector('.news-list');
  let data = null;
  try {
    const r = await fetch('news.json', { cache: 'no-store' });
    if (r.ok) data = await r.json();
  } catch { /* offline: Service Worker liefert ggf. die letzte Kopie */ }
  if (!box.isConnected) return;
  const items = data?.items?.[newsFilter] || [];
  if (!items.length) {
    box.innerHTML = `<div class="empty">Gerade keine Schlagzeilen verfügbar${navigator.onLine ? '' : ' (offline)'}.<br><span class="small">Nutze die Quellen unten.</span></div>`;
    return;
  }
  box.innerHTML = `
    <div class="small muted" style="margin-bottom:4px">Aktualisiert ${esc(relTime(data.updated))}</div>
    ${items.slice(0, 25).map(n => `
      <a class="news-item" href="${esc(n.link)}" target="_blank" rel="noopener">
        <div class="t">${esc(n.title)}</div>
        <div class="small muted">${esc(n.source || '')}${n.date ? ' · ' + esc(relTime(n.date)) : ''}</div>
      </a>`).join('')}`;
}

// ---------------------------------------------------------------- Fortschritt
function viewProfile() {
  const st = S();
  const known = knownCards();
  const mastered = known.filter(([, cs]) => cs.s >= MASTERED).length;
  const totalCards = Object.keys(C.cardById).length;
  const days = Object.values(st.days);
  const answers = days.reduce((n, d) => n + d.n, 0);
  const ok = days.reduce((n, d) => n + d.ok, 0);
  const weak = weakCards().slice(0, 5);

  view.innerHTML = `
    <h1>Fortschritt</h1>
    <div class="stat-grid">
      <div class="stat"><b>🔥 ${store.streak()}</b><span>Tage in Folge</span></div>
      <div class="stat"><b>${days.filter(d => d.n).length}</b><span>Lerntage insgesamt</span></div>
      <div class="stat"><b>${known.length}/${totalCards}</b><span>Karten gelernt</span></div>
      <div class="stat"><b>${mastered}</b><span>Karten sitzen (≥ 7 Tage)</span></div>
      <div class="stat"><b>${answers}</b><span>Antworten gesamt</span></div>
      <div class="stat"><b>${answers ? Math.round((ok / answers) * 100) : 0} %</b><span>Trefferquote</span></div>
    </div>

    <div class="section-title">Lektionen nach Bereich</div>
    <div class="card stack">
      ${Object.values(AREAS).filter(a => C.areas[a.key]).map(a => {
        const ls = C.lessons.filter(l => l.area === a.key);
        const d = ls.filter(lessonDone).length;
        return `<div><div class="row small"><span class="grow">${areaChip(a.key)} ${esc(a.name)}</span><span>${d}/${ls.length}</span></div>
          <div class="bar ${a.key}" style="margin-top:6px"><span style="width:${ls.length ? (d / ls.length) * 100 : 0}%"></span></div></div>`;
      }).join('')}
    </div>

    <div class="section-title">Schwachstellen</div>
    ${weak.length ? `
      <div class="card">
        ${weak.map(w => `<div class="news-item"><div class="t">${esc(cardLabel(w.card))}</div>
          <div class="small muted">${areaChip(w.card.area)} ${w.cs.ko}× falsch · nächste Abfrage ${nextDueLabel(w.cs)}</div></div>`).join('')}
      </div>
      <a class="btn block" href="#/schwach">Schwachstellen üben</a>` : `<div class="card empty small">Noch keine – weiter so!</div>`}

    <div class="section-title">Einstellungen</div>
    <div class="card stack">
      <div class="row"><label class="grow" for="goal">Tagesziel (Antworten)</label>
        <select id="goal">${[[15, '15 (≈ 8 Min.)'], [30, '30 (≈ 15 Min.)'], [45, '45 (≈ 25 Min.)']].map(([v, n]) =>
          `<option value="${v}" ${v === st.settings.goal ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    </div>

    <div class="section-title">Lernstand sichern</div>
    <div class="card stack">
      <p class="small muted">Dein Lernstand liegt nur auf diesem Handy. Sichere ihn ab und zu als Datei – z. B. bevor du Browserdaten löschst.</p>
      <div class="btn-row">
        <button class="btn secondary" id="exp">Sichern</button>
        <button class="btn secondary" id="imp">Zurückspielen</button>
      </div>
      <input type="file" id="file" accept="application/json,.json" class="hidden">
      <button class="btn ghost block" id="reset">Lernstand zurücksetzen</button>
    </div>

    <div class="section-title">Über die Inhalte</div>
    <div class="card small">
      ${Object.values(AREAS).filter(a => C.areas[a.key]).map(a => `<div>${areaChip(a.key)} ${esc(standLabel(a.key))}</div>`).join('')}
      <p class="muted" style="margin-top:10px">Zeitabhängige Inhalte (Kader, Trainer, Tabelle) sind mit 🕒 markiert.
        Offline: <b id="offline">${navigator.serviceWorker?.controller ? 'bereit ✓' : 'wird eingerichtet …'}</b></p>
    </div>
  `;

  view.querySelector('#goal').onchange = e => { st.settings.goal = Number(e.target.value); store.save(); toast('Tagesziel gespeichert'); };
  view.querySelector('#exp').onclick = () => {
    const blob = new Blob([store.exportData()], { type: 'application/json' });
    const a = el(`<a download="fussball-lernen-${store.dayKey()}.json"></a>`);
    a.href = URL.createObjectURL(blob);
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const file = view.querySelector('#file');
  view.querySelector('#imp').onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    try {
      store.importData(await f.text());
      registerSongCards(store.get().songs);
      toast('Lernstand zurückgespielt');
      viewProfile();
    } catch (e) { toast(`Fehler: ${e.message}`); }
  };
  view.querySelector('#reset').onclick = () => {
    if (confirm('Wirklich den gesamten Lernstand löschen – auch deine gespeicherten Liedtexte? Das kann nicht rückgängig gemacht werden.')) {
      store.reset(); registerSongCards([]); toast('Lernstand zurückgesetzt'); viewProfile();
    }
  };
}

// ---------------------------------------------------------------- Start
async function start() {
  store.load();
  try {
    await loadContent();
    registerSongCards(store.get().songs);
  } catch (e) {
    view.innerHTML = `<div class="empty">Inhalte konnten nicht geladen werden.<br>${esc(e.message)}</div>`;
    return;
  }
  if (!C.lessons.length) {
    view.innerHTML = `<div class="empty">Keine Lerninhalte gefunden.</div>`;
    return;
  }
  window.addEventListener('hashchange', route);
  route();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service Worker', e));
  }
  navigator.storage?.persist?.().catch(() => {});
}

start();
