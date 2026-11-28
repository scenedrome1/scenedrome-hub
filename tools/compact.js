/* SCENEDROME Hub · compact pass (28 Nov 2026)
   1. Forms: the field title sits inside the box and moves up once there is
      content. Only attributes are added, so the Hub's renderer stays in charge.
   2. Hides plain descriptions. Text about money, access, visibility or
      deleting is deliberately not listed. Nothing is deleted. */
(function(){
  'use strict';
  var HIDE=['One card per client company','When a project is delivered the portal adds','A small chat at the bottom right','Put the Hub on your home screen','Drop files or whole folders here','Proxies live here','Edit suites and grading rooms. Producers','Tap an empty slot to request it','Every service the studio offers','Choose which project details each type','Jobs, scenarios and how the studio works','“Scan a drive” reads the folder'];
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
  function forms(){
    var ls=document.getElementsByTagName('label');
    for(var i=0;i<ls.length;i++){
      var l=ls[i],f=field(l);
      if(!f)continue;
      var el=f.el,up=el.tagName==='SELECT'||UP[el.type]===1;
      if(l.getAttribute('data-fl')!==f.text)l.setAttribute('data-fl',f.text);
      if(!l.classList.contains('sd-fl'))l.classList.add('sd-fl');
      if(up&&!l.classList.contains('sd-up'))l.classList.add('sd-up');
      if(el.tagName!=='SELECT'&&!el.hasAttribute('placeholder'))el.setAttribute('placeholder',' ');
    }
  }
  function notes(){
    var es=document.querySelectorAll('.content .muted,.content .faint,.content .tiny,.content p');
    for(var i=0;i<es.length;i++){
      var e=es[i],t=e.textContent.replace(/\s+/g,' ').trim();
      if(t.length<20||t.length>420||e.querySelector('input,select,textarea,button,.btn'))continue;
      for(var j=0;j<HIDE.length;j++)if(t.indexOf(HIDE[j])===0){if(!e.classList.contains('sd-hide'))e.classList.add('sd-hide');break;}
    }
  }
  var queued=false;
  function pass(){queued=false;forms();notes();}
  new MutationObserver(function(){if(!queued){queued=true;Promise.resolve().then(pass);}})
    .observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','placeholder','data-fl']});
  pass();
})();
