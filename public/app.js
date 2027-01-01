{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const{pad,ds,pd,add,wd,mon,recurring,active,deadline,oneDone,isOpen,routine,openKey}=LOGIC,today=()=>ds(new Date());
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const D=['E','T','K','N','R','L','P'],DL=['Esmaspäev','Teisipäev','Kolmapäev','Neljapäev','Reede','Laupäev','Pühapäev'],M=['jaan','veebr','märts','apr','mai','juuni','juuli','aug','sept','okt','nov','dets'];
const fd=s=>{const d=pd(s);return d.getDate()+'. '+M[d.getMonth()]},nf=new Intl.NumberFormat('et-EE',{maximumFractionDigits:2}),num=s=>{s=String(s).replace(/[\s\u00a0\u202f]/g,'').replace(',','.').replace(/[€%]/g,'');return s!==''&&isFinite(s)?+s:null};
let db=null,S={todos:[],kpis:[],notes:[],people:[]},got={},day=today(),lastToday=today(),view='tana',whenId=null,sel={},off={},drafts={},edit={},cur=null,dirty=false,saving=false,timer=0,tt=0;
const person=id=>id?S.people.find(p=>p.id===id):null,todo=id=>S.todos.find(t=>t.id===id);
const ic=n=>`<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
// Uuesti joonistamine ei tohi fookust ära võtta
const html=(i,h)=>{const el=$(i),f=document.activeElement,id=el.contains(f)?f.id:'';el.innerHTML=h;if(id)$(id)?.focus({preventScroll:true})};

// ---- salvestamine
const oops=e=>toast(e?.code==='quota_exceeded'?'Ruum on täis. Kustuta midagi vana.':'Salvestamine ebaõnnestus. Proovi uuesti.');
const chain={};
const write=(p,op,data)=>{const run=()=>op==='delete'?db.doc(p).delete():db.doc(p)[op](data);const r=(chain[p]||Promise.resolve()).catch(()=>{}).then(run);chain[p]=r;return r.then(()=>true,e=>{oops(e);return false})};
function toast(t,undo){const el=$('toast'),b=el.querySelector('button');el.firstElementChild.textContent=t;b.hidden=!undo;b.onclick=()=>{el.hidden=true;undo()};el.hidden=false;clearTimeout(tt);tt=setTimeout(()=>el.hidden=true,7000)}
function del(col,x,label){const{id,...data}=x;write(col+'/'+id,'delete').then(ok=>ok&&toast(label+' kustutatud',()=>write(col+'/'+id,'set',data)))}

// ---- ülesanded (kuupäevaloogika: logic.js)
const items=s=>LOGIC.items(S.todos,s,today());
const sched=t=>t.freq==='daily'?'Iga päev':t.freq==='weekly'?((t.days||[]).join()==='1,2,3,4,5'?'Tööpäevadel':t.days?.length===1?'Igal '+DL[t.days[0]-1].toLowerCase()+'l':(t.days||[]).map(d=>D[d-1]).join(', ')):t.freq==='monthly'?(t.dom>30?'Iga kuu viimasel päeval':'Iga kuu '+t.dom+'. kuupäeval'):t.freq==='quarterly'?(t.dom>30?'Iga kvartali viimasel päeval':'Iga kvartal '+t.dom+'. kuupäeval'):'';
const rel=s=>{const n=today();return s===n?'täna':s===add(n,1)?'homme':s===add(n,-1)?'eile':fd(s)};
const LISTS={inbox:['Inbox','Kirjuta kõik siia. Otsusta hiljem.'],tulemas:['Tulemas','Lähemad seitse päeva ja kõik, mis edasi.'],igal:['Igal ajal','Kuupäevata tööd, mille võid ette võtta kohe, kui on aega.'],korduvad:['Korduvad','Need ilmuvad õigel päeval ise.'],someday:['Someday','Ei sega enne, kui ise siit välja tood.'],ootan:['Ootan','Pall on kellegi teise käes.'],tehtud:['Tehtud','Ühekordsed tööd, mis on kaelast ära.'],otsi:['Otsi','']};
const EMPTY={inbox:'Inbox on tühi. Pea ka, loodetavasti.',tulemas:'Ees on vaba maa.',igal:'Siin pole midagi. Kas tõesti?',korduvad:'Ühtegi korduvat ülesannet pole.',someday:'Ühtegi unistust ootel pole. Pane mõni kirja.',ootan:'Sa ei oota kelleltki midagi.',tehtud:'Esimene linnuke on veel ees.',otsi:''};
let pre='c';
// Üks rida kõigis nimekirjades. x: {t,k,done,late,soon}; o: {pre: id eesliide, noSched, noPerson}
function row(x,o={}){const t=x.t,p=!o.noPerson&&person(t.person),dl=deadline(t),now=today(),m=[];
 if(x.late&&recurring(t))m.push(`<span class="bad">Jäi tegemata ${rel(x.k)}</span>`);else if(x.soon)m.push(`<span class="warn">Tähtaeg ${rel(x.k)}</span>`);
 if(recurring(t)&&!o.noSched){m.push(esc(sched(t)));if(o.rate){const r=LOGIC.rate(t,now);if(r)m.push(`30 päeva jooksul ${r[0]}/${r[1]}`)}}
 if(t.freq==='once'&&!x.done&&t.date<now&&!(dl&&dl<now))m.push('Alates '+rel(t.date));
 if(t.freq==='once'&&!x.done&&t.date>now&&!o.noDate)m.push(rel(t.date));
 if(t.waiting&&!x.done)m.push(`<span class="warn">Ootan${p?': '+esc(p.name):''}</span>`);else if(p)m.push(esc(p.name));
 const flag=dl&&!x.done?`<span class="flag ${dl<now?'bad':dl===now?'warn':''}">${ic('flag')}${dl<now?'Tähtaeg oli ':''}${rel(dl)}</span>`:'';
 return`<li class="t${x.done?' done':''}"><label class="ck${t.tag==='someday'?' maybe':''}"><input type="checkbox" id="${o.pre||pre}-${esc(t.id)}-${x.k}" data-t="${esc(t.id)}" data-k="${x.k}" ${x.done?'checked':''} aria-label="${esc(t.title)}"></label><button class="tx" data-et="${esc(t.id)}"><b>${esc(t.title)}</b>${m.length||flag?`<small>${flag}${m.join(' · ')}</small>`:''}${t.note?`<small class="nt">${esc(t.note)}</small>`:''}</button>${recurring(t)||x.done?'':`<button class="ib" data-when="${esc(t.id)}" aria-label="Millal: ${esc(t.title)}">${ic('cal')}</button>`}<button class="ib star" data-star="${esc(t.id)}" aria-pressed="${!!t.star}" aria-label="${t.star?'Eemalda täht':'Tõsta ettepoole'}: ${esc(t.title)}">${ic('star')}</button></li>`}
const openRow=(t,o)=>{const k=openKey(t,today());return row({t,...k},o)};
const byStar=(a,b)=>(b.star?1:0)-(a.star?1:0);
const inbox=()=>S.todos.filter(t=>t.tag==='inbox'&&isOpen(t)),waits=()=>S.todos.filter(t=>t.waiting&&isOpen(t)&&t.tag!=='someday'),somedays=()=>S.todos.filter(t=>t.tag==='someday'&&isOpen(t));
const RV='tp-review';let reviewed='';try{reviewed=localStorage.getItem(RV)||''}catch{}
const reviewDue=()=>wd(today())>=5&&reviewed<add(mon(today()),4);
const sec=(h,l)=>l?`${h?`<h3 class="sh">${h}</h3>`:''}<ul class="list">${l}</ul>`:'';

function drawDay(){
 const now=today(),it=items(day).sort((x,y)=>(y.late?1:0)-(x.late?1:0)||byStar(x.t,y.t)),open=it.filter(x=>!x.done),dn=it.filter(x=>x.done),n=dn.length,it7=mon(day);
 $('dname').textContent=day===now?'Täna':DL[wd(day)-1];$('dsub').textContent=day===now?DL[wd(day)-1]+', '+fd(day):fd(day);$('tod').hidden=day===now;
 $('fig').textContent=it.length?n+'/'+it.length:'0';$('figl').textContent=!it.length?'ülesannet':n===it.length?'Kõik tehtud. Võid uhkelt lahkuda.':'tehtud';
 html('week',D.map((x,i)=>{const s=add(it7,i),a=items(s),k=a.filter(y=>y.done).length;return`<button id="w-${i}" data-d="${s}" aria-pressed="${s===day}" ${s===now?'class="now"':''} aria-label="${DL[i]}, ${fd(s)}, ${k}/${a.length} tehtud"><small>${x}</small><span>${pd(s).getDate()}</span><i><b style="width:${a.length?k/a.length*100:0}%"></b></i></button>`}).join(''));
 html('todos',open.map(x=>row(x)).join('')+(dn.length?`<li class="sh">Tehtud</li>`+dn.map(x=>row(x)).join(''):'')||(S.todos.length?'<li class="soft pad">Sel päeval pole midagi kavas.</li>':''));
 $('tempty').hidden=!!S.todos.length;
 const ib=inbox().length;$('nudge').innerHTML=day!==now?'':(ib?`<a href="#inbox">${ic('inbox')}<span>Inboxis ootab ${ib} ${ib===1?'mõte':'mõtet'} otsust</span>${ic('go')}</a>`:'')+(reviewDue()?`<a href="#ulevaade">${ic('review')}<span>Aeg nädala ülevaateks, umbes 10 minutit</span>${ic('go')}</a>`:'');
 const w=waiting();$('wait').hidden=!w.length||day!==now;html('waitl',w.map(kpiRow).join(''));
 drawMenu();drawList();if(view==='ulevaade')drawReview();
}
const kpiRow=([k,p])=>`<li class="t"><div class="tx"><b>${esc(k.name)}</b><small>${plabel(p,1)}${person(k.person)?' · '+esc(person(k.person).name):''}</small></div><button class="pill" data-fill="${esc(k.id)}" data-p="${p}">Täida</button></li>`;

function drawMenu(){
 const now=today(),c={inbox:inbox().length,tana:items(now).filter(x=>!x.done&&!x.soon).length,ootan:waits().length},bad=LOGIC.overdue(S.todos,now).length;
 for(const a of document.querySelectorAll('[data-c]')){const n=c[a.dataset.c];a.textContent=n||'';a.classList.toggle('late',a.dataset.c==='tana'&&bad>0)}
}
function drawList(){
 const L=LISTS[view];if(!L)return;const now=today();let h='';pre='l';
 $('lname').textContent=L[0];$('lsub').textContent=L[1];$('lsub').hidden=!L[1];$('lic').innerHTML=`<use href="#i-${view}"/>`;$('lq').hidden=view!=='otsi';
 if(view==='inbox')h=sec('',inbox().sort(byStar).map(t=>openRow(t)).join(''));
 else if(view==='someday'){const l=somedays().sort(byStar);h=sec('',l.filter(t=>!recurring(t)).map(t=>openRow(t)).join(''))+sec('Peatatud korduvad',l.filter(recurring).map(t=>openRow(t)).join(''))}
 else if(view==='igal'){const l=LOGIC.anytime(S.todos,now).sort(byStar),f=g=>l.filter(t=>(t.tag==='later'?'later':'now')===g).map(t=>openRow(t)).join('');h=sec('Kohe teha',f('now'))+sec('Aega vajavad',f('later'))}
 else if(view==='korduvad'){const l=S.todos.filter(t=>recurring(t)&&t.tag!=='someday').sort(byStar),f=(...q)=>l.filter(t=>q.includes(t.freq)).map(t=>openRow(t,{rate:1})).join('');h=sec('Iga päev ja nädal',f('daily','weekly'))+sec('Iga kuu ja kvartal',f('monthly','quarterly'))}
 else if(view==='ootan'){const g=new Map();for(const t of waits()){const k=person(t.person)?.name||'Inimene määramata';g.set(k,(g.get(k)||'')+openRow(t,{noPerson:1}))}h=[...g].map(([k,v])=>sec(esc(k),v)).join('')}
 else if(view==='tehtud'){const g=new Map();for(const[v,t]of S.todos.filter(t=>!recurring(t)&&oneDone(t)).map(t=>[oneDone(t)[1],t]).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,200))g.set(v,(g.get(v)||'')+openRow(t));h=[...g].map(([k,v])=>sec(rel(k).replace(/^./,c=>c.toUpperCase())+(k.slice(0,4)!==now.slice(0,4)?' '+k.slice(0,4):''),v)).join('')}
 else if(view==='tulemas'){const u=LOGIC.upcoming(S.todos,now),r=x=>row({...x,done:false},{noDate:x.s<=add(now,7)});
  for(let i=1;i<8;i++){const s=add(now,i),l=u.filter(x=>x.s===s);h+=`<div class="dayh${l.length?'':' none'}"><b>${pd(s).getDate()}</b><span>${i===1?'Homme':DL[wd(s)-1]}</span></div>${l.length?`<ul class="list">${l.map(r).join('')}</ul>`:''}`}
  const g=new Map();for(const x of u.filter(x=>x.s>add(now,7))){const k=x.s.slice(0,7);g.set(k,(g.get(k)||'')+`<li class="dt">${fd(x.s)}</li>`+r(x))}h+=[...g].map(([k,v])=>sec(plabel(k,1).replace(/^./,c=>c.toUpperCase()),v)).join('')}
 else if(view==='otsi'){const q=$('lq').value.trim().toLowerCase(),has=x=>(x||'').toLowerCase().includes(q);
  if(q)h=sec('Ülesanded',S.todos.filter(t=>has(t.title)||has(t.note)||has(person(t.person)?.name)).sort((a,b)=>(isOpen(b)?1:0)-(isOpen(a)?1:0)).slice(0,60).map(t=>openRow(t)).join(''))+sec('Märkmed',sorted().filter(n=>has(n.title)||has(n.body)).slice(0,30).map(n=>`<li class="t"><button class="tx" data-opennote="${esc(n.id)}"><b>${esc(n.title||'Pealkirjata')}</b><small class="nt">${esc((n.body||'').slice(0,140))}</small></button></li>`).join(''))||'<p class="soft pad">Ei leidnud midagi.</p>'}
 pre='c';html('lbody',h||`<p class="soft pad">${EMPTY[view]}</p>`);
}
function drawReview(){
 const now=today(),f=l=>l.map(t=>openRow(t,{pre:'r'})).join(''),od=LOGIC.overdue(S.todos,now),up=LOGIC.upcoming(S.todos,now).filter(x=>x.s<=add(now,7)),kw=waiting(true);
 const blk=(n,h,hint,l,none)=>`<section class="rv"><h3><i>${n}</i>${h}</h3><p class="soft">${l?hint:none}</p>${l?`<ul class="list">${l}</ul>`:''}</section>`;
 html('rbody',blk(1,'Tühjenda Inbox','Vajuta kalendrile ja otsusta: millal või kas üldse.',f(inbox()),'Inbox on tühi.')
 +blk(2,'Hilinenud','Tee, lükka edasi või kustuta ausalt ära.',od.map(x=>row(x,{pre:'r'})).join(''),'Midagi pole hiljaks jäänud.')
 +blk(3,'Ootan teistelt','Keda tasub tagant utsitada?',f(waits()),'Sa ei oota kelleltki midagi.')
 +blk(4,'KPI-d','Need numbrid on puudu.',kw.map(kpiRow).join(''),'Kõik numbrid on sees.')
 +blk(5,'Järgmine nädal','Kas see mahub päriselt ära?',up.map(x=>row({...x,done:false},{pre:'r'})).join(''),'Järgmine nädal on vaba.')
 +blk(6,'Someday','Kas mõni on küps?',f(somedays().filter(t=>!recurring(t))),'Nimekiri on tühi.'));
 $('rdone').textContent=reviewed===now?'Ülevaade on tänaseks tehtud':'Ülevaade tehtud';$('rdone').disabled=reviewed===now;
}
// Millal? Kiire ümbertõstmine ilma vormita
const orig=t=>({freq:t.freq,date:t.date??null,deadline:deadline(t),tag:t.tag||'now'});
function setWhen(t,w){const tag=active(t)?t.tag||'now':'now';
 const d=w==='someday'?{freq:'none',date:null,deadline:null,tag:'someday'}:w==='any'?{freq:'none',date:null,deadline:t.deadline??null,tag}:{freq:'once',date:w,tag,...(t.freq==='once'&&t.deadline===undefined?{}:{deadline:t.deadline??null})};
 const o=orig(t);write('todos/'+t.id,'update',d).then(ok=>ok&&toast(w==='someday'?'Someday nimekirjas':w==='any'?'Igal ajal nimekirjas':'Kavas '+rel(w),()=>write('todos/'+t.id,'update',o)))}
function openWhen(id){const t=todo(id);if(!t)return;whenId=id;const now=today(),nm=add(mon(now),7);$('wt').textContent=t.title;
 $('wopt').innerHTML=[[now,'tana','Täna',''],[add(now,1),'tulemas','Homme',D[wd(add(now,1))-1]],[nm,'tulemas','Järgmine esmaspäev',fd(nm)],['any','igal','Igal ajal',''],['someday','someday','Someday','']].map(([v,i,l,r])=>`<button data-w="${v}">${ic(i)}<span>${l}</span><small>${r}</small></button>`).join('');
 $('wdate').value=t.freq==='once'?t.date:'';$('dw').showModal()}
$('wopt').onclick=e=>{const b=e.target.closest('[data-w]'),t=todo(whenId);if(!b||!t)return;$('dw').close();setWhen(t,b.dataset.w)};
$('wset').onclick=()=>{const v=$('wdate').value,t=todo(whenId);if(!v||!t)return;$('dw').close();setWhen(t,v)};
$('dw').querySelector('[data-close]').onclick=()=>$('dw').close();
// Kiirlisamine: üks rida, Enter, järgmine
function openQuick(){$('qin').value='';$('qn').textContent='Läheb Inboxi. Enter lisab ja laseb kohe järgmise kirjutada.';$('dq').showModal();$('qin').focus()}
let qc=0;
$('fq').onsubmit=e=>{e.preventDefault();const title=$('qin').value.trim();if(!title)return;const now=today(),q=document.querySelector('[name=qw]:checked').value,d={title,freq:q==='now'||q==='tom'?'once':'none',date:q==='now'?now:q==='tom'?add(now,1):null,tag:q==='someday'?'someday':q==='inbox'?'inbox':'now'};
 write('todos/'+uid(),'set',{...d,deadline:null,days:[],dom:null,since:now,done:{},person:null,note:'',waiting:false,created:Date.now()}).then(ok=>{if(ok){$('qn').textContent=`Lisatud: ${title}`}});$('qin').value='';$('qin').focus()};
$('qmore').onclick=()=>{const title=$('qin').value.trim(),q=document.querySelector('[name=qw]:checked').value,now=today();$('dq').close();openTodo({title,freq:q==='now'||q==='tom'?'once':'none',date:q==='tom'?add(now,1):now,tag:q==='someday'||q==='inbox'?q:'now',deadline:null})};
$('dq').querySelector('[data-close]').onclick=()=>$('dq').close();
$('dq').addEventListener('close',()=>{$('qw0').checked=true});
$('rdone').onclick=()=>{reviewed=today();try{localStorage.setItem(RV,reviewed)}catch{}drawDay();toast('Nädal on kontrolli all. Hästi tehtud.')};
$('lq').oninput=drawList;
addEventListener('keydown',e=>{if(e.key!=='n'||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]')||e.target.closest?.('input,textarea,select'))return;e.preventDefault();openQuick()});

// ---- KPI
const pkey=(per,s)=>{const d=pd(s);if(per==='month')return s.slice(0,7);if(per==='quarter')return d.getFullYear()+'-Q'+(Math.floor(d.getMonth()/3)+1);const th=pd(add(mon(s),3)),y=th.getFullYear(),n=1+Math.round((pd(mon(s))-pd(mon(y+'-01-04')))/6048e5);return y+'-W'+pad(n)};
const pstart=(per,s)=>{const d=pd(s);return per==='week'?mon(s):per==='month'?s.slice(0,8)+'01':ds(new Date(d.getFullYear(),Math.floor(d.getMonth()/3)*3,1))};
const back=(per,n)=>{let s=pstart(per,today());if(per==='week')return add(s,-7*n);const d=pd(s);return ds(new Date(d.getFullYear(),d.getMonth()-n*(per==='month'?1:3),1))};
const plabel=(p,long)=>{const[y,r]=p.split('-');if(r[0]==='W')return long?`${+r.slice(1)}. nädal ${y}`:'N'+(+r.slice(1));if(r[0]==='Q')return long?`${r[1]}. kvartal ${y}`:`${r[1]}.kv`;return long?`${['jaanuar','veebruar','märts','aprill','mai','juuni','juuli','august','september','oktoober','november','detsember'][r-1]} ${y}`:M[r-1]};
const res=(k,p)=>k.results?.[p]?.v??null,tgt=(k,p)=>p<pkey(k.period,today())?(k.results?.[p]?.t??k.target):k.target,met=(k,v,t)=>k.dir==='down'?v<=t:v>=t;
// Kustutatud inimese KPI-d ei kao ära, vaid tulevad üldisesse vaatesse
const gk=()=>S.kpis.filter(k=>!person(k.person));
function waiting(all){const out=[];for(const k of all?S.kpis:gk()){const p=pkey(k.period,back(k.period,1)),c=pkey(k.period,today());if(res(k,p)==null&&pkey(k.period,k.created)<=p)out.push([k,p]);if(res(k,c)==null&&pkey(k.period,add(today(),2))!==c)out.push([k,c])}return out}
const PN=12;
function yearStats(k){const y=pd(today()).getFullYear();let sum=0,n=0;for(const[p,r]of Object.entries(k.results||{})){if(+p.slice(0,4)!==y||r?.v==null)continue;sum+=r.v;n++}return{sum,n,avg:n?sum/n:null}}
const KMAX=5;
function drawKpi(){
 const kl=gk();
 $('kempty').hidden=!!kl.length;$('khelp').hidden=!kl.length;
 document.querySelector('[data-new="kpi"]').hidden=kl.length>=KMAX;
 $('kcap').hidden=kl.length<KMAX;
 $('kl').innerHTML=kl.map(k=>{const o=off[k.id]||0,ps=[...Array(PN)].map((_,i)=>pkey(k.period,back(k.period,PN-1-i+o))),c=pkey(k.period,today());let p=sel[k.id];if(!p)p=c;
  const v=res(k,p),t=tgt(k,p),ok=v!=null&&met(k,v,t),mx=Math.max(1e-9,...ps.flatMap(x=>[res(k,x)??0,tgt(k,x)]))*1.08,u=k.unit?' '+esc(k.unit):'',id=esc(k.id);
  const st=v==null?'Tulemus täitmata':ok?'Eesmärk täidetud':k.dir==='down'?`${nf.format(v-t)}${u} üle eesmärgi`:t>0?`${Math.floor(v/t*100)}% eesmärgist`:'Eesmärk täitmata';
  const ys=yearStats(k),yr=pd(today()).getFullYear(),delta=k.prevYear?Math.round((ys.sum-k.prevYear)/k.prevYear*100):null;
  const yline=ys.n?`Aasta ${yr} kokku: ${nf.format(ys.sum)}${u}${k.prevYear?`, ${delta>0?'+':''}${delta}% vs eelmine aasta (${nf.format(k.prevYear)}${u})`:''}`:'';
  return`<article class="k"><div class="row"><h3 class="g">${esc(k.name)}</h3><button class="bare" data-ek="${id}" aria-label="Muuda: ${esc(k.name)}">Muuda</button></div>
  <p class="big">${v==null?'–':ok?`<mark>${nf.format(v)}${u}</mark>`:nf.format(v)+u}</p><p class="soft">${plabel(p,1).replace(/^./,c=>c.toUpperCase())}. ${st}. Eesmärk ${k.dir==='down'?'kuni':'vähemalt'} ${nf.format(t)}${u}.</p>
  ${yline?`<p class="soft">${yline}</p>`:''}
  <div class="bars">${ps.map(x=>{const a=res(k,x),b=tgt(k,x);return`<button data-bar="${id}" data-p="${x}" aria-pressed="${x===p}" aria-label="${plabel(x,1)}: ${a==null?'täitmata':nf.format(a)+u}"><i class="${a!=null&&met(k,a,b)?'ok':''}"><b style="height:${Math.max(0,(a??0)/mx*100)}%"></b><u style="bottom:${Math.max(0,b/mx*100)}%"></u>${ys.avg!=null?`<u class="avg" style="bottom:${Math.max(0,ys.avg/mx*100)}%"></u>`:''}</i>${plabel(x)}</button>`}).join('')}</div>
  <p class="soft" id="l-${id}">— eesmärk${ys.avg!=null?', ···· aasta keskmine':''}</p>
  <form data-k="${id}" data-p="${p}"><label><span class="soft" style="white-space:nowrap">Tulemus: ${plabel(p,1)}</span><input id="r-${id}" inputmode="decimal" autocomplete="off" placeholder="${v==null?'Sisesta number':''}" value="${esc(drafts[k.id+p]??(v==null?'':String(v).replace('.',',')))}"></label><button class="main">Salvesta</button><button type="button" class="bare" data-off="${id}" data-n="${PN}" aria-label="Varasemad perioodid">←</button><button type="button" class="bare" data-off="${id}" data-n="${-PN}" aria-label="Hilisemad perioodid" ${o?'':'disabled style="opacity:.35"'}>→</button></form></article>`}).join('');
 for(const b of $('kl').querySelectorAll('[aria-pressed=true]'))b.scrollIntoView({inline:'end',block:'nearest'});
}
function drawKpiSafe(){const a=document.activeElement;if(a?.matches?.('#kl input'))return;drawKpi()}

// ---- märkmed
const ONE_ON_ONE=`Mis on hästi läinud?\n\n\nMillega on abi vaja?\n\n\nJärgmised sammud\n\n`;
const sorted=()=>[...S.notes].sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0)||(b.updated||0)-(a.updated||0));
const when=ms=>{const d=new Date(ms),s=ds(d);return s===today()?pad(d.getHours())+':'+pad(d.getMinutes()):fd(s)+(d.getFullYear()!==new Date().getFullYear()?' '+d.getFullYear():'')};
const ngroup=n=>{if(n.pinned)return'Kinnitatud';const s=ds(new Date(n.updated||0)),now=today();return s>=now?'Täna':s===add(now,-1)?'Eile':s>=add(now,-7)?'Eelmised 7 päeva':s>=add(now,-30)?'Eelmised 30 päeva':s.slice(0,4)===now.slice(0,4)?plabel(s.slice(0,7),1).split(' ')[0].replace(/^./,c=>c.toUpperCase()):s.slice(0,4)};
const parseTags=s=>[...new Set(s.split(',').map(x=>x.trim()).filter(Boolean))].slice(0,20).map(x=>x.slice(0,40));
let activeTag=null;
function drawNotes(){
 const q=$('q').value.trim().toLowerCase();
 let l=sorted().filter(n=>!q||(n.title+' '+n.body).toLowerCase().includes(q));
 if(activeTag)l=l.filter(n=>(n.tags||[]).includes(activeTag));
 const allTags=[...new Set(S.notes.flatMap(n=>n.tags||[]))].sort((a,b)=>a.localeCompare(b,'et'));
 $('ntagbar').hidden=!allTags.length;
 $('ntagbar').innerHTML=allTags.map(t=>`<button data-tag="${esc(t)}" aria-pressed="${t===activeTag}">${esc(t)}</button>`).join('');
 let pg='';
 html('nl',l.map(n=>{const g=ngroup(n),h=g===pg?'':`<li class="nh">${g}</li>`;pg=g;return h+`<li><button id="n-${esc(n.id)}" data-n="${esc(n.id)}" ${cur===n.id?'aria-current="true"':''}><b>${esc(n.title||n.body?.split('\n')[0]||'Pealkirjata')}</b><span><em>${when(n.updated)}</em> ${esc((n.body||'').replace(/\s+/g,' ').slice(0,80))||'Tekstita'}</span>${person(n.person)||(n.tags||[]).length?`<span class="ntg">${person(n.person)?'1:1 '+esc(person(n.person).name)+' ':''}${(n.tags||[]).map(t=>'#'+esc(t)).join(' ')}</span>`:''}</button></li>`}).join(''));
 $('ncount').textContent=S.notes.length?S.notes.length+(S.notes.length===1?' märge':' märget'):'';
 $('ndate').textContent=(x=>x?fd(ds(new Date(x)))+' '+new Date(x).getFullYear()+', '+pad(new Date(x).getHours())+':'+pad(new Date(x).getMinutes()):'')(S.notes.find(x=>x.id===cur)?.updated);
 $('nempty').textContent=l.length?'':q||activeTag?'Selle otsinguga ei leidnud midagi.':'Siin on veel tühi. Esimene mõte on kõige raskem, edasi läheb käest ära.';
 const n=S.notes.find(x=>x.id===cur);
 for(const i of['npin','ncopy','ndel'])$(i).hidden=!n;$('npin').setAttribute('aria-pressed',!!n?.pinned);$('npin').setAttribute('aria-label',n?.pinned?'Vabasta':'Kinnita');
 if(n&&!dirty&&!saving&&document.activeElement!==$('nt')&&document.activeElement!==$('nx')&&document.activeElement!==$('ntags')){if($('nt').value!==n.title)$('nt').value=n.title;if($('nx').value!==n.body)$('nx').value=n.body;$('ntags').value=(n.tags||[]).join(', ')}
 if(cur&&!n&&!dirty&&!saving&&got.notes)return openNote(null);
 if(cur)personSelectUI(n?.person)
 notePanel(n?.person)
}
function personSelectUI(sel){if(document.activeElement===$('nperson'))return;$('nperson').innerHTML='<option value="">Pole</option>'+personOptions(sel);$('nperson').value=sel||''}
function notePanel(pid){const p=pid&&person(pid);$('npanel').hidden=!p;if(!p)return;const ts=S.todos.filter(t=>t.person===pid&&isOpen(t)).sort(byStar);
 html('npanel',`<h3>${esc(p.name)} ülesanded</h3>`+(ts.length?'<ul class="list">'+ts.map(t=>openRow(t,{pre:'np',noPerson:1})).join('')+'</ul>':'<p class="soft">Selle inimesega pole veel ühtegi avatud ülesannet seotud.</p>'))}
function saveNotePerson(pid){const n=S.notes.find(x=>x.id===cur);const d={person:pid||null};write('notes/'+cur,n?'update':'set',n?d:{title:$('nt').value,body:$('nx').value,tags:parseTags($('ntags').value),pinned:false,created:Date.now(),updated:Date.now(),...d}).then(()=>notePanel(pid))}
let tsel=null;
function drawTiimSafe(){if(document.activeElement?.matches?.('#tkpis input'))return;drawTiim()}
function drawTiim(){
 $('tl').innerHTML=S.people.map(p=>`<li><button data-tsel="${esc(p.id)}" aria-current="${p.id===tsel}">${esc(p.name)}</button></li>`).join('');
 $('tnone').hidden=!!S.people.length;
 const p=S.people.find(x=>x.id===tsel);
 if(!tsel||!p){$('tiim').classList.remove('open');$('tname').textContent='';$('tpick').hidden=false;$('tdetail').hidden=true;$('tdel').hidden=true;return}
 $('tpick').hidden=true;$('tdetail').hidden=false;$('tdel').hidden=false;
 $('tname').textContent=p.name;
 const todos=S.todos.filter(t=>t.person===tsel&&isOpen(t)).sort((a,b)=>byStar(a,b)||openKey(a,today()).k.localeCompare(openKey(b,today()).k)),f=w=>todos.filter(t=>!!t.waiting===w).map(t=>openRow(t,{pre:'ct',noPerson:1})).join('');
 $('ttodosempty').hidden=!!todos.length;
 html('ttodos',(f(true)?`<li class="sh">Ootan temalt</li>${f(true)}${f(false)?'<li class="sh">Muud</li>':''}`:'')+f(false));
 const notes=S.notes.filter(n=>n.person===tsel).sort((a,b)=>(b.updated||0)-(a.updated||0));
 $('tnotesempty').hidden=!!notes.length;
 $('tnotes').innerHTML=notes.map(n=>`<li class="t"><button class="tx" data-opennote="${esc(n.id)}"><b>${esc(n.title||'Pealkirjata')}</b><small class="nt">${esc((n.body||'').slice(0,140))}</small></button></li>`).join('');
 const kpis=S.kpis.filter(k=>k.person===tsel);
 $('tkpisempty').hidden=!!kpis.length;
 $('tkpis').innerHTML=kpis.map(k=>{const c=pkey(k.period,today()),v=res(k,c),t=tgt(k,c),u=k.unit?' '+esc(k.unit):'',dk=k.id+c,val=drafts[dk]??(v==null?'':String(v).replace('.',','));
  return`<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="g"><b>${esc(k.name)}</b><div class="soft">${esc(plabel(c,1))}: ${v==null?'—':nf.format(v)}${u} (eesmärk ${nf.format(t)}${u})</div></div><form data-k="${esc(k.id)}" data-p="${c}" class="row" style="gap:6px"><input inputmode="decimal" placeholder="Number" style="width:90px" value="${esc(val)}"><button class="bare">Salvesta</button></form><button class="bare" data-ek="${esc(k.id)}">Muuda</button></div>`}).join('');
}
$('nperson').onchange=()=>{const pid=$('nperson').value;if(!cur){cur=uid();got.fresh=cur}if(pid&&!$('nx').value.trim())$('nx').value=ONE_ON_ONE;saveNotePerson(pid)};
function openNote(id,stay){if(dirty)saveNote();cur=id;dirty=false;const n=S.notes.find(x=>x.id===id);$('nt').value=n?.title||'';$('nx').value=n?.body||'';$('ntags').value=(n?.tags||[]).join(', ');$('nst').textContent=n?'Salvestatud':'';if(!stay)$('markmed').classList.toggle('open',!!id);drawNotes()}
async function saveNote(){clearTimeout(timer);if(!dirty||!db)return;if(saving){timer=setTimeout(saveNote,300);return}
 const id=cur,title=$('nt').value,body=$('nx').value,tags=parseTags($('ntags').value);dirty=false;
 if(new Blob([body]).size>240000){dirty=true;$('nst').textContent='Märge on liiga pikk, jaga see kaheks';return}
 saving=true;$('nst').textContent='Salvestan…';const n=S.notes.find(x=>x.id===id),d={title,body,tags,updated:Date.now()};
 const ok=await write('notes/'+id,n?'update':'set',n?d:{...d,created:Date.now(),pinned:false});saving=false;
 if(cur===id){if(!ok){dirty=true;$('nst').textContent='Salvestamata'}else if(!dirty)$('nst').textContent='Salvestatud'}}
function typed(){if(!cur){cur=uid();$('markmed').classList.add('open')}dirty=true;$('nst').textContent='Salvestan…';clearTimeout(timer);timer=setTimeout(saveNote,800)}
$('nt').oninput=$('nx').oninput=$('ntags').oninput=typed;$('q').oninput=drawNotes;
$('ntagbar').onclick=e=>{const b=e.target.closest('[data-tag]');if(!b)return;activeTag=activeTag===b.dataset.tag?null:b.dataset.tag;drawNotes()};
$('nnew').onclick=()=>{openNote(null);cur=uid();got.fresh=cur;$('markmed').classList.add('open');personSelectUI('');$('nt').focus()};
$('back').onclick=()=>openNote(null);
$('nl').onclick=e=>{const b=e.target.closest('[data-n]');if(b)openNote(b.dataset.n)};
$('npin').onclick=()=>{const n=S.notes.find(x=>x.id===cur);if(n)write('notes/'+cur,'update',{pinned:!n.pinned})};
$('ncopy').onclick=()=>navigator.clipboard.writeText([$('nt').value,$('nx').value].filter(Boolean).join('\n\n')).then(()=>toast('Kopeeritud'),()=>toast('Kopeerimine ei õnnestunud'));
$('ndel').onclick=()=>{const n=S.notes.find(x=>x.id===cur);if(!n)return;const c={...n,title:$('nt').value,body:$('nx').value};clearTimeout(timer);dirty=false;openNote(null);del('notes',c,'Märge')};
addEventListener('visibilitychange',()=>{if(document.hidden)saveNote();else tickDay()});addEventListener('pagehide',saveNote);

// ---- vormid
$('fdays').insertAdjacentHTML('beforeend',D.map((x,i)=>`<label>${x}<input type="checkbox" id="fd${i+1}" value="${i+1}" aria-label="${DL[i]}"></label>`).join(''));
const freqUI=()=>{const f=$('ffreq').value,one=f==='none'||f==='once',sd=$('ftag').value==='someday';$('fdays').hidden=f!=='weekly';$('ldom').hidden=f!=='monthly'&&f!=='quarterly';$('ldate').hidden=f!=='once'||sd;$('ldl').hidden=!one||sd;$('fsd').hidden=!sd;$('fsd').textContent=one?'Someday ülesandel kuupäeva ei ole.':'Korduv ülesanne on peatatud, kuni ta siit välja tood.'};$('ffreq').onchange=$('ftag').onchange=freqUI;
function personOptions(sel){return S.people.map(p=>`<option value="${esc(p.id)}" ${p.id===sel?'selected':''}>${esc(p.name)}</option>`).join('')}
function personUI(sel){$('fperson').innerHTML='<option value="">Pole</option>'+personOptions(sel)+`<option value="_new">+ Uus inimene</option>`;$('fperson').value=sel||'';$('lpersonnew').hidden=true;$('fpersonnew').value=''}
$('fperson').onchange=()=>{$('lpersonnew').hidden=$('fperson').value!=='_new'};
function openTodo(t={},id=null){edit={kind:'todo',id};$('dth').textContent=id?'Ülesanne':'Uus ülesanne';$('ftitle').value=t.title||'';$('ffreq').value=t.freq||'none';for(let i=1;i<8;i++)$('fd'+i).checked=(t.days?.length?t.days:[wd(day)]).includes(i);$('fdom').value=t.dom||pd(day).getDate();$('fdate').value=t.date||day;$('fdl').value=(id&&deadline(t))||'';personUI(t.person||'');$('fwait').checked=!!t.waiting;$('fnote').value=t.note||'';$('ftag').value=t.tag||'now';$('fterr').hidden=true;$('dt').querySelector('[data-del]').hidden=!id;freqUI();$('dt').showModal()}
let kpiPersonCtx=null;
function openKpi(k={},id=null,forcePerson){edit={kind:'kpi',id};kpiPersonCtx=id?(k.person||null):(forcePerson||null);$('dkh').textContent=id?'Muuda KPI-d':'Uus KPI';$('kname').value=k.name||'';$('ktarget').value=k.target==null?'':String(k.target).replace('.',',');$('kunit').value=k.unit||'';$('kper').value=k.period||'month';$('kper').disabled=!!id&&Object.values(k.results||{}).some(r=>r?.v!=null);$('kdir').value=k.dir||'up';$('kprev').value=k.prevYear==null?'':String(k.prevYear).replace('.',',');$('fkerr').hidden=true;$('knote').hidden=!id;$('dk').querySelector('[data-del]').hidden=!id;$('dk').showModal()}
const err=(i,t)=>{$(i).textContent=t;$(i).hidden=false};
$('ft').onsubmit=async e=>{e.preventDefault();let f=$('ffreq').value,tag=$('ftag').value,date=$('fdate').value,dl=$('fdl').value||null;const days=[1,2,3,4,5,6,7].filter(i=>$('fd'+i).checked),title=$('ftitle').value.trim(),dom=Math.round(+$('fdom').value),newName=$('fpersonnew').value.trim(),one=f==='none'||f==='once',mo=f==='monthly'||f==='quarterly';
 if(!title)return err('fterr','Kirjuta, mida teha.');if(f==='weekly'&&!days.length)return err('fterr','Vali vähemalt üks päev.');if(mo&&!(dom>=1&&dom<=31))return err('fterr','Kuupäev peab olema 1 kuni 31.');
 if(one&&tag==='someday'){f='none';dl=null}if(!one)dl=null;if(f==='once'&&!date)return err('fterr','Vali kuupäev.');if($('fperson').value==='_new'&&!newName)return err('fterr','Kirjuta uue inimese nimi.');
 const o=todo(edit.id),legacy=o&&o.freq==='once'&&o.deadline===undefined&&f==='once'&&dl===o.date; // vana ülesanne: kuupäev = tähtaeg
 if(f==='once'&&dl&&dl<date&&!legacy)return err('fterr','Tähtaeg on enne alguspäeva.');
 if(tag==='inbox'&&(f!=='none'||dl))tag='now'; // kuupäevaga ülesanne on juba otsustatud
 let person=$('fperson').value;if(person==='_new'){person=uid();await write('people/'+person,'set',{name:newName,created:Date.now()})}
 const d={title,freq:f,days:f==='weekly'?days:[],dom:mo?dom:null,date:f==='once'?date:null,...(legacy?{}:{deadline:dl}),person:person||null,waiting:$('fwait').checked,note:$('fnote').value.trim(),tag};
 const same=o&&o.freq===d.freq&&(o.days||[]).join()===d.days.join()&&(o.dom??null)===d.dom;d.since=same?o.since:today();$('dt').close();
 if(edit.id)write('todos/'+edit.id,'update',d);else write('todos/'+uid(),'set',{...d,done:{},created:Date.now()})};
$('fk').onsubmit=async e=>{e.preventDefault();const name=$('kname').value.trim(),target=num($('ktarget').value),prevRaw=$('kprev').value.trim(),prevYear=prevRaw?num(prevRaw):null;if(!name)return err('fkerr','Anna näitajale nimi.');if(target==null)return err('fkerr','Eesmärk peab olema number, nt 12 500 või 3,5.');if(prevRaw&&prevYear==null)return err('fkerr','Eelmise aasta tulemus peab olema number.');
 const d={name,target,unit:$('kunit').value.trim(),period:$('kper').value,dir:$('kdir').value,prevYear,person:kpiPersonCtx};$('dk').close();
 if(edit.id){const o=S.kpis.find(k=>k.id===edit.id);if(o&&o.period!==d.period)delete sel[o.id];write('kpis/'+edit.id,'update',d)}else write('kpis/'+uid(),'set',{...d,created:today(),order:Date.now(),results:{}})};
for(const id of['dt','dk']){const d=$(id);d.addEventListener('close',()=>{const k=edit;setTimeout(()=>{if(edit===k)edit={}},0)});d.querySelector('[data-close]').onclick=()=>d.close();d.querySelector('[data-del]').onclick=()=>{const kp=id==='dk',x=S[kp?'kpis':'todos'].find(t=>t.id===edit.id);d.close();if(x)del(kp?'kpis':'todos',x,kp?'KPI':'Ülesanne')}}
const TP=[{title:'Vaata päeva plaan üle',freq:'weekly',days:[1,2,3,4,5]},{title:'Nädala kokkuvõte',freq:'weekly',days:[5]},{title:'Täida KPI-d',freq:'monthly',dom:1}],KP=[{name:'Müügikäive',unit:'€',period:'month'},{name:'Uued kliendid',unit:'tk',period:'month'},{name:'Trennid',unit:'korda',period:'week'}];
$('tpre').innerHTML=TP.map((t,i)=>`<button data-tp="${i}">${t.title} (${t.freq==='weekly'&&t.days.length===1?DL[t.days[0]-1].toLowerCase():sched(t).toLowerCase()})</button>`).join('');$('kpre').innerHTML=KP.map((t,i)=>`<button data-kp="${i}">${t.name}</button>`).join('');

// ---- klikid
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const x=b.dataset;
 if(x.new)x.new==='todo'?openTodo():x.new==='quick'?openQuick():gk().length<KMAX&&openKpi();else if(x.tp)openTodo(TP[x.tp]);else if(x.kp)gk().length<KMAX&&openKpi(KP[x.kp]);
 else if(x.et)openTodo(todo(x.et),x.et);else if(x.ek)openKpi(S.kpis.find(t=>t.id===x.ek),x.ek);
 else if(x.when)openWhen(x.when);
 else if(x.star){const t=S.todos.find(y=>y.id===x.star);if(t)write('todos/'+x.star,'update',{star:!t.star})}
 else if(x.d){day=x.d;drawDay()}
 else if(x.bar){sel[x.bar]=x.p;drawKpi();$('kl').querySelector(`[data-bar="${CSS.escape(x.bar)}"][data-p="${x.p}"]`)?.focus()}
 else if(x.off){off[x.off]=Math.max(0,(off[x.off]||0)+ +x.n);const k=S.kpis.find(t=>t.id===x.off);sel[x.off]=pkey(k.period,back(k.period,off[x.off]));drawKpi()}
 else if(x.fill&&person(S.kpis.find(k=>k.id===x.fill)?.person)){tsel=S.kpis.find(k=>k.id===x.fill).person;location.hash='tiim';show('tiim');$('tiim').classList.add('open');drawTiim();$('tkpis').scrollIntoView({block:'center'})}
 else if(x.fill){sel[x.fill]=x.p;off[x.fill]=0;location.hash='kpi';show('kpi');drawKpi();const i=$('r-'+x.fill);i?.scrollIntoView({block:'center'});i?.focus()}
 else if(x.tsel){tsel=x.tsel;$('tiim').classList.add('open');drawTiim()}
 else if(x.opennote){location.hash='markmed';show('markmed');openNote(x.opennote)}
 else if(x.tkpinew){openKpi({},null,tsel)}});
$('tback').onclick=()=>{$('tiim').classList.remove('open')};
$('tdel').onclick=()=>{const p=S.people.find(x=>x.id===tsel);if(!p)return;tsel=null;$('tiim').classList.remove('open');del('people',p,'Inimene')};
$('tpf').onsubmit=e=>{e.preventDefault();const name=$('tpname').value.trim();if(!name)return;$('tpname').value='';write('people/'+uid(),'set',{name,created:Date.now()})};
$('tod').onclick=()=>{day=today();drawDay()};$('wp').onclick=()=>{day=add(day,-7);drawDay()};$('wn').onclick=()=>{day=add(day,7);drawDay()};
document.addEventListener('change',e=>{const c=e.target;if(c.type!=='checkbox'||!c.dataset.t)return;const t=todo(c.dataset.t);if(!t)return;const k=c.dataset.k,now=today(),old=t.done?.[k]??null,v=c.checked?(view!=='tana'||day===now||!recurring(t)?now:k):null;write('todos/'+t.id,'update',{done:{[k]:v}}).then(ok=>{if(!ok)return drawDay();if(v!=null)toast('Tehtud: '+t.title,()=>write('todos/'+t.id,'update',{done:{[k]:old}}))})});
$('kl').addEventListener('input',e=>{const f=e.target.form;drafts[f.dataset.k+f.dataset.p]=e.target.value});
$('kl').addEventListener('focusout',()=>setTimeout(drawKpiSafe,350));
$('tkpis').addEventListener('input',e=>{const f=e.target.form;drafts[f.dataset.k+f.dataset.p]=e.target.value});
$('tkpis').addEventListener('focusout',()=>setTimeout(drawTiim,350));
async function saveKpiResult(f){const k=S.kpis.find(x=>x.id===f.dataset.k),p=f.dataset.p,raw=f.querySelector('input').value,v=num(raw);if(!k)return;if(raw.trim()&&v==null)return toast('Tulemus peab olema number, nt 12 500 või 3,5.');
 document.activeElement?.blur();const old=k.results?.[p]||{v:null,t:null};if(await write('kpis/'+k.id,'update',{results:{[p]:{v,t:tgt(k,p)}}})){delete drafts[k.id+p];drawKpi();drawTiim();toast(v==null?'Tulemus eemaldatud':met(k,v,tgt(k,p))?'Salvestatud. Eesmärk käes!':'Salvestatud',()=>write('kpis/'+k.id,'update',{results:{[p]:{v:old.v,t:old.t}}}))}}
$('kl').addEventListener('submit',e=>{e.preventDefault();saveKpiResult(e.target)});
$('tkpis').addEventListener('submit',e=>{e.preventDefault();saveKpiResult(e.target)});

// ---- vaated ja käivitus
const SECT={tana:'tana',kpi:'kpi',markmed:'markmed',tiim:'tiim',ulevaade:'ulevaade',menuu:'menuu'};
function show(v){if(v==='menuu'&&matchMedia('(min-width:861px)').matches)v='tana';view=SECT[v]||LISTS[v]?v:'tana';document.body.dataset.view=view;const s0=LISTS[view]?'loend':view;for(const s of document.querySelectorAll('[data-v]'))s.hidden=s.id!==s0;
 const tab=LISTS[view]||view==='ulevaade'?'menuu':view;for(const a of document.querySelectorAll('nav a')){const h=a.hash.slice(1);h===view||(a.closest('#tabs')&&h===tab)?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')}
 if(!$('app').hidden){drawList();if(view==='ulevaade')drawReview();if(view==='kpi')drawKpiSafe();if(view==='otsi')$('lq').focus()}}
addEventListener('hashchange',()=>{show(location.hash.slice(1));scrollTo(0,0)});
function tickDay(){const n=today();if(n!==lastToday){if(day===lastToday)day=n;lastToday=n;drawDay();drawKpiSafe()}}setInterval(tickDay,60000);
const draw={todos:()=>{drawDay();drawTiimSafe();notePanel(S.notes.find(n=>n.id===cur)?.person)},kpis:()=>{drawKpiSafe();drawDay();drawTiimSafe()},notes:()=>{drawNotes();drawTiimSafe()},people:()=>{drawDay();drawKpiSafe();drawNotes();drawTiimSafe()}};
const ready=()=>got.todos&&got.kpis&&got.notes&&got.people;
function start(){
 show(location.hash.slice(1));
 db=window.store;
 for(const c of['todos','kpis','notes','people'])db.collection(c).onSnapshot(s=>{
  S[c]=s.docs.map(x=>({...x.data(),id:x.id}));if(c==='todos')S[c].sort((a,b)=>(a.created||0)-(b.created||0));if(c==='kpis')S[c].sort((a,b)=>(a.order||0)-(b.order||0));if(c==='people')S[c].sort((a,b)=>(a.created||0)-(b.created||0));
  if(!s.metadata.fromCache)got[c]=1;
  if(ready()&&$('app').hidden){$('msg').hidden=true;$('app').hidden=false;drawDay();drawKpi();drawNotes();drawTiim()}
  else if(!$('app').hidden){if(ready())$('msg').hidden=true;if(c==='notes'&&got.fresh&&got.fresh===cur&&!S.notes.some(n=>n.id===cur)&&!dirty&&!saving)return;draw[c]()}
 })}
start();
}
