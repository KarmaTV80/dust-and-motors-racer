// Dust & Motors - strumento Segnalazioni (solo in locale, aprendo http://localhost:<porta>/?segnalazioni)
// Si sceglie un tracciato, ci si muove liberamente in 3D e con un clic si mette un segnaposto con il tipo di intervento,
// una nota e la foto di quello che si vede. Tutto si salva da solo nella cartella del progetto "segnalazioni\"
// (server: strumenti\server_segnalazioni.py), dove Claude lo legge.
// Il gioco lo carica solo da localhost; senza "?segnalazioni" nell'indirizzo non fa nulla.
(function(){
if(!/[?&]segnalazioni\b/.test(location.search)||!window.__GAME) return;
const T=window.THREE;

// ---- parte che vive dentro il gioco (stesse variabili del codice del gioco) ----
function segnaScope(){
  const _f=new THREE.Vector3();let tunS=0;
  return {
    THREEscene:scene,camera,renderer,
    stages(){const L=[];for(const c of COURSE_ORDER) if(COURSES[c]) L.push({c,name:COURSES[c].name});return L;},
    course(){return course;},
    courseName(c){return COURSES[c===undefined?course:c].name;},
    load(c,done){
      hideTitle();demoMode=false;replayMode=false;running=false;paused=false;keys={};
      LOADUI.run(()=>{loadStage(1,c);running=false;done();});
    },
    startPose(){const w=wps[START_I]||wps[0];return {x:w.x*S3,y:w.elev,z:w.y*S3,h:w.heading};},
    wpPose(i){const w=wps[Math.max(0,Math.min(wps.length-1,i|0))];return w&&{x:w.x*S3,y:w.elev,z:w.y*S3,h:w.heading};},
    nWps(){return wps.length;},
    // punto del percorso più vicino: numero, distanza laterale (in metri, + = a destra nel senso di marcia), quota sopra la strada
    nearest(x,y,z){
      let bi=0,bd=1e18;const gx=x/S3,gz=z/S3;
      for(let i=0;i<wps.length;i++){const w=wps[i],d=(w.x-gx)**2+(w.y-gz)**2+((w.elev-y)/S3)**2*0.25;if(d<bd){bd=d;bi=i;}}
      const w=wps[bi],n=w.heading+Math.PI/2,lat=(gx-w.x)*Math.cos(n)+(gz-w.y)*Math.sin(n);
      return {i:bi,latM:Math.round(lat*S3/0.64*10)/10,altM:Math.round((y-w.elev)/0.64*10)/10,half:Math.round(w.half*S3/0.64*10)/10,
        tunnel:!!w.tunnel,giro:bi<=MONTE_LAP_END()};
    },
    // un fotogramma con la telecamera libera (come updateScene, senza auto né inseguimento)
    render(){
      const cp=camera.position;camera.getWorldDirection(_f);
      let dx=_f.x,dz=_f.z;const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;
      // l'auto (nascosta) segue la telecamera: ombre, lampioni e luci si calcolano intorno a quello che si guarda
      carGroup.visible=false;car.x=cp.x/S3;car.y=cp.z/S3;
      const near=this.nearest(cp.x,cp.y,cp.z);
      const inT=near.tunnel&&Math.abs(near.latM)<near.half+3&&near.altM<7?1:0;tunS+=(inT-tunS)*0.15;tunnelT=tunS<0.01?0:tunS;
      const texel=SHADOW_BOX*2/sun.shadow.mapSize.x,shx=cp.x+dx*SHADOW_BOX*0.4,shz=cp.z+dz*SHADOW_BOX*0.4;
      sun.target.position.set(Math.round(shx/texel)*texel,cp.y-3,Math.round(shz/texel)*texel);
      sun.position.copy(sun.target.position).addScaledVector(sunDir,150);sun.target.updateMatrixWorld();
      csmFrame(cp.x,cp.z,dx,dz);
      camera.near=0.1;camera.updateProjectionMatrix();
      treeLodFrame();
      skyMesh.position.copy(cp);panoMesh.position.copy(cp);sunDisc.position.copy(cp).addScaledVector(sunDir,360);
      if(course===MONTE) costaSemaforiFrame(1/60);applyTunnelLight();lightFxFrame();weatherFrame(performance.now()*0.001);
      OCC_U.uOccOn.value=0;
      lampFrame(cp.x+dx*2.5,cp.z+dz*2.5);
      renderMain();
      return near;
    },
    skip:()=>[skyMesh,panoMesh,sunDisc]
  };
  function MONTE_LAP_END(){return course===MONTE?1745:1e9;}
}
const G=window.__GAME.eval('('+segnaScope.toString()+')()');
const scene=G.THREEscene,camera=G.camera,renderer=G.renderer,canvas=renderer.domElement;

// ---- dati ----
const TIPI=[
  {k:'correggere',t:'Da correggere',c:'#ff9b2e'},
  {k:'eliminare',t:'Da eliminare',c:'#ff3b3b'},
  {k:'aggiungere',t:'Da aggiungere',c:'#35d46a'},
  {k:'usare',t:'Da usare / tenere',c:'#3b9bff'},
  {k:'altro',t:'Altro',c:'#c0c0c0'}];
const tipo=k=>TIPI.find(t=>t.k===k)||TIPI[4];
let ELENCO=[],CUR=null,saveState='';
// a che punto è ogni segnalazione dopo il tasto "Avvia le modifiche" (lo scrive Claude, vedi strumenti/attendi_richiesta.py)
let STATO={voci:{},ascolto:false,coda:0},statoTxt='';const SEL=new Set();
const STATI={inviata:['inviata a Claude','#e0b43a'],lavoro:['Claude ci lavora','#5aa9ff'],fatta:['fatta ✓','#4bd67a'],
  'non fatta':['non fatta','#ff6b6b'],rivedere:['da rivedere','#ff9b2e']};
async function leggiStato(){
  try{const r=await fetch('/segnalazioni/stato.json',{cache:'no-store'});if(!r.ok) return;const j=await r.json(),t=JSON.stringify(j);
    if(t!==statoTxt){statoTxt=t;STATO=j;if(CUR!==null){elencoUI();aggiornaInvio();}}}catch(e){}
}
setInterval(leggiStato,4000);
// (riquadri dentro la pagina: prompt/confirm/alert del browser in alcune finestre, come l'anteprima dell'app, sono bloccati)
function chiedi(titolo,campo,okTxt){return new Promise(res=>{
  dlgOpen=true;const d=document.createElement('div');d.id='sgDlg';d.className='pan';
  d.innerHTML=`<h3>${esc(titolo)}</h3>${campo?`<textarea placeholder="${esc(campo)}" style="height:80px"></textarea>`:''}
    <div class="b">${okTxt===false?'':'<button data-a="no">Annulla</button>'}<button class="pri" data-a="ok">${esc(okTxt||'OK')}</button></div>`;
  root.appendChild(d);const ta=d.querySelector('textarea');setTimeout(()=>(ta||d.querySelector('[data-a=ok]')).focus(),0);
  const fine=v=>{d.remove();dlgOpen=false;res(v);};
  d.querySelector('[data-a=ok]').onclick=()=>fine(ta?ta.value.trim():true);
  const no=d.querySelector('[data-a=no]');if(no) no.onclick=()=>fine(null);
  d.addEventListener('keydown',e=>{if(e.key==='Escape') fine(null);if(e.key==='Enter'&&(!ta||e.ctrlKey)){e.preventDefault();fine(ta?ta.value.trim():true);}});
});}
async function avvia(){
  const ids=ELENCO.filter(p=>p.corso===CUR&&SEL.has(p.id)).map(p=>p.id);if(!ids.length) return;
  const nota=await chiedi('Invio '+ids.length+' segnalazion'+(ids.length>1?'i':'e')+' a Claude','Nota generale facoltativa (es. «prima la montagna»)','Invia');
  if(nota===null) return;
  try{const r=await fetch('/segnalazioni/richiesta',{method:'POST',body:JSON.stringify({ids,nota})});if(!r.ok) throw 0;
    SEL.clear();await leggiStato();elencoUI();aggiornaInvio();}
  catch(e){chiedi('Invio non riuscito: il server delle segnalazioni non risponde.',null,false);}
}
function aggiornaInvio(){
  const b=document.getElementById('sgAvvia'),a=document.getElementById('sgAscolto'),tutte=document.getElementById('sgTutte');if(!b) return;
  const L=ELENCO.filter(p=>p.corso===CUR),n=L.filter(p=>SEL.has(p.id)).length;
  b.disabled=!n;b.textContent=n?'Avvia le modifiche ('+n+')':'Seleziona le segnalazioni da fare';
  if(tutte) tutte.checked=L.length>0&&n===L.length;
  a.innerHTML=STATO.ascolto?'<span style="color:#7d7">● Claude è in ascolto: parte appena invii</span>'
    :'<span style="color:#e0b43a">● Claude non è in ascolto: la richiesta resta in coda finché non gli scrivi</span>'+(STATO.coda?' ('+STATO.coda+' in coda)':'');
}

async function caricaElenco(){
  try{const r=await fetch('/segnalazioni/elenco.json',{cache:'no-store'});ELENCO=r.ok?await r.json():[];setSave(r.ok?'ok':'off');}
  catch(e){ELENCO=[];setSave('off');}
  if(!Array.isArray(ELENCO)) ELENCO=[];
}
let saveTimer=0;
function salvaElenco(){clearTimeout(saveTimer);setSave('…');saveTimer=setTimeout(async()=>{
  try{const r=await fetch('/segnalazioni/elenco.json',{method:'POST',body:JSON.stringify(ELENCO,null,1)});setSave(r.ok?'ok':'err');}
  catch(e){setSave('off');}},250);}
async function salvaFoto(id,blob){
  try{const r=await fetch('/segnalazioni/foto/'+id+'.jpg',{method:'POST',body:blob});return r.ok;}catch(e){return false;}
}

// ---- interfaccia ----
const css=`
#sgRoot{position:fixed;inset:0;pointer-events:none;z-index:99999;font:14px/1.35 system-ui,Segoe UI,sans-serif;color:#eee}
#sgRoot .pan{pointer-events:auto;background:rgba(18,20,24,.88);border:1px solid #444;border-radius:8px;box-shadow:0 4px 18px rgba(0,0,0,.4)}
#sgRoot button{font:inherit;color:#eee;background:#333;border:1px solid #555;border-radius:5px;padding:4px 9px;cursor:pointer}
#sgRoot button:hover{background:#454545}
#sgRoot button.pri{background:#2d6cdf;border-color:#2d6cdf}
#sgStages{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:18px 22px;min-width:380px;max-height:86vh;overflow:auto}
#sgStages h2{margin:0 0 4px;font-size:20px}#sgStages p{margin:0 0 12px;color:#aaa}
#sgStages .st{display:flex;justify-content:space-between;width:100%;text-align:left;margin:3px 0;padding:7px 10px}
#sgStages .st small{color:#9ad;margin-left:14px}
#sgHelp{position:absolute;left:10px;top:10px;padding:8px 11px;max-width:470px}
#sgHelp b{color:#fff}#sgHelp .k{display:inline-block;background:#333;border:1px solid #555;border-radius:3px;padding:0 4px;font-size:12px}
#sgPos{position:absolute;left:10px;bottom:10px;padding:5px 10px;font-size:13px;color:#ccc}
#sgList{position:absolute;right:10px;top:10px;bottom:10px;width:330px;display:flex;flex-direction:column}
#sgList .hd{padding:9px 11px;border-bottom:1px solid #444}
#sgList .hd .t{font-weight:600;font-size:15px}
#sgList .hd .row{display:flex;gap:6px;margin-top:6px;align-items:center;flex-wrap:wrap}
#sgList .hd input{width:70px;font:inherit;background:#222;color:#eee;border:1px solid #555;border-radius:4px;padding:3px 5px}
#sgList .items{overflow:auto;flex:1;padding:6px}
#sgList .it{border:1px solid #3a3a3a;border-radius:6px;padding:6px 8px;margin-bottom:6px;background:rgba(40,42,46,.7)}
#sgList .it .h{display:flex;align-items:center;gap:6px}
#sgList .it .dot{width:11px;height:11px;border-radius:50%;flex:none}
#sgList .it .n{font-weight:700}
#sgList .it .note{margin:4px 0;white-space:pre-wrap;word-break:break-word;color:#ddd}
#sgList .it .meta{font-size:12px;color:#999}
#sgList .it .b{display:flex;gap:5px;margin-top:4px}
#sgList .it .b button{padding:2px 7px;font-size:12px}
#sgList .it.sel{border-color:#2d6cdf}
#sgSave{font-size:12px;margin-left:auto}
#sgList .it .h input{margin:0 2px 0 0;width:16px;height:16px;cursor:pointer}
#sgList .it .stato{margin-left:auto;font-size:11px;border-radius:9px;padding:1px 7px;color:#111;white-space:nowrap}
#sgList .it .risp{margin:4px 0 2px;padding:4px 6px;border-left:3px solid #3b9bff;background:rgba(59,155,255,.08);font-size:12px;color:#cde;white-space:pre-wrap}
#sgInvio{border-top:1px solid #444;padding:8px 10px}
#sgInvio .row{display:flex;gap:8px;align-items:center}
#sgInvio button.pri{flex:1;padding:7px}
#sgInvio button.pri:disabled{background:#2a3a55;border-color:#2a3a55;color:#889;cursor:default}
#sgAscolto{font-size:12px;margin-top:6px}
#sgDlg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:14px 16px;width:420px}
#sgDlg h3{margin:0 0 8px;font-size:16px}
#sgDlg .tipi{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
#sgDlg .tipi label{display:flex;align-items:center;gap:5px;border:1px solid #555;border-radius:5px;padding:3px 8px;cursor:pointer}
#sgDlg .tipi input{margin:0}
#sgDlg textarea{width:100%;box-sizing:border-box;height:110px;font:inherit;background:#1c1c1c;color:#eee;border:1px solid #555;border-radius:5px;padding:6px}
#sgDlg img{width:100%;border-radius:4px;margin-bottom:8px;display:block}
#sgDlg .meta{font-size:12px;color:#999;margin-bottom:6px}
#sgDlg .b{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}
#sgCross{position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;pointer-events:none;opacity:.6}
#sgCross:before,#sgCross:after{content:'';position:absolute;background:#fff}
#sgCross:before{left:6px;top:0;width:2px;height:14px}#sgCross:after{left:0;top:6px;width:14px;height:2px}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const root=document.createElement('div');root.id='sgRoot';document.body.appendChild(root);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function setSave(s){saveState=s;const el=document.getElementById('sgSave');if(!el) return;
  el.textContent=s==='ok'?'salvato ✓':s==='…'?'salvo…':s==='err'?'errore nel salvataggio':'server non attivo: NON salva';
  el.style.color=s==='ok'?'#7d7':s==='…'?'#ccc':'#f66';}

// ---- 1. elenco dei tracciati ----
async function mostraTracciati(){
  await caricaElenco();
  const L=G.stages();
  const cnt=c=>ELENCO.filter(p=>p.corso===c).length;
  root.innerHTML=`<div style="position:absolute;inset:0;background:rgba(0,0,0,.55);pointer-events:auto"></div><div id="sgStages" class="pan"><h2>Segnalazioni</h2><p>Scegli il tracciato da controllare.</p>${
    L.map(s=>`<button class="st" data-c="${s.c}"><span>${esc(s.name)}</span><small>${cnt(s.c)?cnt(s.c)+' segnalazioni':''}</small></button>`).join('')}
    <p style="margin-top:12px;font-size:12px" id="sgSaveWrap">Salvataggio: <span id="sgSave"></span></p></div>`;
  setSave(saveState);
  root.querySelectorAll('.st').forEach(b=>b.onclick=()=>apri(+b.dataset.c));
}

// ---- 2. tracciato aperto ----
const cam={yaw:0,pitch:-0.12,speed:6};
let pinGroup=null,hidden=[];
function apri(c){
  root.innerHTML='';
  G.load(c,()=>{
    CUR=c;
    const p=G.startPose();vaiA(p.x,p.y+2.2,p.z,p.h,-0.1);
    try{const r=JSON.parse(sessionStorage.getItem('sgPosa')||'null');sessionStorage.removeItem('sgPosa');
      if(r&&r.c===c){camera.position.fromArray(r.p);cam.yaw=r.yaw;cam.pitch=r.pitch;cam.speed=r.speed||cam.speed;}}catch(e){}
    nascondiGioco();costruisciUI();aggiornaPins();
    window.__SEGNA.on=true;
  });
}
function vaiA(x,y,z,h,pitch){
  camera.position.set(x,y,z);
  if(h!==undefined) cam.yaw=Math.atan2(-Math.cos(h),-Math.sin(h));
  cam.pitch=pitch===undefined?cam.pitch:pitch;
}
function vaiAlPunto(i){const p=G.wpPose(i);if(!p) return;
  // un po' indietro sul percorso e in alto, guardando avanti
  const b=G.wpPose(Math.max(0,i-4))||p;vaiA(b.x,b.y+3,b.z,p.h,-0.18);}
function nascondiGioco(){
  // tutto quello che il gioco mostra sopra la scena (titolo, cruscotto, menu) resta nascosto finché c'è lo strumento
  for(const h of hidden) h.el.style.visibility=h.v;hidden=[];
  let n=canvas;
  while(n&&n!==document.body){const par=n.parentElement;
    for(const s of par.children) if(s!==n&&s!==root&&s.id!=='loadScreen'&&s.tagName!=='SCRIPT'&&s.tagName!=='STYLE'){hidden.push({el:s,v:s.style.visibility});s.style.visibility='hidden';}
    n=par;}
}
function costruisciUI(){
  root.innerHTML=`
  <div id="sgCross"></div>
  <div id="sgHelp" class="pan">
   <b>${esc(G.courseName(CUR))}</b> — muoviti e clicca sui punti da segnalare.<br>
   <span class="k">W A S D</span> muovi · <span class="k">E</span>/<span class="k">Spazio</span> sali · <span class="k">Q</span>/<span class="k">C</span> scendi ·
   <span class="k">Shift</span> veloce · rotella = velocità<br>
   tasto <b>destro</b> trascinato (o frecce) = guarda · clic <b>sinistro</b> = nuova segnalazione ·
   <span class="k">H</span> nascondi aiuto
   <div id="sgFocus" style="display:none;margin-top:6px;color:#ffb347;font-weight:600;cursor:pointer">⚠ La tastiera non arriva allo strumento: clicca qui, poi usa W A S D</div>
  </div>
  <div id="sgPos" class="pan"></div>
  <div id="sgList" class="pan">
   <div class="hd"><div class="t">Segnalazioni — ${esc(G.courseName(CUR))}</div>
    <div class="row"><button id="sgCambia">Cambia tracciato</button><button id="sgRic" title="Ricarica il gioco (per vedere le modifiche fatte) restando qui">Ricarica</button></div>
    <div class="row">
     <span>punto n°</span><input id="sgWp" type="number" min="0"><button id="sgVai">Vai</button></div>
    <div class="row"><span style="font-size:12px;color:#999">velocità <span id="sgVel"></span></span><span id="sgSave"></span></div></div>
   <div class="items" id="sgItems"></div>
   <div id="sgInvio"><div class="row"><label style="font-size:12px;display:flex;gap:4px;align-items:center;cursor:pointer"><input type="checkbox" id="sgTutte">tutte</label>
     <button class="pri" id="sgAvvia" disabled></button></div><div id="sgAscolto"></div></div>
  </div>`;
  setSave(saveState);
  document.getElementById('sgFocus').onclick=()=>{window.focus();document.body.tabIndex=-1;document.body.focus();};
  document.getElementById('sgCambia').onclick=()=>{window.__SEGNA.on=false;CUR=null;mostraTracciati();};
  document.getElementById('sgRic').onclick=()=>{
    sessionStorage.setItem('sgPosa',JSON.stringify({c:CUR,p:camera.position.toArray(),yaw:cam.yaw,pitch:cam.pitch,speed:cam.speed}));
    location.href=location.pathname+'?segnalazioni&c='+CUR;};
  document.getElementById('sgAvvia').onclick=avvia;
  document.getElementById('sgTutte').onchange=e=>{for(const p of ELENCO) if(p.corso===CUR){if(e.target.checked) SEL.add(p.id);else SEL.delete(p.id);}elencoUI();aggiornaInvio();};
  const wpIn=document.getElementById('sgWp');
  document.getElementById('sgVai').onclick=()=>{if(wpIn.value!=='') vaiAlPunto(+wpIn.value);wpIn.blur();};
  wpIn.onkeydown=e=>{if(e.key==='Enter'){vaiAlPunto(+wpIn.value);wpIn.blur();}};
  elencoUI();aggiornaInvio();leggiStato();
}
function elencoUI(sel){
  const box=document.getElementById('sgItems');if(!box) return;const sc=box.scrollTop;
  const L=ELENCO.filter(p=>p.corso===CUR);
  if(!L.length){box.innerHTML='<div style="color:#999;padding:8px">Nessuna segnalazione su questo tracciato.<br>Clicca su un punto della scena per aggiungerne una.</div>';return;}
  box.innerHTML=L.map(p=>{const t=tipo(p.tipo),v=STATO.voci[p.id],S=v&&STATI[v.stato];return `<div class="it${p.id===sel?' sel':''}" data-id="${p.id}">
    <div class="h"><input type="checkbox"${SEL.has(p.id)?' checked':''} title="da fare adesso"><span class="dot" style="background:${t.c}"></span><span class="n">#${p.n}</span><span>${t.t}</span>${S?`<span class="stato" style="background:${S[1]}">${S[0]}</span>`:''}</div>
    <div class="note">${esc(p.nota||'(senza nota)')}</div>${v&&v.nota?`<div class="risp">Claude: ${esc(v.nota)}</div>`:''}
    <div class="meta">punto ${p.wp} · ${p.latM>=0?'destra':'sinistra'} ${Math.abs(p.latM)} m${p.oggetto&&p.oggetto.mat?' · '+esc(p.oggetto.mat):''}</div>
    <div class="b"><button data-a="vai">Vai</button><button data-a="mod">Modifica</button><button data-a="del">Elimina</button></div></div>`;}).join('');
  box.scrollTop=sc;
  box.querySelectorAll('.it').forEach(el=>{const p=ELENCO.find(q=>q.id===el.dataset.id);
    el.querySelector('input').onchange=e=>{if(e.target.checked) SEL.add(p.id);else SEL.delete(p.id);aggiornaInvio();};
    el.querySelectorAll('button').forEach(b=>b.onclick=()=>{
      if(b.dataset.a==='vai'){camera.position.fromArray(p.cam.p);cam.yaw=p.cam.yaw;cam.pitch=p.cam.pitch;elencoUI(p.id);}
      else if(b.dataset.a==='mod') dialogo(p,null);
      else chiedi('Eliminare la segnalazione #'+p.n+'?',null,'Elimina').then(ok=>{if(!ok) return;ELENCO.splice(ELENCO.indexOf(p),1);fetch('/segnalazioni/foto/'+p.id+'.jpg/elimina',{method:'POST',body:'x'}).catch(()=>{});SEL.delete(p.id);salvaElenco();aggiornaPins();elencoUI();aggiornaInvio();});
    });});
}

// ---- segnaposti in 3D ----
const labelTex=new Map();
function etichetta(n,col){
  const cv=document.createElement('canvas');cv.width=96;cv.height=96;const g=cv.getContext('2d');
  g.fillStyle=col;g.beginPath();g.arc(48,48,40,0,Math.PI*2);g.fill();g.lineWidth=6;g.strokeStyle='#111';g.stroke();
  g.fillStyle='#111';g.font='bold 44px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(String(n),48,51);
  return new T.CanvasTexture(cv);
}
function aggiornaPins(){
  if(pinGroup){scene.remove(pinGroup);pinGroup.traverse(o=>{if(o.material){if(o.material.map) o.material.map.dispose();o.material.dispose();}if(o.geometry) o.geometry.dispose();});}
  pinGroup=new T.Group();pinGroup.name='segnalazioni';
  for(const p of ELENCO.filter(q=>q.corso===CUR)){
    const t=tipo(p.tipo),col=new T.Color(t.c);
    const stem=new T.Mesh(new T.CylinderGeometry(0.03,0.03,1.6,6),new T.MeshBasicMaterial({color:col,fog:false}));
    stem.position.set(p.pos[0],p.pos[1]+0.8,p.pos[2]);
    const ball=new T.Mesh(new T.SphereGeometry(0.1,12,8),new T.MeshBasicMaterial({color:col,fog:false}));
    ball.position.fromArray(p.pos);
    const sp=new T.Sprite(new T.SpriteMaterial({map:etichetta(p.n,t.c),depthTest:false,depthWrite:false,sizeAttenuation:false,fog:false}));
    sp.scale.set(0.045,0.045,1);sp.position.set(p.pos[0],p.pos[1]+1.75,p.pos[2]);sp.renderOrder=999;
    pinGroup.add(stem,ball,sp);
  }
  scene.add(pinGroup);
}

// ---- clic: cosa c'è sotto il puntatore ----
const rc=new T.Raycaster();rc.layers.enableAll();
function colpisci(nx,ny){
  rc.setFromCamera(new T.Vector2(nx,ny),camera);rc.camera=camera;rc.far=600;
  const skip=new Set(G.skip());const L=[];
  scene.traverseVisible(o=>{if((o.isMesh||o.isInstancedMesh)&&!skip.has(o)&&!(pinGroup&&isIn(o,pinGroup))&&o.material&&o.material.visible!==false) L.push(o);});
  const hits=rc.intersectObjects(L,false);
  for(const h of hits){const m=Array.isArray(h.object.material)?h.object.material[h.face&&h.face.materialIndex||0]:h.object.material;
    if(m&&m.opacity!==undefined&&m.transparent&&m.opacity<0.05) continue;return h;}
  return null;
}
function isIn(o,g){for(let n=o;n;n=n.parent) if(n===g) return true;return false;}
function infoOggetto(h){
  const o=h.object,m=Array.isArray(o.material)?o.material[h.face&&h.face.materialIndex||0]:o.material;
  const nomi=[];for(let n=o;n&&n!==scene&&nomi.length<4;n=n.parent) if(n.name) nomi.push(n.name);
  const tex=m&&m.map&&(m.map.name||(m.map.image&&m.map.image.src&&m.map.image.src.slice(-60)))||'';
  const ud={};for(const k of Object.keys(o.userData||{}).slice(0,8)){const v=o.userData[k];if(v===null||['string','number','boolean'].includes(typeof v)) ud[k]=v;}
  return {nome:nomi.join(' < '),tipo:o.type,mat:(m&&(m.name||m.type))||'',colore:m&&m.color?'#'+m.color.getHexString():'',tex,
    istanza:h.instanceId===undefined?null:h.instanceId,ud,dist:Math.round(h.distance*100)/100,
    normale:h.face?h.face.normal.clone().transformDirection(o.matrixWorld).toArray().map(v=>Math.round(v*100)/100):null};
}

// ---- foto: il fotogramma appena disegnato, con il punto cerchiato ----
let fotoReq=null;
function scattaFoto(){
  const r=fotoReq;fotoReq=null;
  const W=1280,H=Math.round(W*canvas.height/canvas.width),cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const g=cv.getContext('2d');g.drawImage(canvas,0,0,W,H);
  if(r.punto){const v=new T.Vector3().fromArray(r.punto).project(camera);
    if(v.z<1){const x=(v.x+1)/2*W,y=(1-v.y)/2*H;g.lineWidth=4;g.strokeStyle='#ff2d2d';g.beginPath();g.arc(x,y,26,0,Math.PI*2);g.stroke();
      g.lineWidth=2;g.strokeStyle='#fff';g.beginPath();g.arc(x,y,30,0,Math.PI*2);g.stroke();}}
  cv.toBlob(b=>r.cb(b,cv.toDataURL('image/jpeg',0.6)),'image/jpeg',0.86);
}

function nuovaSegnalazione(nx,ny){
  const h=colpisci(nx,ny);
  if(!h){avviso('Nessun oggetto sotto il puntatore (cielo?)');return;}
  const pos=h.point.toArray().map(v=>Math.round(v*1000)/1000),near=G.nearest(h.point.x,h.point.y,h.point.z);
  const n=ELENCO.reduce((a,p)=>Math.max(a,p.n||0),0)+1;
  const p={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),n,corso:CUR,tracciato:G.courseName(CUR),tipo:'correggere',nota:'',
    pos,wp:near.i,latM:near.latM,altM:near.altM,galleria:near.tunnel,oggetto:infoOggetto(h),
    cam:{p:camera.position.toArray().map(v=>Math.round(v*1000)/1000),yaw:+cam.yaw.toFixed(4),pitch:+cam.pitch.toFixed(4),fov:camera.fov},
    data:new Date().toISOString()};
  p.foto='foto/'+p.id+'.jpg';
  fotoReq={punto:pos,cb:(blob,url)=>dialogo(p,{blob,url})};
}
let dlgOpen=false;
function dialogo(p,foto){
  dlgOpen=true;const nuova=!!foto;
  const d=document.createElement('div');d.id='sgDlg';d.className='pan';
  d.innerHTML=`<h3>${nuova?'Nuova segnalazione':'Segnalazione'} #${p.n}</h3>
   <img src="${foto?foto.url:'/segnalazioni/'+p.foto+'?'+Date.now()}" alt="">
   <div class="meta">punto ${p.wp} · ${p.latM>=0?'destra':'sinistra'} ${Math.abs(p.latM)} m · ${p.altM>=0?'+':''}${p.altM} m${p.oggetto&&p.oggetto.mat?' · '+esc(p.oggetto.mat):''}</div>
   <div class="tipi">${TIPI.map(t=>`<label><input type="radio" name="sgT" value="${t.k}"${p.tipo===t.k?' checked':''}><span style="color:${t.c}">●</span>${t.t}</label>`).join('')}</div>
   <textarea placeholder="Cosa va fatto qui? (es. buco nel terreno, casa che entra nella montagna, togliere il cartellone…)">${esc(p.nota)}</textarea>
   <div class="b"><button data-a="no">Annulla</button><button class="pri" data-a="ok">Salva</button></div>`;
  root.appendChild(d);const ta=d.querySelector('textarea');setTimeout(()=>ta.focus(),0);
  const chiudi=()=>{d.remove();dlgOpen=false;};
  d.querySelector('[data-a=no]').onclick=chiudi;
  const ok=async()=>{p.tipo=(d.querySelector('input[name=sgT]:checked')||{}).value||'altro';p.nota=ta.value.trim();
    if(nuova){ELENCO.push(p);if(!(await salvaFoto(p.id,foto.blob))) setSave('off');}
    chiudi();salvaElenco();aggiornaPins();elencoUI(p.id);};
  d.querySelector('[data-a=ok]').onclick=ok;
  ta.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();ok();}};
  d.addEventListener('keydown',e=>{if(e.key==='Escape') chiudi();});
}
let avvT=0;
function avviso(t){const el=document.getElementById('sgPos');if(el){el.textContent=t;el.style.color='#f99';avvT=performance.now()+2000;}}

// ---- comandi ----
const K={};
const inCampo=e=>{const t=e.target;return t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable);};
// (i tasti scritti nei riquadri dello strumento arrivano ai riquadri e si fermano lì, senza arrivare al gioco)
for(const ev of ['keydown','keyup']) root.addEventListener(ev,e=>e.stopPropagation());
root.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button,input[type=checkbox]');if(b&&!dlgOpen) setTimeout(()=>b.blur(),0);});
addEventListener('keydown',e=>{
  // (ai riquadri dello strumento solo mentre si scrive in un campo o con un riquadro aperto; col fuoco rimasto su un pulsante del
  // pannello, dopo un clic, i tasti muovono la telecamera — prima restavano al pulsante e non ci si muoveva più)
  if(root.contains(e.target)&&(inCampo(e)||dlgOpen)) return;
  e.stopImmediatePropagation();          // (il gioco non riceve tasti: la pagina è dello strumento)
  if(!window.__SEGNA.on||inCampo(e)||dlgOpen) return;
  if(root.contains(e.target)&&e.target.blur) e.target.blur();
  K[e.code]=true;
  if(e.code==='KeyH'){const h=document.getElementById('sgHelp');if(h) h.style.display=h.style.display==='none'?'':'none';}
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(e.code)) e.preventDefault();
},true);
addEventListener('keyup',e=>{K[e.code]=false;if(!(root.contains(e.target)&&(inCampo(e)||dlgOpen))) e.stopImmediatePropagation();},true);
addEventListener('blur',()=>{for(const k in K) K[k]=false;});
let drag=null;
const sulCanvas=e=>e.target===canvas||e.target===root;
addEventListener('mousedown',e=>{if(!window.__SEGNA.on||!sulCanvas(e)||dlgOpen) return;
  e.stopImmediatePropagation();
  if(e.button===2){drag={x:e.clientX,y:e.clientY};}
  else if(e.button===0){drag={x:e.clientX,y:e.clientY,click:true};}
},true);
addEventListener('mousemove',e=>{if(!window.__SEGNA.on||!drag) return;
  if(!drag.click){cam.yaw-=e.movementX*0.0035;cam.pitch=Math.max(-1.5,Math.min(1.5,cam.pitch-e.movementY*0.0035));}
},true);
addEventListener('mouseup',e=>{if(!window.__SEGNA.on||!drag) return;
  const d=drag;drag=null;
  if(d.click&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5){
    const r=canvas.getBoundingClientRect();nuovaSegnalazione((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height*2-1));}
},true);
addEventListener('contextmenu',e=>{if(window.__SEGNA.on&&sulCanvas(e)) e.preventDefault();},true);
addEventListener('wheel',e=>{if(!window.__SEGNA.on||!sulCanvas(e)) return;
  cam.speed=Math.max(0.5,Math.min(200,cam.speed*(e.deltaY<0?1.2:1/1.2)));},{capture:true,passive:true});

// ---- fotogramma ----
let posT=0;
const _v=new T.Vector3();
window.__SEGNA={on:false,
  // (per i controlli di Claude: inquadratura da un punto verso un altro, coordinate del mondo)
  vista(x,y,z,tx,ty,tz){camera.position.set(x,y,z);const dx=tx-x,dy=ty-y,dz=tz-z;cam.yaw=Math.atan2(-dx,-dz);cam.pitch=Math.atan2(dy,Math.hypot(dx,dz));},
  frame(dt){
  // (passo di tempo vero, non quello del gioco limitato a 1/30: nel browser interno dell'app i fotogrammi possono essere pochi al
  // secondo e con il passo limitato la telecamera quasi non si muoveva)
  {const now=performance.now();if(this._t) dt=Math.min(1,Math.max(dt,(now-this._t)/1000));this._t=now;}
  if(!dlgOpen){
    const sp=cam.speed*(K.ShiftLeft||K.ShiftRight?5:1)*dt;
    const fx=-Math.sin(cam.yaw),fz=-Math.cos(cam.yaw),rx=Math.cos(cam.yaw),rz=-Math.sin(cam.yaw);
    const cp=Math.cos(cam.pitch),spp=Math.sin(cam.pitch);
    let mx=0,my=0,mz=0;
    if(K.KeyW){mx+=fx*cp;my+=spp;mz+=fz*cp;}if(K.KeyS){mx-=fx*cp;my-=spp;mz-=fz*cp;}
    if(K.KeyD){mx+=rx;mz+=rz;}if(K.KeyA){mx-=rx;mz-=rz;}
    if(K.KeyE||K.Space) my+=1;if(K.KeyQ||K.KeyC) my-=1;
    camera.position.x+=mx*sp;camera.position.y+=my*sp;camera.position.z+=mz*sp;
    const rs=1.6*dt;if(K.ArrowLeft) cam.yaw+=rs;if(K.ArrowRight) cam.yaw-=rs;
    if(K.ArrowUp) cam.pitch=Math.min(1.5,cam.pitch+rs);if(K.ArrowDown) cam.pitch=Math.max(-1.5,cam.pitch-rs);
  }
  camera.rotation.order='YXZ';camera.rotation.set(cam.pitch,cam.yaw,0);camera.up.set(0,1,0);camera.fov=60;
  camera.updateMatrixWorld();
  const near=G.render();
  if(fotoReq) scattaFoto();
  if((posT+=dt)>0.15&&performance.now()>avvT){posT=0;const el=document.getElementById('sgPos');
    if(el){el.style.color='';el.textContent=`punto ${near.i}${near.tunnel?' (galleria)':''} · ${near.latM>=0?'destra':'sinistra'} ${Math.abs(near.latM)} m · quota ${near.altM>=0?'+':''}${near.altM} m`;}
    const v=document.getElementById('sgVel');if(v) v.textContent=(cam.speed/0.64).toFixed(1)+' m/s';
    const fz=document.getElementById('sgFocus');if(fz) fz.style.display=document.hasFocus()?'none':'';}
}};

// partenza: appena il gioco ha finito di avviarsi, al posto del titolo l'elenco dei tracciati
const via=()=>{const m=/[?&]c=(\d+)/.exec(location.search);if(m&&G.stages().some(s=>s.c===+m[1])) caricaElenco().then(()=>apri(+m[1]));else mostraTracciati();};
if(window.__dmBootDone) via();else addEventListener('dm-boot-end',via,{once:true});
})();
