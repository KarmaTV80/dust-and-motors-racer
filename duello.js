// Dust & Motors - sfida fra due giocatori (stessa pista, due PC), solo nel programma per Windows. Il programma di chi ospita ascolta sulla
// porta 47815 e l'amico ci si collega direttamente (Sfida.cs nel programma): qui arrivano e partono solo messaggi, testo e pose dell'auto
// (~40 al secondo). Ognuno calcola la fisica della propria auto; quella dell'amico si vede dove sarà adesso (posa ricevuta + velocità ×
// ritardo). Il collegamento è un «filo»: {manda(testo), dati(Float32Array), vivo(), chiudi()}, vedi D.collega e filoProgramma.
(function(){
if(!window.__GAME||window.__DUELLO) return;
const T=window.THREE,E=s=>window.__GAME.eval(s);
const G=E(`({get car(){return car},get running(){return running},get countdownT(){return countdownT},set countdownT(v){countdownT=v},get wps(){return wps},get lastIdx(){return lastIdx},
  get finishIdx(){return finishIdx},get stageDone(){return stageDone},get elapsed(){return elapsed},get course(){return course},get curCarId(){return curCarId},get steerAng(){return steerAng},
  get curLight(){return curLight},get tunnelT(){return tunnelT},get surface(){return surface},get weather(){return weather},get offTrack(){return offTrack},get slipAmt(){return slipAmt},get carAirY(){return carAirY},
  get pilotName(){return pilotName},get camDt(){return camDt},get carEnvRT(){return carEnvRT},get keys(){return keys},set keys(v){keys=v},get paused(){return paused},set paused(v){paused=v},
  get START_I(){return START_I},carGroup,camera,scene,carModels,carVar,CARS,carEnvMats,GRIME,TAIL_MATS,HEAD_MATS,LAMP,HEAD_POS,TAIL_POS,MODEL_Y,FX_TEX,beamGeo,beamMat,TYRE_FX,sharedRes,ctl,S3,STEP,SUS,COUNT_TOTAL,LITE,
  buildCarModel,updateSusp,animWhips,animFlaps,emitParticle,tyreDustColor,titleOpen,pauseOpen,inRetro,startTimeAttack,fmtTime,CRASH,FIS3,ENGINE_FAIL,EXPL,CAR_DIM,CAR_MASS,M_PER_W,KMH,SMOKE_FX,FIRE_FX,BLAST_FX,SPARK_FX,CHUNK_FX,engineBay,startEngineFail,fsMsg,rumble,
  thump,burst,debris,leggi3v,flying,get rec(){return rec},get replayMode(){return replayMode},get REP_K(){return REP_K},get REP_INFO(){return REP_INFO},get camMode(){return camMode},set camMode(v){camMode=v},set running(v){running=v},CAMS,
  exitReplay,showTitle,closePause,seqStop,overlay,countdownEl,oB,oMenu,oT,oP,oBoard,LOADUI,repSalva,resetQuitBtn,
  get cpIdx(){return cpIdx},get penTotal(){return penTotal},get partyOn(){return partyOn},get camShake(){return camShake},set camShake(v){camShake=v},get sfxBase(){return sfxImpact},COURSES,COURSE_ORDER,carName,setCar,set savedCarId(v){savedCarId=v},set pilotName(v){pilotName=v}})`);
const GV=((document.querySelector('#titleVer [data-noi18n]')||{}).textContent||'').match(/\d+\.\d+/)?.[0]||'?';   // (versione del gioco: le piste devono essere identiche)
const VERSIONE=7,PASSO=1/40,N=26;
const D=window.__DUELLO={on:false,stato:'fermo',amico:null,T0:null,esito:{},hp:100,hpLui:100,regole:{contatto:true,camera:'libera'},inGioco:false,doveLui:'stanza',stat:{inviati:0,ricevuti:0,err:0,errMax:0,eta:0,persi:0,singhiozzi:0,ignorati:0}};

// ---- orologio comune: quello di chi ospita (off = differenza, stimata coi viaggi più rapidi, contati a parte per andata e ritorno: una pagina occupata ritarda un verso solo) ----
let off=0,rttMin=1e9,vaMin=1e12,tornaMin=1e12;const ora=()=>performance.now()+off;
D.ora=ora;

// ---- collegamento ----
let veloce=false;
let filo=null,ospita=false;
const manda=o=>{if(filo&&filo.vivo()) filo.manda(JSON.stringify(o));};
// (urgenti: urti e orologio; possono arrivare più volte, anche da due strade: vale la prima copia)
let mieI=0,visti=new Set();const urge=o=>{if(!filo||!filo.vivo()) return;o.i=++mieI;(filo.urgente||filo.manda)(JSON.stringify(o));};
// opz = {ospita, pista, regole, subito: parte da sola}; poi chi ha il filo chiama D.dentro() quando sono in due, D.testo, D.dati, D.via
D.collega=(f,opz)=>{filo=f;ospita=!!opz.ospita;D.ospita=ospita;if(opz.regole) Object.assign(D.regole,opz.regole);D.opz=opz;if(opz.pista) D.pista=opz.pista;D.stato='cerca';};
D.dentro=()=>{if(!D.on) aperto();};
D.testo=t=>{let m;try{m=JSON.parse(t);}catch(x){return;}if(D.on&&m&&typeof m==='object') messaggio(m);};
D.dati=b=>{if(D.on&&b.byteLength===N*4) posa(new Float32Array(b));};
D.via=()=>chiudi((D.amico?D.amico.nome:'L\'amico')+' si è scollegato');
function aperto(){
  D.on=true;D.stato='collegati';D.amico=null;visti.clear();presentati();
}
const presentati=()=>manda({k:'info',v:VERSIONE,gv:GV,nome:G.pilotName||'Pilota',auto:G.curCarId,colore:G.carVar[G.curCarId],lite:G.LITE});
// accordo degli orologi (chi entra chiede l'ora a chi ospita): a pista caricata, prima di dirsi pronti — durante il caricamento il PC è
// occupato e le risposte arrivano in ritardo, il VIA finiva sfasato anche di 0,4 s. Vale lo scambio più rapido fra tanti
const pausa=ms=>new Promise(r=>setTimeout(r,ms));
async function accorda(){rttMin=1e9;vaMin=tornaMin=1e12;let buoni=0;for(let i=0;i<60&&D.on&&buoni<12;i++){const prima=rttMin;urge({k:'ping',a:performance.now()});await pausa(30);if(i>3&&rttMin<1e8&&prima-rttMin<1) buoni++;}await pausa(120);}
// (appena caricata la pista il PC è ancora affannato: si continua a cercare uno scambio più rapido fino a un attimo prima del VIA)
async function affina(g){while(D.on&&g===giri&&(D.T0===null||D.T0-ora()>300)){urge({k:'ping',a:performance.now()});await pausa(100);}}
function chiudi(perche){if(!D.on) return;diario();if(motivo){perche=motivo;motivo='';}const carica=D.stato==='carica';D.on=false;D.stato='chiuso';D.amico=null;
  if(D.inGioco){   // (a gara cominciata: si avvisa e si torna al menu principale)
    D.inGioco=false;if(filo) filo.chiudi();camLibera();nascondi();tag.style.display=pan.style.display=barra.style.display=esitoEl.style.display='none';
    if(perche){if(carica) daDire=perche;else fuori(perche);}return;}
  avviso(perche,6000);
  // (l'amico esce dalla stanza prima della gara: chi ospita resta in attesa con lo stesso codice; altrimenti si chiude tutto, anche la porta)
  if(aperta&&ospita&&perche&&filo&&filo.resta&&filo.vivo()){D.stato='cerca';pagina('attesa',perche);return;}
  if(filo) filo.chiudi();if(aperta) pagina('scelta',perche);if(R) R.g.visible=false;tag.style.display='none';pan.style.display='none';barra.style.display='none';}
let uscendo=false;D.lascia=()=>{if(uscendo) return;uscendo=true;manda({k:'lascia'});setTimeout(()=>{uscendo=false;chiudi('');},100);};
// l'amico se n'è andato: gara ferma, un riquadro lo dice (e lascia salvare il replay, se la gara era finita) e da lì si va al menu principale
let daDire='';
function ferma(){if(G.replayMode) G.exitReplay();if(E('pauseOpen()')) G.closePause();G.running=false;E('finishing=false');G.seqStop();G.countdownEl.className='countdown';G.overlay.classList.add('hide');pan.style.display='none';}
function fuori(t){const finita=G.stageDone&&D.esito.io&&G.rec.length>10&&G.REP_INFO&&!G.REP_INFO.salvato;ferma();D.salvabile=finita;pagina('uscito',t);}
const alMenu=()=>{nascondi();G.overlay.classList.add('hide');G.overlay.classList.remove('result');G.LOADUI.run(G.showTitle);};

const PISTE=G.COURSE_ORDER.slice(),testo=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f\u007f<>&"]/g,'').trim().slice(0,n),macchina=m=>({auto:G.CARS.some(c=>c.id===m.auto)?m.auto:'hatch',colore:Math.max(0,Math.min(9,m.colore|0))});
const versioni=v=>'Versioni diverse del gioco: tu '+GV+', l\'amico '+testo(v,8)+'. Aggiornate tutti e due';
let motivo='';
function rifiuta(t){motivo=t;manda({k:'rifiuto',gv:GV});setTimeout(()=>chiudi(t),400);}
// ---- messaggi ----
function messaggio(m){
  // (arriva da un altro computer: si prende solo ciò che ci si aspetta, coi valori dentro i limiti)
  if(m.i!==undefined){if(visti.has(m.i)) return;visti.add(m.i);if(visti.size>400) visti.delete(visti.values().next().value);}
  if(m.k==='ping') urge({k:'pong',a:m.a,b:performance.now()});
  else if(m.k==='pong'&&Number.isFinite(m.a)&&Number.isFinite(m.b)){vaMin=Math.min(vaMin,m.b-m.a);tornaMin=Math.min(tornaMin,performance.now()-m.b);rttMin=vaMin+tornaMin;off=(vaMin-tornaMin)/2;D.stat.rtt=+rttMin.toFixed(1);}
  else if(m.k==='info'){
    if(m.v!==VERSIONE||m.gv!==GV) return rifiuta(versioni(m.gv));
    if(!!m.lite!==!!G.LITE) return rifiuta(G.LITE?'Questa partita è per PC':'L\'amico gioca dal cellulare: qui si corre solo fra PC');
    D.amico={nome:testo(m.nome,16)||'Amico',...macchina(m)};if(ospita) diRegole();stanza();if(ospita&&D.opz.subito) setTimeout(()=>D.gara(D.pista),300);}
  else if(m.k==='auto'){if(D.amico){Object.assign(D.amico,macchina(m));stanza();}}
  else if(m.k==='gara'){if(ospita||!PISTE.includes(m.c)) return;regole(m.r);parti(m.c);}
  else if(m.k==='regole'){if(ospita) return;if(PISTE.includes(m.c)) D.pista=m.c;regole(m.r);stanza();}
  else if(m.k==='dove'){if(['stanza','gara','risultato','replay'].includes(m.x)){D.doveLui=m.x;stanza();}}
  else if(m.k==='stanza'){if(!D.inGioco) return;if(G.replayMode||!D.esito.io){D.chiamato=true;avviso(D.amico.nome+' vuole cambiare pista o auto',6000);}else vaiStanza();}
  else if(m.k==='interrompi'){if(!D.inGioco) return;if(D.esito.io) vaiStanza();else if(D.stato==='carica') D.daFermare=true;else interrotta();}
  else if(m.k==='rivincita'){D.rivuole=!!m.s;risultato();provaRivincita();}
  else if(m.k==='urto'){if(['t','j','nx','ny','a','b'].every(k=>Number.isFinite(m[k]))&&Math.abs(Math.hypot(m.nx,m.ny)-1)<.01&&Math.abs(m.a)<20&&Math.abs(m.b)<20&&m.j>0) urtoRicevuto(m);}
  else if(m.k==='pronto'){D.prontoLui=true;via();}
  else if(m.k==='via'){if(Number.isFinite(m.t)&&!ospita&&Math.abs(m.t-ora())<60000) D.T0=m.t;}
  else if(m.k==='arrivo'){if(!(m.t>0)) return;D.esito.lui=+m.t;D.esito.penLui=Math.round(+m.p)||0;risultato();}
  else if(m.k==='rifiuto') chiudi(m.gv!==GV?versioni(m.gv):'Non si può correre insieme: la sfida è solo fra PC');
  else if(m.k==='lascia') chiudi((D.amico?D.amico.nome:'L\'amico')+(D.stato==='gara'||D.stato==='attesa'||D.stato==='carica'?' ha lasciato la gara':' è uscito'));
}
const regole=r=>{if(r) D.regole={contatto:r.contatto!==false,camera:G.CAMS.some(c=>c.id===r.camera)?r.camera:'libera'};},diRegole=()=>manda({k:'regole',c:D.pista,r:D.regole}),sono=x=>{D.dove=x;manda({k:'dove',x});};
// una gara la fa partire chi ospita: dalla stanza, o quando tutti e due hanno chiesto la rivincita
D.gara=c=>{if(!ospita) return;D.pista=c;manda({k:'gara',c,r:D.regole});parti(c);};
const provaRivincita=()=>{if(ospita&&D.rivoglio&&D.rivuole) D.gara(G.course);};
// ---- dopo la gara: rivincita, o di nuovo nella stanza per cambiare pista, auto e regole, senza uscire ----
function vaiStanza(chiedo){D.chiamato=D.rivoglio=D.rivuole=false;if(chiedo) manda({k:'stanza'});esitoEl.style.display='none';sono('stanza');pagina('stanza');}
function interrotta(chi){ferma();D.stato='collegati';D.T0=null;barra.style.display=tag.style.display='none';vaiStanza();if(!chi) pagina('stanza',D.amico.nome+' ha interrotto la gara');}
// telecamera uguale per tutti e due, se chi ospita l'ha scelta: la tua torna com'era quando si esce o la scelta è libera
let camMia=null;const camFissa=()=>D.on&&D.inGioco&&D.regole.camera!=='libera',camLibera=()=>{if(camMia!==null){G.camMode=camMia;camMia=null;}};
const camApplica=()=>{if(!camFissa()) return camLibera();if(camMia===null) camMia=G.camMode;G.camMode=D.regole.camera;},camNome=c=>c==='libera'?'Libera scelta':G.CAMS.find(x=>x.id===c).label;
let mia=false,giri=0;
function parti(c){
  if(aperta) nascondi();if(G.replayMode) G.exitReplay();if(E('pauseOpen()')) G.closePause();
  D.inGioco=true;D.doveLui=D.dove='gara';D.pista=c;D.chiamato=D.rivoglio=D.rivuole=D.daFermare=false;camApplica();
  D.T0=null;D.prontoIo=D.prontoLui=false;D.esito={};D.stato='carica';storia.length=0;luiStoria.length=0;ultimo=null;D.stat.err=D.stat.errMax=0;esitoEl.style.display='none';azzera();
  D.corsa=true;mia=true;try{E('OPT_FLY=false;TA_ALIENS=false');G.startTimeAttack(c);}finally{mia=false;}
}
const via=()=>{if(ospita&&D.prontoIo&&D.prontoLui&&D.T0===null){D.T0=ora()+G.COUNT_TOTAL*1000+500;manda({k:'via',t:D.T0});}};

// ---- agganci dentro il gioco ----
window.__DU={
  inizio(){   // (a pista caricata, prima del conto alla rovescia: le due auto affiancate sulla linea)
    if(daDire){const t=daDire;daDire='';fuori(t);return;}   // (l'amico se n'è andato mentre si caricava)
    if(!D.on||D.stato!=='carica') return;
    const w=G.wps[G.START_I],l=Math.min(14,w.half*.4)*(ospita?-1:1),c=G.car;c.x=w.x-Math.sin(w.heading)*l;c.y=w.y+Math.cos(w.heading)*l;E('VB.init=false;FIS3.auto=null');
    amicoAuto(D.amico);D.stato='attesa';D.prontoIo=true;const giro=++giri;if(D.daFermare){D.daFermare=false;interrotta();return;}
    if(camFissa()) G.fsMsg('🎥 Stessa telecamera per tutti e due · '+G.CAMS.find(x=>x.id===D.regole.camera).label,3500);if(ospita){manda({k:'pronto'});via();}else accorda().then(()=>{if(D.on&&giro===giri){manda({k:'pronto'});affina(giro);}});},
  conto(dt){   // (il conto alla rovescia segue l'orologio comune: il VIA arriva nello stesso istante; finché l'amico carica, si aspetta)
    if(!D.on) return dt;
    if(D.T0===null) return 0;
    D.stato='gara';return G.countdownT-Math.min(G.COUNT_TOTAL,(D.T0-ora())/1000);},
  pausa(sempre){return D.on&&G.running&&D.stato!=='fermo';},
  interrompi(){if(!D.on) return;manda({k:'interrompi'});interrotta(1);},
  // (riquadro di fine tappa, con un amico: cosa si può fare adesso, senza passare dal menu)
  fineTappa(){sono('risultato');G.oB.onclick=()=>{D.rivoglio=!D.rivoglio;manda({k:'rivincita',s:D.rivoglio});tastoRiv();risultato();provaRivincita();};tastoRiv();G.oMenu.textContent='🏁 Cambia pista o auto';risultato();
    if(D.chiamato) vaiStanza();},
  replay(si){sono(si?'replay':'risultato');if(si) esitoEl.style.display=barra.style.display='none';else{barra.style.display=D.regole.contatto?'block':'none';risultato();if(D.chiamato) vaiStanza();}},
  camFissa(){if(!camFissa()) return false;G.fsMsg('🎥 Telecamera bloccata: in questa sfida è uguale per tutti e due',1800);return true;}
};
const tastoRiv=()=>{G.oB.textContent=D.rivoglio?'In attesa di '+D.amico.nome+'…':'↻ Rivincita';};
E(`showStageResult=(function(o){return function(){o();if(window.__DUELLO.on) __DU.fineTappa();};})(showStageResult)`);
E(`startReplay=(function(o){return function(){o();if(replayMode&&window.__DUELLO.on) __DU.replay(true);};})(startReplay)`);
E(`exitReplay=(function(o){return function(){if(!replayMode) return;o();if(window.__DUELLO.on) __DU.replay(false);};})(exitReplay)`);
E(`cycleCamera=(function(o){return function(d){if(!__DU.camFissa()) return o(d);};})(cycleCamera)`);
G.oMenu.addEventListener('click',e=>{if(!D.on) return;e.stopImmediatePropagation();G.oMenu.blur();vaiStanza(1);},true);
E(`beginCountdown=(function(o){return function(){o();__DU.inizio();};})(beginCountdown)`);
E(`updateCountdown=(function(o){return function(dt){return o(__DU.conto(dt));};})(updateCountdown)`);
// (con un amico la gara non si ferma: il menu si apre ma si continua; perdere il primo piano non apre niente)
E(`openPause=(function(o){return function(s){if(!__DU.pausa()) return o(s);if(s===true){keys={};return;}if(!pauseOpen()){o(s);paused=false;}};})(openPause)`);
E(`readInput=(function(o){return function(){o();if(__DU.pausa()&&pauseOpen()){ctl.steer=ctl.thr=ctl.brk=0;ctl.hb=false;}};})(readInput)`);
// (con un amico una pista parte solo per tutti e due, da parti())
E(`startTimeAttack=(function(o){return function(c){if(window.__DUELLO.on&&!window.__DUELLO.mia()) return;return o(c);};})(startTimeAttack)`);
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
function amicoAuto(a){
  if(!a) return;const k=a.auto+'|'+a.colore;if(R&&R.k===k){R.g.visible=true;return;}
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
  acc+=dt;if(acc<PASSO||!filo||!filo.vivo()||D.T0===null) return;acc=Math.min(acc-PASSO,PASSO);
  const m=G.carModels[G.curCarId],b=buf,c=G.car;b[0]=1;b[1]=++seq;b[2]=(ora()-D.T0)/1000;g.position.toArray(b,3);g.quaternion.toArray(b,6);vP.toArray(b,10);
  b[13]=G.steerAng;b[14]=c.speed;b[15]=(G.ctl.brk>.1?1:0)+(G.inRetro()?2:0)+(G.carAirY>.001?4:0)+(G.offTrack?8:0)+(ora()<immuneFino?16:0)+(G.ENGINE_FAIL.on?32:0);for(let i=0;i<4;i++) b[16+i]=m.wheels[i]?m.wheels[i].susX||0:0;
  b[20]=metri();b[21]=G.slipAmt;b[22]=G.stageDone?1:0;b[23]=G.GRIME.u.uDirt.value;b[24]=D.hp;b[25]=0;filo.dati(b);D.stat.inviati++;
}
// metri di strada fatti (punto del percorso + avanzamento verso il prossimo)
function metri(){const i=G.lastIdx,w=G.wps[i];if(!w) return 0;return w.dist*G.S3+((G.car.x-w.x)*Math.cos(w.heading)+(G.car.y-w.y)*Math.sin(w.heading))*G.S3;}

// ---- posa dell'amico ----
let ultimo=null;const err=new T.Vector3(),P=new T.Vector3(),Q=new T.Quaternion(),Q0=new T.Quaternion(),tmp=new T.Vector3();
// (dove sarà l'amico al tempo t; spinte = urti che gli ho appena dato e che nella sua posa non ci sono ancora)
let spinte=[];
const nonAncora=(q,s)=>s.t<q.t+D.stat.eta/1000+.03;
// (avanti con velocità e accelerazione; oltre 0,3 s senza notizie rallenta dolcemente invece di bloccarsi)
const previsto=(s,t,o)=>{let e=Math.max(0,t-s.t);const c=Math.min(.3,e);if(e>.3) e=.3+.25*(1-Math.exp((.3-e)/.25));o.copy(s.p).addScaledVector(s.v,e);o.x+=s.ax*c*c/2;o.z+=s.az*c*c/2;for(const q of spinte) if(t>q.t&&nonAncora(q,s)){const d=Math.min(.4,t-q.t);o.x+=q.x*d;o.z+=q.z*d;}return o;};
// Rete a singhiozzo: quando la sua posa è vecchia, o salta, non si sa dov'è davvero. Finché non si torna sicuri (mezzo secondo)
// le due auto si passano attraverso: niente urti e niente danni presi da un'auto che lì non c'era.
let calmaFino=0;const calma=()=>{const n=ora();if(n>calmaFino) D.stat.singhiozzi++;calmaFino=n+500;spinte=[];},incerto=()=>ora()<calmaFino;
function posa(b){
  if(b.length!==N||b[0]!==1||!b.every(Number.isFinite)||Math.abs(b[3])+Math.abs(b[4])+Math.abs(b[5])>1e5||Math.hypot(b[10],b[11],b[12])>200||D.T0===null||ultimo&&b[1]<=ultimo.n&&ultimo.n-b[1]<1000) return;   // (arrivati in disordine: vale il più nuovo)
  const t=(ora()-D.T0)/1000,s={n:b[1],t:b[2],p:new T.Vector3(b[3],b[4],b[5]),q:new T.Quaternion(b[6],b[7],b[8],b[9]),v:new T.Vector3(b[10],b[11],b[12]),steer:b[13],speed:b[14],fl:b[15],sus:[b[16],b[17],b[18],b[19]],m:b[20],slip:b[21],fine:b[22],sporco:b[23],hp:Math.max(0,Math.min(100,b[24])),pq:ultimo?ultimo.q:null,dt:ultimo?b[2]-ultimo.t:0};
  s.ax=s.az=0;if(ultimo&&s.dt>.005&&s.dt<.15){const k=Math.min(1,s.dt*12),L=25/G.M_PER_W;let x=(s.v.x-ultimo.v.x)/s.dt,z=(s.v.z-ultimo.v.z)/s.dt;const l=Math.hypot(x,z);if(l>L){x=z=0;}s.ax=ultimo.ax+(x-ultimo.ax)*k;s.az=ultimo.az+(z-ultimo.az)*k;}   // (oltre 25 m/s² è un urto, non la guida)
  if(ultimo){D.stat.persi+=Math.max(0,s.n-ultimo.n-1);previsto(ultimo,t,P).add(err);previsto(s,t,tmp);const d=P.distanceTo(tmp);if(d>1.5) calma();if(d>14) err.set(0,0,0);else{err.subVectors(P,tmp);}D.stat.err+=(d-D.stat.err)*.05;if(t>2) D.stat.errMax=Math.max(D.stat.errMax,d);}
  if(ultimo&&s.fl&32&&!(ultimo.fl&32)) scoppioAmico();D.hpLui=s.hp;spinte=spinte.filter(q=>nonAncora(q,s)&&t-q.t<1);
  s.nuovo=!ultimo;ultimo=s;D.ultimo=s;D.stat.ricevuti++;D.stat.eta+=((t-s.t)*1000-D.stat.eta)*.1;
  if(!luiStoria.length||s.m-luiStoria[luiStoria.length-1][0]>2) luiStoria.push([s.m,s.t]);
}
const _w=new T.Vector3();
D.prima=dt=>{
  if(D.corsa&&G.titleOpen()&&D.stato!=='carica') D.corsa=false;
  if(G.replayMode){replayAmico(dt);return;}   // (anche senza amico collegato: replay salvati)
  if(!D.on){if(R) R.g.visible=false;return;}
  if(G.titleOpen()&&D.inGioco&&D.stato!=='carica'){D.lascia();return;}
  if(D.stato!=='gara'&&D.stato!=='attesa') return;
  invia(dt);
  if(D.T0!==null&&!D.esito.io&&G.countdownT<=0){const m=metri();if(!storia.length||m-storia[storia.length-1][0]>2) storia.push([m,(ora()-D.T0)/1000]);
    if(G.stageDone){D.esito.pen=G.penTotal;D.esito.io=(ora()-D.T0)/1000+G.penTotal;manda({k:'arrivo',t:D.esito.io,p:G.penTotal});risultato();}}
  salute(dt);
  if(!R) return;
  if(ultimo&&vivo()&&!D.esito.lui&&(ora()-D.T0)/1000-ultimo.t>Math.min(.5,Math.max(.22,D.stat.eta/1000+.15))) calma();
  const s=ultimo;if(!s){   // (l'amico sta ancora caricando: la sua auto è già al suo posto sulla griglia)
    const w=G.wps[G.START_I],l=Math.min(14,w.half*.4)*(ospita?1:-1);R.g.position.set((w.x-Math.sin(w.heading)*l)*G.S3,G.carGroup.position.y,(w.y+Math.cos(w.heading)*l)*G.S3);R.g.quaternion.copy(G.carGroup.quaternion);R.g.visible=true;luci(0);return;}
  const t=(ora()-D.T0)/1000;err.multiplyScalar(Math.exp(-dt*9));previsto(s,t,P).add(err);
  Q.copy(s.q);if(s.pq&&s.dt>.005&&s.dt<.2){const k=Math.max(0,Math.min(.15,t-s.t))/s.dt;Q0.copy(s.pq).slerp(s.q,1+k);if(isFinite(Q0.w)) Q.copy(Q0).normalize();}
  R.g.visible=true;R.g.position.copy(P);if(s.nuovo){R.g.quaternion.copy(Q);s.nuovo=false;}else R.g.quaternion.slerp(Q,1-Math.exp(-dt*22));
  // mai una dentro l'altra, nemmeno con la rete lenta: se a vista si toccano ancora, la sua si disegna appena più in là (in gara ci pensano gli urti)
  // (appena rimessa in strada, o senza contatto, ci si passa attraverso: la sua lampeggia o sparisce finché è sopra la mia)
  {const f=tocca(mioRett(),scat(R.id,R.g)),libero=!D.regole.contatto||s.fl&16||ora()<immuneFino||incerto();
   if(f&&Math.abs(R.g.position.y-G.carGroup.position.y)<1.1){if(libero) R.g.visible=false;else{R.g.position.x-=f.nx*f.pen*G.S3;R.g.position.z-=f.ny*f.pen*G.S3;}}
   else if(s.fl&16) R.g.visible=Math.floor(performance.now()/90)%2===0;
   // (durante la mia festa all'arrivo il pubblico circonda la mia auto: la sua, ferma lì accanto, non si disegna)
   if(G.partyOn&&G.stageDone&&R.g.position.distanceTo(G.carGroup.position)<14) R.g.visible=false;}
  disegna(dt,s);
  // nel replay ci sarà anche lui: la sua posa, com'è stata vista, nel fotogramma appena registrato (64 = nascosto, ci si passava attraverso)
  const f=G.rec[G.rec.length-1];if(f&&!f[25]&&G.running){const p=R.g.position,q=R.g.quaternion;f[25]=[p.x,p.y,p.z,q.x,q.y,q.z,q.w,s.v.x,s.v.y,s.v.z,s.steer,s.speed,s.fl+(R.g.visible||s.fl&16?0:64),...s.sus,s.slip,s.sporco,s.hp];if(!G.REP_INFO.amico) G.REP_INFO.amico=Object.assign({},D.amico);}
};
function disegna(dt,s){
  // ruote, sospensioni, sterzo, antenne
  const m=R.m,k=Math.min(1,dt*8),vel=s.speed*G.S3,acc=(s.speed-R.vel)/Math.max(dt,.001);R.vel+=(s.speed-R.vel)*Math.min(1,dt*10);R.ang+=(Math.max(-.55,Math.min(.55,-s.steer))-R.ang)*k;
  m.wheels.forEach((w,i)=>{w.spin.rotation.x+=vel*dt/w.r;if(w.front) w.pivot.rotation.y=R.ang;const y=w.r+Math.max(-G.SUS.down,Math.min(G.SUS.up+.03,s.sus[i]));w.pivot.position.y+=(y-w.pivot.position.y)*.5;});
  if(m.susp) G.updateSusp(m);G.animWhips(m,dt,Math.max(-400,Math.min(400,acc*.1)),0);G.animFlaps(m,dt,0,0);
  R.u.uDirt.value=s.sporco;R.u.uDirtCol.value.copy(G.GRIME.u.uDirtCol.value);R.g.updateMatrixWorld(true);R.u.uCarInv.value.copy(m.root.matrixWorld).invert();
  luci(s.fl);polvere(dt,s,vel);if(R.g.visible) fumo(dt,s);
}
const rS={v:new T.Vector3(),sus:[0,0,0,0]};let flPrima=0;
function replayAmico(dt){
  const K=G.REP_K,a=K&&K[0][25],b=K&&(K[1][25]||a),I=G.REP_INFO;if(!a||!I||!I.amico){if(R) R.g.visible=false;return;}
  amicoAuto(I.amico);const t=K[2],L=i=>a[i]+(b[i]-a[i])*t;R.g.position.set(L(0),L(1),L(2));R.g.quaternion.set(a[3],a[4],a[5],a[6]).slerp(Q0.set(b[3],b[4],b[5],b[6]),t);
  rS.v.set(a[7],a[8],a[9]);rS.steer=L(10);rS.speed=L(11);rS.fl=a[12];for(let i=0;i<4;i++) rS.sus[i]=L(13+i);rS.slip=a[17];rS.sporco=L(18);rS.hp=a[19];
  R.g.visible=!(rS.fl&64);if(rS.fl&32&&!(flPrima&32)) scoppioAmico(I.amico.nome);flPrima=rS.fl;disegna(dt,rS);
}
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
  const now=ora(),t=(now-D.T0)/1000;if(incerto()||now<immuneFino||s.fl&16) return;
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
  if(vn>ORD) urge({k:'urto',t,j,nx:-nx,ny:-ny,a:(f.px-B.x)*B.c+(f.py-B.y)*B.s,b:-(f.px-B.x)*B.s+(f.py-B.y)*B.c});
  colpo(j/A.s.mass,f,vn);
};
// l'altro ha sentito l'urto: se io non me ne sono accorto (o l'ho preso più piano), la parte che manca
function urtoRicevuto(m){
  const A=G.FIS3.auto;if(!vivo()||!A||G.flying()||D.esito.io) return;const t=(ora()-D.T0)/1000;
  // (urto arrivato tardi, o con le auto che qui sono lontane: è colpa della rete, non conta)
  {const a=mioRett(),q=1.5/(G.S3*G.M_PER_W);a.L+=q;a.W+=q;if(incerto()||ora()<immuneFino||t-m.t>.4||!R||!tocca(a,scat(R.id,R.g))){D.stat.ignorati++;return;}}
  sentiti=sentiti.filter(q=>t-q.t<.45);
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
function azzera(){D.hp=D.hpLui=100;D.scritto=false;morta=false;cp=0;immuneFino=0;spinte=[];sentiti=[];ep={dv:0,tolto:0,t:-9};calmaFino=0;D.stat.urti=D.stat.urtiRicevuti=D.stat.persi=D.stat.singhiozzi=D.stat.ignorati=D.stat.ricevuti=0;barra.style.display=D.regole.contatto?'block':'none';barre();}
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
function scoppioAmico(nome=D.amico&&D.amico.nome){if(!R) return;const [x,y,z]=motoreLui(),v=Math.max(.06,Math.min(1,9/(G.camera.position.distanceTo(R.g.position)+1)));Object.assign(G.EXPL,{t:1,x,y:y+.3,z});
  try{G.thump(48,22,.9,.95*v);G.burst({type:'lowpass',f0:1400,f1:110,dur:1.1,gain:.7*v,att:.002});G.debris({f:700,q:.6,dur:1.3,gain:.55*v,rate:.55});}catch(e){}
  for(let i=0;i<46;i++){const a=Math.random()*6.28,u=Math.random(),q=.4+Math.random()*2;G.emitParticle(x+(Math.random()-.5)*.5,y+.1,z+(Math.random()-.5)*.5,Math.cos(a)*q,G.BLAST_FX.kick*(.6+u*1.1),Math.sin(a)*q,G.BLAST_FX,u<.25?[255,238,170]:u<.7?[255,152,44]:[226,74,18],.8+u*.4,1.2,1,true);}
  for(let i=0;i<12;i++) G.emitParticle(x+(Math.random()-.5)*.6,y+.4,z+(Math.random()-.5)*.6,(Math.random()-.5)*.7,2+Math.random()*2,(Math.random()-.5)*.7,G.SMOKE_FX,[40,37,35],1.1,1.8);
  for(let i=0;i<60;i++){const a=Math.random()*6.28,q=2+Math.random()*5;G.emitParticle(x,y+.2,z,Math.cos(a)*q,G.SPARK_FX.kick*(.5+Math.random()),Math.sin(a)*q,G.SPARK_FX,[255,214,130],1,1,1,false);}
  if(nome) G.fsMsg('💥 '+nome+' è esploso!',1800);}

// ---- nome sopra l'auto, distacco, risultato ----
const css=document.createElement('style');css.textContent=`#duTag{position:fixed;left:0;top:0;z-index:40;pointer-events:none;display:none;font:600 17px "Saira Semi Condensed",sans-serif;color:#fff;text-shadow:0 1px 3px #000,0 0 6px #000;white-space:nowrap;text-align:center}
#duTag::after{content:'';display:block;margin:1px auto 0;width:0;border:6px solid transparent;border-top-color:#ffb02e;border-bottom:0}
#duPan{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:41;pointer-events:none;display:none;padding:5px 16px;border-radius:9px;background:rgba(10,12,16,.62);color:#fff;font:600 18px "Saira Semi Condensed",sans-serif;white-space:nowrap}
#duPan b{font:600 24px "Teko",sans-serif;letter-spacing:.5px;margin-left:8px}#duPan .su{color:#7ee08a}#duPan .giu{color:#ff8a7a}
#duBar{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);width:470px;max-width:46vw;z-index:42;pointer-events:none;display:none;color:#fff;font:600 15px "Saira Semi Condensed",sans-serif;text-shadow:0 1px 3px #000}
#duBar>div{display:flex;gap:18px}#duBar .u{flex:1}#duBar .r{display:flex;justify-content:space-between}#duBar .b,#duTag .b{height:12px;border-radius:7px;background:rgba(0,0,0,.55);border:2px solid rgba(255,255,255,.75);overflow:hidden;margin-top:2px}
#duBar .f,#duTag .f{height:100%;transition:width .25s}#duTag .b{height:5px;width:74px;border-width:1px;margin:2px auto 0}
#duEsito{position:fixed;left:50%;top:60px;transform:translateX(-50%);z-index:9400;pointer-events:none;display:none;padding:10px 26px;border-radius:12px;background:rgba(10,12,16,.82);border:1px solid #ffb02e;color:#fff;text-align:center;font:500 17px "Saira Semi Condensed",sans-serif}
.duRiv{display:inline-block;margin-top:4px;color:#7ee08a;font-style:normal;font-weight:700}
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
  if(G.replayMode){pan.style.display='none';etichetta(G.REP_INFO&&G.REP_INFO.amico?html(G.REP_INFO.amico.nome):'');return;}
  if(!D.on||!D.amico||G.titleOpen()){tag.style.display='none';return;}
  if(aperta&&D.inGioco||!pausaEl.classList.contains('hide')){pan.style.display=tag.style.display='none';panT='';return;}
  const nome=html(D.amico.nome);
  if(D.stato==='attesa'||D.stato==='gara'&&D.T0===null){if(panT!=='att'){panT='att';pan.innerHTML='In attesa di '+nome+'…';pan.style.display='block';}}
  else if(D.stato==='gara'&&++panN%6===0&&performance.now()>avT){
    const t=(ora()-D.T0)/1000,fermo=ultimo&&t-ultimo.t>1.5,d=distacco();let x='';
    if(fermo&&!D.esito.lui) x=nome+' non risponde…';else if(D.esito.io||D.esito.lui||d===null) x='';
    else if(incerto()&&D.regole.contatto) x='Linea lenta: urti e danni sospesi';else x=Math.abs(d)<.05?nome+'<b>affiancati</b>':nome+(d>0?'<b class="giu">davanti di '+d.toFixed(1)+' s</b>':'<b class="su">dietro di '+(-d).toFixed(1)+' s</b>');
    if(x!==panT){panT=x;pan.innerHTML=x;pan.style.display=x?'block':'none';}}
  etichetta(nome,D.regole.contatto);
};
const pausaEl=document.getElementById('pauseMenu');
function etichetta(nome,salute){
  let vis=false;
  if(nome&&R&&R.g.visible){tmp.copy(R.g.position);tmp.y+=1.25;const dist=tmp.distanceTo(G.camera.position);_w.copy(tmp).applyMatrix4(G.camera.matrixWorldInverse);
    if(_w.z<-1&&dist<220){tmp.project(G.camera);if(Math.abs(tmp.x)<1.05&&Math.abs(tmp.y)<1.05){vis=true;const k=Math.max(.65,Math.min(1.1,14/dist+.4));if(tag.dataset.n!==nome+!!salute){tag.dataset.n=nome+!!salute;tag.innerHTML='<span data-noi18n="1">'+nome+'</span>'+(salute?'<div class="b"><div class="f"></div></div>':'');barre();}
      tag.style.transform=`translate(${((tmp.x+1)/2*innerWidth).toFixed(1)}px,${((1-tmp.y)/2*innerHeight).toFixed(1)}px) translate(-50%,-100%) scale(${k.toFixed(2)})`;tag.style.opacity=dist>150?(1-(dist-150)/70).toFixed(2):1;}}}
  tag.style.display=vis?'block':'none';
}
// (una riga nel registro del programma a fine gara: com'è andata la rete)
function diario(){if(!APP||!D.stat.ricevuti||D.scritto) return;D.scritto=true;const q=D.stat;alProgramma(`log gara: canale ${veloce?'veloce':'base'}, giro ${q.rtt||'?'} ms, pose ${q.ricevuti}, perse ${q.persi}, singhiozzi ${q.singhiozzi}, scarto medio ${q.err.toFixed(2)} massimo ${q.errMax.toFixed(1)}, urti ${q.urti} + ${q.urtiRicevuti} ricevuti, ignorati ${q.ignorati}`);}
function risultato(){
  if(D.esito.io&&D.esito.lui) diario();
  if(G.replayMode||aperta||!D.amico) return;
  const {io,lui}=D.esito,n=html(D.amico.nome),sopra=!G.overlay.classList.contains('hide');let t='',r='';
  if(io&&lui){const d=lui-io;t=Math.abs(d)<.01?'PAREGGIO!':d>0?'HAI VINTO!':'HA VINTO '+n.toUpperCase();r='Tu '+G.fmtTime(io)+' · '+n+' '+G.fmtTime(lui)+' · distacco '+Math.abs(d).toFixed(2)+' s'+(D.esito.pen||D.esito.penLui?'<br>penalità comprese: tu +'+(D.esito.pen||0)+' s · '+n+' +'+(D.esito.penLui||0)+' s':'')+(D.rivuole&&!D.rivoglio?'<br><i class="duRiv">'+n+' vuole la rivincita</i>':'');barra.style.display='none';}
  else if(lui) return avviso(D.amico.nome+' è arrivato: '+G.fmtTime(lui),5000);
  else if(io){t='ARRIVATO!';r='Aspettiamo '+n+'…';}else return;
  // (il riquadro di fine tappa, quando c'è, parla della sfida al posto di record e classifica, che qui non contano)
  if(sopra){G.oT.innerHTML=t;G.oP.innerHTML=r;G.oBoard.style.display='none';}else esitoEl.innerHTML='<b>'+t+'</b>'+r;esitoEl.style.display=sopra?'none':'block';
}

// ================= COLLEGAMENTO DEL PROGRAMMA WINDOWS =================
// Messaggi con Sfida.cs («sf:…»): ospita, entra CODICE, chiudi, t<testo>, b<posa> → ok1, codice C auto|mano, dentro, via, err X, t, b
const APP=location.hostname==='gioco.dustmotors'&&window.chrome&&window.chrome.webview,alProgramma=m=>APP.postMessage('sf:'+m);
let programmaOk=false,aperto_=false;   // (serve il programma dalla 0.425: canale veloce e linea cifrata; quelli prima rispondono solo «ok1»)
const filoProgramma=()=>{aperto_=true;return {resta:true,vivo:()=>aperto_,manda:t=>alProgramma('t'+t),urgente:t=>alProgramma('u'+t),dati:b=>alProgramma('b'+btoa(String.fromCharCode(...new Uint8Array(b.buffer)))),chiudi(){if(aperto_){aperto_=false;alProgramma('chiudi');}}};};
const ERRORI={porta:'La porta 47815 è già usata da un altro programma su questo PC',rete:'Non riesco a raggiungere internet: controlla la connessione e riprova',
  condiviso:'Il tuo gestore internet non ti dà un indirizzo tutto tuo: non puoi ospitare. Fai ospitare il tuo amico ed entra tu',codice:'Codice non valido: controlla di averlo scritto giusto',
  nessuno:'Non riesco a raggiungere il tuo amico: deve avere la stanza aperta e la porta 47815 libera nel router e nel firewall',segreto:'Questo codice non vale più: fattene dare uno nuovo',pieno:'Questa partita è già al completo',vecchio:'Il tuo amico ha un programma vecchio: deve scaricare quello nuovo'};
if(APP) APP.addEventListener('message',e=>{const m=String(e.data||'');if(!m.startsWith('sf:')) return;const x=m.slice(3),k=x[0];
  if(x==='ok2') programmaOk=true;else if(!aperto_) return;
  else if(x.startsWith('canale ')) veloce=x[7]==='1';
  else if(k==='b'&&x.length>60) D.dati(Uint8Array.from(atob(x.slice(1)),c=>c.charCodeAt(0)).buffer);
  else if(k==='t') D.testo(x.slice(1));
  else if(x==='dentro') D.dentro();else if(x==='via') D.via();
  else if(x.startsWith('codice ')){const [,c,come]=x.split(' ');D.codice=c.replace(/(.{4})(?=.)/g,'$1-');D.aMano=come==='mano';pagina('attesa');}
  else if(x.startsWith('err ')){if(D.on) return chiudi('Collegamento perso');const t=ERRORI[x.slice(4)]||ERRORI.rete;filo.chiudi();pagina('scelta',t);}});
D.ospitaPartita=()=>{pagina('prepara');D.collega(filoProgramma(),{ospita:true});alProgramma('ospita');};
D.entraPartita=t=>{const c=String(t||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(c.length!==12) return pagina('scelta','Il codice è di 12 lettere e numeri');pagina('cerca');D.collega(filoProgramma(),{ospita:false});alProgramma('entra '+c);};
D.annulla=()=>{if(D.on) manda({k:'lascia'});const f=filo;D.on=false;D.stato='fermo';D.amico=null;setTimeout(()=>{if(f&&f===filo&&!D.on&&D.stato==='fermo') f.chiudi();},120);pagina('scelta');};

// ================= PANNELLO: ospita, entra, stanza =================
let aperta=false,pag='';const box=el('duBox');
css.textContent+=`#duBox{position:fixed;inset:0;z-index:9600;display:none;align-items:center;justify-content:center;background:rgba(6,8,11,.72);backdrop-filter:blur(5px);font:500 18px "Saira Semi Condensed",sans-serif;color:#e9edf2}
#duBox .q{width:min(560px,92vw);max-height:94vh;overflow:auto;box-sizing:border-box;background:linear-gradient(160deg,#151b22,#0c1015);border-left:5px solid #ffb02e;padding:24px 30px 26px;box-shadow:0 18px 60px rgba(0,0,0,.6);outline:0}
#duBox h2{margin:0;font:600 44px/1 "Teko",sans-serif;letter-spacing:.5px;color:#fff}#duBox .s{color:#9fabb8;margin:0 0 16px;font-size:16px}#duBox .avv{background:rgba(255,120,90,.14);border-left:3px solid #ff8a6a;padding:8px 12px;margin:0 0 14px;color:#ffd9cf}
#duBox button{font:600 19px "Saira Semi Condensed",sans-serif;color:#fff;background:#242c36;border:2px solid #3a4552;padding:10px 18px;cursor:pointer}#duBox button:hover,#duBox button:focus-visible{border-color:#ffb02e;outline:0}
#duBox button.p{background:#ffb02e;border-color:#ffb02e;color:#14100a}#duBox button.p:hover,#duBox button.p:focus-visible{background:#ffc45c;border-color:#fff}#duBox button:disabled{opacity:.45;cursor:default}
#duBox .g{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 14px}#duBox .g>*{flex:0 0 auto}#duBox .g .l{flex:1 1 auto}#duBox label.n{display:block;color:#9fabb8;font-size:15px;margin:0 0 5px}
#duBox input[type=text],#duBox select{font:600 20px "Saira Semi Condensed",sans-serif;color:#fff;background:#0a0d11;border:2px solid #3a4552;padding:9px 12px;box-sizing:border-box;width:100%}#duBox input:focus,#duBox select:focus{border-color:#ffb02e;outline:0}
#duBox .cod{font:600 62px/1 "Teko",sans-serif;letter-spacing:5px;white-space:nowrap;color:#ffb02e;margin:4px 0 8px;user-select:all}#duBox #duCod{text-transform:uppercase;letter-spacing:3px;font:600 28px/1.1 "Teko",sans-serif;width:260px;text-align:center}
#duBox .a{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0 0 16px}#duBox .a button{padding:8px 4px;font-size:16px}#duBox .a .on{border-color:#ffb02e;background:#3a2c12}
#duBox .due{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:center;margin:0 0 16px;text-align:center}#duBox .due b{display:block;font:600 30px/1.05 "Teko",sans-serif;color:#fff;overflow-wrap:anywhere}#duBox .due i{font:600 26px "Teko",sans-serif;color:#ffb02e;font-style:normal}
#duBox .q{scrollbar-width:thin;scrollbar-color:#ffb02e66 transparent}
@media(max-height:820px){#duBox .q{padding:14px 26px 16px;max-height:98vh}#duBox h2{font-size:34px}#duBox .s{margin-bottom:8px;font-size:15px}#duBox .avv{margin-bottom:8px;padding:5px 10px;font-size:16px}#duBox button{padding:7px 16px;font-size:17px}#duBox .a{margin-bottom:10px}#duBox .a button{padding:5px 4px;font-size:15px}#duBox .g{margin-bottom:9px}#duBox input[type=text],#duBox select{padding:6px 10px;font-size:18px}#duBox hr{margin-bottom:9px!important}#duBox .due{margin-bottom:9px}#duBox .cod{font-size:54px}}
#duBox .duo{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:0 0 14px}#duBox .dx{text-align:right;color:#ffd25c}#duBox .reg{list-style:none;margin:0 0 14px;padding:0}#duBox .reg li{display:flex;justify-content:space-between;gap:14px;padding:7px 0;border-top:1px solid #2b3540}#duBox .reg span{color:#9fabb8}
#duBox hr{border:0;border-top:1px solid #2b3540;margin:4px 0 16px}#duBox .ok{display:inline-flex;gap:8px;align-items:center;cursor:pointer}#duBox .ok input{width:20px;height:20px;accent-color:#ffb02e}`;
// (i tasti battuti qui non arrivano al menu che sta sotto)
for(const t of ['keydown','keyup','keypress']) box.addEventListener(t,e=>{e.stopPropagation();if(t==='keydown'&&e.code==='Escape'){e.preventDefault();if(!e.repeat) indietro();}if(t==='keydown'&&e.code==='Enter'&&e.target.id==='duCod') azione('entra');});
addEventListener('keydown',e=>{if(aperta&&!VKB.open&&!box.contains(e.target)&&!/^F\d/.test(e.code)){e.stopImmediatePropagation();const q=box.querySelector('.q');if(q) q.focus();}},true);
E(`titleConfirm=(function(o){return function(){if(window.__DUELLO.aperta()) return;return o.apply(this,arguments);};})(titleConfirm)`);
D.aperta=()=>aperta;
const auto4=()=>'<label class="n">La tua auto</label><div class="a">'+G.CARS.map(c=>`<button data-a="auto" data-v="${c.id}" class="${c.id===G.curCarId?'on':''}">${html(G.carName(c.id))}</button>`).join('')+'</div>';
function pagina(p,avv){pag=p;aperta=true;box.style.display='flex';const A=avv?`<div class="avv">${html(avv)}</div>`:'';let h='<h2>Sfida un amico</h2>';
  if(p==='scelta') h+=`<p class="s">Due PC, la stessa pista, il via insieme.</p>${A}<label class="n" for="duNome">Il tuo nome</label><div class="g"><input type="text" id="duNome" maxlength="16" class="l" autocomplete="off" value="${html(G.pilotName||'')}"></div>${auto4()}
    <div class="g"><button class="p l" data-a="ospita">Ospita una partita</button></div><hr><label class="n" for="duCod">Hai un codice?</label><div class="g"><input type="text" id="duCod" maxlength="16" autocomplete="off" spellcheck="false" value="${html(D.invitato||'')}"><button class="p" data-a="entra">Entra</button><span class="l"></span><button data-a="chiudi">Indietro</button></div>`;
  else if(p==='attesa') h+=`<p class="s">Manda questo codice al tuo amico: lo scrive in «Hai un codice?».</p>${A}<div class="cod" data-noi18n="1">${D.codice}</div>${D.aMano?'<div class="avv">Il router non ha aperto la porta da solo. Se il tuo amico non riesce a entrare, accendi l\'UPnP nel router oppure apri a mano la porta 47815 (TCP e UDP) verso questo PC.</div>':''}<p class="s">Dal codice si ricava il tuo indirizzo internet: dallo solo agli amici.</p><div class="g"><button class="p" data-a="copia">Copia il codice</button><span class="l">In attesa dell'amico…</span><button data-a="annulla">Annulla</button></div>`;
  else if(p==='prepara') h+=`<p class="s">Preparo la stanza e chiedo al router di aprire la porta…</p><div class="g"><span class="l"></span><button data-a="annulla">Annulla</button></div>`;
  else if(p==='cerca') h+=`<p class="s">Mi collego al tuo amico…</p><div class="g"><span class="l"></span><button data-a="annulla">Annulla</button></div>`;
  else if(p==='vecchio') h+=`<p class="s">Per la sfida serve il programma nuovo. Scaricalo una volta sola da qui e installalo sopra quello che hai: partite e record restano.</p><div class="avv" data-noi18n="1">github.com/KarmaTV80/dust-and-motors-racer/releases/latest</div><div class="g"><span class="l"></span><button data-a="chiudi">Indietro</button></div>`;
  else if(p==='stanza'){const a=D.amico,io=html(G.pilotName||'Tu');h+=`<p class="s">Collegati! 🔒 Linea cifrata</p>${A}<div class="due"><div><b data-noi18n="1">${io}</b><span>${html(G.carName(G.curCarId))}</span></div><i>VS</i><div><b data-noi18n="1">${html(a.nome)}</b><span>${html(G.carName(a.auto))}</span></div></div>${auto4()}`;
    const lui=D.inGioco&&D.doveLui!=='stanza'?{gara:' sta ancora correndo…',replay:' sta guardando il replay…',risultato:' sta guardando il risultato…'}[D.doveLui]:'',coda=(D.inGioco&&D.esito.io&&G.stageDone?'<button data-a="risultato">← Risultato</button>':'')+'<button data-a="annulla">Esci</button>';
    const opz=(L,v)=>L.map(([k,n])=>`<option value="${k}" ${k===v?'selected':''}>${html(n)}</option>`).join('');
    h+=ospita?`<div class="duo"><div><label class="n" for="duPista">Pista</label><select id="duPista">${opz(PISTE.map(c=>[c,G.COURSES[c].name]),D.pista)}</select></div>
      <div><label class="n" for="duCam">Telecamera</label><select id="duCam">${opz([['libera','Libera scelta'],...G.CAMS.map(c=>[c.id,c.label])],D.regole.camera)}</select></div></div>
      <div class="g"><label class="ok"><input type="checkbox" id="duCont" ${D.regole.contatto?'checked':''}> Contatto e danni</label>${lui?`<span class="l dx">${html(a.nome+lui)}</span>`:''}</div><div class="g"><button class="p l" data-a="via" ${lui?'disabled':''}>Si parte!</button>${coda}</div>`
      :`<ul class="reg"><li><span>Pista</span><b>${html((G.COURSES[D.pista]||G.COURSES[21]).name)}</b></li><li><span>Contatto e danni</span><b>${D.regole.contatto?'sì':'no'}</b></li><li><span>Telecamera</span><b>${html(camNome(D.regole.camera))}</b></li></ul><div class="g"><span class="l">${html(lui?a.nome+lui:a.nome+' sceglie la pista e dà il via…')}</span>${coda}</div>`;}
  // l'amico è uscito a gara cominciata
  else if(p==='uscito') h+=`${A}<p class="s">La sfida finisce qui.</p><div class="g"><button class="p l" data-a="menu">Menu principale</button>${D.salvabile?'<button data-a="salva">💾 Salva replay</button>':''}</div>`;
  const fuoco=document.activeElement&&document.activeElement.id;box.innerHTML='<div class="q" tabindex="-1">'+h+'</div>';(document.getElementById(fuoco)||box.querySelector('.q')).focus();}
function nascondi(){aperta=false;tastiPresi();box.style.display='none';}
function stanza(){if(aperta) pagina('stanza');}
function nome(){const i=document.getElementById('duNome');if(i){const n=testo(i.value,16);if(n) G.pilotName=n;}if(!G.pilotName) G.pilotName='Pilota';}
function azione(a,v){
  if(a==='ospita'){nome();D.pista=D.pista||21;D.ospitaPartita();}
  else if(a==='entra'){nome();D.invitato=document.getElementById('duCod').value;D.entraPartita(D.invitato);}
  else if(a==='annulla'){if(D.inGioco) alMenu();else D.annulla();}   // (dalla pista: al menu, e lì la sfida si chiude, vedi D.prima)
  else if(a==='menu') alMenu();
  else if(a==='risultato'){nascondi();sono('risultato');tastoRiv();risultato();}
  else if(a==='salva'){const b=box.querySelector('[data-a="salva"]');b.disabled=true;G.repSalva().then(e=>{b.textContent=e?'⚠ '+e:'✓ Replay salvato';});}
  else if(a==='chiudi'){nome();nascondi();}
  else if(a==='auto'){nome();const c=document.getElementById('duCod');if(c) D.invitato=c.value;G.setCar(v);G.savedCarId=v;if(D.on) manda({k:'auto',auto:v,colore:G.carVar[v]});pagina(pag);}
  else if(a==='copia'){const b=box.querySelector('[data-a="copia"]');(navigator.clipboard?navigator.clipboard.writeText(D.codice):Promise.reject()).then(()=>{b.textContent='Copiato ✓';},()=>{});}
  else if(a==='via'&&D.amico){leggiRegole();D.gara(D.pista);}
}
// (chi ospita cambia pista, telecamera o contatto: l'amico lo vede subito nella sua stanza)
function leggiRegole(){const p=document.getElementById('duPista');if(!p) return;D.pista=+p.value;D.regole={contatto:document.getElementById('duCont').checked,camera:document.getElementById('duCam').value};}
box.addEventListener('change',e=>{if(/^du(Pista|Cam|Cont)$/.test(e.target.id)&&D.on){leggiRegole();diRegole();}});
// (Esc o B: indietro; dalla stanza aperta dopo una gara si torna al risultato, mai fuori per sbaglio)
const indietro=()=>{if(pag==='stanza'&&D.inGioco){if(box.querySelector('[data-a="risultato"]')) azione('risultato');}else azione(pag==='uscito'?'menu':pag==='scelta'||pag==='vecchio'?'chiudi':'annulla');};
box.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b) azione(b.dataset.a,b.dataset.v);});
// joypad nel pannello: croce o stick per muoversi, A conferma, B indietro; sul nome e sul codice A apre la tastiera a schermo
const prima={},tastiPresi=()=>{for(const k of ['su','giu','sx','dx','a','b']) prima[k]=true;};
D.joypad=gp=>{const on=i=>!!gp.buttons[i]&&(gp.buttons[i].value>.5||gp.buttons[i].pressed),ay=gp.axes[1]||0,ax=gp.axes[0]||0,S={su:on(12)||ay<-.6,giu:on(13)||ay>.6,sx:on(14)||ax<-.6,dx:on(15)||ax>.6,a:on(0),b:on(1)};
  const nuovo=k=>S[k]&&!prima[k];if(nuovo('su')) sposta(0,-1);if(nuovo('giu')) sposta(0,1);if(nuovo('sx')) sposta(-1,0);if(nuovo('dx')) sposta(1,0);if(nuovo('a')) premi();if(nuovo('b')) indietro();Object.assign(prima,S);};
const tasti=()=>[...box.querySelectorAll('button:not(:disabled),input,select')];
function sposta(x,y){const L=tasti(),q=document.activeElement;if(!L.includes(q)){if(L[0]) (box.querySelector('button.p')||L[0]).focus();return;}
  if(x&&q.tagName==='SELECT'){const i=Math.max(0,Math.min(q.options.length-1,q.selectedIndex+x));q.selectedIndex=i;q.dispatchEvent(new Event('change',{bubbles:true}));return;}
  const c=e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,r];},[qx,qy]=c(q);let m=null,bs=1e9;
  const qr=c(q)[2];for(const e of L){if(e===q) continue;const [ex,ey,r]=c(e),d=x?(ex-qx)*x:Math.round((ey-qy)*y/12)*12,l=x?Math.abs(ey-qy):Math.max(0,r.left-qr.right,qr.left-r.right);if(d<8||x&&l>30) continue;const v=d+l*(x?1:.35);if(v<bs){bs=v;m=e;}}if(m) m.focus();}
function premi(){const q=document.activeElement;if(!tasti().includes(q)) return sposta(0,1);if(q.tagName==='INPUT'&&q.type==='text') D.tastiera(q,()=>q.focus());else if(q.tagName==='SELECT') sposta(0,1);else q.click();}
const VKB=E('VK'),apriTastiera=E(`((i,f)=>vkOpen(i,i.id==='duCod'?14:16,f))`);
// (la tastiera a schermo sta dentro il menu, sotto al pannello: finché è aperta il pannello si nasconde)
D.tastiera=(i,f)=>{box.style.visibility='hidden';apriTastiera(i,f);const t=setInterval(()=>{if(VKB.open) return;clearInterval(t);box.style.visibility='';i.focus();},50);};
E(`padTitleInput=(function(o){return function(gp){if(window.__DUELLO.aperta()&&!VK.open){window.__DUELLO.joypad(gp);padPrev.a=padPrev.b=padPrev.menu=true;return;}return o(gp);};})(padTitleInput)`);
// (frecce della tastiera: come il joypad, tranne dentro un testo)
box.addEventListener('keydown',e=>{const d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.code];if(!d||d[0]&&/^(INPUT|SELECT)$/.test(e.target.tagName)||e.target.tagName==='SELECT') return;e.preventDefault();sposta(...d);});
// (dal menu principale, vedi titleAction 'sfida'; un programma vecchio non risponde: va riscaricato una volta)
D.apri=()=>{pagina('scelta');const b=box.querySelector('button.p');if(b) b.focus();if(APP&&!programmaOk){alProgramma('?');setTimeout(()=>{if(!programmaOk&&aperta) pagina('vecchio');},1500);}};
if(APP) alProgramma('?');
})();
