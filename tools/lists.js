/* SCENEDROME Hub · drop-downs and handbook (28 Nov 2026)
   1. Lists of names are sorted A to Z. Ordered lists (status, priority, time,
      episode, size) are left alone. "Choose…" style entries stay on top and
      "Other" stays last.
   2. Fixed lists that save plain text get "Type your own…" as the first entry.
      Lists that come from the database do not.
   3. Handbook cards show their title only and open on tap. */
(function(){
  'use strict';
  var SORT={assign:1,crewAdd:1,checkWho:1,finLink:1,finShare:1,devHolder:1,kind:1,client:1,project:1,producer:1,assignee:1,channel:1,jobAdd:1,brandSet:1,job:1,dept:1,who:1,svcAdd:1,crAdd:1,crF:1,partner:1,cproj:1,cpAddProj:1,rmRoomSel:1,rmProj:1,op:1,finAdd:1,finProj:1,offFill:1,drf:1,owner:1,npType:1,peType:1,to:1,rvTkA:1,switchUser:1,prodHouse:1,line:1,role:1,roleAdd:1,projRole:1,method:1,delivery:1,via:1,purpose:1,type:1,drv:1,text:1,icon:1,sxIcon:1,room:1,rvTkP:0};
  var FREE={method:1,delivery:1,via:1,purpose:1,kind:1,channel:1,dept:1,role:1,type:1,drv:1,crF:1,crAdd:1,when:1};
  var TOP=/^\s*(—|-|\+|＋|\(|choose|select|pick|add\b|assign|unassigned|none|not\b|later|all\b|whole|library|same as|default|any\b|internal)/i;
  var LAST=/^\s*other\b/i;
  var CUSTOM='__sd_custom';
  function keyOf(s){return s.getAttribute('name')||s.getAttribute('data-change')||(/^rvTk/.test(s.id)?s.id:'');}
  function isTop(o){return o.value===''||o.value==='__add'||TOP.test(o.textContent);}
  function freeText(s,k){
    if(!FREE[k])return false;
    var n=0,i,o;
    for(i=0;i<s.options.length;i++){
      o=s.options[i];if(o.value===CUSTOM||o.value==='')continue;
      if(o.value==='__add')return false;
      if(o.hasAttribute('value')&&o.value!==o.textContent.trim())return false;
      n++;
    }
    if(!n)return false;
    var text=s.textContent;
    /* "role", "type" and "drv" are shared names: only the plain-text lists */
    if(k==='role')return /Freelancer|Taxi/.test(text)&&/Rental|Taxi/.test(text);
    if(k==='type')return /Annual leave/.test(text);
    if(k==='drv')return /Taxi/.test(text);
    return true;
  }
  function sortInto(parent){
    var opts=Array.prototype.filter.call(parent.children,function(c){return c.tagName==='OPTION'&&c.value!==CUSTOM;});
    if(opts.length<3)return;
    var top=[],mid=[],last=[];
    opts.forEach(function(o){(isTop(o)?top:LAST.test(o.textContent)?last:mid).push(o);});
    mid.sort(function(a,b){return a.textContent.trim().localeCompare(b.textContent.trim(),undefined,{numeric:true,sensitivity:'base'});});
    var want=top.concat(mid,last);
    if(want.every(function(o,i){return o===opts[i];}))return;
    want.forEach(function(o){parent.appendChild(o);});
  }
  function tidy(s){
    if(s===document.activeElement&&s.dataset.sdBusy)return;
    var k=keyOf(s);if(!k)return;
    var chosen=s.options[s.selectedIndex]||null;
    var free=freeText(s,k);
    if(SORT[k]){sortInto(s);Array.prototype.forEach.call(s.querySelectorAll('optgroup'),sortInto);}
    if(free){
      var c=s.querySelector('option[value="'+CUSTOM+'"]');
      if(!c){c=document.createElement('option');c.value=CUSTOM;c.textContent='✎ Type your own…';}
      if(s.firstElementChild!==c)s.insertBefore(c,s.firstElementChild);
    }
    if(chosen&&chosen.value!==CUSTOM&&s.options[s.selectedIndex]!==chosen)chosen.selected=true;
    if(free&&s.options[s.selectedIndex]&&s.options[s.selectedIndex].value===CUSTOM&&s.options.length>1)s.selectedIndex=1;
    if(free&&s.options[s.selectedIndex])s.setAttribute('data-sd-last',s.options[s.selectedIndex].value);
  }
  function ask(sel){
    var old=document.getElementById('sd-ask');if(old)old.remove();
    var w=document.createElement('div');w.id='sd-ask';
    var f=document.createElement('form');f.setAttribute('role','dialog');f.setAttribute('aria-label','Type your own');
    var i=document.createElement('input');i.type='text';i.maxLength=60;i.placeholder='Type your own';i.setAttribute('aria-label','Type your own');
    var row=document.createElement('div');
    var no=document.createElement('button');no.type='button';no.textContent='Cancel';
    var ok=document.createElement('button');ok.type='submit';ok.textContent='Add';ok.className='sd-ok';
    row.appendChild(no);row.appendChild(ok);f.appendChild(i);f.appendChild(row);w.appendChild(f);
    function close(){w.remove();if(sel.isConnected)sel.focus();}
    no.addEventListener('click',close);
    w.addEventListener('click',function(e){e.stopPropagation();if(e.target===w)close();});
    w.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation();close();}});
    f.addEventListener('submit',function(e){
      e.preventDefault();e.stopPropagation();
      var v=i.value.replace(/\s+/g,' ').trim();if(!v||v===CUSTOM){i.focus();return;}
      if(!sel.isConnected){close();return;}
      var o=Array.prototype.filter.call(sel.options,function(x){return x.textContent.trim().toLowerCase()===v.toLowerCase();})[0];
      if(!o){o=document.createElement('option');o.textContent=v;sel.appendChild(o);}
      o.selected=true;close();
      sel.dispatchEvent(new Event('input',{bubbles:true}));sel.dispatchEvent(new Event('change',{bubbles:true}));
    });
    document.body.appendChild(w);i.focus();
  }
  /* catch "Type your own" before the Hub sees the change */
  window.addEventListener('change',function(e){
    var s=e.target;if(!s||s.tagName!=='SELECT')return;
    if(s.value!==CUSTOM){if(s.querySelector('option[value="'+CUSTOM+'"]'))s.setAttribute('data-sd-last',s.value);return;}
    e.stopImmediatePropagation();e.preventDefault();
    var last=s.getAttribute('data-sd-last');
    if(last!==null)s.value=last;else s.selectedIndex=Math.min(1,s.options.length-1);
    ask(s);
  },true);

  /* handbook: title only, open on tap */
  var opened={};
  function titleOf(c){var h=c.firstElementChild;return h?location.hash+'|'+(h.querySelector('h3,h2,b')||h).textContent.trim():'';}
  function handbook(){
    if(location.hash.indexOf('#/handbook')!==0)return;
    document.querySelectorAll('.content .card').forEach(function(c){
      if(c.parentElement.closest('.content .card')||c.children.length<2)return;
      var h=c.firstElementChild;if(!(h.matches('h2,h3')||h.querySelector('h2,h3,b')))return;
      var k=titleOf(c),on=!!opened[k];
      if(!c.classList.contains('sd-acc'))c.classList.add('sd-acc');
      if(c.classList.contains('sd-open')!==on)c.classList.toggle('sd-open',on);
      if(h.getAttribute('data-sd-head')!==String(on)){h.setAttribute('data-sd-head',String(on));h.setAttribute('role','button');h.setAttribute('tabindex','0');h.setAttribute('aria-expanded',String(on));}
    });
  }
  function toggle(h){var c=h.parentElement,k=titleOf(c);opened[k]=!opened[k];handbook();}
  document.addEventListener('click',function(e){
    var h=e.target.closest&&e.target.closest('.sd-acc>[data-sd-head]');
    if(h&&!e.target.closest('a[data-act],button,input,select'))toggle(h);
  });
  document.addEventListener('keydown',function(e){
    if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('.sd-acc>[data-sd-head]')){e.preventDefault();e.stopPropagation();toggle(e.target);}
  },true);

  var queued=false;
  function pass(){queued=false;var l=document.getElementsByTagName('select');for(var i=0;i<l.length;i++)tidy(l[i]);handbook();}
  new MutationObserver(function(){if(!queued){queued=true;Promise.resolve().then(pass);}})
    .observe(document.documentElement,{childList:true,subtree:true});
  window.addEventListener('hashchange',function(){setTimeout(pass,30);});
  pass();
})();
