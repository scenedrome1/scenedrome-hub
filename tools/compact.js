/* SCENEDROME Hub · compact pass (28 Nov 2026)
   1. Forms: the field title sits inside the box and moves up once there is
      content. Only attributes are added, so the Hub's renderer stays in charge.
   2. Hides plain descriptions. Text about money, access, visibility or
      deleting is deliberately not listed. Nothing is deleted. */
(function(){
  'use strict';
  var HIDE=["(English keeps Headings and Body fonts)", "1 point per 1,000 EGP created together · 50 poin", "A day can hold scenes from any episode; an episo", "A small chat at the bottom right of every page (", "Access starts from the job title’s defaults — op", "Add a photo and a short bio in My profile.", "Add new ones from a project’s Money tab", "Add the plan so the expected cost can be counted", "Add the starting salary so months can be counted", "Add your edit suites and grading rooms — you can", "Assign to — one or more in-house people on the p", "Body text looks like this — readable at small si", "Buttons, icon buttons, chips, cards, fields, tab", "Changes apply to everyone in the studio instantl", "Choose which project details each type", "Chrome or Edge: the install icon in the address ", "Client side or in-house — ticked roles are print", "Clients always see the project cover. Everything", "Colours, fonts, logo", "Director, show producers or any title — each per", "Directors, producers, line & post producers, exe", "Drop files or whole folders here · drag to organ", "Each person gets what their role on this project", "Each project the studio linked them to, the titl", "Each service becomes a line in the Quotation ite", "Edit suites and grading rooms. Producers and edi", "Every drive, card and device linked to this proj", "Every service added to the deal is listed here —", "Every service the studio offers and every extra ", "Everyone in-house sees each other here and in Me", "Everything here changes the whole", "Figures are hidden. Press", "Folders open full screen", "Footage, masters and anything over 50 MB stay on", "Footage, masters and big files stay on Frame.io,", "Freelancers are paid per cost agreed. Partner st", "From your Clients list — add the company there f", "Graded-film tones. Each area keeps its colour on", "If you blocked them: long-press the app icon → A", "It starts with three steps (Brief, Work, Deliver", "Jobs, scenarios and how the studio works", "Lines are in their own currencies — the total is", "Linking a Cashflow project to a portal project f", "Live status from the studio — updates as the wor", "Messages about this episode", "Messages and the bell tell you when something ne", "Monthly fees — each applies from its date. Add a", "New person — their Hub account is created now.", "New uploads can be downloaded", "On iPhone, notifications work from the installed", "On offers show as cards on their dashboard. With", "One card per client company", "One sheet for the whole look: colours, fonts and", "Open a client for their relationship page — eval", "Open an episode for its status, checkpoints,", "Ordered by the project’s delivery date, then by ", "Panels, lists and pop-ups follow the same shapes", "Pick a style for each part of the interface", "Pick styles for buttons, badges, menus", "Proxies are made on the studio’s internal storag", "Put the Hub on your home screen", "Quotation and money come from the owner’s Cashfl", "Quotations, contracts and invoices for this deal", "Rank combines these with the money created toget", "Requests never change the books by themselves — ", "Revision data for the team — the spec to export ", "Roles change from project to project. The editin", "Runtime counts the selected version of each", "Saved to your account on every device", "Send this to the person. It works once and expir", "Set in ⋯ → Project settings.", "Shooting-days report — days, scenes, durations a", "Shots are named and numbered by the editing team", "Sound is requested from each scene (▸ on its row", "Starter flows per format — you’ll share the deta", "Studio-wide look and configuration", "The client will see this project on their dashbo", "The exact Cashflow app inside the Hub", "The people this review is sent to are told when ", "This copies a summary of your Cashflow into the ", "This line is already in the Cashflow — saving se", "Tick the project details each type includes. Unt", "Tip: drag a clip onto another clip to stack it a", "To add a version, use “New version” on the file ", "Type what was paid each month. Grey number = wha", "Upload fonts that have a", "What each role can do on this project", "What each role receives unless a person changes ", "What happens, who does it, and what the portal d", "What reaches you — set for your role (", "When a project is delivered the portal adds a ca", "— 25 fps; typing hhmmss, mmss or ss still works", "— the selected one is the one calculated", "“Record” writes the entry into the matching Cash", "“Scan a drive” reads the folder you pick — file ", "🔔 Get these on this device, even when the Hub is", "The studio Cashflow, live from every"];
  var SKIP={checkbox:1,radio:1,file:1,color:1,range:1,hidden:1,submit:1,button:1};
  var UP={date:1,time:1,month:1,week:1,'datetime-local':1};
  function field(label){
    var ctr=label.querySelectorAll('input,select,textarea');
    if(ctr.length!==1||SKIP[ctr[0].type])return null;
    var kids=label.children,text='';
    for(var i=0;i<kids.length;i++){var k=kids[i];if(k===ctr[0]||k.matches('.sd-pw,.sd-caps,datalist'))continue;
      if(!/^(SPAN|SMALL)$/.test(k.tagName)||k.querySelector('input,select,textarea,a,button'))return null;}
    for(var n=label.firstChild;n;n=n.nextSibling){
      if(n.nodeType===3)text+=n.nodeValue;
      else if(n.nodeType===1&&n!==ctr[0]&&/^(SPAN|SMALL)$/.test(n.tagName)&&!n.matches('.sd-pw,.sd-caps'))text+=' '+n.textContent+' ';
    }
    text=text.replace(/\s+/g,' ').trim();
    return text&&text.length<=46?{el:ctr[0],text:text}:null;
  }
  /* a drop-down with a choice shows the choice instead of its title */
  function filled(l,el){var on=el.value!=='';if(l.classList.contains('sd-filled')!==on)l.classList.toggle('sd-filled',on);}
  document.addEventListener('change',function(e){var el=e.target;if(el&&el.tagName==='SELECT'){var l=el.closest('label.sd-fl');if(l)filled(l,el);}},true);
  function forms(){
    var ls=document.getElementsByTagName('label');
    for(var i=0;i<ls.length;i++){
      var l=ls[i],f=field(l);
      if(!f)continue;
      var el=f.el,up=el.tagName==='SELECT'||UP[el.type]===1;
      if(l.getAttribute('data-fl')!==f.text)l.setAttribute('data-fl',f.text);
      if(!l.classList.contains('sd-fl'))l.classList.add('sd-fl');
      if(up&&!l.classList.contains('sd-up'))l.classList.add('sd-up');
      if(el.tagName==='SELECT')filled(l,el);
      if(el.tagName!=='SELECT'&&!el.hasAttribute('placeholder'))el.setAttribute('placeholder',' ');
    }
  }
  function notes(){
    var es=document.querySelectorAll('.content .muted,.content .faint,.content .tiny,.content p,#modal .muted,#modal .faint,#modal .tiny,#modal p');
    for(var i=0;i<es.length;i++){
      var e=es[i],t=e.textContent.replace(/\s+/g,' ').trim();
      if(t.length<20||t.length>520||e.querySelector('input,select,textarea,button,.btn'))continue;
      for(var j=0;j<HIDE.length;j++)if(t.indexOf(HIDE[j])===0){if(!e.classList.contains('sd-hide'))e.classList.add('sd-hide');break;}
    }
  }
  /* a page title already in the top bar is not repeated in the card below */
  function titles(){
    var top=document.querySelector('.top h2');if(!top)return;
    var name=top.textContent.trim().toLowerCase();
    document.querySelectorAll('.content .hello h1').forEach(function(h){
      var own='';for(var n=h.firstChild;n;n=n.nextSibling)if(n.nodeType===3)own+=n.nodeValue;
      if(own.trim().toLowerCase()!==name)return;
      if(!h.classList.contains('sd-title-dup'))h.classList.add('sd-title-dup');
      var card=h.closest('.hello');
      if(card&&!card.querySelector('a,button,input,select,.chip,img')&&!card.classList.contains('sd-hide'))card.classList.add('sd-hide');
    });
  }
  /* notification tip, Quick chat switch and the Cashflow card sit at the end of their page */
  function bottom(){
    var found=[];
    var tip=document.querySelector('.pushtip');if(tip)found.push(tip);
    var qc=document.querySelector('.content input[data-change="qcToggle"]');if(qc)found.push(qc.closest('.card'));
    if(location.hash.indexOf('#/finance')===0){
      var cf=document.querySelector('.content [data-act="cfOpen"]'),card=cf&&cf.closest('.card');
      if(card&&!card.querySelector('table,.kpi,.sec'))found.push(card);
    }
    found.forEach(function(e){if(e&&!e.classList.contains('sd-bottom'))e.classList.add('sd-bottom');});
  }
  /* a header card left holding only buttons loses its card frame */
  function bare(){
    document.querySelectorAll('.content .hello').forEach(function(h){
      var c=h.cloneNode(true);
      c.querySelectorAll('a.btn,button,.sd-title-dup,.sd-hide').forEach(function(x){x.remove();});
      var empty=!c.textContent.trim()&&!c.querySelector('input,select,img,.chip')&&!!h.querySelector('a.btn,button');
      if(h.classList.contains('sd-bare')!==empty)h.classList.toggle('sd-bare',empty);
    });
  }
  /* "Recent changes" is a button that opens the log in a pop-up */
  function logs(){
    document.querySelectorAll('.content .sec-title').forEach(function(t){
      var h=t.querySelector('h2');if(!h||h.textContent.trim()!=='Recent changes')return;
      if(!t.classList.contains('sd-logbtn'))t.classList.add('sd-logbtn');
      if(h.getAttribute('role')!=='button'){h.setAttribute('role','button');h.setAttribute('tabindex','0');h.setAttribute('aria-haspopup','dialog');}
    });
  }
  function closeLog(){var p=document.getElementById('sd-logpop');if(p){p.remove();var b=document.querySelector('.sd-logbtn h2');if(b)b.focus();}}
  function openLog(title){
    var card=title.nextElementSibling;if(!card)return;
    closeLog();
    var w=document.createElement('div');w.id='sd-logpop';
    var box=document.createElement('div');box.className='sd-logbox';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Recent changes');
    var head=document.createElement('div');head.className='sd-loghead';
    var b=document.createElement('b');b.textContent='Recent changes';
    var x=document.createElement('button');x.type='button';x.className='sd-logx';x.setAttribute('aria-label','Close');x.textContent='\u2715';x.addEventListener('click',closeLog);
    head.appendChild(b);head.appendChild(x);box.appendChild(head);
    var body=document.createElement('div');body.className='sd-logbody';
    Array.prototype.forEach.call(card.childNodes,function(n){body.appendChild(n.cloneNode(true));});
    body.querySelectorAll('.sd-hide').forEach(function(e){e.classList.remove('sd-hide');});
    box.appendChild(body);w.appendChild(box);
    w.addEventListener('click',function(e){if(e.target===w)closeLog();});
    document.body.appendChild(w);x.focus();
  }
  document.addEventListener('click',function(e){var h=e.target.closest&&e.target.closest('.sd-logbtn h2');if(h){e.preventDefault();openLog(h.parentElement);}});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape')closeLog();
    if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('.sd-logbtn h2')){e.preventDefault();openLog(e.target.parentElement);}
  });
  window.addEventListener('hashchange',closeLog);
  var queued=false;
  function pass(){queued=false;forms();notes();titles();bottom();bare();logs();}
  new MutationObserver(function(){if(!queued){queued=true;Promise.resolve().then(pass);}})
    .observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','placeholder','data-fl']});
  pass();
})();
