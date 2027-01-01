// Andmed elavad esmalt seadmes (localStorage). Muudatused lähevad järjekorda ja sealt serverisse, kui võrk on olemas.
{
const COLS = ['todos', 'kpis', 'notes', 'people'], ID = /^[A-Za-z0-9_-]{1,64}$/, EPOCH = '1970-01-01T00:00:00Z', USER = 'tp-user';
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const clone = x => JSON.parse(JSON.stringify(x), (k, v) => typeof v === 'string' ? v.replace(/\u0000/g, '') : v);
const merge = (a, b) => { const o = isObj(a) ? { ...a } : {}; for (const k of Object.keys(b)) if (k !== '__proto__') o[k] = isObj(b[k]) ? merge(o[k], b[k]) : b[k]; return o };
const empty = () => ({ todos: {}, kpis: {}, notes: {}, people: {}, outbox: [], since: EPOCH });
const cfg = window.CONFIG || {}, sb = cfg.url && cfg.key ? supabase.createClient(cfg.url, cfg.key) : null;
let user = null, session = false, state = { text: '', bad: false }, busy = false, again = false, retry = 0;
try { user = JSON.parse(localStorage.getItem(USER)) } catch {}
const listeners = {}, watchers = new Set();
const key = () => 'tp-data-' + (user?.id || 'local');
const load = (k = key()) => { try { return { ...empty(), ...JSON.parse(localStorage.getItem(k) || '{}') } } catch { return empty() } };
const save = (s, k = key()) => { try { localStorage.setItem(k, JSON.stringify(s)) } catch { throw { code: 'quota_exceeded' } } };
const fire = () => { const s = load(); for (const c of COLS) listeners[c]?.({ docs: Object.entries(s[c]).map(([id, d]) => ({ id, data: () => d })), metadata: { fromCache: false } }) };
const status = (text, bad = false) => { state = { text, bad }; watchers.forEach(f => f()) };
const apply = (s, o) => { const c = s[o.col]; if (o.op === 'set') c[o.id] = o.data; else if (o.op === 'delete') delete c[o.id]; else if (c[o.id]) c[o.id] = merge(c[o.id], o.data) };
const uid = () => crypto.randomUUID?.() || Date.now() + '-' + Math.random();

function commit(ops) {
  const s = load();
  for (const o of ops) { apply(s, o); if (sb) s.outbox.push({ ...o, n: uid() }) }
  save(s); fire(); sync();
}
const write = (op, path) => async data => {
  const [col, id] = path.split('/');
  if (op === 'update' && !load()[col][id]) throw { code: 'invalid_argument' };
  commit([{ op, col, id, ...(op === 'delete' ? {} : { data: clone(data) }) }]);
};

async function round() {
  const k = key(), moved = () => key() !== k; // konto vahetus poole sünkroonimise pealt
  for (;;) {
    const batch = load().outbox.slice(0, 100); if (!batch.length) break;
    // suured märkmed ükshaaval, et päring ei paisuks
    let n = 0, size = 0; while (n < batch.length && (n === 0 || size < 500000)) size += JSON.stringify(batch[n++]).length;
    const send = batch.slice(0, n), { error } = await sb.rpc('apply_ops', { p_ops: send.map(({ n, ...o }) => o) });
    if (error) throw error; if (moved()) return;
    const done = new Set(send.map(o => o.n)), s = load(); s.outbox = s.outbox.filter(o => !done.has(o.n)); save(s);
  }
  // 10 s ülekate: samal ajal lõppenud salvestus teisest seadmest ei jää vahele
  const since = load().since, from = since === EPOCH ? since : new Date(Date.parse(since) - 10000).toISOString();
  let off = 0, now = null; const rows = [];
  for (;;) { const { data, error } = await sb.rpc('pull_items', { p_since: from, p_offset: off }); if (error) throw error; if (moved()) return; now ??= data.now; rows.push(...data.rows); if (data.rows.length < 200) break; off += 200 }
  const s = load(), before = JSON.stringify(COLS.map(c => s[c]));
  for (const r of rows) if (COLS.includes(r.col)) { if (r.deleted) delete s[r.col][r.id]; else s[r.col][r.id] = r.data }
  for (const o of s.outbox) apply(s, o);
  s.since = now; save(s);
  if (JSON.stringify(COLS.map(c => s[c])) !== before) fire();
}
async function sync() {
  if (!sb) return status('Andmed on ainult selles seadmes');
  if (!navigator.onLine) return status('Võrguta. Muudatused on seadmes alles');
  if (!session && user) { const { data } = await sb.auth.getSession().catch(() => ({ data: {} })); if (data?.session?.user.id === user?.id && user) session = true }
  if (!session) return status(user ? 'Sünkroonimiseks logi uuesti sisse' : 'Sünkroonimiseks logi sisse', !!user);
  if (busy) { again = true; return }
  busy = true; const who = user?.id; clearTimeout(retry); status('Sünkroonin…');
  try {
    await (navigator.locks ? navigator.locks.request('tp-sync', round) : round());
    status('Sünkroonitud');
  } catch (e) {
    console.error(e);
    status(e?.code === 'quota_exceeded' ? 'Seadme salvestusruum on täis' : 'Sünkroonimine ebaõnnestus, proovin uuesti', true);
    retry = setTimeout(sync, 30000);
  } finally { busy = false; if (again && who === user?.id) { again = false; sync() } }
}

function signedIn(u) {
  session = true;
  if (user?.id === u.id) return sync();
  const local = load('tp-data-local');
  user = { id: u.id, email: u.email }; localStorage.setItem(USER, JSON.stringify(user));
  // Enne sisselogimist selles seadmes tehtu liigub kontole
  const ops = COLS.flatMap(col => Object.entries(local[col]).map(([id, data]) => ({ op: 'set', col, id, data })));
  if (ops.length) { commit(ops); localStorage.removeItem('tp-data-local') } else { fire(); sync() }
}

// Imporditud fail võib tulla kust tahes: lase läbi ainult see, mida rakendus tunneb
const D = /^\d{4}-\d\d-\d\d$/, P = /^\d{4}-(\d\d|W\d\d|Q[1-4])$/, str = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', nr = x => Number.isFinite(x) ? x : null;
const pick = (o, re, f) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(([k]) => re.test(k)).map(([k, v]) => [k, f(v)]));
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-') };
const date = x => D.test(x) ? x : null, one = (x, l) => l.includes(x) ? x : l[0];
const pid = x => typeof x === 'string' && x ? x.slice(0, 64) : null;
const clean = {
  todos: d => { let freq = one(d.freq, ['none', 'daily', 'weekly', 'monthly', 'quarterly', 'once']); if (freq === 'once' && !date(d.date)) freq = 'none'; return { title: str(d.title, 200), freq, days: (Array.isArray(d.days) ? d.days : []).filter(x => x >= 1 && x <= 7), dom: nr(d.dom), date: date(d.date), ...('deadline' in d ? { deadline: date(d.deadline) } : {}), since: date(d.since) || today(), created: nr(d.created) || Date.now(), done: pick(d.done, D, date), person: pid(d.person), waiting: !!d.waiting, note: str(d.note, 2000), tag: one(d.tag, ['now', 'later', 'someday', 'inbox']), star: !!d.star } },
  kpis: d => nr(d.target) == null ? null : { name: str(d.name, 120), target: d.target, unit: str(d.unit, 12), period: one(d.period, ['month', 'week', 'quarter']), dir: one(d.dir, ['up', 'down']), created: date(d.created) || today(), order: nr(d.order) || Date.now(), results: pick(d.results, P, r => ({ v: nr(r?.v), t: nr(r?.t) })), prevYear: nr(d.prevYear), person: pid(d.person) },
  notes: d => ({ title: str(d.title, 1000), body: str(d.body, 240000), pinned: !!d.pinned, created: nr(d.created) || Date.now(), updated: nr(d.updated) || Date.now(), person: pid(d.person), tags: (Array.isArray(d.tags) ? d.tags : []).filter(x => typeof x === 'string' && x).map(x => x.slice(0, 40)).slice(0, 20) }),
  people: d => str(d.name, 120) ? { name: str(d.name, 120), created: nr(d.created) || Date.now() } : null,
};

window.store = {
  collection: c => ({ onSnapshot: f => { listeners[c] = f; setTimeout(fire) } }),
  doc: p => ({ set: write('set', p), update: write('update', p), delete: write('delete', p) }),
  watch: f => { watchers.add(f); f() },
  info: () => ({ ...state, cloud: !!sb, session, email: user?.email, unsent: load().outbox.length }),
  sync,
  async loginGoogle() {
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href.split('#')[0] } });
    if (error) throw new Error('Sisselogimine ei õnnestunud. Kontrolli internetti.');
  },
  async logout() {
    await sync();
    if (load().outbox.length) throw new Error('Osa muudatusi on veel saatmata. Logi välja siis, kui võrk on olemas.');
    const k = key(); await sb.auth.signOut({ scope: 'local' }); localStorage.removeItem(k); localStorage.removeItem(USER); user = null; session = false; fire(); sync();
  },
  export() { const s = load(); return JSON.stringify({ app: 'minu-toopult', version: 1, todos: s.todos, kpis: s.kpis, notes: s.notes, people: s.people }, null, 1) },
  async pushSave(sub) {
    if (!sb || !user) throw new Error('Logi enne sisse.');
    const k = sub.toJSON().keys;
    const { error } = await sb.from('push_subscriptions').upsert({ user_id: user.id, endpoint: sub.endpoint, p256dh: k.p256dh, auth: k.auth });
    if (error) throw error;
  },
  async pushRemove(endpoint) {
    if (!sb) return;
    await sb.from('push_subscriptions').delete().eq('endpoint', endpoint);
  },
  import(text) {
    let j; try { j = JSON.parse(text) } catch { throw new Error('See ei ole tööpuldi varukoopia.') }
    const ops = []; for (const col of COLS) for (const [id, d] of Object.entries(isObj(j?.[col]) ? j[col] : {})) if (ID.test(id) && isObj(d)) { const data = clean[col](clone(d)); if (data) ops.push({ op: 'set', col, id, data }) }
    if (!ops.length) throw new Error('Failis ei olnud midagi importida.');
    commit(ops); return ops.length;
  },
};

addEventListener('storage', e => { if (e.key === key()) fire(); if (e.key === USER) location.reload() });
addEventListener('online', sync); addEventListener('offline', sync);
const recheckAuth = () => { if (!sb || session) return; sb.auth.getSession().then(({ data }) => data?.session && signedIn(data.session.user)).catch(() => {}) };
addEventListener('visibilitychange', () => { if (document.hidden) return; sync(); recheckAuth() });
addEventListener('focus', recheckAuth);
setInterval(() => document.hidden || sync(), 60000);
navigator.storage?.persist?.().catch(() => {});
status(sb ? '' : 'Andmed on ainult selles seadmes');
if (sb) {
  sb.auth.getSession().then(({ data }) => data.session ? signedIn(data.session.user) : sync(), sync);
  sb.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_OUT') { session = false; setTimeout(sync) } else if ((ev === 'TOKEN_REFRESHED' || ev === 'SIGNED_IN') && s && !session) setTimeout(() => signedIn(s.user)) });
}
}
