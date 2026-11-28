/* ===== Project Details: shorter, tag based (28 Nov 2026) =====
   Runs inside the app's own scope. It only rearranges the form after every
   earlier layer has built it; the original fields stay, so saving is unchanged.
   Hidden (not deleted) data: the old Review List entries. */
{
const pdEl=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const pdTitle=s=>((s.querySelector(':scope>.pesh b,:scope>summary b')||{}).textContent||'').trim();
const pdOption=(v,l)=>{const o=document.createElement('option');o.value=v;o.textContent=l;return o};
const pdX=(label,fn)=>{const b=pdEl('button','pd-x','✕');b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();fn()});return b};

/* team: pick one by one, chosen people show as tags with their role */
function pdTeam(sec){
 sec.querySelectorAll('.tgrp').forEach(g=>{
  if(g.querySelector('.pd-add'))return;
  const lines=[...g.querySelectorAll('.crline')];if(!lines.length)return;
  const add=pdEl('select','pd-add');add.setAttribute('data-nolock','1');
  const name=l=>((l.querySelector('b')||{}).textContent||'').trim();
  const paint=()=>{add.textContent='';add.appendChild(pdOption('','＋ Add person'));
   lines.map((l,i)=>[l,i]).filter(([l])=>!l.querySelector('input[type=checkbox]').checked).sort((a,b)=>name(a[0]).localeCompare(name(b[0]))).forEach(([l,i])=>add.appendChild(pdOption(String(i),name(l))));
   lines.forEach(l=>l.classList.toggle('pd-on',l.querySelector('input[type=checkbox]').checked))};
  const set=(l,on)=>{const c=l.querySelector('input[type=checkbox]');c.checked=on;c.dispatchEvent(new Event('change',{bubbles:true}));paint()};
  lines.forEach(l=>l.appendChild(pdX('Remove '+name(l),()=>set(l,false))));
  add.addEventListener('change',e=>{e.stopPropagation();const l=lines[+add.value];if(add.value!==''&&l)set(l,true)});
  const grid=g.querySelector('.crgrid');grid.classList.add('pd-tags');grid.after(add);paint()});
}

/* who may set a client's Hub access: management or the in-house producer, as before */
const pdCanAcc=p=>{try{return !!(isMgmt()||p.producer===meId)}catch(e){return false}};
const PD_ACC=()=>{try{return Object.entries(CR_ACC).map(([k,v])=>[k,v[0]])}catch(e){return[['credit','Credit only'],['review','Can review'],['approve','Can approve']]}};
/* client people: same tag picker; stored with the existing show-producer entries */
function pdClients(p,form,after){
 const att=form.querySelector('#pe-att');if(!att||form.querySelector('.pd-clients'))return;
 const people=S.users.filter(u=>u.role==='client'&&!u.removed).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
 const box=pdEl('div','full pd-clients');box.appendChild(pdEl('div','pd-label','Client'));
 const tags=pdEl('div','pd-tags');const add=pdEl('select','pd-add');add.setAttribute('data-nolock','1');box.append(tags,add);
 const rows=()=>[...att.querySelectorAll('.attrow,.pd-attrow')];
 const idOf=r=>((r.querySelector('[name=att_id]')||{}).value||'');
 const isClient=id=>people.some(u=>u.id===id);
 const clName=form.querySelector('input[name=cl_att_name]'),clId=form.querySelector('input[name=cl_att_id]');
 const newRow=id=>{const r=pdEl('div','pd-attrow');r.hidden=true;[['att_title','Show producer'],['att_name',''],['att_id',id],['att_acc','credit']].forEach(([n,v])=>{const i=document.createElement('input');i.type='hidden';i.name=n;i.value=v;r.appendChild(i)});att.appendChild(r);return r};
 if(clId&&clId.value&&isClient(clId.value)&&!rows().some(r=>idOf(r)===clId.value))newRow(clId.value);
 const paint=()=>{
  tags.textContent='';const chosen=rows().filter(r=>isClient(idOf(r)));
  chosen.forEach(r=>{const u=people.find(x=>x.id===idOf(r));const t=pdEl('span','pd-tag');t.appendChild(pdEl('b',null,u.name+(u.company&&u.company!==u.name?' · '+u.company:'')));
   const acc=r.querySelector('[name=att_acc]');
   if(pdCanAcc(p)&&acc){const s=pdEl('select','pd-acc');s.setAttribute('data-nolock','1');s.setAttribute('aria-label','Hub access for '+u.name);PD_ACC().forEach(([k,l])=>s.appendChild(pdOption(k,l)));s.value=acc.value||'credit';s.addEventListener('change',e=>{e.stopPropagation();acc.value=s.value});t.appendChild(s)}
   t.appendChild(pdX('Remove '+u.name,()=>{r.remove();paint()}));tags.appendChild(t)});
  add.textContent='';add.appendChild(pdOption('','＋ Add client'));
  people.filter(u=>!chosen.some(r=>idOf(r)===u.id)).forEach(u=>add.appendChild(pdOption(u.id,u.name+(u.company&&u.company!==u.name?' · '+u.company:''))));
  const first=rows().map(idOf).find(isClient)||'';
  if(clId&&clName&&(first||isClient(clId.value))){clId.value=first;clName.value=first?people.find(u=>u.id===first).name:''}};
 add.addEventListener('change',e=>{e.stopPropagation();if(add.value){newRow(add.value);paint()}});
 after.after(box);const old=clName&&clName.closest('label');if(old)old.classList.add('pd-gone');paint();
}

/* production companies: a + beside the first one adds more underneath */
function pdProduction(p,form){
 const sel=form.querySelector('select[name=client]');const label=sel&&sel.closest('label');if(!label||form.querySelector('.pd-prod'))return null;
 const names=[...new Set([...S.users.filter(u=>u.role==='client'&&u.company&&!u.removed).map(u=>u.company.trim()),...(S.prodCos||[])])].sort((a,b)=>a.localeCompare(b));
 const wrap=pdEl('div','full pd-prod');const row=pdEl('div','pd-row');const plus=pdEl('button','pd-plus','+');plus.type='button';plus.setAttribute('aria-label','Add another production company');
 label.before(wrap);row.append(label,plus);wrap.appendChild(row);
 const list=document.createElement('datalist');list.id='pd-cos';names.forEach(n=>list.appendChild(pdOption(n,n)));wrap.appendChild(list);
 const marker=document.createElement('input');marker.type='hidden';marker.name='coprod_marker';marker.value='1';wrap.appendChild(marker);
 const more=v=>{const r=pdEl('div','pd-row');const i=document.createElement('input');i.name='coprod';i.setAttribute('list','pd-cos');i.placeholder='Production company';i.value=v||'';i.maxLength=60;i.setAttribute('data-nolock','1');r.append(i,pdX('Remove production company',()=>r.remove()));wrap.appendChild(r);return i};
 (p.coProds||[]).forEach(more);plus.addEventListener('click',e=>{e.preventDefault();more('').focus()});
 const pc=form.querySelector('.pcrow');if(pc){const t=pc.querySelector('input[name=newco]');if(t)t.remove();wrap.after(pc)}
 const house=form.querySelector('select[name=prodHouse]');if(house&&house.closest('label'))house.closest('label').classList.add('pd-gone');
 return pc||wrap;
}

/* services: tags plus one + button; the quotation holds the prices */
function pdServices(p,sec){
 const row=sec.querySelector('.row.wrap');if(!row||sec.querySelector('.pd-plus')||!canManage(p))return;
 ['pd-svcx-in','pd-svcx-price'].forEach(id=>{const i=document.getElementById(id);if(i){const r=i.closest('.row');if(r)r.remove()}});
 const plus=pdEl('button','pd-plus','+');plus.type='button';plus.setAttribute('aria-label','Add a new service');row.appendChild(plus);
 const form=pdEl('div','pd-newsvc');form.hidden=true;const input=document.createElement('input');input.placeholder='New service name';input.maxLength=40;input.setAttribute('data-nolock','1');
 const ok=pdEl('button','pd-ok','Add');ok.type='button';form.append(input,ok);row.after(form);
 const done=()=>{input.value='';form.hidden=true};
 const addService=()=>{const n=sxClean(input.value);if(!n){input.focus();return}
  const known=SVCS.find(x=>String(x[1]).toLowerCase()===n.toLowerCase());
  const tick=key=>{const c=row.querySelector('input[name=svc][value="'+key+'"]');if(c){c.checked=true;return true}return false};
  const pill=(key,text)=>{const l=pdEl('label','svcpick');const c=document.createElement('input');c.type='checkbox';c.name='svc';c.value=key;c.checked=true;l.append(c,document.createTextNode(text));row.insertBefore(l,plus)};
  if(known){if(!tick(known[0]))pill(known[0],known[1]);done();return}
  if(svcCan()){
   if(sxNameTaken(n)){toast('A service with that name already exists','bad');return}
   const key=uid('cs');BRAND.svcCustom=sxCustom().concat({key,name:n,icon:'sparkle'});
   sxWrite(key,{steps:[{t:'Brief',d:'What the client or project needs'},{t:'Work',d:'The team does the work'},{t:'Delivery',d:'Final files delivered'}]},'Added service '+n);sxSync();save();pill(key,n);toast('Service added to Services','ok')
  }else{const box=document.getElementById('pd-svcx');if(!box)return;
   if(![...box.querySelectorAll('input[name=svcx]')].some(x=>x.value.toLowerCase()===n.toLowerCase())){const chip=pdEl('span','svcchip pdx');chip.appendChild(pdEl('a',null,n));const h=document.createElement('input');h.type='hidden';h.name='svcx';h.value=n;const x=pdEl('a','x','✕');x.setAttribute('data-act','pdSvcXDel');chip.append(h,x);box.appendChild(chip)}
   if(!catFind(n))catPut(n,0,'EGP')}
  done()};
 plus.addEventListener('click',e=>{e.preventDefault();form.hidden=!form.hidden;if(!form.hidden)input.focus()});
 ok.addEventListener('click',e=>{e.preventDefault();addService()});
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();addService()}if(e.key==='Escape'){e.stopPropagation();done()}});
}

/* access management: only the roles in use, permissions as tap-to-toggle tags */
function pdAccess(sec,form){
 const table=sec.querySelector('table.allowgrid');if(!table||sec.querySelector('.pd-allroles'))return;
 const labels=[...table.querySelectorAll('thead th')].slice(1).map(th=>({t:th.textContent.trim(),d:th.title||''}));
 const rows=[...table.querySelectorAll('tbody tr')];
 rows.forEach(tr=>{[...tr.children].slice(1).forEach((td,i)=>{const c=td.querySelector('input[type=checkbox]');if(!c)return;const l=pdEl('label','pd-perm');l.title=labels[i].d;c.setAttribute('data-nolock','1');l.append(c,pdEl('span',null,labels[i].t));td.textContent='';td.appendChild(l)});
  const head=tr.children[0];head.querySelectorAll('.chip').forEach(x=>x.remove());const n=pdEl('em','pd-count');head.appendChild(n)});
 const none=pdEl('div','pd-none','Give someone a role in Team to set access.');
 const more=pdEl('button','pd-allroles','All roles');more.type='button';
 table.closest('.tablewrap').before(none);table.closest('.tablewrap').after(more);
 let all=false;
 const paint=()=>{const used=new Map();form.querySelectorAll('.crline input[name=crew]:checked').forEach(c=>{const s=c.closest('.crline').querySelector('select');if(s&&s.value)used.set(s.value,(used.get(s.value)||0)+1)});
  rows.forEach(tr=>{const c=tr.querySelector('input[type=checkbox]');if(!c)return;const key=c.name.slice(3);const k=used.get(key)||0;tr.classList.toggle('pd-used',k>0);tr.classList.toggle('pd-show',all||k>0);
   const n=tr.querySelectorAll('input:checked').length;tr.querySelector('.pd-count').textContent=(k?k+' on team · ':'')+n+' of '+labels.length});
  none.hidden=all||rows.some(tr=>tr.classList.contains('pd-used'));more.textContent=all?'Only roles in use':'All roles'};
 more.addEventListener('click',e=>{e.preventDefault();all=!all;paint()});
 form.addEventListener('change',()=>setTimeout(paint,0));
 form.addEventListener('click',e=>{if(e.target.closest('.pd-x,[data-act=raReset]'))setTimeout(paint,30)});
 paint();
}

function pdSmart(pid){
 const p=P(String(pid).split('|')[0]);const f=document.querySelector('#modal form[data-form="projEdit"]');if(!p||!f)return;
 f.classList.add('pd-smart');
 const secs=()=>[...f.querySelectorAll('.pesec')];const find=t=>secs().find(s=>pdTitle(s)===t);
 const cost=find('Cost agreed');if(cost)cost.remove();
 const review=find('Review List');if(review)review.classList.add('pd-gone');
 [...f.querySelectorAll('.tiny.faint')].forEach(e=>{if(/^Episodes can only be removed/.test(e.textContent.trim()))e.classList.add('pd-gone')});
 const name=f.querySelector('input[name=name]'),head=document.querySelector('#modal .mh h2');
 if(name&&head)name.addEventListener('input',()=>{head.textContent='Project Details · '+(name.value.trim()||p.name)});
 const last=pdProduction(p,f);if(last)pdClients(p,f,last);
 const team=find('Team');if(team){team.open=true;pdTeam(team)}
 const access=find('Access Management');if(access)pdAccess(access,f);
 f.querySelectorAll('.svcpick').forEach(l=>l.childNodes.forEach(n=>{if(n.nodeType===3&&n.nodeValue.trim()==='Creative Services')n.nodeValue='Creative'}));
 const grid=f.querySelector('.pesec .formgrid');if(grid)grid.classList.add('pd-grid');
 const svc=find('Services');if(svc){const sub=svc.querySelector('.pesh .tiny');if(sub)sub.remove();pdServices(p,svc)}
 /* services sit directly under the client */
 const under=f.querySelector('.pd-clients')||f.querySelector('.pcrow')||f.querySelector('.pd-prod');
 if(svc&&under){svc.classList.add('pd-svc');under.after(svc)}
 /* one clear order: project (with client and services), team, access, brief, private, actions */
 const submit=f.querySelector('button[type=submit]');let end=submit;while(end&&end.parentElement!==f)end=end.parentElement;
 if(end){[find('Project'),team,find('Access Management'),find('Brief'),f.querySelector('.privbox')].forEach(s=>{if(s&&s!==end)f.insertBefore(s,end)})}
}
const _pdSm=ACT.projEdit;ACT.projEdit=pid=>{_pdSm(pid);try{pdSmart(pid)}catch(e){console.warn('[hub] project details',e)}};
const _pdSmF=FORM.projEdit;FORM.projEdit=(fd,pid)=>{const p=P(pid);
 if(p&&canEditProj(p)&&fd.has('coprod_marker')){const list=[...new Set(fd.getAll('coprod').map(v=>String(v).replace(/\s+/g,' ').trim()).filter(Boolean))];
  list.forEach(n=>{const known=S.users.some(u=>u.role==='client'&&String(u.company||'').toLowerCase()===n.toLowerCase());S.prodCos=S.prodCos||[];if(!known&&!S.prodCos.some(x=>x.toLowerCase()===n.toLowerCase()))S.prodCos.push(n)});
  if(list.length)p.coProds=list;else delete p.coProds}
 return _pdSmF(fd,pid)};
/* the cost agreed list now lives on the Deal page, next to the quotation */
const _pdMoney=TABS.money;TABS.money=p=>{const h=_pdMoney(p);try{return isStaff()&&canManage(p)?h+costSecHTML(p):h}catch(e){console.warn('[hub] cost agreed',e);return h}};
}
