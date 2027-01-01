// Kuupäevaloogika testid, brauserit pole vaja.
import assert from 'node:assert/strict'; import fs from 'node:fs'; import '../public/logic.js';
const L = globalThis.LOGIC, ok = m => console.log('✓', m), W = '2027-01-06'; // kolmapäev
const T = d => ({ title: 'x', days: [], dom: null, date: null, deadline: null, since: '2026-12-01', done: {}, tag: 'now', ...d });
const day = (t, s = W) => L.items([t], s, W), tick = (t, now = W) => ({ ...t, done: { ...t.done, [L.openKey(t, now).k]: now } });
const open = t => day(t).filter(x => !x.done);

assert.equal(fs.readFileSync(new URL('../public/logic.js', import.meta.url), 'utf8'), fs.readFileSync(new URL('../supabase/functions/send-reminders/logic.js', import.meta.url), 'utf8')); ok('rakenduse ja teavituse loogika on sama fail');

let t = T({ freq: 'weekly', days: [1] }); assert.equal(open(t)[0].k, '2027-01-04'); assert.equal(open(tick(t)).length, 0); ok('hilinenud nädalaülesande linnuke läheb õigele päevale');
t = T({ freq: 'monthly', dom: 5 }); assert.equal(open(t)[0].k, '2027-01-05'); t = tick(t); assert.deepEqual(Object.keys(t.done), ['2027-01-05']); assert.equal(open(t).length, 0);
assert.equal(L.openKey(t, '2027-01-07').k, '2027-02-05'); assert.equal(L.items([t], '2027-02-05', '2027-02-05')[0].done, false); ok('hilinenud kuuülesanne ei märgi järgmist kuud tehtuks');
t = T({ freq: 'monthly', dom: 31, done: { '2027-01-31': '2027-01-31' } }); assert.equal(L.nextKey(t, '2027-02-01'), '2027-02-28'); assert.equal(L.items([t], '2027-02-22', '2027-02-22')[0].soon, true); assert.equal(L.items([t], '2027-02-21', '2027-02-21').length, 0); ok('kuu viimane päev ja "varsti" 6 päeva varem');
t = T({ freq: 'quarterly', dom: 10, since: '2026-10-01' }); assert.equal(L.nextKey(t, '2026-11-01'), '2027-01-10'); ok('kvartal');

t = T({ freq: 'weekly', days: [2, 4] }); assert.equal(open(t)[0].k, '2027-01-05'); assert.equal(L.items([t], '2027-01-07', '2027-01-07').length, 1); ok('mitme päevaga ülesanne jääb järgmise korrani üles');
t = T({ freq: 'weekly', days: [1, 2, 3, 4, 5] }); assert.equal(L.items([t], '2027-01-09', '2027-01-09').length, 0); ok('tööpäevarutiin ei kandu nädalavahetusse');

for (const d of [{ freq: 'once', date: '2027-01-02', deadline: undefined }, { freq: 'daily' }, { freq: 'none', deadline: W }]) { const s = T({ ...d, tag: 'someday' }); assert.equal(day(s).length, 0); assert.equal(L.remind([s], W).length, 0); assert.equal(L.upcoming([s], W).length, 0) } ok('someday ei ilmu täna, tulemas ega teavituses');
assert.equal(L.remind([T({ freq: 'none', tag: 'inbox' })], W).length, 0); ok('inbox ei tule teavitusse');

t = T({ freq: 'once', date: '2027-01-02' }); assert.equal(open(t)[0].late, false); ok('möödunud alguspäev ei ole hilinemine');
t = T({ freq: 'none', deadline: '2027-01-05' }); assert.equal(open(t)[0].late, true); t = tick(t); assert.equal(day(t)[0].done, true); assert.equal(L.items([t], '2027-01-07', '2027-01-07').length, 0); ok('tähtaeg toob kuupäevata ülesande täna ette');
t = T({ freq: 'once', date: '2027-01-02', deadline: undefined }); assert.equal(open(t)[0].late, true); assert.equal(open(tick(t)).length, 0); ok('vanade ülesannete kuupäev jääb tähtajaks');
t = T({ freq: 'none' }); assert.equal(L.anytime([t, T({ freq: 'once', date: '2027-02-01' }), T({ freq: 'none', waiting: true })], W).length, 1); assert.equal(day(t).length, 0); ok('igal ajal');
const u = L.upcoming([T({ freq: 'once', date: '2027-03-01' }), T({ freq: 'weekly', days: [5] }), T({ freq: 'monthly', dom: 20 }), T({ freq: 'daily' })], W).map(x => x.s); assert.deepEqual(u, ['2027-01-08', '2027-01-20', '2027-03-01']); ok('tulemas');
