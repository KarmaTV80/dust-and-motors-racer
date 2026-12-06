// Dust & Motors - laboratorio delle animazioni dei piloti (solo in locale: http://localhost:<porta>/?animazioni)
// Il pilota con lo scheletro del gioco (makeFigure, CREW_CLIPS in index.html) su un pavimento, con i mobili che servono alla
// clip scelta: si prova ogni animazione da tutti i lati, al rallentatore o ferma su un istante, con lo scheletro in vista.
// Mouse: trascina per girare, rotella per avvicinarsi. Tasti: spazio pausa, ← → un fotogramma, S scheletro.
(function(){
if(!/[?&]animazioni\b/.test(location.search)||!window.__GAME) return;
const T=window.THREE,E=s=>window.__GAME.eval(s);
const start=()=>{
  let G;try{G=E('({makeFigure,CREW_CLIPS,renderer,carModels,hideTitle})');}catch(e){setTimeout(start,500);return;}
  if(!G.carModels||!G.carModels.raid||!G.carModels.raid.root){setTimeout(start,500);return;}
  try{G.hideTitle();}catch(e){}
  const R=G.renderer,S=new T.Scene();S.background=new T.Color(0xb9c3cc);S.fog=new T.Fog(0xb9c3cc,14,40);
  S.add(new T.HemisphereLight(0xdfe8f2,0x6a5f52,.6));const sun=new T.DirectionalLight(0xfff1dc,1.25);sun.position.set(3,6,4);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.5,far:20});sun.shadow.bias=-.0015;sun.shadow.normalBias=.06;   // (niente acne: il corpo che si muove non fa più strisce tremolanti)S.add(sun);
  // (pavimento a quadri di 50 cm, il centro segnato)
  const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');g.fillStyle='#a9a79f';g.fillRect(0,0,512,512);
  g.strokeStyle='#8d8b84';g.lineWidth=2;for(let i=0;i<=512;i+=64){g.beginPath();g.moveTo(i,0);g.lineTo(i,512);g.moveTo(0,i);g.lineTo(512,i);g.stroke();}
  const ft=new T.CanvasTexture(c);ft.wrapS=ft.wrapT=T.RepeatWrapping;ft.repeat.set(5,5);ft.anisotropy=8;
  const floor=new T.Mesh(new T.PlaneGeometry(20,20),new T.MeshStandardMaterial({map:ft,roughness:.9}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;S.add(floor);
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
  // (tute: pilota e navigatore di ogni auto)
  const suits=[];for(const id of ['hatch','classic','raid','buggy']){let d=null;G.carModels[id].root.traverse(q=>{if(!d&&q.userData.crewDefs) d=q.userData.crewDefs;});(d||[]).forEach((x,i)=>{if(x) suits.push({id,i,def:x,name:{hatch:'WRC',classic:'Coupé \'70',raid:'Rally Raid',buggy:'Buggy'}[id]+(i?' · navigatrice':' · pilota')});});}
  let fig=null,suit=0,clipName='fermo',play=true,speed=1,showSk=true,showFurn=true;
  // (scheletro: segmenti fra le articolazioni, sempre davanti)
  const skG=new T.BufferGeometry(),skP=new Float32Array(17*2*3);skG.setAttribute('position',new T.BufferAttribute(skP,3));
  const sk=new T.LineSegments(skG,new T.LineBasicMaterial({color:0xffd23a,depthTest:false,transparent:true}));sk.renderOrder=10;sk.frustumCulled=false;S.add(sk);
  const jG=new T.BufferGeometry(),jP=new Float32Array(20*3);jG.setAttribute('position',new T.BufferAttribute(jP,3));
  const jt=new T.Points(jG,new T.PointsMaterial({color:0xff4a2a,size:7,sizeAttenuation:false,depthTest:false}));jt.renderOrder=11;jt.frustumCulled=false;S.add(jt);
  const V=()=>new T.Vector3();const tmp=[...Array(20)].map(V);
  function skeleton(){const P=fig.P,F=fig.group;F.updateMatrixWorld(true);const tor=P.torso.skeleton.bones[0],w=o=>o.getWorldPosition(V());
    const pel=fig.group.children[0].getWorldPosition(V()),hd=fig.group.children[1].getWorldPosition(V()),nk=V().copy(fig.arms[0].S).add(fig.arms[1].S).multiplyScalar(.5).applyMatrix4(F.matrixWorld);
    const pts=[pel,nk,hd],seg=[[0,1],[1,2]];
    for(const [i,r] of [[0,P.L],[1,P.R]]){const a=fig.arms[i],S2=V().copy(a.S).applyMatrix4(F.matrixWorld),E2=V().copy(a.E).applyMatrix4(F.matrixWorld),W2=V().copy(a.W).applyMatrix4(F.matrixWorld);
      const hp=w(r.th),kn=w(r.sn),an=w(r.ft),b=pts.length;pts.push(S2,E2,W2,hp,kn,an);seg.push([1,b],[b,b+1],[b+1,b+2],[0,b+3],[b+3,b+4],[b+4,b+5]);}
    seg.forEach(([a,b],k)=>{pts[a].toArray(skP,k*6);pts[b].toArray(skP,k*6+3);});skG.setDrawRange(0,seg.length*2);skG.attributes.position.needsUpdate=true;
    pts.forEach((p,k)=>p.toArray(jP,k*3));jG.setDrawRange(0,pts.length);jG.attributes.position.needsUpdate=true;}
  function build(){if(fig) fig.dispose();fig=G.makeFigure(suits[suit].def,1024,{female:suits[suit].i===1});for(const m of fig.meshes) m.castShadow=true;S.add(fig.group);setClip(clipName);}
  function setClip(n){clipName=n;fig.setClip(n);fig.place(0,0,0,0,0);fig.t=0;furn.clear();if(showFurn&&CTX[n]) CTX[n]();
    fig.props.forEach(p=>p.traverse(q=>{if(q.isMesh) q.castShadow=true;}));panelSync();}
  // ---- pannello ----
  const st=document.createElement('style');st.textContent=`body *{visibility:hidden!important}#game,#animLab,#animLab *{visibility:visible!important}
    #animLab{position:fixed;left:12px;top:12px;width:300px;max-height:calc(100vh - 24px);overflow:auto;background:rgba(20,26,18,.92);color:#e8eadf;font:13px "Saira Semi Condensed",sans-serif;border-radius:10px;padding:12px;z-index:99999}
    #animLab h3{margin:0 0 6px;font:600 22px "Teko",sans-serif;color:#f4cf72;letter-spacing:.5px}#animLab button,#animLab select{background:#2d3a27;color:#e8eadf;border:1px solid #4d5e43;border-radius:6px;padding:5px 8px;margin:2px;cursor:pointer;font:inherit}
    #animLab button.on{background:#c9962c;color:#141c11;border-color:#f4cf72}#animLab .clip{display:block;width:calc(100% - 4px);text-align:left}#animLab .info{color:#b9bfae;font-size:12px;margin:6px 0}
    #animLab input[type=range]{width:100%}#animLab label{margin-right:10px}#animLab .row{margin:6px 0}`;document.head.appendChild(st);
  const D=document.createElement('div');D.id='animLab';document.body.appendChild(D);
  D.innerHTML=`<h3>Laboratorio animazioni</h3><div class="row"><select id="alSuit">${suits.map((s,i)=>`<option value="${i}">${s.name}</option>`).join('')}</select></div>
    <div id="alClips"></div><div class="info" id="alInfo"></div>
    <div class="row"><button id="alPlay">Pausa</button><select id="alSpeed"><option value=".25">×0,25</option><option value=".5">×0,5</option><option value="1" selected>×1</option><option value="2">×2</option></select> <span id="alTime"></span></div>
    <input type="range" id="alScrub" min="0" max="1000" value="0">
    <div class="row"><label><input type="checkbox" id="alSk" checked> scheletro</label><label><input type="checkbox" id="alFu" checked> mobili</label></div>
    <div class="row">${['Davanti','3/4','Lato','Dietro','Alto'].map((n,i)=>`<button data-v="${i}">${n}</button>`).join('')}</div>
    <div class="info">Trascina per girare, rotella per avvicinarti. Spazio = pausa, ← → = un fotogramma, S = scheletro.</div>`;
  const $=id=>D.querySelector('#'+id);
  $('alClips').innerHTML=Object.keys(G.CREW_CLIPS).map(n=>`<button class="clip" data-c="${n}">${n.replace('_',' ')}</button>`).join('');
  function panelSync(){D.querySelectorAll('.clip').forEach(b=>b.classList.toggle('on',b.dataset.c===clipName));$('alInfo').textContent=G.CREW_CLIPS[clipName].info||'';$('alPlay').textContent=play?'Pausa':'Avvia';}
  D.querySelectorAll('.clip').forEach(b=>b.onclick=()=>setClip(b.dataset.c));
  $('alSuit').onchange=e=>{suit=+e.target.value;build();};$('alPlay').onclick=()=>{play=!play;panelSync();};$('alSpeed').onchange=e=>speed=+e.target.value;
  $('alScrub').oninput=e=>{play=false;fig.t=e.target.value/1000*fig.clip.dur;panelSync();};
  $('alSk').onchange=e=>{showSk=e.target.checked;};$('alFu').onchange=e=>{showFurn=e.target.checked;setClip(clipName);};
  // ---- telecamera in orbita attorno alla figura ----
  const O={yaw:.6,pitch:.18,dist:3.4,ty:.95};const views=[[0,.12],[.7,.2],[Math.PI/2,.1],[Math.PI,.15],[.5,1.2]];
  D.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{const v=views[+b.dataset.v];O.yaw=v[0];O.pitch=v[1];});
  let drag=null;R.domElement.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];});addEventListener('pointerup',()=>drag=null);
  addEventListener('pointermove',e=>{if(!drag) return;O.yaw-=(e.clientX-drag[0])*.008;O.pitch=Math.max(-.2,Math.min(1.45,O.pitch+(e.clientY-drag[1])*.006));drag=[e.clientX,e.clientY];});
  R.domElement.addEventListener('wheel',e=>{O.dist=Math.max(.8,Math.min(9,O.dist*(e.deltaY>0?1.1:.9)));e.preventDefault();},{passive:false});
  addEventListener('keydown',e=>{if(e.code==='Space'){play=!play;panelSync();e.preventDefault();e.stopImmediatePropagation();}
    else if(e.code==='ArrowRight'||e.code==='ArrowLeft'){play=false;fig.t+=(e.code==='ArrowRight'?1:-1)/30;panelSync();e.preventDefault();e.stopImmediatePropagation();}
    else if(e.code==='KeyS'){showSk=!showSk;$('alSk').checked=showSk;e.stopImmediatePropagation();}},true);
  build();
  window.__ANIM={on:true,fig:()=>fig,frame(dt){
    if(play) fig.t+=dt*speed;fig.apply(fig.pose(fig.t));
    const d=fig.clip.dur,tt=((fig.t%d)+d)%d;$('alScrub').value=Math.round(tt/d*1000);$('alTime').textContent=tt.toFixed(2)+' / '+d+' s';
    sk.visible=jt.visible=showSk;if(showSk) skeleton();
    const w=innerWidth,h=innerHeight;cam.aspect=w/h;cam.position.set(Math.sin(O.yaw)*Math.cos(O.pitch)*O.dist,O.ty+Math.sin(O.pitch)*O.dist,Math.cos(O.yaw)*Math.cos(O.pitch)*O.dist);
    cam.lookAt(0,O.ty,0);cam.setViewOffset(w,h,-160,0,w,h);cam.updateProjectionMatrix();
    R.shadowMap.needsUpdate=true;R.setRenderTarget(null);R.setViewport(0,0,R.domElement.width/R.getPixelRatio(),R.domElement.height/R.getPixelRatio());R.render(S,cam);}};
};
start();
})();
