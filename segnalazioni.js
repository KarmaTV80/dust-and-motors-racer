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
  const _f=new THREE.Vector3();let tunS=0,noFog=false,fog0=null;
  return {
    THREEscene:scene,camera,renderer,
    stages(){const L=[];for(const c of COURSE_ORDER) if(COURSES[c]) L.push({c,name:COURSES[c].name});return L;},
    course(){return course;},
    courseName(c){return COURSES[c===undefined?course:c].name;},
    load(c,done){
      // (la nebbia del tracciato nuovo è sua: si riaccende prima di caricarlo e si rispegne dopo, se era spenta)
      const nf=noFog;if(nf) this.nebbia(true);
      hideTitle();demoMode=false;replayMode=false;running=false;paused=false;keys={};
      LOADUI.run(()=>{loadStage(1,c);running=false;if(nf) this.nebbia(false);done();});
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
      camera.near=noFog?0.3:0.1;camera.updateProjectionMatrix();
      treeLodFrame();
      skyMesh.position.copy(cp);panoMesh.position.copy(cp);sunDisc.position.copy(cp).addScaledVector(sunDir,360);
      if(course===MONTE) costaSemaforiFrame(1/60);applyTunnelLight();lightFxFrame();weatherFrame(performance.now()*0.001);
      // senza nebbia: tutta la mappa fino a ~10 km (cielo ingrandito, sfondo dipinto delle montagne nascosto: si vede solo il terreno vero)
      if(noFog){if(scene.fog){scene.fog.near=1e5;scene.fog.far=2e5;}if(FOGB.pts) FOGB.mat.uniforms.uA.value=0;camera.far=6000;skyMesh.scale.setScalar(13);panoMesh.visible=false;}
      fogSkirt.material.visible=!noFog;fogSkirtSync();   // (senza nebbia la gonna si nasconde: si vede dove il terreno manca)
      OCC_U.uOccOn.value=0;
      lampFrame(cp.x+dx*2.5,cp.z+dz*2.5);
      renderMain();
      return near;
    },
    skip:()=>[skyMesh,panoMesh,sunDisc,fogSkirt],
    // ---- pulizia del terreno largo: cosa nessuna telecamera di gioco vede (vedi GROUND_TAGLI e la skill pulizia-terreno) ----
    pulizia:{
      info(){const G=GROUND_GRID;return G?{course,monte:course===MONTE,nx:G.segX,nz:G.segZ,x0:G.minX,y0:G.minY,approvato:!!GROUND_TAGLI[course]}:null;},
      // calcolo a pezzi (prog(frazione)); restituisce la maschera delle celle da togliere
      // (sync: tutto di fila, senza timer — per i controlli di Claude in una scheda di sfondo, dove i timer rallentano)
      calcola(prog,sync){return new Promise(res=>{
        const G=GROUND_GRID,nx=G.segX,nz=G.segZ,W=nx+1,cw=G.dx*S3,ch=G.dz*S3,X0=G.minX*S3,Z0=G.minY*S3,hh=G.h,OF=G.off;
        // (palude: si guarda la superficie dell'acqua, non il fondo — una conca sott'acqua dietro un dosso più basso dell'acqua si vede)
        const SWL=typeof RW!=='undefined'&&RW&&RW.swamp?RW.swamp.level+0.15:null;
        const LKS=typeof RW!=='undefined'&&RW&&RW.lakes?RW.lakes:[];   // (laghi: idem, la superficie dell'acqua)
        const RVS=typeof RW!=='undefined'&&RW&&RW.rivers?RW.rivers:[];   // (fiumi, il Nilo: idem, il nastro d'acqua di buildRealWater)
        const SEAL=COAST&&seaGroup&&seaGroup.visible?SEA_Y:null;   // (mare trasparente: idem, attraverso l'acqua si vedrebbe il buco)
        // (celle oltre la portata delle telecamere: il gioco non le costruisce; qui contano come fuori dalla griglia)
        const cOff=(i,j)=>OF&&(OF[j*W+i]||OF[j*W+i+1]||OF[(j+1)*W+i]||OF[(j+1)*W+i+1]);
        // (portata: la nebbia più lunga di tutte le ore del giorno più un margine; oltre, il terreno è tutto del colore della nebbia
        // e sotto l'orizzonte al suo posto c'è la gonna di nebbia. Sopra l'orizzonte conta fino al piano lontano della camera)
        const FAR=500;   // (D: la nebbia vera dello stage nel punto della telecamera, vedi stageViewD)
        const H=(x,z)=>{const fi=(x-X0)/cw,fj=(z-Z0)/ch,i=Math.floor(fi),j=Math.floor(fj);if(i<0||j<0||i>=nx||j>=nz||cOff(i,j)) return null;const u=fi-i,v=fj-j;
          const hT=(hh[j*W+i]*(1-u)+hh[j*W+i+1]*u)*(1-v)+(hh[(j+1)*W+i]*(1-u)+hh[(j+1)*W+i+1]*u)*v;let hv=SWL===null?hT:Math.max(hT,SWL);if(SEAL!==null) hv=Math.max(hv,SEAL);for(const L of LKS){const dx=x/S3-L.x,dz=z/S3-L.y;if(dx*dx+dz*dz<(L.r+30)*(L.r+30)) hv=Math.max(hv,L.level);}
          for(const V of RVS){const px=x/S3-V.x,pz=z/S3-V.y;if(Math.abs(px*V.dx+pz*V.dy)<V.half+50&&Math.abs(-px*V.dy+pz*V.dx)<V.L) hv=Math.max(hv,V.level);}return hv;};
        // telecamere di gioco attorno a ogni punto del percorso: [indietro, di lato, altezza] — a bordo, inseguimento, lontana,
        // aerea, elicottero e ripresa davanti del replay, telecamere fisse a bordo pista
        const CAMS=w=>[[0,0,1.2],[-7,0,3.6],[-11,0,5.2],[-17,0,12],[-14,9,11],[-14,-9,11],[9,2.5,1.6],[0,w.half*S3+9,6.5],[0,-(w.half*S3+9),6.5]];
        const VP=[];for(let k=0;k<wps.length;k+=6){const w=wps[k],hx=Math.cos(w.heading),hz=Math.sin(w.heading);
          for(const [b,l,e] of CAMS(w)){const x=w.x*S3+hx*b-hz*l,z=w.y*S3+hz*b+hx*l,g=H(x,z);VP.push([x,z,Math.max(w.elev+e,(g===null?-1e9:g)+Math.min(e,6.5)),stageViewD(course,w.x,w.y)]);}}
        const vis=new Uint8Array(nx*nz);let q=0;
        const passo=()=>{const t0=performance.now();
          while(q<VP.length&&performance.now()-t0<40){const [vx,vz,vy,D]=VP[q++],NR=Math.ceil(2*Math.PI*D/2.4);
            for(let r=0;r<NR;r++){const a=r/NR*2*Math.PI,dx=Math.cos(a),dz=Math.sin(a);let mx=-1e9,d=1.5;
              while(d<FAR){const x=vx+dx*d,z=vz+dz*d,i=Math.floor((x-X0)/cw),j=Math.floor((z-Z0)/ch);if(i<0||j<0||i>=nx||j>=nz) break;
                const y=H(x,z);if(y===null) break;const sl=(y-vy)/d;if(sl>=mx-1e-4&&(d<=D||sl>0)) vis[j*nx+i]=1;if(sl>mx) mx=sl;d+=d<D?2:2*d/D;}}}
          prog(q/VP.length);
          if(q<VP.length){if(sync) passo();else setTimeout(passo,0);return;}
          // (ombre: il terreno che fa ombra su una cella vista resta, anche se nessuna telecamera lo vede — col sole basso una collina
          // lontana getta l'ombra sulla strada; l'ombra lontana del gioco prende chi la fa fino a ~350 verso il sole, vedi csmFrame)
          {const sd=sunDir,hl=Math.hypot(sd.x,sd.z);if(sd.y>0.02&&hl>1e-3){const ux=sd.x/hl,uz=sd.z/hl,tn=sd.y/hl,R=360,st=Math.min(cw,ch)*0.7,add=[];
            for(let j=0;j<nz;j++) for(let i=0;i<nx;i++){if(!vis[j*nx+i]) continue;const x0=X0+(i+0.5)*cw,z0=Z0+(j+0.5)*ch,y0=H(x0,z0);if(y0===null) continue;
              for(let d=st;d<R;d+=st){const x=x0+ux*d,z=z0+uz*d,y=H(x,z);if(y===null) break;if(y>y0+d*tn) add.push(Math.floor((z-Z0)/ch)*nx+Math.floor((x-X0)/cw));}}
            for(const k of add) vis[k]=1;}}
          // margine di 2 celle attorno a quelle viste; da togliere tutto il resto
          const keep=new Uint8Array(nx*nz);for(let j=0;j<nz;j++) for(let i=0;i<nx;i++) if(vis[j*nx+i]) for(let b=-2;b<=2;b++) for(let a=-2;a<=2;a++){const ii=i+a,jj=j+b;if(ii>=0&&jj>=0&&ii<nx&&jj<nz) keep[jj*nx+ii]=1;}
          // (sotto gli oggetti alti, come le pale eoliche, il terreno resta sempre: la torre si vede sopra le creste e non deve stare sul vuoto)
          if(typeof windGroup!=='undefined'&&windGroup) for(const t of windGroup.children){if(!t.position.x&&!t.position.z) continue;
            const ci=Math.floor((t.position.x-X0)/cw),cj=Math.floor((t.position.z-Z0)/ch);
            for(let b=-3;b<=3;b++) for(let a=-3;a<=3;a++){const ii=ci+a,jj=cj+b;if(ii>=0&&jj>=0&&ii<nx&&jj<nz) keep[jj*nx+ii]=1;}}
          const m=new Uint8Array(nx*nz);let n=0,tot=0;for(let k=0;k<m.length;k++){if(cOff(k%nx,(k/nx)|0)) continue;tot++;if(!keep[k]){m[k]=1;n++;}}
          res({m,n,tot,nx,nz,x0:G.minX,y0:G.minY,viste:VP.length});};
        passo();});},
      // ricostruisce il terreno con la maschera m (null = nessun taglio; undefined = quello già nel gioco)
      anteprima(m){GROUND_PREV=m===undefined?null:{course,m};if(GROUND_ARGS) buildGround(...GROUND_ARGS);},
      // i pezzi da togliere in rosso, sopra il terreno
      rossi(m){const G=GROUND_GRID,nx=G.segX,W=nx+1,P=[];
        const OF=G.off;
        for(let j=0;j<G.segZ;j++) for(let i=0;i<nx;i++){if(!m[j*nx+i]||OF&&(OF[j*W+i]||OF[j*W+i+1]||OF[(j+1)*W+i]||OF[(j+1)*W+i+1])) continue;const v=(a,b)=>[(G.minX+G.dx*(i+a))*S3,G.h[(j+b)*W+i+a]+0.25,(G.minY+G.dz*(j+b))*S3];
          const A=v(0,0),B=v(1,0),C=v(0,1),Dd=v(1,1);P.push(...A,...C,...B,...B,...C,...Dd);}
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
        const me=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xff2020,transparent:true,opacity:0.5,depthWrite:false,fog:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));
        me.renderOrder=995;me.frustumCulled=false;return me;}
    },
    // nebbia accesa/spenta (spenta: si salvano i valori del gioco e si rimettono alla riaccensione)
    nebbia(on){
      if(on===false&&!noFog){fog0={n:scene.fog?scene.fog.near:0,f:scene.fog?scene.fog.far:0,far:camera.far,pano:panoMesh.visible};noFog=true;}
      else if(on===true&&noFog){noFog=false;if(scene.fog){scene.fog.near=fog0.n;scene.fog.far=fog0.f;}camera.far=fog0.far;skyMesh.scale.setScalar(1);panoMesh.visible=fog0.pano;camera.updateProjectionMatrix();}
      return !noFog;}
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
#sgModi{position:absolute;left:50%;top:10px;transform:translateX(-50%);padding:5px;display:flex;gap:5px}
#sgModi button.on{background:#2d6cdf;border-color:#2d6cdf}
#sgPul{position:absolute;left:10px;bottom:48px;padding:9px 12px;width:400px}
#sgPul .t{font-weight:600;margin-bottom:4px}#sgPul .m{font-size:12px;color:#bbb;margin-bottom:7px}
#sgPul .b{display:flex;gap:6px;flex-wrap:wrap}#sgPul button.on{background:#2d6cdf;border-color:#2d6cdf}
#sgSel{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);padding:9px 12px;max-width:620px}
#sgSel .t{font-weight:600;margin-bottom:3px}#sgSel .m{font-size:12px;color:#aaa;margin-bottom:7px}
#sgSel .b{display:flex;gap:6px;flex-wrap:wrap}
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
    nascondiGioco();costruisciUI();aggiornaPins();riapplica();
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
   <b>${esc(G.courseName(CUR))}</b> — muoviti e segnala.<br>
   <span class="k">W A S D</span> muovi · <span class="k">E</span>/<span class="k">Spazio</span> sali · <span class="k">Q</span>/<span class="k">C</span> scendi ·
   <span class="k">Shift</span> veloce · rotella = velocità · tasto <b>destro</b> trascinato (o frecce) = guarda<br>
   <span class="k">1</span> <b>Segna</b>: clic = segnalazione nel punto · <span class="k">2</span> <b>Seleziona</b>: clic su un oggetto, poi togli / sposta / sostituisci ·
   <span class="k">3</span> <b>Tratto</b>: trascina sul terreno una linea o un contorno chiuso (un'area) ·
   <span class="k">N</span> nebbia sì/no · <span class="k">P</span> pulizia del terreno · <span class="k">Esc</span> annulla · <span class="k">H</span> nascondi aiuto
   <div id="sgFocus" style="display:none;margin-top:6px;color:#ffb347;font-weight:600;cursor:pointer">⚠ La tastiera non arriva allo strumento: clicca qui, poi usa W A S D</div>
  </div>
  <div id="sgPos" class="pan"></div>
  <div id="sgModi" class="pan"><button data-m="segna">1 Segna</button><button data-m="seleziona">2 Seleziona</button><button data-m="area">3 Tratto</button><button id="sgNeb">N Nebbia</button><button id="sgPulB">P Pulizia terreno</button></div>
  <div id="sgPul" class="pan" style="display:none"></div>
  <div id="sgSel" class="pan" style="display:none"></div>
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
  root.querySelectorAll('#sgModi [data-m]').forEach(b=>b.onclick=()=>impostaModo(b.dataset.m));
  document.getElementById('sgNeb').onclick=()=>nebbia();
  document.getElementById('sgPulB').onclick=()=>apriPulizia();PUL=null;
  impostaModo(MODO);aggiornaNeb();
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
    <div class="meta">punto ${p.wp} · ${p.latM>=0?'destra':'sinistra'} ${Math.abs(p.latM)} m${p.oggetto&&p.oggetto.mat?' · '+esc(p.oggetto.mat):''}${extraTxt(p)}</div>
    <div class="b"><button data-a="vai">Vai</button><button data-a="mod">Modifica</button><button data-a="del">Elimina</button></div></div>`;}).join('');
  box.scrollTop=sc;
  box.querySelectorAll('.it').forEach(el=>{const p=ELENCO.find(q=>q.id===el.dataset.id);
    el.querySelector('input').onchange=e=>{if(e.target.checked) SEL.add(p.id);else SEL.delete(p.id);aggiornaInvio();};
    el.querySelectorAll('button').forEach(b=>b.onclick=()=>{
      if(b.dataset.a==='vai'){camera.position.fromArray(p.cam.p);cam.yaw=p.cam.yaw;cam.pitch=p.cam.pitch;elencoUI(p.id);}
      else if(b.dataset.a==='mod') dialogo(p,null);
      else chiedi('Eliminare la segnalazione #'+p.n+'?',null,'Elimina').then(ok=>{if(!ok) return;ELENCO.splice(ELENCO.indexOf(p),1);if(APPL.has(p.id)){ripristina(APPL.get(p.id));APPL.delete(p.id);}fetch('/segnalazioni/foto/'+p.id+'.jpg/elimina',{method:'POST',body:'x'}).catch(()=>{});SEL.delete(p.id);salvaElenco();aggiornaPins();elencoUI();aggiornaInvio();});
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
    if(p.forma&&p.forma.punti&&p.forma.punti.length>1) pinGroup.add(lineaDi(p.forma.punti,p.forma.tipo==='area',t.c));
  }
  scene.add(pinGroup);
}

// ---- clic: cosa c'è sotto il puntatore ----
const rc=new T.Raycaster();rc.layers.enableAll();
function colpisci(nx,ny){
  rc.setFromCamera(new T.Vector2(nx,ny),camera);rc.camera=camera;rc.far=600;
  const skip=new Set(G.skip());const L=[];
  scene.traverseVisible(o=>{if((o.isMesh||o.isInstancedMesh)&&!skip.has(o)&&!(pinGroup&&isIn(o,pinGroup))&&!isIn(o,helpG)&&o.material&&o.material.visible!==false) L.push(o);});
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
  creaSegnalazione(h.point.toArray(),{oggetto:infoOggetto(h)});
}
let dlgOpen=false;
function dialogo(p,foto,annulla,fatto){
  dlgOpen=true;const nuova=!!foto;
  const d=document.createElement('div');d.id='sgDlg';d.className='pan';
  d.innerHTML=`<h3>${nuova?'Nuova segnalazione':'Segnalazione'} #${p.n}</h3>
   <img src="${foto?foto.url:'/segnalazioni/'+p.foto+'?'+Date.now()}" alt="">
   <div class="meta">punto ${p.wp} · ${p.latM>=0?'destra':'sinistra'} ${Math.abs(p.latM)} m · ${p.altM>=0?'+':''}${p.altM} m${p.oggetto&&p.oggetto.mat?' · '+esc(p.oggetto.mat):''}${extraTxt(p)}</div>
   <div class="tipi">${TIPI.map(t=>`<label><input type="radio" name="sgT" value="${t.k}"${p.tipo===t.k?' checked':''}><span style="color:${t.c}">●</span>${t.t}</label>`).join('')}</div>
   <textarea placeholder="Cosa va fatto qui? (es. buco nel terreno, casa che entra nella montagna, togliere il cartellone…)">${esc(p.nota)}</textarea>
   <div class="b"><button data-a="no">Annulla</button><button class="pri" data-a="ok">Salva</button></div>`;
  root.appendChild(d);const ta=d.querySelector('textarea');setTimeout(()=>ta.focus(),0);
  const chiudi=()=>{d.remove();dlgOpen=false;},via=()=>{chiudi();if(annulla) annulla();};
  d.querySelector('[data-a=no]').onclick=via;
  const ok=async()=>{p.tipo=(d.querySelector('input[name=sgT]:checked')||{}).value||'altro';p.nota=ta.value.trim();
    if(nuova){ELENCO.push(p);if(!(await salvaFoto(p.id,foto.blob))) setSave('off');}
    chiudi();salvaElenco();aggiornaPins();elencoUI(p.id);if(nuova&&fatto) fatto(p);};
  d.querySelector('[data-a=ok]').onclick=ok;
  ta.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();ok();}};
  d.addEventListener('keydown',e=>{if(e.key==='Escape') via();});
  if(p.nota&&nuova){ta.setSelectionRange(ta.value.length,ta.value.length);}
}
let avvT=0;
function avviso(t){const el=document.getElementById('sgPos');if(el){el.textContent=t;el.style.color='#f99';avvT=performance.now()+2000;}}

// ---- modalità: Segna (clic = segnalazione), Seleziona (clic = un oggetto da togliere, spostare o sostituire), Tratto (linea o area) ----
let MODO='segna';
const helpG=new T.Group();helpG.name='sgAiuti';   // evidenziazioni e tratti in corso (non si cliccano)
const r3=v=>Math.round(v*1000)/1000,dist3=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),mt=v=>(v/0.64).toFixed(1);
function impostaModo(m){MODO=m;if(m!=='seleziona') deseleziona();if(m!=='area') fineTratto(true);
  root.querySelectorAll('#sgModi [data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===m));}
function aggiornaNeb(){const b=document.getElementById('sgNeb');if(b){const on=G.nebbia();b.textContent='N Nebbia: '+(on?'sì':'no');b.classList.toggle('on',!on);}}
function nebbia(){G.nebbia(!G.nebbia());aggiornaNeb();}
function extraTxt(p){const a=p.azione,f=p.forma;
  return (a?' · <b>'+({togli:'togli',sposta:'sposta',sostituisci:'sostituisci'}[a.tipo]||a.tipo)+'</b>':'')+(f?' · <b>'+(f.tipo==='area'?'area':'tratto')+'</b> '+f.punti.length+' punti':'')+(p.taglio?' · <b>pulizia terreno</b> '+p.taglio.celle+' celle':'');}
function lineaDi(P,chiuso,col){
  const g=new T.BufferGeometry().setFromPoints(P.map(q=>new T.Vector3(q[0],q[1]+0.08,q[2])));
  const m=new T.LineBasicMaterial({color:col,depthTest:false,fog:false,transparent:true,opacity:0.95});
  const l=chiuso?new T.LineLoop(g,m):new T.Line(g,m);l.renderOrder=998;l.frustumCulled=false;return l;}
// una segnalazione nuova nel punto dato, con la foto del prossimo fotogramma; annulla/fatto: chiamate alla chiusura del riquadro
function creaSegnalazione(punto,extra,annulla,fatto){
  const near=G.nearest(punto[0],punto[1],punto[2]),n=ELENCO.reduce((a,p)=>Math.max(a,p.n||0),0)+1;
  const p=Object.assign({id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),n,corso:CUR,tracciato:G.courseName(CUR),tipo:'correggere',nota:'',
    pos:punto.map(r3),wp:near.i,latM:near.latM,altM:near.altM,galleria:near.tunnel,
    cam:{p:camera.position.toArray().map(r3),yaw:+cam.yaw.toFixed(4),pitch:+cam.pitch.toFixed(4),fov:camera.fov},data:new Date().toISOString()},extra);
  p.foto='foto/'+p.id+'.jpg';
  fotoReq={punto:extra.forma||extra.azione||extra.taglio?null:p.pos,cb:(blob,url)=>dialogo(p,{blob,url},annulla,fatto)};
  return p;}

// ---- selezione ----
// Il pezzo è l'insieme dei triangoli collegati a quello cliccato (vertici nella stessa posizione, al centimetro): una casa, un
// cartellone, un muretto dentro una mesh che ne raccoglie tanti; "oggetto intero" prende tutta la mesh; negli oggetti ripetuti
// (alberi, auto, pali) l'esemplare cliccato. L'anteprima (togli/sposta) cambia la scena solo qui, finché Claude non la fa davvero.
let SELO=null;const APPL=new Map();
function pathOf(o){const p=[];for(let n=o;n!==scene;n=n.parent){if(!n||!n.parent) return null;p.unshift(n.parent.children.indexOf(n));}return p;}
function byPath(p){let n=scene;for(const i of p){if(!n) return null;n=n.children[i];}return n||null;}
function nTri(g){return ((g.index?g.index.count:g.attributes.position.count)/3)|0;}
function triRange(g){const a=Math.floor(g.drawRange.start/3),c=g.drawRange.count;return [a,Math.min(nTri(g),isFinite(c)?a+Math.floor(c/3):1e12)];}
function pezzo(o,seed){
  const g=o.geometry,P=g.attributes.position,I=g.index,[r0,r1]=triRange(g),vi=(t,k)=>I?I.getX(t*3+k):t*3+k;
  const key=v=>Math.round(P.getX(v)*100)+','+Math.round(P.getY(v)*100)+','+Math.round(P.getZ(v)*100);
  const by=new Map();for(let t=r0;t<r1;t++) for(let k=0;k<3;k++){const kk=key(vi(t,k));let L=by.get(kk);if(!L) by.set(kk,L=[]);L.push(t);}
  const seen=new Set([seed]),st=[seed];
  while(st.length&&seen.size<300000){const t=st.pop();for(let k=0;k<3;k++) for(const u of by.get(key(vi(t,k)))||[]) if(!seen.has(u)){seen.add(u);st.push(u);}}
  return [...seen];}
function prepara(s){const g=s.o.geometry;
  if(s.inst!==null) s.tris=null;else if(s.intero){const [a,b]=triRange(g);s.tris=[];for(let t=a;t<b;t++) s.tris.push(t);}else s.tris=pezzo(s.o,s.seed);
  const b=new T.Box3(),v=new T.Vector3(),o=s.o;o.updateMatrixWorld();
  if(s.inst!==null){if(!g.boundingBox) g.computeBoundingBox();const m=new T.Matrix4();o.getMatrixAt(s.inst,m);m.premultiply(o.matrixWorld);b.copy(g.boundingBox).applyMatrix4(m);}
  else{const P=g.attributes.position,I=g.index;for(const t of s.tris) for(let k=0;k<3;k++){v.fromBufferAttribute(P,I?I.getX(t*3+k):t*3+k).applyMatrix4(o.matrixWorld);b.expandByPoint(v);}}
  s.box=b;}
function spostaW(s,az){const c=s.box.getCenter(new T.Vector3());
  return new T.Matrix4().makeTranslation(c.x+az.d[0],c.y+az.d[1],c.z+az.d[2]).multiply(new T.Matrix4().makeRotationY(az.r||0)).multiply(new T.Matrix4().makeTranslation(-c.x,-c.y,-c.z));}
function anteprima(s,az){ripristina(s);s.az=az;const o=s.o,g=o.geometry;o.updateMatrixWorld();
  if(s.inst!==null){const m=new T.Matrix4();o.getMatrixAt(s.inst,m);s.m0=m.clone();
    if(az.tipo==='togli') m.makeScale(0,0,0);else m.premultiply(o.matrixWorld).premultiply(spostaW(s,az)).premultiply(o.matrixWorld.clone().invert());
    o.setMatrixAt(s.inst,m);o.instanceMatrix.needsUpdate=true;return;}
  const P=g.attributes.position,I=g.index;
  if(az.tipo==='togli'){
    // (triangoli ridotti a un punto: si rimettono com'erano con ripristina)
    if(I){s.i0=new Map();for(const t of s.tris){for(let k=0;k<3;k++) s.i0.set(t*3+k,I.getX(t*3+k));const a=I.getX(t*3);I.setX(t*3+1,a);I.setX(t*3+2,a);}I.needsUpdate=true;}
    else{s.p0=new Map();for(const t of s.tris){const i=t*3;for(let k=0;k<3;k++) s.p0.set(i+k,[P.getX(i+k),P.getY(i+k),P.getZ(i+k)]);for(let k=1;k<3;k++) P.setXYZ(i+k,P.getX(i),P.getY(i),P.getZ(i));}P.needsUpdate=true;}
    return;}
  const M=new T.Matrix4().copy(o.matrixWorld).invert().multiply(spostaW(s,az)).multiply(o.matrixWorld),v=new T.Vector3();s.p0=new Map();
  for(const t of s.tris) for(let k=0;k<3;k++){const i=I?I.getX(t*3+k):t*3+k;if(s.p0.has(i)) continue;s.p0.set(i,[P.getX(i),P.getY(i),P.getZ(i)]);v.fromBufferAttribute(P,i).applyMatrix4(M);P.setXYZ(i,v.x,v.y,v.z);}
  P.needsUpdate=true;if(!o.isInstancedMesh) g.computeBoundingSphere();}
function ripristina(s){const o=s.o,g=o.geometry;
  if(s.m0){o.setMatrixAt(s.inst,s.m0);o.instanceMatrix.needsUpdate=true;s.m0=null;}
  if(s.i0){for(const [k,v] of s.i0) g.index.setX(k,v);g.index.needsUpdate=true;s.i0=null;}
  if(s.p0){const P=g.attributes.position;for(const [i,v] of s.p0) P.setXYZ(i,v[0],v[1],v[2]);P.needsUpdate=true;if(!o.isInstancedMesh) g.computeBoundingSphere();s.p0=null;}
  s.az=null;}
function pulisciEv(){for(const c of [...helpG.children]) if(c.userData.ev){helpG.remove(c);c.geometry&&c.geometry.dispose();c.material&&c.material.dispose();}}
function evidenzia(s){pulisciEv();
  const box=s.az&&s.az.tipo==='sposta'?s.box.clone().applyMatrix4(spostaW(s,s.az)):s.box;
  const bh=new T.Box3Helper(box,0xffd400);bh.material.depthTest=false;bh.material.fog=false;bh.renderOrder=997;bh.userData.ev=1;helpG.add(bh);
  // (il pezzo colorato di giallo, visibile anche attraverso quello che ha davanti)
  if(s.tris&&s.tris.length<=80000&&!(s.az&&s.az.tipo==='togli')){const o=s.o,g=o.geometry,P=g.attributes.position,I=g.index,A=new Float32Array(s.tris.length*9),v=new T.Vector3();let q=0;
    for(const t of s.tris) for(let k=0;k<3;k++){v.fromBufferAttribute(P,I?I.getX(t*3+k):t*3+k).applyMatrix4(o.matrixWorld);A[q++]=v.x;A[q++]=v.y;A[q++]=v.z;}
    const gg=new T.BufferGeometry();gg.setAttribute('position',new T.BufferAttribute(A,3));
    const me=new T.Mesh(gg,new T.MeshBasicMaterial({color:0xffd400,transparent:true,opacity:0.28,depthTest:false,depthWrite:false,fog:false,side:T.DoubleSide}));
    me.renderOrder=996;me.frustumCulled=false;me.userData.ev=1;helpG.add(me);}}
function seleziona(h){deseleziona();if(!h) return;
  const o=h.object;for(const s of APPL.values()) if(s.o===o&&(s.inst===null||s.inst===h.instanceId)){avviso('Questo oggetto ha già una modifica in anteprima');return;}
  const s={o,inst:h.instanceId===undefined?null:h.instanceId,path:pathOf(o),mt:nTri(o.geometry),seed:h.faceIndex,intero:false,info:infoOggetto(h),mover:false};
  if(!s.path){avviso('Oggetto non selezionabile');return;}
  prepara(s);SELO=s;evidenzia(s);mostraSel();}
function deseleziona(){if(SELO){if(SELO.az) ripristina(SELO);SELO=null;}pulisciEv();mostraSel();}
function mostraSel(){const el=document.getElementById('sgSel');if(!el) return;const s=SELO;if(!s){el.style.display='none';return;}
  el.style.display='';const sz=s.box.getSize(new T.Vector3());
  const cosa=s.inst!==null?'esemplare di un oggetto ripetuto':s.intero?'oggetto intero ('+s.tris.length+' triangoli)':'pezzo di '+s.tris.length+' triangoli';
  const dim=mt(sz.x)+' × '+mt(sz.z)+' m, alto '+mt(sz.y)+' m';
  if(s.mover){const a=s.az||{d:[0,0,0],r:0};
    el.innerHTML=`<div class="t">Sposta: trascina col tasto sinistro (Shift = su/giù) · <span class="k">,</span> <span class="k">.</span> ruota · <span class="k">PagSu</span>/<span class="k">PagGiù</span> alza/abbassa</div>
     <div class="m">spostato ${mt(a.d[0])} / ${mt(a.d[2])} m, quota ${a.d[1]>=0?'+':''}${mt(a.d[1])} m, rotazione ${Math.round((a.r||0)*180/Math.PI)}°</div>
     <div class="b"><button class="pri" data-a="fatto">Fatto: crea la segnalazione</button><button data-a="annmov">Annulla spostamento</button></div>`;}
  else el.innerHTML=`<div class="t">Selezionato: ${esc(s.info.mat||s.info.tipo)} — ${cosa}</div><div class="m">${dim}${s.info.nome?' · '+esc(s.info.nome):''}</div>
    <div class="b"><button data-a="togli">Togli</button><button data-a="sposta">Sposta</button><button data-a="sost">Sostituisci</button>
    ${s.inst===null?`<button data-a="intero">${s.intero?'Solo il pezzo':'Oggetto intero'}</button>`:''}<button data-a="no">Annulla (Esc)</button></div>`;
  el.querySelectorAll('button').forEach(b=>b.onclick=()=>{const a=b.dataset.a;
    if(a==='no') deseleziona();
    else if(a==='intero'){s.intero=!s.intero;prepara(s);evidenzia(s);mostraSel();}
    else if(a==='togli'){anteprima(s,{tipo:'togli'});evidenzia(s);salvaAzione(s,'togli');}
    else if(a==='sposta'){s.mover=true;anteprima(s,{tipo:'sposta',d:[0,0,0],r:0});evidenzia(s);mostraSel();}
    else if(a==='annmov'){s.mover=false;ripristina(s);evidenzia(s);mostraSel();}
    else if(a==='fatto') salvaAzione(s,'sposta');
    else if(a==='sost') salvaAzione(s,'sostituisci');
    b.blur();});}
function salvaAzione(s,k){
  const c=s.box.getCenter(new T.Vector3()),a=s.az||{d:[0,0,0],r:0};
  const nota=k==='togli'?'Togli questo oggetto.':k==='sposta'?`Sposta questo oggetto come nell'anteprima (${mt(a.d[0])} m in x, ${mt(a.d[2])} m in z, quota ${a.d[1]>=0?'+':''}${mt(a.d[1])} m${a.r?', ruotato di '+Math.round(a.r*180/Math.PI)+'°':''}).`:'Sostituisci con: ';
  creaSegnalazione(c.toArray(),{tipo:k==='togli'?'eliminare':'correggere',nota,oggetto:s.info,
    azione:{tipo:k,path:s.path,inst:s.inst,seed:s.seed,intero:s.intero,mt:s.mt,ntri:s.tris?s.tris.length:null,
      box:[s.box.min.toArray().map(r3),s.box.max.toArray().map(r3)],az:k==='sostituisci'?null:{tipo:k,d:(a.d||[0,0,0]).map(r3),r:+(a.r||0).toFixed(4)}}},
    ()=>{if(k==='togli') ripristina(s);evidenzia(s);mostraSel();},   // (annullato: l'oggetto torna com'era, resta selezionato)
    p=>{if(k!=='sostituisci') APPL.set(p.id,s);SELO=null;pulisciEv();mostraSel();});}
let movi=null;
function muovi(e){const s=SELO;if(!s||!movi) return;const a=s.az;
  if(movi.shift){a.d[1]=movi.d0[1]-(e.clientY-movi.y)*movi.k;}
  else{const q=pianoSotto(e,movi.py);if(!q) return;a.d[0]=movi.d0[0]+q.x-movi.p.x;a.d[2]=movi.d0[2]+q.z-movi.p.z;}
  anteprima(s,a);evidenzia(s);mostraSel();}
const _pl=new T.Plane(),_pv=new T.Vector3();
function pianoSotto(e,y){const r=canvas.getBoundingClientRect();rc.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height*2-1)),camera);
  _pl.set(new T.Vector3(0,1,0),-y);return rc.ray.intersectPlane(_pl,_pv)?_pv.clone():null;}
// le anteprime delle segnalazioni di togli/sposta non ancora fatte si rimettono a ogni apertura del tracciato
async function riapplica(){await leggiStato();for(const s of APPL.values()) ripristina(s);APPL.clear();
  for(const p of ELENCO){if(p.corso!==CUR||!p.azione||!p.azione.az) continue;const v=STATO.voci[p.id];if(v&&v.stato==='fatta') continue;
    const a=p.azione,o=byPath(a.path);if(!o||!o.geometry||nTri(o.geometry)!==a.mt) continue;
    const s={o,inst:a.inst,seed:a.seed,intero:a.intero,path:a.path,mt:a.mt};
    try{prepara(s);if(s.tris&&a.ntri&&s.tris.length!==a.ntri) continue;anteprima(s,{tipo:a.az.tipo,d:a.az.d.slice(),r:a.az.r});APPL.set(p.id,s);}catch(e){}}}

// ---- tratto: linea o contorno chiuso disegnati sul terreno ----
let TR=null;
function puntoTratto(e){const r=canvas.getBoundingClientRect(),x=e.clientX,y=e.clientY;if(TR.last&&Math.hypot(x-TR.last[0],y-TR.last[1])<8) return;
  const h=colpisci((x-r.left)/r.width*2-1,-((y-r.top)/r.height*2-1));if(!h) return;TR.last=[x,y];TR.pts.push(h.point.toArray().map(r3));
  if(TR.line){helpG.remove(TR.line);TR.line.geometry.dispose();TR.line.material.dispose();TR.line=null;}
  if(TR.pts.length>1){TR.line=lineaDi(TR.pts,false,'#ffd400');helpG.add(TR.line);}}
function fineTratto(annulla){if(!TR) return;const t=TR;TR=null;
  const pulisci=()=>{if(t.line){helpG.remove(t.line);t.line.geometry.dispose();t.line.material.dispose();t.line=null;}};
  if(annulla||t.pts.length<2){pulisci();return;}
  let L=0;for(let i=1;i<t.pts.length;i++) L+=dist3(t.pts[i],t.pts[i-1]);
  // (contorno chiuso se la fine torna vicino all'inizio: è un'area)
  const chiuso=t.pts.length>3&&dist3(t.pts[0],t.pts[t.pts.length-1])<Math.max(2,L*0.12);
  if(chiuso){pulisci();t.line=lineaDi(t.pts,true,'#ffd400');helpG.add(t.line);}
  const c=chiuso?[0,1,2].map(k=>t.pts.reduce((a,q)=>a+q[k],0)/t.pts.length):t.pts[t.pts.length>>1];
  creaSegnalazione(c,{forma:{tipo:chiuso?'area':'linea',punti:t.pts,lunghezzaM:+(L/0.64).toFixed(1)},nota:chiuso?"In quest'area: ":'Lungo questo tratto: '},pulisci,pulisci);}

// ---- pulizia del terreno largo: calcolo con le telecamere di gioco, anteprima, approvazione (skill pulizia-terreno) ----
// Il calcolo dice quali celle della griglia del terreno nessuna telecamera di gioco vede (entro la nebbia, o sopra l'orizzonte);
// si guardano in rosso o già tolte, e se vanno bene si approvano: diventa una segnalazione col taglio, che Claude mette nel gioco.
let PUL=null;
function pulRle(m){const r=[];let v=0,n=0;for(let k=0;k<m.length;k++){if(m[k]===v) n++;else{r.push(n);n=1;v=m[k];}}r.push(n);return r.join(',');}
function pulVista(v){const P=PUL;if(!P||!P.res||P.vista===v) return;P.vista=v;P.busy=true;pulUI();
  setTimeout(()=>{if(P.rossi){helpG.remove(P.rossi);P.rossi.geometry.dispose();P.rossi.material.dispose();P.rossi=null;}
    if(v==='rossi'){G.pulizia.anteprima(null);P.rossi=G.pulizia.rossi(P.res.m);helpG.add(P.rossi);}
    else if(v==='senza') G.pulizia.anteprima(P.res.m);
    else G.pulizia.anteprima(undefined);
    P.busy=false;pulUI();},30);}
function apriPulizia(){if(PUL){chiudiPulizia();return;}PUL={stato:'pronto',vista:'ora'};pulUI();}
function chiudiPulizia(){const P=PUL;PUL=null;const el=document.getElementById('sgPul');if(el) el.style.display='none';
  if(P){if(P.rossi){helpG.remove(P.rossi);P.rossi.geometry.dispose();P.rossi.material.dispose();}if(P.vista!=='ora') G.pulizia.anteprima(undefined);}}
function pulUI(){const el=document.getElementById('sgPul');if(!el) return;const P=PUL;if(!P){el.style.display='none';return;}el.style.display='';
  const inf=G.pulizia.info();let h=`<div class="t">Pulizia terreno — ${esc(G.courseName(CUR))}</div>`;
  if(!inf) h+=`<div class="m">Questo tracciato non ha la griglia del terreno largo.</div><div class="b"><button data-a="chiudi">Chiudi</button></div>`;
  else if(inf.monte) h+=`<div class="m">Costa Azzurra ha già il suo taglio (la maschera di visibilità dei settori): qui non serve.</div><div class="b"><button data-a="chiudi">Chiudi</button></div>`;
  else if(P.stato==='pronto') h+=`<div class="m">Calcola quali pezzi del terreno nessuna telecamera di gioco vede (a bordo, inseguimento, lontana, aerea, replay), tenendo conto della nebbia.${inf.approvato?'<br>Questo stage ha già un taglio nel gioco: il nuovo calcolo lo sostituirà se lo approvi.':''}</div>
    <div class="b"><button class="pri" data-a="calcola">Calcola</button><button data-a="chiudi">Chiudi</button></div>`;
  else if(P.stato==='calcolo') h+=`<div class="m">Calcolo in corso… ${Math.round((P.prog||0)*100)}%</div>`;
  else{const r=P.res,pct=(r.n/r.tot*100).toFixed(0);
    h+=`<div class="m">Da togliere <b>${r.n}</b> celle su ${r.tot} (${pct}%), circa <b>${(r.n*2).toLocaleString('it-IT')}</b> triangoli in meno.<br>
      Guarda dall'alto senza nebbia (<span class="k">N</span>) e anche dalla strada con la nebbia.${P.busy?'<br><i>ricostruisco il terreno…</i>':''}</div>
      <div class="b"><button data-a="v-rossi" class="${P.vista==='rossi'?'on':''}">In rosso</button><button data-a="v-senza" class="${P.vista==='senza'?'on':''}">Già tolti</button><button data-a="v-ora" class="${P.vista==='ora'?'on':''}">Com'è ora</button></div>
      <div class="b" style="margin-top:6px">${P.inviato?'<span style="color:#7d7">Approvata: segnalazione #'+P.inviato+' selezionata, premi «Avvia le modifiche».</span>':'<button class="pri" data-a="approva">Approva e crea la segnalazione</button>'}<button data-a="calcola">Ricalcola</button><button data-a="chiudi">Chiudi</button></div>`;}
  el.innerHTML=h;
  el.querySelectorAll('button').forEach(b=>b.onclick=()=>{const a=b.dataset.a;b.blur();if(P.busy) return;
    if(a==='chiudi') chiudiPulizia();
    else if(a==='calcola'){if(P.vista!=='ora'){P.vista=null;pulVista('ora');}P.stato='calcolo';P.prog=0;P.inviato=null;pulUI();
      G.pulizia.calcola(f=>{P.prog=f;if(PUL===P) pulUI();}).then(r=>{if(PUL!==P) return;P.res=r;P.stato='risultato';P.vista='ora';pulVista('rossi');});}
    else if(a.startsWith('v-')) pulVista(a.slice(2));
    else if(a==='approva'){const r=P.res,cp=camera.position;
      creaSegnalazione([cp.x,cp.y,cp.z],{tipo:'eliminare',nota:`Pulizia terreno approvata: ${r.n} celle su ${r.tot} (${(r.n/r.tot*100).toFixed(0)}%), circa ${r.n*2} triangoli in meno.`,
        taglio:{nx:r.nx,nz:r.nz,x0:+r.x0.toFixed(2),y0:+r.y0.toFixed(2),celle:r.n,tot:r.tot,rle:pulRle(r.m)}},null,
        p=>{P.inviato=p.n;SEL.add(p.id);elencoUI(p.id);aggiornaInvio();pulUI();});}});}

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
  if(e.code==='Digit1'||e.code==='Numpad1') impostaModo('segna');
  if(e.code==='Digit2'||e.code==='Numpad2') impostaModo('seleziona');
  if(e.code==='Digit3'||e.code==='Numpad3') impostaModo('area');
  if(e.code==='KeyN') nebbia();
  if(e.code==='KeyP') apriPulizia();
  if(e.code==='Escape'){if(TR) fineTratto(true);else if(SELO&&SELO.mover){SELO.mover=false;ripristina(SELO);evidenzia(SELO);mostraSel();}else deseleziona();}
  // spostamento in corso: rotazione e quota a passi
  if(SELO&&SELO.mover&&SELO.az){const a=SELO.az;let ch=true;
    if(e.code==='Comma') a.r-=Math.PI/24;else if(e.code==='Period') a.r+=Math.PI/24;
    else if(e.code==='PageUp') a.d[1]+=0.16;else if(e.code==='PageDown') a.d[1]-=0.16;else ch=false;
    if(ch){e.preventDefault();anteprima(SELO,a);evidenzia(SELO);mostraSel();}}
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(e.code)) e.preventDefault();
},true);
addEventListener('keyup',e=>{K[e.code]=false;if(!(root.contains(e.target)&&(inCampo(e)||dlgOpen))) e.stopImmediatePropagation();},true);
addEventListener('blur',()=>{for(const k in K) K[k]=false;});
let drag=null;
const sulCanvas=e=>e.target===canvas||e.target===root;
addEventListener('mousedown',e=>{if(!window.__SEGNA.on||!sulCanvas(e)||dlgOpen) return;
  e.stopImmediatePropagation();
  if(e.button===2){drag={x:e.clientX,y:e.clientY};}
  else if(e.button===0){
    if(MODO==='area'){TR={pts:[],last:null,line:null};puntoTratto(e);drag={x:e.clientX,y:e.clientY,tratto:true};}
    else if(MODO==='seleziona'&&SELO&&SELO.mover&&SELO.az){const s=SELO,c=s.box.getCenter(new T.Vector3()),py=s.box.min.y+s.az.d[1],q=pianoSotto(e,py);
      movi={shift:e.shiftKey,y:e.clientY,d0:s.az.d.slice(),py,p:q||c,k:camera.position.distanceTo(c)*0.0025};drag={x:e.clientX,y:e.clientY,muovi:true};}
    else drag={x:e.clientX,y:e.clientY,click:true};}
},true);
addEventListener('mousemove',e=>{if(!window.__SEGNA.on||!drag) return;
  if(drag.tratto) puntoTratto(e);
  else if(drag.muovi) muovi(e);
  else if(!drag.click){cam.yaw-=e.movementX*0.0035;cam.pitch=Math.max(-1.5,Math.min(1.5,cam.pitch-e.movementY*0.0035));}
},true);
addEventListener('mouseup',e=>{if(!window.__SEGNA.on||!drag) return;
  const d=drag;drag=null;
  if(d.tratto){fineTratto(false);return;}
  if(d.muovi){movi=null;return;}
  if(d.click&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5){
    const r=canvas.getBoundingClientRect(),nx=(e.clientX-r.left)/r.width*2-1,ny=-((e.clientY-r.top)/r.height*2-1);
    if(MODO==='seleziona') seleziona(colpisci(nx,ny));else nuovaSegnalazione(nx,ny);}
},true);
addEventListener('contextmenu',e=>{if(window.__SEGNA.on&&sulCanvas(e)) e.preventDefault();},true);
addEventListener('wheel',e=>{if(!window.__SEGNA.on||!sulCanvas(e)) return;
  cam.speed=Math.max(0.5,Math.min(200,cam.speed*(e.deltaY<0?1.2:1/1.2)));},{capture:true,passive:true});

// ---- fotogramma ----
let posT=0;
const _v=new T.Vector3();
window.__SEGNA={on:false,
  pulizia:G.pulizia,   // (per i controlli di Claude: calcola(prog,true), anteprima(m))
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
  if(helpG.parent!==scene) scene.add(helpG);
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
