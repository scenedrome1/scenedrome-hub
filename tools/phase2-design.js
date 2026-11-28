/* SCENEDROME Hub · phase 2 · Settings → Design overview (28 Nov 2026)
   Read-only overview of the design elements in one place. A pen button
   reveals the existing UI Design pickers (studio-wide, unchanged). */
(function(){
  'use strict';
  var editing=false;
  var COLOURS=[['Background','--bg'],['Panel','--panel'],['Text','--text'],['Muted text','--muted'],['Gold accent','--gold'],['Gold light','--gold2'],['Good','--ok'],['Warning','--warn'],['Bad','--bad'],['Info','--info']];
  var SIZES=[['Button height','34 px (small 28 px)'],['Status chip height','22 px'],['Card header height','40 px'],['Corner radius (cards)','12 px'],['Corner radius (controls)','8 px'],['Spacing between cards','8 px'],['Touch target on phones','40 px minimum']];
  function cssVal(v){var x=getComputedStyle(document.documentElement).getPropertyValue(v).trim();return x||'not set';}
  function isSettings(){return location.hash.indexOf('#/settings')===0;}
  function pickerSec(){
    var hs=document.querySelectorAll('.sec .sh');
    for(var i=0;i<hs.length;i++){if(/UI Design/.test(hs[i].textContent))return hs[i].closest('.sec');}
    return null;
  }
  function paint(){
    var wrap=document.getElementById('sd-design');if(!wrap)return;
    wrap.classList.toggle('sd-editing',editing);
    var pen=wrap.querySelector('.sd-pen');
    if(pen){var lbl=editing?'Done':'✎ Edit';if(pen.textContent!==lbl){pen.textContent=lbl;pen.setAttribute('aria-pressed',String(editing));}}
    var ps=pickerSec();
    if(ps){ps.classList.toggle('sd-picker-off',!editing);
      if(editing&&ps.getBoundingClientRect().height<60){var h=ps.querySelector('.sh');if(h)h.click();}
    }
  }
  function build(){
    var wrap=document.createElement('section');
    wrap.id='sd-design';wrap.className='sec sd-design';
    var sw=COLOURS.map(function(c){
      return '<div class="sd-sw"><span class="sd-chipc" data-v="'+c[1]+'"></span><div><b>'+c[0]+'</b><small>'+c[1]+'</small></div></div>';
    }).join('');
    var sz=SIZES.map(function(s){return '<div class="sd-row"><span>'+s[0]+'</span><b>'+s[1]+'</b></div>';}).join('');
    wrap.innerHTML=
      '<div class="sh sd-dh"><span>Design overview</span><span class="sd-ro">Read only</span>'+
      '<button type="button" class="btn sm sd-pen" aria-pressed="false" aria-label="Edit design">✎ Edit</button></div>'+
      '<div class="sd-body"><div class="sd-grid">'+sw+'</div><div class="sd-sizes">'+sz+'</div>'+
      '<p class="sd-note">Pick styles for buttons, badges, menus, cards and filters with Edit. Changes apply to everyone in the studio.</p></div>';
    wrap.querySelector('.sd-pen').addEventListener('click',function(){editing=!editing;paint();});
    return wrap;
  }
  function paintSwatches(wrap){
    wrap.querySelectorAll('.sd-chipc').forEach(function(el){
      var v=cssVal(el.getAttribute('data-v'));
      var t=el.getAttribute('data-v')+' · '+v,sm=el.parentElement.querySelector('small');
      if(sm.textContent!==t){el.style.background=v;sm.textContent=t;}
    });
  }
  function ensure(){
    if(!isSettings())return;
    var first=document.querySelector('.sec');
    if(!first||!first.parentElement)return;
    var wrap=document.getElementById('sd-design');
    if(!wrap||!wrap.isConnected){wrap=build();first.parentElement.insertBefore(wrap,first);}
    paintSwatches(wrap);
    paint();
  }
  var q=false;
  new MutationObserver(function(){if(!q){q=true;requestAnimationFrame(function(){q=false;ensure();});}})
    .observe(document.documentElement,{childList:true,subtree:true});
  window.addEventListener('hashchange',function(){editing=false;setTimeout(ensure,50);});
  ensure();
})();
