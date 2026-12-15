// Dust & Motors - editor dello spettacolo dei piloti che cantano il tema del menu (solo in locale: http://localhost:<porta>/?canto)
// In basso la linea del tempo del brano: due corsie, «Lui» e «Lei»; un blocco = quella voce canta. Dove ci sono blocchi in tutte
// e due le corsie cantano insieme. Lo spettacolo va dal vivo sopra (piloti, microfono, visiera, telecamera) e segue ogni modifica.
// Mouse: clic sul righello = salta lì; trascina un blocco = lo sposta; trascina un suo bordo = lo allunga/accorcia; trascina su una
// corsia vuota = blocco nuovo. Tasti: spazio riproduce/ferma, Canc elimina il blocco scelto, Ctrl+Z annulla, ← → un battito.
// Sotto le voci la corsia «Regia»: le inquadrature della telecamera (calcolate dalle sezioni del brano finché non le cambi): clic
// su un blocco = lo scegli e ne cambi tipo e soggetto nei menu; trascina il confine fra due blocchi = sposti lo stacco; doppio
// clic = dividi il blocco lì; Canc = il blocco si unisce a quello prima; «Regia automatica» torna a quella calcolata. Sopra le voci
// la fascia delle sezioni (intro, strofa, ritornello…), solo da guardare.
// «Salva» scrive gioco/canto/tema.json (server locale strumenti/server_segnalazioni.py; la versione precedente resta in
// strumenti/canto/prima). Le frasi si salvano come nel file d'analisi: [inizio, fine, 'M' | 'F' | 'MF', altezza].
(function(){
if(!/[?&]canto\b/.test(location.search)||!window.__GAME) return;
const E=s=>window.__GAME.eval(s);
const start=()=>{
  let ok=false;try{ok=E('typeof CANTO==="object"&&typeof cantoLoad==="function"&&!!MUS');}catch(e){}
  if(!ok){setTimeout(start,400);return;}
  E('CANTO.editor=true');
  E('cantoLoad()').then(d=>{if(!d){alert('canto/tema.json non trovato');return;}build(d);});
};
function build(d){
  const D=JSON.parse(JSON.stringify(d)),dur=D.dur,B=D.beats;
  // corsie dalle frasi
  let L={M:[],F:[]};for(const f of D.frasi){if(f[2]==='M'||f[2]==='MF') L.M.push([f[0],f[1]]);if(f[2]==='F'||f[2]==='MF') L.F.push([f[0],f[1]]);}
  const hist=[],snapB=t=>{let lo=0,hi=B.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(B[m]<=t) lo=m;else hi=m;}return Math.abs(B[lo]-t)<Math.abs(B[hi]-t)?B[lo]:B[hi];};
  let pps=12,snap=true,sel=null,dirty=false,drag=null,selR=null,R=JSON.parse(E('JSON.stringify(CANTO.regia||[])')),regEd=!!(D.regia&&D.regia.length);
  const TIPI={primo:['Primo piano','#d9a441'],mezzo:['Mezza figura','#b8863a'],spalla:['Dietro la spalla','#8f6d3d'],dettaglio:['Dettaglio','#e6c36a'],due:['Tutti e due','#4f8fb8'],
    giro:['Giro attorno','#3f7aa3'],basso:['Dal basso','#5d6fb8'],largo:['Larga','#3c5a7d'],gru:['Gru che sale','#6f5bb0'],gruGiu:['Gru che scende','#5b4c94'],platea:['Dalla platea','#2f7f86'],retro:['Verso il pubblico','#8a5a2c'],carrello:['Carrello laterale','#356f9c'],stretto:['Giro stretto su chi canta','#9c4f6a'],volo:['Volo sul pubblico','#4a7fae'],fianco:['Di fianco sul palco','#6a7a3c']};
  const SEZC={intro:'#3a4a5a',strumentale:'#3b5f4a',strofa:'#5a5236',ritornello:'#7a3f3f',ponte:'#5b4472',pausa:'#2c2c2c',finale:'#8a4a2a',coda:'#40505a'};
  // ---------- interfaccia ----------
  const css=`#cnE{position:fixed;left:0;right:0;bottom:0;z-index:9000;background:rgba(14,17,13,.94);color:#ece6d6;font:13px "Saira Semi Condensed",system-ui,sans-serif;border-top:1px solid #ffffff22;user-select:none}
  #cnE .bar{display:flex;gap:8px;align-items:center;padding:6px 10px;flex-wrap:wrap}#cnE button,#cnE select{background:#2a3026;color:#ece6d6;border:1px solid #ffffff2a;border-radius:6px;padding:4px 10px;font:inherit;cursor:pointer}
  #cnE button:hover{background:#3a4234}#cnE .play{min-width:44px;font-size:15px}#cnE .tm{font-variant-numeric:tabular-nums;min-width:118px}#cnE .st{opacity:.75}#cnE .ok{color:#9fe08f}#cnE .warn{color:#ffd36a}
  #cnE .now{padding:2px 8px;border-radius:5px;background:#ffffff14;min-width:150px;text-align:center}#cnE .sc{overflow-x:auto;overflow-y:hidden;padding:0 10px 8px}#cnE canvas{display:block;cursor:crosshair}
  #cnE.ridotto .sc,#cnE.ridotto .rg,#cnE.ridotto .help,#cnE.ridotto [data-z],#cnE.ridotto label,#cnE.ridotto .del,#cnE.ridotto .undo{display:none}#cnE .help{opacity:.55;font-size:12px;margin-left:auto}@media(max-width:1500px){#cnE .help{display:none}}@media(max-width:1000px){#cnE .bar{gap:5px;padding:4px 6px}#cnE b{display:none}#cnE button,#cnE select{padding:3px 6px}}`;
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
  const root=document.createElement('div');root.id='cnE';root.innerHTML=`<div class="bar"><button class="min" title="Nascondi o mostra la linea del tempo (tasto H)">▾</button><b>Spettacolo · editor</b><button class="play" title="Spazio">▶</button><span class="tm">0:00.0 / 0:00</span>
    <span class="now">—</span><button data-z="-1">−</button><button data-z="1">+</button><label><input type="checkbox" class="snap" checked> aggancia ai battiti</label>
    <select class="shot" title="Per guardare meglio: tiene ferma un'inquadratura (non si salva)"><option value="">Regia</option><option value="M">Solo primo piano lui</option><option value="F">Solo primo piano lei</option><option value="due">Solo tutti e due</option><option value="giro">Solo giro attorno</option><option value="basso">Solo dal basso</option><option value="largo">Solo larga</option></select>
    <select class="vis" title="Effetto sul casco di chi canta (si salva con Salva)"></select>
    <span class="rg">Blocco di regia: <select class="rtipo" disabled></select><select class="rchi" disabled><option value="">—</option><option value="M">lui</option><option value="F">lei</option></select><button class="rauto">Regia automatica</button></span>
    <button class="del" title="Canc">Elimina blocco</button><button class="undo" title="Ctrl+Z">Annulla</button><button class="save">Salva</button><span class="st">nessuna modifica</span>
    <span class="help">clic sul righello: salta · trascina un blocco o i suoi bordi · trascina su una corsia vuota: blocco nuovo</span></div><div class="sc"><canvas></canvas></div>`;
  document.body.appendChild(root);
  const $=q=>root.querySelector(q),cv=$('canvas'),g=cv.getContext('2d'),sc=$('.sc'),RUL=22,SEC=16,LH=46,TOP=RUL+SEC+6,LR=34,YR=TOP+LH*2+6,H=YR+LR+12;
  $('.rtipo').innerHTML=Object.entries(TIPI).map(([k,v])=>`<option value="${k}">${v[0]}</option>`).join('');
  const lanes=[['M','Lui','#ff8a2a'],['F','Lei','#e8509a']];
  const X=t=>t*pps+60,T=x=>Math.max(0,Math.min(dur,(x-60)/pps));
  const el=()=>{try{return E('MUS.cur&&MUS.cur.name==="menu"?MUS.cur.el:null');}catch(e){return null;}};
  const now=()=>{const a=el();return a?a.currentTime:0;};
  const fmt=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')+'.'+Math.floor((t*10)%10);
  function resize(){cv.width=Math.ceil(X(dur)+40);cv.height=H;}
  function frasi(){   // corsie → frasi (unione: dove si sovrappongono è 'MF')
    const ev=[];for(const k of ['M','F']) for(const [a,b] of L[k]){ev.push([a,k,1]);ev.push([b,k,-1]);}
    ev.sort((p,q)=>p[0]-q[0]||q[2]-p[2]);const on={M:0,F:0},out=[];let last=null,lt=0;
    const who=()=>on.M>0&&on.F>0?'MF':on.M>0?'M':on.F>0?'F':null;
    for(const [t,k,s] of ev){const w=who();if(w&&t>lt+1e-3) out.push([+lt.toFixed(3),+t.toFixed(3),w,0]);on[k]+=s;lt=t;}
    const m=[];for(const f of out){const p=m[m.length-1];if(p&&p[2]===f[2]&&f[0]-p[1]<.05) p[1]=f[1];else m.push(f);}return m;}
  let applyT=0;function apply(){clearTimeout(applyT);applyT=setTimeout(()=>{D.frasi=frasi();window.__cantoD=D.frasi;E('CANTO.dati.frasi=window.__cantoD;cantoRebuild()');
    if(!regEd){R=JSON.parse(E('JSON.stringify(CANTO.regia||[])'));selR=null;rsel();}draw();},120);}
  // (regia cambiata a mano: d.regia, che il gioco usa al posto di quella calcolata)
  function applyR(){regEd=true;window.__cantoR=R;E('CANTO.dati.regia=window.__cantoR;CANTO.regia=window.__cantoR;CANTO.shot=null');draw();}
  function rsel(){const on=selR!=null&&R[selR];$('.rtipo').disabled=$('.rchi').disabled=!on;if(on){$('.rtipo').value=R[selR][2];$('.rchi').value=R[selR][3]||'';}}
  function push(){hist.push(JSON.stringify({L,R,regEd}));if(hist.length>80) hist.shift();dirty=true;status();}
  function status(t,c){const s=$('.st');s.textContent=t||(dirty?'modifiche non salvate':'salvato');s.className='st '+(c||(dirty?'warn':'ok'));}
  function norm(k){L[k]=L[k].filter(([a,b])=>b-a>.15).sort((p,q)=>p[0]-q[0]);const m=[];for(const s of L[k]){const p=m[m.length-1];if(p&&s[0]<=p[1]+.02) p[1]=Math.max(p[1],s[1]);else m.push(s.slice());}L[k]=m;}
  // ---------- disegno ----------
  function draw(){const W=cv.width;g.clearRect(0,0,W,H);g.fillStyle='#10140f';g.fillRect(0,0,W,H);
    // righello: secondi
    g.fillStyle='#1b2119';g.fillRect(0,0,W,RUL);g.fillStyle='#cfc8b6';g.font='11px sans-serif';const step=pps>40?1:pps>14?5:10;
    for(let s=0;s<=dur;s+=step){const x=X(s);g.fillRect(x,RUL-6,1,6);g.fillText(Math.floor(s/60)+':'+String(s%60).padStart(2,'0'),x+3,12);}
    // sezioni del brano
    for(const S of D.sezioni||[]){const x0=X(S[0]),x1=X(S[1]);g.fillStyle=SEZC[S[2]]||'#444';g.fillRect(x0,RUL+2,x1-x0-1,SEC);g.fillStyle='#ece6d6';g.font='11px sans-serif';g.save();g.beginPath();g.rect(x0,RUL,x1-x0-2,SEC+4);g.clip();g.fillText(S[2],x0+4,RUL+14);g.restore();}
    // battiti (più marcati gli inizi di battuta)
    const b0=D.battuta0||0;for(let i=0;i<B.length;i++){const x=X(B[i]);g.fillStyle=(i-b0)%4===0?'#ffffff2a':'#ffffff10';g.fillRect(x,TOP,1,LH*2+LR+6);}
    // voce (volume)
    const v=D.env.v,hz=D.env.hz;g.fillStyle='#ffffff1c';for(let x=60;x<X(dur);x+=2){const t=T(x),e=v[Math.min(v.length-1,Math.round(t*hz))]||0;const h=e*(LH*2-6);g.fillRect(x,TOP+LH-h/2,2,h);}
    // corsie
    lanes.forEach(([k,name,col],li)=>{const y=TOP+li*LH;g.fillStyle='#ffffff08';g.fillRect(60,y+3,X(dur)-60,LH-6);g.fillStyle=col;g.font='bold 12px sans-serif';g.fillText(name,10,y+LH/2+4);
      L[k].forEach((s,i)=>{const x0=X(s[0]),x1=X(s[1]),on=sel&&sel.k===k&&sel.i===i;g.fillStyle=col+(on?'ee':'aa');g.fillRect(x0,y+6,Math.max(2,x1-x0),LH-12);
        if(on){g.strokeStyle='#fff';g.lineWidth=2;g.strokeRect(x0+1,y+7,Math.max(2,x1-x0)-2,LH-14);}});});
    // regia
    g.fillStyle='#c9d6e3';g.font='bold 12px sans-serif';g.fillText('Regia',10,YR+LR/2+4);
    R.forEach((r,i)=>{const x0=X(r[0]),x1=X(r[1]),c=TIPI[r[2]]||['?','#555'];g.fillStyle=c[1]+(selR===i?'':'cc');g.fillRect(x0,YR+3,Math.max(2,x1-x0-1),LR-6);
      if(selR===i){g.strokeStyle='#fff';g.lineWidth=2;g.strokeRect(x0+1,YR+4,Math.max(2,x1-x0-1)-2,LR-8);}
      g.save();g.beginPath();g.rect(x0,YR,x1-x0-3,LR);g.clip();g.fillStyle='#fff';g.font='11px sans-serif';g.fillText(c[0]+(r[3]?' · '+(r[3]==='M'?'lui':'lei'):''),x0+4,YR+LR/2+4);g.restore();});
    if(regEd){g.fillStyle='#ffd36a';g.font='10px sans-serif';g.fillText('a mano',10,YR+LR/2+16);}
    // testina
    const x=X(now());g.fillStyle='#ff3b30';g.fillRect(x-1,0,2,H);}
  // ---------- mouse ----------
  function hit(mx,my){const li=Math.floor((my-TOP)/LH);if(my<TOP||li<0||li>1) return null;const k=lanes[li][0];
    for(let i=0;i<L[k].length;i++){const [a,b]=L[k][i],x0=X(a),x1=X(b);if(mx>=x0-6&&mx<=x1+6){const e=mx-x0<7?0:x1-mx<7?1:-1;return {k,i,e};}}return {k,i:-1};}
  const hitR=(mx,my)=>{if(my<YR||my>YR+LR) return null;for(let i=1;i<R.length;i++) if(Math.abs(X(R[i][0])-mx)<6) return {b:i};const i=R.findIndex(r=>mx>=X(r[0])&&mx<X(r[1]));return i>=0?{i}:null;};
  cv.addEventListener('dblclick',ev=>{const r=cv.getBoundingClientRect(),mx=ev.clientX-r.left,my=ev.clientY-r.top,h=hitR(mx,my);if(!h||h.i==null) return;
    const t=snap?snapB(T(mx)):T(mx),q=R[h.i];if(t-q[0]<.5||q[1]-t<.5) return;push();R.splice(h.i+1,0,[t,q[1],q[2],q[3]]);q[1]=t;selR=h.i+1;rsel();applyR();});
  cv.addEventListener('pointerdown',ev=>{const r=cv.getBoundingClientRect(),mx=ev.clientX-r.left,my=ev.clientY-r.top;cv.setPointerCapture(ev.pointerId);
    if(my<TOP-4){seek(T(mx));drag={seek:true};return;}
    {const h=hitR(mx,my);if(h){if(h.b!=null){push();drag={rb:h.b};}else{selR=h.i;sel=null;rsel();}draw();return;}}
    const h=hit(mx,my);if(!h) return;push();selR=null;rsel();
    if(h.i>=0){sel={k:h.k,i:h.i};const s=L[h.k][h.i];drag={k:h.k,i:h.i,e:h.e,t0:T(mx),a:s[0],b:s[1]};}
    else{const t=snap?snapB(T(mx)):T(mx);L[h.k].push([t,t+.01]);L[h.k].sort((p,q)=>p[0]-q[0]);const i=L[h.k].findIndex(s=>s[0]===t);sel={k:h.k,i};drag={k:h.k,i,e:1,t0:t,a:t,b:t,nuovo:true};}
    draw();});
  cv.addEventListener('pointermove',ev=>{const r=cv.getBoundingClientRect(),mx=ev.clientX-r.left,my=ev.clientY-r.top;
    if(!drag){const h=hit(mx,my),hr=hitR(mx,my);cv.style.cursor=my<TOP-4?'pointer':hr?(hr.b!=null?'ew-resize':'pointer'):h&&h.i>=0?(h.e>=0?'ew-resize':'grab'):'crosshair';return;}
    if(drag.seek){seek(T(mx));return;}
    if(drag.rb!=null){const i=drag.rb,t=snap?snapB(T(mx)):T(mx),a=R[i-1][0]+.5,b=R[i][1]-.5;const v=Math.max(a,Math.min(b,t));R[i-1][1]=R[i][0]=v;applyR();return;}
    const s=L[drag.k][drag.i],t=T(mx),sn=x=>snap?snapB(x):x;
    if(drag.e===0) s[0]=Math.min(sn(t),s[1]-.15);else if(drag.e===1) s[1]=Math.max(sn(t),s[0]+.15);
    else{const dt=t-drag.t0,w=drag.b-drag.a;let a=sn(drag.a+dt);a=Math.max(0,Math.min(dur-w,a));s[0]=a;s[1]=a+w;}
    draw();apply();});
  cv.addEventListener('pointerup',()=>{if(drag&&!drag.seek&&drag.rb==null){const k=drag.k,s=L[k][drag.i];if(drag.nuovo&&s[1]-s[0]<.2) s[1]=snap?(B[B.findIndex(x=>x>s[0]+.05)+3]||s[0]+2):s[0]+2;
      const ref=s;norm(k);sel={k,i:Math.max(0,L[k].findIndex(q=>q[0]<=ref[0]+1e-6&&q[1]>=ref[1]-1e-6))};apply();}drag=null;draw();});
  // ---------- comandi ----------
  function seek(t){const a=el();if(a){a.currentTime=Math.max(0,Math.min(dur-.05,t));}E('CANTO.shot=null');draw();}
  function play(){try{E('initAudio&&initAudio()');}catch(e){}const a=el();if(!a){status('la musica del menu non è ancora partita: riprova','warn');return;}
    if(a.paused){E('CANTO.pausa=false');a.play();E('MUS.lastLv=-1');}else{E('CANTO.pausa=true');a.pause();}}
  $('.play').onclick=play;
  // (linea del tempo nascosta: resta solo la barra, lo spettacolo si vede quasi a schermo intero)
  const ridotto=()=>{root.classList.toggle('ridotto');$('.min').textContent=root.classList.contains('ridotto')?'▴':'▾';};$('.min').onclick=ridotto;
  root.querySelectorAll('[data-z]').forEach(b=>b.onclick=()=>{const c=now();pps=Math.max(3,Math.min(90,pps*(+b.dataset.z>0?1.5:1/1.5)));resize();sc.scrollLeft=X(c)-sc.clientWidth/2;draw();});
  $('.snap').onchange=e=>snap=e.target.checked;
  // (casco di chi canta: le versioni di CANTO_VISIERE; la scelta va in D.visiera e si salva con il resto)
  {const V=JSON.parse(E('JSON.stringify(CANTO_VISIERE)')),sv=$('.vis');sv.innerHTML=Object.entries(V).map(([k,l])=>`<option value="${k}">Casco: ${l}</option>`).join('');sv.value=V[D.visiera]?D.visiera:'classica';
   sv.onchange=e=>{D.visiera=e.target.value;E('CANTO.dati.visiera='+JSON.stringify(D.visiera));dirty=true;status();e.target.blur();};}
  $('.shot').onchange=e=>{window.__cantoS=e.target.value||null;E('CANTO.shotForce=window.__cantoS;CANTO.shot=null');e.target.blur();};
  $('.del').onclick=()=>{if(selR!=null&&R.length>1){push();const i=selR;if(i>0) R[i-1][1]=R[i][1];else R[1][0]=R[0][0];R.splice(i,1);selR=null;rsel();applyR();return;}
    if(!sel) return;push();L[sel.k].splice(sel.i,1);sel=null;apply();draw();};
  $('.undo').onclick=()=>{if(!hist.length) return;const h=JSON.parse(hist.pop());L=h.L;R=h.R;sel=null;selR=null;rsel();dirty=true;status();
    if(h.regEd) applyR();else{regEd=false;delete D.regia;E('delete CANTO.dati.regia;cantoRebuild()');}apply();draw();};
  $('.rtipo').onchange=e=>{if(selR==null) return;push();R[selR][2]=e.target.value;if(['primo','mezzo','spalla','dettaglio'].includes(e.target.value)&&!R[selR][3]) R[selR][3]='M';rsel();applyR();e.target.blur();};
  $('.rchi').onchange=e=>{if(selR==null) return;push();R[selR][3]=e.target.value;applyR();e.target.blur();};
  $('.rauto').onclick=()=>{push();regEd=false;delete D.regia;E('delete CANTO.dati.regia;cantoRebuild()');R=JSON.parse(E('JSON.stringify(CANTO.regia||[])'));selR=null;rsel();draw();};
  $('.save').onclick=async()=>{D.frasi=frasi();if(regEd) D.regia=R;else delete D.regia;status('salvo…','warn');
    try{const r=await fetch('/canto/tema.json',{method:'POST',body:JSON.stringify(D)});if(!r.ok) throw 0;dirty=false;status('salvato su disco','ok');}catch(e){status('salvataggio non riuscito (server?)','warn');}};
  // tasti: tutti per l'editor finché è aperto (il menu nascosto sotto non li riceve)
  window.addEventListener('keydown',ev=>{if(ev.target&&ev.target.tagName==='INPUT') return;
    if(ev.code==='Space'){play();}else if(ev.code==='Delete'||ev.code==='Backspace') $('.del').click();
    else if(ev.key==='z'&&(ev.ctrlKey||ev.metaKey)) $('.undo').click();
    else if(ev.code==='KeyH') ridotto();
    else if(ev.code==='ArrowLeft'||ev.code==='ArrowRight'){const c=now();let i=B.findIndex(x=>x>c+.01);if(ev.code==='ArrowLeft') i=Math.max(0,i-2);seek(B[Math.max(0,i)]||0);}
    else return;ev.preventDefault();ev.stopImmediatePropagation();},true);
  for(const t of ['keyup','keypress']) window.addEventListener(t,ev=>{if(['Space','Delete','Backspace','ArrowLeft','ArrowRight'].includes(ev.code)){ev.preventDefault();ev.stopImmediatePropagation();}},true);
  window.addEventListener('beforeunload',ev=>{if(dirty){ev.preventDefault();ev.returnValue='';}});
  // ---------- ogni fotogramma ----------
  let lastNow=-1;
  (function tick(){requestAnimationFrame(tick);const a=el(),t=a?a.currentTime:0;$('.play').textContent=a&&!a.paused?'⏸':'▶';$('.tm').textContent=fmt(t)+' / '+fmt(dur).replace(/\.\d$/,'');
    const inM=L.M.some(([p,q])=>t>=p&&t<=q),inF=L.F.some(([p,q])=>t>=p&&t<=q);const sz=(D.sezioni||[]).find(S=>t>=S[0]&&t<S[1]),rr=R.find(r=>t>=r[0]&&t<r[1]);
    $('.now').textContent=(inM&&inF?'cantano insieme':inM?'canta lui':inF?'canta lei':'strumentale')+(sz?' · '+sz[2]:'')+(rr&&TIPI[rr[2]]?' · '+TIPI[rr[2]][0]:'');
    if(Math.abs(t-lastNow)>.01){lastNow=t;if(a&&!a.paused){const x=X(t);if(x<sc.scrollLeft+40||x>sc.scrollLeft+sc.clientWidth-80) sc.scrollLeft=x-sc.clientWidth*.25;}draw();}})();
  resize();draw();status();
}
start();
})();
