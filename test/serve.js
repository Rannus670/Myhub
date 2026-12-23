// Kohalik server. `npm run dev`: public/ kaust päris päistega. startCloud: lisaks päris Postgres (PGlite) Supabase'i asemel.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), pub = path.join(root, 'public');
const headers = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'))).headers[0].headers.map(h => [h.key, h.value]));
const mime = { html: 'text/html; charset=utf-8', js: 'text/javascript', webmanifest: 'application/manifest+json', woff2: 'font/woff2', png: 'image/png' };
export function serve(port, api) {
  const s = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x'); let body = ''; for await (const c of q) body += c;
    if (api && await api(u, q, r, body)) return;
    const f = path.join(pub, u.pathname === '/' ? 'index.html' : path.normalize(u.pathname));
    if (!f.startsWith(pub) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end() }
    r.writeHead(200, { ...headers, 'Content-Type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
  });
  return new Promise(ok => s.listen(port, () => ok(s)));
}
export async function startCloud(port) {
  const { PGlite } = await import('@electric-sql/pglite'), db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema public, auth to anon, authenticated;`);
  await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/0001_items.sql'), 'utf8'));
  const users = { 'a@test.ee': '00000000-0000-4000-8000-00000000000a', 'b@test.ee': '00000000-0000-4000-8000-00000000000b' };
  for (const id of Object.values(users)) await db.query('insert into auth.users values($1)', [id]);
  const as = (uid, role, sql, args) => db.transaction(async t => { await t.query(`select set_config('request.jwt.claim.sub',$1,true)`, [uid || '']); await t.exec(`set local role ${role}`); return (await t.query(sql, args)).rows });
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const server = await serve(port, async (u, q, r, body) => {
    const json = (c, o) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(o === undefined ? '' : JSON.stringify(o)); return true };
    if (u.pathname === '/config.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(`window.CONFIG={url:'http://localhost:${port}',key:'test'}`); return true }
    if (u.pathname === '/auth/v1/token') {
      const b = JSON.parse(body), id = users[b.email]; if (!id || b.password !== 'test') return json(400, { code: 'invalid_credentials', msg: 'Invalid login credentials' });
      const exp = Math.floor(Date.now() / 1000) + 3600, user = { id, email: b.email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
      return json(200, { access_token: [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: id, exp }), b64('x')].join('.'), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user });
    }
    if (u.pathname.startsWith('/auth/')) return json(204);
    if (u.pathname.startsWith('/rest/v1/rpc/')) {
      const t = (q.headers.authorization || '').split('.')[1], uid = t && JSON.parse(Buffer.from(t, 'base64url')).sub, b = JSON.parse(body);
      try {
        if (u.pathname.endsWith('apply_ops')) { await as(uid, 'authenticated', 'select public.apply_ops($1::jsonb)', [JSON.stringify(b.p_ops)]); return json(204) }
        return json(200, (await as(uid, 'authenticated', 'select public.pull_items($1,$2) x', [b.p_since, b.p_offset]))[0].x);
      } catch (e) { return json(400, { code: e.code, message: e.message }) }
    }
  });
  return { server, db, as, users };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { await serve(3000); console.log('http://localhost:3000') }
