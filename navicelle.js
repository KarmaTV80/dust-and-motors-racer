// Navicelle aliene della terza run (07/08-12-2026). Disegno originale: due ali volanti a manta.
//  · Esploratrice: piccola e veloce, due motori, emettitore sulla punta del muso. Simmetrica sopra/sotto (richiesta
//    dell'utente 12-12-2026: vola spesso di taglio, in verticale, e così da qualunque lato la si veda ha la stessa forma):
//    ventre uguale al dorso, ali piatte, una cupola sopra e una sotto, gobbe dei motori sopra e sotto.
//  · Madre: grande, a razza, cresta dorsale, due derive, tre motori, anello-cannone sotto la pancia.
// Lo scafo è una superficie a griglia sulla pianta (bordo d'attacco xn(s), bordo d'uscita xt(s), s = |z|/apertura):
// dorso e ventre si chiudono sullo spigolo, quindi un solo pezzo senza fessure. Unità = unità del mondo del gioco
// (auto ~3,6 lunga, elicottero 10,7). Tutto ciò che sporge (motori, cupola, cannone, derive) è incassato nello scafo.
// Uso: const N=alienShips(THREE); N.scout / N.mother (THREE.Group); N.update(g,dt,t) anima; g.userData.charge = 0..1.
export function alienShips(THREE){
  const mats=hullMats(THREE);
  const glowTex=glowTexture(THREE);
  const scout=build(THREE,mats,glowTex,{
    // (manta: bordo d'attacco che si curva indietro verso le punte, bordo d'uscita a W con la coda a punta)
    span:4,xn:s=>4.2-3.2*s-3.2*s**3,xt:s=>-3+0.8*Math.pow(s,1.2)+0.7*Math.sin(Math.PI*s),
    T:s=>(0.14+0.48*Math.exp(-((s/0.18)**2)))*Math.sqrt(Math.max(0,1-s**4)),belly:1,droop:0,peak:1.25,sym:true,
    canopy:{x:1.5,len:1.0,h:0.22,w:0.32},
    engines:[{z:0.95,x0:-2.65,x1:-1.6,r:0.27},{z:-0.95,x0:-2.65,x1:-1.6,r:0.27}],
    gun:{nose:true,r:0.2},edge:{from:0.3,to:0.85,n:5},tip:0xff3d7a,seed:3});
  const mother=build(THREE,mats,glowTex,{
    span:11,xn:s=>8*Math.pow(Math.cos(s*Math.PI/2),0.55)-2.6*s,xt:s=>-8+5.4*Math.pow(s,0.75),
    T:s=>(0.42+1.25*Math.exp(-((s/0.24)**2)))*Math.sqrt(Math.max(0,1-s**3)),belly:0.6,droop:1.1,peak:1.0,
    ridge:{h:0.5,w:0.045},
    fins:[{z:1.5,x:-5.2,h:1.5,len:2.2},{z:-1.5,x:-5.2,h:1.5,len:2.2}],
    windows:{x:5.2,n:5},
    engines:[{z:0,x0:-8.35,x1:-6.6,r:0.55},{z:2.5,x0:-6.55,x1:-4.9,r:0.48},{z:-2.5,x0:-6.55,x1:-4.9,r:0.48}],
    cannon:{x:0.6,R:1.7,r:0.24,seg:8},edge:{from:0.15,to:0.9,n:9},tip:0xff3d7a,seed:11});
  scout.name='esploratrice';mother.name='madre';
  return {scout,mother,update:animate};
}

// --- materiali: scafo scuro canna di fucile con pannelli irregolari e vene che brillano piano ---
function hullMats(THREE){
  const W=1024,H=1024,cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');
  const ce=document.createElement('canvas');ce.width=W;ce.height=H;const ge=ce.getContext('2d');
  let sd=7;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647;};
  g.fillStyle='#3a3d4a';g.fillRect(0,0,W,H);
  // macchie larghe (non si ripete nulla: la tela copre tutto lo scafo una volta sola)
  for(let i=0;i<260;i++){const x=rnd()*W,y=rnd()*H,r=20+rnd()*120,a=0.05+rnd()*0.08,l=rnd()<0.5;
    const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,l?`rgba(120,126,150,${a})`:`rgba(10,12,20,${a})`);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,2*r,2*r);}
  // pannelli: strisce lungo la corda e lungo l'apertura, a passo irregolare, con qualche pannello più chiaro o più scuro
  let x=0;const cols=[];while(x<W){cols.push(x);x+=70+rnd()*150;}
  for(let i=0;i<cols.length-1;i++){let y=0;while(y<H){const h=60+rnd()*200;if(rnd()<0.35){g.fillStyle=rnd()<0.5?'rgba(90,96,118,0.35)':'rgba(16,18,28,0.35)';g.fillRect(cols[i]+2,y+2,cols[i+1]-cols[i]-4,h-4);}
      g.fillStyle='rgba(8,9,14,0.75)';g.fillRect(cols[i],y,cols[i+1]-cols[i],2);y+=h;}
    g.fillStyle='rgba(8,9,14,0.8)';g.fillRect(cols[i],0,2,H);}
  // rivetti/sensori sparsi
  for(let i=0;i<900;i++){g.fillStyle=rnd()<0.5?'rgba(150,156,180,0.5)':'rgba(5,6,10,0.6)';g.fillRect(rnd()*W,rnd()*H,2,2);}
  // vene luminose: curve morbide dal centro (v = 0,5) verso le estremità, nella tela dell'emissione
  ge.fillStyle='#000';ge.fillRect(0,0,W,H);ge.lineCap='round';
  for(let k=0;k<14;k++){const side=k%2?1:-1,y0=H/2+side*(8+rnd()*30),x0=W*(0.2+rnd()*0.6);
    ge.strokeStyle=`rgba(60,255,214,${0.55+rnd()*0.4})`;ge.lineWidth=2+rnd()*2.5;ge.beginPath();ge.moveTo(x0,y0);
    let px=x0,py=y0;for(let j=0;j<6;j++){const nx=px+(rnd()-0.6)*110,ny=py+side*(40+rnd()*70);ge.quadraticCurveTo(px+(rnd()-0.5)*60,(py+ny)/2,nx,ny);px=nx;py=ny;}ge.stroke();
    g.strokeStyle='rgba(20,60,60,0.6)';g.lineWidth=4;g.stroke(new Path2D());}
  // cucitura dorsale
  ge.strokeStyle='rgba(60,255,214,0.9)';ge.lineWidth=3;ge.beginPath();ge.moveTo(W*0.08,H/2);ge.lineTo(W*0.92,H/2);ge.stroke();
  const map=new THREE.CanvasTexture(cv),emi=new THREE.CanvasTexture(ce);map.colorSpace=THREE.SRGBColorSpace;emi.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=8;emi.anisotropy=8;
  const hull=new THREE.MeshStandardMaterial({map,color:0xffffff,metalness:0.75,roughness:0.38,emissive:0xffffff,emissiveMap:emi,emissiveIntensity:0.55});
  const dark=new THREE.MeshStandardMaterial({color:0x1b1d26,metalness:0.85,roughness:0.3});
  const glass=new THREE.MeshStandardMaterial({color:0x0a1218,metalness:0.9,roughness:0.06,emissive:0x0e3a36,emissiveIntensity:0.6});
  const ceramic=new THREE.MeshStandardMaterial({color:0x8f8a80,metalness:0.2,roughness:0.55});
  // ventre più chiaro e meno metallico: da sotto (in volo sopra l'auto) altrimenti è una sagoma nera
  const belly=new THREE.MeshStandardMaterial({color:0x6a6f82,metalness:0.3,roughness:0.55,emissive:0xffffff,emissiveMap:emi,emissiveIntensity:0.45});
  // (esploratrice simmetrica: lo stesso scafo sopra e sotto, meno metallico del dorso della madre, così non è una sagoma
  //  nera da nessun lato)
  const sym=new THREE.MeshStandardMaterial({map,metalness:0.3,roughness:0.5,emissive:0xffffff,emissiveMap:emi,emissiveIntensity:0.5});sym.color.setRGB(2.5,2.5,2.65);   // (tinta oltre 1: schiarisce la trama)
  return {hull,belly,dark,glass,ceramic,sym};
}
function glowTexture(THREE){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),gr=g.createRadialGradient(64,64,0,64,64,64);
  gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(0.25,'rgba(255,255,255,0.55)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
const glowMat=(THREE,tex,col,op=1)=>new THREE.SpriteMaterial({map:tex,color:col,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false});

// --- costruzione ---
function build(THREE,M,GT,P){
  const g=new THREE.Group(),ud=g.userData;ud.P=P;ud.charge=0;ud.glows=[];ud.engines=[];ud.edge=[];
  const NU=48,NV=72,pos=[],uv=[],idx=[];
  // quota del dorso (+) e del ventre (−) nel punto (u lungo la corda dalla coda al muso, s apertura)
  const prof=u=>Math.pow(Math.sin(Math.PI*Math.pow(Math.min(1,Math.max(0,u)),P.peak)),0.7);
  // gobbe dei motori: salgono dal bordo d'uscita fino al 40% della corda e poi si spengono nel dorso
  const rear=u=>u<0.4?Math.sin(Math.PI*u/0.8):Math.exp(-(((u-0.4)/0.22)**2));
  const thick=(u,s)=>{let t=P.T(s)*prof(u);if(P.ridge) t+=P.ridge.h*Math.exp(-((s/P.ridge.w)**2))*prof(u);
    for(const e of P.engines){const se=Math.abs(e.z)/P.span,w=e.r*1.15/P.span;t+=e.r*0.95*Math.exp(-(((s-se)/w)**2))*rear(u);}return t;};
  const surf=(u,v,top)=>{const s=Math.abs(v),xn=P.xn(s),xt=P.xt(s),x=xt+u*(xn-xt),z=v*P.span,t=thick(u,s),d=-P.droop*Math.pow(s,2.4);
    return [x,d+(top?t:-t*P.belly),z];};
  ud.hullAt=(x,z,top)=>{const s=Math.min(1,Math.abs(z)/P.span),xn=P.xn(s),xt=P.xt(s);if(x<xt||x>xn) return null;return surf((x-xt)/(xn-xt),z/P.span,top)[1];};
  const groups=[];for(const top of [true,false]){const base=pos.length/3,i0=idx.length;
    for(let i=0;i<=NU;i++){const u=i/NU;for(let j=0;j<=NV;j++){const v=-1+2*j/NV;pos.push(...surf(u,v,top));uv.push(u,(v+1)/2);}}
    for(let i=0;i<NU;i++) for(let j=0;j<NV;j++){const a=base+i*(NV+1)+j,b=a+NV+1;
      if(top) idx.push(a,a+1,b,b,a+1,b+1);else idx.push(a,b,a+1,b,b+1,a+1);}
    groups.push([i0,idx.length-i0]);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
  geo.addGroup(groups[0][0],groups[0][1],0);geo.addGroup(groups[1][0],groups[1][1],1);
  const hull=new THREE.Mesh(geo,P.sym?[M.sym,M.sym]:[M.hull,M.belly]);hull.castShadow=true;hull.receiveShadow=true;g.add(hull);
  const add=(m,x,y,z)=>{m.position.set(x,y,z);m.castShadow=true;g.add(m);return m;};
  const sprite=(col,sc,x,y,z,op=1)=>{const s=new THREE.Sprite(glowMat(THREE,GT,col,op));s.scale.setScalar(sc);s.position.set(x,y,z);g.add(s);return s;};
  // cupola (esploratrice): ellissoide di vetro scuro, la base affonda nel dorso
  // (simmetrica: la stessa cupola anche sotto)
  if(P.canopy){const c=P.canopy;for(const top of P.sym?[true,false]:[true]){const y=ud.hullAt(c.x,0,top);
      const m=add(new THREE.Mesh(new THREE.SphereGeometry(1,32,16),M.glass),c.x,y+(top?-1:1)*c.h*0.5,0);m.scale.set(c.len,c.h,c.w);}}
  // derive (madre): lame sottili in piedi, la radice dentro lo scafo
  for(const f of P.fins||[]){const sh=new THREE.Shape();sh.moveTo(-f.len/2,-0.4);sh.lineTo(f.len/2,-0.4);sh.lineTo(f.len*0.05,0.25);sh.quadraticCurveTo(-f.len*0.35,f.h*0.9,-f.len*0.62,f.h);sh.lineTo(-f.len/2,-0.4);
    const m=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:0.12,bevelEnabled:true,bevelThickness:0.04,bevelSize:0.04,bevelSegments:2}),M.hull);
    const y=ud.hullAt(f.x,f.z,true);m.position.set(f.x,y,f.z-0.06);m.rotation.x=0;m.castShadow=true;g.add(m);
    const tipL=sprite(P.tip,0.9,f.x-f.len*0.62,y+f.h,f.z,0.9);ud.glows.push({s:tipL,k:'blink',ph:f.z});}
  // finestre del ponte (madre): fessure luminose sul muso
  if(P.windows){const w=P.windows;for(let i=0;i<w.n;i++){const z=(i-(w.n-1)/2)*0.42,x=w.x-Math.abs(z)*0.5,y=ud.hullAt(x,z,true);
      const m=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.08,0.2),new THREE.MeshBasicMaterial({color:0x8ffff0}));add(m,x,y-0.01,z).rotation.z=-0.12;}}
  // motori: gondole tornite lungo x, metà dentro lo scafo; ugello luminoso dietro
  for(const e of P.engines){const L=e.x1-e.x0,pts=[];for(let i=0;i<=20;i++){const t=i/20;const r=e.r*(t<0.12?0.78+t*1.8:t>0.75?Math.max(0.05,1-(t-0.75)*3.6):1);pts.push(new THREE.Vector2(r,t*L));}
    const m=new THREE.Mesh(new THREE.LatheGeometry(pts,28),M.dark);m.rotation.z=-Math.PI/2;
    const yc=(ud.hullAt(e.x0+L*0.6,e.z,true)+ud.hullAt(e.x0+L*0.6,e.z,false))/2;
    add(m,e.x0,yc,e.z);
    const ring=new THREE.Mesh(new THREE.CircleGeometry(e.r*0.72,28),new THREE.MeshBasicMaterial({color:0x6ff6ff}));ring.rotation.y=-Math.PI/2;add(ring,e.x0-0.01,yc,e.z);
    const halo=sprite(0x46e8ff,e.r*3.4,e.x0-0.2,yc,e.z,0.5);ud.engines.push({ring,halo,r:e.r});}
  // luci sul bordo d'attacco (incassate per metà nello spigolo)
  const lm=new THREE.MeshBasicMaterial({color:0x5fd8cc});
  for(const sd of [1,-1]) for(let i=0;i<P.edge.n;i++){const s=P.edge.from+(P.edge.to-P.edge.from)*i/(P.edge.n-1),z=sd*s*P.span,x=P.xn(s)-0.06,y=-P.droop*Math.pow(s,2.4);
    const m=new THREE.Mesh(new THREE.SphereGeometry(0.035+P.span*0.003,10,8),lm);add(m,x,y,z).castShadow=false;ud.edge.push(m);}
  for(const sd of [1,-1]){const s=0.985,z=sd*s*P.span,x=(P.xn(s)+P.xt(s))/2,y=-P.droop*Math.pow(s,2.4);ud.glows.push({s:sprite(P.tip,P.span*0.16,x,y,z,0.9),k:'blink',ph:sd});}
  // arma dell'esploratrice: sfera incassata nella punta del muso, sul piano delle ali (uguale sopra e sotto)
  if(P.gun&&P.gun.nose){const q=P.gun,x=P.xn(0)-q.r*0.45,orbM=new THREE.MeshBasicMaterial({color:0x40121e});
    const orb=add(new THREE.Mesh(new THREE.SphereGeometry(q.r,20,14),orbM),x,0,0);orb.scale.set(1.25,0.8,1);
    ud.gun={orb,orbM,halo:sprite(0xff3d7a,0.01,x+q.r*0.7,0,0,1),at:new THREE.Vector3(x+q.r*0.7,0,0)};}
  else if(P.gun){const q=P.gun,y=ud.hullAt(q.x,0,false);const orbM=new THREE.MeshBasicMaterial({color:0x40121e});
    const orb=add(new THREE.Mesh(new THREE.SphereGeometry(q.r,20,14),orbM),q.x,y-q.r*0.35,0);
    const ring=add(new THREE.Mesh(new THREE.TorusGeometry(q.ring,0.06,10,28),M.dark),q.x,y-0.02,0);ring.rotation.x=Math.PI/2;
    ud.gun={orb,orbM,halo:sprite(0xff3d7a,0.01,q.x,y-q.r*0.6,0,1),at:new THREE.Vector3(q.x,y-q.r*0.6,0)};}
  // cannone ad anello della madre: toro sotto la pancia con 8 segmenti che si accendono in giro, nucleo al centro
  if(P.cannon){const c=P.cannon,y=ud.hullAt(c.x,0,false);
    const ring=add(new THREE.Mesh(new THREE.TorusGeometry(c.R,c.r,14,64),M.dark),c.x,y-0.05,0);ring.rotation.x=Math.PI/2;
    const rot=new THREE.Group();rot.position.set(c.x,y-0.05,0);g.add(rot);const segs=[];
    for(let i=0;i<c.seg;i++){const a=i/c.seg*Math.PI*2,mm=new THREE.MeshBasicMaterial({color:0x2a0a14});const b=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.16,0.22),mm);
      b.position.set(Math.cos(a)*c.R,-c.r*0.75,Math.sin(a)*c.R);b.rotation.y=-a+Math.PI/2;rot.add(b);segs.push(mm);}
    const coreM=new THREE.MeshBasicMaterial({color:0x40121e});const core=add(new THREE.Mesh(new THREE.SphereGeometry(0.55,24,16),coreM),c.x,y-0.12,0);core.scale.y=0.55;
    ud.gun={orb:core,orbM:coreM,segs,rot,halo:sprite(0xff3d7a,0.01,c.x,y-0.45,0,1),at:new THREE.Vector3(c.x,y-0.45,0)};}
  return g;
}

// --- animazione: motori che pulsano, luci che lampeggiano, carica dell'arma (ud.charge 0..1) ---
function animate(g,dt,t){const ud=g.userData,ch=ud.charge||0;
  for(const e of ud.engines){const f=0.85+0.15*Math.sin(t*23+e.r*40)+0.05*Math.sin(t*61);e.halo.material.opacity=0.45*f;e.halo.scale.setScalar(e.r*3.4*f);}
  for(const q of ud.glows){if(q.k==='blink'){const on=((t*0.8+q.ph*0.25)%1)<0.12;q.s.material.opacity=on?1:0.15;}}
  {const k=0.5+0.5*Math.sin(t*3);if(ud.edge[0]) ud.edge[0].material.color.setRGB(0.2+0.25*k,0.6+0.25*k,0.58+0.22*k);}   // (un materiale per tutte)
  const G=ud.gun;if(G){const c=new THREE_COLOR(0.25+0.75*ch,0.07+0.25*ch*ch,0.12+0.35*ch*ch);G.orbM.color.setRGB(c.r,c.g,c.b);
    G.halo.scale.setScalar(0.01+ch*(ud.P.cannon?4.5:2.2)*(0.9+0.1*Math.sin(t*40)));G.halo.material.opacity=Math.min(1,ch*1.4);
    if(G.segs){G.rot.rotation.y+=dt*(0.6+ch*9);const n=G.segs.length;for(let i=0;i<n;i++){const lit=i/n<ch?1:0.12;G.segs[i].color.setRGB(0.2+0.8*lit,0.05+0.25*lit*ch,0.1+0.3*lit*ch);}}}
}
function THREE_COLOR(r,g,b){return {r,g,b};}
