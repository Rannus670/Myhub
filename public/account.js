{
const $ = i => document.getElementById(i), d = $('da');
const say = (t, bad) => { $('amsg').textContent = t; $('amsg').className = bad ? 'bad' : 'soft' };
store.watch(() => {
  const i = store.info(); $('sync').textContent = i.text; $('sync').className = i.bad ? 'g bad' : 'g soft';
  $('aglogin').hidden = !i.cloud || i.session; $('aout').hidden = !i.email;
  $('awho').textContent = i.email ? i.email + (i.unsent ? `, saatmata muudatusi: ${i.unsent}` : '') : i.cloud ? 'Logi sisse, et samad andmed oleksid telefonis ja arvutis.' : 'Pilv on seadistamata. Andmed on ainult selles seadmes, tee aeg-ajalt varukoopia.';
});
const once = async (b, f) => { b.disabled = true; try { await f() } catch (e) { say(e.message || 'Midagi läks valesti.', true) } finally { b.disabled = false } };
const authErr = new URLSearchParams(location.hash.slice(1)).get('error_description');
if (authErr) { history.replaceState(null, '', location.pathname + location.search); d.showModal(); say(`Google'iga sisselogimine ei õnnestunud: ${authErr.replace(/\+/g, ' ')}`, true) }
$('aopen').onclick = () => { say(''); d.showModal() };
$('aclose').onclick = () => d.close();
$('aglogin').onclick = () => once($('aglogin'), async () => { say('Suunan Google\'i…'); await store.loginGoogle() });
$('aout').onclick = () => once($('aout'), async () => { await store.logout(); say('Välja logitud. Andmed on kontol alles, sellest seadmest eemaldatud.') });
$('aexp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([store.export()], { type: 'application/json' })); const t = new Date(); a.download = `toopult-${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000) };
$('aimp').onclick = () => $('afile').click();
$('afile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) once($('aimp'), async () => say(`Imporditud ${store.import(await f.text())} kirjet.`)) };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
