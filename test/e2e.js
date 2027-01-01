// npm test. Vajab Chrome'i; teine asukoht: CHROME=/tee/chrome npm test
import assert from 'node:assert/strict'; import fs from 'node:fs'; import { chromium } from 'playwright-core'; import { serve, startCloud } from './serve.js';
const opt = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };
const b = await chromium.launch(opt), errs = [], ok = m => console.log('✓', m);
const device = async url => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Tallinn' }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => /Content Security/.test(m.text()) && errs.push(m.text())); await p.goto(url); await p.waitForSelector('#app:not([hidden])'); return p };
const add = async (p, t) => { await p.click('#fab'); await p.click('#qmore'); await p.fill('#ftitle', t); await p.selectOption('#ftag', 'now'); await p.selectOption('#ffreq', 'daily'); await p.click('#ft .main') };
const acc = async p => { await p.click('#tabs a[href="#menuu"]'); await p.click('#aopen') }, home = p => p.click('#tabs a[href="#tana"]');
const login = async p => { await acc(p); await p.click('#aglogin'); await p.waitForLoadState(); await p.waitForSelector('#app:not([hidden])') };
const synced = p => p.waitForFunction(() => store.info().text === 'Sünkroonitud' && !store.info().unsent);
const sync = async p => { await p.evaluate(() => store.sync()); await synced(p) };
let failed = false;
try {
  const s1 = await serve(4101), l = await device('http://localhost:4101');
  await add(l, 'Kohalik <b>'); await l.click('#todos input'); await l.reload(); await l.waitForSelector('#todos input:checked'); assert.equal(await l.textContent('#fig'), '1/1'); ok('ilma pilveta jäävad andmed seadmesse alles');
  const dump = await l.evaluate(() => store.export()); await l.evaluate(() => localStorage.clear()); await l.reload(); await l.waitForSelector('#tempty:not([hidden])');
  await acc(l); await l.setInputFiles('#afile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(dump) }); await l.waitForFunction(() => /Imporditud 1/.test(document.getElementById('amsg').textContent)); await l.click('#aclose'); await home(l); assert.equal(await l.textContent('#fig'), '1/1');
  await assert.rejects(l.evaluate(() => store.import('{"todos":{"a b":{}}}'))); ok('varukoopia ja import');
  // Uued vaated
  const go = h => l.evaluate(h => { location.hash = h }, h), rows = s => l.$$eval(s + ' .t b', x => x.map(y => y.textContent)), set = (id, d) => l.evaluate(([id, d]) => store.doc(id).set(d), [id, d]);
  await l.click('#fab'); await l.fill('#qin', 'Mõte üks'); await l.press('#qin', 'Enter'); await l.fill('#qin', 'Mõte kaks'); await l.press('#qin', 'Enter'); await l.click('#dq [data-close]');
  await go('inbox'); await l.waitForSelector('#lbody .t'); assert.deepEqual(await rows('#lbody'), ['Mõte üks', 'Mõte kaks']); ok('kiirlisamine läheb Inboxi');
  await l.click('#lbody [data-when] >> nth=0'); await l.click('#wopt [data-w=someday]'); await l.waitForFunction(() => document.querySelectorAll('#lbody .t').length === 1); await l.click('#lbody [data-when]'); await l.click('#wopt button >> nth=1');
  await l.waitForFunction(() => !document.querySelector('#lbody .t')); await go('someday'); await l.waitForFunction(() => document.querySelector('#lbody .t b')?.textContent === 'Mõte üks'); await go('tulemas'); await l.waitForFunction(() => document.querySelector('#lbody .t b')?.textContent === 'Mõte kaks'); await l.click('#toast button'); await go('inbox'); await l.waitForSelector('#lbody .t'); ok('Inboxist Somedaysse ja homsesse, tagasivõtmine');
  await l.click('#lbody .tx'); await l.fill('#fdl', '2020-01-01'); await l.selectOption('#fperson', '_new'); await l.fill('#fpersonnew', 'Mari'); await l.check('#fwait'); await l.click('#ft .main'); await go('ootan'); await l.waitForSelector('#lbody .t .flag.bad'); assert.match(await l.textContent('#lbody h3'), /Mari/); await go('tana'); assert.deepEqual((await rows('#todos'))[0], 'Mõte kaks'); ok('tähtaeg ja "Ootan"');
  await go('ulevaade'); await l.waitForSelector('#rbody .rv'); await l.click('#rbody .rv >> nth=1 >> input'); await l.waitForFunction(() => /Midagi pole/.test(document.querySelectorAll('.rv')[1].textContent)); await go('tehtud'); await l.waitForSelector('#lbody .t'); ok('ülevaade ja tehtud');
  const pid = await l.evaluate(() => Object.keys(JSON.parse(store.export()).people)[0]); await set('kpis/k1', { name: 'Mari käive', target: 5, unit: '', period: 'month', dir: 'up', created: '2026-01-01', order: 1, results: {}, person: pid });
  await go('tiim'); await l.click('[data-tsel]'); await l.click('#tdel'); await go('kpi'); await l.waitForSelector('#kl article'); ok('kustutatud inimese KPI jääb nähtavaks');
  assert.equal(await l.evaluate(() => { const i = [...document.querySelectorAll('[id]')].map(x => x.id); return i.length - new Set(i).size }), 0); ok('ühtki korduvat ID-d'); await go('tana');
  await l.evaluate(() => navigator.serviceWorker.ready); await l.reload(); await l.context().setOffline(true); s1.close(); s1.closeAllConnections(); await l.reload(); await l.waitForSelector('#todos input:checked'); ok('avaneb ka võrguta');

  const cloud = await startCloud(4102), U = 'http://localhost:4102', a = await device(U + '?u=a@test.ee'), c = await device(U + '?u=a@test.ee');
  const z = await device(U + '?u=z@test.ee'); await login(z); await z.waitForFunction(() => /ei lubatud|Signups/.test(document.getElementById('amsg').textContent)); ok('tundmatu Google konto ei lase sisse');
  await add(a, 'Enne sisselogimist'); await login(a); await synced(a); await home(a);
  await login(c); await synced(c); await home(c); await c.waitForSelector('#todos >> text=Enne sisselogimist'); ok('kohalikud andmed liiguvad kontole ja teise seadmesse');
  await a.context().setOffline(true); await c.context().setOffline(true);
  await a.click('#todos input'); await c.click('#wn'); await c.click('#todos input'); await add(c, 'Võrguta lisatud');
  await a.context().setOffline(false); await sync(a); await c.context().setOffline(false); await sync(c); await sync(a);
  const [da, dc] = await Promise.all([a, c].map(p => p.evaluate(() => { const { todos } = JSON.parse(store.export()); return todos }))); assert.deepEqual(da, dc);
  assert.equal(Object.keys(da).length, 2); assert.equal(Object.values(Object.values(da).find(t => t.title === 'Enne sisselogimist').done).filter(Boolean).length, 2); ok('kahe seadme võrguta muudatused ühinevad');
  await a.click('[data-et] >> nth=1'); await a.click('#ft [data-del]'); await sync(a); await sync(c); assert.equal(await c.locator('#todos li').count(), await a.locator('#todos li').count()); ok('kustutamine jõuab teise seadmesse');
  await a.evaluate(async () => { for (let i = 0; i < 450; i++) await store.doc('notes/n' + i).set({ title: 'M' + i, body: '\u0000x', created: i, updated: i, pinned: false }) }); await sync(a); await sync(c); assert.equal(await c.evaluate(() => Object.keys(JSON.parse(store.export()).notes).length), 450); ok('450 märget sünkroonub lehekülgede kaupa');
  const o = await device(U + '?u=b@test.ee'); await login(o); await synced(o); assert.equal(await o.evaluate(() => Object.keys(JSON.parse(store.export()).todos).length), 0);
  const { as, users } = cloud, [ua, ub] = Object.values(users);
  assert.equal((await as(ub, 'authenticated', 'select * from public.items')).length, 0);
  await assert.rejects(as(ub, 'authenticated', `insert into public.items(user_id,col,id,data) values($1,'notes','x','{}')`, [ua]));
  await assert.rejects(as('', 'anon', 'select * from public.items')); await assert.rejects(as('', 'anon', `select public.apply_ops('[]')`)); ok('teise kasutaja andmetele ligi ei pääse');
  await acc(a); await a.click('#aout'); await a.waitForSelector('#aglogin:not([hidden])'); assert.ok(!(await a.evaluate(() => JSON.stringify(localStorage))).includes('Enne sisselogimist')); ok('väljalogimine eemaldab andmed seadmest');
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT });
  cloud.server.close(); cloud.api.close();
  assert.deepEqual(errs, []); ok('ühtki viga lehel');
} catch (e) { failed = true; console.error(e, errs) }
await b.close(); process.exit(failed ? 1 : 0);
