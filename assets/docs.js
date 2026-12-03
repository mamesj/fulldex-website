/* Docs search: everything in the docs, searched in your browser (docs/search.json). */
(function(){
  var IDX=null,loading=null;
  function load(){if(IDX)return Promise.resolve(IDX);if(loading)return loading;
    loading=fetch('/docs/search.json').then(function(r){return r.json()}).then(function(d){IDX=d.map(function(e){e.lt=(e.t+' '+e.s).toLowerCase();e.lx=e.x.toLowerCase();return e});return IDX}).catch(function(){IDX=[];return IDX});return loading}
  function esc(s){return s.replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function mark(s,terms){var h=esc(s);terms.forEach(function(t){if(t.length<2)return;h=h.replace(new RegExp('('+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','ig'),'<mark>$1</mark>')});return h}
  function snip(e,terms){var x=e.x,lx=e.lx,i=-1;for(var k=0;k<terms.length&&i<0;k++)i=lx.indexOf(terms[k]);
    if(i<0)return x.slice(0,140)+(x.length>140?'...':'');var a=Math.max(0,i-60),b=Math.min(x.length,i+100);return (a?'...':'')+x.slice(a,b)+(b<x.length?'...':'')}
  function search(q){var terms=q.toLowerCase().split(/\s+/).filter(Boolean);if(!terms.length)return[];
    var out=[];IDX.forEach(function(e){var sc=0;for(var i=0;i<terms.length;i++){var t=terms[i],inT=e.lt.indexOf(t)>=0,inX=e.lx.indexOf(t)>=0;if(!inT&&!inX)return;sc+=inT?10:1;if(inX)sc+=Math.min(3,e.lx.split(t).length-1)*.3}
      out.push({e:e,sc:sc})});out.sort(function(a,b){return b.sc-a.sc});return out.slice(0,12).map(function(o){return o.e})}
  document.querySelectorAll('[data-search]').forEach(function(box){
    var input=box.querySelector('input'),res=box.querySelector('.results'),pages=document.querySelector('.side nav.pages'),sel=-1;
    function render(){var q=input.value.trim();if(!q){res.innerHTML='';res.hidden=true;if(pages)pages.hidden=false;return}
      load().then(function(){var r=search(q),terms=q.toLowerCase().split(/\s+/).filter(Boolean);sel=-1;res.hidden=false;if(pages)pages.hidden=true;
        res.innerHTML=r.length?r.map(function(e){return '<a href="'+e.u+'"><b>'+mark(e.t+(e.s&&e.s!==e.t?': '+e.s:''),terms)+'</b><span>'+mark(snip(e,terms),terms)+'</span></a>'}).join(''):'<p class="none">Nothing found for "'+esc(q)+'". Try fewer words, or ask on the Discord.</p>'})}
    input.addEventListener('focus',load);
    input.addEventListener('input',render);
    input.addEventListener('keydown',function(ev){var as=res.querySelectorAll('a');if(!as.length)return;
      if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();sel=(sel+(ev.key==='ArrowDown'?1:-1)+as.length)%as.length;as.forEach(function(a,i){a.classList.toggle('on',i===sel)});as[sel].scrollIntoView({block:'nearest'})}
      else if(ev.key==='Enter'){ev.preventDefault();location.href=as[Math.max(0,sel)].getAttribute('href')}
      else if(ev.key==='Escape'){input.value='';render()}});
    try{var q=new URLSearchParams(location.search).get('q');if(q&&box.hasAttribute('data-main')){input.value=q;render()}}catch(e){}
  });
  document.addEventListener('keydown',function(e){if(e.key==='/'&&!/input|textarea/i.test((document.activeElement||{}).tagName||'')){var i=document.querySelector('[data-search] input');if(i){e.preventDefault();i.focus()}}});
  var tg=document.querySelector('.sidetoggle');if(tg)tg.addEventListener('click',function(){var s=document.querySelector('.side');var o=s.classList.toggle('open');tg.setAttribute('aria-expanded',o?'true':'false');tg.textContent=o?'Hide the pages':'All pages'});
})();
