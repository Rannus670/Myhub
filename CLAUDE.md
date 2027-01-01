# Minu tööpult

Isiklik tööpult: korduvad to-do'd, KPI-d, märkmed. Üks kasutaja, eestikeelne, telefon ees. Suhtle kasutajaga eesti keeles, lühidalt ja otse.

## Seis
Rakendus on Supabase'is ja Google'i sisselogimisega kasutusel. Muudatused tee eraldi harus, enne `npm test`. Kui muudad `logic.js`-i, tuleb ka Supabase'i funktsioon `send-reminders` uuesti üles panna (küsi enne).

## Ülesehitus
- Puhas HTML/CSS/JS, ehitussammu ega raamistikku pole. Hoia nii.
- `public/index.html` vorm ja stiilid, `logic.js` kuupäevaloogika (puhtad funktsioonid), `app.js` vaated, `db.js` andmed ja sünkroonimine, `account.js` konto, `sw.js` võrguta töö.
- Kõik salvestused käivad läbi `write()` (app.js) → `store.doc(tee).set/update/delete` (db.js) → järjekord → `apply_ops` (SQL).
- `update` ühendab pesastatud objektid. Reegel on kahes kohas: `merge` (db.js) ja `jsonb_deep_merge` (SQL). Muuda mõlemat korraga.
- Tühistatud linnuke või tulemus on `null`, võtit ei eemaldata.
- Lisad uue faili `public/` alla? Lisa see ka `sw.js` FILES nimekirja ja tõsta CACHE versiooni.
- `public/logic.js` ja `supabase/functions/send-reminders/logic.js` peavad olema identsed (test kontrollib). Kopeeri pärast muutmist.
- CSP lubab skripte ainult omaenda failidest: ei inline-skripte ega CDN-i.

## Andmed
- `todos`: title, freq (none|once|daily|weekly|monthly|quarterly), days [1–7, E=1], dom, date (alguspäev, ainult once), deadline (kuupäev|null, ainult none/once; **puudub** vanadel ülesannetel, siis on date ühtlasi tähtaeg), since, done {korra kuupäev: tegemise kuupäev|null}, person (people.id|null), waiting (ootan temalt), note, star, tag (inbox|now|later|someday)
- `kpis`: name, unit, target, period (week|month|quarter), dir (up|down), results {"2026-12"|"2026-W52"|"2026-Q4": {v, t}}; t on selle perioodi eesmärk. prevYear (number|null) — eelmise aasta tulemus kokku, valikuline, käsitsi sisestatud.
- `notes`: title, body, pinned, created, updated, person (people.id|null) — kui täidetud, on tegu 1:1 märkmega ja märkme vaates näeb selle inimese to-do'sid, tags (string[], kuni 20) — vabalt sisestatud sildid, kuvatakse filtrina märkmete nimekirja kohal.
- `people`: name, created — meeskonnaliikmed, kellega saab siduda to-do'sid ja 1:1 märkmeid. Luuakse jooksvalt to-do või märkme vormist ("+ Uus inimene").

Nimekirjad: **Inbox** (otsustamata), **Täna** (alguspäev või tähtaeg käes, korduvad), **Tulemas**, **Igal ajal** (Kohe teha / Aega vajavad), **Someday**, **Ootan**, **Korduvad**, **Tehtud**, **Nädala ülevaade** (meenutus alates reedest). Inbox ja Someday ei tule kunagi "Täna" alla ega teavitusse; korduv ülesanne Someday's on peatatud.

Linnukese kuupäeva valib alati `openKey()`: tänane kord, täna juba tehtu, hilinenud kord, järgmine kord. Kuu/kvartali ülesanne ilmub 6 päeva enne tähtaega. Tegemata nädalaülesanne jääb järgmise korrani üles, välja arvatud rutiinid (iga päev või 5+ päeva nädalas).

Kustutatud inimese KPI-d kuvatakse üldises KPI vaates.

KPI vaates on tulbad horisontaalselt kerivad (12 perioodi, mitte kokkusurutud 8), pidevjoon on eesmärk ja katkendlik joon aasta keskmine (`yearStats()`). Käesoleva kalendriaasta sisestatud perioodide summa ja võrdlus `prevYear`-iga kuvatakse iga KPI big-numbri all.

Aasta-ruudustikku (väikesed ruudud) enam ei ole — kasutaja pidas seda segavaks.

## Kujundus
Eeskuju: Things 3 rahu (palju valget, õhukesed jooned, kiri kannab) ja Apple Notesi märkmed (ajagrupid, ümarad kaardid, puhas leht). Oma ikoonid ja värvid, mitte koopia. Arvutis külgriba, telefonis (kuni 860 px) alumine riba ja "+" nupp. Apple'i seadmes süsteemikiri, mujal Manrope.
Rohekad pastelltoonid (oliiv, kreemikas, salvei, teravärv), vt `:root` failis `public/index.html`. **Ei mingeid lavendleid, roosasid ega sinakaid toone.** Kuldne on tänane päev ja täht, punakas ainult hilinemine. `design/` all olevad failid on vanast kujundusest.
