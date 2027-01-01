// Ülesannete kuupäevaloogika. Puhtad funktsioonid: "täna" (now) antakse alati kaasa.
// Sama fail on ka supabase/functions/send-reminders/logic.js; `npm test` kontrollib, et need on identsed.
(g => {
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c) };
const add = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d) };
const wd = s => pd(s).getDay() || 7, mon = s => add(s, 1 - wd(s));

const recurring = t => t.freq !== 'once' && t.freq !== 'none';
// Someday ja Inbox ei tule kunagi ise "Täna" alla ega teavitusse. Korduv ülesanne someday's = peatatud.
const active = t => t.tag !== 'someday' && t.tag !== 'inbox';
// Vanadel ühekordsetel ülesannetel (deadline puudub) oli kuupäev ühtlasi tähtaeg.
const deadline = t => recurring(t) ? null : t.deadline === undefined ? (t.freq === 'once' ? t.date : null) : t.deadline;
// Ühekordse ülesande tehtud-märge: [võti, tegemise päev] või null
const oneDone = t => { const d = t.done || {}; if (t.freq === 'once') return d[t.date] ? [t.date, d[t.date]] : null; return Object.entries(d).find(([, v]) => v) || null };
const isOpen = t => recurring(t) || !oneDone(t);

// ---- korduvad
const monIdx = d => d.getFullYear() * 12 + d.getMonth();
const isDueMonth = (t, y, m) => t.freq !== 'quarterly' || (monIdx(new Date(y, m, 1)) - monIdx(pd(t.since))) % 3 === 0;
const monthDue = (t, y, m) => ds(new Date(y, m, Math.min(t.dom || 1, new Date(y, m + 1, 0).getDate())));
const hit = (t, s) => {
  if (!recurring(t) || s < t.since) return false;
  if (t.freq === 'daily') return true;
  if (t.freq === 'weekly') return (t.days || []).includes(wd(s));
  const d = pd(s), y = d.getFullYear(), m = d.getMonth(); return isDueMonth(t, y, m) && monthDue(t, y, m) === s;
};
// Päevarutiin (iga päev või 5+ päeva nädalas) ei kandu edasi: homme on uus kord.
const routine = t => t.freq === 'daily' || (t.freq === 'weekly' && (t.days || []).length > 4);
const lateKey = (t, now) => {
  if (!recurring(t) || routine(t)) return null;
  for (let i = 1, s = now; i < (t.freq === 'quarterly' ? 97 : 32); i++) { s = add(s, -1); if (s < t.since) return null; if (hit(t, s)) return t.done?.[s] ? null : s }
  return null;
};
// Järgmine tegemata kord alates päevast s (kaasa arvatud)
const nextKey = (t, s) => {
  if (s < t.since) s = t.since;
  if (t.freq === 'monthly' || t.freq === 'quarterly') {
    const d = pd(s); let y = d.getFullYear(), m = d.getMonth();
    for (let i = 0; i < 13; i++) { if (isDueMonth(t, y, m)) { const k = monthDue(t, y, m); if (k >= s && !t.done?.[k]) return k } if (++m > 11) { m = 0; y++ } }
    return null;
  }
  for (let i = 0; i < 60; i++, s = add(s, 1)) if (hit(t, s) && !t.done?.[s]) return s;
  return null;
};
// Milline kord käib nimekirjas linnukese alla: tänane, täna juba tehtu, hilinenud, järgmine.
const openKey = (t, now) => {
  if (!recurring(t)) { const d = oneDone(t); return d ? { k: d[0], done: true } : { k: t.freq === 'once' ? t.date : now, done: false } }
  if (hit(t, now)) return { k: now, done: !!t.done?.[now] };
  const e = Object.entries(t.done || {}).find(([, v]) => v === now); if (e) return { k: e[0], done: true };
  const l = lateKey(t, now); if (l) return { k: l, done: false, late: true };
  return { k: nextKey(t, now) || now, done: false };
};

// ---- üks päev
function items(todos, s, now) {
  const out = [];
  for (const t of todos) {
    if (!recurring(t)) {
      const d = oneDone(t), dl = deadline(t);
      if (d) { if (d[0] === s || d[1] === s) out.push({ t, k: d[0], done: true }); continue }
      if (!active(t)) continue;
      const start = t.freq === 'once' ? t.date : null;
      if (s === now ? (start && start <= now) || (dl && dl <= now) : start === s || dl === s) out.push({ t, k: openKey(t, now).k, done: false, late: !!dl && dl < now });
      continue;
    }
    const seen = new Set();
    if (t.done?.[s] || (active(t) && hit(t, s))) { out.push({ t, k: s, done: !!t.done?.[s] }); seen.add(s) }
    for (const [k, v] of Object.entries(t.done || {})) if (v === s && !seen.has(k)) { out.push({ t, k, done: true }); seen.add(k) }
    if (!active(t) || hit(t, s)) continue;
    if (s === now) { const k = lateKey(t, now); if (k) { out.push({ t, k, done: false, late: true }); continue } }
    if (t.freq === 'monthly' || t.freq === 'quarterly') { const k = nextKey(t, s); if (s >= t.since && k && k > s && k <= add(s, 6)) out.push({ t, k, done: false, soon: true }) }
  }
  return out;
}

// ---- nimekirjad
const anytime = (todos, now) => todos.filter(t => !recurring(t) && isOpen(t) && active(t) && !t.waiting && !(t.freq === 'once' && t.date > now));
const overdue = (todos, now) => items(todos, now, now).filter(x => x.late && !x.done);
// Tulemas: kõik, mis on pärast tänast. [{s, t, k, dl}] päeva järgi
function upcoming(todos, now) {
  const out = [], end = add(now, 7);
  for (const t of todos) {
    if (!active(t) || !isOpen(t)) continue;
    if (!recurring(t)) {
      const dl = deadline(t);
      if (t.freq === 'once' && t.date > now) out.push({ s: t.date, t, k: t.date });
      else if (dl && dl > now) out.push({ s: dl, t, k: openKey(t, now).k, dl: true });
    } else if (!routine(t)) {
      let n = 0;
      for (let s = add(now, 1); s <= end; s = add(s, 1)) if (hit(t, s) && !t.done?.[s]) { out.push({ s, t, k: s }); n++ }
      if (!n && t.freq !== 'weekly') { const k = nextKey(t, add(now, 1)); if (k) out.push({ s: k, t, k }) }
    }
  }
  return out.sort((a, b) => a.s.localeCompare(b.s));
}
function rate(t, now) {
  let n = 0, k = 0;
  for (let i = 0; i < 30; i++) { const s = add(now, -i), d = !!t.done?.[s]; if ((d || hit(t, s)) && (i || d)) { n++; if (d) k++ } }
  return n ? [k, n] : null;
}
// Mis läheb hommikusse teavitusse
const remind = (todos, now) => [...new Set(items(todos, now, now).filter(x => !x.done && !x.soon).map(x => x.t))];

g.LOGIC = { pad, ds, pd, add, wd, mon, recurring, active, deadline, oneDone, isOpen, hit, routine, lateKey, nextKey, openKey, items, anytime, overdue, upcoming, rate, remind };
})(globalThis);
