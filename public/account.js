{
const $ = i => document.getElementById(i), d = $('da');
const say = (t, bad) => { $('amsg').textContent = t; $('amsg').className = bad ? 'bad' : 'soft' };
store.watch(() => {
  const i = store.info(); $('sync').textContent = i.text; $('sync').className = i.bad ? 'bad' : 'soft'; document.body.dataset.sync = i.bad ? 'bad' : 'ok';
  $('aglogin').hidden = !i.cloud || i.session; $('aout').hidden = !i.email;
  $('awho').textContent = i.email ? i.email + (i.unsent ? `, saatmata muudatusi: ${i.unsent}` : '') : i.cloud ? 'Logi sisse, et samad andmed oleksid telefonis ja arvutis.' : 'Pilv on seadistamata. Andmed on ainult selles seadmes, tee aeg-ajalt varukoopia.';
});
const once = async (b, f) => { b.disabled = true; try { await f() } catch (e) { say(e.message || 'Midagi läks valesti.', true) } finally { b.disabled = false } };
const BK = 'tp-backup-ts';
function backupInfo() {
  const ts = +localStorage.getItem(BK) || 0, days = ts ? Math.floor((Date.now() - ts) / 86400000) : null;
  $('abackup').textContent = days == null ? 'Varukoopiat pole kunagi tehtud. Tee see, et andmed poleks ühe seadme kaotamisega kadunud.' : days === 0 ? 'Varukoopia tehtud täna.' : days === 1 ? 'Varukoopia tehtud eile.' : `Varukoopia tehtud ${days} päeva tagasi.`;
  $('abackup').className = days == null || days > 30 ? 'bad' : 'soft';
}
backupInfo();
const authErr = new URLSearchParams(location.hash.slice(1)).get('error_description') || new URLSearchParams(location.search).get('error_description');
if (authErr) { history.replaceState(null, '', location.pathname); d.showModal(); say(`Google'iga sisselogimine ei õnnestunud: ${authErr.replace(/\+/g, ' ')}`, true) }
$('aopen').onclick = () => { say(''); d.showModal() };
$('aclose').onclick = () => d.close();
$('aglogin').onclick = () => once($('aglogin'), async () => { say('Suunan Google\'i…'); await store.loginGoogle() });
$('aout').onclick = () => once($('aout'), async () => { await store.logout(); say('Välja logitud. Andmed on kontol alles, sellest seadmest eemaldatud.') });
$('aexp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([store.export()], { type: 'application/json' })); const t = new Date(); a.download = `toopult-${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); localStorage.setItem(BK, Date.now()); backupInfo() };
$('aimp').onclick = () => $('afile').click();
$('afile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) once($('aimp'), async () => say(`Imporditud ${store.import(await f.text())} kirjet.`)) };

const canPush = 'serviceWorker' in navigator && 'PushManager' in window && !!window.CONFIG?.vapid;
const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a };
async function pushState() {
  if (!canPush || !store.info().email) { $('apush').hidden = true; $('apushinfo').hidden = true; return }
  $('apush').hidden = false; $('apushinfo').hidden = false;
  if (Notification.permission === 'denied') { $('apush').hidden = true; $('apushinfo').textContent = 'Brauser keelab teavitused. Luba see brauseri seadetest.'; return }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  $('apush').textContent = sub ? 'Keela meeldetuletused' : 'Luba meeldetuletused';
  $('apushinfo').textContent = sub ? 'Hommikul saadame teavituse, kui midagi on täna tegemata.' : 'Luba, et saaksid hommikuti teavituse tegemata ülesannetest.';
}
$('apush').onclick = () => once($('apush'), async () => {
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  if (existing) { await existing.unsubscribe(); await store.pushRemove(existing.endpoint); say('Meeldetuletused keelatud.') }
  else {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Luba teavitusteks ei antud.');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(window.CONFIG.vapid) });
    await store.pushSave(sub);
    say('Meeldetuletused lubatud.');
  }
  pushState();
});
store.watch(pushState);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then(pushState).catch(() => {});
}
