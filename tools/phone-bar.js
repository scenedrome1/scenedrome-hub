/* SCENEDROME Hub · phone bottom bar, option 1 (28 Nov 2026)
   Staff on phones: Today · Projects · Inbox · More. Clients and partners keep
   their own bar. Every item drives the Hub's existing links, so permissions
   decide what appears under More. */
(function(){
  'use strict';
  var open='';
  var ICON={
    today:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.500 1.500M6.500 17.500 5 19"/>',
    projects:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M16 4v16M3 9h5M3 15h5M16 9h5M16 15h5"/>',
    inbox:'<path d="M3 13l3-8h12l3 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 13h5l1.500 3h5l1.500-3h5"/>',
    more:'<circle cx="5" cy="12" r="1.600"/><circle cx="12" cy="12" r="1.600"/><circle cx="19" cy="12" r="1.600"/>'
  };
  function svg(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICON[k]+'</svg>';}
  function links(){return Array.prototype.slice.call(document.querySelectorAll('.side .nav a'));}
  function isStaffNav(){return links().some(function(a){return a.textContent.trim().indexOf('Dashboard')===0;});}
  function txt(sel){var b=document.querySelector(sel);return b?b.textContent.trim():'';}
  function unread(){return txt('.bellwrap .badge');}
  function msgUnread(){return txt('.side .nav a[data-arg="messages"] .nbadge');}
  function total(a,b){var n=(parseInt(a,10)||0)+(parseInt(b,10)||0);var more=/\+/.test(a+b);return n?(n>99||more?Math.min(n,99)+'+':String(n)):'';}
  function avatar(){return document.querySelector('.side .nav a.navme .av')||document.querySelector('.side-foot .av');}
  function labelOf(a){var c=a.cloneNode(true);c.querySelectorAll('.nbadge,.av').forEach(function(x){x.remove();});return c.textContent.replace(/\s+/g,' ').trim();}
  function section(){
    var h=location.hash.replace('#/','').split('/')[0]||'home';
    if(h==='home')return 'today';
    if(h==='projects'||h==='project')return 'projects';
    if(h==='messages'||h==='dm'||h==='group')return 'inbox';
    return 'more';
  }
  function close(){open='';var s=document.getElementById('sd-sheet');if(s)s.remove();paint();}
  function go(hash){close();location.hash=hash;window.scrollTo(0,0);}
  function item(label,fn,extra){
    var b=document.createElement('button');b.type='button';b.className='sd-si';
    var t=document.createElement('span');t.textContent=label;b.appendChild(t);
    if(extra){var n=document.createElement('em');n.textContent=extra;b.appendChild(n);}
    b.addEventListener('click',function(e){e.stopPropagation();fn();});return b;
  }
  function sheet(kind){
    if(open===kind){close();return;}
    close();open=kind;
    var wrap=document.createElement('div');wrap.id='sd-sheet';
    wrap.addEventListener('click',function(e){if(e.target===wrap)close();});
    var box=document.createElement('div');box.className='sd-box';box.setAttribute('role','dialog');box.setAttribute('aria-label',kind==='inbox'?'Inbox':'More');
    if(kind==='inbox'){
      box.appendChild(item('Messages',function(){go('#/messages');},msgUnread()));
      box.appendChild(item('Notifications',function(){close();setTimeout(function(){var bell=document.querySelector('.top [data-act="bell"]');if(bell)bell.click();},60);},unread()));
    }else{
      links().forEach(function(a){
        var label=labelOf(a),me=a.classList.contains('navme')||a.getAttribute('data-arg')==='profile';
        if(/^(Dashboard|Projects|Messages)/.test(label)||!label)return;
        if(me){if(box.querySelector('.sd-me'))return;label='My profile';}
        var row=item(label,function(){close();a.click();window.scrollTo(0,0);},txt('.side .nav a[data-arg="'+a.getAttribute('data-arg')+'"] .nbadge'));
        if(me){row.classList.add('sd-me');var av=avatar();if(av)row.insertBefore(av.cloneNode(true),row.firstChild);}
        box.appendChild(row);
      });
      if(!box.querySelector('.sd-me'))
        box.appendChild(item('My profile',function(){go('#/profile');}));
    }
    wrap.appendChild(box);document.body.appendChild(wrap);paint();
    var first=box.querySelector('button');if(first)first.focus();
  }
  function build(){
    var nav=document.createElement('nav');nav.id='sd-bnav';nav.setAttribute('aria-label','Phone');
    [['today','Today'],['projects','Projects'],['inbox','Inbox'],['more','More']].forEach(function(d){
      var b=document.createElement('button');b.type='button';b.setAttribute('data-k',d[0]);
      b.innerHTML=svg(d[0])+'<span>'+d[1]+'</span>';
      b.addEventListener('click',function(e){e.stopPropagation();
        if(d[0]==='today')go('#/home');else if(d[0]==='projects')go('#/projects');else sheet(d[0]);});
      nav.appendChild(b);
    });
    return nav;
  }
  function paint(){
    var nav=document.getElementById('sd-bnav');if(!nav)return;
    var cur=open||section();
    nav.querySelectorAll('button').forEach(function(b){
      var on=b.getAttribute('data-k')===cur;
      if(b.classList.contains('on')!==on)b.classList.toggle('on',on);
      if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    });
    var more=nav.querySelector('[data-k="more"]'),av=avatar(),cur_av=more.querySelector('.av');
    if(av&&(!cur_av||cur_av.getAttribute('data-src')!==av.outerHTML)){var c=av.cloneNode(true);c.setAttribute('data-src',av.outerHTML);var old=cur_av||more.querySelector('svg');if(old)more.replaceChild(c,old);}
    var inbox=nav.querySelector('[data-k="inbox"]'),n=total(unread(),msgUnread()),em=inbox.querySelector('em');
    if(n){if(!em){em=document.createElement('em');inbox.appendChild(em);}if(em.textContent!==n)em.textContent=n;}else if(em)em.remove();
  }
  function ensure(){
    var use=isStaffNav(),nav=document.getElementById('sd-bnav');
    var root=document.documentElement;
    if(root.classList.contains('sd-has-bnav')!==use)root.classList.toggle('sd-has-bnav',use);
    if(!use){if(nav)nav.remove();var s=document.getElementById('sd-sheet');if(s)s.remove();open='';return;}
    if(!nav)document.body.appendChild(build());
    paint();
  }
  var q=false;
  new MutationObserver(function(){if(!q){q=true;requestAnimationFrame(function(){q=false;ensure();});}})
    .observe(document.documentElement,{childList:true,subtree:true,characterData:true});
  window.addEventListener('hashchange',function(){if(open)close();else paint();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&open)close();});
  ensure();
})();
