// npm test. Vajab Chrome'i; teine asukoht: CHROME=/tee/chrome npm test
import assert from 'node:assert/strict'; import fs from 'node:fs'; import { chromium } from 'playwright-core'; import { serve, startCloud } from './serve.js';
const opt = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };
const b = await chromium.launch(opt), errs = [], ok = m => console.log('✓', m);
const device = async url => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Tallinn' }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => /Content Security/.test(m.text()) && errs.push(m.text())); await p.goto(url); await p.waitForSelector('#app:not([hidden])'); return p };
const add = async (p, t) => { await p.click('[data-new=todo]'); await p.fill('#ftitle', t); await p.click('#ft .main') };
const login = async (p, e, w = 'test') => { await p.click('#aopen'); await p.fill('#aemail', e); await p.fill('#apass', w); await p.click('#alogbtn') };
const synced = p => p.waitForFunction(() => store.info().text === 'Sünkroonitud' && !store.info().unsent);
const sync = async p => { await p.evaluate(() => store.sync()); await synced(p) };
let failed = false;
try {
  const s1 = await serve(4101), l = await device('http://localhost:4101');
  await add(l, 'Kohalik <b>'); await l.click('#todos input'); await l.reload(); await l.waitForSelector('#todos input:checked'); assert.equal(await l.textContent('#fig'), '1/1'); ok('ilma pilveta jäävad andmed seadmesse alles');
  const dump = await l.evaluate(() => store.export()); await l.evaluate(() => localStorage.clear()); await l.reload(); await l.waitForSelector('#tempty:not([hidden])');
  await l.click('#aopen'); await l.setInputFiles('#afile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(dump) }); await l.waitForFunction(() => /Imporditud 1/.test(document.getElementById('amsg').textContent)); await l.click('#aclose'); assert.equal(await l.textContent('#fig'), '1/1');
  await assert.rejects(l.evaluate(() => store.import('{"todos":{"a b":{}}}'))); ok('varukoopia ja import');
  await l.evaluate(() => navigator.serviceWorker.ready); await l.reload(); await l.context().setOffline(true); s1.close(); s1.closeAllConnections(); await l.reload(); await l.waitForSelector('#todos input:checked'); ok('avaneb ka võrguta');

  const cloud = await startCloud(4102), U = 'http://localhost:4102', a = await device(U), c = await device(U);
  await add(a, 'Enne sisselogimist'); await login(a, 'a@test.ee', 'vale'); await a.waitForFunction(() => /vale/.test(document.getElementById('amsg').textContent)); ok('vale parool ei lase sisse');
  await a.fill('#apass', 'test'); await a.click('#alogbtn'); await synced(a); await a.click('#aclose');
  await login(c, 'a@test.ee'); await synced(c); await c.click('#aclose'); await c.waitForSelector('#todos >> text=Enne sisselogimist'); ok('kohalikud andmed liiguvad kontole ja teise seadmesse');
  await a.context().setOffline(true); await c.context().setOffline(true);
  await a.click('#todos input'); await c.click('#wn'); await c.click('#todos input'); await add(c, 'Võrguta lisatud');
  await a.context().setOffline(false); await sync(a); await c.context().setOffline(false); await sync(c); await sync(a);
  const [da, dc] = await Promise.all([a, c].map(p => p.evaluate(() => { const { todos } = JSON.parse(store.export()); return todos }))); assert.deepEqual(da, dc);
  assert.equal(Object.keys(da).length, 2); assert.equal(Object.values(Object.values(da).find(t => t.title === 'Enne sisselogimist').done).filter(Boolean).length, 2); ok('kahe seadme võrguta muudatused ühinevad');
  await a.click('[data-et] >> nth=1'); await a.click('#ft [data-del]'); await sync(a); await sync(c); assert.equal(await c.locator('#todos li').count(), await a.locator('#todos li').count()); ok('kustutamine jõuab teise seadmesse');
  await a.evaluate(async () => { for (let i = 0; i < 450; i++) await store.doc('notes/n' + i).set({ title: 'M' + i, body: '\u0000x', created: i, updated: i, pinned: false }) }); await sync(a); await sync(c); assert.equal(await c.evaluate(() => Object.keys(JSON.parse(store.export()).notes).length), 450); ok('450 märget sünkroonub lehekülgede kaupa');
  const o = await device(U); await login(o, 'b@test.ee'); await synced(o); assert.equal(await o.evaluate(() => Object.keys(JSON.parse(store.export()).todos).length), 0);
  const { as, users } = cloud, [ua, ub] = Object.values(users);
  assert.equal((await as(ub, 'authenticated', 'select * from public.items')).length, 0);
  await assert.rejects(as(ub, 'authenticated', `insert into public.items(user_id,col,id,data) values($1,'notes','x','{}')`, [ua]));
  await assert.rejects(as('', 'anon', 'select * from public.items')); await assert.rejects(as('', 'anon', `select public.apply_ops('[]')`)); ok('teise kasutaja andmetele ligi ei pääse');
  await a.click('#aopen'); await a.click('#aout'); await a.waitForSelector('#alogin:not([hidden])'); assert.ok(!(await a.evaluate(() => JSON.stringify(localStorage))).includes('Enne sisselogimist')); ok('väljalogimine eemaldab andmed seadmest');
  if (process.env.SHOT) { await a.fill('#aemail', ''); await a.screenshot({ path: process.env.SHOT }) }
  cloud.server.close();
  assert.deepEqual(errs, []); ok('ühtki viga lehel');
} catch (e) { failed = true; console.error(e, errs) }
await b.close(); process.exit(failed ? 1 : 0);
