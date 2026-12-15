// Verteiltes Wiederholen mit festen Stufen (Leitner-Prinzip, kurze Abstände für einen 2–3-Wochen-Plan).
// Stufe 0: in 10 Minuten nochmal; danach 1, 3, 7, 14, 30, 60 Tage.
const MIN = 60e3;
const DAY = 864e5;
export const STEPS_DAYS = [0, 1, 3, 7, 14, 30, 60];
export const MAX_STAGE = STEPS_DAYS.length - 1;
export const MASTERED = 3; // ab Stufe 3 (Abstand ≥ 7 Tage) gilt eine Karte als „sitzt“

const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** grade: 0 = falsch, 1 = richtig, 2 = richtig und leicht */
export function schedule(cs, grade, now = Date.now()) {
  const c = { s: 0, reps: 0, lapses: 0, ko: 0, ...cs };
  if (grade === 0) {
    if (c.s > 0) c.lapses++;
    c.ko++;
    c.s = 0;
  } else {
    c.s = Math.min(c.s + grade, MAX_STAGE);
  }
  c.reps++;
  c.last = now;
  c.due = c.s === 0 ? now + 10 * MIN : startOfDay(now) + STEPS_DAYS[c.s] * DAY;
  return c;
}

export const isDue = (cs, now = Date.now()) => !!cs && cs.due <= now;

export function nextDueLabel(cs, now = Date.now()) {
  if (!cs) return 'neu';
  if (cs.due <= now) return 'fällig';
  const days = Math.round((startOfDay(cs.due) - startOfDay(now)) / DAY);
  if (days <= 0) return 'heute';
  if (days === 1) return 'morgen';
  return `in ${days} Tagen`;
}
