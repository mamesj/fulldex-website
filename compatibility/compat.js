/* Compatibility: the table's filters, and the ROM check (read in the browser; nothing is uploaded). */
(function(){
  var $=function(id){return document.getElementById(id)};
  /* ---------- filters ---------- */
  var F={sys:'',kind:''},rows=[].slice.call(document.querySelectorAll('#compat tbody tr'));
  function apply(){var q=$('q').value.trim().toLowerCase(),n=0;
    rows.forEach(function(r){var ok=(!F.sys||r.dataset.sys===F.sys)&&(!F.kind||r.dataset.kind===F.kind)&&(!q||r.textContent.toLowerCase().indexOf(q)>=0);r.hidden=!ok;if(ok)n++});
    $('count').textContent=n+(n===1?' game or hack':' games and hacks')+' shown'}
  document.querySelectorAll('.chip[data-f]').forEach(function(b){b.addEventListener('click',function(){F[b.dataset.f]=b.dataset.v;
    document.querySelectorAll('.chip[data-f="'+b.dataset.f+'"]').forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false')});apply()})});
  $('q').addEventListener('input',apply);apply();

  /* ---------- ROM check ---------- */
  var DS={IRE:'Black 2',IRD:'White 2',IRB:'Black',IRA:'White',IPK:'HeartGold',IPG:'SoulSilver',CPU:'Platinum',ADA:'Diamond',APA:'Pearl'};
  var DSX={IMWE:'Boundless Black 2 (a ROM hack of Black 2)'};
  var GBA={AXV:'Ruby',AXP:'Sapphire',BPE:'Emerald',BPR:'FireRed',BPG:'LeafGreen'};
  var REG={E:'USA',O:'USA and Europe',P:'Europe',D:'Germany',F:'France',I:'Italy',S:'Spain',J:'Japan',K:'Korea',U:'Australia'};
  var N3={'000400000011C400':'Omega Ruby','000400000011C500':'Alpha Sapphire','0004000000055D00':'X','0004000000055E00':'Y','00040000001B5000':'Ultra Sun','00040000001B5100':'Ultra Moon','0004000000164800':'Sun','0004000000175E00':'Moon'};
  var DATA=null;function data(){return DATA?Promise.resolve(DATA):fetch('/compatibility/romcheck.json').then(function(r){return r.json()}).then(function(d){DATA=d;return d})}
  var T=new Uint32Array(256);for(var i=0;i<256;i++){var c=i;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;T[i]=c>>>0}
  function crc(c,b){c=~c;for(var i=0;i<b.length;i++)c=T[(c^b[i])&255]^(c>>>8);return ~c>>>0}
  function hex(n,w){return ('00000000'+n.toString(16).toUpperCase()).slice(-(w||8))}
  function ascii(b,o,n){var s='';for(var i=0;i<n;i++){var c=b[o+i];if(c>=32&&c<127)s+=String.fromCharCode(c)}return s.trim()}
  function esc(s){return String(s).replace(/[&<>]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;'}[c]})}
  function mb(n){return n>=1073741824?(n/1073741824).toFixed(2)+' GB':Math.round(n/1048576)+' MB'}
  function show(title,sub,dl){$('out').classList.add('on');$('r-title').textContent=title;$('r-sub').innerHTML=sub||'';
    $('r-dl').innerHTML=(dl||[]).map(function(p){return '<dt>'+esc(p[0])+'</dt><dd>'+esc(p[1])+'</dd>'}).join('')}
  function prog(f){$('r-bar').style.display=f==null?'none':'block';$('r-bar').firstChild.style.width=((f||0)*100)+'%'}
  function head(file,n){return file.slice(0,n).arrayBuffer().then(function(b){return new Uint8Array(b)})}
  function crcFile(file){var off=0,c=0,CH=8<<20;return new Promise(function(res,rej){(function next(){if(off>=file.size){prog(1);return res(c)}
      file.slice(off,off+CH).arrayBuffer().then(function(b){c=crc(c,new Uint8Array(b));off+=CH;prog(off/file.size);setTimeout(next,0)},rej)})()})}
  function check(file){if(!file)return;prog(0);show('Reading '+file.name+'...','',[]);
    head(file,0x200).then(function(h){
      var isNcsd=ascii(h,0x100,4)==='NCSD',isGba=h[0xB2]===0x96,isNds=!isNcsd&&!isGba&&(/\.(nds|srl)$/i.test(file.name)||(h[0x15C]===0x56&&h[0x15D]===0xCF));
      if(isNcsd)return n3(file,h);
      if(isGba)return gba(file,h);
      if(isNds)return nds(file,h);
      prog(null);show('Not a DS, GBA or 3DS ROM','This doesn’t look like a ROM FullDex plays. A compressed <code>.zcci</code> is unpacked by FullDex itself; a <code>.cia</code> isn’t played.',[['File',file.name],['Size',mb(file.size)]]);
    }).catch(function(){prog(null);show('Couldn’t read that file','Try choosing it again.',[])})}
  function nds(file,h){var code=ascii(h,0x0C,4),rev=h[0x1E],title=ascii(h,0,12),g=DS[code.slice(0,3)],x=DSX[code];
    var dl=[['Title in the header',title],['Game code',code],['Revision',String(rev)],['Size',mb(file.size)]];
    if(!g&&!x){prog(null);return show('A DS game FullDex doesn’t play','Its game code is '+esc(code)+'. FullDex plays Black 2, White 2, Black, White, HeartGold, SoulSilver, Platinum, Diamond and Pearl, and hacks of them.',dl)}
    if(x){prog(null);return show(x,'FullDex lists it in the DS and Romhacks tabs, with a save of its own.',dl)}
    var reg=REG[code[3]]||code[3];show('Pokémon '+g+' ('+reg+')','Checking it against the clean releases...',dl);
    return Promise.all([data(),crcFile(file)]).then(function(r){var d=r[0],c=r[1];dl.push(['CRC-32',hex(c)]);
      var m=d.ds.filter(function(e){return e.c===code&&e.z===file.size&&e.k===hex(c).toLowerCase()})[0];
      var any=d.ds.filter(function(e){return e.c===code});
      if(m)show('Pokémon '+g+' ('+reg+')','A clean dump: <b>'+esc(m.n)+'</b>. FullDex plays it as '+esc(g)+'.',dl);
      else if(any.length&&file.size<any[0].z)show('Pokémon '+g+' ('+reg+'), changed or trimmed','It is smaller than the clean release ('+mb(any[0].z)+'): trimmed, or a ROM hack built on '+esc(g)+'. Check <a href="#table">the table</a> for hacks.',dl);
      else show('Pokémon '+g+' ('+reg+'), changed','It doesn’t match a clean release of this game: a ROM hack, a translation, a randomiser or a patched copy. Check <a href="#table">the table</a> for hacks.',dl);
    })}
  function gba(file,h){var code=ascii(h,0xAC,4),rev=h[0xBC],title=ascii(h,0xA0,12),g=GBA[code.slice(0,3)];
    var dl=[['Title in the header',title],['Game code',code],['Revision',String(rev)],['Size',mb(file.size)]];
    show(g?'Pokémon '+g:'A GBA game','Checking it...',dl);
    return Promise.all([data(),file.arrayBuffer()]).then(function(r){var d=r[0],buf=r[1];dl.push(['CRC-32',hex(crc(0,new Uint8Array(buf)))]);prog(.6);
      return crypto.subtle.digest('SHA-1',buf).then(function(s){var sh=[].map.call(new Uint8Array(s),function(b){return ('0'+b.toString(16)).slice(-2)}).join('');dl.push(['SHA-1',sh]);prog(1);
        var m=d.gba.filter(function(e){return e.h===sh})[0];
        if(m)return show(m.n,'A ROM hack FullDex knows by this exact release'+(g?', built on '+esc(g):'')+'. It is listed in the Romhacks tab with a save of its own, and the Companion reads it.',dl);
        if(g)return show('Pokémon '+g+' ('+(REG[code[3]]||code[3])+', 1.'+rev+')','FullDex plays it with widescreen if it is a release of '+esc(g)+' it knows (see <a href="#table">the table</a>). A ROM hack built on '+esc(g)+' that isn’t listed plays in the GBA’s own shape.',dl);
        show('A GBA game','Not one of the Pokémon games FullDex lays out in widescreen, or a ROM hack it doesn’t know by this release. Other GBA games play too, in the GBA’s own shape.',dl)})})}
  function n3(file,h){var id='';for(var i=7;i>=0;i--)id+=('0'+h[0x108+i].toString(16).toUpperCase()).slice(-2);
    var g=N3[id],off=(h[0x120]|h[0x121]<<8|h[0x122]<<16|h[0x123]<<24)>>>0;off*=0x200;
    return file.slice(off,off+0x200).arrayBuffer().then(function(b){var nc=new Uint8Array(b),plain=ascii(nc,0x100,4)==='NCCH'&&(nc[0x18F]&4)!==0;prog(null);
      var dl=[['Title ID',id],['Size',mb(file.size)],['Encryption',plain?'Decrypted':'Encrypted']];
      var big=file.size>4294967295?' It is over 4 GB: an SD card needs to be formatted exFAT to hold it.':'';
      if(!g)return show('A 3DS game FullDex doesn’t play','Its title ID is '+id+'. FullDex plays Omega Ruby, Alpha Sapphire, X, Y, Ultra Sun and Ultra Moon, and X Legacy and Y Legacy.'+big,dl);
      if(g==='Sun'||g==='Moon')return show('Pokémon '+g,'Sun and Moon aren’t played: Ultra Sun and Ultra Moon are.',dl);
      show('Pokémon '+g,(plain?'Decrypted, so FullDex can use it. Put it in your ROMs folder and pick it in the 3DS Beta tab.':'<b>Encrypted:</b> decrypt it first with GodMode9 on your 3DS, then put it in your ROMs folder.')+big,dl)})}
  var drop=$('drop'),inp=$('file');
  inp.addEventListener('change',function(){check(inp.files[0])});
  drop.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();inp.click()}});
  ['dragenter','dragover'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.add('over')})});
  ['dragleave','drop'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.remove('over')})});
  drop.addEventListener('drop',function(e){check(e.dataTransfer.files[0])});
  document.addEventListener('dragover',function(e){e.preventDefault()});document.addEventListener('drop',function(e){if(!drop.contains(e.target))e.preventDefault()});
})();
