// Zeigt eine Abfragekarte an und meldet das Ergebnis: done(grade) mit 0 = falsch, 1 = richtig, 2 = leicht.
import { esc, shuffle, el, initialsOf } from './util.js';
import { C, AREAS, standLabel, roleLabel, credit } from './content.js';

const TYPE_LABEL = {
  mc: 'Wähle die richtige Antwort',
  tf: 'Stimmt das?',
  cloze: 'Lückentext',
  order: 'Bring in die richtige Reihenfolge',
  match: 'Ordne zu',
  flash: 'Weißt du es?',
  term: 'Smalltalk-Begriff',
  'person-role': 'Köpfe – welche Rolle?',
  'person-who': 'Köpfe – wer hat diese Rolle?',
  'person-photo': 'Köpfe – wer ist das?',
  'person-face': 'Köpfe – welches Gesicht?',
  lyric: 'Liedtext – wie geht es weiter?',
};

const pickDistinct = (values, exclude, n) => [...new Set(values)].filter(v => v !== exclude).slice(0, n);

// Personen-Karten werden zu Multiple Choice; Ablenker kommen aus demselben Bereich, bevorzugt aus derselben Gruppe.
// Fotos erscheinen in der Frage (Foto → Name, Rolle) oder als Antwortmöglichkeiten (Name → Foto)
// und nach jeder Antwort in der Auflösung, damit sich Gesicht, Name und Rolle verbinden.
function personToMc(card) {
  const p = card.person;
  const others = C.people.filter(o => o.id !== p.id && o.area === p.area);
  const sameGroup = shuffle(others.filter(o => o.group === p.group));
  const rest = shuffle(others.filter(o => o.group !== p.group));
  const fact = p.fact || '';
  const base = { ...card, type: 'mc', answer: 0, personFb: p };
  if (card.type === 'person-role') {
    const right = roleLabel(p);
    const options = [right, ...pickDistinct([...rest, ...sameGroup].map(roleLabel), right, 3)];
    return { ...base, q: `Welche Rolle hat ${p.name}?`, img: p.photo?.src, imgAlt: p.name, options, explain: fact };
  }
  if (card.type === 'person-photo') {
    const options = [p.name, ...pickDistinct([...sameGroup, ...rest].map(o => o.name), p.name, 3)];
    return { ...base, q: 'Wer ist das?', img: p.photo.src, imgAlt: 'Foto einer gesuchten Person', options, explain: fact };
  }
  if (card.type === 'person-face') {
    const withPhoto = [...sameGroup, ...rest].filter(o => o.photo).slice(0, 3);
    const people = [p, ...withPhoto];
    return { ...base, q: `Welches Foto zeigt ${p.name}?`, sub: roleLabel(p), options: people.map(o => o.name),
      imgOptions: people.map(o => o.photo.src), explain: fact };
  }
  const where = p.club || AREAS[p.area]?.name || '';
  const options = [p.name, ...pickDistinct([...sameGroup, ...rest].map(o => o.name), p.name, 3)];
  return { ...base, q: `${where}: Wer ist „${p.role}“?`, options, explain: p.photo ? fact : `${p.name}. ${fact}` };
}

// Smalltalk-Begriffe werden zu Multiple-Choice-Karten mit Bedeutungen anderer Begriffe als Ablenker.
function termToMc(card) {
  const same = C.termCards.filter(t => t.id !== card.id && t.area === card.area);
  const other = C.termCards.filter(t => t.id !== card.id && t.area !== card.area);
  const pool = [...shuffle(same), ...shuffle(other)].map(t => t.meaning).filter(m => m !== card.meaning);
  const options = [card.meaning, ...[...new Set(pool)].slice(0, 3)];
  return {
    ...card, type: 'mc', options, answer: 0,
    q: `Was bedeutet „${card.term}“?`,
    explain: card.example ? `Zum Beispiel: „${card.example}“` : '',
  };
}

export function renderCard(root, original, done) {
  const card = original.type === 'term' ? termToMc(original)
    : original.type?.startsWith('person-') ? personToMc(original) : original;
  const area = AREAS[card.area];
  const footer = el('<div class="action-bar hidden"><div class="inner"></div></div>');
  document.body.append(footer);
  const cleanup = () => { footer.remove(); document.querySelector('.feedback')?.remove(); };

  const head = `
    <div class="story-head">
      ${area ? `<span class="chip ${area.key}">${esc(area.short)}</span>` : ''}
      ${card.volatile ? `<span class="chip stand">${esc(standLabel(card.area))}</span>` : ''}
    </div>
    <div class="q-type">${TYPE_LABEL[original.type] || ''}</div>`;

  const finish = grade => { cleanup(); done(grade); };

  function setFooter(buttons) {
    const inner = footer.querySelector('.inner');
    inner.innerHTML = '';
    if (!buttons.length) { footer.classList.add('hidden'); return; }
    const row = el('<div class="btn-row"></div>');
    for (const b of buttons) {
      const btn = el(`<button class="btn ${b.cls || ''}">${esc(b.label)}</button>`);
      btn.disabled = !!b.disabled;
      btn.onclick = b.onClick;
      row.append(btn);
    }
    inner.append(row);
    footer.classList.remove('hidden');
  }

  function feedback(correct, solutionHtml) {
    footer.classList.add('hidden');
    const explain = card.explain ? `<div>${esc(card.explain)}</div>` : '';
    const p = card.personFb;
    const who = p?.photo ? `
      <div class="fb-person">
        <img src="${esc(p.photo.src)}" alt="${esc(p.name)}">
        <div><b>${esc(p.name)}</b><div class="small">${esc(roleLabel(p))}</div>
          <div class="credit">${esc(credit(p.photo))}</div></div>
      </div>` : '';
    const fb = el(`
      <div class="feedback ${correct ? 'ok' : 'bad'}" role="alert">
        <div class="inner">
          <div class="verdict">${correct ? '✓ Richtig!' : '✗ Leider falsch'}</div>
          ${who}
          <div class="explain">${who ? '' : solutionHtml || ''}${explain}</div>
          <div class="btn-row"></div>
        </div>
      </div>`);
    const row = fb.querySelector('.btn-row');
    const add = (label, grade, cls = '') => {
      const b = el(`<button class="btn ${cls}">${label}</button>`);
      b.onclick = () => finish(grade);
      row.append(b);
    };
    if (correct) { add('War leicht', 2, 'secondary'); add('Weiter', 1); }
    else add('Weiter', 0);
    document.body.append(fb);
    row.lastElementChild.focus({ preventScroll: true });
  }

  // ---------- Multiple Choice / Lückentext ----------
  if (card.type === 'mc' || card.type === 'cloze') {
    const order = shuffle(card.options.map((_, i) => i));
    const qHtml = card.type === 'cloze'
      ? esc(card.q).replace('___', '<span class="blank">&nbsp;?&nbsp;</span>')
      : esc(card.q);
    const photo = card.img ? `<figure class="q-photo"><img src="${esc(card.img)}" alt="${esc(card.imgAlt || '')}"></figure>` : '';
    const sub = card.sub ? `<div class="muted small q-sub">${esc(card.sub)}</div>` : '';
    root.innerHTML = `${head}${photo}<div class="q-text">${qHtml}</div>${sub}
      <div class="options${card.imgOptions ? ' photo-grid' : ''}"></div>`;
    const box = root.querySelector('.options');
    order.forEach(i => {
      const b = card.imgOptions
        ? el(`<button class="opt photo-opt" aria-label="Foto ${order.indexOf(i) + 1}"><img src="${esc(card.imgOptions[i])}" alt=""><span class="cap">${esc(card.options[i])}</span></button>`)
        : el(`<button class="opt">${esc(card.options[i])}</button>`);
      b.onclick = () => {
        const correct = i === card.answer;
        box.querySelectorAll('.opt').forEach((x, k) => {
          x.disabled = true;
          if (order[k] === card.answer) x.classList.add('correct');
        });
        if (!correct) b.classList.add('wrong');
        box.classList.add('revealed'); // bei Foto-Antworten die Namen einblenden
        const blank = root.querySelector('.blank');
        if (blank) { blank.textContent = card.options[card.answer]; blank.classList.add('filled'); }
        feedback(correct, correct || card.imgOptions ? '' : `<p><b>Richtig ist:</b> ${esc(card.options[card.answer])}</p>`);
      };
      box.append(b);
    });
  }

  // ---------- Wahr / falsch ----------
  else if (card.type === 'tf') {
    root.innerHTML = `${head}<div class="q-text">${esc(card.q)}</div>
      <div class="options"><button class="opt" data-v="1">👍 Stimmt</button><button class="opt" data-v="0">👎 Stimmt nicht</button></div>`;
    root.querySelectorAll('.opt').forEach(b => {
      b.onclick = () => {
        const v = b.dataset.v === '1';
        const correct = v === card.answer;
        root.querySelectorAll('.opt').forEach(x => {
          x.disabled = true;
          if ((x.dataset.v === '1') === card.answer) x.classList.add('correct');
        });
        if (!correct) b.classList.add('wrong');
        feedback(correct, correct ? '' : `<p><b>Die Aussage ${card.answer ? 'stimmt' : 'stimmt nicht'}.</b></p>`);
      };
    });
  }

  // ---------- Reihenfolge ----------
  else if (card.type === 'order') {
    let items = shuffle(card.items);
    for (let tries = 0; tries < 5 && items.every((x, i) => x === card.items[i]); tries++) items = shuffle(card.items);
    const picked = [];
    root.innerHTML = `${head}<div class="q-text">${esc(card.q)}</div>
      <p class="small muted">Tippe die Einträge in der richtigen Reihenfolge an (Erstes zuerst).</p>
      <div class="options"></div>`;
    const box = root.querySelector('.options');
    const draw = () => {
      box.innerHTML = '';
      items.forEach(it => {
        const pos = picked.indexOf(it);
        const b = el(`<button class="opt ${pos >= 0 ? 'picked' : ''}">${pos >= 0 ? `<span class="num">${pos + 1}</span>` : ''}${esc(it)}</button>`);
        b.onclick = () => { pos >= 0 ? picked.splice(pos, 1) : picked.push(it); draw(); };
        box.append(b);
      });
      setFooter([
        { label: 'Zurücksetzen', cls: 'secondary', onClick: () => { picked.length = 0; draw(); } },
        { label: 'Prüfen', disabled: picked.length !== items.length, onClick: check },
      ]);
    };
    const check = () => {
      const correct = picked.every((x, i) => x === card.items[i]);
      box.querySelectorAll('.opt').forEach((b, k) => {
        b.disabled = true;
        const it = items[k];
        b.classList.add(picked.indexOf(it) === card.items.indexOf(it) ? 'correct' : 'wrong');
      });
      feedback(correct, correct ? '' : `<p><b>Richtige Reihenfolge:</b></p><ol>${card.items.map(i => `<li>${esc(i)}</li>`).join('')}</ol>`);
    };
    draw();
  }

  // ---------- Zuordnen ----------
  else if (card.type === 'match') {
    const left = shuffle(card.pairs.map((p, i) => i));
    const right = shuffle(card.pairs.map((p, i) => i));
    const assign = {}; // linker Paarindex -> rechter Paarindex
    let sel = null;
    root.innerHTML = `${head}<div class="q-text">${esc(card.q)}</div>
      <p class="small muted">Tippe links einen Eintrag an, dann rechts das Passende.</p>
      <div class="match"><div class="col l"></div><div class="col r"></div></div>`;
    const L = root.querySelector('.col.l'), R = root.querySelector('.col.r');
    const draw = () => {
      L.innerHTML = ''; R.innerHTML = '';
      left.forEach((li, slot) => {
        const has = assign[li] !== undefined;
        const b = el(`<button class="opt ${has ? 'pair-' + slot : ''} ${sel === li ? 'sel' : ''}">${esc(card.pairs[li][0])}</button>`);
        b.onclick = () => { sel = sel === li ? null : li; draw(); };
        L.append(b);
      });
      right.forEach(ri => {
        const owner = Object.keys(assign).find(k => assign[k] === ri);
        const slot = owner !== undefined ? left.indexOf(Number(owner)) : -1;
        const b = el(`<button class="opt ${slot >= 0 ? 'pair-' + slot : ''}">${esc(card.pairs[ri][1])}</button>`);
        b.onclick = () => {
          if (sel !== null) {
            if (owner !== undefined) delete assign[owner];
            assign[sel] = ri; sel = null;
          } else if (owner !== undefined) delete assign[owner];
          draw();
        };
        R.append(b);
      });
      setFooter([{ label: 'Prüfen', disabled: Object.keys(assign).length !== left.length, onClick: check }]);
    };
    const check = () => {
      const correct = left.every(li => assign[li] === li);
      root.querySelectorAll('.opt').forEach(b => { b.disabled = true; });
      L.querySelectorAll('.opt').forEach((b, slot) => b.classList.add(assign[left[slot]] === left[slot] ? 'correct' : 'wrong'));
      feedback(correct, correct ? '' : `<p><b>Richtig ist:</b></p><ul>${card.pairs.map(p => `<li>${esc(p[0])} → ${esc(p[1])}</li>`).join('')}</ul>`);
    };
    draw();
  }

  // ---------- Karteikarte (Selbsteinschätzung) ----------
  else if (card.type === 'flash') {
    root.innerHTML = `${head}<div class="q-text">${esc(card.q)}</div>
      <p class="small muted">Überleg dir die Antwort, dann deck sie auf.</p><div class="ans"></div>`;
    const reveal = () => {
      root.querySelector('.ans').innerHTML = `<div class="flash-answer">${esc(card.a)}</div>${card.explain ? `<p class="small muted">${esc(card.explain)}</p>` : ''}`;
      setFooter([
        { label: 'Nicht gewusst', cls: 'danger', onClick: () => finish(0) },
        { label: 'Gewusst', onClick: () => finish(1) },
        { label: 'Leicht', cls: 'secondary', onClick: () => finish(2) },
      ]);
    };
    setFooter([{ label: 'Antwort zeigen', onClick: reveal }]);
  }

  // ---------- Liedzeile (Selbsteinschätzung) ----------
  else if (card.type === 'lyric') {
    root.innerHTML = `${head}
      <div class="small muted">🎵 ${esc(card.title)}</div>
      <div class="lyric-prev">${card.prev ? `… ${esc(card.prev)}` : '<i>Wie beginnt das Lied?</i>'}</div>
      <p class="small muted">Sprich die nächste Zeile laut oder im Kopf, dann deck sie auf.</p>
      <div class="hint"></div><div class="ans"></div>`;
    const reveal = () => {
      root.querySelector('.hint').innerHTML = '';
      root.querySelector('.ans').innerHTML = `<div class="flash-answer lyric-line">${esc(card.line)}</div>`;
      setFooter([
        { label: 'Nicht gewusst', cls: 'danger', onClick: () => finish(0) },
        { label: 'Gewusst', onClick: () => finish(1) },
        { label: 'Leicht', cls: 'secondary', onClick: () => finish(2) },
      ]);
    };
    const hint = () => {
      root.querySelector('.hint').innerHTML = `<div class="lyric-initials">${esc(initialsOf(card.line))}</div>`;
      setFooter([{ label: 'Zeile zeigen', onClick: reveal }]);
    };
    setFooter([{ label: 'Tipp', cls: 'secondary', onClick: hint }, { label: 'Zeile zeigen', onClick: reveal }]);
  }

  else {
    root.innerHTML = `<p>Unbekannter Kartentyp.</p>`;
    setFooter([{ label: 'Überspringen', onClick: () => finish(1) }]);
  }

  return cleanup;
}
