// Dust & Motors - editor delle movenze dei piloti (solo in locale: http://localhost:<porta>/?animazioni)
// Il pilota con lo scheletro del gioco (makeFigure, CREW_CLIPS in index.html). A sinistra la scelta di tuta e movenza, sotto la
// linea del tempo con le chiavi, a destra la posa e i dati della movenza. A figura ferma compaiono le maniglie: bacino, sguardo,
// polsi, gomiti, caviglie, ginocchia; si trascinano col mouse e la posa diventa una chiave nell'istante in cui si è.
// Le movenze si salvano in gioco/movenze/<nome>.json (server locale strumenti/server_segnalazioni.py), da dove il gioco le legge
// con crewAddMocap; quelle da motion capture (strumenti/mocap/converti.py) hanno il pallino.
// Mouse: trascina lo sfondo per girare, rotella per avvicinarsi. Tasti: spazio pausa, ← → un fotogramma, K chiave, Canc toglie la
// chiave, Ctrl+Z annulla, S scheletro.
(function(){
if(!/[?&]animazioni\b/.test(location.search)||!window.__GAME) return;
const T=window.THREE,E=s=>window.__GAME.eval(s);
const start=()=>{
  let G;try{G=E('({makeFigure,CREW_CLIPS,CREW_PROPS,crewLerp,crewAddMocap,PJ,renderer,carModels,hideTitle})');}catch(e){setTimeout(start,500);return;}
  if(!G.carModels||!G.carModels.raid||!G.carModels.raid.root){setTimeout(start,500);return;}
  try{G.hideTitle();}catch(e){}
  const R=G.renderer,S=new T.Scene();S.background=new T.Color(0xb9c3cc);S.fog=new T.Fog(0xb9c3cc,14,40);
  S.add(new T.HemisphereLight(0xdfe8f2,0x6a5f52,.5));const sun=new T.DirectionalLight(0xfff1dc,1.0);sun.position.set(3,6,4);sun.castShadow=true;
  // (bias largo: il corpo che si muove non fa strisce d'ombra tremolanti su sé stesso)
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.5,far:20});sun.shadow.bias=-.0015;sun.shadow.normalBias=.06;S.add(sun);
  // (pavimento a quadri di 50 cm)
  {const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');g.fillStyle='#8f8d86';g.fillRect(0,0,512,512);
    g.strokeStyle='#77756f';g.lineWidth=2;for(let i=0;i<=512;i+=64){g.beginPath();g.moveTo(i,0);g.lineTo(i,512);g.moveTo(0,i);g.lineTo(512,i);g.stroke();}
    const ft=new T.CanvasTexture(c);ft.wrapS=ft.wrapT=T.RepeatWrapping;ft.repeat.set(5,5);ft.anisotropy=8;
    const floor=new T.Mesh(new T.PlaneGeometry(20,20),new T.MeshStandardMaterial({map:ft,roughness:.9}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;S.add(floor);}
  const cam=new T.PerspectiveCamera(40,1,.05,80);
  // (mobili di prova: sedia, tavolo, banco con la morsa, lavagna)
  const furn=new T.Group();S.add(furn);const wood=new T.MeshStandardMaterial({color:0x9a7a52,roughness:.8}),grey=new T.MeshStandardMaterial({color:0x5a6066,roughness:.6,metalness:.3});
  const box=(m,x,y,z,w,h,d)=>{const q=new T.Mesh(new T.BoxGeometry(w,h,d),m);q.position.set(x,y,z);q.castShadow=q.receiveShadow=true;furn.add(q);return q;};
  const CTX={
    seduto_pc:()=>{chair(.46);table(.76);},seduto_roadbook:()=>{chair(.44);table(.74);},seduto_beve:()=>{box(new T.MeshStandardMaterial({color:0x3a7cab,roughness:.5}),0,.23,-.02,.6,.46,.42);},
    morsa:()=>{bench(0,.65,0);box(grey,-.02,1.03,.36,.26,.16,.22);},appoggiato:()=>{bench(.67,0,Math.PI/2);},
    caffe:()=>{box(grey,0,1.6,1.4,1.1,.8,.04);box(new T.MeshStandardMaterial({color:0xf4f6f8,roughness:.4}),0,1.6,1.375,1.02,.72,.01);}};
  function chair(h){box(grey,0,h-.02,-.02,.44,.04,.42);box(grey,0,h+.25,-.24,.44,.46,.03);box(grey,0,(h-.04)/2,-.02,.05,h-.04,.05);}
  function table(h){box(new T.MeshStandardMaterial({color:0xdfe2e4,roughness:.6}),0,h-.02,.62,1.4,.04,.7);for(const x of [-.65,.65])for(const z of [.32,.92])box(grey,x,(h-.04)/2,z,.04,h-.04,.04);}
  function bench(x,z,ry){const b=new T.Group();b.position.set(x,0,z);b.rotation.y=ry;furn.add(b);const q=(m,px,py,pz,w,h,d)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(px,py,pz);o.castShadow=o.receiveShadow=true;b.add(o);};
    q(wood,0,.9,0,2.0,.1,.75);for(const sx of [-.9,.9])for(const sz of [-.3,.3])q(wood,sx,.45,sz,.08,.9,.08);}
  // (tute: pilota e navigatrice di ogni auto)
  const suits=[];for(const id of ['hatch','classic','raid','buggy']){let d=null;G.carModels[id].root.traverse(q=>{if(!d&&q.userData.crewDefs) d=q.userData.crewDefs;});(d||[]).forEach((x,i)=>{if(x) suits.push({id,i,def:x,name:{hatch:'WRC',classic:'Coupé \'70',raid:'Rally Raid',buggy:'Buggy'}[id]+(i?' · navigatrice':' · pilota')});});}
  let fig=null,suit=0,clipName='fermo',play=true,speed=1,showSk=false,showFurn=true,inPlace=true,showH=true,extra=false,sel=-1,copied=null,frameN=0;
  const undo=[],V=()=>new T.Vector3(),clone=o=>JSON.parse(JSON.stringify(o)),clamp=(v,a=-1,b=1)=>Math.max(a,Math.min(b,v)),clip=()=>G.CREW_CLIPS[clipName];
  // ---- scheletro e maniglie, sempre davanti ----
  const skG=new T.BufferGeometry(),skP=new Float32Array(17*2*3);skG.setAttribute('position',new T.BufferAttribute(skP,3));
  const sk=new T.LineSegments(skG,new T.LineBasicMaterial({color:0xffd23a,depthTest:false,transparent:true}));sk.renderOrder=10;sk.frustumCulled=false;S.add(sk);
  function skeleton(){const P=fig.P,F=fig.group;F.updateMatrixWorld(true);const w=o=>o.getWorldPosition(V());
    const pel=w(fig.tor),hd=w(fig.hd),nk=V().copy(fig.arms[0].S).add(fig.arms[1].S).multiplyScalar(.5).applyMatrix4(F.matrixWorld);
    const pts=[pel,nk,hd],seg=[[0,1],[1,2]];
    for(const [i,r] of [[0,P.L],[1,P.R]]){const a=fig.arms[i],S2=V().copy(a.S).applyMatrix4(F.matrixWorld),E2=V().copy(a.E).applyMatrix4(F.matrixWorld),W2=V().copy(a.W).applyMatrix4(F.matrixWorld);
      const hp=w(r.th),kn=w(r.sn),an=w(r.ft),b=pts.length;pts.push(S2,E2,W2,hp,kn,an);seg.push([1,b],[b,b+1],[b+1,b+2],[0,b+3],[b+3,b+4],[b+4,b+5]);}
    seg.forEach(([a,b],k)=>{pts[a].toArray(skP,k*6);pts[b].toArray(skP,k*6+3);});skG.setDrawRange(0,seg.length*2);skG.attributes.position.needsUpdate=true;}
  const HN=['bacino','sguardo','polso sinistro','polso destro','gomito sinistro','gomito destro','caviglia sinistra','caviglia destra','ginocchio sinistro','ginocchio destro'];
  const HC=[[1,1,1],[.3,.9,1],[.3,1,.4],[.3,1,.4],[.7,1,.6],[.7,1,.6],[1,.55,.15],[1,.55,.15],[1,.85,.3],[1,.85,.3]];
  const hG=new T.BufferGeometry(),hP=new Float32Array(30),hCol=new Float32Array(30);hG.setAttribute('position',new T.BufferAttribute(hP,3));hG.setAttribute('color',new T.BufferAttribute(hCol,3));
  const hPts=new T.Points(hG,new T.PointsMaterial({size:13,sizeAttenuation:false,depthTest:false,vertexColors:true,transparent:true}));hPts.renderOrder=12;hPts.frustumCulled=false;S.add(hPts);
  let hSel=-1;
  function hWorld(){const F=fig.group,P=fig.P;F.updateMatrixWorld(true);const L=v=>v.clone().applyMatrix4(F.matrixWorld),w=o=>o.getWorldPosition(V());
    const hp=w(fig.hd),look=V().set(0,0,.35).applyQuaternion(fig.hd.getWorldQuaternion(new T.Quaternion())).add(hp);
    return [w(fig.tor),look,L(fig.arms[0].W),L(fig.arms[1].W),L(fig.arms[0].E),L(fig.arms[1].E),L(V().set(...fig.feet[0])),L(V().set(...fig.feet[1])),w(P.L.sn),w(P.R.sn)];}
  // ---- chiavi ----
  // (le pose di una movenza diventano tutte complete e indipendenti la prima volta che la si apre nell'editor)
  function norm(c){if(c._ed) return;c._ed=1;c.poses=c.poses.map(([t,p])=>{p=clone(p);if(!p.knL)p.knL=p.kn.slice();if(!p.knR)p.knR=p.kn.slice();if(!p.tL)p.tL=p.toe.slice();if(!p.tR)p.tR=p.toe.slice();delete p.tK;delete p.pK;return [t,p];});}
  const curT=()=>{const d=clip().dur;return ((fig.t%d)+d)%d;};
  function cleanPose(t){const w=fig.clean;fig.clean=true;const p=clone(fig.pose(t));fig.clean=w;delete p.tK;delete p.pK;return p;}
  function keyIndex(t,tol=1/50){const K=clip().poses;let b=-1,bd=tol;K.forEach(([kt],i)=>{const d=Math.abs(kt-t);if(d<bd){bd=d;b=i;}});return b;}
  function ensureKey(){const c=clip(),t=curT();let i=keyIndex(t);if(i<0){const p=cleanPose(t);c.poses.push([Math.round(t*1000)/1000,p]);c.poses.sort((a,b)=>a[0]-b[0]);i=keyIndex(t);}
    sel=i;fig.t=c.poses[i][0];return c.poses[i][1];}
  function snap(){const c=clip();undo.push(JSON.stringify({n:clipName,dur:c.dur,poses:c.poses,hold:c.hold||null,sway:c.sway,look:c.look,info:c.info,ciclo:!!c.ciclo}));if(undo.length>80) undo.shift();c.modificata=true;status();}
  function doUndo(){const s=undo.pop();if(!s) return;const o=JSON.parse(s);if(o.n!==clipName){undo.length=0;return;}const c=clip();Object.assign(c,{dur:o.dur,poses:o.poses,sway:o.sway,look:o.look,info:o.info,ciclo:o.ciclo});if(o.hold) c.hold=o.hold;else delete c.hold;reSet();}
  function pauseNow(){if(play){play=false;panelSync();}}
  // maniglia i portata nel punto X (mondo): cambia la posa della chiave corrente (la crea se non c'è)
  function hSet(i,X){const p=ensureKey(),F=fig.group,Lc=F.worldToLocal(X.clone()),si=i%2,k=si?-1:1,arm=p[si?'R':'L'],a=fig.arms[si];
    const perp=(o,dir,pt)=>{const v=pt.clone().sub(o);return v.addScaledVector(dir,-v.dot(dir));};
    if(i===0) p.p=[Lc.x,Lc.y,Lc.z];
    else if(i===1){const f=Lc.sub(fig.hd.position).applyQuaternion(fig.tor.quaternion.clone().invert()),n=f.length()||1;p.h=[Math.asin(clamp(-f.y/n)),Math.atan2(f.x,f.z)];}
    else if(i<4){if(arm.ws) arm.ws=[k*(Lc.x-a.S.x),Lc.y-a.S.y,Lc.z-a.S.z];else arm.w=[k*Lc.x,Lc.y-(-fig.lift+fig.handDy/fig.k+fig.autoDy),Lc.z];}
    else if(i<6){const d=a.W.clone().sub(a.S).normalize(),e=perp(a.S,d,Lc);if(e.length()>.01){e.normalize();arm.e=[k*e.x,e.y,e.z];}}
    else if(i<8) p[si?'fR':'fL']=[k*Lc.x,Math.max(.03,Lc.y+fig.lift),Lc.z];
    else{const hip=fig.P.onTorso(G.PJ.hip,k,V()),an=V().set(...fig.feet[si]),d=an.sub(hip).normalize(),e=perp(hip,d,Lc);if(e.length()>.01){e.normalize();p[si?'knR':'knL']=[k*e.x,e.y,e.z];}}}
  // ---- figura e movenza ----
  function build(){if(fig) fig.dispose();fig=G.makeFigure(suits[suit].def,1024,{female:suits[suit].i===1});for(const m of fig.meshes) m.castShadow=true;S.add(fig.group);setClip(clipName);}
  function reSet(){const t=fig?fig.t:0;fig.setClip(clipName);norm(clip());fig.inPlace=inPlace;fig.lockRoot=inPlace;fig.place(0,0,0,0,0);fig.t=t;furn.clear();if(showFurn&&CTX[clipName]) CTX[clipName]();
    {const sd=clip().sedile;if(showFurn&&sd) box(grey,sd[0],sd[1]/2,sd[2]-.03,.4,sd[1],.4);}   // (motion capture: lo sgabello dove si siede)
    fig.props.forEach(p=>p.traverse(q=>{if(q.isMesh) q.castShadow=true;}));sel=keyIndex(curT());panelSync();clipSync();}
  function setClip(n){clipName=n;undo.length=0;if(fig) fig.t=0;reSet();}
  // ---- pannelli ----
  const st=document.createElement('style');st.textContent=`body *{visibility:hidden!important}#game,.alP,.alP *{visibility:visible!important}
    .alP{position:fixed;background:rgba(20,26,18,.93);color:#e8eadf;font:13px "Saira Semi Condensed",sans-serif;border-radius:10px;padding:10px 12px;z-index:99999;box-sizing:border-box}
    #animLab{left:12px;top:12px;width:250px;max-height:calc(100vh - 24px);overflow:auto}#animR{right:12px;top:12px;width:300px;max-height:calc(100vh - 24px);overflow:auto}
    #animT{left:274px;right:324px;bottom:12px}
    .alP h3{margin:0 0 6px;font:600 21px "Teko",sans-serif;color:#f4cf72;letter-spacing:.5px}.alP h4{margin:10px 0 3px;font:600 13px "Saira Semi Condensed",sans-serif;color:#f4cf72;text-transform:uppercase;letter-spacing:.6px}
    .alP button,.alP select,.alP input[type=text],.alP input[type=number]{background:#2d3a27;color:#e8eadf;border:1px solid #4d5e43;border-radius:6px;padding:4px 7px;margin:2px;font:inherit}
    .alP button{cursor:pointer}.alP button:hover{background:#3b4c33}.alP button.on{background:#c9962c;color:#141c11;border-color:#f4cf72}.alP button.go{background:#4f7a2c;border-color:#8fc058}
    .alP .clip{display:block;width:calc(100% - 4px);text-align:left}.alP .info{color:#b9bfae;font-size:12px;margin:5px 0}.alP label{margin-right:8px}.alP .row{margin:5px 0}
    .alP .sl{display:grid;grid-template-columns:104px 1fr 38px;align-items:center;gap:4px;margin:1px 0}.alP .sl input{width:100%;margin:0}.alP .sl span:last-child{text-align:right;color:#b9bfae;font-size:12px}
    #alTl{width:100%;height:46px;display:block;cursor:pointer;border-radius:6px;background:#161d13}`;document.head.appendChild(st);
  const mk=(id,html)=>{const d=document.createElement('div');d.id=id;d.className='alP';d.innerHTML=html;document.body.appendChild(d);return d;};
  const D=mk('animLab',`<h3>Editor delle movenze</h3><div class="row"><select id="alSuit">${suits.map((s,i)=>`<option value="${i}">${s.name}</option>`).join('')}</select></div>
    <div id="alClips"></div><div class="info" id="alInfo"></div>
    <div class="row"><label><input type="checkbox" id="alSk"> scheletro</label><label><input type="checkbox" id="alH" checked> maniglie</label><br><label><input type="checkbox" id="alFu" checked> mobili</label><label><input type="checkbox" id="alIp" checked> sul posto</label><br><label><input type="checkbox" id="alEx"> movimenti aggiunti</label><br><label><input type="checkbox" id="alBo"> bordi aperti (rosso)</label></div>
    <div class="row">${['Davanti','3/4','Lato','Dietro','Alto'].map((n,i)=>`<button data-v="${i}">${n}</button>`).join('')}<button id="alFeet" title="Avvicina la vista a piedi e gambe">Piedi</button></div>
    <div class="info">A figura ferma trascina le maniglie: bianca bacino, azzurra sguardo, verdi polsi e gomiti, arancio caviglie, gialle ginocchia. Trascina lo sfondo per girare, tasto destro (o Maiusc) per spostarti, rotella per avvicinarti, doppio clic su un punto per centrarlo (sullo sfondo: torna alla figura).</div>`);
  const TL=mk('animT',`<div class="row"><button id="alPrev" title="Chiave precedente">◀◆</button><button id="alPlay">Pausa</button><button id="alNext" title="Chiave successiva">◆▶</button>
    <select id="alSpeed"><option value=".25">×0,25</option><option value=".5">×0,5</option><option value="1" selected>×1</option><option value="2">×2</option></select>
    <button id="alKey" title="K">+ Chiave</button><button id="alDel" title="Canc">− Chiave</button><button id="alCopy">Copia posa</button><button id="alPaste">Incolla posa</button><button id="alUndo" title="Ctrl+Z">Annulla</button>
    <span id="alTime" style="margin-left:8px"></span> <span id="alHn" class="info"></span></div><canvas id="alTl"></canvas>`);
  const RP=mk('animR',`<h3>Posa</h3><div id="alSl"></div>
    <h3 style="margin-top:12px">Movenza</h3>
    <div class="row"><input type="text" id="alDesc" placeholder="descrizione" style="width:calc(100% - 6px)"></div>
    <div class="row">Durata <input type="number" id="alDur" step="0.1" min="0.3" style="width:64px"> s</div>
    <div class="row">In mano: S <select id="alHL"></select> D <select id="alHR"></select></div>
    <div class="sl"><span>Sposta il peso</span><input type="range" id="alSw" min="0" max="1.5" step=".05"><span id="alSwV"></span></div>
    <div class="sl"><span>Si guarda attorno</span><input type="range" id="alLk" min="0" max="1.5" step=".05"><span id="alLkV"></span></div>
    <div class="row"><button id="alCutA">Taglia prima</button><button id="alCutB">Taglia dopo</button><button id="alThin">Sfoltisci chiavi</button><button id="alLoop">Chiudi il giro</button></div>
    <div class="row"><input type="text" id="alName" placeholder="nome_nuovo" style="width:120px"><button id="alDup">Duplica</button><button id="alNew">Nuova</button></div>
    <div class="row"><button id="alSave" class="go">Salva</button> <span id="alSt" class="info"></span></div>`);
  const $=id=>document.getElementById(id);
  function listClips(){$('alClips').innerHTML=Object.keys(G.CREW_CLIPS).map(n=>`<button class="clip" data-c="${n}">${G.CREW_CLIPS[n].mocap?'● ':''}${n.replace('mc_','').replace(/_/g,' ')}${G.CREW_CLIPS[n].salvata&&!G.CREW_CLIPS[n].mocap?' ✎':''}</button>`).join('');
    D.querySelectorAll('.clip').forEach(b=>b.onclick=()=>setClip(b.dataset.c));}
  listClips();
  function panelSync(){D.querySelectorAll('.clip').forEach(b=>b.classList.toggle('on',b.dataset.c===clipName));$('alInfo').textContent=clip().info||'';$('alPlay').textContent=play?'Pausa':'Avvia';}
  function status(msg){const c=clip();$('alSt').textContent=msg||(c.modificata?'modifiche non salvate':(c.salvata?'salvata':''));}
  const props=['',...Object.keys(G.CREW_PROPS)],pn={'':'niente',cup:'tazza',bottle:'bottiglia',file:'lima',pen:'penna'};
  for(const id of ['alHL','alHR']) $(id).innerHTML=props.map(p=>`<option value="${p}">${pn[p]||p}</option>`).join('');
  function clipSync(){const c=clip();$('alDesc').value=c.info||'';$('alDur').value=c.dur;$('alHL').value=(c.hold&&c.hold.L)||'';$('alHR').value=(c.hold&&c.hold.R)||'';
    const sw=c.sway!=null?c.sway:(c.seat?0:.6),lk=c.look!=null?c.look:.5;$('alSw').value=sw;$('alSwV').textContent=sw.toFixed(2);$('alLk').value=lk;$('alLkV').textContent=lk.toFixed(2);status();}
  // ---- cursori della posa ----
  const hFrame=fd=>{const f=new T.Vector3(...fd).normalize();let r0=new T.Vector3(0,1,0).addScaledVector(f,-f.y);if(r0.length()<.05) r0.set(0,0,1).addScaledVector(f,-f.z);r0.normalize();return [f,r0,new T.Vector3().crossVectors(f,r0)];};
  const hAng=a=>{const [f,r0,sd]=hFrame(a.fd),p=new T.Vector3(...a.pn);return [Math.atan2(f.x,f.z),Math.asin(clamp(f.y)),Math.atan2(p.dot(sd),p.dot(r0))];};
  const hPut=(a,az,el,ro)=>{const fd=[Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)],[f,r0,sd]=hFrame(fd),p=r0.multiplyScalar(Math.cos(ro)).addScaledVector(sd,Math.sin(ro));a.fd=fd;a.pn=[p.x,p.y,p.z];};
  const tAng=v=>{const l=Math.hypot(...v)||1;return [Math.atan2(v[0],v[2]),Math.asin(clamp(v[1]/l))];},tPut=(yw,pt)=>[.206*Math.sin(yw)*Math.cos(pt),.206*Math.sin(pt),.206*Math.cos(yw)*Math.cos(pt)];
  const SL=[['h','Busto'],['Avanti',-.7,1.3,p=>p.t[0],(p,v)=>p.t[0]=v],['Giro',-1.6,1.6,p=>p.t[1],(p,v)=>p.t[1]=v],['Di fianco',-.6,.6,p=>p.t[2],(p,v)=>p.t[2]=v],
    ['h','Testa'],['Giù',-.8,.9,p=>p.h[0],(p,v)=>p.h[0]=v],['Giro',-1.4,1.4,p=>p.h[1],(p,v)=>p.h[1]=v]];
  for(const [s,nm] of [['L','Mano sinistra'],['R','Mano destra']]) SL.push(['h',nm],['Chiusura',0,1.45,p=>p[s].c,(p,v)=>p[s].c=v],
    ['Dita: giro',-3.14,3.14,p=>hAng(p[s])[0],(p,v)=>{const a=hAng(p[s]);hPut(p[s],v,a[1],a[2]);}],['Dita: su / giù',-1.5,1.5,p=>hAng(p[s])[1],(p,v)=>{const a=hAng(p[s]);hPut(p[s],a[0],v,a[2]);}],
    ['Palmo: ruota',-3.14,3.14,p=>hAng(p[s])[2],(p,v)=>{const a=hAng(p[s]);hPut(p[s],a[0],a[1],v);}]);
  for(const [s,nm] of [['tL','Piede sinistro'],['tR','Piede destro']]) SL.push(['h',nm],['Punta: su / giù',-1.2,1.2,p=>tAng(p[s]||p.toe)[1],(p,v)=>p[s]=tPut(tAng(p[s])[0],v)],['Punta: giro',-1.3,1.3,p=>tAng(p[s]||p.toe)[0],(p,v)=>p[s]=tPut(v,tAng(p[s])[1])]);
  $('alSl').innerHTML=SL.map((s,i)=>s[0]==='h'?`<h4>${s[1]}</h4>`:`<div class="sl"><span>${s[0]}</span><input type="range" data-s="${i}" min="${s[1]}" max="${s[2]}" step=".01"><span></span></div>`).join('');
  const slEl=[...RP.querySelectorAll('[data-s]')];let slBusy=null;
  slEl.forEach(el=>{const s=SL[+el.dataset.s];el.addEventListener('pointerdown',()=>{pauseNow();snap();slBusy=el;});
    el.addEventListener('input',()=>{pauseNow();const p=ensureKey();s[4](p,+el.value);el.nextElementSibling.textContent=(+el.value).toFixed(2);});});
  addEventListener('pointerup',()=>{slBusy=null;});
  function slSync(p){for(const el of slEl){if(el===slBusy) continue;const v=SL[+el.dataset.s][3](p);el.value=v;el.nextElementSibling.textContent=v.toFixed(2);}}
  // ---- comandi ----
  const O={yaw:.6,pitch:.18,dist:3.6,ty:.9,cx:0,cz:0,px:0,py:0,pz:0},views=[[0,.12],[.7,.2],[Math.PI/2,.1],[Math.PI,.15],[.5,1.2]];let feetView=false;
  D.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{const v=views[+b.dataset.v];O.yaw=v[0];O.pitch=v[1];});
  // (vista ravvicinata su piedi e gambe, per controllare gli appoggi; si rimette con lo stesso tasto)
  $('alFeet').onclick=()=>{feetView=!feetView;$('alFeet').classList.toggle('on',feetView);O.ty=feetView?.3:.9;O.dist=feetView?1.7:3.6;if(feetView) O.pitch=.12;};
  $('alSuit').onchange=e=>{suit=+e.target.value;build();};$('alPlay').onclick=()=>{play=!play;panelSync();};$('alSpeed').onchange=e=>speed=+e.target.value;
  $('alSk').onchange=e=>{showSk=e.target.checked;};$('alH').onchange=e=>{showH=e.target.checked;};$('alFu').onchange=e=>{showFurn=e.target.checked;reSet();};
  $('alIp').onchange=e=>{inPlace=e.target.checked;reSet();};$('alEx').onchange=e=>{extra=e.target.checked;};
  // bordi aperti della pelle (lati di un solo triangolo, punti alla stessa posizione saldati), disegnati in rosso sulla posa: dove la tuta ha un buco
  let showBo=false,boM=null,boE=null;$('alBo').onchange=e=>{showBo=e.target.checked;};
  function bordiAperti(){const ms=[];fig.group.traverse(o=>{if(o.isSkinnedMesh&&o.geometry.attributes.position.count>2000&&o.geometry.index.count>1000*3) ms.push(o);});if(!ms.length) return null;
    const key=(P,i)=>Math.round(P.getX(i)*1e4)+','+Math.round(P.getY(i)*1e4)+','+Math.round(P.getZ(i)*1e4),Ed=new Map();
    for(const m of ms){const P=m.geometry.attributes.position,I=m.geometry.index.array;for(let t=0;t<I.length;t+=3) for(let e=0;e<3;e++){const a=I[t+e],b=I[t+(e+1)%3],ka=key(P,a),kb=key(P,b),k=ka<kb?ka+'|'+kb:kb+'|'+ka;const r=Ed.get(k);if(r) r.n++;else Ed.set(k,{n:1,m,a,b});}}
    const L=[...Ed.values()].filter(r=>r.n===1),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(L.length*6),3));
    const l=new T.LineSegments(g,new T.LineBasicMaterial({color:0xff2020,depthTest:false}));l.renderOrder=999;l.frustumCulled=false;fig.group.parent.add(l);return {l,L,fig};}
  const goKey=d=>{const K=clip().poses,t=curT();pauseNow();let i=d>0?K.findIndex(k=>k[0]>t+1e-3):-1;if(d<0) for(let j=K.length-1;j>=0;j--) if(K[j][0]<t-1e-3){i=j;break;}
    if(i<0) i=d>0?0:K.length-1;fig.t=K[i][0];sel=i;};
  $('alPrev').onclick=()=>goKey(-1);$('alNext').onclick=()=>goKey(1);
  const addKey=()=>{pauseNow();snap();ensureKey();},delKey=()=>{const c=clip(),i=keyIndex(curT());if(i<0||c.poses.length<=2) return;pauseNow();snap();c.poses.splice(i,1);sel=-1;};
  $('alKey').onclick=addKey;$('alDel').onclick=delKey;$('alUndo').onclick=doUndo;
  $('alCopy').onclick=()=>{copied=cleanPose(curT());status('posa copiata');};$('alPaste').onclick=()=>{if(!copied) return;pauseNow();snap();ensureKey();clip().poses[sel][1]=clone(copied);};
  $('alDesc').onchange=e=>{snap();clip().info=e.target.value;panelSync();};
  $('alDur').onchange=e=>{const c=clip(),v=Math.max(c.poses[c.poses.length-1][0]+.05,+e.target.value||c.dur);snap();c.dur=Math.round(v*1000)/1000;e.target.value=c.dur;};
  const setHold=()=>{snap();const c=clip(),h={};if($('alHL').value) h.L=$('alHL').value;if($('alHR').value) h.R=$('alHR').value;if(h.L||h.R) c.hold=h;else delete c.hold;reSet();};
  $('alHL').onchange=setHold;$('alHR').onchange=setHold;
  $('alSw').addEventListener('pointerdown',snap);$('alLk').addEventListener('pointerdown',snap);
  $('alSw').oninput=e=>{clip().sway=+e.target.value;$('alSwV').textContent=(+e.target.value).toFixed(2);};$('alLk').oninput=e=>{clip().look=+e.target.value;$('alLkV').textContent=(+e.target.value).toFixed(2);};
  // (taglia: l'istante corrente diventa l'inizio, o la fine, della movenza)
  $('alCutA').onclick=()=>{const c=clip(),t=curT();if(t<.05||c.dur-t<.3) return;pauseNow();snap();ensureKey();c.poses=c.poses.filter(k=>k[0]>=t-1e-3).map(([kt,p])=>[Math.round((kt-t)*1000)/1000,p]);c.dur=Math.round((c.dur-t)*1000)/1000;c.ciclo=false;fig.t=0;sel=0;clipSync();};
  $('alCutB').onclick=()=>{const c=clip(),t=curT();if(t<.3) return;pauseNow();snap();c.poses=c.poses.filter(k=>k[0]<t-1e-3);c.dur=Math.round(t*1000)/1000;c.ciclo=false;fig.t=0;sel=0;clipSync();};
  $('alThin').onclick=()=>{const c=clip();if(c.poses.length<5) return;pauseNow();snap();c.poses=c.poses.filter((k,i)=>i%2===0);sel=-1;};
  // (chiudi il giro: l'ultimo mezzo secondo sfuma verso la prima posa, così la movenza si ripete senza scatto)
  $('alLoop').onclick=()=>{const c=clip(),K=c.poses,first=K[0][1],t0=c.dur-.5;pauseNow();snap();for(const k of K){if(k[0]>t0){let u=(k[0]-t0)/.5;u=u*u*(3-2*u);k[1]=clone(G.crewLerp(k[1],first,u));}}};
  const cleanName=()=>$('alName').value.trim().toLowerCase().replace(/[^a-z0-9_]+/g,'_').replace(/^_+|_+$/g,'').slice(0,40);
  const copyOf=c=>{const o={dur:c.dur,info:c.info||'',keys:clone(c.poses)};for(const k of ['raw','sway','look','hold','seat','table','ciclo','deriva','sedile','mocap','inq']) if(c[k]!=null) o[k]=clone(c[k]);if(c.fx) o.fx=c.fx;o.modificata=true;return o;};
  $('alDup').onclick=()=>{const n=cleanName();if(!n||G.CREW_CLIPS[n]){status('scrivi un nome nuovo');return;}G.CREW_CLIPS[n]=copyOf(clip());listClips();setClip(n);};
  $('alNew').onclick=()=>{const n=cleanName();if(!n||G.CREW_CLIPS[n]){status('scrivi un nome nuovo');return;}G.CREW_CLIPS[n]={dur:4,info:'',sway:.6,look:.5,keys:[[0,{}],[2,{}]],modificata:true};listClips();setClip(n);};
  const r3=o=>typeof o==='number'?Math.round(o*1000)/1000:Array.isArray(o)?o.map(r3):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).map(([k,v])=>[k,r3(v)])):o;
  $('alSave').onclick=()=>{const c=clip(),d={nome:clipName,info:c.info||'',dur:c.dur,keys:r3(c.poses)};for(const k of ['raw','sway','look','hold','seat','table','ciclo','deriva','sedile','mocap','inq']) if(c[k]!=null) d[k]=c[k];
    if(!/^[a-z0-9_]{1,40}$/.test(clipName)){status('nome non valido');return;}status('salvo…');
    fetch('/movenze/'+clipName+'.json',{method:'POST',body:JSON.stringify(d)}).then(r=>{if(!r.ok) throw new Error(r.status);c.modificata=false;c.salvata=true;listClips();panelSync();status('salvata in gioco/movenze/'+clipName+'.json');}).catch(e=>status('non salvata: '+e.message));};
  // ---- telecamera in orbita, maniglie col mouse ----
  const ray=new T.Raycaster(),plane=new T.Plane(),ndc=new T.Vector2();let drag=null,dragH=-1;
  const toNdc=e=>{const r=R.domElement.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height*2-1));return r;};
  function pickH(e){if(!showH||play) return -1;const r=toNdc(e),HW=hWorld();let b=-1,bd=18;HW.forEach((p,i)=>{const q=p.clone().project(cam),x=(q.x+1)/2*r.width+r.left,y=(1-q.y)/2*r.height+r.top,d=Math.hypot(x-e.clientX,y-e.clientY);if(q.z<1&&d<bd){bd=d;b=i;}});
    if(b>=0) plane.setFromNormalAndCoplanarPoint(cam.getWorldDirection(V()),HW[b]);return b;}
  R.domElement.addEventListener('contextmenu',e=>e.preventDefault());
  R.domElement.addEventListener('pointerdown',e=>{const h=e.button===0&&!e.shiftKey?pickH(e):-1;if(h>=0){dragH=h;hSel=h;snap();$('alHn').textContent=HN[h];}else drag=[e.clientX,e.clientY,e.button===2||e.shiftKey];});
  // (doppio clic sulla figura: la vista gira attorno a quel punto e si avvicina; doppio clic sullo sfondo: torna sulla figura)
  R.domElement.addEventListener('dblclick',e=>{toNdc(e);ray.setFromCamera(ndc,cam);const ms=[];fig.group.traverse(o=>{if(o.isMesh&&o.visible) ms.push(o);});const h=ray.intersectObjects(ms,false)[0];
    if(h){O.px=h.point.x-O.cx;O.py=h.point.y-O.ty;O.pz=h.point.z-O.cz;O.dist=Math.min(O.dist,.7);}else{O.px=O.py=O.pz=0;}});
  addEventListener('pointerup',()=>{drag=null;dragH=-1;});
  addEventListener('pointermove',e=>{if(dragH>=0){toNdc(e);ray.setFromCamera(ndc,cam);const X=V();if(ray.ray.intersectPlane(plane,X)) hSet(dragH,X);return;}
    if(!drag) return;const dx=e.clientX-drag[0],dy=e.clientY-drag[1];
    if(drag[2]){const k=O.dist*.0018,r=V().setFromMatrixColumn(cam.matrixWorld,0),u=V().setFromMatrixColumn(cam.matrixWorld,1);O.px-=(r.x*dx-u.x*dy)*k;O.py-=(r.y*dx-u.y*dy)*k;O.pz-=(r.z*dx-u.z*dy)*k;}
    else{O.yaw-=dx*.008;O.pitch=clamp(O.pitch+dy*.006,-1.45,1.5);}drag=[e.clientX,e.clientY,drag[2]];});
  R.domElement.addEventListener('wheel',e=>{O.dist=clamp(O.dist*(e.deltaY>0?1.1:.9),.25,9);e.preventDefault();},{passive:false});
  addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)&&e.target.type!=='range'&&e.target.type!=='checkbox'){e.stopImmediatePropagation();return;}
    const stop=()=>{e.preventDefault();e.stopImmediatePropagation();};
    if(e.code==='Space'){play=!play;panelSync();stop();}
    else if(e.code==='ArrowRight'||e.code==='ArrowLeft'){pauseNow();fig.t+=(e.code==='ArrowRight'?1:-1)/30;stop();}
    else if(e.code==='KeyZ'&&(e.ctrlKey||e.metaKey)){doUndo();stop();}
    else if(e.code==='KeyK'){addKey();stop();}else if(e.code==='Delete'){delKey();stop();}
    else if(e.code==='KeyS'){showSk=!showSk;$('alSk').checked=showSk;stop();}},true);
  // ---- linea del tempo: le chiavi sono rombi (si trascinano per cambiare l'istante), il cursore si sposta col clic ----
  const tl=$('alTl'),tg=tl.getContext('2d'),PAD=10;let tlDrag=null;
  const tX=t=>PAD+t/clip().dur*(tl.width-2*PAD),xT=x=>clamp((x-PAD)/(tl.width-2*PAD),0,1)*clip().dur;
  const tlX=e=>{const r=tl.getBoundingClientRect();return (e.clientX-r.left)*tl.width/r.width;};
  tl.addEventListener('pointerdown',e=>{pauseNow();const x=tlX(e),K=clip().poses;let b=-1,bd=7;K.forEach(([t],i)=>{const d=Math.abs(tX(t)-x);if(d<bd){bd=d;b=i;}});
    if(b>=0){sel=b;fig.t=K[b][0];tlDrag={k:b,moved:false};}else{tlDrag={k:-1};fig.t=Math.min(clip().dur-1e-3,xT(x));sel=keyIndex(curT());}try{tl.setPointerCapture(e.pointerId);}catch(_){}});
  tl.addEventListener('pointermove',e=>{if(!tlDrag) return;const x=tlX(e),c=clip(),K=c.poses;
    if(tlDrag.k<0){fig.t=Math.min(c.dur-1e-3,xT(x));sel=keyIndex(curT());return;}
    if(!tlDrag.moved){if(Math.abs(tX(K[tlDrag.k][0])-x)<3) return;tlDrag.moved=true;snap();}
    const i=tlDrag.k,lo=i>0?K[i-1][0]+.03:0,hi=i<K.length-1?K[i+1][0]-.03:c.dur-.03;K[i][0]=Math.round(clamp(xT(x),lo,hi)*1000)/1000;fig.t=K[i][0];});
  tl.addEventListener('pointerup',()=>{tlDrag=null;});
  function drawTl(){const w=tl.clientWidth|0,h=tl.clientHeight|0;if(tl.width!==w||tl.height!==h){tl.width=w;tl.height=h;}const c=clip(),K=c.poses,t=curT();tg.clearRect(0,0,w,h);
    tg.fillStyle='#232d1e';tg.fillRect(PAD,h/2-5,w-2*PAD,2);tg.fillStyle='#8b927f';tg.font='10px sans-serif';tg.textAlign='center';
    const st2=c.dur>20?5:c.dur>8?2:c.dur>3?1:.5;for(let s=0;s<=c.dur+1e-6;s+=st2){const x=tX(s);tg.fillRect(x,h-14,1,5);tg.fillText(s.toFixed(st2<1?1:0),x,h-1);}
    const ki=keyIndex(t);K.forEach(([kt],i)=>{const x=tX(kt),y=h/2-4,r=i===ki?6:4.5;tg.fillStyle=i===ki?'#f4cf72':'#9fb08f';tg.beginPath();tg.moveTo(x,y-r);tg.lineTo(x+r,y);tg.lineTo(x,y+r);tg.lineTo(x-r,y);tg.fill();});
    tg.fillStyle='#ff5a3a';tg.fillRect(tX(t)-1,2,2,h-16);}
  window.__ANIM={on:false,fig:()=>fig,ed:{hWorld,hSet,ensureKey,cleanPose,keyIndex,clip,snap,O,cam:()=>cam,state:()=>({clipName,play,sel,n:clip().poses.length,undo:undo.length})},frame(dt){
    const c=clip();fig.clean=!(extra&&play);if(play) fig.t+=dt*speed;const p=fig.pose(fig.t);fig.apply(p);
    const d=c.dur,tt=curT();$('alTime').textContent=tt.toFixed(2)+' / '+d+' s · '+c.poses.length+' chiavi'+(keyIndex(tt)>=0?' · su una chiave':'');
    if(++frameN%5===0) slSync(p);drawTl();
    sk.visible=showSk;if(showSk) skeleton();
    if(showBo&&(!boE||boE.fig!==fig)){if(boE){boE.l.parent.remove(boE.l);boE.l.geometry.dispose();}boE=bordiAperti();}
    if(boE){boE.l.visible=showBo;if(showBo){const A=boE.l.geometry.attributes.position,v=V();fig.group.updateMatrixWorld(true);
      boE.L.forEach((r,i)=>{for(const [j,ix] of [[0,r.a],[1,r.b]]){v.fromBufferAttribute(r.m.geometry.attributes.position,ix);r.m.applyBoneTransform(ix,v);v.applyMatrix4(r.m.matrixWorld);A.setXYZ(i*2+j,v.x,v.y,v.z);}});A.needsUpdate=true;}}
    hPts.visible=showH&&!play;if(hPts.visible){hWorld().forEach((q,i)=>{q.toArray(hP,i*3);hCol.set(i===hSel?[1,.2,.2]:HC[i],i*3);});hG.attributes.position.needsUpdate=hG.attributes.color.needsUpdate=true;}
    const w=innerWidth,h=innerHeight;cam.aspect=w/h;
    {const gp=fig.group.position,tx=gp.x+p.p[0],tz=gp.z+p.p[2],far=Math.hypot(tx-O.cx,tz-O.cz)>1.2;if(dragH<0){O.cx=far?tx:O.cx+(tx-O.cx)*.06;O.cz=far?tz:O.cz+(tz-O.cz)*.06;}}
    {const X=O.cx+O.px,Y=O.ty+O.py,Z=O.cz+O.pz;cam.position.set(X+Math.sin(O.yaw)*Math.cos(O.pitch)*O.dist,Y+Math.sin(O.pitch)*O.dist,Z+Math.cos(O.yaw)*Math.cos(O.pitch)*O.dist);
    cam.lookAt(X,Y,Z);cam.near=Math.min(.05,O.dist*.1);}cam.setViewOffset(w,h,20,50,w,h);cam.updateProjectionMatrix();cam.updateMatrixWorld();
    R.shadowMap.needsUpdate=true;R.setRenderTarget(null);R.setViewport(0,0,R.domElement.width/R.getPixelRatio(),R.domElement.height/R.getPixelRatio());R.render(S,cam);}};
  build();window.__ANIM.on=true;
  // (movenze salvate e da motion capture: gioco/movenze/indice.json)
  fetch('movenze/indice.json?v='+Date.now()).then(r=>r.ok?r.json():[]).then(L=>Promise.all(L.map(c=>fetch('movenze/'+c.nome+'.json?v='+Date.now()).then(r=>r.json()).then(d=>G.crewAddMocap(d)))))
    .then(()=>{listClips();if(clip().salvata) reSet();panelSync();window.__ANIM.mocap=true;}).catch(e=>console.warn('movenze',e));
};
start();
})();
