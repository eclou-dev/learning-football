export const esc = s => String(s ?? '').replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

let toastTimer;
export function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = el(`<div class="toast" role="status">${esc(msg)}</div>`);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 2600);
}

export function relTime(iso) {
  const t = new Date(iso).getTime();
  if (!t) return '';
  const min = Math.round((Date.now() - t) / 60e3);
  if (min < 60) return `vor ${Math.max(1, min)} Min.`;
  const h = Math.round(min / 60);
  if (h < 24) return `vor ${h} Std.`;
  const d = Math.round(h / 24);
  if (d < 14) return `vor ${d} ${d === 1 ? 'Tag' : 'Tagen'}`;
  return new Date(t).toLocaleDateString('de-DE');
}

// Anfangsbuchstaben einer Zeile: „Wir stehen zu dir,“ → „W s z d,“ (Satzzeichen bleiben stehen)
export const initialsOf = line => line.split(/\s+/).filter(Boolean)
  .map(w => { const m = w.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}]?)[\s\S]*?([^\p{L}\p{N}]*)$/u); return m ? m[1] + m[2] + m[3] : w; })
  .join(' ');
