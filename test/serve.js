// Kohalik server. `npm run dev`: public/ kaust päris päistega. startCloud: lisaks päris Postgres (PGlite) Supabase'i asemel.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), pub = path.join(root, 'public');
const headers = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'))).headers[0].headers.map(h => [h.key, h.value]));
const mime = { html: 'text/html; charset=utf-8', js: 'text/javascript', webmanifest: 'application/manifest+json', woff2: 'font/woff2', png: 'image/png' };
export function serve(port, api, cspConnectExtra) {
  const hdrs = cspConnectExtra ? { ...headers, 'Content-Security-Policy': headers['Content-Security-Policy'].replace('connect-src ', `connect-src ${cspConnectExtra} `) } : headers;
  const s = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x'); let body = ''; for await (const c of q) body += c;
    if (api && await api(u, q, r, body)) return;
    const f = path.join(pub, u.pathname === '/' ? 'index.html' : path.normalize(u.pathname));
    if (!f.startsWith(pub) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end() }
    r.writeHead(200, { ...hdrs, 'Content-Type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
  });
  return new Promise(ok => s.listen(port, () => ok(s)));
}
export async function startCloud(port) {
  const { PGlite } = await import('@electric-sql/pglite'), db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema public, auth to anon, authenticated;`);
  for (const f of fs.readdirSync(path.join(root, 'supabase/migrations')).sort()) await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'));
  const users = { 'a@test.ee': '00000000-0000-4000-8000-00000000000a', 'b@test.ee': '00000000-0000-4000-8000-00000000000b' };
  for (const id of Object.values(users)) await db.query('insert into auth.users values($1)', [id]);
  const as = (uid, role, sql, args) => db.transaction(async t => { await t.query(`select set_config('request.jwt.claim.sub',$1,true)`, [uid || '']); await t.exec(`set local role ${role}`); return (await t.query(sql, args)).rows });
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), tokenUsers = {}, apiPort = port + 1000;
  // Oma pordil, et see jäljendaks Supabase'i päris käitumist: teiselt domeenilt, kus SW ei sekku navigeerimisse.
  const api = http.createServer(async (q, r) => {
    r.setHeader('Access-Control-Allow-Origin', `http://localhost:${port}`); r.setHeader('Access-Control-Allow-Headers', '*'); r.setHeader('Access-Control-Allow-Methods', '*');
    if (q.method === 'OPTIONS') { r.writeHead(204); return r.end() }
    const u = new URL(q.url, 'http://x'); let body = ''; for await (const c of q) body += c;
    const json = (c, o) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(o === undefined ? '' : JSON.stringify(o)) };
    if (u.pathname === '/auth/v1/authorize') {
      const to = new URL(u.searchParams.get('redirect_to')), email = to.searchParams.get('u'), id = users[email];
      if (!id) { r.writeHead(302, { Location: to.href + '#error=access_denied&error_description=Signups+not+allowed+for+this+instance' }); return r.end() }
      const exp = Math.floor(Date.now() / 1000) + 3600, user = { id, email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
      const access_token = [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: id, exp }), b64('x')].join('.');
      tokenUsers[access_token] = user;
      const frag = `access_token=${access_token}&token_type=bearer&expires_in=3600&refresh_token=r`;
      r.writeHead(302, { Location: to.href + '#' + frag }); return r.end();
    }
    if (u.pathname === '/auth/v1/user') { const t = (q.headers.authorization || '').replace('Bearer ', ''); return json(200, tokenUsers[t] || {}) }
    if (u.pathname.startsWith('/auth/')) return json(204);
    if (u.pathname.startsWith('/rest/v1/rpc/')) {
      const t = (q.headers.authorization || '').split('.')[1], uid = t && JSON.parse(Buffer.from(t, 'base64url')).sub, b = JSON.parse(body);
      try {
        if (u.pathname.endsWith('apply_ops')) { await as(uid, 'authenticated', 'select public.apply_ops($1::jsonb)', [JSON.stringify(b.p_ops)]); return json(204) }
        return json(200, (await as(uid, 'authenticated', 'select public.pull_items($1,$2) x', [b.p_since, b.p_offset]))[0].x);
      } catch (e) { return json(400, { code: e.code, message: e.message }) }
    }
    r.writeHead(404); r.end();
  });
  await new Promise(ok => api.listen(apiPort, ok));
  const server = await serve(port, async (u, q, r) => {
    if (u.pathname === '/config.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(`window.CONFIG={url:'http://localhost:${apiPort}',key:'test'}`); return true }
  }, `http://localhost:${apiPort}`);
  return { server, api, db, as, users };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { await serve(3000); console.log('http://localhost:3000') }
