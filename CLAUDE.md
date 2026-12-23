# Minu tööpult

Isiklik tööpult: korduvad to-do'd, KPI-d, märkmed. Üks kasutaja, eestikeelne, telefon ees. Suhtle kasutajaga eesti keeles, lühidalt ja otse.

## Seis
Rakendus on valmis ja testitud kohalikult (`npm test`, päris Postgres PGlite'is). Päris Supabase'i ja Vercelisse pole veel midagi pandud.

## Järgmised sammud (selles järjekorras)
1. `npm install && npm test`. Kõik peab läbima.
2. Supabase: küsi kasutajalt, kas uus projekt või olemasolev, ja ütle hind enne loomist. Käivita `supabase/migrations/0001_items.sql`.
3. Sisselogimine käib Google'iga (`public/db.js`: `loginGoogle`, kutsub `signInWithOAuth({provider:'google'})`). Kasutaja teeb ise: Google Cloud Console'is OAuth kliendi loomine (Authorized redirect URI: `https://<projekt-ref>.supabase.co/auth/v1/callback`) ja selle Client ID + Secret panemine Supabase'i töölauale Authentication → Providers → Google. Seal ka Authentication → keela uute kasutajate registreerimine, nii et sisse pääseb ainult see, kelle oled ise Users alt kontole lisanud (sama e-post, mis Google'i kontol). Secret ei käi kunagi vestluse ega koodi kaudu.
4. Pane projekti URL ja publishable key faili `public/config.js`. Mitte kunagi secret/service_role võtit.
5. Käivita Supabase'i turvakontroll (advisors) ja paranda leiud.
6. Vercel: juurkaust on see kaust, seaded on `vercel.json`-is, ehitussammu pole. Küsi luba enne avalikku aadressi.
7. Kontrolli päris aadressil: logi sisse kahes seadmes, lisa ülesanne ühes, näe teises.
8. Võimalik edasiarendus, küsi enne: meeldetuletused (web push + Supabase'i ajastatud funktsioon; iPhone'is ainult avakuvale lisatud rakendusel).

## Ülesehitus
- Puhas HTML/CSS/JS, ehitussammu ega raamistikku pole. Hoia nii.
- `public/index.html` vorm ja stiilid, `app.js` vaated, `db.js` andmed ja sünkroonimine, `account.js` konto, `sw.js` võrguta töö.
- Kõik salvestused käivad läbi `write()` (app.js) → `store.doc(tee).set/update/delete` (db.js) → järjekord → `apply_ops` (SQL).
- `update` ühendab pesastatud objektid. Reegel on kahes kohas: `merge` (db.js) ja `jsonb_deep_merge` (SQL). Muuda mõlemat korraga.
- Tühistatud linnuke või tulemus on `null`, võtit ei eemaldata.
- Lisad uue faili `public/` alla? Lisa see ka `sw.js` FILES nimekirja ja tõsta CACHE versiooni.
- CSP lubab skripte ainult omaenda failidest: ei inline-skripte ega CDN-i.

## Andmed
- `todos`: title, freq (daily|weekly|monthly|quarterly|once), days [1–7, E=1], dom, date, since, done {kuupäev: tegemise kuupäev|null}, person (people.id|null), note (string, valikuline vaba tekst, kuvatakse nii tänase päeva kui "Kõik ülesanded" nimekirjas)
- `kpis`: name, unit, target, period (week|month|quarter), dir (up|down), results {"2026-12"|"2026-W52"|"2026-Q4": {v, t}}; t on selle perioodi eesmärk. prevYear (number|null) — eelmise aasta tulemus kokku, valikuline, käsitsi sisestatud.
- `notes`: title, body, pinned, created, updated, person (people.id|null) — kui täidetud, on tegu 1:1 märkmega ja märkme vaates näeb selle inimese to-do'sid, tags (string[], kuni 20) — vabalt sisestatud sildid, kuvatakse filtrina märkmete nimekirja kohal.
- `people`: name, created — meeskonnaliikmed, kellega saab siduda to-do'sid ja 1:1 märkmeid. Luuakse jooksvalt to-do või märkme vormist ("+ Uus inimene").

Kuu/kvartali ülesanne (`monthly`/`quarterly`) ilmub to-do nimekirja 7 päeva enne tähtaega ("Varsti"), kaob kui tehtud, ja tuleb uuesti tagasi alles järgmise perioodi tähtaja lähenedes. Loogika on `app.js`: `upcoming()`/`nextDueDate()`; see on eraldi `hit()`-st, et 30 päeva statistika (`rate()`) ei läheks untäpseks. "Kõik ülesanded" nimekirjas saab iga korduva ülesande linnukesega ära märkida ka ilma täpse tähtpäevata — `currentKey()` valib õige perioodi (tänane päev või järgmine tähtaeg).

KPI vaates on tulbad horisontaalselt kerivad (12 perioodi, mitte kokkusurutud 8), roosa joon on eesmärk ja katkendlik joon aasta keskmine (`yearStats()`). Käesoleva kalendriaasta sisestatud perioodide summa ja võrdlus `prevYear`-iga kuvatakse iga KPI big-numbri all.

Aasta-ruudustikku (väikesed ruudud) enam ei ole — kasutaja pidas seda segavaks.

## Kujundus
Valge taust, rohekad pastelltoonid (tume oliiv, kreemikas, salvei, teravärv) — vt `design/Taidetud_ruut.md` ja `:root` muutujad `public/index.html`-is. **Ei mingeid lavendleid, roosasid ega sinakaid toone.** Pilt: `design/Minu_toopult_prototyyp.png` (vana, lavendlipõhine kujundus — värvipalett on sellest edasi liikunud, vt kasutaja antud roheline palett).
