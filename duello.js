// Dust & Motors - sfida fra due giocatori (stessa pista, due PC). Le due copie del gioco si parlano direttamente (WebRTC):
// un canale veloce senza ripetizioni per la posa dell'auto (~40 volte al secondo) e uno sicuro per i messaggi (info, pronto, via, arrivo).
// Ognuno calcola la fisica della propria auto; quella dell'amico si vede dove sarà adesso (posa ricevuta + velocità × ritardo).
// Per trovarsi serve un «segnale» (due funzioni, manda e ricevi): qui non importa quale, vedi DUELLO.collega.
(function(){
if(!window.__GAME||window.__DUELLO) return;
const T=window.THREE,E=s=>window.__GAME.eval(s);
const G=E(`({get car(){return car},get running(){return running},get countdownT(){return countdownT},set countdownT(v){countdownT=v},get wps(){return wps},get lastIdx(){return lastIdx},
  get finishIdx(){return finishIdx},get stageDone(){return stageDone},get elapsed(){return elapsed},get course(){return course},get curCarId(){return curCarId},get steerAng(){return steerAng},
  get curLight(){return curLight},get tunnelT(){return tunnelT},get surface(){return surface},get weather(){return weather},get offTrack(){return offTrack},get slipAmt(){return slipAmt},get carAirY(){return carAirY},
  get pilotName(){return pilotName},get camDt(){return camDt},get carEnvRT(){return carEnvRT},get keys(){return keys},set keys(v){keys=v},get paused(){return paused},set paused(v){paused=v},
  get START_I(){return START_I},carGroup,camera,scene,carModels,carVar,CARS,carEnvMats,GRIME,TAIL_MATS,HEAD_MATS,LAMP,HEAD_POS,TAIL_POS,MODEL_Y,FX_TEX,beamGeo,beamMat,TYRE_FX,sharedRes,ctl,S3,STEP,SUS,COUNT_TOTAL,LITE,
  buildCarModel,updateSusp,animWhips,animFlaps,emitParticle,tyreDustColor,titleOpen,pauseOpen,inRetro,startTimeAttack,fmtTime,CRASH,FIS3,ENGINE_FAIL,EXPL,CAR_DIM,CAR_MASS,M_PER_W,KMH,SMOKE_FX,FIRE_FX,BLAST_FX,SPARK_FX,CHUNK_FX,engineBay,startEngineFail,fsMsg,rumble,
  thump,burst,debris,leggi3v,flying,get cpIdx(){return cpIdx},get penTotal(){return penTotal},get partyOn(){return partyOn},get camShake(){return camShake},set camShake(v){camShake=v},get sfxBase(){return sfxImpact},COURSES,COURSE_ORDER,carName,setCar,set savedCarId(v){savedCarId=v},set pilotName(v){pilotName=v}})`);
const GV=((document.querySelector('#titleVer [data-noi18n]')||{}).textContent||'').match(/\d+\.\d+/)?.[0]||'?';   // (versione del gioco: le piste devono essere identiche)
const VERSIONE=3,PASSO=1/40,N=26;
const D=window.__DUELLO={on:false,stato:'fermo',amico:null,T0:null,esito:{},hp:100,hpLui:100,regole:{contatto:true},stat:{inviati:0,ricevuti:0,err:0,errMax:0,eta:0}};

// ---- orologio comune: quello di chi ospita (off = differenza, stimata col giro di andata e ritorno più breve) ----
let off=0,rttMin=1e9;const ora=()=>performance.now()+off;
D.ora=ora;

// ---- collegamento ----
let pc=null,veloce=null,sicuro=null,ospita=false;
const manda=o=>{if(sicuro&&sicuro.readyState==='open') sicuro.send(JSON.stringify(o));};
const iceFatto=p=>new Promise(r=>{if(p.iceGatheringState==='complete') return r();const f=()=>{if(p.iceGatheringState==='complete'){p.removeEventListener('icegatheringstatechange',f);r();}};
  p.addEventListener('icegatheringstatechange',f);setTimeout(r,3000);});
// segnale = {manda(o), ricevi(f), chiudi()}; opz = {ospita, pista, regole, ice:[server], ogni: ms fra una bussata e l'altra, subito: parte da sola, errore(testo)}
D.collega=async(segnale,opz)=>{
  ospita=!!opz.ospita;D.ospita=ospita;if(opz.regole) Object.assign(D.regole,opz.regole);D.opz=opz;if(opz.pista) D.pista=opz.pista;D.stato='cerca';
  let fatto=false,tempo=0;const err=t=>{fatto=false;clearTimeout(tempo);if(pc) try{pc.close();}catch(e){}if(!D.on&&opz.errore) opz.errore(t);};
  const nuovo=()=>{if(pc) try{pc.close();}catch(e){}
    const p=pc=new RTCPeerConnection({iceServers:opz.ice||[]});D.pc=pc;
    veloce=pc.createDataChannel('auto',{negotiated:true,id:1,ordered:false,maxRetransmits:0});veloce.binaryType='arraybuffer';
    sicuro=pc.createDataChannel('voce',{negotiated:true,id:2});
    veloce.onmessage=e=>{if(e.data.byteLength===N*4) posa(new Float32Array(e.data));};sicuro.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(x){return;}if(m&&typeof m==='object') messaggio(m);};
    sicuro.onopen=()=>{clearTimeout(tempo);aperto();};sicuro.onclose=()=>{if(p===pc) chiudi('L\'amico si è scollegato');};
    pc.onconnectionstatechange=()=>{if(p!==pc||p.connectionState!=='failed') return;if(D.on) chiudi('Collegamento perso');else err(RETI);};
    clearTimeout(tempo);tempo=setTimeout(()=>{if(!D.on) err(RETI);},25000);};
  // (chi entra propone il collegamento e ripete finché non ha risposta; chi ospita risponde al primo che arriva, agli altri dice che è pieno)
  if(ospita) segnale.ricevi(async m=>{try{if(m.k!=='offerta') return;if(fatto) return m.n===D.ospite?0:segnale.manda({k:'risposta',n:m.n,pieno:1});
    fatto=true;D.ospite=m.n;nuovo();await pc.setRemoteDescription({type:'offer',sdp:String(m.sdp)});await pc.setLocalDescription(await pc.createAnswer());await iceFatto(pc);segnale.manda({k:'risposta',n:m.n,sdp:pc.localDescription.sdp});}catch(e){err(RETI);}});
  else{const n=Math.random().toString(36).slice(2);nuovo();const p=pc;
    segnale.ricevi(async m=>{try{if(m.k!=='risposta'||m.n!==n||fatto) return;if(m.pieno) return err('Questa partita è già al completo');fatto=true;await p.setRemoteDescription({type:'answer',sdp:String(m.sdp)});}catch(e){err(RETI);}});
    await p.setLocalDescription(await p.createOffer());await iceFatto(p);const bussa=()=>{if(!fatto&&!segnale.finito&&p===pc){segnale.manda({k:'offerta',n,sdp:p.localDescription.sdp});setTimeout(bussa,opz.ogni||600);}};bussa();}
};
const RETI='Le due reti non riescono a collegarsi direttamente';
function aperto(){
  D.on=true;D.stato='collegati';D.amico=null;
  manda({k:'info',v:VERSIONE,gv:GV,nome:G.pilotName||'Pilota',auto:G.curCarId,colore:G.carVar[G.curCarId],lite:G.LITE});
}
// accordo degli orologi (chi entra chiede l'ora a chi ospita): a pista caricata, prima di dirsi pronti — durante il caricamento il PC è
// occupato e le risposte arrivano in ritardo, il VIA finiva sfasato anche di 0,4 s. Vale lo scambio più rapido fra tanti
const pausa=ms=>new Promise(r=>setTimeout(r,ms));
async function accorda(){rttMin=1e9;let buoni=0;for(let i=0;i<60&&D.on&&buoni<12;i++){const prima=rttMin;manda({k:'ping',a:performance.now()});await pausa(60);if(i>3&&rttMin<1e8&&prima-rttMin<1) buoni++;}await pausa(120);}
function chiudi(perche){if(!D.on) return;if(motivo){perche=motivo;motivo='';}D.on=false;D.stato='chiuso';D.amico=null;avviso(perche,6000);if(D.servizio) D.servizio.chiudi();if(aperta) pagina('scelta',perche);if(R) R.g.visible=false;tag.style.display='none';pan.style.display='none';barra.style.display='none';try{pc.close();}catch(e){}}
D.lascia=()=>{manda({k:'lascia'});setTimeout(()=>chiudi(''),100);};

const PISTE=G.COURSE_ORDER.slice(),testo=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f\u007f<>&"]/g,'').trim().slice(0,n),macchina=m=>({auto:G.CARS.some(c=>c.id===m.auto)?m.auto:'hatch',colore:Math.max(0,Math.min(9,m.colore|0))});
const versioni=v=>'Versioni diverse del gioco: tu '+GV+', l\'amico '+testo(v,8)+'. Aggiornate tutti e due';
let motivo='';
function rifiuta(t){motivo=t;manda({k:'rifiuto',gv:GV});setTimeout(()=>chiudi(t),400);}
// ---- messaggi ----
function messaggio(m){
  // (arriva da un altro computer: si prende solo ciò che ci si aspetta, coi valori dentro i limiti)
  if(m.k==='ping') manda({k:'pong',a:m.a,b:performance.now()});
  else if(m.k==='pong'&&Number.isFinite(m.a)&&Number.isFinite(m.b)){const n=performance.now(),rtt=n-m.a;if(rtt<rttMin){rttMin=rtt;off=m.b-(m.a+rtt/2);D.stat.rtt=+rtt.toFixed(1);}}
  else if(m.k==='info'){
    if(m.v!==VERSIONE||m.gv!==GV) return rifiuta(versioni(m.gv));
    if(!!m.lite!==!!G.LITE) return rifiuta(G.LITE?'Questa partita è per PC':'L\'amico gioca dal cellulare: qui si corre solo fra PC');
    D.amico={nome:testo(m.nome,16)||'Amico',...macchina(m)};stanza();if(ospita&&D.opz.subito) setTimeout(()=>D.gara(D.pista),300);}
  else if(m.k==='auto'){if(D.amico){Object.assign(D.amico,macchina(m));stanza();}}
  else if(m.k==='gara'){if(!PISTE.includes(m.c)) return;if(!ospita&&m.r) D.regole={contatto:m.r.contatto!==false};parti(m.c);}
  else if(m.k==='urto'){if(['t','j','nx','ny','a','b'].every(k=>Number.isFinite(m[k]))&&Math.abs(Math.hypot(m.nx,m.ny)-1)<.01&&Math.abs(m.a)<20&&Math.abs(m.b)<20&&m.j>0) urtoRicevuto(m);}
  else if(m.k==='pronto'){D.prontoLui=true;via();}
  else if(m.k==='via'){if(Number.isFinite(m.t)&&!ospita&&Math.abs(m.t-ora())<60000) D.T0=m.t;}
  else if(m.k==='arrivo'){if(!(m.t>0)) return;D.esito.lui=+m.t;D.esito.penLui=Math.round(+m.p)||0;risultato();}
  else if(m.k==='rifiuto') chiudi(m.gv!==GV?versioni(m.gv):'Non si può correre insieme: la sfida è solo fra PC');
  else if(m.k==='lascia') chiudi((D.amico?D.amico.nome:'L\'amico')+(D.stato==='gara'||D.stato==='attesa'||D.stato==='carica'?' ha lasciato la gara':' è uscito'));
}
// una gara (anche la rivincita): la chiede uno dei due, la caricano entrambi
D.gara=c=>{manda({k:'gara',c,r:ospita?D.regole:undefined});parti(c);};
let mia=false,giri=0;
function parti(c){
  if(aperta) nascondi();if(D.servizio) D.servizio.chiudi();
  D.T0=null;D.prontoIo=D.prontoLui=false;D.esito={};D.stato='carica';storia.length=0;luiStoria.length=0;ultimo=null;D.stat.err=D.stat.errMax=0;esitoEl.style.display='none';azzera();
  D.corsa=true;mia=true;try{E('OPT_FLY=false;TA_ALIENS=false');G.startTimeAttack(c);}finally{mia=false;}
}
const via=()=>{if(ospita&&D.prontoIo&&D.prontoLui&&D.T0===null){D.T0=ora()+G.COUNT_TOTAL*1000+500;manda({k:'via',t:D.T0});}};

// ---- agganci dentro il gioco ----
window.__DU={
  inizio(){   // (a pista caricata, prima del conto alla rovescia: le due auto affiancate sulla linea)
    if(!D.on||D.stato!=='carica') return;
    const w=G.wps[G.START_I],l=Math.min(14,w.half*.4)*(ospita?-1:1),c=G.car;c.x=w.x-Math.sin(w.heading)*l;c.y=w.y+Math.cos(w.heading)*l;E('VB.init=false;FIS3.auto=null');
    amicoAuto();D.stato='attesa';D.prontoIo=true;const giro=++giri;if(ospita){manda({k:'pronto'});via();}else accorda().then(()=>{if(D.on&&giro===giri) manda({k:'pronto'});});},
  conto(dt){   // (il conto alla rovescia segue l'orologio comune: il VIA arriva nello stesso istante; finché l'amico carica, si aspetta)
    if(!D.on) return dt;
    if(D.T0===null) return 0;
    D.stato='gara';return G.countdownT-Math.min(G.COUNT_TOTAL,(D.T0-ora())/1000);},
  pausa(sempre){return D.on&&G.running&&D.stato!=='fermo';}
};
E(`beginCountdown=(function(o){return function(){o();__DU.inizio();};})(beginCountdown)`);
E(`updateCountdown=(function(o){return function(dt){return o(__DU.conto(dt));};})(updateCountdown)`);
// (con un amico la gara non si ferma: il menu si apre ma si continua; perdere il primo piano non apre niente)
E(`openPause=(function(o){return function(s){if(!__DU.pausa()) return o(s);if(s===true){keys={};return;}if(!pauseOpen()){o(s);paused=false;}};})(openPause)`);
E(`readInput=(function(o){return function(){o();if(__DU.pausa()&&pauseOpen()){ctl.steer=ctl.thr=ctl.brk=0;ctl.hb=false;}};})(readInput)`);
// («Riprova» e cambio pista valgono per tutti e due: è la rivincita)
E(`startTimeAttack=(function(o){return function(c){if(window.__DUELLO.on&&!window.__DUELLO.mia()) return window.__DUELLO.gara(c);return o(c);};})(startTimeAttack)`);
D.mia=()=>mia;
E(`fisica3=(function(o){return function(dt,a,b,c,d,e){o(dt,a,b,c,d,e);if(window.__DUELLO.on) __DU.contatto(dt);};})(fisica3)`);
E(`sfxImpact=(function(o){return function(s,k){if(window.__DUELLO.on) __DU.urtoMondo(s,k);return o.apply(this,arguments);};})(sfxImpact)`);
// (auto distrutta dai colpi: niente secondi in più, il tempo perso basta; le altre penalità restano e contano nel risultato)
E(`addPenalty=(function(o){return function(s,m){if(window.__DUELLO.on&&__DU.morto()) return;return o(s,m);};})(addPenalty)`);
E(`recoverCar=(function(o){return function(){o();if(window.__DUELLO.on) __DU.rimessa();};})(recoverCar)`);
// (dopo il traguardo ognuno accosta dalla sua parte: mai le due auto nello stesso punto)
E(`finishAutopilot=(function(o){return function(){if(!window.__DUELLO.on) return o();const l=__DU.corsia(),h=wps[lastIdx].heading,x=car.x,y=car.y;car.x+=Math.sin(h)*l;car.y-=Math.cos(h)*l;try{return o();}finally{car.x=x;car.y=y;}};})(finishAutopilot)`);
E(`updateScene=(function(o){return function(){try{window.__DUELLO.prima(camDt);}catch(e){console.error('duello',e);}o();try{window.__DUELLO.dopo();}catch(e){console.error('duello',e);}};})(updateScene)`);

// ---- l'auto dell'amico: una seconda copia del modello, con materiali suoi (sporco, stop e fanalini non seguono i miei) ----
let R=null;
function amicoAuto(){
  const a=D.amico;if(!a) return;const k=a.auto+'|'+a.colore;if(R&&R.k===k){R.g.visible=true;return;}
  if(R){G.scene.remove(R.g);R.m.root.traverse(o=>{if(o.geometry&&!G.sharedRes.has(o.geometry)) o.geometry.dispose();});for(const m of R.env){const i=G.carEnvMats.indexOf(m);if(i>=0) G.carEnvMats.splice(i,1);}R=null;}
  const def=G.CARS.find(c=>c.id===a.auto)||G.CARS[0],id=def.id,mioMd=G.carModels[id],mioCol=G.carVar[id],nEnv=G.carEnvMats.length;
  G.carVar[id]=a.colore|0;let md;try{md=G.buildCarModel(def);}finally{G.carVar[id]=mioCol;G.carModels[id]=mioMd;}
  const conCielo=new Set(G.carEnvMats);G.carEnvMats.length=nEnv;   // (i materiali appena nati restano solo come stampo: in scena vanno le copie qui sotto)
  const g=new T.Group(),u={};for(const n in G.GRIME.u) u[n]={value:G.GRIME.u[n].value&&G.GRIME.u[n].value.clone?G.GRIME.u[n].value.clone():G.GRIME.u[n].value};
  const cop=new Map(),env=[],luci={head:[],tail:[],rev:[]};
  const copia=m=>{if(!m||!m.isMeshStandardMaterial) return m;let c=cop.get(m);if(c) return c;c=m.clone();const b=m.onBeforeCompile,p=m.customProgramCacheKey;
    c.onBeforeCompile=function(sh,r){const s=G.GRIME.u;G.GRIME.u=u;try{b.call(m,sh,r);}finally{G.GRIME.u=s;}};c.customProgramCacheKey=()=>p.call(m);
    c.userData=Object.assign({},m.userData);if('envMap' in c&&(m.envMap||conCielo.has(m))){if(G.carEnvRT){const q=G.carEnvMats[0];c.envMap=q&&q.envMap||G.carEnvRT.texture;}c.envMapIntensity=Math.max(m.userData.envMin||0,(G.curLight.night?.35:1)*(m.userData.paint?1.25:1));G.carEnvMats.push(c);env.push(c);}
    if(G.HEAD_MATS.includes(m)) luci.head.push([c,m]);else if(G.TAIL_MATS.includes(m)) luci.tail.push(c);else if(m===G.LAMP.rev) luci.rev.push(c);
    cop.set(m,c);return c;};
  md.root.traverse(o=>{if(o.isMesh) o.material=Array.isArray(o.material)?o.material.map(copia):copia(o.material);});
  md.root.visible=true;g.add(md.root);   // (esce da carGroup)
  const h=G.HEAD_POS[id]||G.HEAD_POS.hatch,t=G.TAIL_POS[id]||G.TAIL_POS.hatch,fasci=[],aloni=[];
  for(const s of [-1,1]){const m=new T.Mesh(G.beamGeo,G.beamMat);m.rotation.x=.06;m.renderOrder=3;m.frustumCulled=false;m.position.set(s*h.x,h.y+G.MODEL_Y,h.z+.03);g.add(m);fasci.push(m);
    for(const [kind,p,z,col] of [['head',h,.06,0xfff0d0],['tail',t,-.06,0xff2a1a]]){const sp=new T.Sprite(new T.SpriteMaterial({map:G.FX_TEX.glow,color:col,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false}));
      sp.renderOrder=4;sp.position.set(s*p.x,p.y+G.MODEL_Y,p.z+z);g.add(sp);aloni.push({sp,kind});}}
  g.visible=false;G.scene.add(g);R={k,id,g,m:md,u,env,luci,fasci,aloni,ruote:md.wheels.map(()=>0),brk:0,ang:0,vel:0};D.R=R;
}

// ---- invio della mia posa ----
const pP=new T.Vector3(),vP=new T.Vector3(),buf=new Float32Array(N);let acc=0,seq=0,primaP=false;
function invia(dt){
  const g=G.carGroup;if(dt>0&&primaP){vP.subVectors(g.position,pP).divideScalar(dt);if(vP.length()>80) vP.set(0,0,0);}pP.copy(g.position);primaP=true;
  if(G.FIS3.auto&&!G.flying()){const v=G.FIS3.auto.vel;vP.set(v.x,v.y,v.z).divideScalar(G.M_PER_W);}   // (la velocità vera della fisica: niente scatti quando l'auto viene spostata)
  acc+=dt;if(acc<PASSO||!veloce||veloce.readyState!=='open'||D.T0===null) return;acc=Math.min(acc-PASSO,PASSO);
  if(veloce.bufferedAmount>4000) return;   // (rete intasata: meglio saltarne uno che accumulare ritardo)
  const m=G.carModels[G.curCarId],b=buf,c=G.car;b[0]=1;b[1]=++seq;b[2]=(ora()-D.T0)/1000;g.position.toArray(b,3);g.quaternion.toArray(b,6);vP.toArray(b,10);
  b[13]=G.steerAng;b[14]=c.speed;b[15]=(G.ctl.brk>.1?1:0)+(G.inRetro()?2:0)+(G.carAirY>.001?4:0)+(G.offTrack?8:0)+(ora()<immuneFino?16:0)+(G.ENGINE_FAIL.on?32:0);for(let i=0;i<4;i++) b[16+i]=m.wheels[i]?m.wheels[i].susX||0:0;
  b[20]=metri();b[21]=G.slipAmt;b[22]=G.stageDone?1:0;b[23]=G.GRIME.u.uDirt.value;b[24]=D.hp;b[25]=0;veloce.send(b);D.stat.inviati++;
}
// metri di strada fatti (punto del percorso + avanzamento verso il prossimo)
function metri(){const i=G.lastIdx,w=G.wps[i];if(!w) return 0;return w.dist*G.S3+((G.car.x-w.x)*Math.cos(w.heading)+(G.car.y-w.y)*Math.sin(w.heading))*G.S3;}

// ---- posa dell'amico ----
let ultimo=null;const err=new T.Vector3(),P=new T.Vector3(),Q=new T.Quaternion(),Q0=new T.Quaternion(),tmp=new T.Vector3();
// (dove sarà l'amico al tempo t; spinte = urti che gli ho appena dato e che nella sua posa non ci sono ancora)
let spinte=[];
const nonAncora=(q,s)=>s.t<q.t+D.stat.eta/1000+.03;
const previsto=(s,t,o)=>{o.copy(s.p).addScaledVector(s.v,Math.max(0,Math.min(.3,t-s.t)));for(const q of spinte) if(t>q.t&&nonAncora(q,s)){const d=Math.min(.4,t-q.t);o.x+=q.x*d;o.z+=q.z*d;}return o;};
function posa(b){
  if(b.length!==N||b[0]!==1||!b.every(Number.isFinite)||Math.abs(b[3])+Math.abs(b[4])+Math.abs(b[5])>1e5||Math.hypot(b[10],b[11],b[12])>200||D.T0===null||ultimo&&b[1]<=ultimo.n&&ultimo.n-b[1]<1000) return;   // (arrivati in disordine: vale il più nuovo)
  const t=(ora()-D.T0)/1000,s={n:b[1],t:b[2],p:new T.Vector3(b[3],b[4],b[5]),q:new T.Quaternion(b[6],b[7],b[8],b[9]),v:new T.Vector3(b[10],b[11],b[12]),steer:b[13],speed:b[14],fl:b[15],sus:[b[16],b[17],b[18],b[19]],m:b[20],slip:b[21],fine:b[22],sporco:b[23],hp:Math.max(0,Math.min(100,b[24])),pq:ultimo?ultimo.q:null,dt:ultimo?b[2]-ultimo.t:0};
  if(ultimo){previsto(ultimo,t,P).add(err);previsto(s,t,tmp);const d=P.distanceTo(tmp);if(d>5) err.set(0,0,0);else{err.subVectors(P,tmp);}D.stat.err+=(d-D.stat.err)*.05;if(t>2) D.stat.errMax=Math.max(D.stat.errMax,d);}
  if(ultimo&&s.fl&32&&!(ultimo.fl&32)) scoppioAmico();D.hpLui=s.hp;spinte=spinte.filter(q=>nonAncora(q,s)&&t-q.t<1);
  s.nuovo=!ultimo;ultimo=s;D.ultimo=s;D.stat.ricevuti++;D.stat.eta+=((t-s.t)*1000-D.stat.eta)*.1;
  if(!luiStoria.length||s.m-luiStoria[luiStoria.length-1][0]>2) luiStoria.push([s.m,s.t]);
}
const _w=new T.Vector3();
D.prima=dt=>{
  if(D.corsa&&G.titleOpen()&&D.stato!=='carica') D.corsa=false;
  if(!D.on) return;
  if(G.titleOpen()&&(D.stato==='gara'||D.stato==='attesa')){D.lascia();return;}
  if(D.stato!=='gara'&&D.stato!=='attesa') return;
  invia(dt);
  if(D.T0!==null&&!D.esito.io&&G.countdownT<=0){const m=metri();if(!storia.length||m-storia[storia.length-1][0]>2) storia.push([m,(ora()-D.T0)/1000]);
    if(G.stageDone){D.esito.pen=G.penTotal;D.esito.io=(ora()-D.T0)/1000+G.penTotal;manda({k:'arrivo',t:D.esito.io,p:G.penTotal});risultato();}}
  salute(dt);
  if(!R) return;
  const s=ultimo;if(!s){   // (l'amico sta ancora caricando: la sua auto è già al suo posto sulla griglia)
    const w=G.wps[G.START_I],l=Math.min(14,w.half*.4)*(ospita?1:-1);R.g.position.set((w.x-Math.sin(w.heading)*l)*G.S3,G.carGroup.position.y,(w.y+Math.cos(w.heading)*l)*G.S3);R.g.quaternion.copy(G.carGroup.quaternion);R.g.visible=true;luci(0);return;}
  const t=(ora()-D.T0)/1000;err.multiplyScalar(Math.exp(-dt*9));previsto(s,t,P).add(err);
  Q.copy(s.q);if(s.pq&&s.dt>.005&&s.dt<.2){const k=Math.max(0,Math.min(.15,t-s.t))/s.dt;Q0.copy(s.pq).slerp(s.q,1+k);if(isFinite(Q0.w)) Q.copy(Q0).normalize();}
  R.g.visible=true;R.g.position.copy(P);if(s.nuovo){R.g.quaternion.copy(Q);s.nuovo=false;}else R.g.quaternion.slerp(Q,1-Math.exp(-dt*22));
  // mai una dentro l'altra, nemmeno con la rete lenta: se a vista si toccano ancora, la sua si disegna appena più in là (in gara ci pensano gli urti)
  // (appena rimessa in strada, o senza contatto, ci si passa attraverso: la sua lampeggia o sparisce finché è sopra la mia)
  {const f=tocca(mioRett(),scat(R.id,R.g)),libero=!D.regole.contatto||s.fl&16||ora()<immuneFino;
   if(f&&Math.abs(R.g.position.y-G.carGroup.position.y)<1.1){if(libero) R.g.visible=false;else{R.g.position.x-=f.nx*f.pen*G.S3;R.g.position.z-=f.ny*f.pen*G.S3;}}
   else if(s.fl&16) R.g.visible=Math.floor(performance.now()/90)%2===0;
   // (durante la mia festa all'arrivo il pubblico circonda la mia auto: la sua, ferma lì accanto, non si disegna)
   if(G.partyOn&&G.stageDone&&R.g.position.distanceTo(G.carGroup.position)<14) R.g.visible=false;}
  // ruote, sospensioni, sterzo, antenne
  const m=R.m,k=Math.min(1,dt*8),vel=s.speed*G.S3,acc=(s.speed-R.vel)/Math.max(dt,.001);R.vel+=(s.speed-R.vel)*Math.min(1,dt*10);R.ang+=(Math.max(-.55,Math.min(.55,-s.steer))-R.ang)*k;
  m.wheels.forEach((w,i)=>{w.spin.rotation.x+=vel*dt/w.r;if(w.front) w.pivot.rotation.y=R.ang;const y=w.r+Math.max(-G.SUS.down,Math.min(G.SUS.up+.03,s.sus[i]));w.pivot.position.y+=(y-w.pivot.position.y)*.5;});
  if(m.susp) G.updateSusp(m);G.animWhips(m,dt,Math.max(-400,Math.min(400,acc*.1)),0);G.animFlaps(m,dt,0,0);
  R.u.uDirt.value=s.sporco;R.u.uDirtCol.value.copy(G.GRIME.u.uDirtCol.value);R.g.updateMatrixWorld(true);R.u.uCarInv.value.copy(m.root.matrixWorld).invert();
  luci(s.fl);polvere(dt,s,vel);if(R.g.visible) fumo(dt,s);
};
// fari, stop e retromarcia dell'amico
function luci(fl){
  const L=G.curLight,notte=L&&L.headlights?(L.night?1:.65):0,on=Math.max(notte,G.tunnelT);R.brk+=((fl&1)-R.brk)*.4;
  for(const [c,m] of R.luci.head) c.emissiveIntensity=m.emissiveIntensity;for(const c of R.luci.tail) c.emissiveIntensity=((on>.3?1.7:1.15)+R.brk*3.2)*(c.userData.tailK||1);for(const c of R.luci.rev) c.emissiveIntensity=fl&2?3:0;
  _w.set(0,0,1).applyQuaternion(R.g.quaternion);tmp.copy(G.camera.position).sub(R.g.position).normalize();const f=_w.dot(tmp);
  for(const f2 of R.fasci) f2.visible=on>.05;
  for(const a of R.aloni){const k=Math.max(0,a.kind==='head'?f:-f),o=a.kind==='head'?Math.max(on*.9,.2)*k:(Math.max(on*.55,.16)+R.brk*.6)*(.35+.65*k),z=a.kind==='head'?(.35+.2*on)+(.4+.55*on)*k:.5+.35*R.brk;
    a.sp.material.opacity=Math.min(1,o);a.sp.scale.set(z,z,1);a.sp.visible=o>.01;}
}
// polvere (o schizzi) delle ruote dell'amico
function polvere(dt,s,vel){
  const sp=Math.abs(s.speed);if(s.fl&4||sp<12||R.g.position.distanceToSquared(G.camera.position)>160*160) return;
  const fk=G.weather.rain>.3?(G.surface.fx==='asphalt'||G.surface.fx==='wet'?'wet':'mud'):s.fl&8?'grass':G.surface.fx,fx=G.TYRE_FX[fk]||G.TYRE_FX.dirt,vs=Math.min(1,sp/120),col=G.tyreDustColor(fk,!!(s.fl&8));
  R.m.wheels.forEach((w,i)=>{if(w.front) return;R.ruote[i]+=(fx.rate*vs+fx.slip*Math.min(1,s.slip))*dt;while(R.ruote[i]>=1){R.ruote[i]-=1;w.pivot.getWorldPosition(_w);
    G.emitParticle(_w.x+(Math.random()-.5)*.15,_w.y-w.r+.06,_w.z+(Math.random()-.5)*.15,s.v.x*.2+(Math.random()-.5)*.7,fx.kick*(.5+Math.random()*.7)*(.65+.9*vs),s.v.z*.2+(Math.random()-.5)*.7,fx,col,.85+.65*vs,.7+.8*vs);}});
}

// ---- contatto fra le due auto ----
// Ognuno fa l'urto vero sulla sua auto (impulso nel punto di contatto, con le due masse) e lo racconta all'altro, che lo aggiunge
// solo per la parte che non ha già sentito da sé: con la rete lenta può accorgersene uno solo, ma il colpo lo prendono tutti e due.
const V3=new T.Vector3(),ORD=1.2;let immuneFino=0,sentiti=[],ep={dv:0,tolto:0,t:-9},ultSuono=-9;
// rettangolo in pianta di un'auto (unità pista); a = direzione del muso
function scat(id,o){const d=G.CAR_DIM[id]||G.CAR_DIM.hatch;V3.set(0,0,1).applyQuaternion(o.quaternion);const l=Math.hypot(V3.x,V3.z)||1;return {x:o.position.x/G.S3,y:o.position.z/G.S3,c:V3.x/l,s:V3.z/l,L:d[0],W:d[1]};}
// (la mia: posizione della fisica, quella con cui si disegna questo fotogramma)
const mioRett=()=>{const c=G.car,d=G.CAR_DIM[G.curCarId]||G.CAR_DIM.hatch;return {x:c.x,y:c.y,c:Math.cos(c.angle),s:Math.sin(c.angle),L:d[0],W:d[1]};};
const angoli=b=>[[1,1],[1,-1],[-1,-1],[-1,1]].map(([u,v])=>[b.x+b.c*u*b.L-b.s*v*b.W,b.y+b.s*u*b.L+b.c*v*b.W]);
const dentro=(b,p,m)=>{const dx=p[0]-b.x,dy=p[1]-b.y;return Math.abs(dx*b.c+dy*b.s)<=b.L+m&&Math.abs(-dx*b.s+dy*b.c)<=b.W+m;};
// si toccano? direzione (da lui a me), quanto entrano e punto di contatto (assi di separazione dei due rettangoli)
function tocca(A,B){
  const dx=A.x-B.x,dy=A.y-B.y;if(dx*dx+dy*dy>900) return null;let pen=1e9,nx=0,ny=0;
  for(const [ax,ay] of [[A.c,A.s],[-A.s,A.c],[B.c,B.s],[-B.s,B.c]]){const ra=A.L*Math.abs(A.c*ax+A.s*ay)+A.W*Math.abs(-A.s*ax+A.c*ay),rb=B.L*Math.abs(B.c*ax+B.s*ay)+B.W*Math.abs(-B.s*ax+B.c*ay),d=dx*ax+dy*ay,o=ra+rb-Math.abs(d);
    if(o<=0) return null;if(o<pen){pen=o;const k=d<0?-1:1;nx=ax*k;ny=ay*k;}}
  let px=0,py=0,n=0;for(const p of angoli(A)) if(dentro(B,p,.05)){px+=p[0];py+=p[1];n++;}for(const p of angoli(B)) if(dentro(A,p,.05)){px+=p[0];py+=p[1];n++;}
  if(!n){px=(A.x+B.x)/2;py=(A.y+B.y)/2;n=1;}return {nx,ny,pen,px:px/n,py:py/n};
}
// (per le prove: di quanto le due auto si compenetrano a vista, in unità pista; registro degli urti)
D.entra=()=>{const f=R&&tocca(scat(G.curCarId,G.carGroup),scat(R.id,R.g));return f?f.pen:0;};D.log=[];
const vivo=()=>D.on&&D.stato==='gara'&&D.T0!==null&&G.countdownT<=0;
const impulso=(nx,ny,j,px,py)=>{const A=G.FIS3.auto,k=G.S3*G.M_PER_W;A._applyImpulse(nx*j,0,ny*j,px*k-A.com.x,0,py*k-A.com.z);G.leggi3v();};
__DU.contatto=dt=>{
  const s=ultimo,A=G.FIS3.auto;if(!D.regole.contatto||!vivo()||!R||!s||!A||G.flying()||D.esito.io) return;
  const now=ora(),t=(now-D.T0)/1000;if(t-s.t>.6||now<immuneFino||s.fl&16) return;
  previsto(s,t,P).add(err);if(Math.abs(P.y-G.carGroup.position.y)>1) return;   // (una sopra l'altra in un salto: niente)
  const B=scat(R.id,R.g);B.x=P.x/G.S3;B.y=P.z/G.S3;const car=G.car,f=tocca(mioRett(),B);if(!f) return;
  const {nx,ny}=f,spo=Math.min(f.pen*.5,1.5);car.x+=nx*spo;car.y+=ny*spo;   // (metà per uno)
  const k=G.S3*G.M_PER_W,M=G.M_PER_W,v=A.vel,om=A.angVel,rx=f.px*k-A.com.x,rz=f.py*k-A.com.z;
  let ux=s.v.x,uz=s.v.z;for(const q of spinte) if(nonAncora(q,s)){ux+=q.x;uz+=q.z;}ux*=M;uz*=M;
  let vx=v.x+om.y*rz-ux,vz=v.z-om.y*rx-uz;const vn=-(vx*nx+vz*ny);if(vn<=0) return;
  const mB=G.CAR_MASS[R.id]||1230,dB=G.CAR_DIM[R.id]||G.CAR_DIM.hatch,IB=mB*((2*dB[0]*k)**2+(2*dB[1]*k)**2)/12,bx=(f.px-B.x)*k,bz=(f.py-B.y)*k,cr=bx*ny-bz*nx,iB=1/mB+cr*cr/IB;
  const j=(1+(vn>2?.22:0))*vn/(A._effMass(nx,0,ny,rx,0,rz)+iB);A._applyImpulse(nx*j,0,ny*j,rx,0,rz);
  vx=v.x+om.y*rz-ux;vz=v.z-om.y*rx-uz;{const q=vx*nx+vz*ny,tx=vx-nx*q,tz=vz-ny*q,l=Math.hypot(tx,tz);if(l>.01){const jt=Math.min(.3*j,l/(A._effMass(tx/l,0,tz/l,rx,0,rz)+iB));A._applyImpulse(-tx/l*jt,0,-tz/l*jt,rx,0,rz);}}   // (fiancate che strisciano)
  G.leggi3v();
  spinte.push({t,x:-nx*j/mB/M,z:-ny*j/mB/M});if(spinte.length>40) spinte.shift();sentiti.push({t,j});
  if(vn>ORD) manda({k:'urto',t,j,nx:-nx,ny:-ny,a:(f.px-B.x)*B.c+(f.py-B.y)*B.s,b:-(f.px-B.x)*B.s+(f.py-B.y)*B.c});
  colpo(j/A.s.mass,f,vn);
};
// l'altro ha sentito l'urto: se io non me ne sono accorto (o l'ho preso più piano), la parte che manca
function urtoRicevuto(m){
  const A=G.FIS3.auto;if(!vivo()||!A||G.flying()||D.esito.io) return;const t=(ora()-D.T0)/1000;sentiti=sentiti.filter(q=>t-q.t<.45);
  let gia=0;for(const q of sentiti) gia+=q.j;const j=Math.min(m.j,A.s.mass*25)-Math.max(0,gia);for(const q of sentiti) q.j=Math.max(0,q.j-m.j);if(!(j>A.s.mass*.15)) return;
  const car=G.car,c=Math.cos(car.angle),n=Math.sin(car.angle),px=car.x+c*m.a-n*m.b,py=car.y+n*m.a+c*m.b;impulso(m.nx,m.ny,j,px,py);sentiti.push({t,j:0});colpo(j/A.s.mass,{px,py,nx:m.nx,ny:m.ny},j/A.s.mass*1.6);D.stat.urtiRicevuti=(D.stat.urtiRicevuti||0)+1;
}
// effetti e danno: conta quanto cambia di colpo la velocità della MIA auto (dv, m/s): chi pesa di più ne risente meno
function colpo(dv,f,vn){
  const t=(ora()-D.T0)/1000;if(vn>1){if(t-ep.t>.4){ep={dv:0,tolto:0,t};D.stat.urti=(D.stat.urti||0)+1;}ep.dv+=dv;}   // (appoggiarsi e spingere non toglie niente)
  const n=Math.max(0,(ep.dv-1.2)*2.6)-ep.tolto;if(n>0){ep.tolto+=n;danno(n);}
  if(vn<.8) return;D.log.push([+t.toFixed(2),+vn.toFixed(1),+dv.toFixed(1)]);if(D.log.length>30) D.log.shift();const s=Math.min(1,vn/14);if(t-ultSuono>.18){ultSuono=t;suona=true;try{G.sfxBase(.15+.85*s,'metal');}finally{suona=false;}G.rumble(.25+.7*s,.6,150+200*s);}
  G.camShake=Math.max(G.camShake,Math.min(.55,vn/18));const y=G.carGroup.position.y+.05;
  for(let i=0;i<4+26*s;i++){const a=Math.random()*6.28,q=.6+Math.random()*3;G.emitParticle(f.px*G.S3,y+Math.random()*.25,f.py*G.S3,Math.cos(a)*q,G.SPARK_FX.kick*(.2+Math.random()*.6),Math.sin(a)*q,G.SPARK_FX,[255,214,130],1,1,1,false);}
  if(s>.45) for(let i=0;i<8*s;i++){const a=Math.random()*6.28;G.emitParticle(f.px*G.S3,y+.2,f.py*G.S3,Math.cos(a)*2,G.CHUNK_FX.kick*(.3+Math.random()*.5),Math.sin(a)*2,G.CHUNK_FX,[60,62,68],.6,1,0,false);}
}
// ---- salute ----
let suona=false,morta=false,cp=0,fumoA=0,fumoB=0;
function azzera(){D.hp=D.hpLui=100;morta=false;cp=0;immuneFino=0;spinte=[];sentiti=[];ep={dv:0,tolto:0,t:-9};D.stat.urti=D.stat.urtiRicevuti=0;barra.style.display=D.regole.contatto?'block':'none';barre();}
function danno(n){if(!vivo()||morta||D.esito.io||!D.regole.contatto||ora()<immuneFino) return;D.hp=Math.max(0,D.hp-n);barre();
  if(D.hp<=0){morta=true;G.startEngineFail('💥 Auto distrutta!','');}}
// (muri, alberi, guard-rail: gli stessi urti delle run con gli alieni, un po' più pesanti; cespugli e transenne leggere no)
__DU.urtoMondo=(s,k)=>{if(suona||k==='soft'||k==='light'||G.ENGINE_FAIL.on) return;danno(Math.max(0,s-.25)*20);};
let rinata=-1e9;__DU.morto=()=>morta||performance.now()-rinata<200;   // (la penalità del motore esploso arriva subito dopo la rimessa in strada)
__DU.rimessa=()=>{immuneFino=ora()+2500;spinte=[];if(morta){morta=false;rinata=performance.now();D.hp=50;barre();G.fsMsg('🔧 Si riparte con metà salute',1800);}};
__DU.corsia=()=>Math.min(22,G.wps[G.lastIdx].half*.5)*(ospita?-1:1);
function salute(dt){
  if(!vivo()||!D.regole.contatto) return;
  if(D.hp<50&&!G.ENGINE_FAIL.on&&!G.paused) fumoA=fiamma(dt,fumoA,D.hp,G.engineBay());
  const L=G.cpIdx||[];while(cp<L.length&&G.lastIdx>=L[cp]){cp++;if(D.hp<100&&!morta&&!D.esito.io){D.hp=Math.min(100,D.hp+15);G.fsMsg('🔧 Riparazione +15',1400);}}
  if(Math.abs(D.hp-barra._a)>.4||Math.abs(D.hpLui-barra._b)>.4) barre();
}
// fumo sotto la metà, fuoco sotto un quarto (come nelle run con gli alieni); a = resto di particelle da emettere
function fiamma(dt,a,hp,[x,y,z]){a+=dt*(hp<25?40:16);while(a>=1){a-=1;const ox=(Math.random()-.5)*.5,oz=(Math.random()-.5)*.5;
  if(hp<25&&Math.random()<.45) G.emitParticle(x+ox,y,z+oz,(Math.random()-.5)*.4,G.FIRE_FX.kick*(.8+Math.random()*.5),(Math.random()-.5)*.4,G.FIRE_FX,Math.random()<.4?[255,222,128]:[255,122,32],1.4,1,1,true);
  else G.emitParticle(x+ox,y+.1,z+oz,(Math.random()-.5)*.6,G.SMOKE_FX.kick*(.5+Math.random()*.5),(Math.random()-.5)*.6,G.SMOKE_FX,hp<25?[28,26,25]:[90,88,86],1,.9);}return a;}
const motoreLui=()=>R.g.localToWorld(V3.set(0,.45,R.id==='buggy'?-.75:.75)).toArray();
function fumo(dt,s){if(s.hp<50||s.fl&32) fumoB=fiamma(dt*(s.fl&32?2.2:1),fumoB,s.fl&32?5:s.hp,motoreLui());}
// la sua auto esplode: palla di fuoco, fumo, scintille e boato (più piano da lontano)
function scoppioAmico(){if(!R) return;const [x,y,z]=motoreLui(),v=Math.max(.06,Math.min(1,9/(G.camera.position.distanceTo(R.g.position)+1)));Object.assign(G.EXPL,{t:1,x,y:y+.3,z});
  try{G.thump(48,22,.9,.95*v);G.burst({type:'lowpass',f0:1400,f1:110,dur:1.1,gain:.7*v,att:.002});G.debris({f:700,q:.6,dur:1.3,gain:.55*v,rate:.55});}catch(e){}
  for(let i=0;i<46;i++){const a=Math.random()*6.28,u=Math.random(),q=.4+Math.random()*2;G.emitParticle(x+(Math.random()-.5)*.5,y+.1,z+(Math.random()-.5)*.5,Math.cos(a)*q,G.BLAST_FX.kick*(.6+u*1.1),Math.sin(a)*q,G.BLAST_FX,u<.25?[255,238,170]:u<.7?[255,152,44]:[226,74,18],.8+u*.4,1.2,1,true);}
  for(let i=0;i<12;i++) G.emitParticle(x+(Math.random()-.5)*.6,y+.4,z+(Math.random()-.5)*.6,(Math.random()-.5)*.7,2+Math.random()*2,(Math.random()-.5)*.7,G.SMOKE_FX,[40,37,35],1.1,1.8);
  for(let i=0;i<60;i++){const a=Math.random()*6.28,q=2+Math.random()*5;G.emitParticle(x,y+.2,z,Math.cos(a)*q,G.SPARK_FX.kick*(.5+Math.random()),Math.sin(a)*q,G.SPARK_FX,[255,214,130],1,1,1,false);}
  if(D.amico) G.fsMsg('💥 '+D.amico.nome+' è esploso!',1800);}

// ---- nome sopra l'auto, distacco, risultato ----
const css=document.createElement('style');css.textContent=`#duTag{position:fixed;left:0;top:0;z-index:40;pointer-events:none;display:none;font:600 17px "Saira Semi Condensed",sans-serif;color:#fff;text-shadow:0 1px 3px #000,0 0 6px #000;white-space:nowrap;text-align:center}
#duTag::after{content:'';display:block;margin:1px auto 0;width:0;border:6px solid transparent;border-top-color:#ffb02e;border-bottom:0}
#duPan{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:41;pointer-events:none;display:none;padding:5px 16px;border-radius:9px;background:rgba(10,12,16,.62);color:#fff;font:600 18px "Saira Semi Condensed",sans-serif;white-space:nowrap}
#duPan b{font:600 24px "Teko",sans-serif;letter-spacing:.5px;margin-left:8px}#duPan .su{color:#7ee08a}#duPan .giu{color:#ff8a7a}
#duBar{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);width:470px;max-width:46vw;z-index:42;pointer-events:none;display:none;color:#fff;font:600 15px "Saira Semi Condensed",sans-serif;text-shadow:0 1px 3px #000}
#duBar>div{display:flex;gap:18px}#duBar .u{flex:1}#duBar .r{display:flex;justify-content:space-between}#duBar .b,#duTag .b{height:12px;border-radius:7px;background:rgba(0,0,0,.55);border:2px solid rgba(255,255,255,.75);overflow:hidden;margin-top:2px}
#duBar .f,#duTag .f{height:100%;transition:width .25s}#duTag .b{height:5px;width:74px;border-width:1px;margin:2px auto 0}
#duEsito{position:fixed;left:50%;top:60px;transform:translateX(-50%);z-index:9400;pointer-events:none;display:none;padding:10px 26px;border-radius:12px;background:rgba(10,12,16,.82);border:1px solid #ffb02e;color:#fff;text-align:center;font:500 17px "Saira Semi Condensed",sans-serif}
#duEsito b{display:block;font:600 34px "Teko",sans-serif;color:#ffd25c;letter-spacing:1px;line-height:1.05}`;document.head.appendChild(css);
const el=id=>{const d=document.createElement('div');d.id=id;document.body.appendChild(d);return d;},tag=el('duTag'),pan=el('duPan'),esitoEl=el('duEsito'),barra=el('duBar');let panT='',avT=0;
barra.innerHTML='<div><div class="u"><div class="r"><span>🛡 Tu</span><span class="v"></span></div><div class="b"><div class="f"></div></div></div><div class="u"><div class="r"><span class="n" data-noi18n="1"></span><span class="v"></span></div><div class="b"><div class="f"></div></div></div></div>';
const tinta=h=>h>50?'#5cd65c':h>25?'#f2c23a':'#ff4a4a';
function barre(){barra._a=D.hp;barra._b=D.hpLui;const v=barra.querySelectorAll('.v'),f=barra.querySelectorAll('.f');[D.hp,D.hpLui].forEach((h,i)=>{v[i].textContent=Math.round(h)+'%';f[i].style.width=h+'%';f[i].style.background=tinta(h);});
  barra.querySelector('.n').textContent=D.amico?D.amico.nome:'';const q=tag.querySelector('.f');if(q){q.style.width=D.hpLui+'%';q.style.background=tinta(D.hpLui);}}
function avviso(t,ms){pan.textContent=t;panT='';pan.style.display=t?'block':'none';avT=performance.now()+(ms||2500);setTimeout(()=>{if(!D.on) pan.style.display='none';},ms||2500);}
const storia=[],luiStoria=[];
// distacco in secondi: quanto tempo fa quello davanti è passato dove adesso è quello dietro
function quando(L,m){let a=0,b=L.length-1;if(b<1||m<=L[0][0]) return null;if(m>=L[b][0]) return L[b][1];while(b-a>1){const c=(a+b)>>1;if(L[c][0]<=m) a=c;else b=c;}const k=(m-L[a][0])/(L[b][0]-L[a][0]||1);return L[a][1]+(L[b][1]-L[a][1])*k;}
function distacco(){if(!ultimo||G.countdownT>0) return null;const t=(ora()-D.T0)/1000,m=metri(),l=ultimo.m+ultimo.v.length()*Math.max(0,Math.min(.3,t-ultimo.t));
  if(Math.abs(l-m)<1.5) return 0;if(l>m){const q=quando(luiStoria,m);return q===null?null:Math.max(0,t-q);}const q=quando(storia,l);return q===null?null:-Math.max(0,t-q);}
D.distacco=distacco;
const html=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
let panN=0;
D.dopo=()=>{
  if(!D.on||!D.amico||G.titleOpen()) return;
  const nome=html(D.amico.nome);
  if(D.stato==='attesa'||D.stato==='gara'&&D.T0===null){if(panT!=='att'){panT='att';pan.innerHTML='In attesa di '+nome+'…';pan.style.display='block';}}
  else if(D.stato==='gara'&&++panN%6===0&&performance.now()>avT){
    const t=(ora()-D.T0)/1000,fermo=ultimo&&t-ultimo.t>1.5,d=distacco();let x='';
    if(fermo&&!D.esito.lui) x=nome+' non risponde…';else if(D.esito.io||D.esito.lui||d===null) x='';
    else x=Math.abs(d)<.05?nome+'<b>affiancati</b>':nome+(d>0?'<b class="giu">davanti di '+d.toFixed(1).replace('.',',')+' s</b>':'<b class="su">dietro di '+(-d).toFixed(1).replace('.',',')+' s</b>');
    if(x!==panT){panT=x;pan.innerHTML=x;pan.style.display=x?'block':'none';}}
  let vis=false;
  if(R&&R.g.visible){tmp.copy(R.g.position);tmp.y+=1.25;const dist=tmp.distanceTo(G.camera.position);_w.copy(tmp).applyMatrix4(G.camera.matrixWorldInverse);
    if(_w.z<-1&&dist<220){tmp.project(G.camera);if(Math.abs(tmp.x)<1.05&&Math.abs(tmp.y)<1.05){vis=true;const k=Math.max(.65,Math.min(1.1,14/dist+.4));if(tag.dataset.n!==nome){tag.dataset.n=nome;tag.innerHTML='<span data-noi18n="1">'+nome+'</span>'+(D.regole.contatto?'<div class="b"><div class="f"></div></div>':'');barre();}
      tag.style.transform=`translate(${((tmp.x+1)/2*innerWidth).toFixed(1)}px,${((1-tmp.y)/2*innerHeight).toFixed(1)}px) translate(-50%,-100%) scale(${k.toFixed(2)})`;tag.style.opacity=dist>150?(1-(dist-150)/70).toFixed(2):1;}}}
  tag.style.display=vis?'block':'none';
};
function risultato(){
  const {io,lui}=D.esito,n=html(D.amico?D.amico.nome:'Amico');
  if(io&&lui){const d=lui-io;esitoEl.innerHTML='<b>'+(Math.abs(d)<.01?'PAREGGIO!':d>0?'HAI VINTO!':'HA VINTO '+n.toUpperCase())+'</b>Tu '+G.fmtTime(io)+' · '+n+' '+G.fmtTime(lui)+' · distacco '+Math.abs(d).toFixed(2).replace('.',',')+' s'+(D.esito.pen||D.esito.penLui?'<br>penalità comprese: tu +'+(D.esito.pen||0)+' s · '+n+' +'+(D.esito.penLui||0)+' s':'');barra.style.display='none';esitoEl.style.display='block';}
  else if(lui) avviso(D.amico.nome+' è arrivato: '+G.fmtTime(lui),5000);
  else if(io){esitoEl.innerHTML='<b>ARRIVATO!</b>Aspettiamo '+n+'…';esitoEl.style.display='block';}
}

// ================= CODICE DELLA PARTITA =================
// Per trovarsi i due giochi passano un attimo da un servizio pubblico (PeerServer di PeerJS, https://peerjs.com/server/cloud): chi
// ospita vi resta in ascolto con il codice, chi entra gli propone il collegamento (messaggi nella forma di PeerJS: altri non li inoltra). Ci passano solo il codice e i dati tecnici del collegamento (mai nomi o
// altro); appena collegati si chiude, la gara va diretta da un PC all'altro. STUN: serve a scoprire il proprio indirizzo pubblico.
const SERVIZIO='wss://0.peerjs.com/peerjs',PREF='dustmotors1-',LETTERE='ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // (senza I L O 0 1: si confondono)
const ICE=[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']}];
const caso=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(x=>LETTERE[x%LETTERE.length]).join('');
D.leggiCodice=t=>String(t||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/O|0/g,'Q').slice(0,4);
// ev = {aperto(), occupato(), nessuno(), errore(testo)}
function servizio(codice,osp,ev){
  const io=PREF+(osp?codice:'x'+caso(14)),gettone=caso(10);let ws=null,verso=osp?null:PREF+codice,f=null,coda=[],bat=0,prove=0;
  const S={finito:false,manda(o){if(!verso) return;const off=o.k==='offerta',m=JSON.stringify({type:off?'OFFER':'ANSWER',dst:verso,payload:{sdp:{type:off?'offer':'answer',sdp:o.sdp||'v=0\r\n'},type:'data',connectionId:'dc_'+o.n,label:o.pieno?'pieno':'duello',reliable:false,serialization:'binary'}});if(ws&&ws.readyState===1) ws.send(m);else if(coda.length<4) coda.push(m);},ricevi(g){f=g;},
    chiudi(){S.finito=true;clearInterval(bat);if(ws) try{ws.close();}catch(e){}}};
  const apri=()=>{if(S.finito) return;try{ws=new WebSocket((D.SERVIZIO||SERVIZIO)+'?key=peerjs&id='+io+'&token='+gettone+'&version=1.5.4');}catch(e){return ev.errore('rete');}
    ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(x){return;}
      if(m.type==='OPEN'){prove=0;clearInterval(bat);bat=setInterval(()=>{if(ws.readyState===1) ws.send('{"type":"HEARTBEAT"}');},5000);for(const c of coda.splice(0)) ws.send(c);ev.aperto&&ev.aperto();}
      else if(m.type==='ID-TAKEN'){S.chiudi();ev.occupato&&ev.occupato();}
      else if(m.type==='EXPIRE'){if(!osp&&ev.nessuno) ev.nessuno();}
      else if(m.type===(osp?'OFFER':'ANSWER')&&m.payload&&m.payload.sdp){if(osp) verso=String(m.src);else if(m.src!==verso) return;if(f) f({k:osp?'offerta':'risposta',n:String(m.payload.connectionId).slice(3),sdp:m.payload.sdp.sdp,pieno:m.payload.label==='pieno'});}};
    // (caduta la linea mentre si aspetta: ci si riattacca con lo stesso codice)
    ws.onclose=()=>{clearInterval(bat);if(S.finito) return;if(++prove>5) return ev.errore('rete');setTimeout(apri,1000*prove);};};
  apri();return S;
}
const NORETE='Non riesco a raggiungere internet: controlla la connessione e riprova';
D.ospitaPartita=(giro=0)=>{const c=D.codice=caso(4);if(D.servizio) D.servizio.chiudi();
  const s=D.servizio=servizio(c,true,{aperto:()=>pagina('attesa'),occupato:()=>giro<6?D.ospitaPartita(giro+1):pagina('scelta',NORETE),errore:()=>{s.chiudi();pagina('scelta',NORETE);}});
  D.collega(s,{ospita:true,ice:ICE,errore:t=>pagina('attesa',t)});};
D.entraPartita=t=>{const c=D.codice=D.leggiCodice(t);if(c.length<4) return pagina('scelta','Il codice è di 4 lettere o numeri');if(D.servizio) D.servizio.chiudi();pagina('cerca');
  const basta=x=>{s.chiudi();pagina('scelta',x);};let no=0;
  const s=D.servizio=servizio(c,false,{nessuno:()=>{if(D.stato==='cerca'&&!D.on&&++no>=2) basta('Nessuna partita aperta con il codice '+c);},errore:()=>basta(NORETE)});
  D.collega(s,{ospita:false,ice:ICE,ogni:2500,errore:basta});};
D.annulla=()=>{if(D.on) D.lascia();if(D.servizio) D.servizio.chiudi();D.stato='fermo';pagina('scelta');};

// ================= PANNELLO: ospita, entra, stanza =================
let aperta=false,pag='';const box=el('duBox');
css.textContent+=`#duBox{position:fixed;inset:0;z-index:9600;display:none;align-items:center;justify-content:center;background:rgba(6,8,11,.72);backdrop-filter:blur(5px);font:500 18px "Saira Semi Condensed",sans-serif;color:#e9edf2}
#duBox .q{width:min(560px,92vw);max-height:94vh;overflow:auto;box-sizing:border-box;background:linear-gradient(160deg,#151b22,#0c1015);border-left:5px solid #ffb02e;padding:24px 30px 26px;box-shadow:0 18px 60px rgba(0,0,0,.6);outline:0}
#duBox h2{margin:0;font:600 44px/1 "Teko",sans-serif;letter-spacing:.5px;color:#fff}#duBox .s{color:#9fabb8;margin:0 0 16px;font-size:16px}#duBox .avv{background:rgba(255,120,90,.14);border-left:3px solid #ff8a6a;padding:8px 12px;margin:0 0 14px;color:#ffd9cf}
#duBox button{font:600 19px "Saira Semi Condensed",sans-serif;color:#fff;background:#242c36;border:2px solid #3a4552;padding:10px 18px;cursor:pointer}#duBox button:hover,#duBox button:focus-visible{border-color:#ffb02e;outline:0}
#duBox button.p{background:#ffb02e;border-color:#ffb02e;color:#14100a}#duBox button.p:hover,#duBox button.p:focus-visible{background:#ffc45c;border-color:#fff}#duBox button:disabled{opacity:.45;cursor:default}
#duBox .g{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 14px}#duBox .g>*{flex:0 0 auto}#duBox .g .l{flex:1 1 auto}#duBox label.n{display:block;color:#9fabb8;font-size:15px;margin:0 0 5px}
#duBox input[type=text],#duBox select{font:600 20px "Saira Semi Condensed",sans-serif;color:#fff;background:#0a0d11;border:2px solid #3a4552;padding:9px 12px;box-sizing:border-box;width:100%}#duBox input:focus,#duBox select:focus{border-color:#ffb02e;outline:0}
#duBox .cod{font:600 92px/1 "Teko",sans-serif;letter-spacing:16px;color:#ffb02e;margin:4px 0 8px;user-select:all}#duBox #duCod{text-transform:uppercase;letter-spacing:8px;font:600 30px/1.1 "Teko",sans-serif;width:150px;text-align:center}
#duBox .a{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0 0 16px}#duBox .a button{padding:8px 4px;font-size:16px}#duBox .a .on{border-color:#ffb02e;background:#3a2c12}
#duBox .due{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:center;margin:0 0 16px;text-align:center}#duBox .due b{display:block;font:600 30px/1.05 "Teko",sans-serif;color:#fff;overflow-wrap:anywhere}#duBox .due i{font:600 26px "Teko",sans-serif;color:#ffb02e;font-style:normal}
#duBox hr{border:0;border-top:1px solid #2b3540;margin:4px 0 16px}#duBox .ok{display:inline-flex;gap:8px;align-items:center;cursor:pointer}#duBox .ok input{width:20px;height:20px;accent-color:#ffb02e}`;
// (i tasti battuti qui non arrivano al menu che sta sotto)
for(const t of ['keydown','keyup','keypress']) box.addEventListener(t,e=>{e.stopPropagation();if(t==='keydown'&&e.code==='Escape') azione(pag==='scelta'?'chiudi':'annulla');if(t==='keydown'&&e.code==='Enter'&&e.target.id==='duCod') azione('entra');});
addEventListener('keydown',e=>{if(aperta&&!box.contains(e.target)&&!/^F\d/.test(e.code)){e.stopImmediatePropagation();const q=box.querySelector('.q');if(q) q.focus();}},true);
E(`titleConfirm=(function(o){return function(){if(window.__DUELLO.aperta()) return;return o.apply(this,arguments);};})(titleConfirm)`);
D.aperta=()=>aperta;
const invito=()=>(/^https:$/.test(location.protocol)&&/github\.io$/.test(location.hostname)?location.origin+location.pathname:'https://karmatv80.github.io/dust-and-motors-racer/')+'?sfida='+D.codice;
const auto4=()=>'<label class="n">La tua auto</label><div class="a">'+G.CARS.map(c=>`<button data-a="auto" data-v="${c.id}" class="${c.id===G.curCarId?'on':''}" data-noi18n="1">${html(G.carName(c.id))}</button>`).join('')+'</div>';
function pagina(p,avv){pag=p;aperta=true;box.style.display='flex';const A=avv?`<div class="avv">${html(avv)}</div>`:'';let h='<h2>Sfida un amico</h2>';
  if(p==='scelta') h+=`<p class="s">Due PC, la stessa pista, il via insieme.</p>${A}<label class="n" for="duNome">Il tuo nome</label><div class="g"><input type="text" id="duNome" maxlength="16" class="l" autocomplete="off" value="${html(G.pilotName||'')}"></div>${auto4()}
    <div class="g"><button class="p l" data-a="ospita">Ospita una partita</button></div><hr><label class="n" for="duCod">Hai un codice?</label><div class="g"><input type="text" id="duCod" maxlength="6" autocomplete="off" spellcheck="false" value="${html(D.invitato||'')}"><button class="p" data-a="entra">Entra</button><span class="l"></span><button data-a="chiudi">Indietro</button></div>`;
  else if(p==='attesa') h+=`<p class="s">Manda questo codice al tuo amico: entra da «Hai un codice?».</p>${A}<div class="cod" data-noi18n="1">${D.codice}</div><div class="g"><button class="p" data-a="copia">Copia l'invito</button><span class="l">In attesa dell'amico…</span><button data-a="annulla">Annulla</button></div>`;
  else if(p==='cerca') h+=`${A}<p class="s">Cerco la partita <b data-noi18n="1">${D.codice}</b>…</p><div class="g"><span class="l"></span><button data-a="annulla">Annulla</button></div>`;
  else if(p==='stanza'){const a=D.amico,io=html(G.pilotName||'Tu');h+=`<p class="s">Collegati!</p>${A}<div class="due"><div><b data-noi18n="1">${io}</b><span data-noi18n="1">${html(G.carName(G.curCarId))}</span></div><i>VS</i><div><b data-noi18n="1">${html(a.nome)}</b><span data-noi18n="1">${html(G.carName(a.auto))}</span></div></div>${auto4()}`;
    h+=ospita?`<label class="n" for="duPista">Pista</label><div class="g"><select id="duPista">${PISTE.map(c=>`<option value="${c}" ${c===D.pista?'selected':''}>${html(G.COURSES[c].name)}</option>`).join('')}</select></div><div class="g"><label class="ok"><input type="checkbox" id="duCont" ${D.regole.contatto?'checked':''}> Contatto e danni</label></div><div class="g"><button class="p l" data-a="via">Si parte!</button><button data-a="annulla">Esci</button></div>`
      :`<div class="g"><span class="l" data-noi18n="1">${html(a.nome)} sceglie la pista e dà il via…</span><button data-a="annulla">Esci</button></div>`;}
  const fuoco=document.activeElement&&document.activeElement.id;box.innerHTML='<div class="q" tabindex="-1">'+h+'</div>';(document.getElementById(fuoco)||box.querySelector('.q')).focus();}
function nascondi(){aperta=false;box.style.display='none';}
function stanza(){if(aperta||D.opz&&D.opz.errore&&D.stato==='collegati') pagina('stanza');}
function nome(){const i=document.getElementById('duNome');if(i){const n=testo(i.value,16);if(n) G.pilotName=n;}if(!G.pilotName) G.pilotName='Pilota';}
function azione(a,v){
  if(a==='ospita'){nome();D.pista=D.pista||21;D.ospitaPartita();pagina('cerca');box.querySelector('.s').textContent='Preparo il codice…';}
  else if(a==='entra'){nome();D.invitato=document.getElementById('duCod').value;D.entraPartita(D.invitato);}
  else if(a==='annulla') D.annulla();
  else if(a==='chiudi'){nome();nascondi();}
  else if(a==='auto'){nome();const p=document.getElementById('duPista'),c=document.getElementById('duCod');if(p) D.pista=+p.value;if(c) D.invitato=c.value;G.setCar(v);G.savedCarId=v;if(D.on) manda({k:'auto',auto:v,colore:G.carVar[v]});pagina(pag);}
  else if(a==='copia'){const b=box.querySelector('[data-a="copia"]'),t='Corri con me a Dust & Motors! Codice '+D.codice+' · '+invito();(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>{b.textContent='Copiato ✓';},()=>{b.textContent=invito();});}
  else if(a==='via'&&D.amico){D.pista=+document.getElementById('duPista').value;D.regole={contatto:document.getElementById('duCont').checked};D.gara(D.pista);}
}
box.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b) azione(b.dataset.a,b.dataset.v);});
D.apri=cod=>{if(G.LITE) return G.fsMsg('La sfida per ora è solo fra PC',3000);D.invitato=cod?D.leggiCodice(cod):'';pagina('scelta');if(D.invitato.length===4) box.querySelector('[data-a="entra"]').focus();};
// (per ora senza voce nel menu: si apre con ?sfida nell'indirizzo, o con l'invito ?sfida=CODICE)
{const q=new URLSearchParams(location.search);if(q.has('sfida')){const v=()=>window.__dmBootDone?setTimeout(()=>D.apri(q.get('sfida')),400):setTimeout(v,200);v();}}
})();
