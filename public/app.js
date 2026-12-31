{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const pad=n=>String(n).padStart(2,'0'),ds=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),pd=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const add=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ds(d)},today=()=>ds(new Date()),wd=s=>pd(s).getDay()||7,mon=s=>add(s,1-wd(s));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const D=['E','T','K','N','R','L','P'],DL=['Esmaspäev','Teisipäev','Kolmapäev','Neljapäev','Reede','Laupäev','Pühapäev'],M=['jaan','veebr','märts','apr','mai','juuni','juuli','aug','sept','okt','nov','dets'];
const fd=s=>{const d=pd(s);return d.getDate()+'. '+M[d.getMonth()]},nf=new Intl.NumberFormat('et-EE',{maximumFractionDigits:2}),num=s=>{s=String(s).replace(/[\s\u00a0\u202f]/g,'').replace(',','.').replace(/[€%]/g,'');return s!==''&&isFinite(s)?+s:null};
let db=null,S={todos:[],kpis:[],notes:[],people:[]},got={},day=today(),lastToday=today(),view='tana',sel={},off={},drafts={},edit={},cur=null,dirty=false,saving=false,timer=0,tt=0;
const person=id=>S.people.find(p=>p.id===id);

// ---- salvestamine
const oops=e=>toast(e?.code==='quota_exceeded'?'Ruum on täis. Kustuta midagi vana.':'Salvestamine ebaõnnestus. Proovi uuesti.');
const chain={};
const write=(p,op,data)=>{const run=()=>op==='delete'?db.doc(p).delete():db.doc(p)[op](data);const r=(chain[p]||Promise.resolve()).catch(()=>{}).then(run);chain[p]=r;return r.then(()=>true,e=>{oops(e);return false})};
function toast(t,undo){const el=$('toast'),b=el.querySelector('button');el.firstElementChild.textContent=t;b.hidden=!undo;b.onclick=()=>{el.hidden=true;undo()};el.hidden=false;clearTimeout(tt);tt=setTimeout(()=>el.hidden=true,7000)}
function del(col,x,label){const{id,...data}=x;write(col+'/'+id,'delete').then(ok=>ok&&toast(label+' kustutatud',()=>write(col+'/'+id,'set',data)))}

// ---- ülesanded
const monIdx=d=>d.getFullYear()*12+d.getMonth();
const isDueMonth=(t,y,m)=>t.freq!=='quarterly'||(monIdx(new Date(y,m,1))-monIdx(pd(t.since)))%3===0;
const monthDue=(t,y,m)=>{const last=new Date(y,m+1,0).getDate();return ds(new Date(y,m,Math.min(t.dom||1,last)))};
const hit=(t,s)=>{if(t.freq==='daily')return true;if(t.freq==='weekly')return(t.days||[]).includes(wd(s));if(t.freq==='once')return t.date===s;const d=pd(s);return isDueMonth(t,d.getFullYear(),d.getMonth())&&monthDue(t,d.getFullYear(),d.getMonth())===s};
const due=(t,s)=>!!t.done?.[s]||(hit(t,s)&&(t.freq==='once'||s>=t.since));
const carry=t=>t.freq==='once'||t.freq==='monthly'||t.freq==='quarterly'||(t.freq==='weekly'&&t.days?.length===1);
function lateKey(t,now){if(!carry(t))return null;if(t.freq==='once')return t.date<now&&!t.done?.[t.date]?t.date:null;const span=t.freq==='quarterly'?97:32;for(let i=1,s=now;i<span;i++){s=add(s,-1);if(s<t.since)return null;if(hit(t,s))return t.done?.[s]?null:s}return null}
function nextDueDate(t,s){const d=pd(s);let y=d.getFullYear(),m=d.getMonth();for(let i=0;i<4;i++){if(isDueMonth(t,y,m)){const due=monthDue(t,y,m);if(due>=s)return due}m++;if(m>11){m=0;y++}}return null}
function upcoming(t,s){if((t.freq!=='monthly'&&t.freq!=='quarterly')||s<t.since)return null;const due=nextDueDate(t,s);if(!due||t.done?.[due])return null;return s>=add(due,-6)&&s<due?due:null}
function items(s){const out=[],now=today();for(const t of S.todos){if(due(t,s))out.push({t,key:s,done:!!t.done?.[s]});else{const k=upcoming(t,s);if(k)out.push({t,key:k,done:false,soon:true})}if(carry(t)){for(const[k,v]of Object.entries(t.done||{}))if(v===s&&k<s)out.push({t,key:k,done:true,late:true});if(s===now&&!hit(t,s)){const k=lateKey(t,now);if(k)out.push({t,key:k,done:false,late:true})}}}return out}
const sched=t=>t.freq==='daily'?'Iga päev':t.freq==='weekly'?((t.days||[]).join()==='1,2,3,4,5'?'Tööpäevadel':(t.days||[]).map(d=>D[d-1]).join(', ')):t.freq==='monthly'?(t.dom>30?'Iga kuu viimasel päeval':'Iga kuu '+t.dom+'. kuupäeval'):t.freq==='quarterly'?(t.dom>30?'Iga kvartal viimasel päeval':'Iga kvartal '+t.dom+'. kuupäeval'):fd(t.date);
function rate(t){let n=0,k=0;const now=today();for(let i=0;i<30;i++){const s=add(now,-i);if(due(t,s)&&(i||t.done?.[s])){n++;if(t.done?.[s])k++}}return n?`, 30 päeva jooksul ${k}/${n} tehtud`:''}
function currentKey(t,now=today()){if(t.freq==='once')return t.date;if(t.freq==='daily'||t.freq==='weekly')return now;return nextDueDate(t,now)||now}
const starBtn=t=>`<button class="starbtn" data-star="${esc(t.id)}" aria-pressed="${!!t.star}" aria-label="${t.star?'Eemalda täht':'Tähista tähega, tuleb nimekirjas ettepoole'}">${t.star?'★':'☆'}</button>`;
const doneHdr='<li class="soft" style="padding:18px 0 4px;border-bottom:none;font-weight:700">Tehtud</li>';
const splitDone=(list,isDone,rowFn)=>{const p=list.filter(x=>!isDone(x)),d=list.filter(isDone);return p.map(rowFn).join('')+(d.length?doneHdr+d.map(rowFn).join(''):'')};
function drawDay(){
 const now=today(),it=items(day).sort((x,y)=>(y.t.star?1:0)-(x.t.star?1:0)),n=it.filter(x=>x.done).length;
 $('dname').textContent=DL[wd(day)-1]+', '+fd(day);$('tod').hidden=day===now;
 $('fig').textContent=it.length?n+'/'+it.length:'0';$('figl').textContent=!it.length?'ülesannet sel päeval':n===it.length?'Kõik tehtud. Võid uhkelt lahkuda.':'tehtud';
 const m=mon(day);$('wl').textContent=fd(m)+' – '+fd(add(m,6));
 const f=document.activeElement?.dataset?.d;
 $('week').innerHTML=D.map((x,i)=>{const s=add(m,i),a=items(s),p=a.length?a.filter(y=>y.done).length/a.length*100:0;return`<button data-d="${s}" aria-pressed="${s===day}" aria-label="${DL[i]}, ${fd(s)}, ${a.filter(y=>y.done).length}/${a.length} tehtud"><i><b style="height:${p}%"></b></i>${x}<span>${pd(s).getDate()}</span></button>`}).join('');
 if(f)$('week').querySelector(`[data-d="${f}"]`)?.focus();
 const fc=document.activeElement?.id;
 const dayRow=x=>{const p=x.t.person&&person(x.t.person);return`<li class="row"><label class="tick g"><input type="checkbox" id="c-${esc(x.t.id)}-${x.key}" data-t="${esc(x.t.id)}" data-k="${x.key}" ${x.done?'checked':''}><span><b>${esc(x.t.title)}</b>${p?` <span class="soft">· ${esc(p.name)}</span>`:''}<small class="${x.late&&!x.done?'bad':x.soon?'warn':''}">${x.late?'Tähtaeg oli '+fd(x.key):x.soon?'Varsti, tähtaeg '+fd(x.key):esc(sched(x.t))}</small>${x.t.note?`<small style="white-space:pre-wrap">${esc(x.t.note)}</small>`:''}</span></label>${starBtn(x.t)}<button data-et="${esc(x.t.id)}" aria-label="Muuda: ${esc(x.t.title)}">Muuda</button></li>`};
 $('todos').innerHTML=splitDone(it,x=>x.done,dayRow)||(S.todos.length?'<li class="soft" style="padding:16px 0">Sel päeval pole midagi kavas.</li>':'');
 if(fc?.startsWith('c-'))$(fc)?.focus();
 $('tempty').hidden=!!S.todos.length;
 const tq=$('tq').value.trim().toLowerCase();
 let a=S.todos.filter(t=>!(t.freq==='once'&&t.done?.[t.date]));
 if(tq)a=a.filter(t=>t.title.toLowerCase().includes(tq)||(t.note||'').toLowerCase().includes(tq)||(t.person&&person(t.person)?.name.toLowerCase().includes(tq)));
 a=[...a].sort((x,y)=>(y.star?1:0)-(x.star?1:0)||currentKey(x).localeCompare(currentKey(y)));
 $('all').hidden=!S.todos.length;$('tqempty').hidden=!(tq&&!a.length);
 const row=t=>{const p=t.person&&person(t.person),k=currentKey(t);return`<li style="padding:10px 0"><label class="tick" style="min-height:0;padding:0"><input type="checkbox" id="ca-${esc(t.id)}" data-t="${esc(t.id)}" data-k="${k}" ${t.done?.[k]?'checked':''}><span><b>${esc(t.title)}</b><small>${esc(sched(t))}${t.freq==='once'?'':rate(t)}${p?' · '+esc(p.name):''}</small>${t.note?`<small style="white-space:pre-wrap">${esc(t.note)}</small>`:''}</span></label><div class="row" style="padding-left:42px;margin-top:6px"><button class="tagbtn" data-cycle="${esc(t.id)}" data-tag="${t.tag||'now'}">${TAGL[t.tag||'now']} ↻</button>${starBtn(t)}<span class="g"></span><button data-et="${esc(t.id)}" aria-label="Muuda: ${esc(t.title)}">Muuda</button></div></li>`};
 for(const tag of['now','later','someday'])$('alll-'+tag).innerHTML=splitDone(a.filter(t=>(t.tag||'now')===tag),t=>!!t.done?.[currentKey(t)],row)||'<li class="soft" style="padding:10px 0">—</li>';
 const w=waiting();$('wait').hidden=!w.length;
 $('waitl').innerHTML=w.map(([k,p])=>`<li class="row" style="padding:10px 0"><div class="g"><b style="overflow-wrap:anywhere">${esc(k.name)}</b><div class="soft">${plabel(p,1)}</div></div><button data-fill="${esc(k.id)}" data-p="${p}">Täida</button></li>`).join('');
}

// ---- KPI
const pkey=(per,s)=>{const d=pd(s);if(per==='month')return s.slice(0,7);if(per==='quarter')return d.getFullYear()+'-Q'+(Math.floor(d.getMonth()/3)+1);const th=pd(add(mon(s),3)),y=th.getFullYear(),n=1+Math.round((pd(mon(s))-pd(mon(y+'-01-04')))/6048e5);return y+'-W'+pad(n)};
const pstart=(per,s)=>{const d=pd(s);return per==='week'?mon(s):per==='month'?s.slice(0,8)+'01':ds(new Date(d.getFullYear(),Math.floor(d.getMonth()/3)*3,1))};
const back=(per,n)=>{let s=pstart(per,today());if(per==='week')return add(s,-7*n);const d=pd(s);return ds(new Date(d.getFullYear(),d.getMonth()-n*(per==='month'?1:3),1))};
const plabel=(p,long)=>{const[y,r]=p.split('-');if(r[0]==='W')return long?`${+r.slice(1)}. nädal ${y}`:'N'+(+r.slice(1));if(r[0]==='Q')return long?`${r[1]}. kvartal ${y}`:`${r[1]}.kv`;return long?`${['jaanuar','veebruar','märts','aprill','mai','juuni','juuli','august','september','oktoober','november','detsember'][r-1]} ${y}`:M[r-1]};
const res=(k,p)=>k.results?.[p]?.v??null,tgt=(k,p)=>p<pkey(k.period,today())?(k.results?.[p]?.t??k.target):k.target,met=(k,v,t)=>k.dir==='down'?v<=t:v>=t;
const gk=()=>S.kpis.filter(k=>!k.person);
function waiting(){const out=[];for(const k of gk()){const p=pkey(k.period,back(k.period,1)),c=pkey(k.period,today());if(res(k,p)==null&&pkey(k.period,k.created)<=p)out.push([k,p]);if(res(k,c)==null&&pkey(k.period,add(today(),2))!==c)out.push([k,c])}return out}
const PN=12;
const TAGL={now:'Kohe',later:'Aega vajav',someday:'Someday'},TAGN={now:'later',later:'someday',someday:'now'};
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
  return`<article class="k"><div class="row"><h3 class="g">${esc(k.name)}</h3><button data-ek="${id}" aria-label="Muuda: ${esc(k.name)}">Muuda</button></div>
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
const parseTags=s=>[...new Set(s.split(',').map(x=>x.trim()).filter(Boolean))].slice(0,20).map(x=>x.slice(0,40));
let activeTag=null;
function drawNotes(){
 const q=$('q').value.trim().toLowerCase();
 let l=sorted().filter(n=>!q||(n.title+' '+n.body).toLowerCase().includes(q));
 if(activeTag)l=l.filter(n=>(n.tags||[]).includes(activeTag));
 const allTags=[...new Set(S.notes.flatMap(n=>n.tags||[]))].sort((a,b)=>a.localeCompare(b,'et'));
 $('ntagbar').hidden=!allTags.length;
 $('ntagbar').innerHTML=allTags.map(t=>`<button data-tag="${esc(t)}" aria-pressed="${t===activeTag}">${esc(t)}</button>`).join('');
 $('nl').innerHTML=l.map(n=>`<li><button data-n="${esc(n.id)}" ${cur===n.id?'aria-current="true"':''}><b>${esc(n.title||n.body?.split('\n')[0]||'Pealkirjata')}</b><span class="soft">${n.pinned?'Kinnitatud, ':''}${when(n.updated)} ${esc((n.body||'').replace(/\s+/g,' ').slice(0,80))}</span>${(n.tags||[]).length?`<span class="soft">${n.tags.map(t=>'#'+esc(t)).join(' ')}</span>`:''}</button></li>`).join('');
 $('nempty').textContent=l.length?'':q||activeTag?'Selle otsinguga ei leidnud midagi.':'Siin on veel tühi. Esimene mõte on kõige raskem, edasi läheb käest ära.';
 const n=S.notes.find(x=>x.id===cur);
 for(const i of['npin','ncopy','ndel'])$(i).hidden=!n;$('npin').textContent=n?.pinned?'Vabasta':'Kinnita';
 if(n&&!dirty&&!saving&&document.activeElement!==$('nt')&&document.activeElement!==$('nx')&&document.activeElement!==$('ntags')){if($('nt').value!==n.title)$('nt').value=n.title;if($('nx').value!==n.body)$('nx').value=n.body;$('ntags').value=(n.tags||[]).join(', ')}
 if(cur&&!n&&!dirty&&!saving&&got.notes)return openNote(null);
 if(cur)personSelectUI(n?.person)
 notePanel(n?.person)
}
function personSelectUI(sel){if(document.activeElement===$('nperson'))return;$('nperson').innerHTML='<option value="">Pole</option>'+personOptions(sel);$('nperson').value=sel||''}
function notePanel(pid){const p=pid&&person(pid);$('npanel').hidden=!p;if(!p)return;const ts=S.todos.filter(t=>t.person===pid);
 $('npanel').innerHTML=`<h3>${esc(p.name)} ülesanded</h3>`+(ts.length?'<ul>'+ts.map(t=>`<li><span class="g" style="overflow-wrap:anywhere">${esc(t.title)}</span><button class="bare" data-et="${esc(t.id)}">Muuda</button></li>`).join('')+'</ul>':'<p class="soft">Selle inimesega pole veel ühtegi to-do\'t seotud.</p>')}
function saveNotePerson(pid){const n=S.notes.find(x=>x.id===cur);const d={person:pid||null};write('notes/'+cur,n?'update':'set',n?d:{title:$('nt').value,body:$('nx').value,tags:parseTags($('ntags').value),pinned:false,created:Date.now(),updated:Date.now(),...d}).then(()=>notePanel(pid))}
let tsel=null;
function drawTiimSafe(){if(document.activeElement?.matches?.('#tkpis input'))return;drawTiim()}
function drawTiim(){
 $('tl').innerHTML=S.people.map(p=>`<li><button data-tsel="${esc(p.id)}" aria-current="${p.id===tsel}">${esc(p.name)}</button></li>`).join('');
 $('tempty').hidden=!!S.people.length;
 const p=S.people.find(x=>x.id===tsel);
 if(!tsel||!p){$('tiim').classList.remove('open');$('tname').textContent='';$('tpick').hidden=false;$('tdetail').hidden=true;$('tdel').hidden=true;return}
 $('tpick').hidden=true;$('tdetail').hidden=false;$('tdel').hidden=false;
 $('tname').textContent=p.name;
 const todos=S.todos.filter(t=>t.person===tsel&&!(t.freq==='once'&&t.done?.[t.date])).sort((a,b)=>(b.star?1:0)-(a.star?1:0)||currentKey(a).localeCompare(currentKey(b)));
 $('ttodosempty').hidden=!!todos.length;
 const tRow=t=>{const k=currentKey(t);return`<li style="padding:10px 0"><label class="tick g" style="min-height:0;padding:0"><input type="checkbox" id="ct-${esc(t.id)}" data-t="${esc(t.id)}" data-k="${k}" ${t.done?.[k]?'checked':''}><span><b>${esc(t.title)}</b><small>${esc(sched(t))}${t.freq==='once'?'':rate(t)}</small>${t.note?`<small style="white-space:pre-wrap">${esc(t.note)}</small>`:''}</span></label>${starBtn(t)}<button data-et="${esc(t.id)}" aria-label="Muuda: ${esc(t.title)}">Muuda</button></li>`};
 $('ttodos').innerHTML=splitDone(todos,t=>!!t.done?.[currentKey(t)],tRow);
 const notes=S.notes.filter(n=>n.person===tsel).sort((a,b)=>(b.updated||0)-(a.updated||0));
 $('tnotesempty').hidden=!!notes.length;
 $('tnotes').innerHTML=notes.map(n=>`<li style="padding:10px 0"><button class="bare" data-opennote="${esc(n.id)}" style="width:100%;text-align:left;padding:0;background:none"><b style="display:block">${esc(n.title||'(pealkirjata)')}</b><small class="soft" style="display:block;white-space:pre-wrap">${esc((n.body||'').slice(0,140))}</small></button></li>`).join('');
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
const freqUI=()=>{const f=$('ffreq').value;$('fdays').hidden=f!=='weekly';$('ldom').hidden=f!=='monthly'&&f!=='quarterly';$('ldate').hidden=f!=='once'};$('ffreq').onchange=freqUI;
function personOptions(sel){return S.people.map(p=>`<option value="${esc(p.id)}" ${p.id===sel?'selected':''}>${esc(p.name)}</option>`).join('')}
function personUI(sel){$('fperson').innerHTML='<option value="">Pole</option>'+personOptions(sel)+`<option value="_new">+ Uus inimene</option>`;$('fperson').value=sel||'';$('lpersonnew').hidden=true;$('fpersonnew').value=''}
$('fperson').onchange=()=>{$('lpersonnew').hidden=$('fperson').value!=='_new'};
function openTodo(t={},id=null){edit={kind:'todo',id};$('dth').textContent=id?'Muuda ülesannet':'Uus ülesanne';$('ftitle').value=t.title||'';$('ffreq').value=t.freq||'daily';for(let i=1;i<8;i++)$('fd'+i).checked=(t.days||[wd(day)]).includes(i);$('fdom').value=t.dom||pd(day).getDate();$('fdate').value=t.date||day;personUI(t.person||'');$('fnote').value=t.note||'';$('ftag').value=t.tag||'now';$('fterr').hidden=true;$('dt').querySelector('[data-del]').hidden=!id;freqUI();$('dt').showModal()}
let kpiPersonCtx=null;
function openKpi(k={},id=null,forcePerson){edit={kind:'kpi',id};kpiPersonCtx=id?(k.person||null):(forcePerson||null);$('dkh').textContent=id?'Muuda KPI-d':'Uus KPI';$('kname').value=k.name||'';$('ktarget').value=k.target==null?'':String(k.target).replace('.',',');$('kunit').value=k.unit||'';$('kper').value=k.period||'month';$('kper').disabled=!!id&&Object.values(k.results||{}).some(r=>r?.v!=null);$('kdir').value=k.dir||'up';$('kprev').value=k.prevYear==null?'':String(k.prevYear).replace('.',',');$('fkerr').hidden=true;$('knote').hidden=!id;$('dk').querySelector('[data-del]').hidden=!id;$('dk').showModal()}
const err=(i,t)=>{$(i).textContent=t;$(i).hidden=false};
$('ft').onsubmit=async e=>{e.preventDefault();const f=$('ffreq').value,days=[1,2,3,4,5,6,7].filter(i=>$('fd'+i).checked),title=$('ftitle').value.trim(),dom=Math.round(+$('fdom').value),date=$('fdate').value,newName=$('fpersonnew').value.trim();
 if(!title)return err('fterr','Kirjuta, mida teha.');if(f==='weekly'&&!days.length)return err('fterr','Vali vähemalt üks päev.');if((f==='monthly'||f==='quarterly')&&!(dom>=1&&dom<=31))return err('fterr','Kuupäev peab olema 1 kuni 31.');if(f==='once'&&!date)return err('fterr','Vali kuupäev.');if($('fperson').value==='_new'&&!newName)return err('fterr','Kirjuta uue inimese nimi.');
 let person=$('fperson').value;if(person==='_new'){person=uid();await write('people/'+person,'set',{name:newName,created:Date.now()})}
 const o=S.todos.find(t=>t.id===edit.id),d={title,freq:f,days:f==='weekly'?days:[],dom:(f==='monthly'||f==='quarterly')?dom:null,date:f==='once'?date:null,person:person||null,note:$('fnote').value.trim(),tag:$('ftag').value};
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
 if(x.new)x.new==='todo'?openTodo():gk().length<KMAX&&openKpi();else if(x.tp)openTodo(TP[x.tp]);else if(x.kp)gk().length<KMAX&&openKpi(KP[x.kp]);
 else if(x.et)openTodo(S.todos.find(t=>t.id===x.et),x.et);else if(x.ek)openKpi(S.kpis.find(t=>t.id===x.ek),x.ek);
 else if(x.cycle)write('todos/'+x.cycle,'update',{tag:TAGN[x.tag||'now']});
 else if(x.star){const t=S.todos.find(y=>y.id===x.star);if(t)write('todos/'+x.star,'update',{star:!t.star})}
 else if(x.d){day=x.d;drawDay()}
 else if(x.bar){sel[x.bar]=x.p;drawKpi();$('kl').querySelector(`[data-bar="${CSS.escape(x.bar)}"][data-p="${x.p}"]`)?.focus()}
 else if(x.off){off[x.off]=Math.max(0,(off[x.off]||0)+ +x.n);const k=S.kpis.find(t=>t.id===x.off);sel[x.off]=pkey(k.period,back(k.period,off[x.off]));drawKpi()}
 else if(x.fill){sel[x.fill]=x.p;off[x.fill]=0;location.hash='kpi';show('kpi');drawKpi();const i=$('r-'+x.fill);i?.scrollIntoView({block:'center'});i?.focus()}
 else if(x.tsel){tsel=x.tsel;$('tiim').classList.add('open');drawTiim()}
 else if(x.opennote){location.hash='markmed';show('markmed');openNote(x.opennote)}
 else if(x.tkpinew){openKpi({},null,tsel)}});
$('tback').onclick=()=>{$('tiim').classList.remove('open')};
$('tdel').onclick=()=>{const p=S.people.find(x=>x.id===tsel);if(!p)return;tsel=null;$('tiim').classList.remove('open');del('people',p,'Inimene')};
$('tpf').onsubmit=e=>{e.preventDefault();const name=$('tpname').value.trim();if(!name)return;$('tpname').value='';write('people/'+uid(),'set',{name,created:Date.now()})};
$('tod').onclick=()=>{day=today();drawDay()};$('wp').onclick=()=>{day=add(day,-7);drawDay()};$('wn').onclick=()=>{day=add(day,7);drawDay()};$('tq').oninput=drawDay;
document.addEventListener('change',e=>{const c=e.target;if(c.type!=='checkbox'||!c.dataset.t)return;const t=S.todos.find(x=>x.id===c.dataset.t);if(!t)return;const k=c.dataset.k,old=t.done?.[k]??null,v=c.checked?(k<today()&&carry(t)&&day===today()?today():k):null;write('todos/'+t.id,'update',{done:{[k]:v}}).then(ok=>{if(!ok)return drawDay();if(v!=null)toast('Märgitud tehtuks',()=>write('todos/'+t.id,'update',{done:{[k]:old}}))})});
$('kl').addEventListener('input',e=>{const f=e.target.form;drafts[f.dataset.k+f.dataset.p]=e.target.value});
$('kl').addEventListener('focusout',()=>setTimeout(drawKpiSafe,350));
$('tkpis').addEventListener('input',e=>{const f=e.target.form;drafts[f.dataset.k+f.dataset.p]=e.target.value});
$('tkpis').addEventListener('focusout',()=>setTimeout(drawTiim,350));
async function saveKpiResult(f){const k=S.kpis.find(x=>x.id===f.dataset.k),p=f.dataset.p,raw=f.querySelector('input').value,v=num(raw);if(!k)return;if(raw.trim()&&v==null)return toast('Tulemus peab olema number, nt 12 500 või 3,5.');
 document.activeElement?.blur();const old=k.results?.[p]||{v:null,t:null};if(await write('kpis/'+k.id,'update',{results:{[p]:{v,t:tgt(k,p)}}})){delete drafts[k.id+p];drawKpi();drawTiim();toast(v==null?'Tulemus eemaldatud':met(k,v,tgt(k,p))?'Salvestatud. Eesmärk käes!':'Salvestatud',()=>write('kpis/'+k.id,'update',{results:{[p]:{v:old.v,t:old.t}}}))}}
$('kl').addEventListener('submit',e=>{e.preventDefault();saveKpiResult(e.target)});
$('tkpis').addEventListener('submit',e=>{e.preventDefault();saveKpiResult(e.target)});

// ---- vaated ja käivitus
function show(v){view=['tana','kpi','markmed','tiim'].includes(v)?v:'tana';for(const s of document.querySelectorAll('[data-v]'))s.hidden=s.id!==view;for(const a of document.querySelectorAll('nav a'))a.hash==='#'+view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')}
addEventListener('hashchange',()=>{show(location.hash.slice(1));scrollTo(0,0)});
function tickDay(){const n=today();if(n!==lastToday){if(day===lastToday)day=n;lastToday=n;drawDay();drawKpiSafe()}}setInterval(tickDay,60000);
const draw={todos:()=>{drawDay();drawTiimSafe()},kpis:()=>{drawKpiSafe();drawDay();drawTiimSafe()},notes:()=>{drawNotes();drawTiimSafe()},people:()=>{drawDay();drawNotes();drawTiimSafe()}};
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
