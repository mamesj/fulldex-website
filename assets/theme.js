/* Light or dark: the button in the header switches, and the choice is kept for next time. */
(function(){
  var root=document.documentElement;
  function set(t){if(t==='light')root.setAttribute('data-theme','light');else root.removeAttribute('data-theme');
    var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='light'?'#eef3f8':'#0d141b');
    document.querySelectorAll('.themebtn').forEach(function(b){b.setAttribute('aria-pressed',t==='light'?'true':'false');b.setAttribute('aria-label',t==='light'?'Switch to dark':'Switch to light')})}
  var cur='dark';try{cur=localStorage.getItem('fd-theme')||'dark'}catch(e){}
  set(cur);
  document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.themebtn');if(!b)return;
    cur=root.getAttribute('data-theme')==='light'?'dark':'light';set(cur);try{localStorage.setItem('fd-theme',cur)}catch(e){}});
})();
