// Dust & Motors - editor delle sequenze coi piloti (solo in locale: http://localhost:<porta>/?sequenze)
// Una sequenza è un elenco di inquadrature attorno all'auto (fine stage, intermezzi): per ognuna la telecamera (ferma o che si
// sposta), chi c'è, con quale movenza, dove, e un testo. Si prova qui, con l'auto vera al centro, e si salva in
// gioco/sequenze/<nome>.json (server locale strumenti/server_segnalazioni.py); il gioco le suona con seqStart (index.html).
// Misure in metri: origine a terra sotto il centro dell'auto, +z il muso, +x la sinistra dell'auto.
// Mouse: trascina lo sfondo per girare, Maiusc+trascina per spostarsi, rotella per avvicinarsi; i dischi a terra sono gli attori
// (quello più piccolo è il punto dove camminano). Tasti: spazio riproduce, Ctrl+Z annulla.
(function(){
if(!/[?&]sequenze\b/.test(location.search)||!window.__GAME) return;
const T=window.THREE,E=s=>window.__GAME.eval(s);
const start=()=>{
  let G;try{G=E('({CREW_CLIPS,SEQ_RIG,seqRigLoad,seqHas,SEQ,seqStart,seqStop,seqRewind,seqUpdate,crewAddMocap,crewMeshesOf,crewSeatsEmpty,renderer,carModels,carGroup,setCar,hideTitle,SEQ_WU,CAR_BASE_Y})');}catch(e){setTimeout(start,500);return;}
  if(!G.carModels||!G.carModels.raid||!G.carModels.raid.root){setTimeout(start,500);return;}
  try{G.hideTitle();}catch(e){}
  const U=G.SEQ_WU;   // (unità del gioco per metro di sequenza: i piloti sono alti come il pubblico, l'auto si ingrandisce di 1/U)
  const R=G.renderer,S=new T.Scene();S.background=new T.Color(0xb9c3cc);S.fog=new T.Fog(0xb9c3cc,30,90);
  S.add(new T.HemisphereLight(0xdfe8f2,0x6a5f52,.55));const sun=new T.DirectionalLight(0xfff1dc,1.0);sun.position.set(5,9,6);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.5,far:30});sun.shadow.bias=-.0015;sun.shadow.normalBias=.06;S.add(sun);
  {const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');g.fillStyle='#8f8d86';g.fillRect(0,0,512,512);
    g.strokeStyle='#77756f';g.lineWidth=2;for(let i=0;i<=512;i+=64){g.beginPath();g.moveTo(i,0);g.lineTo(i,512);g.moveTo(0,i);g.lineTo(512,i);g.stroke();}
    g.strokeStyle='#c9962c';g.lineWidth=4;g.beginPath();g.moveTo(256,0);g.lineTo(256,512);g.stroke();   // (la riga gialla è l'asse dell'auto)
    const ft=new T.CanvasTexture(c);ft.wrapS=ft.wrapT=T.RepeatWrapping;ft.repeat.set(10,10);ft.anisotropy=8;
    const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshStandardMaterial({map:ft,roughness:.9}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;S.add(floor);}
  const cam=new T.PerspectiveCamera(40,1,.05,200),V=()=>new T.Vector3(),clone=o=>JSON.parse(JSON.stringify(o)),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),r2=v=>Math.round(v*100)/100;
  // ---- stato ----
  const CARS={hatch:'WRC Rally1',classic:'Coupé \'70',raid:'Rally Raid',buggy:'Buggy'},seqs={},undo=[];
  let seq=null,si=0,ts=0,play=false,preview=false,dirty=false,carId=null,crew=[],crewVis=[];
  const O={yaw:.7,pitch:.25,dist:9,c:[0,1,0],fov:40};let camS=null;   // (camS: l'inquadratura decisa dalla sequenza)
  const nuova=n=>({nome:n,info:'',auto:E('curCarId'),vuota:true,fine:'ripeti',attori:[{id:'pilota',who:0},{id:'navigatrice',who:1}],
    inq:[{dur:4,testo:'',cam:{p:[5.2,1.6,6.6],g:[0,1,0],fov:40},att:{pilota:{clip:'mc_attesa',x:1.95,z:.8,ry:.5},navigatrice:{clip:'mc_attesa',x:-1.95,z:.8,ry:-.5}}}]});
  const shot=()=>seq.inq[si];
  function snap(){undo.push(JSON.stringify(seq));if(undo.length>80) undo.shift();dirty=true;stat();}
  function doUndo(){const s=undo.pop();if(!s) return;const o=JSON.parse(s);seqs[seq.nome]=seq=o;si=Math.min(si,seq.inq.length-1);restart();ui();}
  // ---- auto in scena (in metri: il gruppo dell'auto del gioco, rimpicciolito di 1/unità) ----
  function putCar(){const id=seq.auto||'hatch';if(id!==carId){crew.forEach((q,i)=>q.visible=crewVis[i]);if(carId) G.crewSeatsEmpty(G.carModels[carId].root,false);G.setCar(id);carId=id;crew=G.crewMeshesOf(G.carModels[id].root);crewVis=crew.map(q=>q.visible);}
    const cg=G.carGroup;if(cg.parent!==S) S.add(cg);cg.scale.setScalar(1/U);cg.position.set(0,G.CAR_BASE_Y/U,0);cg.quaternion.identity();cg.visible=true;
    cg.children.forEach(q=>{if(q.isSprite) q.visible=false;});crew.forEach((q,i)=>q.visible=seq.vuota===false?crewVis[i]:false);G.crewSeatsEmpty(G.carModels[carId].root,seq.vuota!==false);}
  // ---- riproduzione: il motore è quello del gioco (seqStart / seqUpdate) ----
  const cap=document.createElement('div');
  const host={parent:S,size:1024,shadows:true,defs:[],mute:false,cam(p,g,fov){if(!host.mute) camS={p,g,fov};},caption(t){cap.textContent=t;cap.style.display=t?'':'none';},loop:false};
  function restart(){putCar();let d=null;G.carModels[carId].root.traverse(q=>{if(!d&&q.userData.crewDefs) d=q.userData.crewDefs;});host.defs=d||[];G.seqStart(seq,host);seek();}
  const before=i=>seq.inq.slice(0,i).reduce((a,q)=>a+q.dur,0),total=()=>before(seq.inq.length);
  // (porta la sequenza all'istante ts dell'inquadratura si, rifacendola dall'inizio: così le movenze che continuano sono giuste)
  function seek(){if(!G.SEQ.on) return;const fine=seq.fine;seq.fine='ripeti';host.mute=true;G.seqRewind();const tg=before(si)+Math.min(ts,shot().dur-.001);let t=0;while(t<tg-1e-6){const d=Math.min(1/30,tg-t);G.seqUpdate(d);t+=d;}
    host.mute=false;G.seqUpdate(0);seq.fine=fine;}
  // ---- pannelli ----
  const st=document.createElement('style');st.textContent=`body *{visibility:hidden!important}#game,.sqP,.sqP *,#sqCap{visibility:visible!important}
    .sqP{position:fixed;background:rgba(20,26,18,.93);color:#e8eadf;font:13px "Saira Semi Condensed",sans-serif;border-radius:10px;padding:10px 12px;z-index:99999;box-sizing:border-box}
    #sqL{left:12px;top:12px;width:250px;max-height:calc(100vh - 24px);overflow:auto}#sqR{right:12px;top:12px;width:310px;max-height:calc(100vh - 24px);overflow:auto}#sqB{left:274px;right:334px;bottom:12px}
    .sqP h3{margin:0 0 6px;font:600 21px "Teko",sans-serif;color:#f4cf72;letter-spacing:.5px}.sqP h4{margin:10px 0 3px;font:600 13px "Saira Semi Condensed",sans-serif;color:#f4cf72;text-transform:uppercase;letter-spacing:.6px}
    .sqP button,.sqP select,.sqP input[type=text],.sqP input[type=number]{background:#2d3a27;color:#e8eadf;border:1px solid #4d5e43;border-radius:6px;padding:4px 7px;margin:2px;font:inherit}
    .sqP button{cursor:pointer}.sqP button:hover{background:#3b4c33}.sqP button.on{background:#c9962c;color:#141c11;border-color:#f4cf72}.sqP button.go{background:#4f7a2c;border-color:#8fc058}
    .sqP .it{display:block;width:calc(100% - 4px);text-align:left}.sqP .info{color:#b9bfae;font-size:12px;margin:5px 0}.sqP label{margin-right:8px}.sqP .row{margin:5px 0}.sqP input[type=number]{width:58px}
    .sqP .sl{display:grid;grid-template-columns:92px 1fr 40px;align-items:center;gap:4px;margin:1px 0}.sqP .sl input{width:100%;margin:0}.sqP .sl span:last-child{text-align:right;color:#b9bfae;font-size:12px}
    #sqCap{position:fixed;left:50%;bottom:150px;transform:translateX(-50%);max-width:60%;padding:.4em 1em;border-radius:.5em;background:rgba(10,14,9,.72);color:#f4efe2;font:600 24px "Saira Semi Condensed",sans-serif;text-align:center;z-index:99998;pointer-events:none;display:none}`;document.head.appendChild(st);
  cap.id='sqCap';document.body.appendChild(cap);
  const mk=(id,html)=>{const d=document.createElement('div');d.id=id;d.className='sqP';d.innerHTML=html;document.body.appendChild(d);return d;},$=id=>document.getElementById(id);
  const PL=mk('sqL',`<h3>Editor delle sequenze</h3><div id="sqList"></div>
    <div class="row"><input type="text" id="sqName" placeholder="nome_nuovo" style="width:110px"><button id="sqNew">Nuova</button><button id="sqDup">Duplica</button></div>
    <h4>Sequenza</h4><div class="row"><input type="text" id="sqInfo" placeholder="descrizione" style="width:calc(100% - 6px)"></div>
    <div class="row">Auto <select id="sqCar">${Object.entries(CARS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></div>
    <div class="row"><label><input type="checkbox" id="sqVuota"> auto vuota (i piloti sono fuori)</label></div>
    <div class="row">Alla fine <select id="sqFine"><option value="ripeti">resta sull'ultima inquadratura</option><option value="ferma">finisce</option></select></div>
    <div class="row"><button id="sqSave" class="go">Salva</button> <span id="sqSt" class="info"></span></div>
    <div class="info">La sequenza «arrivo» parte da sola a fine stage, quando l'auto è ferma. Trascina lo sfondo per girare, Maiusc+trascina per spostarti, rotella per avvicinarti. I dischi a terra sono gli attori: si trascinano.</div>`);
  const PB=mk('sqB',`<div class="row"><button id="sqPlay">▶ Riproduci</button><label><input type="checkbox" id="sqPrev"> vista dalla telecamera</label>
    <button id="sqAdd">+ Inquadratura</button><button id="sqDel">− Inquadratura</button><button id="sqUp">◀ sposta</button><button id="sqDn">sposta ▶</button><button id="sqUndo">Annulla</button> <span id="sqTime" class="info"></span></div>
    <div id="sqShots" class="row"></div><input type="range" id="sqScrub" min="0" max="1000" value="0" style="width:100%">`);
  const PR=mk('sqR','');
  function stat(m){$('sqSt').textContent=m||(dirty?'modifiche non salvate':'');}
  function listSeq(){$('sqList').innerHTML=Object.keys(seqs).map(n=>`<button class="it${seq&&seq.nome===n?' on':''}" data-n="${n}">${n.replace(/_/g,' ')}</button>`).join('')||'<div class="info">Nessuna sequenza: scrivi un nome e premi Nuova.</div>';
    PL.querySelectorAll('.it').forEach(b=>b.onclick=()=>open(b.dataset.n));}
  function open(n){seq=seqs[n];si=0;ts=0;undo.length=0;dirty=false;play=false;restart();ui();}
  // (◆ = scheletro completo con l'animazione Mixamo, SEQ_RIG; ● = movenza di prima da motion capture. Se un attore ha anche una sola
  //  movenza senza ◆ nella sequenza, il gioco usa per lui la figura di prima)
  const clipOpts=(v,none)=>(none?`<option value="">${none}</option>`:'')+[...new Set([...Object.keys(G.SEQ_RIG),...Object.keys(G.CREW_CLIPS)])].map(n=>{const c=G.CREW_CLIPS[n]||{};
    return `<option value="${n}"${n===v?' selected':''}>${G.SEQ_RIG[n]?'◆ ':c.mocap?'● ':''}${n.replace('mc_','').replace(/_/g,' ')}${c.inq==='mezzobusto'?' (mezzo busto)':''}</option>`;}).join('');
  // (pannello di destra: l'inquadratura scelta)
  function ui(){listSeq();if(!seq){PR.innerHTML='<h3>Inquadratura</h3><div class="info">Apri o crea una sequenza.</div>';$('sqShots').innerHTML='';return;}
    $('sqInfo').value=seq.info||'';$('sqCar').value=seq.auto||'hatch';$('sqVuota').checked=seq.vuota!==false;$('sqFine').value=seq.fine==='ripeti'?'ripeti':'ferma';
    $('sqShots').innerHTML=seq.inq.map((q,i)=>`<button data-i="${i}" class="${i===si?'on':''}">${i+1} · ${q.dur}s${q.testo?' “':''}</button>`).join('');
    PB.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{si=+b.dataset.i;ts=0;play=false;seek();ui();});
    const q=shot(),c=q.cam;let h=`<h3>Inquadratura ${si+1} di ${seq.inq.length}</h3>
      <div class="row">Durata <input type="number" data-k="dur" step="0.5" min="0.3" value="${q.dur}"> s</div>
      <div class="row"><input type="text" data-k="testo" placeholder="testo sullo schermo (facoltativo)" value="${(q.testo||'').replace(/"/g,'&quot;')}" style="width:calc(100% - 6px)"></div>
      <h4>Telecamera</h4><div class="info">Inquadra con il mouse, poi fissa l'inizio; se vuoi che si muova, sposta la vista e fissa anche la fine.</div>
      <div class="row"><button data-c="p1">Fissa inizio</button><button data-c="p2">Fissa fine</button><button data-c="fix"${c.p2?'':' disabled'}>Ferma (togli fine)</button></div>
      <div class="row"><button data-c="g1">Vai all'inizio</button><button data-c="g2"${c.p2?'':' disabled'}>Vai alla fine</button> <span class="info">${c.p2?'si muove':'ferma'}</span></div>
      <div class="sl"><span>Obiettivo</span><input type="range" data-k="fov" min="15" max="80" step="1" value="${c.fov||40}"><span>${c.fov||40}°</span></div>`;
    for(const a of seq.attori){const e=q.att&&q.att[a.id];h+=`<h4>${a.id}</h4><div class="row"><label><input type="checkbox" data-a="${a.id}" data-k="on"${e?' checked':''}> in scena</label></div>`;if(!e) continue;
      h+=`<div class="row">Movenza <select data-a="${a.id}" data-k="clip">${clipOpts(e.clip)}</select></div>
        <div class="row">x <input type="number" data-a="${a.id}" data-k="x" step="0.1" value="${e.x||0}"> z <input type="number" data-a="${a.id}" data-k="z" step="0.1" value="${e.z||0}"></div>
        <div class="sl"><span>Girato</span><input type="range" data-a="${a.id}" data-k="ry" min="-180" max="180" step="5" value="${Math.round((e.ry||0)*180/Math.PI)}"><span>${Math.round((e.ry||0)*180/Math.PI)}°</span></div>
        <div class="row"><label><input type="checkbox" data-a="${a.id}" data-k="t0on"${e.t0!=null?' checked':''}> parte dal secondo</label><input type="number" data-a="${a.id}" data-k="t0" step="0.5" min="0" value="${e.t0||0}"${e.t0!=null?'':' disabled'}></div>
        <div class="row"><label><input type="checkbox" data-a="${a.id}" data-k="walk"${e.verso?' checked':''}> cammina fino a</label>${e.verso?`x <input type="number" data-a="${a.id}" data-k="vx" step="0.1" value="${e.verso[0]}"> z <input type="number" data-a="${a.id}" data-k="vz" step="0.1" value="${e.verso[1]}">`:''}</div>
        ${e.verso?`<div class="row">poi <select data-a="${a.id}" data-k="poi">${clipOpts(e.poi,'continua a camminare sul posto')}</select></div>`:''}`;}
    PR.innerHTML=h;
    PR.querySelectorAll('[data-k]').forEach(el=>{const ev=el.type==='range'?'input':'change';if(el.type==='range') el.addEventListener('pointerdown',snap);el.addEventListener(ev,()=>setK(el));});
    PR.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>camCmd(b.dataset.c));}
  function setK(el){const q=shot(),k=el.dataset.k,a=el.dataset.a,v=el.type==='checkbox'?el.checked:el.value;if(el.type!=='range') snap();
    if(!a){if(k==='dur') q.dur=Math.max(.3,+v||q.dur);else if(k==='testo') q.testo=v;else if(k==='fov'){q.cam.fov=+v;O.fov=+v;el.nextElementSibling.textContent=v+'°';seek();return;}}
    else{q.att=q.att||{};let e=q.att[a];
      if(k==='on'){if(v) q.att[a]={clip:'mc_attesa',x:a==='pilota'?1.95:-1.95,z:.8,ry:0};else delete q.att[a];}
      else if(k==='clip') e.clip=v;else if(k==='x'||k==='z') e[k]=+v||0;else if(k==='ry'){e.ry=r2(+v*Math.PI/180);el.nextElementSibling.textContent=v+'°';seek();return;}
      else if(k==='t0on'){if(v) e.t0=0;else delete e.t0;}else if(k==='t0') e.t0=Math.max(0,+v||0);
      else if(k==='walk'){if(v){e.verso=[r2((e.x||0)),r2((e.z||0)+2)];if(e.clip!=='mc_camminata'&&!(G.CREW_CLIPS[e.clip]&&G.CREW_CLIPS[e.clip].ciclo)) e.clip=G.seqHas('mc_camminata')?'mc_camminata':'camminata';}else{delete e.verso;delete e.poi;}}
      else if(k==='vx') e.verso[0]=+v||0;else if(k==='vz') e.verso[1]=+v||0;else if(k==='poi'){if(v) e.poi=v;else delete e.poi;}}
    seek();ui();}
  const camNow=()=>{const p=cam.position;return {p:[r2(p.x),r2(p.y),r2(p.z)],g:O.c.map(r2)};};
  function goCam(p,g){O.c=g.slice();const d=V().set(p[0]-g[0],p[1]-g[1],p[2]-g[2]);O.dist=d.length();O.pitch=Math.asin(clamp(d.y/O.dist,-1,1));O.yaw=Math.atan2(d.x,d.z);}
  function camCmd(c){const q=shot().cam;if(c==='g1'){goCam(q.p,q.g);O.fov=q.fov||40;setPrev(false);return;}if(c==='g2'){goCam(q.p2,q.g2);setPrev(false);return;}
    snap();const n=camNow();if(c==='p1'){q.p=n.p;q.g=n.g;q.fov=O.fov;}else if(c==='p2'){q.p2=n.p;q.g2=n.g;}else{delete q.p2;delete q.g2;}seek();ui();}
  function setPrev(v){preview=v;$('sqPrev').checked=v;}
  // ---- comandi ----
  const cleanName=()=>$('sqName').value.trim().toLowerCase().replace(/[^a-z0-9_]+/g,'_').replace(/^_+|_+$/g,'').slice(0,40);
  $('sqNew').onclick=()=>{const n=cleanName();if(!n||seqs[n]){stat('scrivi un nome nuovo');return;}seqs[n]=nuova(n);open(n);dirty=true;stat();};
  $('sqDup').onclick=()=>{const n=cleanName();if(!seq||!n||seqs[n]){stat('scrivi un nome nuovo');return;}seqs[n]=Object.assign(clone(seq),{nome:n});open(n);dirty=true;stat();};
  $('sqInfo').onchange=e=>{snap();seq.info=e.target.value;};$('sqCar').onchange=e=>{snap();seq.auto=e.target.value;restart();};
  $('sqVuota').onchange=e=>{snap();seq.vuota=e.target.checked;putCar();};$('sqFine').onchange=e=>{snap();seq.fine=e.target.value;};
  $('sqSave').onclick=()=>{if(!seq) return;stat('salvo…');fetch('/sequenze/'+seq.nome+'.json',{method:'POST',body:JSON.stringify(seq)}).then(r=>{if(!r.ok) throw new Error(r.status);dirty=false;stat('salvata in gioco/sequenze/'+seq.nome+'.json');}).catch(e=>stat('non salvata: '+e.message));};
  const setPlay=v=>{play=v;$('sqPlay').textContent=v?'⏸ Pausa':'▶ Riproduci';if(v){setPrev(true);host.loop=true;if(ts>=shot().dur-.05&&si===seq.inq.length-1){si=0;ts=0;}seek();}else host.loop=false;};
  $('sqPlay').onclick=()=>{if(seq) setPlay(!play);};$('sqPrev').onchange=e=>{preview=e.target.checked;};$('sqUndo').onclick=doUndo;
  $('sqAdd').onclick=()=>{if(!seq) return;snap();const q=clone(shot());for(const id in q.att){const e=q.att[id];if(e.verso){e.x=e.verso[0];e.z=e.verso[1];if(e.poi) e.clip=e.poi;delete e.verso;delete e.poi;}delete e.t0;}seq.inq.splice(si+1,0,q);si++;ts=0;seek();ui();};
  $('sqDel').onclick=()=>{if(!seq||seq.inq.length<2) return;snap();seq.inq.splice(si,1);si=Math.min(si,seq.inq.length-1);ts=0;seek();ui();};
  const move=d=>{const j=si+d;if(!seq||j<0||j>=seq.inq.length) return;snap();const q=seq.inq.splice(si,1)[0];seq.inq.splice(j,0,q);si=j;ts=0;seek();ui();};
  $('sqUp').onclick=()=>move(-1);$('sqDn').onclick=()=>move(1);
  $('sqScrub').oninput=e=>{if(!seq) return;setPlay(false);let t=e.target.value/1000*total(),i=0;while(i<seq.inq.length-1&&t>=seq.inq[i].dur){t-=seq.inq[i].dur;i++;}const ch=i!==si;si=i;ts=t;seek();if(ch) ui();};
  // ---- mouse: orbita, spostamento, attori a terra ----
  const ray=new T.Raycaster(),ndc=new T.Vector2(),ground=new T.Plane(new T.Vector3(0,1,0),0);let drag=null,dragA=null;
  const hG=new T.BufferGeometry(),hP=new Float32Array(12*3),hC=new Float32Array(12*3);hG.setAttribute('position',new T.BufferAttribute(hP,3));hG.setAttribute('color',new T.BufferAttribute(hC,3));
  const hPts=new T.Points(hG,new T.PointsMaterial({size:16,sizeAttenuation:false,depthTest:false,vertexColors:true,transparent:true}));hPts.renderOrder=12;hPts.frustumCulled=false;S.add(hPts);
  const lG=new T.BufferGeometry(),lP=new Float32Array(16*3);lG.setAttribute('position',new T.BufferAttribute(lP,3));
  const lines=new T.LineSegments(lG,new T.LineBasicMaterial({color:0xffd23a,depthTest:false,transparent:true}));lines.renderOrder=11;lines.frustumCulled=false;S.add(lines);
  const ACOL=[[.3,.7,1],[1,.35,.75]];
  function handles(){const L=[];if(!seq) return L;const q=shot();seq.attori.forEach((a,k)=>{const e=q.att&&q.att[a.id];if(!e) return;L.push({a:a.id,k:'pos',p:[e.x||0,.03,e.z||0],col:ACOL[k%2]});if(e.verso) L.push({a:a.id,k:'verso',p:[e.verso[0],.03,e.verso[1]],col:ACOL[k%2].map(v=>v*.6+.4)});});return L;}
  const toNdc=e=>{const r=R.domElement.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height*2-1));return r;};
  R.domElement.addEventListener('pointerdown',e=>{if(seq&&!preview&&!play){const r=toNdc(e);let b=null,bd=20;for(const h of handles()){const q=V().set(...h.p).project(cam),x=(q.x+1)/2*r.width+r.left,y=(1-q.y)/2*r.height+r.top,d=Math.hypot(x-e.clientX,y-e.clientY);if(q.z<1&&d<bd){bd=d;b=h;}}
      if(b){dragA=b;snap();return;}}
    drag=[e.clientX,e.clientY,e.shiftKey];});
  addEventListener('pointerup',()=>{if(dragA){dragA=null;ui();}drag=null;});
  addEventListener('pointermove',e=>{if(dragA){toNdc(e);ray.setFromCamera(ndc,cam);const X=V();if(ray.ray.intersectPlane(ground,X)){const en=shot().att[dragA.a];if(dragA.k==='pos'){en.x=r2(X.x);en.z=r2(X.z);}else en.verso=[r2(X.x),r2(X.z)];seek();}return;}
    if(!drag||preview) return;const dx=e.clientX-drag[0],dy=e.clientY-drag[1];
    if(drag[2]){const k=O.dist*.0016,sx=Math.cos(O.yaw),sz=-Math.sin(O.yaw);O.c[0]-=sx*dx*k;O.c[2]-=sz*dx*k;O.c[1]=clamp(O.c[1]+dy*k,0,4);}
    else{O.yaw-=dx*.008;O.pitch=clamp(O.pitch+dy*.006,-.15,1.45);}drag=[e.clientX,e.clientY,drag[2]];});
  R.domElement.addEventListener('wheel',e=>{if(!preview) O.dist=clamp(O.dist*(e.deltaY>0?1.1:.9),.5,40);e.preventDefault();},{passive:false});
  addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)&&e.target.type!=='range'&&e.target.type!=='checkbox'){e.stopImmediatePropagation();return;}
    if(e.code==='Space'){if(seq) setPlay(!play);e.preventDefault();e.stopImmediatePropagation();}
    else if(e.code==='KeyZ'&&(e.ctrlKey||e.metaKey)){doUndo();e.preventDefault();e.stopImmediatePropagation();}},true);
  // ---- fotogramma ----
  let lastI=-1;
  window.__ANIM={on:true,sq:{state:()=>({seq:seq&&seq.nome,si,ts,play,preview,n:seq?seq.inq.length:0,on:G.SEQ.on,i:G.SEQ.i,dirty}),seqs,open,seek,cam:()=>cam,handles,get:()=>seq,O},frame(dt){
    if(seq&&play&&G.SEQ.on){G.seqUpdate(dt);si=G.SEQ.i;ts=G.SEQ.t;if(si!==lastI){lastI=si;ui();}}
    if(seq){const tt=before(si)+Math.min(ts,shot().dur),tot=total();$('sqTime').textContent=tt.toFixed(1)+' / '+tot.toFixed(1)+' s';if(play) $('sqScrub').value=Math.round(tt/tot*1000);}
    const w=innerWidth,h=innerHeight;cam.aspect=w/h;
    if(preview&&camS){cam.position.set(...camS.p);cam.fov=camS.fov;cam.lookAt(camS.g[0],camS.g[1],camS.g[2]);cam.clearViewOffset();}
    else{cam.position.set(O.c[0]+Math.sin(O.yaw)*Math.cos(O.pitch)*O.dist,O.c[1]+Math.sin(O.pitch)*O.dist,O.c[2]+Math.cos(O.yaw)*Math.cos(O.pitch)*O.dist);cam.fov=O.fov;cam.lookAt(O.c[0],O.c[1],O.c[2]);cam.clearViewOffset();}
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    // (dischi degli attori; le righe gialle: il percorso a piedi e la telecamera dell'inquadratura)
    const H=preview||play?[]:handles();hPts.visible=H.length>0;H.forEach((q,i)=>{hP.set(q.p,i*3);hC.set(q.col,i*3);});hG.setDrawRange(0,H.length);hG.attributes.position.needsUpdate=hG.attributes.color.needsUpdate=true;
    let nl=0;const seg=(a,b)=>{lP.set(a,nl*3);lP.set(b,nl*3+3);nl+=2;};
    if(seq&&!preview&&!play){const q=shot();for(const a of seq.attori){const e=q.att&&q.att[a.id];if(e&&e.verso) seg([e.x||0,.03,e.z||0],[e.verso[0],.03,e.verso[1]]);}
      const c=q.cam;if(c.p){seg(c.p,c.g);if(c.p2){seg(c.p,c.p2);seg(c.p2,c.g2);}}}
    lines.visible=nl>0;lG.setDrawRange(0,nl);lG.attributes.position.needsUpdate=true;
    R.shadowMap.needsUpdate=true;R.setRenderTarget(null);R.setViewport(0,0,R.domElement.width/R.getPixelRatio(),R.domElement.height/R.getPixelRatio());R.render(S,cam);}};
  ui();
  // (movenze salvate e da motion capture, le animazioni Mixamo dello scheletro completo, poi le sequenze)
  G.seqRigLoad(Object.keys(G.SEQ_RIG)).then(()=>fetch('movenze/indice.json?v='+Date.now())).then(r=>r.ok?r.json():[]).then(L=>Promise.all(L.map(c=>fetch('movenze/'+c.nome+'.json?v='+Date.now()).then(r=>r.json()).then(d=>G.crewAddMocap(d)))))
    .then(()=>fetch('sequenze/indice.json?v='+Date.now())).then(r=>r.ok?r.json():[]).then(L=>Promise.all(L.map(c=>fetch('sequenze/'+c.nome+'.json?v='+Date.now()).then(r=>r.json()).then(d=>{seqs[d.nome]=d;}))))
    .then(()=>{const n=Object.keys(seqs);if(n.length) open(seqs.arrivo?'arrivo':n[0]);else ui();window.__ANIM.pronto=true;}).catch(e=>{console.warn('sequenze',e);window.__ANIM.pronto=true;});
};
start();
})();
