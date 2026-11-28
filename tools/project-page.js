/* SCENEDROME Hub · project page (28 Nov 2026)
   1. Phones: the section tabs work as a drop-down (the Hub's own tab links,
      only restyled, so permissions and routing are unchanged).
   2. Tap or click the header image to change it, using the Hub's own upload
      action. Shown only to people who can manage the project. */
(function(){
  'use strict';
  var root=document.documentElement;
  function phone(){return window.matchMedia('(max-width:860px)').matches;}
  function setOpen(v){
    if(root.classList.contains('sd-tabs-open')!==v)root.classList.toggle('sd-tabs-open',v);
    var on=document.querySelector('.ptabs2 a.on:not([data-arg="overview"]),.ptabs>a[data-act="ptab"].on');if(on)on.setAttribute('aria-expanded',String(v));
  }
  function head(){return document.querySelector('.content .phead');}
  function manageable(h){return !!(h&&(h.getAttribute('data-pid')||h.querySelector('[data-act="projEdit"]')));}
  function pid(h){var b=h.querySelector('[data-act="projEdit"]');return h.getAttribute('data-pid')||(b&&b.getAttribute('data-arg'));}
  function pick(h){
    var old=document.getElementById('sd-cover-input');if(old)old.remove();
    var i=document.createElement('input');i.type='file';i.accept='image/*';i.id='sd-cover-input';i.hidden=true;
    i.setAttribute('data-change','posterUp');i.setAttribute('data-arg',pid(h));
    document.body.appendChild(i);i.click();
  }
  document.addEventListener('click',function(e){
    var t=e.target;if(!t||!t.closest)return;
    var cover=t.closest('.phead>.sd-cover');
    if(cover){var h=head();if(manageable(h)){e.preventDefault();e.stopPropagation();pick(h);}return;}
    if(!phone())return;
    var a=t.closest('.ptabs2 a,.ptabs>a[data-act="ptab"]'),open=root.classList.contains('sd-tabs-open');
    if(a&&a.getAttribute('data-arg')==='overview'&&a.closest('.ptabs2')){setOpen(false);return;}
    if(a&&a.classList.contains('on')){e.preventDefault();e.stopPropagation();setOpen(!open);return;}
    if(!a&&t.classList.contains('ptabs2')&&!t.querySelector(':scope>a.on:not([data-arg="overview"])')){e.preventDefault();e.stopPropagation();setOpen(!open);return;}
    if(open)setOpen(false);
  },true);
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape')setOpen(false);
    if((e.key==='Enter'||e.key===' ')&&e.target.classList&&e.target.classList.contains('sd-cover')){e.preventDefault();e.target.click();}
  });
  window.addEventListener('hashchange',function(){setOpen(false);});
  function ensure(){
    var h=head();if(!h)return;
    var st=h.querySelector(':scope>.pstag');
    if(st&&manageable(h)&&st.getAttribute('data-act')!=='pstOpen'){st.setAttribute('data-act','pstOpen');st.setAttribute('data-arg',pid(h));st.setAttribute('tabindex','0');st.setAttribute('role','button');st.title='Change the project status';}
    var img=h.querySelector(':scope>img.pposter'),add=h.querySelector(':scope>.sd-cover-new'),can=manageable(h);
    if(img){
      if(add)add.remove();
      if(can&&!img.classList.contains('sd-cover')){img.classList.add('sd-cover');img.setAttribute('tabindex','0');img.setAttribute('role','button');img.setAttribute('aria-label','Change project image');img.title='Change project image';}
    }else if(can&&!add){
      var b=document.createElement('span');b.className='sd-cover sd-cover-new';b.setAttribute('tabindex','0');b.setAttribute('role','button');
      b.setAttribute('aria-label','Add project image');b.textContent='+';h.insertBefore(b,h.firstChild);
    }
  }
  /* overview: fewer figures, and the Review box folds its contents */
  var openLib={};
  function libKey(c){return (c.getAttribute('data-mlctx')||'').split('|')[0];}
  function overview(){
    document.querySelectorAll('.content .bdg .bc').forEach(function(c){
      var l=c.querySelector('span');
      if(l&&/^(delivered|unscheduled)$/i.test(l.textContent.trim())&&!c.classList.contains('sd-hide'))c.classList.add('sd-hide');
    });
    document.querySelectorAll('.content .mlsec .mllib').forEach(function(c){
      var count=null,head=null;
      Array.prototype.forEach.call(c.children,function(k){
        if(k.querySelector(':scope>.right>[data-act^="ml"]'))head=k;
        else if(k.classList.contains('tiny')&&/folders? .*assets?/.test(k.textContent))count=k;
      });
      if(!head||!count)return;
      if(!head.classList.contains('sd-mlhead'))head.classList.add('sd-mlhead');
      if(!count.classList.contains('sd-mlcount')){count.classList.add('sd-mlcount');count.setAttribute('tabindex','0');count.setAttribute('role','button');}
      var on=!!openLib[libKey(c)];
      if(c.classList.contains('sd-open')!==on){c.classList.toggle('sd-open',on);count.setAttribute('aria-expanded',String(on));}
    });
  }
  document.addEventListener('click',function(e){
    var t=e.target;if(!t||!t.closest)return;
    var c=t.closest('.content .mlsec .mllib');if(!c||!c.querySelector(':scope>.sd-mlcount'))return;
    var k=libKey(c);
    if(t.closest('.sd-mlhead [data-act="mlMenu"]'))openLib[k]=true;
    else if(t===c||t.closest('.sd-mlcount'))openLib[k]=!openLib[k];
    else return;
    overview();
  },true);
  document.addEventListener('keydown',function(e){
    if((e.key==='Enter'||e.key===' ')&&e.target.classList&&e.target.classList.contains('sd-mlcount')){e.preventDefault();e.stopPropagation();e.target.click();}
  },true);
  var queued=false;
  new MutationObserver(function(){if(!queued){queued=true;Promise.resolve().then(function(){queued=false;ensure();overview();});}})
    .observe(root,{childList:true,subtree:true});
  ensure();overview();
})();
