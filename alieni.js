// Dust & Motors - PROVA dell'inseguimento alieno della terza run (solo in locale: http://localhost:<porta>/?alieni)
// Due navicelle (gioco/navicelle.js) inseguono l'auto in uno stage a scelta, a terra o in volo, e le sparano contro.
// Ogni colpo si annuncia: la navicella carica (fulmini attorno, bagliore, fischio) e a terra compare l'ombra rossa del punto
// dove cadrà; quando parte, l'ombra si ferma lì. Il colpo è mirato dove l'auto sarà: uscendo dall'ombra si schiva.
// Barra della salute in basso; sotto il 50% l'auto fuma, sotto il 25% brucia; a zero esplode e lo stage riparte.
// Parte dei colpi cade apposta accanto all'auto (sfiora, non tocca se si resta in traiettoria): tensione senza danno.
// Gallerie: rifugio. Dentro l'auto non può essere colpita; le navi aspettano fuori e sparano sulla strada davanti agli imbocchi. Telecamere: solo «Inseguimento lontano» e «Inseguimento».
// Il pilota della prova è «karmatest»: niente classifiche né record. Pannello: tasto H lo nasconde.
(function(){
// (dal 09-12-2026 il modulo è anche nel gioco vero: inseguimento della terza run e scena di fine seconda run. Il pannello di prova,
//  il confronto suoni e le registrazioni dell'audio solo in locale con ?alieni — TEST)
if(!window.__GAME) return;
const TEST=/[?&]alieni\b/.test(location.search)&&/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const T=window.THREE,E=s=>window.__GAME.eval(s),VERS=new URL(document.currentScript.src).search;   // (VERS: ?v= della versione, la stessa per navicelle.js)
let G=null,N=null;
const CH={on:false,hp:100,dead:0,t:0,bolts:[],marks:[],ships:[],portals:[],fx:[],startPortal:null,cam0:null,cp:0,grace:0,hitFx:0,lastCharge:-9,carArc:null,carArcT:0};
// ================= DIFFICOLTÀ: TUTTI I VALORI QUI =================
// (ribilanciata 11-12-2026, richiesta dell'utente: «dopo i primi stage diventa difficile arrivare alla fine, deve essere più
//  progressiva; difficile verso la fine ma non impossibile», «più colpi verso l'auto ma che le vadano vicino», niente più
//  colpi della madre allo scenario.) Ogni voce [primo stage, ultimo stage]; in mezzo si passa con t^CURVA (t = 0 al 1° stage,
//  1 al 15°): con CURVA 1 la salita è regolare; con CURVA > 1 gli stage centrali restano vicini ai primi, < 1 salgono prima.
// 12-12-2026, partita vera dell'utente coi valori di allora: 30% dei colpi mirati a segno, mai in pericolo, «mi è bastato correre».
// 15-12-2026 (approvato dall'utente: «ombra ferma e salita più regolare»): il colpo punta dove sarà l'auto SEGUENDO LA STRADA
//  (prima in linea retta: nelle curve mancava da solo) e l'ombra si ferma poco prima dello sparo: chi tira dritto viene colpito,
//  chi si sposta si salva. Misure prima/dopo in PASSAGGIO-SESSIONE.md; strumento strumenti/alieni_misure/stage_interi.js.
// Lo stesso livello vale per la terza run (a terra), la quarta (in volo) e il Time Attack con gli alieni.
const DIFF={
  CURVA:0.8,
  colpi:[38,50],         // colpi tirati in uno stage (le due navi insieme, «accanto» compresi); la cadenza esce da qui e da «tempi»,
                         // così stage corti e lunghi, veloci e tortuosi, salgono regolari
  tempi:{16:144,17:151,18:138,19:165,20:100,21:132,22:158,23:162,24:125,25:200,28:169,14:241,26:159,27:142,15:265},   // secondi per stage (misurati)
  madre:[1.4,1.2],       // la madre spara ogni «ogni» × questo
  accanto:[0.4,0.25],  // quota di colpi che cadono apposta accanto all'auto: si vedono e scuotono, toccano solo se ci si sposta sopra
  accantoDist:[1.0,1.8], // quanto fuori dal cerchio cadono, oltre il raggio del colpo (min, max)
  carica:[1.5,1.35],     // secondi di carica: l'ombra rossa si vede da subito e segue l'auto
  scampo:[1.6,1.45],     // secondi per scansarsi: l'ombra si FERMA così tanto prima dell'arrivo del colpo (carica che resta + volo),
                         // uguale per le due navi e a ogni distanza; chi tira dritto viene colpito, chi si sposta o frena si salva
  errore:[1.4,0.8],      // errore di mira dei colpi veri (raggio massimo attorno al punto previsto)
  velocita:[36,56],      // velocità del proiettile (la madre ×0,85)
  dannoS:[6,7],          // danno di un colpo dell'esploratrice (% di salute)
  dannoM:[10,11],        // danno di un colpo della madre
  coppia:[0.12,0.35],    // probabilità che l'altra nave spari insieme (con l'ombra spostata di lato: resta sempre un'uscita)
  riparazione:15,        // salute ridata a ogni controllo in uno stage di lunghezza normale…
  stageRif:1900,         // …(punti del percorso); negli stage più lunghi (12° e 15°, quasi il doppio, sempre 4 controlli) di più, in proporzione
  lunghi:{14:1.2,15:1.15}, // (12° e 15°: quasi il doppio di strada e riparazioni doppie: un po' di colpi in più degli altri)
  urti:8,                // salute tolta da un urto: (forza − 0,3) × questo
  assedio:0.5,           // auto al coperto in galleria (anche ferma): le navi restano fuori dall'imbocco più vicino e sparano
                         // sulla strada appena fuori, ogni «ogni» × questo; quei colpi non toccano mai l'auto
  assedioDist:[2.5,14]   // quanto fuori dall'imbocco cadono (min, max)
};
const P={level:1,every:4,err:1.6,vb:43,charge:1,dmgS:7,dmgM:16,mother:true,crash:true,repair:true,god:false,course:16,fly:false};
function levelSet(L){const t=Math.pow((L-1)/14,DIFF.CURVA),f=k=>DIFF[k][0]+(DIFF[k][1]-DIFF[k][0])*t;P.level=L;
  P.mother_k=+f('madre').toFixed(2);
  P.every=+((DIFF.tempi[P.course]||150)*(1+1/P.mother_k)/(f('colpi')*(DIFF.lunghi[P.course]||1))*0.8).toFixed(1);   // (0,8: parte del tempo non possono sparare: gallerie, manovre)
  P.scampo=+f('scampo').toFixed(2);P.near=+f('accanto').toFixed(2);P.err=+f('errore').toFixed(1);P.vb=Math.round(f('velocita'));
  P.charge=+f('carica').toFixed(2);P.dmgS=Math.round(f('dannoS'));P.dmgM=Math.round(f('dannoM'));P.volley=+f('coppia').toFixed(2);}
levelSet(1);
// (contatori per misurare la difficoltà: colpi tirati all'auto, a segno, danni, auto distrutte; __ALIENI.stats)
const ST={t:0,shots:0,hits:0,near:0,nearHits:0,siege:0,dmg:0,bump:0,deaths:0,rep:0};

// ---- avvio: aspetta il gioco, poi i modelli ----
const boot=()=>{
  try{G=E(`({get running(){return running},get paused(){return paused},get countdownT(){return countdownT},get finishing(){return finishing},
    get stageDone(){return stageDone},get car(){return car},carGroup,camera,scene,get wps(){return wps},get lastIdx(){return lastIdx},set lastIdx(v){lastIdx=v},carWorldVel,heliFloor,
    terrainMeshAt,groundAt,emitParticle,SMOKE_FX,FIRE_FX,SPARK_FX,BLAST_FX,CHUNK_FX,RING_FX,engineBay,startEngineFail,fsMsg,rumble,
    get audioCtx(){return audioCtx},get sfxBus(){return sfxBus},get reverb(){return reverb},S3,STEP,get camShake(){return camShake},set camShake(v){camShake=v},get course(){return course},flying,
    get ENGINE_FAIL(){return ENGINE_FAIL},startTimeAttack,get camMode(){return camMode},set camMode(v){camMode=v},get CRASH(){return CRASH},get cpIdx(){return cpIdx},
    titleOpen,COURSES,COURSE_ORDER,get carModels(){return carModels},get HUM(){return HUM},get crowdShadow(){return crowdShadow},get crowdAud(){return crowdAud},
    get finishGate(){return finishGate},get stage(){return stage},get careerRun(){return careerRun},get finishIdx(){return finishIdx},get START_I(){return START_I},KMH,get elapsed(){return elapsed},fmtTime,carName,get curCarId(){return curCarId},engDuck,get rpm(){return rpm},set rpm(v){rpm=v},set throttleS(v){throttleS=v},IDLE_RPM,RED_RPM,crewMeshesOf,crewSeatsEmpty,crewAddMocap,crowdPass,get CROWD_BLOCK(){return CROWD_BLOCK},CREW_CLIPS,get people(){return people},finPC,FIN_PAL,finTitolo,SEQ_WU,get SEQ(){return SEQ},get TOTAL_STAGES(){return TOTAL_STAGES},renderer,sfxAudible,get rpm(){return rpm},set countdownT(v){countdownT=v},COUNT_TOTAL,get startGate(){return startGate},zoneK,get FIELD_ZONES(){return FIELD_ZONES},get stageSurface(){return stageSurface},SURFACES,groundPaveAt,get masterGain(){return masterGain},applyAudioMutes,get FAUNA(){return FAUNA},faunaHeliSound,setPilot(n){pilotName=n},get pilot(){return pilotName},set FLY(v){FLY_FORCE=v},set FIN_FLY(v){FIN_FLY=v},
    get treesList(){return treesList},get propsList(){return propsList},
    get groundMesh(){return groundMesh},BIRD_TREE_H,TUN_CROWN,get rec(){return rec},get recT(){return recT},get replayMode(){return replayMode},get replayT(){return replayT},dt:0})`);}
  catch(e){setTimeout(boot,500);return;}
  if(!window.__dmBootDone){setTimeout(boot,500);return;}
  // (sfxImpact è chiamato a ogni urto: con «gli urti tolgono salute» acceso toglie salute in proporzione alla forza)
  E(`sfxImpact=(function(o){window.__ALIENI_IMPACT=o;return function(s,k){if(window.__ALIENI&&window.__ALIENI.on) window.__ALIENI.bumpHit(s,k);return o.apply(this,arguments);};})(sfxImpact)`);
  // (durante l'inseguimento il tasto telecamera alterna solo le due inquadrature da cui si vedono navicelle e colpi)
  // (negli stage con gli alieni niente pubblico né voci del pubblico: uccelli, elicottero e costa continuano; nel Time Attack c'è solo
  //  quello dell'arrivo, vedi PUB_ARRIVO nel gioco)
  E(`updateSpectators=(function(o){return function(dt){const A=window.__ALIENI;if(A&&(A.on||A.rpOn)&&!PUB_ARRIVO){faunaUpdate(dt);coastUpdate(dt);A.crowdOff();return;}return o(dt);};})(updateSpectators)`);
  // (al traguardo niente rallentamento né riquadro di fine tappa: si entra nel portale e si passa allo stage dopo)
  E(`beginFinish=(function(o){return function(){const A=window.__ALIENI;if(A&&A.on){if(A.isLast()&&careerRun===3&&gameMode==='career'){stageDone=true;stageTimes.push(elapsed);A.raggioStart();return;}if(A.isLast()){A.careerEnd();return o();}stageDone=true;stageTimes.push(elapsed);A.portalFinish();return;}return o();};})(beginFinish)`);
  // (inquadratura della partenza lanciata: dopo la camera del gioco, prima del disegno)
  E(`seqWorldFrame=(function(o){return function(dt){o(dt);const A=window.__ALIENI;if(A&&A.on) A.camHook();};})(seqWorldFrame)`);
  // (scena d'arrivo nella cerimonia di fine seconda run: le inquadrature degli alieni al posto di quella dello sblocco)
  E(`finSeq=(function(o){return function(posti,sblocco){const s=o(posti,sblocco);const A=window.__ALIENI;if(sblocco===2&&A&&A.finScene) A.finScene(s);return s;};})(finSeq)`);
  E(`finAct=(function(o){return function(S,a){const A=window.__ALIENI;if(/^al_/.test(a)&&A){S.finFase='alieni';A.finAct(S,a);return;}return o(S,a);};})(finAct)`);
  // (dopo il boato della scena niente più applausi né cori: il pubblico è scappato; e nelle tappe con gli alieni il pubblico non c'è)
  E(`crowdAudio=(function(o){return function(dt){const A=window.__ALIENI;if(A&&(A.crowdMute||(A.on||A.rpOn)&&!PUB_ARRIVO)){if(crowdAud&&audioCtx) for(const g of [crowdAud.cheer,crowdAud.applause]) if(g&&g.gain.value>0.001) g.gain.setTargetAtTime(0,audioCtx.currentTime,0.3);return;}return o(dt);};})(crowdAudio)`);
  // (nella fuga della scena lo sterzo lo decide la traiettoria: ruote, volante e mani del pilota la seguono)
  E(`animateCar=(function(o){return function(dt){const A=window.__ALIENI;if(A&&A.steerOv!=null) steerAng=A.steerOv;return o(dt);};})(animateCar)`);
  E(`finFrame=(function(o){return function(S,dt){o(S,dt);const A=window.__ALIENI;if(A&&S.alT0!=null) A.finFrame(S,dt);};})(finFrame)`);
  E(`cycleCamera=(function(o){return function(){if(window.__ALIENI&&window.__ALIENI.on){camMode=camMode==='far'?'chase':'far';fsMsg('🎥 '+CAMS.find(c=>c.id===camMode).label,1200);return;}o();};})(cycleCamera)`);
  const navi=n=>import('./navicelle.js'+VERS+(n?'&r='+n:'')).catch(()=>new Promise(r=>setTimeout(r,Math.min(5000,400*2**n))).then(()=>navi(n+1)));   // (rete assente: si ritenta)
  navi(0).then(m=>{N=m.alienShips(T);
    CH.ships=[{g:N.scout,k:'scout',cd:0,ch:-1,pos:new T.Vector3(),vel:new T.Vector3(),tp:new T.Vector3(),yaw:0,ph:0,side:1,mode:'in',mt:0},
              {g:N.mother,k:'mother',cd:0,ch:-1,pos:new T.Vector3(),vel:new T.Vector3(),tp:new T.Vector3(),yaw:0,ph:2,side:-1,mode:'in',mt:0}];
    // (il gioco non ha un ambiente per i riflessi della scena: le auto ne hanno uno loro. Le navicelle usano lo stesso, se no il
    //  metallo dello scafo viene nero)
    let env=null;G.carGroup.traverse(o=>{if(!env&&o.isMesh&&o.material&&o.material.envMap) env=o.material.envMap;});
    for(const s of CH.ships){s.g.visible=false;s.g.traverse(o=>{if(o.isMesh){o.castShadow=true;const m=o.material;if(env&&m&&m.isMeshStandardMaterial&&!m.envMap){m.envMap=env;m.needsUpdate=true;}}});G.scene.add(s.g);
      s.arc=arcsNew(s.k==='mother'?14:10,10);s.g.add(s.arc.mesh);
      // (ingombro dello scafo, per i fulmini che lo avvolgono)
      s.g.position.set(0,0,0);s.g.rotation.set(0,0,0);s.g.updateMatrixWorld(true);const bb=new T.Box3();s.g.traverse(o=>{if(o.isMesh&&o!==s.arc.mesh) bb.expandByObject(o);});
      s.ext=bb.getSize(new T.Vector3()).multiplyScalar(0.5);s.ctr=bb.getCenter(new T.Vector3());}
    CH.carArc=arcsNew(15,9);G.carGroup.add(CH.carArc.mesh);
    panel();});
};
setTimeout(boot,800);

// ---- pannello ----
const SL=['level','every','near','charge','scampo','err','vb','dmgS','dmgM','volley'],CB=['mother','crash','repair','god'];
function panel(){
  const st=document.createElement('style');st.textContent=`#alP{position:fixed;left:12px;top:120px;width:270px;background:rgba(14,16,22,.9);color:#e8eaf2;font:13px "Saira Semi Condensed",sans-serif;
    border-radius:10px;padding:10px 12px;z-index:99999;box-sizing:border-box;border:1px solid #3c2a4a}
    #alP h3{margin:0 0 4px;font:600 21px "Teko",sans-serif;color:#ff6fa0;letter-spacing:.5px}#alP .info{color:#aab;font-size:12px;margin:3px 0 6px}
    #alP button,#alP select{background:#2a2433;color:#eee;border:1px solid #5a4870;border-radius:6px;padding:4px 8px;margin:2px;font:inherit;cursor:pointer}
    #alP button.on{background:#ff6fa0;color:#140c14;border-color:#ffb3cc}#alP button.go{background:#6b2a48;border-color:#ff6fa0}
    #alP .sl{display:grid;grid-template-columns:108px 1fr 36px;align-items:center;gap:4px;margin:2px 0}#alP .sl input{width:100%;margin:0}#alP .sl span:last-child{text-align:right;color:#ccb}
    #alP label{display:block;margin:2px 0}#al_board{margin-top:6px;border-top:1px solid #3c2a4a;padding-top:5px;font-size:12px}
    #al_board b{color:#ff6fa0;font:600 16px "Teko",sans-serif;letter-spacing:.4px}#al_board table{width:100%;border-collapse:collapse}#al_board td{padding:1px 3px}
    #al_board tr.me td{color:#ffd25c}#al_board td.t{text-align:right;font-variant-numeric:tabular-nums}
    #alHP{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);width:300px;z-index:9000;pointer-events:none;display:none;font:600 15px "Saira Semi Condensed",sans-serif;color:#fff;text-shadow:0 1px 3px #000}
    #alHP .bar{height:14px;border-radius:7px;background:rgba(0,0,0,.55);border:2px solid rgba(255,255,255,.75);overflow:hidden;margin-top:2px}
    #alHP .fill{height:100%;width:100%;background:#5cd65c;transition:width .25s}#alHP .row{display:flex;justify-content:space-between}
    #alBk{position:fixed;left:50%;bottom:70px;transform:translateX(-50%);z-index:9001;pointer-events:none;opacity:0;font:700 26px "Teko",sans-serif;letter-spacing:2px;color:#ff3d6a;text-shadow:0 0 12px #ff3d6a,0 2px 3px #000}
    #alTele{position:fixed;inset:0;pointer-events:none;z-index:9500;opacity:0;background:radial-gradient(circle at 50% 50%,#fff 0%,#ffd6ea 25%,#ff4d86 55%,#3a0a2a 100%)}
    #alFl{position:fixed;inset:0;pointer-events:none;z-index:8999;box-shadow:inset 0 0 160px 40px rgba(255,40,80,.9);opacity:0}`;
  document.head.appendChild(st);
  // (salute, lampo rosso, teletrasporto, avviso «da dietro»: anche nel gioco vero)
  const hp=document.createElement('div');hp.id='alHP';hp.innerHTML='<div class="row"><span>🛡 Auto</span><span id="alHPv">100%</span></div><div class="bar"><div class="fill" id="alHPf"></div></div>';document.body.appendChild(hp);
  const fl=document.createElement('div');fl.id='alFl';document.body.appendChild(fl);
  const te=document.createElement('div');te.id='alTele';document.body.appendChild(te);
  const bk=document.createElement('div');bk.id='alBk';bk.textContent='▼ DA DIETRO ▼';document.body.appendChild(bk);
  if(!TEST) return;
  const d=document.createElement('div');d.id='alP';
  const opts=G.COURSE_ORDER.map(c=>`<option value="${c}"${c===P.course?' selected':''}>${G.COURSES[c].name}</option>`).join('');
  const sl=(id,lbl,min,max,step)=>`<div class="sl"><span>${lbl}</span><input type="range" id="al_${id}" min="${min}" max="${max}" step="${step}"><span id="al_${id}v"></span></div>`;
  d.innerHTML=`<h3>🛸 Inseguimento · prova</h3><div class="info">Il gioco vero non cambia: pilota «karmatest», niente classifiche. H nasconde il pannello.</div>
    <select id="al_c">${opts}</select><br><button id="al_g" class="on">A terra</button><button id="al_f">In volo</button>
    ${sl('level','Livello (stage)',1,15,1)}${sl('every','Un colpo ogni (s)',1,8,0.1)}${sl('near','Colpi accanto',0,1,0.05)}${sl('charge','Carica (s)',0.4,2,0.05)}${sl('scampo','Per scansarsi (s)',0.5,3,0.05)}${sl('err','Errore di mira',0,5,0.1)}
    ${sl('vb','Velocità colpo',20,100,1)}${sl('dmgS','Danno esploratrice',1,40,1)}${sl('dmgM','Danno madre',2,60,1)}${sl('volley','Colpi in coppia',0,1,0.01)}
    <label><input type="checkbox" id="al_mother"> Anche la nave madre</label>
    <label><input type="checkbox" id="al_crash"> Gli urti tolgono salute</label>
    <label><input type="checkbox" id="al_repair"> Riparazione ai controlli (+${DIFF.riparazione})</label><label><input type="checkbox" id="al_god"> Invulnerabile (per guardare)</label>
    <div>🔊 <button id="al_s0">carica esploratrice</button><button id="al_s1">carica madre</button><button id="al_s2">sparo</button><button id="al_s3">esplosione</button><button id="al_s4">auto colpita</button></div>
    <div><button id="al_cmp">🎧 Confronto suoni</button></div>
    <button id="al_go" class="go">▶ Avvia lo stage</button><button id="al_scene">🎬 Fine seconda run</button><button id="al_scene1">🎬 Fine prima run</button><div class="info" id="al_st"></div><div id="al_board"></div>`;
  document.body.appendChild(d);
  const $=id=>document.getElementById(id);
  const sync=()=>{for(const k of SL){$('al_'+k).value=P[k];$('al_'+k+'v').textContent=P[k];}
    for(const k of CB) $('al_'+k).checked=P[k];$('al_g').classList.toggle('on',!P.fly);$('al_f').classList.toggle('on',P.fly);};
  for(const k of SL) $('al_'+k).oninput=e=>{const v=+e.target.value;if(k==='level') levelSet(v);else P[k]=v;sync();};
  for(const k of CB) $('al_'+k).onchange=e=>{P[k]=e.target.checked;};
  // (scegliendo lo stage il livello diventa la sua posizione nella carriera: la difficoltà cresce dal 1° al 15°)
  $('al_c').onchange=e=>{P.course=+e.target.value;levelSet(G.COURSE_ORDER.indexOf(P.course)+1);sync();boardDraw();};
  $('al_g').onclick=()=>{P.fly=false;sync();};$('al_f').onclick=()=>{P.fly=true;sync();};
  $('al_go').onclick=()=>start(false);
  $('al_scene').onclick=()=>sceneTest(2);$('al_scene1').onclick=()=>sceneTest(1);   // (fine seconda run: gli alieni; fine prima run: la cerimonia con l'auto che decolla e vola via)
  // (ascolto del suono di carica da solo, al centro e vicino)
  // (fuori gara il bus degli effetti del gioco è spento: per l'ascolto lo si accende un momento)
  const listen=f=>{if(!G.audioCtx) E('initAudio()');const A=G.audioCtx;if(!A) return;if(A.state==='suspended') A.resume();if(!G.running){G.sfxBus.gain.cancelScheduledValues(A.currentTime);G.sfxBus.gain.setValueAtTime(1,A.currentTime);G.sfxBus.gain.setValueAtTime(0,A.currentTime+2.5);}
    const at=G.camera.position.clone().add(_v.set(0,0,-18).applyQuaternion(G.camera.quaternion));f(at);};
  for(const k of [0,1]) $('al_s'+k).onclick=()=>listen(at=>{const sh=CH.ships[k],p0=sh.pos.clone();sh.pos.copy(at);chargeSound(sh,P.charge,0.4);sh.pos.copy(p0);});
  $('al_cmp').onclick=()=>soundCompare();
  $('al_s2').onclick=()=>listen(at=>shotSound(at,false));$('al_s3').onclick=()=>listen(at=>blastSound(at,1));$('al_s4').onclick=()=>listen(()=>carHitSound(false));
  // (i comandi del pannello non devono tenere il fuoco: le frecce servono a guidare)
  d.addEventListener('pointerup',()=>setTimeout(()=>{if(document.activeElement&&d.contains(document.activeElement)&&document.activeElement.tagName!=='SELECT') document.activeElement.blur();},0));
  d.addEventListener('change',()=>setTimeout(()=>document.activeElement&&document.activeElement.blur(),0));
  addEventListener('keydown',e=>{if(e.code==='KeyH'&&!e.repeat) d.style.display=d.style.display==='none'?'':'none';});
  sync();boardDraw();CH.sync=()=>{sync();boardDraw();};
}
// ---- classifica «Inseguimento alieno»: separata da tutte le altre, per stage (tempo, pilota, auto, livello, terra/volo, salute
// rimasta). Nella prova si salva a parte (dmInseguimentoAlieno) col nome vero del pilota, non «karmatest» ----
const BK='dmInseguimentoAlieno';
const boardGet=()=>{try{return JSON.parse(localStorage.getItem(BK)||'{}')||{};}catch(e){return {};}};
function boardAdd(){const B=boardGet(),L=B[P.course]||(B[P.course]=[]),e={n:(CH.pilot0!==undefined?CH.pilot0:G.pilot)||'Pilota',car:G.curCarId,t:+G.elapsed.toFixed(3),lv:P.level,fly:P.fly,hp:Math.round(CH.hp),d:Date.now(),id:Date.now()+'-'+Math.random()};
  L.push(e);L.sort((a,b)=>a.t-b.t);B[P.course]=L.slice(0,20);try{localStorage.setItem(BK,JSON.stringify(B));}catch(x){}
  const pos=B[P.course].findIndex(x=>x.id===e.id)+1;G.fsMsg('🛸 Inseguimento alieno · '+G.fmtTime(e.t)+(pos?' · '+pos+'° posto':''),4000);boardDraw(e.id);}
function boardDraw(me){const el=document.getElementById('al_board');if(!el) return;const L=(boardGet()[P.course]||[]).slice(0,5);
  el.innerHTML='<b>🏆 Inseguimento alieno · '+G.COURSES[P.course].name+'</b>'+(L.length?'<table>'+L.map((x,i)=>'<tr'+(x.id===me?' class="me"':'')+'><td>'+(i+1)+'.</td><td>'+x.n.replace(/</g,'&lt;')+'</td><td>'+G.carName(x.car)+(x.fly?' ✈':'')+'</td><td>L'+x.lv+'</td><td>'+x.hp+'%</td><td class="t">'+G.fmtTime(x.t)+'</td></tr>').join('')+'</table>':'<div class="info">Ancora nessun tempo.</div>');}

// ---- inizio e fine della prova ----
function start(flying){if(CH.career){careerRestart();return;}if(CH.ta){CH.dead=0;G.startTimeAttack(G.course);return;}   // (Time Attack con gli alieni: lo stesso stage da capo)
  chaseReset(flying,G.wps);
  if(G.pilot.trim().toLowerCase()!=='karmatest'){CH.pilot0=G.pilot;G.setPilot('karmatest');}
  G.FLY=P.fly;G.startTimeAttack(P.course);
  const st=document.getElementById('al_st');if(st) st.textContent=G.COURSES[P.course].name+(P.fly?' · in volo':' · a terra')+' · livello '+P.level;}
// stato dell'inseguimento all'inizio di uno stage (old = il percorso di prima: lo stage è pronto quando è cambiato)
function chaseReset(flying,old){if(SC.on) sceneEnd();G.carGroup.visible=true;G.carGroup.scale.setScalar(1);CH.warmed=false;CH.oldWps=old;CH.flyStart=!!flying;CH.ready=false;CH.tele=0;CH.startPortal=null;CH.portC=null;CH.camHold=0;portalsClear();
  if(CH.cam0===null) CH.cam0=G.camMode;
  clearAll();CH.on=true;CH.rec=false;CH.hp=100;CH.dead=0;CH.t=0;CH.lastCharge=-9;CH.cp=0;CH.grace=4;G.camMode='far';alsLoad();
  for(const s of CH.ships){engineKill(s);s.g.visible=false;s.arr=false;s.cd=2+Math.random()*2+(s.k==='mother'?2:0);s.ch=-1;s.g.userData.charge=0;s.br=-1;s.mf=1;s.vol=-1;s.off=0;s.nb=s.lk=s.sg=null;s.arc.mesh.visible=false;}
  CH.siege=null;
  document.getElementById('alHP').style.display='block';hpDraw();}
// ---- terza run della Storia, nel gioco vero (09-12-2026): a ogni stage l'inseguimento a terra, con la difficoltà dello stage
// (livello = numero dello stage). Come nella prova: al traguardo il portale e il tunnel, poi lo stage dopo parte lanciato dal
// portale; auto distrutta = lo stage riparte. All'ultimo stage niente portale: traguardo e cerimonia di fine run come sempre.
// Fra uno stage e l'altro non c'è il riquadro di fine tappa: la partita si salva da sola (una per pilota, «automatico») ----
function careerStage(){if(!N||!CH.ships.length){setTimeout(careerStage,300);return;}
  CH.career=true;CH.last=G.stage>=G.TOTAL_STAGES;P.course=G.course;P.fly=G.careerRun===4;levelSet(Math.max(1,Math.min(15,G.stage)));   // (quarta run: in volo)
  chaseReset(TUN.on,null);}   // (arrivati dal tunnel — portale o auto distrutta —: partenza lanciata dal portale; primo stage o partita ripresa: normale)
function careerNext(){E(`(()=>{saves=saves.filter(s=>!(s.auto&&s.pilot===pilotName&&s.run===careerRun));
  saves.push({id:Date.now()+'-'+Math.floor(Math.random()*1e6),name:(careerRun===4?'Quarta':'Terza')+' run · stage '+stage+' (automatico)',pilot:pilotName,run:careerRun,stage,times:stageTimes.slice(),car:curCarId,d:Date.now(),auto:true});writeSaves();
  LOADUI.run(()=>{loadStage(stage+1);running=true;beginCountdown();},stage+1,COURSE_ORDER[stage%COURSE_ORDER.length]);})()`);savedNote();}
// riquadro in basso «Partita salvata» (09-12-2026: fra uno stage e l'altro della terza e quarta run non c'è il riquadro di fine
// tappa e la partita si salva da sola): sopra il tunnel, 3 s
function savedNote(){let e=document.getElementById('alSaved');if(!e){e=document.createElement('div');e.id='alSaved';
    e.style.cssText='position:fixed;left:50%;bottom:6%;transform:translateX(-50%);z-index:2147483300;pointer-events:none;padding:.45em 1.1em;border-radius:.5em;background:rgba(9,17,20,.82);border-top:3px solid #ffcf5c;color:#eef2ec;font:600 clamp(15px,1.6vw,22px) "Saira Semi Condensed",sans-serif;opacity:0;transition:opacity .4s';
    e.innerHTML='💾 <span>Partita salvata</span>';document.body.appendChild(e);}
  e.style.opacity='1';clearTimeout(e._t);e._t=setTimeout(()=>{e.style.opacity='0';},3000);}
function careerRestart(){CH.dead=0;E('LOADUI.run(()=>{loadStage(stage);running=true;beginCountdown();},stage,course)');}
function careerEnd(){CH.career=false;CH.last=false;stop();}
// ================= FINE TERZA RUN: «IL RAGGIO CHE RIDÀ IL VOLO» (09-12-2026, scelta A dell'utente) =================
// Al posto della cerimonia (che alla fine della terza run non c'è più): l'auto taglia l'ultimo traguardo e frena, le due
// navicelle le si piazzano davanti; la madre la aggancia col raggio traente e la solleva per portarsela via (fulmini sulla
// carrozzeria, ruote che girano a vuoto); nell'abitacolo i piloti mentre l'antigravità si riaccende a scatti; il raggio va in
// sovraccarico (lampo, onda d'urto che respinge le navicelle, ruote che si ripiegano); l'auto si libera e scappa in volo basso
// sulla strada, all'indietro, inseguita; un portale, il tunnel, il titolo e il riepilogo della run sopra il tunnel.
// Senza la macchina delle sequenze: tempi suoi (RG.t), auto e camera piazzate in camHook — dopo che il gioco ha messo l'auto
// e la sua camera —, navicelle e raggio in frame. L'auto del gioco resta ferma (velocità 0 a ogni fotogramma).
const RG={on:false,t:0,dt:0};
// tempi (s dall'inizio): frenata fino a RG.tb, poi raggio, cabina, sovraccarico, fuga
const RGT={raggio:0.4,cabina:4.6,boom:7.0,fuga:7.8};
function raggioStart(){const cg=G.carGroup,ST=G.STEP*G.S3;
  const v0=Math.max(8,Math.abs(G.car.speed)*G.S3),smax=Math.min(22,v0*1.1),tb=Math.max(1.2,2*smax/v0);
  Object.assign(RG,{on:true,t:0,tb,v0,smax,i0:G.lastIdx,dy:cg.position.y-G.groundAt(cg.position.x/G.S3,cg.position.z/G.S3),lift:0,boom0:false,cab:undefined,beamSnd:null,chg:false,end:0,menu:false,title:false,arcs:0,flash:0});
  for(const k in RGT) RG[k]=tb+RGT[k];
  CH.grace=1e9;carBox();
  for(const s of CH.ships){s.ch=-1;s.vol=-1;s.arc.mesh.visible=false;if(s.mk){markDrop(s.mk);s.mk=null;}if(s.snd) chargeSoundStop(s);s.cp=null;s.rp=s.pos.clone();s.g.visible=true;}
  clearAll();
  SC.car=null;SC.port=null;SC.eng={rpm:G.rpm||G.IDLE_RPM,thr:0,gear:4,shift:0};
  E('document.body.classList.add("seqCine")');const hp=document.getElementById('alHP');if(hp) hp.style.display='none';
  // punto d'arresto sulla strada, davanti
  const r=roadW(RG.i0+smax/ST);RG.stop=new T.Vector3(r.x,0,r.z);RG.ryF=Math.atan2(Math.cos(r.hd),Math.sin(r.hd));}
// quota della strada sotto un punto (groundAt cerca vicino a lastIdx: per la lettura lastIdx è il punto della strada lì)
function rgGround(x,z,i){const li0=G.lastIdx;G.lastIdx=Math.max(0,Math.min(G.wps.length-2,Math.round(i)));const y=G.groundAt(x/G.S3,z/G.S3);G.lastIdx=li0;return y;}
// a ogni fotogramma (da frame): tempi, navicelle, raggio, suoni ed effetti
function raggioFrame(dt){const t=RG.t+=dt;RG.dt=dt;G.car.speed=0;
  const mo=CH.ships[1],sc=CH.ships[0],cg=G.carGroup,P=cg.position,ry=RG.ryF,fx=Math.sin(ry),fz=Math.cos(ry),nx=Math.cos(ry),nz=-Math.sin(ry);
  // navicelle: fino al sovraccarico davanti all'auto ferma (la madre alta, l'esploratrice più bassa e di lato), poi respinte;
  // nella fuga dietro e sopra l'auto, come nella scena della seconda run
  const A0=RG.stop;
  for(const s of CH.ships){const M=s.k==='mother';let want;
    if(t<RG.boom){want=M?new T.Vector3(A0.x+fx*11,A0.y+P.y+10.5,A0.z+fz*11):new T.Vector3(A0.x+fx*8+nx*7,A0.y+P.y+5,A0.z+fz*8+nz*7);
      if(M&&t>RG.raggio) want.y=P.y+9.5;}
    else if(!SC.car||!SC.car.fw){const away=s.pos.clone().sub(P).setY(0).normalize();want=s.rp.clone().addScaledVector(away,M?14:20);want.y+=M?5:8;}
    else{const c=SC.car,f=c.fw,sd=Math.sin(t*1.3)*5,back=M?42:17,up=M?24:8;
      want=new T.Vector3(P.x-f[0]*back+f[1]*sd*(M?0.3:1),P.y+up,P.z-f[1]*back-f[0]*sd*(M?0.3:1));if(SC.port&&c.s>SC.port.sP-30) want.y+=(c.s-(SC.port.sP-30))*1.5;}
    const k=Math.min(1,dt*(t<RG.boom?2.6:RG.fuga>t?2.5:(M?1.2:2.2)));   /* (prima di tutto arrivano in fretta al loro posto: la madre durante l'inseguimento è lontana) */const prev=s.pos.clone();s.pos.lerp(want,k);if(t<RG.boom) s.rp.copy(s.pos);
    s.vel.copy(s.pos).sub(prev).divideScalar(Math.max(dt,1e-3));s.g.position.copy(s.pos);
    const sp=s.vel.length(),dir=sp>12?s.vel:new T.Vector3(P.x-s.pos.x,0,P.z-s.pos.z),yT=-Math.atan2(dir.z,dir.x),dY=Math.atan2(Math.sin(yT-s.yaw),Math.cos(yT-s.yaw));
    s.yaw+=dY*Math.min(1,dt*(sp>12?6:2));const pT=sp>12?Math.max(-0.6,Math.min(0.6,Math.atan2(s.vel.y,Math.hypot(s.vel.x,s.vel.z)))):-0.12;s.pit=(s.pit||0)+(pT-(s.pit||0))*Math.min(1,dt*3);
    s.g.rotation.set(Math.sin(t*0.7+(M?0:1))*0.06+(t>RG.boom&&t<RG.fuga?Math.sin(t*9)*0.3:0),s.yaw,s.pit,'YXZ');N.update(s.g,dt,t);engineFrame(s,CH.camV);}
  // raggio traente dalla pancia della madre all'auto
  if(t>RG.raggio&&t<RG.boom){const u=t-RG.raggio;beamSet('beam',gunAt(mo),carC().clone(),u,Math.min(1,u*2)*(1.8+0.8*Math.max(0,(t-RG.cabina)/(RG.boom-RG.cabina))));if(!RG.beamSnd) RG.beamSnd=scanSound();}   // (raggio più acceso che nella scansione: contro il cielo del tramonto si perdeva)
  else{beamSet('beam',null);if(RG.beamSnd){loopStop(RG.beamSnd);RG.beamSnd=null;}}
  // carica che cresce prima del sovraccarico
  if(t>RG.boom-1.4&&!RG.chg){RG.chg=true;chargeSound(mo,1.4,0.55);}
  // fulmini sulla carrozzeria: sempre più fitti mentre l'energia passa nell'auto
  if(t>RG.raggio+0.6&&t<RG.boom+0.6){const k=Math.min(1,(t-RG.raggio-0.6)/(RG.boom-RG.raggio-0.6));if(CH.carPts) arcsDrawPts(CH.carArc,dt,CH.carPts,0.034,0.25+0.75*k);}
  else if(CH.carArc) CH.carArc.mesh.visible=false;
  // l'antigravità che si riaccende a scatti (dentro l'abitacolo si sente e si vede: ruote che accennano a ribaltarsi)
  if(t>RG.cabina+0.6&&t<RG.boom) G.FIN_FLY=Math.sin(t*11)>0.55;
  // sovraccarico: lampo, onda d'urto che respinge le navicelle, ruote che si ripiegano
  if(t>=RG.boom&&!RG.boom0){RG.boom0=true;G.FIN_FLY=true;const p=carC().clone();shockRing(p,16);shockRing(p.clone().setY(p.y+3),9);blastSound(p,1.2);boomSound(p,1);
    G.camShake=Math.max(G.camShake,0.9);CH.hitFx=0.7;for(let i=0;i<60;i++){const a=Math.random()*6.28,v=3+Math.random()*7;G.emitParticle(p.x,p.y,p.z,Math.cos(a)*v,G.SPARK_FX.kick*(0.3+Math.random()),Math.sin(a)*v,G.SPARK_FX,[160,230,255],1,1,1,false);}
    for(const s of CH.ships) barrel(s,1);}
  // fuga: l'auto (in volo, già sollevata) si gira e scappa sulla strada — la guida di carFrame, come nella seconda run
  if(t>=RG.fuga&&!SC.car){const c=cg.position;SC.car={p0:c.clone(),ry0:RG.ryF,i0:RG.i0+RG.smax/(G.STEP*G.S3),s:0,v:0,t:0,dy:RG.dy,mode:'volo',h:RG.lift,hs:RG.lift,hb:0,vb:0};}
  if(SC.car&&!SC.port&&SC.car.t>3.2) portaleStart(null);
  // portale attraversato: lampo, tunnel, titolo; poi il riepilogo della run sopra il tunnel
  if(SC.port&&SC.car&&!RG.end&&SC.car.s>=SC.port.sP){RG.end=t;teleSound();tunnelOn();SC.eng=null;try{E('if(sfxBus&&audioCtx) sfxBus.gain.setTargetAtTime(0,audioCtx.currentTime,0.08)');}catch(e){}
    setTimeout(()=>{G.finTitolo('Il volo è tornato 🛸',E('isTestPilot()||pilotRuns()<3')?'Sbloccata: quarta run, in volo contro gli alieni':'');const e=document.getElementById('finTitolo');if(e) e.style.zIndex='2147483001';},500);}
  if(RG.end&&t-RG.end>3.2&&!RG.menu){RG.menu=true;raggioEnd();tunnelToMenu();}
  // motore: frenata, poi al minimo appeso al raggio (colpi di gas), poi su di giri col volo (lo fa carFrame)
  const E2=SC.eng;if(E2&&!SC.car){const I=G.IDLE_RPM;if(t<RG.tb){E2.thr=0;E2.rpm=Math.max(I,E2.rpm-dt*2500);}else{E2.thr=Math.sin(t*3.1)>0.6?0.7:0.05;E2.rpm+=((E2.thr>0.5?I*2.6:I)-E2.rpm)*Math.min(1,dt*5);}}}
function raggioEnd(){RG.on=false;G.FIN_FLY=false;document.body.classList.remove('seqCine');window.__ALIENI.steerOv=null;SC.car=null;SC.port=null;SC.eng=null;beamSet('beam',null);if(RG.beamSnd){loopStop(RG.beamSnd);RG.beamSnd=null;}
  CH.on=false;CH.career=false;CH.last=false;clearAll();for(const s of CH.ships){s.g.visible=false;engineKill(s);}if(CH.carArc) CH.carArc.mesh.visible=false;crowdOn();
  if(CH.cam0!==null){G.camMode=CH.cam0;CH.cam0=null;}}
// auto e camera (da camHook, dopo che il gioco ha messo l'auto e la camera sue)
function raggioCam(){const dt=RG.dt,t=RG.t,cg=G.carGroup,cam=G.camera,ST=G.STEP*G.S3;
  if(SC.car){carFrame(dt);}
  else{// frenata lungo la strada, poi appesa al raggio: sale ondeggiando
    const tt=Math.min(t,RG.tb),s=RG.v0*tt-0.5*(RG.v0/RG.tb)*tt*tt,sc=Math.min(RG.smax,s),f=RG.i0+sc/ST,r=roadW(f),ry=Math.atan2(Math.cos(r.hd),Math.sin(r.hd));
    RG.lift=t<RG.raggio+0.4?0:Math.min(2.2,2.2*ease((t-RG.raggio-0.4)/3.2));const wob=RG.lift>0.05?Math.sin(t*2.2)*0.06:0;
    const y=rgGround(r.x,r.z,f)+RG.dy+RG.lift;cg.position.set(r.x,y,r.z);cg.rotation.order='YXZ';cg.rotation.set(wob*0.6,ry+Math.sin(t*0.9)*0.08*Math.min(1,RG.lift),wob);RG.ryF=ry;
    const v=t<RG.tb?RG.v0*(1-t/RG.tb):0,m=G.carModels&&G.carModels[G.curCarId];if(m&&m.wheels) for(const w of m.wheels) w.spin.rotation.x+=(v+(RG.lift>0.05?6:0))*dt/(w.r||0.35);}
  const P=cg.position,ry=cg.rotation.y,fx=Math.sin(ry),fz=Math.cos(ry),nx=Math.cos(ry),nz=-Math.sin(ry);let p,g,fov=55;
  if(t<RG.tb){const A=RG.stop;p=new T.Vector3(A.x+fx*7+nx*2.4,P.y+1.2,A.z+fz*7+nz*2.4);g=new T.Vector3(P.x,P.y+0.9,P.z);fov=50;}
  else if(t<RG.cabina){const A=RG.stop,yb=P.y-RG.lift;p=new T.Vector3(A.x-nx*8-fx*1.5,yb+1.5,A.z-nz*8-fz*1.5);g=new T.Vector3(P.x+fx*3,yb+3.4,P.z+fz*3);fov=62;}   // (di lato, bassa e vicina: l'auto appesa e il raggio che sale alla madre)
  else if(t<RG.boom-0.05&&RG.cab!==null){RG.cab=RG.cab||cabinCam();if(RG.cab){cg.updateMatrixWorld(true);p=cg.localToWorld(RG.cab.p.clone());g=cg.localToWorld(RG.cab.g.clone());fov=72;}}
  else if(t<RG.fuga+0.6){p=new T.Vector3(P.x+nx*7+fx*4,P.y+1.2,P.z+nz*7+fz*4);g=new T.Vector3(P.x,P.y+0.8,P.z);}
  else if(SC.car&&SC.car.fw){const f=SC.car.fw,n=[f[1],-f[0]];if(!SC.port){p=new T.Vector3(P.x+f[0]*9+n[0]*1.8,P.y+1.5,P.z+f[1]*9+n[1]*1.8);g=new T.Vector3(P.x-f[0]*14,P.y+3.2,P.z-f[1]*14);}
    else{p=new T.Vector3(P.x-f[0]*9,P.y+3.4,P.z-f[1]*9);g=new T.Vector3(P.x+f[0]*14,P.y+2,P.z+f[1]*14);}}
  if(!p) return;const gy=G.groundAt(p.x/G.S3,p.z/G.S3)+0.4;if(p.y<gy) p.y=gy;
  cam.position.copy(p);cam.up.set(0,1,0);cam.lookAt(g);if(cam.fov!==fov){cam.fov=fov;cam.updateProjectionMatrix();}}
// Time Attack con gli alieni: uno stage solo, difficoltà della sua posizione nella Storia, a terra o in volo; traguardo vero
function taStage(){if(!N||!CH.ships.length){setTimeout(taStage,300);return;}
  CH.ta=true;CH.career=false;CH.last=true;P.course=G.course;P.fly=!!G.flying();levelSet(Math.max(1,G.COURSE_ORDER.indexOf(G.course)+1));
  chaseReset(TUN.on,null);}
// ingombro dell'auto nel suo sistema di riferimento (scatola delle mesh visibili): serve ai fulmini che la avvolgono e alla
// regola del colpo a segno
function carBox(){const cg=G.carGroup,M=G.carModels&&G.carModels[G.curCarId],root=M&&M.root;if(!root) return;
  const p0=cg.position.clone(),q0=cg.quaternion.clone();cg.position.set(0,0,0);cg.quaternion.identity();cg.updateMatrixWorld(true);
  // (solo il modello dell'auto in uso: prima si guardava tutto il gruppo, la misura falliva e si usava una scatola di ripiego
  //  0,8 più alta della carrozzeria — i fulmini «sospesi in aria sopra l'auto»)
  const bb=new T.Box3(),meshes=[];root.traverse(o=>{if(o.isMesh&&o.geometry&&o.geometry.attributes.position){let v=true;for(let q=o;q&&q!==cg;q=q.parent) if(!q.visible) v=false;if(v){bb.expandByObject(o);meshes.push(o);}}});
  // nuvola di punti sulla carrozzeria (con la normale), per i fulmini che le corrono sopra: ~700 punti a caso, in proporzione
  const pts=[],tot=meshes.reduce((a,o)=>a+o.geometry.attributes.position.count,0),nm=new T.Matrix3(),pv=new T.Vector3(),nv=new T.Vector3();
  for(const o of meshes){const P=o.geometry.attributes.position,Nn=o.geometry.attributes.normal,k=Math.max(2,Math.round(2500*P.count/tot));nm.getNormalMatrix(o.matrixWorld);
    for(let i=0;i<k;i++){const j=Math.floor(Math.random()*P.count);pv.fromBufferAttribute(P,j).applyMatrix4(o.matrixWorld);if(Nn) nv.fromBufferAttribute(Nn,j).applyMatrix3(nm).normalize();else nv.copy(pv).normalize();
      pts.push(pv.x,pv.y,pv.z,nv.x,nv.y,nv.z);}}
  cg.position.copy(p0);cg.quaternion.copy(q0);cg.updateMatrixWorld(true);
  if(bb.isEmpty()) return;
  // (solo la pelle esterna: punti vicini al bordo dell'ingombro e con la superficie rivolta verso fuori; quelli di interni,
  //  telaio e motore stanno dentro la carrozzeria e i fulmini lì non si vedevano)
  {const c=bb.getCenter(new T.Vector3()),e=bb.getSize(new T.Vector3()).multiplyScalar(0.5),out=[];
    for(let i=0;i<pts.length;i+=6){const qx=(pts[i]-c.x)/e.x,qy=(pts[i+1]-c.y)/e.y,qz=(pts[i+2]-c.z)/e.z,r=Math.max(Math.abs(qx),Math.abs(qy),Math.abs(qz));
      const dot=pts[i+3]*(pts[i]-c.x)+pts[i+4]*(pts[i+1]-c.y)+pts[i+5]*(pts[i+2]-c.z);if(r>0.72&&dot>0) for(let k=0;k<6;k++) out.push(pts[i+k]);}
    if(out.length>120) pts.length=0,pts.push(...out);}
  // (la nuvola si ordina per distanza dal centro in pianta: i fulmini scelgono di preferenza i punti esterni, sulla pelle)
  CH.carBB=bb;CH.carExt=bb.getSize(new T.Vector3()).multiplyScalar(0.5);CH.carCtr=bb.getCenter(new T.Vector3());CH.carPts=new Float32Array(pts);}
// distanza di un punto (mondo) dalla carrozzeria: 0 se è dentro la scatola dell'auto
const _cq=new T.Quaternion();
function carDist(p){const cg=G.carGroup;_v.copy(p).sub(cg.position).applyQuaternion(_cq.copy(cg.quaternion).invert());const b=CH.carBB;if(!b) return 1e9;
  const dx=Math.max(b.min.x-_v.x,0,_v.x-b.max.x),dy=Math.max(b.min.y-_v.y,0,_v.y-b.max.y),dz=Math.max(b.min.z-_v.z,0,_v.z-b.max.z);return Math.hypot(dx,dy,dz);}
function stop(){if(RG.on) raggioEnd();CH.on=false;CH.career=false;CH.ta=false;CH.last=false;tunnelOff();clearAll();portalsClear();crowdOn();G.carGroup.visible=true;G.carGroup.scale.setScalar(1);const te=document.getElementById('alTele');if(te){te.style.transition='opacity .8s';te.style.opacity='0';setTimeout(()=>te.style.transition='',900);}for(const s of CH.ships){s.g.visible=false;engineKill(s);}document.getElementById('alHP').style.display='none';
  if(CH.cam0!==null){G.camMode=CH.cam0;CH.cam0=null;}if(CH.pilot0!==undefined){G.setPilot(CH.pilot0);CH.pilot0=undefined;}}
function clearAll(){for(const b of CH.bolts){boltSoundEnd(b);G.scene.remove(b.grp);b.core.geometry.dispose();if(b.mk) markDrop(b.mk);}CH.bolts=[];
  for(const s of CH.ships) if(s.mk){markDrop(s.mk);s.mk=null;}
  for(const m of CH.marks){G.scene.remove(m.mk,m.fl);if(m.em){G.scene.remove(m.em);m.em.material.dispose();}if(!m.dec&&m.mk.geometry) m.mk.geometry.dispose();if(m.mk.material) m.mk.material.dispose();m.fl.material.dispose();}CH.marks=[];
  if(CH.carArc) CH.carArc.mesh.visible=false;CH.carArcT=0;}

// ================= PUBBLICO SPENTO =================
// (richiesta dell'utente 08-12-2026: negli stage con gli alieni niente pubblico né le sue voci. Si spengono le persone in 3D
//  (HUM), le sagome disegnate (InstancedMesh con aCard), l'ombra comune e i loop della folla; restano transenne e allestimenti)
function crowdOff(){const H=G.HUM;if(H) for(const b of H.banks) b.group.visible=false;if(G.crowdShadow) G.crowdShadow.visible=false;
  const key=G.course+':'+(H&&H.gen);if(CH.cardKey!==key){CH.cardKey=key;CH.cards=[];G.scene.traverse(o=>{if(o.isInstancedMesh&&o.geometry&&o.geometry.attributes.aCard) CH.cards.push(o);});}
  for(const o of CH.cards||[]) o.visible=false;
  const ca=G.crowdAud,A=G.audioCtx;if(ca&&A){for(const g of [ca.cheer,ca.applause]) if(g.gain.value>0.001) g.gain.setTargetAtTime(0,A.currentTime,0.1);}}
function crowdOn(){for(const o of CH.cards||[]) o.visible=true;if(G.crowdShadow) G.crowdShadow.visible=true;CH.cardKey=null;}

// ================= PORTALI DIMENSIONALI =================
// (richiesta dell'utente 08-12-2026: a fine stage un portale che teletrasporta allo stage dopo; dal secondo stage in poi niente
//  partenza da fermi: conto alla rovescia davanti al portale d'inizio e l'auto ne esce già lanciata.)
// Un disco di energia che vortica (magenta e azzurro, bianco al centro), un anello luminoso, un alone e scintille risucchiate
// verso il centro. È energia, non un oggetto solido: dove scende sotto la strada non si disegna (sembra uscire dal suolo).
const PV=`varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
// (il centro è un pozzo viola scuro, non bianco: guardando la strada attraverso il disco il terreno sembrava bianco)
const PF_DISC=`uniform float uT,uG,uA;varying vec2 vUv;varying vec3 vW;void main(){if(vW.y<uG) discard;vec2 p=vUv*2.-1.;float r=length(p);if(r>1.) discard;
  float a=atan(p.y,p.x),s1=sin(a*5.+r*14.-uT*5.)*.5+.5,s2=sin(a*9.-r*22.+uT*7.)*.5+.5,s3=sin(a*3.+r*6.+uT*2.)*.5+.5;
  vec3 c=mix(vec3(1.,.24,.5),vec3(.27,.9,1.),s1*s2);float hole=smoothstep(.55,.05,r);c=mix(c,vec3(.07,.01,.13),hole);
  float al=mix(.25+.6*mix(s1,s3,.5),.72,hole)*smoothstep(1.,.88,r)*uA;gl_FragColor=vec4(c,al);}`;
const PF_RIM=`uniform float uT,uG,uA;varying vec2 vUv;varying vec3 vW;void main(){if(vW.y<uG) discard;float k=.75+.25*sin(vUv.x*60.-uT*9.);
  gl_FragColor=vec4(vec3(1.,.55,.8)*k*uA,uA);}`;
function portalMake(x,y,z,hd,R,kind){const g=new T.Group();g.position.set(x,y,z);g.rotation.y=Math.atan2(Math.cos(hd),Math.sin(hd));
  const U={uT:{value:0},uG:{value:y+0.02},uA:{value:0}};
  // (il portale d'inizio si vede solo da davanti: al VIA la camera, dietro l'auto, ci guardava attraverso e lo schermo era tutto rosa)
  const mat=fs=>new T.ShaderMaterial({uniforms:U,vertexShader:PV,fragmentShader:fs,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:kind==='start'?T.FrontSide:T.DoubleSide,fog:false});
  const h0=R*0.62,dm=mat(PF_DISC);dm.blending=T.NormalBlending;const disc=new T.Mesh(new T.CircleGeometry(R,72),dm);disc.position.y=h0;g.add(disc);
  const rim=new T.Mesh(new T.TorusGeometry(R,0.14,10,120),mat(PF_RIM));rim.position.y=h0;g.add(rim);
  const glow=new T.Sprite(new T.SpriteMaterial({map:GT,color:0xff5aa0,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false,opacity:0}));glow.position.y=h0;glow.scale.setScalar(R*3.2);g.add(glow);
  // scintille: spirale verso il centro, nel piano del disco
  const n=90,pos=new Float32Array(n*3),st=[];for(let i=0;i<n;i++){st.push({a:Math.random()*6.28,r:R*(0.3+Math.random()*1.1),w:1.5+Math.random()*2,v:R*(0.4+Math.random()*0.5)});}
  const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(pos,3));
  const pm=new T.PointsMaterial({map:GT,color:0xffc0e0,size:0.35,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false,opacity:0});
  const pts=new T.Points(pg,pm);pts.position.y=h0;pts.frustumCulled=false;g.add(pts);
  G.scene.add(g);const P_={g,U,glow,pts,st,pos,R,h0,kind,a:0,want:1,y,snd:portalHum(g.position.clone().setY(y+h0),R)};CH.portals.push(P_);return P_;}
function portalsFrame(dt){for(const q of CH.portals){q.a+=(q.want-q.a)*Math.min(1,dt*(q.want>q.a?2.5:3));q.U.uT.value+=dt;q.U.uA.value=q.a;q.glow.material.opacity=0.22*q.a;q.pts.material.opacity=q.a;
    const s=0.25+0.75*q.a;q.g.scale.set(s,s,s);q.U.uG.value=q.y+0.02;
    for(let i=0;i<q.st.length;i++){const p=q.st[i];p.a+=p.w*dt;p.r-=p.v*dt;if(p.r<0.15){p.r=q.R*(1+Math.random()*0.4);p.a=Math.random()*6.28;}
      q.pos[i*3]=Math.cos(p.a)*p.r;q.pos[i*3+1]=Math.max(-q.h0+0.05,Math.sin(p.a)*p.r);q.pos[i*3+2]=(Math.random()-0.5)*0.1;}
    q.pts.geometry.attributes.position.needsUpdate=true;portalHumFrame(q);}
  for(let i=CH.portals.length-1;i>=0;i--){const q=CH.portals[i];if(q.want===0&&q.a<0.02){portalDrop(q);CH.portals.splice(i,1);}}}
function portalDrop(q){G.scene.remove(q.g);q.g.traverse(o=>{if(o.geometry) o.geometry.dispose();if(o.material) o.material.dispose();});portalHumStop(q);}
function portalsClear(){for(const q of CH.portals||[]) portalDrop(q);CH.portals=[];}
// costruzione dopo il caricamento dello stage: portale d'arrivo al posto del portale del traguardo (le sue torri tolte anche come
// ostacolo) e, nelle partenze lanciate, portale d'inizio subito dietro l'auto
function portalsBuild(){const W=G.wps,fi=G.finishIdx,w=W[fi];if(!w) return;const L=G.propsList;
  // (ultimo stage della terza run: niente portale d'arrivo — si arriva al traguardo vero, e poi c'è la cerimonia)
  if(!CH.last){const R=Math.max(3.6,w.half*G.S3+1.2);portalMake(w.x*G.S3,w.elev,w.y*G.S3,w.heading,R,'end');
  if(G.finishGate) G.finishGate.visible=false;
  for(let i=L.length-1;i>=0;i--){const q=L[i];if(q.type==='gatepost'&&Math.hypot(q.x-w.x,q.y-w.y)<12) L.splice(i,1);}}
  // (dal punto di partenza del percorso, non dalla posizione dell'auto: al primo fotogramma dello stage nuovo l'auto disegnata è
  //  ancora dov'era nello stage prima, e il portale nasceva lì — la camera della partenza guardava il vuoto: «terreno bianco»)
  // (nelle partenze lanciate il portale di partenza non serve: c'è il portale dimensionale; via anche le sue torri come ostacolo)
  if(CH.flyStart){if(G.startGate) G.startGate.visible=false;const ws=W[G.START_I];for(let i=L.length-1;i>=0;i--){const q=L[i];if(q.type==='gatepost'&&Math.hypot(q.x-ws.x,q.y-ws.y)<14) L.splice(i,1);}}
  if(CH.flyStart){const w0=W[G.START_I],hd=w0.heading,R0=Math.max(3.2,w0.half*G.S3+0.8);
    CH.startPortal=portalMake(w0.x*G.S3-Math.cos(hd)*1.9,w0.elev,w0.y*G.S3-Math.sin(hd)*1.9,hd,R0,'start');}}
// uscita dal portale: lampo che si gonfia, onda d'urto ad anello, scie di luce sparate in avanti, breve lampo sullo schermo
// (coprono la comparsa dell'auto: sembra sparata fuori dal portale); il portale resta aperto un attimo e poi si richiude
function exitBurst(q){if(!q) return;const c=q.g.position.clone().setY(q.y+q.h0),hd=G.wps[G.START_I].heading,dx=Math.cos(hd),dz=Math.sin(hd),L=[];
  const fl=new T.Sprite(new T.SpriteMaterial({map:GT,color:0xffd0ec,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));fl.position.copy(c);G.scene.add(fl);
  const ring=new T.Mesh(new T.TorusGeometry(1,0.08,8,64),new T.MeshBasicMaterial({color:0xff7ab8,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));
  ring.position.copy(c);ring.rotation.y=q.g.rotation.y;G.scene.add(ring);
  const st=[];for(let i=0;i<40;i++){const sp=new T.Sprite(new T.SpriteMaterial({map:GT,color:i%3?0xff9ad0:0x9ef0ff,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));
    const a=Math.random()*6.283,r=Math.random()*q.R*0.8;sp.position.set(c.x-dz*Math.cos(a)*r,c.y+Math.sin(a)*r*0.8,c.z+dx*Math.cos(a)*r);sp.scale.setScalar(0.5);G.scene.add(sp);
    const v=40+Math.random()*50;st.push({sp,vx:dx*v+(Math.random()-0.5)*8,vy:(Math.random()-0.3)*6,vz:dz*v+(Math.random()-0.5)*8});}
  CH.fx.push({t:0,life:0.9,fl,ring,st,R:q.R});
  const te=document.getElementById('alTele');if(te){te.style.transition='none';te.style.opacity='0.55';requestAnimationFrame(()=>{te.style.transition='opacity .35s';te.style.opacity='0';});}}
function fxFrame(dt){for(const f of CH.fx){f.t+=dt;const u=f.t/f.life;
    f.fl.scale.setScalar(f.R*(f.shock?2.5:6)*Math.min(1,f.t/0.15));f.fl.material.opacity=Math.max(0,1-u*(f.shock?2:1.3));
    f.ring.scale.setScalar(f.R*(1+u*(f.shock?3.5:2.6)));f.ring.material.opacity=Math.max(0,1-u);
    for(const s of f.st){s.sp.position.x+=s.vx*dt;s.sp.position.y+=s.vy*dt;s.sp.position.z+=s.vz*dt;s.sp.scale.set(0.35,0.35,1);s.sp.material.opacity=Math.max(0,1-u);}}
  for(let i=CH.fx.length-1;i>=0;i--){const f=CH.fx[i];if(f.t>=f.life){G.scene.remove(f.fl,f.ring);f.fl.material.dispose();f.ring.geometry.dispose();f.ring.material.dispose();for(const s of f.st){G.scene.remove(s.sp);s.sp.material.dispose();}CH.fx.splice(i,1);}}}
// inquadratura della partenza lanciata: davanti e di lato al portale d'inizio, che si guarda vorticare avvicinandosi piano;
// al VIA l'auto ne esce e passa accanto alla camera; 0,9 s dopo la camera del gioco riprende (parte da qui, quindi senza salto
// di posizione)
function camHook(){if(RG.on){raggioCam();return;}const sp=CH.startPortal,hold=CH.camHold>0;if(!CH.flyStart||!CH.ready||(!sp&&!hold)) return;if(CH.launched&&!hold) return;
  const w0=G.wps[G.START_I];if(!w0) return;const hd=w0.heading,dx=Math.cos(hd),dz=Math.sin(hd),nx=-dz,nz=dx;
  const c=CH.portC||(CH.portC=sp.g.position.clone().setY(sp.y+sp.h0));
  // (dentro l'apertura del portale di partenza, bassa e un po' di lato: di lato c'erano le torri; il portale resta incorniciato
  //  sotto lo striscione e l'auto, uscendo, passa accanto alla camera)
  const k=Math.max(0,Math.min(1,G.countdownT/4.2)),D=9+4*k,cam=G.camera;
  cam.position.set(c.x+dx*D+nx*1.9,w0.elev+1.25+0.35*k,c.z+dz*D+nz*1.9);
  cam.lookAt(hold?carC():c);}
// teletrasporto (rifatto 08-12-2026: «si sente il rombo dell'auto e si vede la schermata di caricamento»): il portale si
// attraversa, lampo, e al posto del caricamento un TUNNEL DIMENSIONALE a tutto schermo (anelli che vengono incontro, scie di luce,
// vortice) con il suo suono, mentre gli effetti del gioco (motore compreso) tacciono; quando lo stage nuovo è pronto il tunnel
// si dissolve sul conto alla rovescia
function portalFinish(){if(CH.tele||!CH.ready||G.countdownT>0) return;CH.tele=0.001;CH.teleN=(CH.teleN||0)+1;teleSound();tunnelOn();}
function teleFrame(dt){const te=document.getElementById('alTele');if(!te) return;
  if(CH.tele>0){CH.tele+=dt;te.style.opacity=Math.min(1,CH.tele/0.3).toFixed(2);
    if(CH.tele>0.35){CH.tele=-1;te.style.opacity='0';if(CH.career){careerNext();return;}const O=G.COURSE_ORDER,i=O.indexOf(P.course);
      if(i>=0&&i<O.length-1){P.course=O[i+1];levelSet(i+2);const sel=document.getElementById('al_c');if(sel) sel.value=P.course;if(CH.sync) CH.sync();start(true);}
      else{G.fsMsg('🛸 Inseguimento completato!',5000);tunnelOff();stop();}}}}
// ---- tunnel: animato con animazioni CSS (scala e rotazione), che il browser fa scorrere da solo anche mentre il gioco carica lo
// stage — il caricamento è un unico blocco di lavoro che ferma la pagina per qualche secondo, e un disegno fatto a mano lì restava
// immobile («non ho visto l'animazione»). Anelli rosa e azzurri che vengono incontro molto veloci torcendosi, due raggiere di scie
// che girano in versi opposti, vortice al centro che pulsa. (Un giro di anelli in 0,95 s: «rallentare leggermente», prima 0,7.) Dura sempre TUN_T (più del caricamento più lento misurato) e
// comunque finché la schermata di caricamento non è sparita; intanto il conto alla rovescia resta fermo ----
// (TUN_T: caricamenti misurati il 08-12-2026 su questo PC: 2,4-3,9 s quasi tutti, Wadi Rum 6,0, più i primi fotogrammi; la Costa
//  Azzurra ~20 s e lì il tunnel dura quanto serve, perché aspetta comunque la fine del caricamento)
const TUN={on:false,el:null,t0:0,min:0},TUN_T=7;
function tunImg(draw){const c=document.createElement('canvas');c.width=c.height=512;draw(c.getContext('2d'));return c.toDataURL();}
function tunnelBuild(){const ring=col=>tunImg(g=>{for(const [w,a] of [[46,0.18],[26,0.4],[12,0.95]]){g.strokeStyle=col.replace('A',a);g.lineWidth=w;g.beginPath();
      for(let k=0;k<=64;k++){const t=k/64*6.283,r=200*(1+0.06*Math.sin(t*3));k?g.lineTo(256+Math.cos(t)*r*1.18,256+Math.sin(t)*r*0.86):g.moveTo(256+Math.cos(t)*r*1.18,256+Math.sin(t)*r*0.86);}g.stroke();}});
  const pink=ring('rgba(255,90,160,A)'),cyan=ring('rgba(110,230,255,A)');
  const rays=tunImg(g=>{for(let i=0;i<90;i++){const a=Math.random()*6.283,r0=30+Math.random()*120,r1=r0+40+Math.random()*120;g.strokeStyle=i%3?'rgba(255,180,230,.7)':'rgba(160,240,255,.7)';g.lineWidth=1+Math.random()*2.5;
      g.beginPath();g.moveTo(256+Math.cos(a)*r0,256+Math.sin(a)*r0);g.lineTo(256+Math.cos(a)*r1,256+Math.sin(a)*r1);g.stroke();}});
  const st=document.createElement('style');st.textContent=`#alTun{position:fixed;inset:0;z-index:2147483000;pointer-events:none;opacity:0;transition:opacity .25s;overflow:hidden;
      background:radial-gradient(circle at 50% 50%,#3a0c45 0%,#14031c 45%,#06010a 100%)}
    #alTun .r{position:absolute;left:50%;top:50%;width:40vmax;height:40vmax;margin:-20vmax 0 0 -20vmax;background-size:100% 100%;will-change:transform,opacity;animation:alZoom .95s linear infinite}
    #alTun .s{position:absolute;left:50%;top:50%;width:160vmax;height:160vmax;margin:-80vmax 0 0 -80vmax;background-size:100% 100%;will-change:transform;opacity:.8;animation:alSpin 1.9s linear infinite}
    #alTun .s2{animation:alSpin2 3s linear infinite;opacity:.55}
    #alTun .c{position:absolute;left:50%;top:50%;width:26vmax;height:26vmax;margin:-13vmax 0 0 -13vmax;border-radius:50%;will-change:transform,opacity;
      background:radial-gradient(circle,#fff 0%,rgba(255,170,220,.9) 18%,rgba(255,80,160,.45) 45%,rgba(140,40,220,0) 72%);animation:alPulse .22s ease-in-out infinite alternate}
    @keyframes alZoom{0%{transform:scale(.03) rotate(0deg);opacity:0}12%{opacity:1}100%{transform:scale(4.2) rotate(120deg);opacity:1}}
    @keyframes alSpin{0%{transform:scale(.6) rotate(0deg)}100%{transform:scale(1.4) rotate(360deg)}}
    @keyframes alSpin2{0%{transform:scale(1.3) rotate(0deg)}100%{transform:scale(.7) rotate(-360deg)}}
    @keyframes alPulse{0%{transform:scale(.8);opacity:.85}100%{transform:scale(1.15);opacity:1}}`;document.head.appendChild(st);
  const el=document.createElement('div');el.id='alTun';
  el.innerHTML=`<div class="s" style="background-image:url(${rays})"></div><div class="s s2" style="background-image:url(${rays})"></div>`+
    Array.from({length:12},(_,i)=>`<div class="r" style="background-image:url(${i%2?cyan:pink});animation-delay:${(-i*0.95/12).toFixed(3)}s"></div>`).join('')+`<div class="c"></div>`;
  document.body.appendChild(el);TUN.el=el;}
function tunnelOn(){if(!TUN.el) tunnelBuild();TUN.on=true;TUN.t0=performance.now();TUN.el.style.opacity='1';
  // (zitti gli effetti del gioco: motore, gomme, vento; il suono del tunnel va dritto all'uscita generale)
  try{if(G.audioCtx) E('sfxBus.gain.setTargetAtTime(0,audioCtx.currentTime,0.05)');}catch(e){}
  tunnelSound(true);}
// (spegnendo il tunnel si riaccendono SEMPRE gli effetti del gioco che lui aveva zittito: prima, se il tunnel si chiudeva per
//  un'altra strada — fine dell'inseguimento, uscita — restavano a zero finché non cambiava lo stato di gioco)
function tunnelOff(){if(!TUN.on) return;TUN.on=false;if(TUN.el) TUN.el.style.opacity='0';tunnelSound(false);try{G.applyAudioMutes();}catch(e){}}
// ---- preparazione durante il tunnel: tutti i materiali dello stage nuovo, delle navicelle, dei colpi e delle impronte vengono
// compilati per la scheda video e le loro texture caricate SUBITO, sotto il tunnel. Prima si preparavano la prima volta che
// comparivano, cioè appena dopo il VIA (con le luci di ogni stage sono programmi diversi): scatti all'uscita del tunnel, a
// Torino e San Pietroburgo i più pesanti ----
function prewarm(){const R=G.renderer,sc=G.scene,cam=G.camera,t0=performance.now();if(!R) return;
  const tmp=[],show=o=>{if(!o.visible){o.visible=true;tmp.push(o);}};
  for(const s of CH.ships){show(s.g);s.g.traverse(show);}
  // (anche l'auto, nascosta nel portale durante il tunnel: al VIA si preparava lì, ~200 ms di scatto)
  show(G.carGroup);
  // (un esemplare di ogni cosa che comparirà: proiettile, ombra, impronte di ogni fondo dello stage, fiamme)
  const probe=new T.Group();sc.add(probe);probe.position.copy(cam.position);
  {const core=new T.Mesh(new T.CapsuleGeometry(0.2,1,4,8),coreM),h=new T.Sprite(haloM);probe.add(core,h);
   const mk=new T.Mesh(markGeo,new T.MeshBasicMaterial({map:MT,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6}));probe.add(mk);
   for(const k of ['asphalt','dirt','gravel','sand','snow','grass']){const L=IMP[k]||(IMP[k]=[]);if(!L.length) L.push(impactTex(k));
     probe.add(new T.Mesh(decGeo,new T.MeshStandardMaterial({map:L[0],transparent:true,depthWrite:false,roughness:1,metalness:0,polygonOffset:true,polygonOffsetFactor:-4})));}}
  try{R.compile(sc,cam);}catch(e){}
  // (le ombre non le prepara compile(): un disegno completo e nascosto — il tunnel copre lo schermo — con navicelle e campioni
  //  davanti alla camera, dentro le ombre del sole; poi tutto torna a posto)
  {const fw=new T.Vector3();cam.getWorldDirection(fw);const keep=CH.ships.map(s=>s.g.position.clone());
    CH.ships.forEach((s,i)=>s.g.position.copy(cam.position).addScaledVector(fw,18+i*14));probe.position.copy(cam.position).addScaledVector(fw,8);sc.updateMatrixWorld(true);
    try{if(R.shadowMap) R.shadowMap.needsUpdate=true;R.render(sc,cam);}catch(e){}
    CH.ships.forEach((s,i)=>s.g.position.copy(keep[i]));}
  // texture: caricate ora sulla scheda video
  let nt=0;const seen=new Set();sc.traverse(o=>{const ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];for(const m of ms) for(const k of ['map','normalMap','roughnessMap','emissiveMap','alphaMap','aoMap','envMap','bumpMap']){const tx=m&&m[k];
    if(tx&&tx.isTexture&&!seen.has(tx)){seen.add(tx);try{R.initTexture(tx);nt++;}catch(e){}}}});
  for(const o of tmp) o.visible=false;sc.remove(probe);probe.traverse(o=>{if(o.isMesh&&o.material!==coreM&&o.material){if(o.material.map&&false) o.material.map.dispose();o.material.dispose();}});
  CH.warmMs=Math.round(performance.now()-t0);CH.warmTex=nt;}

// ---- registratore dell'audio (prova): ogni 100 ms lo stato degli effetti del gioco; quando con la gara in corso e senza pausa
// né tunnel il bus degli effetti resta in silenzio per più di 0,6 s, annota l'episodio con lo stato di quell'istante e degli
// ultimi 3 s (window.__alAudio e localStorage dmAlAudio): così si trova la causa vera dei «suoni spariti» ----
const AREC={buf:[],ev:[],an:null,d:null,quiet:0};
function audioRec(){const A=G.audioCtx;if(!A||!CH.on) return;if(!AREC.an){AREC.an=A.createAnalyser();AREC.an.fftSize=1024;try{E('sfxBus').connect(AREC.an);}catch(e){}AREC.d=new Float32Array(1024);}
  AREC.an.getFloatTimeDomainData(AREC.d);let s2=0,nan=false;for(const v of AREC.d){if(!isFinite(v)) nan=true;else s2+=v*v;}const rms=Math.sqrt(s2/1024);
  const st={t:+(performance.now()/1000).toFixed(1),rms:+rms.toFixed(4),nan,g:+E('sfxBus.gain.value').toFixed(3),aud:!!G.sfxAudible(),run:!!G.running,pa:!!G.paused,cd:+G.countdownT.toFixed(1),
    tun:TUN.on,tele:CH.tele,dead:+(CH.dead||0).toFixed(1),ef:!!G.ENGINE_FAIL.on,hp:Math.round(CH.hp),v:Math.round(Math.abs(G.car.speed)*G.KMH),rpm:G.rpm|0,guard:CH.guardN||0,crash:!!G.CRASH.on,stage:G.course};
  AREC.buf.push(st);if(AREC.buf.length>30) AREC.buf.shift();
  const quiet=(rms<0.002||nan)&&st.run&&!st.pa&&!st.tun&&st.cd<=0&&!st.dead;
  AREC.quiet=quiet?AREC.quiet+0.1:0;
  if(AREC.quiet>0.55&&AREC.quiet<0.65){const e={quando:new Date().toLocaleTimeString(),ora:st,prima:AREC.buf.slice(0,-1)};AREC.ev.push(e);if(AREC.ev.length>20) AREC.ev.shift();
    try{localStorage.setItem('dmAlAudio',JSON.stringify(AREC.ev));}catch(x){}}}
if(TEST) setInterval(()=>{try{audioRec();}catch(e){}try{audioWatch();}catch(e){}},100);
// ---- sentinella su TUTTA l'uscita audio (09-12-2026: «nell'anteprima ogni tanto l'audio va via») ----
// Ascolta l'uscita generale del gioco (masterGain) dieci volte al secondo. Se compare un valore non valido, o se tace per più di
// mezzo secondo mentre dovrebbe suonare, scrive un evento in localStorage 'dmAudioLog' (ultimi 30): ora, momento della scena e
// inquadratura, inseguimento sì/no, pausa, stato del contesto audio, volumi, e gli ultimi suoni partiti con il loro nome.
// Protegge anche il canale della scena (SND2): un valore non valido lì lo stacca e lo rifà, invece di zittire tutto il gioco.
const AW={an:null,d:null,quiet:0,recent:[],ev:[],ctx:null};
function awNote(){try{const l=(new Error().stack||'').split(String.fromCharCode(10))[3]||'';const m=l.match(/at (\w+)/);AW.recent.push([+(performance.now()/1000).toFixed(1),m?m[1]:'?']);if(AW.recent.length>12) AW.recent.shift();}catch(e){}}
function awEvent(kind,extra){const E2=E;let shot=null,T2=null;try{shot=E2('SEQ.on&&SEQ.seq&&SEQ.seq.inq[SEQ.i]&&SEQ.seq.inq[SEQ.i].azione');T2=SC.S&&SC.S.alT0!=null?+(SC.S.T-SC.S.alT0).toFixed(1):null;}catch(e){}
  let vol=null;try{vol={master:+E2('masterGain.gain.value').toFixed(3),sfx:+E2('sfxBus.gain.value').toFixed(3),music:+E2('musicGain.gain.value').toFixed(3)};}catch(e){}
  const e=Object.assign({tipo:kind,quando:new Date().toLocaleTimeString(),scenaT:T2,inquadratura:shot,inseguimento:!!CH.on,pausa:!!G.paused,corsa:!!G.running,contesto:G.audioCtx&&G.audioCtx.state,
    visibile:document.visibilityState,fuoco:document.hasFocus(),vol,suoni:AW.recent.slice(-8)},extra||{});
  AW.ev.push(e);if(AW.ev.length>30) AW.ev.shift();try{localStorage.setItem('dmAudioLog',JSON.stringify(AW.ev));}catch(x){}}
function audioWatch(){const A=G&&G.audioCtx;if(!A) return;let M;try{M=E('masterGain');}catch(e){return;}if(!M) return;
  if(AW.ctx!==A){AW.ctx=A;AW.an=A.createAnalyser();AW.an.fftSize=1024;M.connect(AW.an);AW.d=new Float32Array(1024);AW.st=A.state;}
  if(A.state!==AW.st){awEvent('contesto audio: '+AW.st+' → '+A.state);AW.st=A.state;}
  // (salti dell'audio: il browser conta i pezzi che non sono arrivati in tempo alla scheda — calcolo troppo lento —; il gioco non li
  //  vede, l'orecchio sì. Un evento al più ogni 2 s)
  {const ps=A.playoutStats;if(ps&&ps.fallbackFramesEvents!=null){const n=ps.fallbackFramesEvents;if(AW.fb==null) AW.fb=n;
    if(n>AW.fb&&performance.now()-(AW.fbT||0)>2000){awEvent('audio saltato: calcolo in ritardo',{salti:n-AW.fb,frequenza:A.sampleRate,msMancanti:+(ps.fallbackDuration*1000||0).toFixed(0)});AW.fb=n;AW.fbT=performance.now();}}}
  // (canale della scena: valore non valido → si stacca e si rifà alla prossima richiesta)
  if(SND2&&SND2.an){SND2.an.getFloatTimeDomainData(SND2.buf);if(SND2.buf.some(v=>!isFinite(v))){awEvent('valore non valido nel canale della scena: rifatto');try{SND2.dry.disconnect();SND2.wet.disconnect();}catch(e){}SND2=null;}}
  AW.an.getFloatTimeDomainData(AW.d);let s2=0,nan=false;for(const v of AW.d){if(!isFinite(v)) nan=true;else s2+=v*v;}const rms=Math.sqrt(s2/1024);
  if(nan){if(!AW.nan) awEvent('valore non valido sull’uscita generale');AW.nan=true;}else AW.nan=false;
  let want=false;try{want=!!G.running&&!G.paused&&E('sfxBus.gain.value')>0.05;}catch(e){}
  AW.quiet=(rms<0.0008&&want)?AW.quiet+0.1:0;
  if(AW.quiet>0.45&&AW.quiet<0.55) awEvent('silenzio sull’uscita generale',{rms:+rms.toFixed(5)});
  if(AW.wasQuiet&&AW.quiet===0) awEvent('il suono è tornato');AW.wasQuiet=AW.quiet>0.5;}

// fine del tunnel: passato TUN_T, stage pronto e schermata di caricamento sparita
function tunnelDone(){if(!TUN.on||!CH.ready) return false;if(performance.now()-TUN.t0<TUN_T*1000) return false;const ls=document.getElementById('loadScreen');return !ls||ls.style.display==='none';}

// ================= FINE SECONDA RUN (la scena con gli alieni; la seconda run si corre in volo) =================
// (rifatta 09-12-2026 con le richieste dell'utente.) Dopo il riepilogo dei tempi, nella cerimonia:
//  1 stelle (3,5 s): due luci altissime scendono come meteore;  2 discesa (4 s): piombano giù e frenano sopra il palco con boato e
//  onda d'urto, il pubblico scappa urlando, i piloti alzano lo sguardo;  3 scansione (4 s): fascio della madre su palco e auto,
//  l'esploratrice gira attorno;  4 sfida (3 s): l'esploratrice carica e spara: il colpo cade di fianco all'auto;  5 fuga (5 s): i
//  piloti scendono dal palco di corsa e salgono in auto;  6 partenza (4,5 s): inversione sgommando (davanti c'è il palco) e via
//  lungo la strada, le navicelle dietro che sparano;  7 portale (≈3 s): si apre sulla strada, l'auto ci entra: tunnel, titolo, e
//  il riepilogo della run compare sopra il tunnel che continua a scorrere.
// Navicelle e auto restano nella scena del mondo (il gruppo della sequenza lo smonta seqStop); le posizioni della prima parte si
// scrivono nello spazio del palco (metri, finPC). Tutti i suoni della scena su un canale loro, verso l'uscita generale.
const SC={on:false};
// (09-12-2026: niente più colpo all'auto vicino al palco — la scansione continua mentre i piloti corrono all'auto, che riparte in
//  volo; nell'inseguimento la colpiscono in volo, il volo si spegne e l'auto finisce la fuga a terra: per questo nella terza run
//  contro gli alieni si corre a terra)
const SCT={stelle:0,discesa:3.5,scansione:7.5,fuga:11.5,dentro:17.5,esterna:20.1,portale:26.1};
function finScene(seq){const C=G.finPC,L=seq.inq,last=L[L.length-1];if(last&&last.azione==='terza') L.pop();
  // (piloti: fermi e contenti alle stelle, poi guardano in alto finché scappano)
  const two=Object.keys(last&&last.att||{}).length>1,X=two?.7:0,ry=Math.PI,pA=C(-X,0,.15),pB=C(X,0,.15),hold=k=>({R:k});
  const at=(c,p,h)=>({clip:c,x:p[0],z:p[2],ry,hold:h}),look=two?{pilota:at('guarda_su',pA,hold('spumante')),navigatrice:at('guarda_su',pB,hold('trofeo'))}:{pilota:at('guarda_su',pA,hold('spumante'))};
  const fermi=last&&last.att;
  // portale d'arrivo: la telecamera che guarda il cielo sopra il palco sta sempre davanti a lui, di almeno 2,2 m, e quella della fuga
  // abbastanza più avanti da avere il suo pilone fuori dalla linea verso l'auto. L'auto si ferma più
  // o meno lontano dal traguardo secondo la velocità: con un posto fisso lo striscione a volte copriva le navicelle (17-12-2026)
  const cg=G.carGroup,w=G.wps[G.finishIdx],pz=(q=>13-((w.x*G.S3-q.x)*Math.sin(cg.rotation.y)+(w.y*G.S3-q.z)*Math.cos(cg.rotation.y))/G.SEQ_WU-2.2)(cg.position),oltre=z=>Math.min(z,pz);
  // (09-12-2026: l'auto arriva e si ferma, poi STACCO ravvicinato sui piloti che camminano verso il podio — in coordinate
  //  dell'auto: +z avanti verso il palco, il pilota scende a x≈2,6 e sale dalla scala di destra a x≈3,75)
  L.push({dur:3.5,azione:'al_stelle',cam:{p:C(2.5,1.5,oltre(9.5)),p2:C(2.2,1.6,oltre(9.2)),g:C(-6,18,-30),g2:C(-4,22,-30),fov:55},att:fermi});
  L.push({dur:4,azione:'al_discesa',cam:{p:C(1.5,3,oltre(16.6)),p2:C(.6,3.3,oltre(16.2)),g:C(2,24,-30),g2:C(1,22,-28),fov:56},att:look});   // (dietro l'auto, sopra la strada: di lato c'erano gli allestimenti)
  L.push({dur:4,azione:'al_scansione',cam:{p:C(-12,7,9),p2:C(-11,7.5,8),g:C(0,14,-10),g2:C(0,12,-8),fov:60},att:look});   // (di lato e in alto: da davanti si stava dentro il fascio)
  L.push({dur:6,azione:'al_fuga',cam:{p:C(-9,3.2,pz<19?pz-5:19),p2:C(-8,3,pz<19?pz-5:18),g:C(0,1.2,8),g2:C(0,1,11),fov:56},att:look});
  L.push({dur:2.6,azione:'al_dentro',cam:{p:C(0,3,22),g:C(0,1,13),fov:58},att:{}});
  L.push({dur:6,azione:'al_esterna',cam:{p:C(0,3,22),g:C(0,1,13),fov:58},att:{}});
  L.push({dur:6,azione:'al_portale',cam:{p:C(0,3,22),g:C(0,1,13),fov:58},att:{}});
  // (corsa da motion capture, CMU 09_02: si carica qui, prima che serva)
  if(G.CREW_CLIPS&&!G.CREW_CLIPS.mc_corsa&&!SC.corsaLd){SC.corsaLd=true;fetch('movenze/mc_corsa.json').then(r=>r.json()).then(d=>G.crewAddMocap(d)).catch(()=>{SC.corsaLd=false;});}
  if(G.FIN_PAL&&!G.FIN_PAL.alieni) G.FIN_PAL.alieni=[[1,.25,.62],[.3,.9,1]];
  // movenza «guarda in alto» (testa all'indietro, busto appena inclinato, piccoli spostamenti dello sguardo)
  if(G.CREW_CLIPS&&!G.CREW_CLIPS.guarda_su) G.CREW_CLIPS.guarda_su={dur:6,sway:.35,look:0,info:'In piedi, guarda in alto (le navicelle)',
    keys:[[0,{h:[-.55,.1],t:[-.08,0,0]}],[1.5,{h:[-.62,-.18],t:[-.09,.04,0]}],[3,{h:[-.5,.25],t:[-.07,-.03,0]}],[4.5,{h:[-.64,0],t:[-.1,0,0]}],[6,{h:[-.55,.1],t:[-.08,0,0]}]]};}
function finActAlien(S,a){const t=a.slice(3);if(t!=='stelle'&&t!=='discesa') crowdVanishStuck();
  if(t==='stelle'){S.alT0=S.T;sceneStart(S);}
  if(t==='discesa'){cardsHide(true);window.__ALIENI.crowdMute=true;}
  if(t==='fuga'){fugaStart(S);if(G.crowdShadow) G.crowdShadow.visible=false;}   // (il pubblico è scappato: via anche le ombre a terra; le riaccende crowdHideAll)
  if(t==='dentro') partenzaStart(S);
  if(t==='portale') portaleStart(S);}
// percorsi della prima parte nello spazio del palco (x di lato, y su, z verso l'auto), t = secondi dall'inizio della scena
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x),easeOut=x=>x<=0?0:x>=1?1:1-Math.pow(1-x,3),easeIn=x=>x<=0?0:x>=1?1:x*x*x;
const lerp3=(a,b,u)=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u];
function scenePath(k,t){const C=G.finPC,M=k==='mother';
  // (misure vere: l'esploratrice è lunga ~14 m e apre 14,5 m, la madre ~31 m e apre 40 m: la madre resta alta e lontana dietro
  //  il palco, l'esploratrice più vicina ma sopra le torri delle luci)
  const P0=M?C(-60,760,-1100):C(60,700,-1000),P1=M?C(-14,170,-230):C(18,120,-160),H=M?C(0,45,-42):C(9,17,-10);
  if(t<3.5) return lerp3(P0,P1,easeIn(t/3.5)*0.6+t/3.5*0.4);
  const tb=M?2.2:1.8;if(t<3.5+tb) return lerp3(P1,H,easeOut((t-3.5)/tb));
  let p=H.slice();p[1]+=Math.sin(t*1.3+(M?0:2))*(M?0.4:0.3);
  const o0=SCT.scansione;if(!M&&t>o0&&t<o0+4){const a=(t-o0)*0.8,u=ease((t-o0)/1.2)*(1-ease((t-o0-2.8)/1.2)),o=C(Math.sin(a)*17,15,Math.cos(a)*17-4);p=lerp3(p,o,u);}
  // (quando i piloti scappano l'esploratrice si mette sopra e un po' di lato rispetto all'auto, che in coordinate del palco sta a z ≈ 13)
  if(!M&&t>=SCT.fuga){const u=ease((t-SCT.fuga)/1.1);p=lerp3(p,C(-5,12,12),u);}
  return p;}
function sceneStart(S){SC.wf=null;SC.bT=null;SC.on=true;SC.S=S;SC.fired=false;SC.chg=0;SC.boom={};SC.beam=null;SC.beam2=null;SC.bT2=null;SC.fled=false;SC.car=null;SC.port=null;SC.end=0;SC.menu=false;SC.fuga=null;SC.fugaIn=false;SC.camP=null;SC.camP0=null;SC.camG=null;SC.smoke=false;SC.arcT=0;SC.cab=null;CH.camV=null;
  for(const k in SC) if(/^sh\d/.test(k)) delete SC[k];
  try{if(G.audioCtx&&G.audioCtx.state==='suspended') G.audioCtx.resume();}catch(e){}
  for(const s of CH.ships){if(s.g.parent!==G.scene) G.scene.add(s.g);s.g.visible=true;s.g.scale.setScalar(1);s.ch=-1;s.br=-1;s.knife=0;s.yaw=s.yaw||0;s.trH=[];s.cp=null;
    // (luce di «stella»: alone che si vede da lontanissimo, e una scia di aloni)
    if(!s.star){s.star=new T.Sprite(new T.SpriteMaterial({map:GT,color:0xffd6f0,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));G.scene.add(s.star);
      s.tr=[];for(let i=0;i<14;i++){const sp=new T.Sprite(new T.SpriteMaterial({map:GT,color:i%2?0xff7ab8:0x9ef0ff,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));G.scene.add(sp);s.tr.push(sp);}}
    s.star.visible=true;for(const q of s.tr) q.visible=true;}
  // (all'apparire delle navicelle in cielo: il boato dell'onda d'urto, come quando frenano sopra il palco; le urla si preparano qui)
  carBox();panicPrep();for(const s of CH.ships) s.appT=null;}
function sceneEnd(){SC.on=false;try{G.FIN_FLY=false;}catch(e){}window.__ALIENI.steerOv=null;SC.eng=null;window.__ALIENI.crowdMute=false;crowdHideAll(false);SC.mvf=null;for(const s of CH.ships){s.g.visible=false;if(s.star){s.star.visible=false;for(const q of s.tr) q.visible=false;}engineKill(s);s.arc.mesh.visible=false;}
  beamSet('beam',null);beamSet('beam2',null);
  if(SC.scanSnd){loopStop(SC.scanSnd);SC.scanSnd=null;}}
const loopStop=L=>{try{L.g.gain.setTargetAtTime(0,G.audioCtx.currentTime,0.2);const Q=L.L;setTimeout(()=>{for(const o of Q) try{o.stop();}catch(e){}},900);}catch(e){}};
const BEAM_V=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
// fascio di scansione (cono additivo) da una nave verso un punto; senza punto si spegne
const _v2=new T.Vector3();
function beamSet(key,from,tw,u,a){let b=SC[key];if(!from){if(b){b.parent&&b.parent.remove(b);b.geometry.dispose();b.material.dispose();SC[key]=null;}return;}
  if(!b){b=SC[key]=new T.Mesh(new T.ConeGeometry(26*0.22,26,40,1,true),new T.ShaderMaterial({uniforms:{uT:{value:0},uA:{value:0}},vertexShader:BEAM_V,fragmentShader:BEAM_F,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,fog:false}));
    b.geometry.translate(0,-13,0);G.scene.add(b);}
  b.material.uniforms.uT.value=u;b.material.uniforms.uA.value=a;const d=tw.clone().sub(from),len=d.length();b.position.copy(from);b.quaternion.setFromUnitVectors(_dn,d.normalize());b.scale.set(len*0.012,len/26,len*0.012);}
const BEAM_F=`uniform float uT,uA;varying vec2 vUv;void main(){float a=(1.-vUv.y)*.55+.15,st=.55+.45*sin(vUv.y*40.-uT*9.),ed=pow(sin(vUv.x*3.14159),.6);
  gl_FragColor=vec4(vec3(1.,.35,.75)*a*st*ed*uA,a*st*ed*uA);}`;
// ---- il pubblico scappa: tutti quelli attorno al palco corrono via (lo stato «scappa» del gioco), lontano dal palco ----
function crowdFlee(cx,cz){const L=G.people||[];let n=0;SC.mvf=[];for(const p of L){const x=p.x*G.S3,z=p.yy*G.S3,dx=x-cx,dz=z-cz,d=Math.hypot(dx,dz);if(d>130) continue;
    const l=d||1;p.fdx=dx/l;p.fdy=dz/l;p.state='react';p.react=0.05+Math.random()*0.35;p.fleeDur=16+Math.random()*4;SC.mvf.push(p);
    // (chi si ferma contro una transenna poi «torna al suo posto» camminando: il posto diventa un punto lontano, nella direzione della fuga)
    p.hx=p.x+p.fdx*90;p.hy=p.yy+p.fdy*90;n++;}
  // (il pubblico «fermo» — tribune, dietro le transenne: solo una posizione nel mondo, niente movimento — corre via anche lui: lo si
  //  sposta qui a ogni fotogramma con la posa di corsa del gioco, fermandosi davanti a transenne, muri e mezzi)
  SC.wf=[];const H=G.HUM&&G.HUM.list||[];for(const p of H){if(!p.world) continue;const dx=p.wx-cx,dz=p.wz-cz,d=Math.hypot(dx,dz);if(d>130) continue;
    const l=d||1;SC.wf.push({p,dx:dx/l,dz:dz/l,del:0.05+Math.random()*0.4,dur:14+Math.random()*4,v:4.2+Math.random()*1.2});n++;}
  return n;}
// (chi del pubblico «mobile» si ferma contro una transenna, per il gioco smette di scappare e torna a casa camminando, con calma:
//  qui resta fermo dov'è, e al prossimo stacco d'inquadratura sparisce. Niente nuovi tentativi a ogni fotogramma: ogni prova di
//  passaggio costa, e con centinaia di persone il gioco si fermava)
function crowdKeepFlee(){if(!SC.mvf) return;for(const p of SC.mvf){if(p.alStuck||p.state==='flee'||p.state==='react') continue;p.alStuck=true;p.hx=p.x;p.hy=p.yy;p.state='idle';}}
// (allo stacco: chi si era fermato non c'è più — scala quasi zero, ridisegnato una volta)
function crowdVanishStuck(){const gone=p=>{if(p.alGone) return;p.alGone=true;p.alSc0=p.sc;p.sc=1e-4;p.drawn=false;};
  for(const p of SC.mvf||[]) if(p.alStuck) gone(p);for(const q of SC.wf||[]) if(q.stuck) gone(q.p);}
// (allo stacco dentro l'auto il pubblico non c'è più: scappato tutto. Tutti i gruppi di figure si spengono — senza sfera il gioco non
//  li disegna — e si riaccendono a scena finita)
function crowdHideAll(on){for(const b of (G.HUM&&G.HUM.banks)||[]){if(on){if(b.sphere){b.alSph=b.sphere;b.sphere=null;}}else if(b.alSph){b.sphere=b.alSph;b.alSph=null;}}
  if(G.crowdShadow) G.crowdShadow.visible=!on;if(!on) cardsHide(false);
  if(!on) for(const p of (G.HUM&&G.HUM.list)||[]) if(p.alGone){p.alGone=false;p.alStuck=false;p.sc=p.alSc0||p.sc;p.drawn=false;}}
// (il pubblico lontano lungo la strada è fatto di sagome che non si muovono: allo stacco del boato spariscono — scappati anche loro —
//  e si spengono gli applausi del gioco)
function cardsHide(on){const H=G.HUM,key=G.course+':'+(H&&H.gen);if(CH.cardKey!==key){CH.cardKey=key;CH.cards=[];G.scene.traverse(o=>{if(o.isInstancedMesh&&o.geometry&&o.geometry.attributes.aCard) CH.cards.push(o);});}
  for(const o of CH.cards||[]) o.visible=!on;
  const ca=G.crowdAud,A=G.audioCtx;if(on&&ca&&A){for(const g of [ca.cheer,ca.applause]) if(g&&g.gain.value>0.001) g.gain.setTargetAtTime(0,A.currentTime,0.3);}}
function worldFleeFrame(dt){crowdKeepFlee();if(!SC.wf) return;const S3=G.S3;for(const q of SC.wf){if(q.del>0){q.del-=dt;continue;}const p=q.p;if(q.dur<=0){p.mv=null;continue;}q.dur-=dt;
    const nx=p.wx+q.dx*q.v*dt,nz=p.wz+q.dz*q.v*dt;
    let mx=nx,mz=nz;
    if(!G.crowdPass(p.wx/S3,p.wz/S3,nx/S3,nz/S3,G.CROWD_BLOCK)){let ok=false;
      // (ostacolo: si gira di 50°, 90°, 130° da una parte o dall'altra, sempre via dal palco)
      for(const a of [0.87,-0.87,1.57,-1.57,2.27,-2.27]){const c=Math.cos(a),s_=Math.sin(a),ddx=q.dx*c-q.dz*s_,ddz=q.dx*s_+q.dz*c,tx=p.wx+ddx*q.v*dt,tz=p.wz+ddz*q.v*dt;
        if(G.crowdPass(p.wx/S3,p.wz/S3,tx/S3,tz/S3,G.CROWD_BLOCK)){q.dx=ddx;q.dz=ddz;mx=tx;mz=tz;ok=true;break;}}
      // (chiuso da ogni parte: si ferma, e al prossimo stacco d'inquadratura non c'è più — è scappato da un'altra parte)
      if(!ok){p.mv=null;q.dur=0;q.stuck=true;continue;}}
    p.wx=mx;p.wz=mz;p.wy=G.groundAt(nx/S3,nz/S3);p.mv='run';p.mvYaw=Math.atan2(q.dx,q.dz);}}
// ---- fuga a piedi: i piloti scendono dal palco correndo (camminata accelerata) fino alle portiere, e salgono ----
function fugaStart(S){const C=G.finPC,two=!!S.figs.navigatrice;SC.fuga={};
  const fA=C(-3.75,0,0),fB=C(3.75,0,0),X=two?.7:0,pA=C(-X,0,.15),pB=C(X,0,.15);
  const paths={pilota:[[pA[0],pA[2]],[fA[0],fA[2]],[fA[0],fA[2]-1.6],[2.2,1.4],[1.9,.8]],navigatrice:[[pB[0],pB[2]],[fB[0],fB[2]],[fB[0],fB[2]-1.6],[-2.2,1.4],[-1.9,.8]]};
  // (inPlace: il gioco toglie l'avanzamento già contenuto nella camminata registrata; senza, a ogni ciclo il corpo tornava indietro di colpo)
  // (arrivano alla portiera nell'istante dello stacco dentro l'auto: le portiere non si aprono — sono disegnate sulla carrozzeria —
  //  e così non si vede nessuno sparire; prima di partire restano un attimo col naso all'insù, poi corrono)
  const clip=G.CREW_CLIPS.mc_corsa?'mc_corsa':'mc_camminata',cc=G.CREW_CLIPS[clip];
  for(const id in S.figs){const f=S.figs[id],P=paths[id];if(!P) continue;let Lt=0;for(let k=1;k<P.length;k++) Lt+=Math.hypot(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1]);
    const cv=(cc&&cc.deriva?Math.hypot(cc.deriva[0],cc.deriva[1])/cc.dur:1.25)*f.k,wait=Math.max(0,(SCT.dentro+0.12-SCT.fuga)-Lt/cv);   // (lo stacco arriva un passo prima della portiera: sul movimento, senza vederli sparire)
    SC.fuga[id]={f,P,s:0,wait,clip,done:false};}
  SC.steps=0;}
function fugaFrame(S,dt){if(!SC.fuga) return;let all=true;
  for(const id in SC.fuga){const q=SC.fuga[id];if(!q||!q.f||q.done) continue;all=false;
    if(q.wait>0){q.wait-=dt;if(q.wait>0) continue;q.f.seqE=null;q.f.fadeStart(.3);q.f.setClip(q.clip);q.f.t=Math.random();q.f.inPlace=true;}
    const cc=q.f.clip,cv=(cc&&cc.deriva?Math.hypot(cc.deriva[0],cc.deriva[1])/cc.dur:1.25)*q.f.k,run=cc&&cc===G.CREW_CLIPS.mc_corsa,vv=run?cv:2.4;q.s+=vv*dt;const P=q.P;let go=Math.max(0,q.s),k=1;
    while(k<P.length-1&&go>Math.hypot(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1])){go-=Math.hypot(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1]);k++;}
    const a=P[k-1],b=P[k],dx=b[0]-a[0],dz=b[1]-a[1],dl=Math.hypot(dx,dz)||1e-6,u=Math.min(1,go/dl);
    if(k===P.length-1&&go>=dl){q.done=true;q.f.group.visible=false;doorSound(id==='pilota'?-1:1);continue;}
    q.f.place(a[0]+dx*u,0,a[1]+dz*u,Math.atan2(dx,dz));q.f.update(dt*vv/cv);}
  // (passi di corsa)
  SC.steps+=dt;if(!all&&SC.steps>0.36&&Object.values(SC.fuga).some(q=>q&&!q.done&&q.wait<=0)){SC.steps=0;stepSound();}
  // (tutti dentro: si riaccendono i piloti seduti in macchina)
  if(all) crewIn(S);}
// (piloti seduti in macchina: il gioco riaccende da solo casco e busto del pilota, qui si rimettono seduti entrambi)
function crewIn(S){if(SC.fugaIn) return;SC.fugaIn=true;S.host.hideOn=false;
  const M=G.carModels&&G.carModels[G.curCarId];if(M){try{G.crewSeatsEmpty(M.root,false);}catch(e){}for(const m of G.crewMeshesOf(M.root)) m.visible=true;}}
// ---- partenza in volo (09-12-2026): si solleva girandosi verso la strada (all'indietro rispetto all'arrivo: davanti c'è il palco) e
// vola basso sulla strada. Colpita, l'antigravità si spegne (volaGiu): scende ondeggiando mentre le ruote si riaprono, tocca
// terra con un rimbalzo, scintille e fumo delle gomme, e continua la fuga sulle ruote, fumando ----
function roadW(f){const W=G.wps,N=W.length;f=Math.max(0,Math.min(N-1.001,f));const i=Math.floor(f),u=f-i,a=W[i],b=W[i+1],dh=Math.atan2(Math.sin(b.heading-a.heading),Math.cos(b.heading-a.heading));
  return {x:(a.x+(b.x-a.x)*u)*G.S3,z:(a.y+(b.y-a.y)*u)*G.S3,y:a.elev+(b.elev-a.elev)*u,hd:a.heading+dh*u};}
const FLY_H=1.3,GIU_T=1.3;   // (quota del volo sulla strada; quanto dura la discesa: quanto le ruote a riaprirsi)
function partenzaStart(S){crowdHideAll(true);crewIn(S);for(const id in SC.fuga||{}){const q=SC.fuga[id];if(q&&!q.done){q.done=true;q.f.group.visible=false;}}SC.cab=cabinCam();const cg=G.carGroup;
  SC.car={p0:cg.position.clone(),ry0:cg.rotation.y,i0:G.lastIdx,s:0,v:0,t:0,dy:cg.position.y-G.groundAt(cg.position.x/G.S3,cg.position.z/G.S3),mode:'volo',h:0,hb:0,vb:0};
  G.FIN_FLY=true;SC.eng={rpm:G.IDLE_RPM,thr:0,gear:1,shift:0};}
// colpita in volo: il volo si spegne (anche per il gioco: da qui l'auto è a terra)
function volaGiu(){const c=SC.car;if(!c||c.mode!=='volo') return;c.mode='giu';c.tg=c.t;c.h0=c.h;G.FIN_FLY=false;G.FLY=false;powerDownSound();}
function carFrame(dt){const c=SC.car;if(!c) return;c.t+=dt;const cg=G.carGroup,ST=G.STEP*G.S3;
  // (inversione in aria 1,6 s: si gira di 180° quasi sul posto salendo; poi via lungo la strada, all'indietro. In volo fino a 30
  //  unità/s; colpita rallenta, a terra riaccelera fino a 34)
  const tu=1.6,u=ease(c.t/tu),vT=c.mode==='volo'?30:c.mode==='giu'?20:34,ac=c.mode==='giu'?6:c.mode==='volo'?13:15;
  if(c.t>tu*0.5){c.v+=Math.max(-ac*dt,Math.min(ac*dt,vT-c.v));c.s+=c.v*dt;}
  const r=roadW(c.i0-c.s/ST),ryRoad=Math.atan2(-Math.cos(r.hd),-Math.sin(r.hd));
  let x,z,ry;if(c.t<tu){const side=Math.sin(Math.PI*u)*1.6;x=c.p0.x+(r.x-c.p0.x)*u+Math.cos(c.ry0)*side;z=c.p0.z+(r.z-c.p0.z)*u-Math.sin(c.ry0)*side;ry=c.ry0+Math.atan2(Math.sin(ryRoad-c.ry0),Math.cos(ryRoad-c.ry0))*u;}
  else{x=r.x;z=r.z;ry=ryRoad;}
  // quota sopra la strada: in volo sale a FLY_H (e ondeggia appena); colpita scende sempre più in fretta, ondeggiando; a terra il rimbalzo
  let wob=0;
  if(c.mode==='volo') c.h=(c.hs||0)+(FLY_H-(c.hs||0))*ease(c.t/1.4)+0.05*Math.sin(c.t*2.3);   // (hs: già sollevata — fine terza run, appesa al raggio)
  else if(c.mode==='giu'){const k=Math.min(1,(c.t-c.tg)/GIU_T);c.h=c.h0*(1-k*k);wob=Math.sin((c.t-c.tg)*11)*0.14*(1-k);
    if(k>=1){c.mode='terra';c.h=0;c.vb=1.1;c.hb=0.001;touchDown(x,z,ry);}}
  else if(c.hb>0||c.vb>0){c.vb-=14*dt;c.hb+=c.vb*dt;if(c.hb<=0){c.hb=0;c.vb=c.vb<-1.2?-c.vb*0.3:0;if(c.vb>0) c.hb=0.001;}}
  // (assetto dalla strada vera: quota sotto le quattro ruote, beccheggio e rollio)
  // (groundAt cerca la strada solo vicino a lastIdx — dove l'auto ha tagliato il traguardo —: per queste letture lastIdx è il punto
  //  della strada dove l'auto si trova adesso)
  const li0=G.lastIdx;G.lastIdx=Math.max(0,Math.min(G.wps.length-2,Math.round(c.i0-c.s/ST)));
  const S3=G.S3,fx=Math.sin(ry),fz=Math.cos(ry),rx=Math.cos(ry),rz=-Math.sin(ry),gA=(px,pz)=>G.groundAt(px/S3,pz/S3);
  const hF=gA(x+fx*1.3,z+fz*1.3),hB=gA(x-fx*1.3,z-fz*1.3),hR=gA(x+rx*0.65,z+rz*0.65),hL=gA(x-rx*0.65,z-rz*0.65),hC=gA(x,z);
  G.lastIdx=li0;const air=c.mode!=='terra',y=Math.max((hF+hB+hR+hL)/4,hC)+c.dy+c.h+c.hb;   /* (in cima a un dosso la media delle ruote sta sotto il centro: l'auto ci affondava) */
  const spd=c.px!==undefined&&dt>0?Math.hypot(x-c.px,z-c.pz)/dt:0,yr=c.ry!==undefined&&dt>0?Math.atan2(Math.sin(ry-c.ry),Math.cos(ry-c.ry))/dt:0;c.px=x;c.pz=z;
  // (in volo: beccheggio della strada più morbido e inclinazione in curva; a terra quelli della strada)
  const pit=-Math.atan2(hF-hB,2.6)*(air?0.6:1),rol=air?Math.max(-0.45,Math.min(0.45,-yr*0.22))+wob:Math.atan2(hR-hL,1.3);
  const kk=Math.min(1,dt*(air?4:7));c.pit=c.pit===undefined?pit:c.pit+(pit-c.pit)*kk;c.rol=c.rol===undefined?rol:c.rol+(rol-c.rol)*Math.min(1,dt*(c.mode==='giu'?12:air?4:7));
  c.y=c.y===undefined?y:air||c.hb>0?y:Math.max(y-0.03,c.y+(y-c.y)*Math.min(1,dt*30));   // (sospensioni: a terra niente scatti sui piccoli dossi)
  cg.position.set(x,c.y,z);cg.rotation.order='YXZ';cg.rotation.set(c.pit,ry,c.rol);c.ry=ry;c.fw=[fx,fz];
  // (sterzo dalla curva: volante e mani del pilota la seguono; le ruote girano solo a terra)
  const st=Math.max(-0.5,Math.min(0.5,-yr*1.35/Math.max(spd,2.5)));c.st=(c.st||0)+(st-(c.st||0))*Math.min(1,dt*8);window.__ALIENI.steerOv=c.st;
  if(!air){const m=G.carModels&&G.carModels[G.curCarId];if(m&&m.wheels) for(const w of m.wheels) w.spin.rotation.x+=spd*dt/(w.r||0.35);}
  // motore del gioco: in volo su di giri e regolare; colpito cala e perde colpi; a terra le marce salgono con la velocità
  {const E2=SC.eng;if(E2){const I=G.IDLE_RPM,R=G.RED_RPM,GM=[9,15,22,29,36];
    if(c.mode==='volo'){E2.thr=c.t<0.6?0.4:0.85;E2.rpm=I+(R*0.82-I)*Math.max(0.3,Math.min(1,c.v/30));}
    else if(c.mode==='giu'){const k=(c.t-c.tg)/GIU_T;E2.thr=Math.sin(c.t*37)>0.2?0.5:0;E2.rpm=Math.max(I,E2.rpm-dt*R*0.5);}
    else{let g=E2.gear;while(g<5&&c.v>GM[g-1]*0.96) g++;while(g>1&&c.v<GM[g-2]*0.8) g--;if(g!==E2.gear){E2.gear=g;E2.shift=0.16;}E2.shift-=dt;
      E2.rpm=I+(R*0.95-I)*Math.max(0.32,Math.min(1,c.v/GM[g-1]));E2.thr=E2.shift>0?0.15:(c.v>=33.5?0.7:1);}}}
  // gomme che fumano dopo l'atterraggio
  if(c.mode==='terra'&&c.td!==undefined&&c.t-c.td<0.9&&Math.random()<0.9){for(const sd of [-1,1]){const bx=x-fx*1.3+rx*0.6*sd,bz=z-fz*1.3+rz*0.6*sd;
    G.emitParticle(bx,y-0.2,bz,fx*c.v*0.5+(Math.random()-0.5)*1.5,0.6+Math.random(),fz*c.v*0.5+(Math.random()-0.5)*1.5,G.SMOKE_FX,[200,198,195],0.9,0.8);}}}
// tocca terra: scossone, scintille sotto la scocca, gomme che stridono
function touchDown(x,z,ry){const c=SC.car;c.td=c.t;G.camShake=Math.max(G.camShake,0.7);const y=G.groundAt(x/G.S3,z/G.S3)+0.05;
  for(let i=0;i<40;i++){const a=ry+Math.PI+(Math.random()-0.5)*1.4,sp=3+Math.random()*6;G.emitParticle(x+(Math.random()-0.5)*1.2,y,z+(Math.random()-0.5)*1.2,Math.sin(a)*sp,G.SPARK_FX.kick*(0.2+Math.random()*0.5),Math.cos(a)*sp,G.SPARK_FX,[255,200,120],1,1,1,false);}
  landSound();screechSound();if(window.__ALIENI_IMPACT) try{window.__ALIENI_IMPACT(0.8,'metal');}catch(e){}}
// ---- portale sulla strada davanti all'auto in fuga: si apre, l'auto ci entra ----
function portaleStart(S){const c=SC.car;if(!c) return;const ST=G.STEP*G.S3,sP=c.s+Math.max(55,c.v*2.2),r=roadW(c.i0-sP/ST),w=G.wps[Math.max(0,Math.round(c.i0-sP/ST))]||G.wps[0];
  SC.port={sP,q:portalMake(r.x,r.y,r.z,r.hd+Math.PI,Math.max(3.6,w.half*G.S3+1.2),'end')};portalOpenSound(new T.Vector3(r.x,r.y+3,r.z));}
// camera della fuga: durante l'inversione resta dov'era e guarda l'auto; nella fuga corre DAVANTI all'auto e guarda indietro
// (l'auto che arriva, le navicelle dietro che sparano); dal portale passa DIETRO l'auto e guarda avanti (il portale che si apre
// e l'auto che ci entra). Agganciata all'auto, senza ritardo: con il ritardo l'auto scappava via dal quadro
// camere della fuga: DENTRO l'auto (dal cruscotto verso i piloti seduti, rigida con l'auto anche nell'inversione); poi FUORI,
// davanti all'auto che guarda indietro (l'auto che arriva fumando, le navicelle dietro che sparano); poi DIETRO l'auto verso il
// portale che si apre più avanti e l'auto che ci entra. Ogni passaggio è uno stacco; la camera segue l'auto senza ritardo
function chaseCam(S,dt,t){const c=SC.car;if(!c||!c.fw) return;const cg=G.carGroup,P=cg.position,f=c.fw,n=[f[1],-f[0]];let want,g,fov=60;
  if(t<SCT.esterna&&SC.cab){cg.updateMatrixWorld(true);want=cg.localToWorld(SC.cab.p.clone());g=cg.localToWorld(SC.cab.g.clone());fov=72;}
  else if(t<SCT.portale){want=new T.Vector3(P.x+f[0]*9+n[0]*1.8,P.y+1.5,P.z+f[1]*9+n[1]*1.8);g=new T.Vector3(P.x-f[0]*14,P.y+3.2,P.z-f[1]*14);fov=55;}   // (più bassa e più centrata: con l'auto in volo restava tagliata in fondo al quadro)
  else{want=new T.Vector3(P.x-f[0]*9,P.y+3.4,P.z-f[1]*9);g=new T.Vector3(P.x+f[0]*14,P.y+2,P.z+f[1]*14);}
  S.camW={p:want,g,fov};}
// posto della camera dentro l'abitacolo (coordinate dell'auto): dai piloti seduti, un po' avanti verso il cruscotto, che li guarda
function cabinCam(){const M=G.carModels&&G.carModels[G.curCarId],root=M&&M.root,cg=G.carGroup;if(!root) return null;cg.updateMatrixWorld(true);
  const bb=new T.Box3(),inv=new T.Matrix4().copy(cg.matrixWorld).invert();let n=0;for(const m of G.crewMeshesOf(root)){if(!m.visible) continue;m.updateMatrixWorld(true);const b=new T.Box3().setFromObject(m).applyMatrix4(inv);bb.union(b);n++;}
  if(!n||bb.isEmpty()) return null;const c=bb.getCenter(new T.Vector3()),top=bb.max.y,fr=bb.max.z;
  // (dentro l'abitacolo: davanti ai piloti, all'altezza del cruscotto, in mezzo ai due sedili; li guarda entrambi)
  return {p:new T.Vector3(c.x*0.15,top-0.1,fr+0.14),g:new T.Vector3(c.x*0.5,top-0.22,c.z-0.25)};}
function finFrameAlien(S,dt){if(!SC.on||SC.S!==S) return;if(!S.on){sceneEnd();return;}const t=S.T-S.alT0,an=S.host.parent;if(!an){sceneEnd();return;}an.updateMatrixWorld();
  const cam=G.camera,chase=t>=SCT.dentro;
  if(chase){carFrame(dt);chaseCam(S,dt,t);}
  if(t>=SCT.fuga) fugaFrame(S,dt);
  worldFleeFrame(dt);
  // (le navicelle compaiono in cielo a 0,6 s dallo stacco: lampo e anello dell'onda d'urto dove sono, e il boato nello stesso istante;
  //  prima il boato partiva allo stacco e le luci erano già lì)
  // (ognuna compare quando entra davvero nel campo visivo — entro la distanza che il gioco disegna —: lampo, anello e boato insieme.
  //  Prima il boato partiva a tempo fisso, quando erano ancora oltre quella distanza e non si vedevano)
  for(const s of CH.ships){const M=s.k==='mother';let wp,vel;
    if(!chase||!SC.car||!SC.car.fw){const lp=scenePath(s.k,t),lp2=scenePath(s.k,t+0.05);wp=an.localToWorld(new T.Vector3(lp[0],lp[1],lp[2]));vel=an.localToWorld(new T.Vector3(lp2[0],lp2[1],lp2[2])).sub(wp).divideScalar(0.05);}
    else{// inseguimento: dietro e sopra l'auto in fuga (l'esploratrice più vicina, che ondeggia di lato), con passaggio morbido
      const c=SC.car,cg=G.carGroup.position,fx=c.fw[0],fz=c.fw[1],sd=Math.sin(t*1.3)*5,back=M?42:17,up=M?24:8;
      const want=new T.Vector3(cg.x-fx*back+fz*sd*(M?0.3:1),cg.y+up,cg.z-fz*back-fx*sd*(M?0.3:1));
      if(SC.port&&c.s>SC.port.sP-30) want.y+=(c.s-(SC.port.sP-30))*1.5;   // (davanti al portale si alzano: restano di qua)
      s.cp=s.cp||s.pos.clone();const k=Math.min(1,dt*(M?1.2:2.2));const prev=s.cp.clone();s.cp.lerp(want,k);wp=s.cp.clone();vel=wp.clone().sub(prev).divideScalar(Math.max(dt,1e-3));}
    s.pos.copy(wp);s.vel.copy(vel);s.g.position.copy(wp);
    if(s.appT==null&&(chase||wp.distanceTo(cam.position)<cam.far*0.85)){s.appT=t;if(!chase){shockRing(wp.clone(),M?60:42);boomSound(cam.position.clone().add(new T.Vector3(0,25,0)),M?1.2:1);G.camShake=Math.max(G.camShake,0.25);}}
    const appA=s.appT==null?0:Math.min(1,(t-s.appT)/0.2);s.g.visible=appA>0;
    // prua lungo il moto se veloce, se no verso l'auto; beccheggio con la salita/discesa
    const sp=vel.length(),car=G.carGroup.position,dir=sp>12?vel:new T.Vector3(car.x-wp.x,0,car.z-wp.z);
    const yT=-Math.atan2(dir.z,dir.x),dY=Math.atan2(Math.sin(yT-s.yaw),Math.cos(yT-s.yaw));s.yaw+=dY*Math.min(1,dt*(sp>12?6:2));
    const pT=sp>12?Math.max(-0.6,Math.min(0.6,Math.atan2(vel.y,Math.hypot(vel.x,vel.z)))):-0.12;s.pit=(s.pit||0)+(pT-(s.pit||0))*Math.min(1,dt*3);
    s.g.rotation.set(Math.sin(t*0.7+(M?0:1))*0.06,s.yaw,s.pit,'YXZ');
    // stella e scia finché è lontana
    const d=wp.distanceTo(cam.position),far=chase?0:Math.max(0,Math.min(1,(d-60)/120));
    s.star.position.copy(wp);s.star.scale.setScalar(Math.max(4,d*0.035)*(M?1.3:1));s.star.material.opacity=far*0.95*appA;
    s.trH.unshift(wp.clone());if(s.trH.length>60) s.trH.length=60;
    s.tr.forEach((q,i)=>{const h=s.trH[Math.min(s.trH.length-1,(i+1)*3)];q.position.copy(h);q.scale.setScalar(Math.max(2,d*0.03)*(1-i/14)*(M?1.2:1));q.material.opacity=far*0.8*(1-i/14)*appA;});
    // frenata: boato, onda d'urto; e il pubblico scappa
    const tb=SCT.discesa+(M?2.2:1.8);if(!SC.boom[s.k]&&t>tb){SC.boom[s.k]=1;boomSound(wp,M?1.3:1);shockRing(wp.clone().setY(wp.y-(M?2.5:1.5)),M?14:7);G.camShake=Math.max(G.camShake,M?0.5:0.35);
      if(!SC.fled){SC.fled=true;const pq=G.finPC(0,0,4),pc=an.localToWorld(new T.Vector3(pq[0],pq[1],pq[2]));SC.fledN=crowdFlee(pc.x,pc.z);panicSound();}}
    N.update(s.g,dt,S.T);engineFrame(s,CH.camV);}
  // scansione: fascio dalla pancia della madre verso un punto che scorre fra palco e auto; quando i piloti scappano li cerca
  // (li insegue con ritardo, girandoci attorno) fino a quando salgono in macchina
  const mo=CH.ships[1],t0=SCT.scansione,t1=SCT.dentro;
  // (09-12-2026: «i raggi che scansionano ad un certo punto devono tutti e due puntare alla macchina»: c'è anche il fascio
  //  dell'esploratrice, che cerca fra il pubblico; quando i piloti sono quasi alle portiere tutti e due si chiudono sull'auto)
  const C=G.finPC,tLock=SCT.fuga+3.4,lockK=ease((t-tLock)/0.7),car=carC();
  const beamAim=(key,u,tq,follow)=>{let tw=an.localToWorld(new T.Vector3(tq[0],tq[1],tq[2]));
    if(follow&&SC.fuga){const m=new T.Vector3();let n=0;for(const id in SC.fuga){const q=SC.fuga[id];if(q&&q.f&&q.f.group.visible){m.add(q.f.group.getWorldPosition(new T.Vector3()));n++;}}
      if(n){m.multiplyScalar(1/n);m.x+=Math.sin(u*2.1)*1.6;m.z+=Math.cos(u*1.7)*1.6;}else m.copy(SC[key]||tw);tw=m;}
    SC[key]=SC[key]?SC[key].lerp(tw,Math.min(1,dt*1.6)):tw.clone();const w=SC[key].clone();
    if(lockK>0) w.lerp(_v.copy(car).add(_v2.set(Math.sin(t*5.3+u)*0.25,-0.3,Math.cos(t*4.7+u)*0.25)),lockK);return w;};
  if(t>t0+0.2&&t<t1){const u=t-t0-0.2;beamSet('beam',gunAt(mo),beamAim('bT',u,C(Math.sin(u*1.4)*5,0,6+Math.sin(u*0.9)*6),true),u,Math.min(1,u*2)*Math.min(1,(t1-t)*2)*(1+0.3*lockK));if(!SC.scanSnd) SC.scanSnd=scanSound();}
  else{beamSet('beam',null);if(SC.scanSnd){loopStop(SC.scanSnd);SC.scanSnd=null;}}
  if(t>t0+1.2&&t<t1){const u=t-t0-1.2;beamSet('beam2',gunAt(CH.ships[0]),beamAim('bT2',u,C(Math.sin(u*1.1+2)*7,0,4+Math.cos(u*0.8)*7),false),u,0.8*Math.min(1,u*2)*Math.min(1,(t1-t)*2)*(1+0.3*lockK));}
  else beamSet('beam2',null);
  // inseguimento in volo: due colpi dell'esploratrice che finiscono sulla strada accanto all'auto (mancati per poco), poi la carica
  // e il colpo che la prende (segue l'auto fino a raggiungerla): il volo si spegne (vedi volaGiu)
  const sc=CH.ships[0];
  if(chase&&SC.car&&SC.car.fw){for(const [tt,off] of [[SCT.esterna+0.6,3],[SCT.esterna+1.1,-3.4]]){const key='sh'+tt;if(t>=tt&&!SC[key]){SC[key]=1;const cg=G.carGroup.position,f=SC.car.fw;
      const to=new T.Vector3(cg.x+f[0]*16+f[1]*off,0,cg.z+f[1]*16-f[0]*off);to.y=G.groundAt(to.x/G.S3,to.z/G.S3)+0.1;chargeSound(sc,0.3,0.25);const b=boltNew(gunAt(sc),to,60,false);b.scene=true;}}}
  const c0=SCT.esterna+1.4;
  if(chase&&t>c0&&t<c0+0.6){const k=(t-c0)/0.6;sc.g.userData.charge=k;arcsDraw(sc.arc,dt,sc.ext,0.03,0.25+0.75*k,sc.ctr);if(!SC.chg){SC.chg=1;chargeSound(sc,0.6,0.45);}}
  else{sc.arc.mesh.visible=false;sc.g.userData.charge=Math.max(0,(sc.g.userData.charge||0)-dt*2);}
  if(chase&&t>=c0+0.6&&!SC.fired&&SC.car){SC.fired=true;const b=boltNew(gunAt(sc),carC().clone(),80,false);b.scene=true;b.hitsCar=true;b.home=true;}
  // portale: l'auto lo attraversa → lampo, tunnel, titolo; poi il riepilogo sopra il tunnel
  if(SC.port&&SC.car&&!SC.end&&SC.car.s>=SC.port.sP){SC.end=t;teleSound();tunnelOn();SC.eng=null;try{E('if(sfxBus&&audioCtx) sfxBus.gain.setTargetAtTime(0,audioCtx.currentTime,0.08)');}catch(e){}   /* (dentro il portale il motore dell'auto non si sente più) */
    setTimeout(()=>{G.finTitolo('Sbloccata: terza run 🛸','Il volo è fuori uso: si corre a terra, con due navicelle a caccia in ogni stage');const e=document.getElementById('finTitolo');if(e) e.style.zIndex='2147483001';},500);}
  if(SC.end&&t-SC.end>3.2&&!SC.menu){SC.menu=true;sceneEnd();tunnelToMenu();return;}
  // proiettili della scena: arrivano e lasciano l'impronta
  for(const b of CH.bolts){if(!b.scene||b.dead) continue;
    if(b.home){const r=carC().clone().sub(b.grp.position),L=r.length();b.dir.copy(r.normalize());b.core.quaternion.setFromUnitVectors(_v.set(0,1,0),b.dir);b.len=b.d+L;}   // (segue l'auto)
    const step=b.v*dt;b.grp.position.addScaledVector(b.dir,step);b.d+=step;boltSoundFrame(b,CH.camV);
    if(b.d>=b.len){b.dead=true;G.camShake=Math.max(G.camShake,0.6);if(b.hitsCar){sceneCarHit();volaGiu();}else scorch(b.to,false);}}
  // fulmini sulla carrozzeria dopo il colpo; e da lì l'auto fuma (dal vano motore, ovunque la porti la fuga)
  if(SC.arcT>0){SC.arcT-=dt;if(CH.carPts) arcsDrawPts(CH.carArc,dt,CH.carPts,0.034,Math.max(0,SC.arcT/0.9));}else if(CH.carArc) CH.carArc.mesh.visible=false;
  if(SC.smoke){const cg=G.carGroup,ry=cg.rotation.y,fx=Math.sin(ry),fz=Math.cos(ry);SC.smA=(SC.smA||0)+dt*(SC.car&&SC.car.v>5?34:20);
    // (escono con la velocità dell'auto e restano indietro piano piano, scorrendo sul cofano: nati fermi davanti al muso, con l'auto
    //  che corre verso la camera ogni sbuffo la copriva per un fotogramma e poi veniva sorpassato — l'auto «sfarfallava»)
    const cv=SC.car&&SC.car.fw?SC.car.v*0.92:0,vx=fx*cv,vz=fz*cv;
    while(SC.smA>=1){SC.smA-=1;const x=cg.position.x+fx*0.8+(Math.random()-0.5)*0.4,z=cg.position.z+fz*0.8+(Math.random()-0.5)*0.4,y=cg.position.y+0.55;
      if(Math.random()<0.3) G.emitParticle(x,y,z,vx+(Math.random()-0.5)*0.4,G.FIRE_FX.kick*(0.7+Math.random()*0.5),vz+(Math.random()-0.5)*0.4,G.FIRE_FX,Math.random()<0.4?[255,222,128]:[255,122,32],1.2,1,1,true);
      else G.emitParticle(x,y+0.15,z,vx+(Math.random()-0.5)*0.6,G.SMOKE_FX.kick*(0.5+Math.random()*0.5),vz+(Math.random()-0.5)*0.6,G.SMOKE_FX,[34,31,30],1.1,0.9);}}
  for(let i=CH.bolts.length-1;i>=0;i--) if(CH.bolts[i].dead&&CH.bolts[i].scene){const b=CH.bolts[i];boltSoundEnd(b);G.scene.remove(b.grp);b.core.geometry.dispose();CH.bolts.splice(i,1);}
  for(const m of CH.marks){m.t+=dt;const k=m.t/0.5;m.fl.scale.setScalar((m.big?9:6)*Math.min(1,k*3));m.fl.material.opacity=Math.max(0,1-k);if(m.em) m.em.material.opacity=Math.max(0,1-m.t/4);}
  fxFrame(dt);portalsFrame(dt);}
// l'auto colpita nella scena: scintille rosa, lampo, fulmini sulla carrozzeria, scossone, suono dell'urto; poi fuma
function sceneCarHit(){const p=carC().clone();
  for(let i=0;i<50;i++){const a=Math.random()*6.28,sp=2+Math.random()*5;G.emitParticle(p.x,p.y+0.2,p.z,Math.cos(a)*sp,G.SPARK_FX.kick*(0.4+Math.random()),Math.sin(a)*sp,G.SPARK_FX,[255,150,200],1,1,1,false);}
  for(let i=0;i<10;i++) G.emitParticle(p.x,p.y+0.3,p.z,(Math.random()-0.5)*2,1.5+Math.random()*2,(Math.random()-0.5)*2,G.BLAST_FX,[255,90,150],0.6,0.8,1,true);
  SC.arcT=0.9;SC.smoke=true;G.camShake=Math.max(G.camShake,0.9);carHitSound(true);blastSound(p,0.8);if(window.__ALIENI_IMPACT) try{window.__ALIENI_IMPACT(1,'metal');}catch(e){}}
// il riepilogo della run compare SOPRA il tunnel, che continua a scorrere sullo sfondo (il riquadro del gioco sta a z-index 10);
// il tunnel si spegne quando si esce dal riepilogo
function tunnelToMenu(){if(TUN.el) TUN.el.style.zIndex='9';const ft=document.getElementById('finTitolo');if(ft) ft.remove();
  try{E('if(SEQ.on) seqStop();endFinish()');}catch(e){}
  const ov=document.getElementById('overlay'),chk=()=>{if(ov&&!ov.classList.contains('hide')){setTimeout(chk,300);return;}tunnelOff();if(TUN.el) TUN.el.style.zIndex='2147483000';portalsClear();};setTimeout(chk,800);}
// onda d'urto della frenata: anello orizzontale sotto la nave che si allarga e svanisce, con un lampo
function shockRing(p,R){const ring=new T.Mesh(new T.TorusGeometry(1,0.06,8,72),new T.MeshBasicMaterial({color:0xffb0e0,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));
  ring.rotation.x=Math.PI/2;ring.position.copy(p);G.scene.add(ring);const fl=new T.Sprite(new T.SpriteMaterial({map:GT,color:0xffe0f2,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));fl.position.copy(p);G.scene.add(fl);
  CH.fx.push({t:0,life:1.1,fl,ring,st:[],R,shock:true});}
// prova: l'ultimo stage della carriera (run 2: la scena con gli alieni; run 1: la fine della prima run, l'auto che vola via), l'auto portata a ridosso del traguardo; la cerimonia parte da sola
function sceneTest(run){run=run||2;stop();clearAll();SC.on=false;
  // (pilota di prova: la cerimonia vera, ma senza salvare risultati né sbloccare la terza run al pilota vero)
  if(G.pilot.trim().toLowerCase()!=='karmatest'){CH.pilot0=G.pilot;G.setPilot('karmatest');}
  E(`(()=>{gameMode='career';careerRun=${run};FLY_FORCE=${run===2};stageTimes=Array.from({length:TOTAL_STAGES-1},()=>150+Math.random()*80);hideTitle();overlay.classList.add('hide');
    LOADUI.run(()=>{loadStage(TOTAL_STAGES);running=true;beginCountdown();},TOTAL_STAGES,COURSE_ORDER[TOTAL_STAGES-1]);})()`);
  const wait=()=>{if(G.running&&G.countdownT<=0&&G.course===G.COURSE_ORDER[G.TOTAL_STAGES-1]){setTimeout(()=>E('(()=>{if(finishing||stageDone||partyOn||SEQ.on) return;const i=finishIdx-14,w=wps[i];car.x=w.x;car.y=w.y;car.angle=w.heading;car.vy=0;car.speed=60;lastIdx=i;VB.init=false;})()'),300);}else setTimeout(wait,200);};setTimeout(wait,500);}

// ---- suoni della scena (canale proprio verso l'uscita generale: a gara finita gli effetti del gioco possono essere spenti) ----
// boato dell'onda d'urto (all'apparire e alla frenata), ronzio della scansione, urla del pubblico, passi di corsa,
// portiere, sgommata, apertura del portale (il motore dell'auto in fuga è quello del gioco)
function boomSound(p,k){const S=snd();if(!S) return;alDuck(0.4,1.1);const A=S.A,t=A.currentTime,out=outAt(S,p,1.6*k,0.9,90);
  {const o=A.createOscillator(),g=A.createGain(),d=shaper(A,1.5);o.frequency.setValueAtTime(55,t);o.frequency.exponentialRampToValueAtTime(22,t+1.6);g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(1,t+0.02);g.gain.exponentialRampToValueAtTime(0.0001,t+1.7);o.connect(d);d.connect(g);g.connect(out);o.start(t);o.stop(t+1.8);}
  {const n=nsrc(A,t,t+1.6),lp=filt(A,'lowpass',2400,0.7),g=A.createGain();lp.frequency.setValueAtTime(2400,t);lp.frequency.exponentialRampToValueAtTime(120,t+1.4);g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(1,t+0.01);g.gain.exponentialRampToValueAtTime(0.0001,t+1.5);n.connect(lp);lp.connect(g);g.connect(out);}}
function scanSound(){const S=snd();if(!S) return null;alsLoad();const A=S.A,g=A.createGain();g.gain.setValueAtTime(0,A.currentTime);g.gain.linearRampToValueAtTime(0.55,A.currentTime+0.5);g.connect(S.dry);const L=[];
  // (mix dei tre raggi scelti: il traente e il fascio in primo piano, il laser sotto)
  for(const [n,v] of [['raggio_traente',0.7],['raggio_fascio',0.55],['raggio_laser',0.3]]){const b=ALS.b[n];if(b){const s0=alsPlay(S,n,g,{loop:true,gain:v,off:Math.random()*Math.max(0,b.duration-1)});if(s0) L.push(s0);}}
  return {g,L};}
// ---- folla in preda al panico (09-12-2026: «serve l'audio del pubblico impaurito che scappa»; le urla sintetizzate «sembravano un
// effetto delle navicelle»): registrazioni vere da Pixabay (licenza Pixabay, uso libero anche nei giochi), tagliate a 10,5 s con
// strumenti/taglia_mp3.py: suoni/folla_panico_urla.mp3 («Crowd Panic Scream 1», time-traveling-city) e suoni/folla_panico_fondo.mp3
// («CrowdPanic», freesound_community). Si caricano all'inizio della scena; al boato partono insieme, con il calpestio di chi corre,
// e tutto si allontana (più basso e più cupo)
let PANIC=null;
function panicPrep(){const A=G.audioCtx;if(!A||(PANIC&&PANIC.A===A)) return;const P=PANIC={A,b:{}};
  for(const k of ['urla','fondo']) fetch('suoni/folla_panico_'+k+'.mp3').then(r=>r.arrayBuffer()).then(ab=>A.decodeAudioData(ab)).then(b=>{P.b[k]=b;}).catch(()=>{});}
function panicSound(){const S=snd();if(!S) return;panicPrep();const A=S.A,t=A.currentTime,out=A.createGain(),lp=filt(A,'lowpass',12000,0.5);
  out.gain.setValueAtTime(0.0001,t);out.gain.exponentialRampToValueAtTime(1,t+0.15);out.gain.setValueAtTime(1,t+3);out.gain.exponentialRampToValueAtTime(0.0001,t+10);
  lp.frequency.setValueAtTime(12000,t+2);lp.frequency.exponentialRampToValueAtTime(1100,t+9.5);   // (si allontanano)
  lp.connect(out);out.connect(S.dry);const ws=A.createGain();ws.gain.value=0.3;out.connect(ws);ws.connect(S.wet);
  for(const [k,g0] of [['urla',2.0],['fondo',0.5]])   // (le urla sono registrate più piano: picco 0,28 contro 0,62)
  {const b=PANIC&&PANIC.b[k];if(!b) continue;const s=A.createBufferSource(),g=A.createGain();s.buffer=b;g.gain.value=g0;s.connect(g);g.connect(lp);s.start(t,0);s.stop(t+10.4);}
  // calpestio di chi corre via (passi fitti, sempre più lontani)
  for(let i=0;i<70;i++){const d=Math.random()*7,s=A.createBufferSource(),f=filt(A,'lowpass',500+Math.random()*500,1),g=A.createGain(),q=t+0.2+d;s.buffer=noiseBuf(A);
    g.gain.setValueAtTime(0.0001,q);g.gain.exponentialRampToValueAtTime(0.14*(1-d/8),q+0.004);g.gain.exponentialRampToValueAtTime(0.0001,q+0.06);s.connect(f);f.connect(g);g.connect(lp);s.start(q,Math.random()*1.5);s.stop(q+0.08);}}
function stepSound(){const S=snd();if(!S) return;const A=S.A,t=A.currentTime,n=A.createBufferSource(),lp=filt(A,'lowpass',500+Math.random()*300,1),g=A.createGain();n.buffer=noiseBuf(A);
  g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.35,t+0.004);g.gain.exponentialRampToValueAtTime(0.0001,t+0.07);n.connect(lp);lp.connect(g);g.connect(S.dry);n.start(t,Math.random()*1.5);n.stop(t+0.1);}
function doorSound(side){const S=snd();if(!S) return;const A=S.A,t=A.currentTime,out=A.createGain();out.gain.value=0.8;out.connect(S.dry);
  {const o=A.createOscillator(),g=A.createGain();o.frequency.setValueAtTime(110,t);o.frequency.exponentialRampToValueAtTime(60,t+0.15);g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.8,t+0.004);g.gain.exponentialRampToValueAtTime(0.0001,t+0.2);o.connect(g);g.connect(out);o.start(t);o.stop(t+0.25);}
  {const n=nsrc(A,t,t+0.2),bp=filt(A,'bandpass',900,2),g=A.createGain();g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.6,t+0.003);g.gain.exponentialRampToValueAtTime(0.0001,t+0.12);n.connect(bp);bp.connect(g);g.connect(out);}}
// l'antigravità che si spegne e l'auto che ricade sulla strada: campioni veri scelti dall'utente (09-12-2026, «proviamo un mix»),
// Pixabay: «Power Down» (89297), «Power down» (45784), «Turning down power» (48657); «Car Crash Sound» (376882),
// «Boulder Impact» (487673), «Thump» (105302). Mescolati, con una dissolvenza comune
function powerDownSound(){const S=snd();if(!S) return;alsLoad();const A=S.A,t=A.currentTime,out=outAt(S,carC(),1.1,0.4,40),L=3.2;
  const M=A.createGain();M.gain.setValueAtTime(1,t);M.gain.setValueAtTime(1,t+L*0.55);M.gain.exponentialRampToValueAtTime(0.0001,t+L);M.connect(out);
  for(const [n,v] of [['spegni1',0.6],['spegni2',0.45],['spegni3',0.8]]) alsPlay(S,n,M,{gain:v,stop:t+L+0.05});}
function landSound(){const S=snd();if(!S) return;alsLoad();alDuck(0.5,0.6);const out=outAt(S,carC(),1.2,0.3,40);
  alsPlay(S,'atterra3',out,{gain:0.85,off:0.08});alsPlay(S,'atterra2',out,{gain:0.7});alsPlay(S,'atterra1',out,{gain:0.55});}
function screechSound(){const S=snd();if(!S) return;const A=S.A,t=A.currentTime,out=A.createGain();out.gain.value=0.8;out.connect(S.dry);const ws=A.createGain();ws.gain.value=0.3;out.connect(ws);ws.connect(S.wet);
  for(const f of [1900,2600,3300]){const n=nsrc(A,t,t+1.8),bp=filt(A,'bandpass',f,14),g=A.createGain(),lf=A.createOscillator(),lg=A.createGain();lf.frequency.value=7+Math.random()*5;lg.gain.value=f*0.04;lf.connect(lg);lg.connect(bp.frequency);lf.start(t);lf.stop(t+1.8);
    g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.9,t+0.08);g.gain.setValueAtTime(0.9,t+1.1);g.gain.exponentialRampToValueAtTime(0.0001,t+1.7);n.connect(bp);bp.connect(g);g.connect(out);}}
function portalOpenSound(p){const S=snd();if(!S) return;const A=S.A,t=A.currentTime,out=outAt(S,p,1.3,0.8,60);
  {const n=nsrc(A,t,t+1.6),hp=filt(A,'highpass',300,0.7),g=A.createGain();hp.frequency.setValueAtTime(300,t);hp.frequency.exponentialRampToValueAtTime(5000,t+1.2);g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.8,t+1.1);g.gain.exponentialRampToValueAtTime(0.0001,t+1.5);n.connect(hp);hp.connect(g);g.connect(out);}
  {const o=A.createOscillator(),g=A.createGain();o.frequency.setValueAtTime(40,t+1);o.frequency.exponentialRampToValueAtTime(90,t+1.6);g.gain.setValueAtTime(0.0001,t+1);g.gain.exponentialRampToValueAtTime(0.7,t+1.1);g.gain.exponentialRampToValueAtTime(0.0001,t+2.2);o.connect(g);g.connect(out);o.start(t+1);o.stop(t+2.3);}}

// ================= SUONI DEGLI ALIENI =================
// (rifatti il 08-12-2026: «il suono delle navicelle e dei colpi va migliorato di molto, sembra un giocattolo». Niente più
// singoli oscillatori che salgono di tono: strati di rumore filtrato, risonatori, saturazione, bassi profondi, riverbero del
// gioco, effetto Doppler e distanza (volume e passa-basso), posizione a destra/sinistra.)
// Uscita: bus degli effetti del gioco (secco) + mandata al riverbero. SNDX: contesto di prova (OfflineAudioContext).
let SND=null,SND2=null,SNDX=null,NOISE=null;
// volume di tutti gli effetti delle navicelle (colpi, carica, motori, esplosioni, raggio, portali, auto colpita): ×2,6, circa +8,3 dB,
// e si sentono da più lontano (navicelle enormi: distanze di riferimento 38-60 invece di 18-32, minimo 12%);
// in più i colpi, le esplosioni e l'auto colpita abbassano per un attimo il motore dell'auto (alDuck → engDuck del gioco)
// (09-12-2026: «alza bene i volumi di tutti gli effetti delle navicelle che risultano un po' bassi»)
const AL_VOL=2.6;   // (1,7 non bastava: con il motore su di giri i colpi restavano allo stesso livello e ne erano coperti)
function snd(){awNote();if(SNDX) return SNDX;const A=G.audioCtx;if(!A||!G.sfxBus) return null;
  // (durante la scena d'arrivo: canale proprio verso l'uscita generale — a gara finita il bus degli effetti del gioco può essere spento)
  if(SC.on&&G.masterGain){if(!SND2||SND2.A!==A){const dry=A.createGain();dry.gain.value=0.9*AL_VOL;dry.connect(G.masterGain);const wet=A.createGain();wet.gain.value=0.5*AL_VOL;wet.connect(G.reverb||dry);const an=A.createAnalyser();an.fftSize=256;dry.connect(an);wet.connect(an);SND2={A,dry,wet,an,buf:new Float32Array(256)};}return SND2;}
  if(SND&&SND.A===A) return SND;
  const dry=A.createGain();dry.gain.value=AL_VOL;dry.connect(G.sfxBus);const wet=A.createGain();wet.gain.value=0.5*AL_VOL;wet.connect(G.reverb||G.sfxBus);
  const an=A.createAnalyser();an.fftSize=256;dry.connect(an);
  return SND={A,dry,wet,an,buf:new Float32Array(256)};}
// (protezione: se nel ramo degli alieni compare un valore non valido, il ramo si stacca e si rifà: gli altri suoni del gioco non
//  devono mai sparire per colpa di uno di questi)
function sndGuard(){const S=SND;if(!S||!S.an) return;S.an.getFloatTimeDomainData(S.buf);for(const v of S.buf) if(!isFinite(v)){
  CH.guardN=(CH.guardN||0)+1;G.fsMsg('🔊 audio alieni ripristinato',1500);try{S.dry.disconnect();S.wet.disconnect();}catch(e){}SND=null;for(const s of CH.ships) engineKill(s);for(const b of CH.bolts) b.snd=null;console.warn('alieni: ramo audio ripristinato');return;}}
const noiseBuf=A=>{if(NOISE&&NOISE.sampleRate===A.sampleRate) return NOISE;const n=A.sampleRate*2,b=A.createBuffer(1,n,A.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++) d[i]=Math.random()*2-1;return NOISE=b;};
const DC={};
function shaper(A,k){const w=A.createWaveShaper();if(!DC[k]){const n=1024,c=new Float32Array(n);for(let i=0;i<n;i++){const x=i/(n-1)*2-1;c[i]=Math.tanh(k*x)/Math.tanh(k);}DC[k]=c;}w.curve=DC[k];w.oversample='2x';return w;}
const nsrc=(A,t,end)=>{const n=A.createBufferSource();n.buffer=noiseBuf(A);n.loop=true;n.start(t,Math.random()*1.5);if(end) n.stop(end);return n;};
const filt=(A,type,f,q)=>{const b=A.createBiquadFilter();b.type=type;b.frequency.value=f;if(q!==undefined) b.Q.value=q;return b;};
const vol=p=>Math.max(0,1-p.distanceTo(G.camera.position)/160);
// uscita di un suono nel punto p: volume e chiarezza secondo la distanza dalla camera, posizione nello stereo, riverbero
// ---- campioni registrati delle navicelle (09-12-2026, scelti dall'utente nel confronto; Pixabay, licenza Pixabay) in gioco/suoni/al_*.mp3:
// motore (ronzio «Spaceship hum low frequency», nucleo «Drone propulsion core»), raggio della scansione («Tractor Beam», «Beam»,
// «laser beam»), colpi («Laser Shot 04», «Laser zap»), carica («Energy Charge-Up»), esplosione a terra («Sci-Fi Explosion 1»),
// uscita dal portale («Magic Teleport Whoosh»), auto colpita (urto + due scariche). Si caricano una volta; diventano mono (il «Beam» suona solo a destra) e alla stessa
// altezza (picco 0,9); i loop sfumano l'ultimo 0,6 s nell'inizio
const ALS={state:0,b:{}},ALS_FILES=['motore_ronzio','motore_nucleo','raggio_traente','raggio_fascio','raggio_laser','colpo_esploratrice','colpo_madre','carica','esplosione','uscita_portale','auto_colpo','auto_scarica1','auto_scarica2','spegni1','spegni2','spegni3','atterra1','atterra2','atterra3'];
function alsLoad(){const A=G&&G.audioCtx;if(!A||ALS.state) return;ALS.state=1;
  for(const n of ALS_FILES) fetch('suoni/al_'+n+'.mp3').then(r=>r.arrayBuffer()).then(ab=>A.decodeAudioData(ab)).then(b=>{ALS.b[n]=alsMono(A,b,/^(motore|raggio)/.test(n));}).catch(()=>{});}
function alsMono(A,b,loop){const sr=b.sampleRate,N=b.length,m=new Float32Array(N);for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<N;i++) m[i]+=d[i];}
  const x=loop?Math.floor(0.6*sr):0,L=N-x,o=A.createBuffer(1,L,sr),d=o.getChannelData(0);let pk=0;
  for(let i=0;i<L;i++){let v=m[i];if(i<x){const u=i/x;v=m[i]*Math.sin(u*Math.PI/2)+m[N-x+i]*Math.cos(u*Math.PI/2);}d[i]=v;const a=Math.abs(v);if(a>pk) pk=a;}
  const k=pk>0?0.9/pk:1;for(let i=0;i<L;i++) d[i]*=k;return o;}
function alsPlay(S,name,out,o){const b=ALS.b[name];if(!b||!out) return null;o=o||{};const A=S.A,s0=A.createBufferSource();s0.buffer=b;if(o.rate) s0.playbackRate.value=o.rate;if(o.loop) s0.loop=true;
  let last=s0;if(o.gain!=null){const g=A.createGain();g.gain.value=o.gain;s0.connect(g);last=g;}last.connect(out);s0.start(o.at||A.currentTime,Math.min(o.off||0,Math.max(0,b.duration-0.05)));if(o.stop) s0.stop(o.stop);return s0;}
function alDuck(depth,dur){try{if(CH.on||SC.on) G.engDuck(depth,dur);}catch(e){}}
function outAt(S,p,gain,wet,near0){const A=S.A,d=p?p.distanceTo(G.camera.position):8,near=1/(1+(d/(near0||22))**2),g=A.createGain();g.gain.value=gain*Math.max(0.12,near);
  const lp=filt(A,'lowpass',700+11000*near,0.5);g.connect(lp);let last=lp;
  if(A.createStereoPanner&&p){const pn=A.createStereoPanner();_a.copy(p).project(G.camera);pn.pan.value=_a.z>1?0:Math.max(-0.8,Math.min(0.8,_a.x*0.8));lp.connect(pn);last=pn;}
  last.connect(S.dry);const ws=A.createGain();ws.gain.value=wet;last.connect(ws);ws.connect(S.wet);if(window.__alProbe) window.__alProbe(last,'outAt '+(new Error().stack.split(String.fromCharCode(10))[2]||'').trim());return g;}
// scariche elettriche: pacchetti brevissimi di rumore acuto, sempre più fitti fra ta e tb
function zaps(S,dest,ta,tb,g,dens){const A=S.A;let t=ta;while(t<tb){const u=(t-ta)/Math.max(0.01,tb-ta),n=A.createBufferSource(),hp=filt(A,'highpass',2500+Math.random()*4000,0.7),gg=A.createGain(),d=0.004+Math.random()*0.025;
    n.buffer=noiseBuf(A);gg.gain.setValueAtTime(g*(0.3+0.7*Math.random())*(0.4+0.6*u),t);gg.gain.exponentialRampToValueAtTime(0.0001,t+d);n.connect(hp);hp.connect(gg);gg.connect(dest);
    n.start(t,Math.random()*1.5);n.stop(t+d+0.01);t+=(0.012+Math.random()*0.05)*(1.6-u)/(dens||1);}}

// ---- carica del colpo: una bobina che si riempie d'energia. Un risonatore a pettine (ritardo con ritorno, il tono metallico
// di un tubo) eccitato da rumore e da un dente di sega, la cui nota sale di tre ottave; aria risucchiata in un filtro stretto
// che sale; un sub che si gonfia saturato; scariche sempre più fitte. Esploratrice più acuta, madre più grave e lunga ----
function chargeSound(s,dur,gain){const S=snd();if(!S||gain<0.01) return;alsLoad();const A=S.A,t0=A.currentTime,t1=t0+dur,big=s.k==='mother',end=t1+0.2;
  const out=outAt(S,s.pos,gain*3.6,0.45,big?60:45),M=A.createGain();
  M.gain.setValueAtTime(0.0001,t0);M.gain.exponentialRampToValueAtTime(0.45,t0+Math.min(0.15,dur*0.2));M.gain.exponentialRampToValueAtTime(1,t1-0.015);M.gain.setTargetAtTime(0.0001,t1,0.025);M.connect(out);
  // (campione «Energy Charge-Up»: se ne prende la parte finale, un po' accelerata, così arriva a piena potenza nell'istante dello sparo;
  //  la madre più grave. Restano gli scoppiettii dei fulmini, che si vedono)
  {const b=ALS.b.carica;if(b){const rate=Math.min(1.6,Math.max(1,b.duration/(dur+0.6)))*(big?0.8:1),off=Math.max(0,b.duration-dur*rate-0.05);alsPlay(S,'carica',M,{gain:0.55,rate,off,at:t0,stop:end});}}
  zaps(S,M,t0+dur*0.25,t1,0.5,big?0.8:1);
  s.snd={M};}
// (carica interrotta: la nave sparisce o entra in galleria)
function chargeSoundStop(s){const A=G.audioCtx;if(!A||!s.snd) return;try{s.snd.M.gain.cancelScheduledValues(A.currentTime);s.snd.M.gain.setTargetAtTime(0.0001,A.currentTime,0.03);}catch(e){}s.snd=null;}

// ---- sparo: scarica di plasma. Un colpo basso che precipita (saturato), lo schiocco iniziale, un getto di rumore in un filtro
// risonante che si chiude, un ronzio che si spegne; coda nel riverbero ----
function shotSound(p,big){const S=snd();if(!S) return;alsLoad();alDuck(big?0.45:0.55,big?0.45:0.3);const out=outAt(S,p,big?1.05:1.0,0.6,big?60:45);   // (navicelle enormi: si sentono da lontano; campione: «Laser Shot 04» l'esploratrice, «Laser zap» la madre)
  alsPlay(S,big?'colpo_madre':'colpo_esploratrice',out,{gain:1,rate:0.95+Math.random()*0.1});}
// ---- proiettile in volo: sibilo di rumore e ronzio saturato, con Doppler (sale venendo incontro, cala allontanandosi) ----
function boltSound(b){const S=snd();if(!S) return;const A=S.A,t=A.currentTime,n=nsrc(A,t),bp=filt(A,'bandpass',b.big?800:1300,1.6),o=A.createOscillator(),og=A.createGain(),d=shaper(A,3),g=A.createGain(),lp=filt(A,'lowpass',5000,0.5);
  o.type='sawtooth';o.frequency.value=b.big?64:96;og.gain.value=0.35;n.connect(bp);bp.connect(g);o.connect(og);og.connect(d);d.connect(g);g.gain.value=0;g.connect(lp);o.start(t);
  let last=lp;const pn=A.createStereoPanner?A.createStereoPanner():null;if(pn){lp.connect(pn);last=pn;}last.connect(S.dry);if(window.__alProbe) window.__alProbe(last,'bolt');
  b.snd={n,o,g,bp,lp,pn,f0:b.big?64:96,b0:b.big?800:1300,pd:null};}
function boltSoundFrame(b,camV){const S=b.snd,A=G.audioCtx;if(!S||!A) return;const t=A.currentTime,p=b.grp.position,cp=G.camera.position,d=p.distanceTo(cp),near=1/(1+(d/7)**2);
  _v.subVectors(cp,p).normalize();const vr=b.dir.x*b.v*_v.x+b.dir.y*b.v*_v.y+b.dir.z*b.v*_v.z-(camV?camV.dot(_v):0),f=Math.max(0.6,Math.min(1.6,190/(190-vr)));
  S.g.gain.setTargetAtTime((b.big?1.1:0.8)*near,t,0.03);S.o.frequency.setTargetAtTime(S.f0*f,t,0.03);S.bp.frequency.setTargetAtTime(S.b0*f,t,0.03);S.lp.frequency.setTargetAtTime(1200+9000*near,t,0.05);
  if(S.pn){_a.copy(p).project(G.camera);S.pn.pan.setTargetAtTime(_a.z>1?0:Math.max(-0.8,Math.min(0.8,_a.x*0.8)),t,0.05);}}
function boltSoundEnd(b){const S=b.snd,A=G.audioCtx;if(!S||!A) return;const t=A.currentTime;S.g.gain.setTargetAtTime(0,t,0.02);try{S.n.stop(t+0.15);S.o.stop(t+0.15);}catch(e){}b.snd=null;}

// ---- esplosione del colpo a terra (rifatta 08-12-2026: «sembra un bidone della spazzatura» — colpa del rumore saturato e delle
// scariche acute, che suonavano di lamiera). Ora è terra e plasma: un boato profondo e morbido (due sinusoidi che scendono,
// appena arrotondate), lo spostamento d'aria (rumore in un passa-basso che si chiude, senza saturazione), la terra che ricade
// (tonfi sordi sparsi), il plasma che sfrigola e si spegne (soffio acuto e leggero); tanto riverbero, che dà lo spazio ----
function blastSound(p,size){const S=snd();if(!S) return;alsLoad();alDuck(Math.max(0.35,0.6-0.15*size),0.5+0.4*size);const out=outAt(S,p,1.25*size,0.9,40);   // (campione: «Sci-Fi Explosion 1»; più grande = più grave)
  alsPlay(S,'esplosione',out,{gain:1,rate:Math.max(0.75,1.1-0.25*size)+Math.random()*0.08});}
// ---- auto colpita: scarica elettrica che crepita sulla carrozzeria (fitta, saturata), un fischio di plasma che cala, un tonfo
// basso, e l'urto metallico del gioco ----
// (auto colpita, scelta dell'utente: «il 5 come colpo e un mix di 6 e 10 per i raggi intorno alla macchina mixati con il colpo»:
//  «Clank Car Crash Collision» per l'urto, «Electrical Shock Zap» e «Electric Shock Short Circuit» insieme per i fulmini sulla
//  carrozzeria, quanto durano i fulmini; colpo forte = più lungo e più grave)
function carHitSound(big){const S=snd();if(!S) return;alsLoad();alDuck(0.3,big?1.3:0.9);const A=S.A,t=A.currentTime,out=outAt(S,carC(),big?0.85:0.7,0.45,10),L=big?1.4:0.95;
  alsPlay(S,'auto_colpo',out,{gain:1.1,rate:(big?0.85:1)*(0.95+Math.random()*0.1)});
  const M=A.createGain();M.gain.setValueAtTime(0.0001,t);M.gain.exponentialRampToValueAtTime(1,t+0.03);M.gain.setValueAtTime(1,t+L*0.6);M.gain.exponentialRampToValueAtTime(0.0001,t+L);M.connect(out);
  for(const [n,v] of [['auto_scarica1',0.6],['auto_scarica2',0.5]]){const b=ALS.b[n];if(b) alsPlay(S,n,M,{gain:v,rate:0.95+Math.random()*0.1,off:Math.random()*Math.max(0,b.duration-L-0.1),stop:t+L+0.05});}}
// ---- portali: ronzio continuo (un accordo basso che respira, aria che vortica con il filtro che gira), lampo del teletrasporto
// (risucchio che sale, poi un tonfo profondo con coda lunga) e uscita dal portale (soffio che si apre in avanti + tonfo) ----
function portalHum(pos,R){const S=snd();if(!S||SNDX) return null;const A=S.A,g=A.createGain();g.gain.value=0;const lp=filt(A,'lowpass',2000,0.5);g.connect(lp);lp.connect(S.dry);if(window.__alProbe) window.__alProbe(lp,'portalHum');
  const ws=A.createGain();ws.gain.value=0.6;lp.connect(ws);ws.connect(S.wet);const L=[];
  for(const f of [36,54.2,72.5]){const o=A.createOscillator(),og=A.createGain();o.type='sawtooth';o.frequency.value=f;og.gain.value=0.12;const fl=filt(A,'lowpass',180,1);o.connect(fl);fl.connect(og);og.connect(g);o.start();L.push(o);}
  const br=A.createOscillator(),bg=A.createGain();br.frequency.value=0.35;bg.gain.value=0.35;br.connect(bg);const am=A.createGain();am.gain.value=0.7;bg.connect(am.gain);br.start();L.push(br);
  const n=nsrc(A,A.currentTime),bp=filt(A,'bandpass',900,3),sw=A.createOscillator(),swg=A.createGain();sw.frequency.value=0.6;swg.gain.value=600;sw.connect(swg);swg.connect(bp.frequency);sw.start();L.push(sw,n);
  const ng=A.createGain();ng.gain.value=0.5;n.connect(bp);bp.connect(ng);ng.connect(am);am.connect(g);
  return {g,lp,L,pos};}
function portalHumFrame(q){const H=q.snd,A=G.audioCtx;if(!H||!A) return;const d=H.pos.distanceTo(G.camera.position),near=1/(1+(d/25)**2);
  H.g.gain.setTargetAtTime(0.9*near*q.a,A.currentTime,0.15);H.lp.frequency.setTargetAtTime(500+6000*near,A.currentTime,0.15);}
function portalHumStop(q){const H=q.snd,A=G.audioCtx;if(!H||!A) return;H.g.gain.setTargetAtTime(0,A.currentTime,0.1);const L=H.L;setTimeout(()=>{for(const o of L) try{o.stop();}catch(e){}},500);q.snd=null;}
function teleSound(){const S=snd();if(!S) return;const A=S.A,t=A.currentTime,out=A.createGain();out.gain.value=SNDX?0.9:0.9*AL_VOL;out.connect(SNDX?S.dry:(G.masterGain||S.dry));   // (all'uscita generale: gli effetti del gioco stanno per tacere)
  {const n=nsrc(A,t,t+0.8),bp=filt(A,'bandpass',200,2.5),g=A.createGain();bp.frequency.setValueAtTime(200,t);bp.frequency.exponentialRampToValueAtTime(7000,t+0.55);
    g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(1,t+0.5);g.gain.exponentialRampToValueAtTime(0.0001,t+0.75);n.connect(bp);bp.connect(g);g.connect(out);}
  {const o=A.createOscillator(),g=A.createGain(),d=shaper(A,1.3),t1=t+0.5;o.frequency.setValueAtTime(90,t1);o.frequency.exponentialRampToValueAtTime(25,t1+1.4);
    g.gain.setValueAtTime(0.0001,t1);g.gain.exponentialRampToValueAtTime(1,t1+0.02);g.gain.exponentialRampToValueAtTime(0.0001,t1+1.5);o.connect(d);d.connect(g);g.connect(out);o.start(t1);o.stop(t1+1.6);}}
// suono del tunnel: rombo profondo che pulsa, vento di energia che sale e scende (rumore con il filtro che ondeggia), voci
// acute che scivolano; va dritto all'uscita generale perché gli effetti del gioco intanto tacciono
function tunnelSound(on){const A=G.audioCtx;if(!A||!G.masterGain) return;const t=A.currentTime;
  if(!on){const S=TUN.snd;if(!S) return;S.g.gain.cancelScheduledValues(t);S.g.gain.setTargetAtTime(0,t,0.25);const L=S.L;setTimeout(()=>{for(const o of L) try{o.stop();}catch(e){}},1500);TUN.snd=null;return;}
  if(TUN.snd) return;const g=A.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(0.55,t+0.4);g.connect(G.masterGain);const L=[];
  {const o=A.createOscillator(),og=A.createGain(),lf=A.createOscillator(),lg=A.createGain(),d=shaper(A,1.6);o.frequency.value=38;og.gain.value=0.5;lf.frequency.value=2.2;lg.gain.value=0.25;lf.connect(lg);lg.connect(og.gain);
    o.connect(d);d.connect(og);og.connect(g);o.start();lf.start();L.push(o,lf);}
  {const n=nsrc(A,t),bp=filt(A,'bandpass',900,2.2),sw=A.createOscillator(),sg=A.createGain(),ng=A.createGain();sw.frequency.value=0.45;sg.gain.value=700;sw.connect(sg);sg.connect(bp.frequency);
    ng.gain.value=0.6;n.connect(bp);bp.connect(ng);ng.connect(g);sw.start();L.push(n,sw);}
  for(const [f,r] of [[620,0.13],[930,0.21],[1390,0.17]]){const o=A.createOscillator(),og=A.createGain(),lf=A.createOscillator(),lg=A.createGain();o.type='sine';o.frequency.value=f;lf.frequency.value=r;lg.gain.value=f*0.4;
    lf.connect(lg);lg.connect(o.frequency);og.gain.value=0.035;o.connect(og);og.connect(g);o.start();lf.start();L.push(o,lf);}
  TUN.snd={g,L};}
function emergeSound(){const S=snd();if(!S) return;alsLoad();const out=outAt(S,carC().clone(),1.1,0.7,12);   // (campione: «Magic Teleport Whoosh»)
  alsPlay(S,'uscita_portale',out,{gain:1.1});}
// ---- motori delle navicelle in volo (sempre, finché si vedono): rombo profondo di denti di sega bassissimi scordati e saturati,
// pulsazione (la madre lenta e enorme, l'esploratrice una turbina rapida), un canto alieno di armoniche alte con vibrato lento,
// aria che fischia secondo la velocità. Distanza, Doppler e stereo a ogni fotogramma ----
function engineMake(s){const S=snd();if(!S||SNDX) return;const A=S.A,big=s.k==='mother',L=[],det=[];
  const g=A.createGain();g.gain.value=0;const lp=filt(A,'lowpass',2000,0.5);g.connect(lp);let last=lp;const pn=A.createStereoPanner?A.createStereoPanner():null;if(pn){lp.connect(pn);last=pn;}
  last.connect(S.dry);const ws=A.createGain();ws.gain.value=0.3;last.connect(ws);ws.connect(S.wet);if(window.__alProbe) window.__alProbe(last,'engine '+s.k);
  const core=A.createGain();core.gain.value=big?0.5:0.38;const cl=filt(A,'lowpass',big?230:420,2.5),d=shaper(A,2.5);d.connect(cl);cl.connect(core);core.connect(g);
  for(const f of big?[27,27.4,54.3]:[44,44.7,88.5]){const o=A.createOscillator();o.type='sawtooth';o.frequency.value=f;const og=A.createGain();og.gain.value=0.33;o.connect(og);og.connect(d);o.start();L.push(o);det.push(o);}
  const lfo=A.createOscillator(),lg=A.createGain();lfo.frequency.value=big?1.1:8.5;lg.gain.value=big?0.3:0.12;lfo.connect(lg);lg.connect(core.gain);lfo.start();L.push(lfo);
  const wh=A.createGain();wh.gain.value=big?0.045:0.035;wh.connect(g);const vib=A.createOscillator(),vg=A.createGain();vib.frequency.value=big?0.25:0.4;vg.gain.value=14;vib.connect(vg);vib.start();L.push(vib);
  for(const f of big?[311,467,623]:[880,1319]){const o=A.createOscillator();o.type='sine';o.frequency.value=f;vg.connect(o.detune);o.connect(wh);o.start();L.push(o);det.push(o);}
  const n=nsrc(A,A.currentTime),nb=filt(A,'bandpass',big?380:700,0.8),ng=A.createGain();ng.gain.value=0;n.connect(nb);nb.connect(ng);ng.connect(g);L.push(n);
  s.eng={g,lp,pn,ng,L,det,nb,nb0:big?380:700,sm:[]};engineSamples(s,S);}
// (sopra il motore sintetizzato, il ronzio e il nucleo registrati — scelta dell'utente: «aggiungerei i due audio a quello attuale» —:
//  passano dallo stesso volume, filtro e posizione del motore, e cambiano tono con l'effetto Doppler come lui. La madre più grave)
function engineSamples(s,S){const E=s.eng;if(!E||E.smDone||!ALS.b.motore_ronzio||!ALS.b.motore_nucleo) return;E.smDone=true;const big=s.k==='mother';
  for(const [n,v,r] of big?[['motore_ronzio',0.5,0.8],['motore_nucleo',0.65,0.9]]:[['motore_ronzio',0.4,1.25],['motore_nucleo',0.3,1.35]]){
    const src=alsPlay(S,n,E.g,{loop:true,gain:v,rate:r,off:Math.random()*8});if(src){E.sm.push([src,r]);E.L.push(src);}}}
function engineFrame(s,camV){const A=G.audioCtx;if(!A) return;if(!s.eng){if(s.g.visible) engineMake(s);return;}const E=s.eng,t=A.currentTime,cp=G.camera.position,big=s.k==='mother';
  const d=s.pos.distanceTo(cp),near=1/(1+(d/(big?60:38))**2),on=s.g.visible&&(CH.on||SC.on||RP.play)?1:0;
  E.g.gain.setTargetAtTime(on*(big?1:0.8)*Math.max(near,0.03),t,0.1);E.lp.frequency.setTargetAtTime(500+7000*near,t,0.1);
  E.ng.gain.setTargetAtTime(Math.min(1,s.vel.length()/70)*0.6,t,0.15);
  _v.subVectors(cp,s.pos).normalize();const vr=s.vel.dot(_v)-(camV?camV.dot(_v):0),f=Math.max(0.75,Math.min(1.35,190/(190-vr))),c=1200*Math.log2(f);
  for(const o of E.det) o.detune.setTargetAtTime(c,t,0.08);E.nb.frequency.setTargetAtTime(E.nb0*f,t,0.08);
  if(!E.smDone){alsLoad();const S2=snd();if(S2) engineSamples(s,S2);}for(const [src,r] of E.sm) src.playbackRate.setTargetAtTime(r*f,t,0.08);
  if(E.pn){_a.copy(s.pos).project(G.camera);E.pn.pan.setTargetAtTime(_a.z>1?0:Math.max(-0.8,Math.min(0.8,_a.x*0.8)),t,0.08);}}
function engineKill(s){const E=s.eng,A=G.audioCtx;if(!E||!A) return;E.g.gain.setTargetAtTime(0,A.currentTime,0.05);const L=E.L;setTimeout(()=>{for(const o of L) try{o.stop();}catch(e){}},400);s.eng=null;}

// (più sottili, piccoli e con più spigoli, del colore del colpo: richieste dell'utente 08-12-2026)
// ---- fulmini: archi a zig-zag attorno a un oggetto (nave che carica, auto colpita). Strisce sottili rivolte alla telecamera,
// figlie dell'oggetto (così lo seguono); la forma si rifà ogni 50-70 ms ----
const arcM=new T.MeshBasicMaterial({color:0xff4d86,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false,side:T.DoubleSide});
function arcsNew(n,pts){const pos=new Float32Array(n*(pts-1)*18),geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));
  const mesh=new T.Mesh(geo,arcM);mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=6;return {mesh,pos,n,pts,L:null,rt:0};}
const rv=()=>{const a=Math.random()*6.28,z=Math.random()*2-1,r=Math.sqrt(1-z*z);return new T.Vector3(Math.cos(a)*r,z,Math.sin(a)*r);};
// (i fulmini AVVOLGONO l'oggetto: corrono sul guscio di un ellissoide grande quanto il suo ingombro (ext = semiassi, c = centro,
// nelle coordinate dell'oggetto), da un punto del guscio a un altro vicino, con spigoli; così fasciano lo scafo o la
// carrozzeria invece di sprizzare dal centro. Richiesta dell'utente 08-12-2026)
function arcsDraw(A,dt,ext,w,k,c,keep){
  if(!keep) A.rt-=dt;if(!keep&&(!A.L||A.rt<=0)){A.rt=0.05+Math.random()*0.02;A.L=[];
    for(let i=0;i<A.n;i++){const a=rv(),b=a.clone().add(rv().multiplyScalar(0.9+Math.random()*0.6)).normalize(),r0=1.04+Math.random()*0.1,q=[];
      for(let j=0;j<A.pts;j++){const u=j/(A.pts-1),d=a.clone().lerp(b,u).normalize().add(rv().multiplyScalar(0.1*Math.sin(Math.PI*u))).normalize(),r=r0+(Math.random()-0.5)*0.08;
        q.push(new T.Vector3(c.x+d.x*ext.x*r,c.y+d.y*ext.y*r,c.z+d.z*ext.z*r));}A.L.push(q);}}
  const o=A.mesh.parent;o.updateMatrixWorld();const cam=o.worldToLocal(_v.copy(G.camera.position)),P=A.pos,nv=Math.ceil(A.n*k);let j=0;
  const d=new T.Vector3(),s=new T.Vector3(),e=new T.Vector3();
  for(let i=0;i<A.n;i++){const q=A.L[i];for(let m=0;m<A.pts-1;m++){const p0=q[m],p1=q[m+1];
    if(i>=nv){for(let z=0;z<18;z++) P[j+z]=0;j+=18;continue;}
    // (spessore minimo ~2 pixel: lontano un fulmine più fine di un pixel sfarfalla e sparisce)
    d.subVectors(p1,p0);e.subVectors(cam,p0);s.crossVectors(d,e).normalize().multiplyScalar(Math.max(w,e.length()*0.0016)*(m===0||m===A.pts-2?0.5:1));
    const v=[p0.x-s.x,p0.y-s.y,p0.z-s.z,p0.x+s.x,p0.y+s.y,p0.z+s.z,p1.x+s.x,p1.y+s.y,p1.z+s.z,p0.x-s.x,p0.y-s.y,p0.z-s.z,p1.x+s.x,p1.y+s.y,p1.z+s.z,p1.x-s.x,p1.y-s.y,p1.z-s.z];
    for(let z=0;z<18;z++) P[j+z]=v[z];j+=18;}}
  A.mesh.geometry.attributes.position.needsUpdate=true;A.mesh.visible=k>0;}

// (variante sulla carrozzeria vera: ogni arco va da un punto della pelle dell'auto a un altro vicino (0,35-1,1), staccato dalla
//  superficie di 3-9 cm lungo la normale, con gli spigoli; così il fulmine le corre sopra invece di girarle attorno)
function arcsDrawPts(A,dt,pts,w,k){
  A.rt-=dt;const n=pts.length/6;if(!n) return;if(!A.L||A.rt<=0){A.rt=0.05+Math.random()*0.02;A.L=[];
    const P_=i=>new T.Vector3(pts[i*6],pts[i*6+1],pts[i*6+2]),N_=i=>new T.Vector3(pts[i*6+3],pts[i*6+4],pts[i*6+5]);
    for(let i=0;i<A.n;i++){const ia=Math.floor(Math.random()*n),a=P_(ia);let ib=ia;for(let tr=0;tr<30;tr++){const j=Math.floor(Math.random()*n),d=P_(j).distanceTo(a);if(d>0.35&&d<1.1){ib=j;break;}}
      const b=P_(ib),nrm=N_(ia).add(N_(ib)).normalize(),q=[];
      for(let j=0;j<A.pts;j++){const u=j/(A.pts-1),off=0.06+0.06*Math.random()+0.12*Math.sin(Math.PI*u);
        q.push(a.clone().lerp(b,u).addScaledVector(nrm,off).add(rv().multiplyScalar(0.05*Math.sin(Math.PI*u))));}A.L.push(q);}}
  arcsDraw(A,0,null,w,k,null,true);}
// ---- ombra del colpo: dove cadrà (rossa, pulsante). Durante la carica segue l'auto, alla partenza resta ferma ----
const MT=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  let gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(10,0,4,.3)');gr.addColorStop(0.78,'rgba(10,0,4,.18)');gr.addColorStop(0.86,'rgba(255,50,100,.6)');
  gr.addColorStop(0.93,'rgba(255,50,100,.45)');gr.addColorStop(1,'rgba(255,50,100,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;})();
const markGeo=new T.PlaneGeometry(1,1);markGeo.rotateX(-Math.PI/2);
function markNew(R){const m=new T.Mesh(markGeo,new T.MeshBasicMaterial({map:MT,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6}));m.userData.R=R;m.renderOrder=3;G.scene.add(m);return m;}
function markDrop(m){G.scene.remove(m);m.material.dispose();}
const _up=new T.Vector3(0,1,0),_nm=new T.Vector3();
function markPut(m,x,z,k,w){const tx=x/G.S3,tz=z/G.S3,e=0.6/G.S3,y=G.groundAt(tx,tz);
  _nm.set(G.groundAt(tx-e,tz)-G.groundAt(tx+e,tz),1.2,G.groundAt(tx,tz-e)-G.groundAt(tx,tz+e)).normalize();
  m.position.set(x,y+0.07,z);m.quaternion.setFromUnitVectors(_up,_nm);// (l'anello rosso sta al 93% della texture: il suo bordo esterno è esattamente il raggio della zona; pulsa solo in carica)
  const ww=w||1;m.scale.setScalar(m.userData.R*2/0.93*ww*(ww>1.01?1+0.05*Math.sin(CH.t*22):1));m.material.opacity=k*0.75;}

// ---- proiettili, impatti, incendi ----
const GT=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),gr=g.createRadialGradient(64,64,0,64,64,64);
  gr.addColorStop(0,'#fff');gr.addColorStop(0.3,'rgba(255,255,255,.5)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;})();
const coreM=new T.MeshBasicMaterial({color:0xffd6e4,fog:false}),haloM=new T.SpriteMaterial({map:GT,color:0xff3d7a,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false});
const _v=new T.Vector3(),_a=new T.Vector3(),_b=new T.Vector3(),_p=new T.Vector3();
const carC=()=>_p.copy(G.carGroup.position).setY(G.carGroup.position.y+0.55);
// zona d'impatto (richiesta dell'utente 08-12-2026: «definisci bene la zona fra colpo mancato e colpo andato a segno»):
// il cerchio rosso a terra È la zona. Colpo a segno se, quando arriva, una parte qualsiasi dell'auto è dentro il cerchio
// (distanza fra il punto d'impatto e la scatola dell'auto ≤ raggio), o se il proiettile tocca la carrozzeria in volo.
// Fuori dal cerchio è mancato, sempre, e non toglie salute (niente più danno «di striscio» della madre)
const HIT_R={scout:0.9,mother:1.4};
// punto di mira: dove sarà l'auto fra tr secondi (il resto della carica) più il volo del colpo, SEGUENDO LA STRADA alla stessa
// distanza dal centro della carreggiata a cui sta ora. nb = {side, gap}: spostamento di lato (0 = sull'auto; i colpi «accanto»; il
// secondo di una coppia, così le due ombre lasciano una via d'uscita). A terra sul suolo, in volo alla quota dell'auto.
// Rende anche, in out.tf, i secondi di volo previsti (la nave intanto avanza con l'auto)
function aimPoint(from,vb,nb,tr,out){const c=carC(),r0=roadAt(0),cs=Math.cos(r0.hd),sn=Math.sin(r0.hd),e=(c.z-r0.z)*cs-(c.x-r0.x)*sn,[vx,vz]=G.carWorldVel(),v=(vx*cs+vz*sn)*G.S3,air=G.flying(),l=e+nb.side*nb.gap;
  out.copy(c);for(let i=0;i<3;i++){const gx=out.x-from.x-v*tr*cs,gz=out.z-from.z-v*tr*sn;out.tf=Math.hypot(gx,out.y-from.y,gz)/vb;
    const r=roadAt(v*(tr+out.tf));out.set(r.x-Math.sin(r.hd)*l,air?c.y+(r.y-r0.y):out.y,r.z+Math.cos(r.hd)*l);}
  if(!air) out.y=G.groundAt(out.x/G.S3,out.z/G.S3)+0.1;return out;}
// l'ombra si ferma: punto d'impatto definitivo (con l'errore di mira) e istante d'arrivo
function aimLock(s,tr){const to=aimPoint(gunAt(s),P.vb*(s.k==='mother'?0.85:1),s.nb,tr,new T.Vector3()),a=Math.random()*6.28,r=(s.near?0.2:P.err)*Math.sqrt(Math.random());
  to.x+=Math.cos(a)*r;to.z+=Math.sin(a)*r;if(!G.flying()) to.y=G.groundAt(to.x/G.S3,to.z/G.S3)+0.1;s.lk={to,tA:CH.t+tr+to.tf};}
function gunAt(s){s.g.updateMatrixWorld(true);return s.g.userData.gun.at.clone().applyMatrix4(s.g.matrixWorld);}
function boltNew(from,to,vb,big){const core=new T.Mesh(new T.CapsuleGeometry(big?0.3:0.18,big?2.0:1.3,6,12),coreM);const halo=new T.Sprite(haloM);halo.scale.setScalar(big?3.6:2.4);
  const grp=new T.Group();grp.add(core,halo);grp.position.copy(from);G.scene.add(grp);const dir=to.clone().sub(from).normalize();core.quaternion.setFromUnitVectors(_v.set(0,1,0),dir);
  shotSound(from,big);
  const b={grp,core,dir,v:vb,big,d:0,len:from.distanceTo(to),to:to.clone()};CH.bolts.push(b);boltSound(b);return b;}
// (il colpo va al punto dell'ombra ferma e ci arriva all'istante previsto: la velocità si adatta un poco)
function launch(s){if(!s.lk) aimLock(s,0);const from=gunAt(s),big=s.k==='mother',v0=P.vb*(big?0.85:1),{to,tA}=s.lk,vb=Math.max(v0*0.7,Math.min(v0*1.4,from.distanceTo(to)/Math.max(0.1,tA-CH.t))),near=s.near;
  s.nb=s.lk=null;s.near=false;if(near) ST.near++;
  const b=boltNew(from,to,vb,big);b.dmg=big?P.dmgM:P.dmgS;b.k=s.k;b.near=near;ST.shots++;rpBolt(s,from,b,vb,false);
  // (l'ombra resta dove cade il colpo; in volo è l'ombra sul suolo sotto il punto mirato)
  if(s.mk){b.mk=s.mk;s.mk=null;markPut(b.mk,to.x,to.z,1);}}
function flash(x,y,z,col,big){const fl=new T.Sprite(haloM.clone());fl.material.color.set(col);fl.position.set(x,y,z);G.scene.add(fl);return fl;}
// impronta del colpo a terra (richiesta dell'utente 08-12-2026: «una texture di rottura dell'asfalto con la bruciatura al posto
// del semplice cerchio nero»). Quattro varianti disegnate una volta: fuliggine a raggiera, crepe principali con diramazioni (scure,
// con il bordo chiaro dell'asfalto spaccato), schegge e buchi al centro. Sopra, per qualche secondo, un bagliore di brace che si
// spegne. Si appoggia al suolo seguendo la pendenza, ruotata a caso; resta 14 s e poi sbiadisce
const CRACKS=[];
function crackTex(stone){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),C=128,R=Math.random;
  let gr=g.createRadialGradient(C,C,0,C,C,128);gr.addColorStop(0,'rgba(6,4,3,.97)');gr.addColorStop(0.3,'rgba(16,11,8,.9)');gr.addColorStop(0.62,'rgba(28,20,15,.45)');gr.addColorStop(1,'rgba(30,22,16,0)');
  g.fillStyle=gr;g.fillRect(0,0,256,256);
  // fuliggine a raggiera
  for(let i=0;i<70;i++){const a=R()*6.283,r0=12+R()*20,r1=50+R()*72;g.strokeStyle=`rgba(8,6,5,${0.12+R()*0.2})`;g.lineWidth=1+R()*4;g.beginPath();g.moveTo(C+Math.cos(a)*r0,C+Math.sin(a)*r0);g.lineTo(C+Math.cos(a+(R()-0.5)*0.15)*r1,C+Math.sin(a+(R()-0.5)*0.15)*r1);g.stroke();}
  // crepe: spezzate dal centro verso fuori, con rami
  const crack=(x,y,a,len,w,depth)=>{let px=x,py=y;const pts=[[px,py]];const n=Math.max(3,Math.round(len/9));
    for(let k=0;k<n;k++){a+=(R()-0.5)*0.7;const st=len/n*(0.7+R()*0.6);px+=Math.cos(a)*st;py+=Math.sin(a)*st;pts.push([px,py]);
      if(depth>0&&R()<0.28) crack(px,py,a+(R()<0.5?-1:1)*(0.5+R()*0.7),len*(0.25+R()*0.3),w*0.6,depth-1);}
    for(const [col,lw,ox] of [['rgba(150,138,124,.35)',w+1.2,1],['rgba(4,3,2,.95)',w,0]]){g.strokeStyle=col;g.lineWidth=lw;g.lineJoin='miter';g.beginPath();g.moveTo(pts[0][0]+ox,pts[0][1]+ox);for(const q of pts) g.lineTo(q[0]+ox,q[1]+ox);g.stroke();}};
  const m=7+Math.floor(R()*5);for(let i=0;i<m;i++){const a=i/m*6.283+(R()-0.5)*0.5;crack(C+Math.cos(a)*10,C+Math.sin(a)*10,a,55+R()*60,2+R()*1.6,2);}
  // anello di crepe attorno al cratere
  g.strokeStyle='rgba(4,3,2,.8)';g.lineWidth=1.6;g.beginPath();for(let k=0;k<=28;k++){const a=k/28*6.283,r=22+R()*7;const x=C+Math.cos(a)*r,y=C+Math.sin(a)*r;k?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();
  // schegge e buchi al centro
  for(let i=0;i<40;i++){const a=R()*6.283,r=R()*26,x=C+Math.cos(a)*r,y=C+Math.sin(a)*r,s=2+R()*6;g.fillStyle=R()<0.5?'rgba(3,2,2,.95)':`rgba(${70+R()*40|0},${62+R()*30|0},${55+R()*25|0},.8)`;
    g.beginPath();g.moveTo(x,y);for(let k=1;k<5;k++){const b=k/5*6.283+R()*0.6;g.lineTo(x+Math.cos(b)*s*(0.5+R()),y+Math.sin(b)*s*(0.5+R()));}g.fill();}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}
// (e consona al fondo, richiesta dell'utente 08-12-2026: crepe su asfalto e selciato; sullo sterrato e nel fango una buca con le
//  zolle di terra sparse; sulla ghiaia la buca con i sassi schizzati; sulla sabbia un cratere morbido col fondo vetrificato;
//  sulla neve la neve sciolta, il terreno bagnato che affiora e i blocchi di neve; sull'erba il prato bruciato e le zolle)
function impactTex(kind){if(kind==='asphalt'||kind==='stone') return crackTex(kind==='stone');
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),C=128,R=Math.random;
  const blob=(x,y,s,col)=>{g.fillStyle=col;g.beginPath();for(let k=0;k<7;k++){const b=k/7*6.283+R()*0.5,r=s*(0.6+R()*0.6);k?g.lineTo(x+Math.cos(b)*r,y+Math.sin(b)*r):g.moveTo(x+Math.cos(b)*r,y+Math.sin(b)*r);}g.fill();};
  const rays=(n,r0,r1,col,w)=>{for(let i=0;i<n;i++){const a=R()*6.283,a1=r0+R()*10,b1=r1*(0.6+R()*0.4);g.strokeStyle=col();g.lineWidth=w*(0.5+R());g.beginPath();g.moveTo(C+Math.cos(a)*a1,C+Math.sin(a)*a1);g.lineTo(C+Math.cos(a)*b1,C+Math.sin(a)*b1);g.stroke();}};
  const radial=(stops)=>{const gr=g.createRadialGradient(C,C,0,C,C,128);for(const [o,col] of stops) gr.addColorStop(o,col);g.fillStyle=gr;g.fillRect(0,0,256,256);};
  const edge=(r0,col)=>{g.fillStyle=col;g.beginPath();for(let k=0;k<=40;k++){const a=k/40*6.283,r=r0*(0.8+R()*0.35);k?g.lineTo(C+Math.cos(a)*r,C+Math.sin(a)*r):g.moveTo(C+Math.cos(a)*r,C+Math.sin(a)*r);}g.fill();};
  if(kind==='dirt'||kind==='mud'){const wet=kind==='mud';
    radial([[0,'rgba(10,7,4,.96)'],[0.3,wet?'rgba(30,20,12,.9)':'rgba(40,26,14,.88)'],[0.6,'rgba(70,48,28,.4)'],[1,'rgba(70,48,28,0)']]);
    rays(60,20,120,()=>`rgba(${50+R()*30|0},${34+R()*20|0},${20+R()*12|0},${0.25+R()*0.3})`,3);
    for(let i=0;i<55;i++){const a=R()*6.283,r=30+R()*80;blob(C+Math.cos(a)*r,C+Math.sin(a)*r,2+R()*7*(1-r/130),`rgba(${70+R()*40|0},${48+R()*28|0},${28+R()*16|0},${0.7+R()*0.3})`);}
    edge(26,wet?'rgba(14,10,6,.85)':'rgba(18,12,7,.8)');}
  else if(kind==='gravel'){radial([[0,'rgba(12,10,8,.95)'],[0.32,'rgba(38,34,28,.85)'],[0.62,'rgba(80,74,64,.35)'],[1,'rgba(80,74,64,0)']]);
    rays(50,20,115,()=>`rgba(20,17,14,${0.2+R()*0.25})`,3);edge(24,'rgba(14,12,10,.85)');
    for(let i=0;i<160;i++){const a=R()*6.283,r=18+Math.pow(R(),0.7)*105,s=1.2+R()*3.2,l=140+R()*80|0;blob(C+Math.cos(a)*r,C+Math.sin(a)*r,s,`rgba(${l},${l-8|0},${l-20|0},${0.75+R()*0.25})`);
      if(R()<0.5) blob(C+Math.cos(a)*r+1,C+Math.sin(a)*r+1.5,s*0.9,'rgba(20,18,15,.35)');}}
  else if(kind==='sand'){radial([[0,'rgba(20,14,10,.9)'],[0.25,'rgba(60,40,24,.75)'],[0.5,'rgba(120,88,56,.35)'],[0.78,'rgba(196,160,112,.35)'],[1,'rgba(196,160,112,0)']]);
    // anello di sabbia sollevata (più chiara) e scie
    g.strokeStyle='rgba(214,180,128,.55)';g.lineWidth=10;g.beginPath();for(let k=0;k<=40;k++){const a=k/40*6.283,r=62+R()*10;k?g.lineTo(C+Math.cos(a)*r,C+Math.sin(a)*r):g.moveTo(C+Math.cos(a)*r,C+Math.sin(a)*r);}g.stroke();
    rays(70,40,124,()=>`rgba(${190+R()*30|0},${150+R()*30|0},${100+R()*20|0},${0.15+R()*0.25})`,4);
    // fondo vetrificato: chiazza scura lucida con riflessi
    edge(22,'rgba(18,22,20,.95)');for(let i=0;i<14;i++){const a=R()*6.283,r=R()*16;g.fillStyle=`rgba(${120+R()*80|0},${150+R()*60|0},${140+R()*60|0},.55)`;g.fillRect(C+Math.cos(a)*r,C+Math.sin(a)*r,1+R()*3,1+R()*2);}}
  else if(kind==='snow'){
    // neve sciolta: anello grigio bagnato dal bordo irregolare, al centro il terreno scuro e bagnato, blocchi di neve attorno
    edge(92,'rgba(120,128,140,.45)');edge(70,'rgba(80,86,96,.6)');edge(44,'rgba(40,34,30,.85)');edge(26,'rgba(22,18,15,.95)');
    rays(40,30,100,()=>`rgba(60,62,66,${0.15+R()*0.2})`,3);
    for(let i=0;i<50;i++){const a=R()*6.283,r=55+R()*65;blob(C+Math.cos(a)*r,C+Math.sin(a)*r,2+R()*6,`rgba(${225+R()*25|0},${232+R()*20|0},${245},${0.8+R()*0.2})`);}}
  else{// erba: prato bruciato
    radial([[0,'rgba(8,6,4,.97)'],[0.28,'rgba(30,22,12,.92)'],[0.5,'rgba(70,52,22,.7)'],[0.72,'rgba(110,92,40,.35)'],[1,'rgba(110,92,40,0)']]);
    for(let i=0;i<500;i++){const a=R()*6.283,r=30+R()*85,x=C+Math.cos(a)*r,y=C+Math.sin(a)*r,l=4+R()*7;g.strokeStyle=r<60?`rgba(20,14,8,${0.6+R()*0.3})`:`rgba(${120+R()*50|0},${96+R()*40|0},${40+R()*20|0},${0.35+R()*0.35})`;
      g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(x+(R()-0.5)*3,y-l);g.stroke();}
    for(let i=0;i<30;i++){const a=R()*6.283,r=45+R()*70;blob(C+Math.cos(a)*r,C+Math.sin(a)*r,2+R()*5,`rgba(${60+R()*30|0},${42+R()*20|0},${24+R()*10|0},.85)`);}
    edge(24,'rgba(10,8,6,.9)');}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}
// fondo nel punto: sulla strada quello del tratto (zone dello stage), fuori strada selciato dei paesi o l'ambiente dello stage
function groundKind(x,z){const rn=roadNear(x,z),w=G.wps[rn.i];
  if(w&&Math.abs(rn.lat)<=w.half*G.S3+0.3){let sf=G.stageSurface;if(G.FIELD_ZONES&&G.FIELD_ZONES.length){const k=G.zoneK(w.dist);sf=G.SURFACES[k]||sf;}const fx=sf&&sf.fx||'asphalt';
    return fx==='asphalt'||fx==='wet'?'asphalt':fx==='gravel'||fx==='fine'?'gravel':fx==='sand'?'sand':fx==='snow'?'snow':fx==='mud'?'mud':'dirt';}
  if(G.groundPaveAt(x/G.S3,z/G.S3)>0.45) return 'stone';
  const sc=G.stageSurface&&G.stageSurface.scene;return sc==='snow'?'snow':sc==='desert'?'sand':'grass';}
const IMP={};
const decGeo=new T.PlaneGeometry(1,1);decGeo.rotateX(-Math.PI/2);
function scorch(p,big){const y=G.groundAt(p.x/G.S3,p.z/G.S3);
  const fl=flash(p.x,y+0.8,p.z,0xff7a3d);
  const kind=groundKind(p.x,p.z),L=IMP[kind]||(IMP[kind]=[]);if(L.length<3) L.push(impactTex(kind));
  const tx=p.x/G.S3,tz=p.z/G.S3,e=0.6/G.S3;_nm.set(G.groundAt(tx-e,tz)-G.groundAt(tx+e,tz),1.2,G.groundAt(tx,tz-e)-G.groundAt(tx,tz+e)).normalize();
  const mk=new T.Mesh(decGeo,new T.MeshStandardMaterial({map:L[Math.floor(Math.random()*L.length)],transparent:true,depthWrite:false,roughness:1,metalness:0,polygonOffset:true,polygonOffsetFactor:-4}));
  mk.quaternion.setFromUnitVectors(_up,_nm).multiply(_Q.setFromAxisAngle(_up,Math.random()*6.283));mk.scale.setScalar(big?3.6:2.6);mk.position.set(p.x,y+0.05,p.z);mk.renderOrder=2;G.scene.add(mk);
  // brace: bagliore arancio sul cratere che si spegne in ~4 s
  const em=new T.Mesh(decGeo,new T.MeshBasicMaterial({map:GT,color:0xff6a1a,transparent:true,blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-5}));
  em.quaternion.copy(mk.quaternion);em.scale.setScalar(big?1.8:1.3);em.position.set(p.x,y+0.07,p.z);em.renderOrder=3;G.scene.add(em);
  CH.marks.push({fl,mk,em,t:0,big,dec:true});
  for(let i=0;i<14;i++){const a=Math.random()*6.28,sp=1+Math.random()*3;G.emitParticle(p.x,y+0.2,p.z,Math.cos(a)*sp,2+Math.random()*3,Math.sin(a)*sp,G.CHUNK_FX,[70,58,48],1,1,0,false);}
  for(let i=0;i<5;i++) G.emitParticle(p.x,y+0.3,p.z,(Math.random()-0.5),1+Math.random(),(Math.random()-0.5),G.SMOKE_FX,[60,52,46],0.8,0.8);
  const q=CH.siege?0.45:1,v=vol(fl.position);blastSound(fl.position,(big?1:0.75)*(CH.siege?0.6:1));if(v>0) G.camShake=Math.max(G.camShake,0.35*v*v*q);}   // (in galleria attutiti)
function hitFx(b,rp){const p=carC();
  for(let i=0;i<40;i++){const a=Math.random()*6.28,sp=2+Math.random()*5;G.emitParticle(p.x,p.y+0.2,p.z,Math.cos(a)*sp,G.SPARK_FX.kick*(0.4+Math.random()),Math.sin(a)*sp,G.SPARK_FX,[255,150,200],1,1,1,false);}
  for(let i=0;i<8;i++) G.emitParticle(p.x,p.y+0.3,p.z,(Math.random()-0.5)*2,1.5+Math.random()*2,(Math.random()-0.5)*2,G.BLAST_FX,[255,90,150],0.5,0.8,1,true);
  G.camShake=Math.max(G.camShake,b.big?0.9:0.6);if(!rp) G.rumble(b.big?1:0.7,b.big?1:0.6,b.big?450:300);
  if(window.__ALIENI_IMPACT) window.__ALIENI_IMPACT(b.big?1:0.7,'metal');carHitSound(b.big);
  CH.carArcT=0.7;}   // (fulmini attorno all'auto colpita)
function hitCar(b){hitFx(b,false);if(b.rp) b.rp.h=G.recT;
  // (e rallenta un poco: -12% con l'esploratrice, -25% con la madre)
  if(!P.god){const k=b.big?0.75:0.88;G.car.speed*=k;G.car.vy*=k;}
  CH.hitFx=1;ST.hits++;if(b.near) ST.nearHits++;ST.dmg+=b.dmg;damage(b.dmg);}
function damage(n){if(P.god||CH.dead) return;CH.hp=Math.max(0,CH.hp-n);hpDraw();
  if(CH.hp<=0){CH.dead=0.001;ST.deaths++;G.startEngineFail('💥 Auto distrutta! Si riparte dall\'inizio','');}}
function hpDraw(){const f=document.getElementById('alHPf');if(!f) return;f.style.width=CH.hp+'%';f.style.background=CH.hp>50?'#5cd65c':CH.hp>25?'#f2c23a':'#ff4a4a';
  document.getElementById('alHPv').textContent=Math.round(CH.hp)+'%';}
const _Q=new T.Quaternion();

// ---- regia delle navicelle: astronavi, non elicotteri ----
// Il bersaglio è rispetto alla strada: m = distanza lungo il percorso dall'auto (negativa = dietro), lat = di lato, h = sopra
// la strada. L'esploratrice sta bassa sopra la carreggiata e cambia posto di lato e di quota con moto morbido (molla smorzata),
// a volte con un avvitamento; la madre è più alta e più lontana, e controlla terreno e alberi sotto tutta l'apertura alare.
const TG={c:-1,m:null};
function treeTop(x,z,r){const tx=x/G.S3,ty=z/G.S3,R=r/G.S3;
  if(TG.c!==G.course){TG.c=G.course;TG.m=new Map();for(const t of G.treesList){const k=Math.floor(t.x/60)+','+Math.floor(t.y/60);(TG.m.get(k)||TG.m.set(k,[]).get(k)).push(t);}}
  let top=-1e9;const gx=Math.floor(tx/60),gy=Math.floor(ty/60),n=Math.ceil(R/60);
  for(let a=-n;a<=n;a++) for(let b=-n;b<=n;b++){const L=TG.m.get((gx+a)+','+(gy+b));if(L) for(const t of L) if(!t.hide&&(t.x-tx)**2+(t.y-ty)**2<(R+20)*(R+20)){
    const h=G.terrainMeshAt(t.x,t.y)+(G.BIRD_TREE_H[t.sp]||7)*(t.sz||1)*1.1;if(h>top) top=h;}}
  return top;}
// ostacoli lungo la strada (case, muri, ponti, rocce...): il gioco non ne ha un elenco unico, quindi si misurano con raggi
// dall'alto, una volta per stage, un pezzo per fotogramma davanti all'auto (al massimo ~2 ms). Per ogni punto del percorso
// la quota più alta trovata a 9 distanze di lato (OB_LAT). Si guardano solo le mesh vicine (griglia di 40), niente terreno
// (c'è terrainMeshAt), niente alberi (treeTop), né cielo, mare, nuvole, auto e navicelle.
const OB={c:-1,cells:null,top:null,q:0},OB_LAT=[-11,-7,-4.5,-2.5,0,2.5,4.5,7,11],_rc=new T.Raycaster(),_dn=new T.Vector3(0,-1,0);
function obBuild(){OB.c=G.course;OB.cells=new Map();OB.top=new Array(G.wps.length);OB.q=0;_rc.camera=G.camera;
  const skip=new Set(),bb=new T.Box3(),sz=new T.Vector3();G.carGroup.traverse(o=>skip.add(o));for(const s of CH.ships) s.g.traverse(o=>skip.add(o));
  if(G.groundMesh) G.groundMesh.traverse(o=>skip.add(o));
  G.scene.updateMatrixWorld(true);
  G.scene.traverse(o=>{if(!o.isMesh||o.isSkinnedMesh||skip.has(o)||!o.visible) return;const m=Array.isArray(o.material)?o.material[0]:o.material;
    if(!m||(m.transparent&&!m.alphaTest)||m.depthWrite===false) return;if(o.isInstancedMesh&&o.count>300) return;
    bb.setFromObject(o);bb.getSize(sz);if(sz.x>400||sz.z>400||sz.y<0.5||!isFinite(sz.x)) return;
    for(let gx=Math.floor(bb.min.x/40);gx<=Math.floor(bb.max.x/40);gx++) for(let gz=Math.floor(bb.min.z/40);gz<=Math.floor(bb.max.z/40);gz++){const k=gx+','+gz;(OB.cells.get(k)||OB.cells.set(k,[]).get(k)).push(o);}});}
// (08-12-2026, scatti in città: un raggio costa ~1,6 ms a Torino contro i blocchi di case da 300.000 punti, e un rilevamento da 9
//  raggi intero ~14 ms; il tempo era controllato solo fra un rilevamento e l'altro. Ora: un punto del percorso ogni DUE, i raggi
//  uno alla volta con il tempo controllato a ogni raggio; durante il tunnel (schermo coperto) il tempo concesso è molto più alto e
//  la mappa si fa quasi tutta in anticipo; mai rilevamenti fuori tempo quando una nave chiede un punto non ancora misurato)
function obRay(i,j){const w=G.wps[i],nx=-Math.sin(w.heading),nz=Math.cos(w.heading),x=w.x*G.S3+nx*OB_LAT[j],z=w.y*G.S3+nz*OB_LAT[j],L=OB.cells.get(Math.floor(x/40)+','+Math.floor(z/40));
  if(!L) return -1e9;_rc.set(_v.set(x,w.elev+45,z),_dn);_rc.far=70;const h=_rc.intersectObjects(L,false);return h.length?h[0].point.y:-1e9;}
function obFrame(){if(OB.c!==G.course||!OB.top||OB.top.length!==G.wps.length){obBuild();OB.pend=null;}
  const t0=performance.now(),N=G.wps.length,budget=TUN.on?14:G.countdownT>0?5:1.5,hi=Math.min(N-1,G.lastIdx+(TUN.on||G.countdownT>0?2400:260));
  OB.q=Math.max(OB.q,(G.lastIdx-60)&~1,0);
  while(performance.now()-t0<budget){
    if(!OB.pend){while(OB.q<=hi&&OB.top[OB.q]) OB.q+=2;if(OB.q>hi) break;OB.pend={i:OB.q,j:0,t:new Float32Array(OB_LAT.length)};}
    const P=OB.pend;P.t[P.j]=obRay(P.i,P.j);P.j++;if(P.j>=OB_LAT.length){OB.top[P.i]=P.t;OB.pend=null;OB.q+=2;}}}
// quota più alta degli ostacoli fra lat-r e lat+r (di lato alla strada) nel punto m del percorso
// (su una finestra di punti, da 2 dietro a 5 avanti: la nave comincia a salire prima della casa, non quando ci è sopra)
function obTop(m,lat,r){return obTopI(G.lastIdx+m/(G.STEP*G.S3),lat,r);}
function obTopI(f,lat,r){if(!OB.top) return -1e9;const N=G.wps.length,i0=Math.round(f);let top=-1e9;
  for(let i=Math.max(0,(i0-2)&~1);i<=Math.min(N-1,i0+6);i+=2){const t=OB.top[i];if(!t) continue;for(let j=0;j<OB_LAT.length;j++) if(OB_LAT[j]>=lat-r-1.3&&OB_LAT[j]<=lat+r+1.3&&t[j]>top) top=t[j];}
  return top;}
// dove sta la nave rispetto alla strada (indice del punto più vicino e scostamento di lato): per il suo pavimento vero
function roadNear(x,z){const W=G.wps,N=W.length;let bi=G.lastIdx,bd=1e18;for(let i=Math.max(0,G.lastIdx-40);i<Math.min(N,G.lastIdx+110);i+=2){const dx=W[i].x*G.S3-x,dz=W[i].y*G.S3-z,d=dx*dx+dz*dz;if(d<bd){bd=d;bi=i;}}
  const w=W[bi];return {i:bi,lat:(x-w.x*G.S3)*-Math.sin(w.heading)+(z-w.y*G.S3)*Math.cos(w.heading),d:Math.sqrt(bd)};}
// quota minima di una navicella in (x,z) con muso lungo (hx,hz): terreno sotto il centro e le punte delle ali, chiome attorno
function shipFloor(s,x,z,hx,hz,sp){sp=sp===undefined?(s.k==='mother'?11:4):sp;const nx=-hz,nz=hx,ter=(a,b)=>G.terrainMeshAt(a/G.S3,b/G.S3);
  let f=Math.max(ter(x,z),ter(x+nx*sp,z+nz*sp),ter(x-nx*sp,z-nz*sp),ter(x+hx*3,z+hz*3))+(s.k==='mother'?2.5:1.2);
  return Math.max(f,treeTop(x,z,sp+1)+(s.k==='mother'?2:1));}
// (punto della strada a m dall'auto, interpolato in tutto — anche direzione e larghezza: a scalini facevano saltare il bersaglio)
function roadAt(m){const W=G.wps,Nw=W.length,f=Math.max(0,Math.min(Nw-1.001,G.lastIdx+m/(G.STEP*G.S3))),i=Math.floor(f),u=f-i,a=W[i],b=W[i+1];
  const dh=Math.atan2(Math.sin(b.heading-a.heading),Math.cos(b.heading-a.heading));
  return {x:(a.x+(b.x-a.x)*u)*G.S3,z:(a.y+(b.y-a.y)*u)*G.S3,y:a.elev+(b.elev-a.elev)*u,hd:a.heading+dh*u,half:(a.half+(b.half-a.half)*u)*G.S3,i:f};}
// molla smorzata (critica): v += (w²·(meta-x) - 2w·v)·dt
const spring=(s,k,goal,w,dt)=>{s[k+'v']=(s[k+'v']||0)+((goal-(s[k]||0))*w*w-2*w*(s[k+'v']||0))*dt;s[k]=(s[k]||0)+s[k+'v']*dt;};
// inseguimento morbido di un valore che può saltare: molla critica che conosce anche la velocità del valore voluto, così le
// rampe (passaggi, incroci) si seguono senza ritardo e i salti (cambio di manovra, di lato) diventano curve
// pavimento vero in un punto: terreno sotto centro e ali, chiome, e ostacoli della strada sotto l'apertura alare
function ownFloor(s,x,z,kn){const sc=s.k==='scout',sp=kn?1.2:sc?4:11,rn=roadNear(x,z);
  return Math.max(shipFloor(s,x,z,Math.cos(-s.yaw),Math.sin(-s.yaw),kn?1.2:undefined),rn.d<30?obTopI(rn.i,rn.lat,sp)+(sc?1.2:2.2):-1e9);}
function follow(s,k,goal,w,dt){const pk=k+'g',vk=k+'v';if(s[k]===undefined||!dt){s[k]=goal;s[vk]=0;s[pk]=goal;return goal;}
  let gv=(goal-s[pk])/dt;if(Math.abs(goal-s[pk])>1.5||!isFinite(gv)) gv=0;gv=Math.max(-45,Math.min(45,gv));s[pk]=goal;
  s[vk]+=((goal-s[k])*w*w+2*w*(gv-s[vk]))*dt;s[k]+=s[vk]*dt;return s[k];}
function barrel(s,p){if(s.k!=='scout'||s.br>=0||s.ch>=0||(s.knife||0)>0.1) return;if(Math.random()<p){s.br=0;s.brd=Math.random()<0.5?-1:1;}}
// ---- assedio in galleria (richiesta dell'utente 11-12-2026: «se rimango in un tunnel, esempio mi fermo, gli alieni cercano con
// insistenza comunque di spararti, colpendo vicino fuori, senza mai colpirti perché coperto dalle parti fisiche del tunnel»).
// Con l'auto sotto la copertura (punto del percorso con tunnel) le navi vanno all'imbocco più vicino (a parità quello davanti, che
// la telecamera vede), restano fuori e sparano sulla strada fra 2,5 e 14 fuori dall'imbocco. Colpi senza danno; scossoni e boati
// attutiti. Avvicinandosi a una galleria, ancora fuori, resta la regola di prima: non sparano (si entra al riparo).
function siegeFrame(live){const W=G.wps,li=G.lastIdx,w=W[li];
  // (al coperto solo sotto la volta: in volo sopra la galleria l'auto non è riparata)
  if(!live||!w||!w.tunnel||G.carGroup.position.y>w.elev+G.TUN_CROWN){CH.siege=null;return;}
  if(CH.siege&&CH.siege.li===li) return;
  let iE=li,iB=li;while(iE<W.length-1&&W[iE].tunnel) iE++;while(iB>0&&W[iB].tunnel) iB--;
  const k=G.STEP*G.S3,mE=(iE-li)*k,mB=(li-iB)*k,fw=mE<=mB*1.5;
  CH.siege={li,iM:fw?iE:iB,dir:fw?1:-1,m:fw?mE:-mB};}
function siegePoint(){const S=CH.siege,W=G.wps,k=G.STEP*G.S3,c=carC();
  for(let n=0;n<6;n++){const d=DIFF.assedioDist[0]+Math.random()*(DIFF.assedioDist[1]-DIFF.assedioDist[0]),i=Math.max(0,Math.min(W.length-1,S.iM+S.dir*Math.round(d/k))),w=W[i];
    if(w.tunnel) continue;const nx=-Math.sin(w.heading),nz=Math.cos(w.heading),lat=(Math.random()*2-1)*Math.max(0,w.half*G.S3-0.8);
    const x=w.x*G.S3+nx*lat,z=w.y*G.S3+nz*lat;if(Math.hypot(x-c.x,z-c.z)<4) continue;
    return new T.Vector3(x,G.groundAt(x/G.S3,z/G.S3)+0.1,z);}
  return null;}
function launchSiege(s){const big=s.k==='mother',vb=P.vb*(big?0.85:1),from=gunAt(s),b=boltNew(from,s.sg,vb,big);b.dmg=0;b.k=s.k;b.siege=true;s.sg=null;ST.siege++;rpBolt(s,from,b,vb,true);
  if(s.mk){b.mk=s.mk;s.mk=null;markPut(b.mk,b.to.x,b.to.z,1);}}
function shipTarget(s,i,dt){const u=Math.max(0,Math.min(1,s.mt)),sc=s.k==='scout';
  // (ogni 1,5-3 s l'esploratrice sceglie un altro posto di lato e un'altra quota, la madre ogni 3-5 s; ci va con moto morbido)
  s.jt=(s.jt||0)-dt;if(s.jt<=0){s.jt=sc?1.5+Math.random()*1.5:3+Math.random()*2;const nl=Math.random()*2-1;if(Math.abs(nl-(s.lt||0))>0.9) barrel(s,0.45);s.lt=nl;s.ht=Math.random();}
  spring(s,'ls',s.lt||0,sc?2.6:1.4,dt);spring(s,'hs',s.ht||0,sc?2.2:1.2,dt);
  let m,l,h;
  if(!s.arr){if(s.fromBack){m=-60;l=s.side*0.5;h=12;}else{m=sc?150:200;l=s.side*0.5;h=sc?22:35;}}
  // (passando sopra o accanto alla telecamera, che sta ~11 dietro l'auto e 5 sopra, sale: mai attraverso l'inquadratura da vicino)
  else if(s.mode==='pass'){m=-26+50*u;l=s.side*0.2;h=m<2?10.5:Math.max(4.5,10.5-(m-2)*0.45);}
  else if(s.mode==='over'){m=30-55*u;l=s.side;h=m<8?Math.min(9,3.5+(8-m)*0.5):3.5;}
  else if(s.mode==='rear'){m=-24+2*Math.sin(s.ph*0.7);l=s.side*0.6;h=9;}
  else if(CH.siege){const S=CH.siege;m=S.m+S.dir*(sc?10+3*Math.sin(s.ph*0.5):26+4*Math.sin(s.ph*0.3));l=sc?0.6*s.ls:s.side*0.35+0.25*s.ls;h=sc?1.6+1.6*s.hs:3.6+1.6*s.hs;}   // (basse e vicine: si vedono dall'uscita della galleria)
  else if(sc){m=24+5*Math.sin(s.ph*0.5);l=s.ls;h=3.2+3*s.hs;}
  else{m=(48+6*Math.sin(s.ph*0.3))*(s.mf||1);l=s.side*0.5+0.5*s.ls;h=8+3*s.hs;}
  // (tutto passa da molle: nessun cambio di manovra o di lato produce un salto del punto voluto)
  if(s.arr){m=follow(s,'mF',m,sc?2.6:1.6,dt);l=follow(s,'lF',l,sc?2.4:1.4,dt);h=follow(s,'hF',h,sc?2.4:1.5,dt);}
  const r=roadAt(m),nx=-Math.sin(r.hd),nz=Math.cos(r.hd);
  // (esploratrice: le ali dentro la carreggiata; madre: di lato quanto vuole, il fondo la alza dove serve)
  const lat=l*(sc?Math.max(0,r.half-4.6):r.half+6);
  // (in volo l'auto può stare alta sopra la strada: le navicelle prendono la sua quota)
  const base=G.flying()?Math.max(r.y,G.carGroup.position.y-1.5):r.y;
  let tx=r.x+nx*lat,tz=r.z+nz*lat,ty=base+h;
  if(CH.tun&&s.arr&&!CH.siege) ty+=8;
  const hx=Math.cos(r.hd),hz=Math.sin(r.hd),sp=sc?4:11,mg=sc?1.2:2.2;
  // (in piano: sopra terreno, chiome e ostacoli sotto tutta l'apertura alare. Se così dovrebbe salire di oltre 2 e la strada è
  //  stretta fra case o rocce, l'esploratrice passa di taglio, ali in verticale: le basta lo spazio sopra la strada)
  const flat=Math.max(shipFloor(s,tx,tz,hx,hz),obTop(m,lat,sp)+mg);
  let knife=0;
  if(sc&&s.arr&&flat>ty+2){const edge=Math.max(shipFloor(s,tx,tz,hx,hz,1.2),obTop(m,lat,1.2)+1.2,r.y+4.4);if(edge<flat-1){knife=1;ty=Math.max(ty,edge);}}
  // (di taglio: resta così almeno 0,6 s, niente su e giù ad ogni casa)
  if(knife) s.kh=0.6;else if((s.kh=(s.kh||0)-dt)>0&&sc){knife=1;ty=Math.max(ty,Math.max(shipFloor(s,tx,tz,hx,hz,1.2),obTop(m,lat,1.2)+1.2,r.y+4.4));}
  if(!knife) ty=Math.max(ty,flat);
  s.knifeT=knife;
  // (la quota voluta sale svelta e scende piano)
  if(s.arr) ty=follow(s,'yF',ty,ty>(s.yF===undefined?ty:s.yF)?5:2,dt);
  // (la madre, alta, deve restare nel quadro: se cade sopra l'80% si sposta più avanti lungo la strada, a poco a poco)
  if(!sc&&s.arr&&s.mode==='in'){_a.set(tx,ty,tz).project(G.camera);s.mf=_a.z<1&&_a.y>0.8?Math.min(3,(s.mf||1)+dt*0.8):Math.max(1,(s.mf||1)-dt*0.25);}
  return _b.set(tx,ty,tz);}

// ---- confronto suoni (09-12-2026: «in anteprima tutti i sound per le navicelle … in confronto a quelli già presenti») ----
// Per ogni categoria: i suoni attuali del gioco (sintetizzati, si sentono anche fuori gara: il bus degli effetti si apre per qualche
// secondo) e i candidati scaricati da Pixabay in salvataggi/suoni_originali/candidati/, serviti dal server «officina» (porta 8783)
const CMP_URL='http://localhost:8783/salvataggi/suoni_originali/candidati/';
const CMP=[
  {k:'fuochi',t:'Fuochi d\'artificio',cur:[['scoppio',at=>E(`fwBang(null,${at.x},${at.y+12},${at.z})`)],['spettacolo (3 s)',at=>E(`(()=>{fwLoad();const o=fwOut(null,${at.x},${at.y+10},${at.z-20});if(o&&FW_BUF&&FW_BUF.spettacolo) fwPlay(o,FW_BUF.spettacolo,0.55,1,2,3,0.3);})()`)],['cannone coriandoli',at=>E(`fwPop(null,${at.x},${at.y},${at.z})`)]],
   c:[['1_fireworks.mp3','fireworks (0:37)'],['2_fireworks-close.mp3','fireworks close (0:37)'],['3_firework-whistle.mp3','firework whistle (0:01)'],['4_fireworks.mp3','Fireworks (0:11)'],['5_fireworks-07.mp3','Fireworks 07 (0:06)']]},
  {k:'motore',t:'Motore delle navicelle',cur:[['esploratrice',at=>cmpEngine('scout',at)],['madre',at=>cmpEngine('mother',at)]],
   c:[['1_spaceship-hum-low.mp3','Spaceship hum low frequency (0:49)'],['2_ufo-fly.mp3','UFO Fly (0:04)'],['3_drone-propulsion-core.mp3','Drone propulsion core (2:04)']]},
  {k:'colpo',t:'Colpo laser',cur:[['sparo esploratrice',at=>shotSound(at,false)],['sparo madre',at=>shotSound(at,true)]],
   c:[['1_sci-fi-blaster-shot.mp3','Sci-Fi Blaster Shot'],['2_laser-shot-04.mp3','Sci-Fi Weapon Laser Shot 04'],['3_laser-zap.mp3','Laser zap'],['4_laser-gun.mp3','Laser gun']]},
  {k:'carica',t:'Carica del colpo',cur:[['carica esploratrice',at=>{const sh=CH.ships[0],p0=sh.pos.clone();sh.pos.copy(at);chargeSound(sh,P.charge,0.4);sh.pos.copy(p0);}],['carica madre',at=>{const sh=CH.ships[1],p0=sh.pos.clone();sh.pos.copy(at);chargeSound(sh,P.charge,0.4);sh.pos.copy(p0);}]],
   c:[['1_sci-fi-charge-up.mp3','Sci-Fi Charge Up (0:01)'],['2_energy-charge-up.mp3','Energy Charge-Up Full Power (0:05)'],['3_weapon-charging.mp3','Sci-Fi Weapon Charging (0:10)']]},
  {k:'raggio',t:'Raggio della scansione',cur:[['scansione (4 s)',()=>{const L=scanSound();if(L) setTimeout(()=>loopStop(L),4000);}]],
   c:[['1_tractor-beam.mp3','Alien Spaceship Tractor Beam (0:44)'],['2_beam.mp3','Beam (0:13)'],['3_laser-beam.mp3','laser beam (0:15)']]},
  {k:'boato',t:'Boati ed esplosioni',cur:[['boato onda d\'urto',at=>boomSound(at,1)],['esplosione a terra',at=>blastSound(at,1)]],
   c:[['1_sci-fi-explosion-09.mp3','Sci-Fi Explosion 09'],['2_hyperspace-explosion.mp3','Hyperspace Explosion (0:19)'],['3_sonic-boom.mp3','Sonic Boom (0:14)'],['4_boom-impact.mp3','Boom Impact (0:08)'],['5_deep-hit.mp3','Deep Hit'],['6_sci-fi-explosion-1.mp3','Sci-Fi Explosion 1']]},
  {k:'auto_colpita',t:'Auto colpita (puoi spuntarne due da mixare: un colpo metallico e una scarica)',cur:[['colpo leggero',()=>carHitSound(false)],['colpo forte',()=>carHitSound(true)]],
   c:[['1_hood-impact.mp3','Hood Impact – colpo sul cofano (0:06)'],['2_collision.mp3','Collision (0:01)'],['3_impact-on-metal.mp3','Impact on metal (0:03)'],['4_metal-impact.mp3','Metal Impact (0:02)'],['5_clank-car-crash.mp3','Clank Car Crash Collision (0:01)'],
      ['6_electrical-shock-zap.mp3','Electrical Shock Zap (0:04)'],['7_electric-impact.mp3','Electric Impact (0:03)'],['8_electro-impact.mp3','Electro impact (0:02)'],['9_electric-discharge.mp3','Electric Discharge (0:01)'],['10_electric-short-circuit.mp3','Electric Shock Short Circuit (0:04)']]},
  {k:'spegnimento',t:'Antigravità che si spegne (l’auto colpita in volo)',cur:[['attuale (mix 1+4+5)',()=>powerDownSound()]],
   c:[['1_power-down.mp3','Power Down (0:04)'],['2_power-down-02.mp3','power-down-02 (0:03)'],['3_power-down-03.mp3','power-down-03 (0:03)'],['4_power-down.mp3','Power down (0:04)'],['5_turning-down-power.mp3','Turning down power (0:02)'],
      ['6_machine-powering-down.mp3','Machine powering down (0:08)'],['7_depleted-cell-collapse.mp3','Procedural Depleted Cell Collapse (0:02)'],['8_power-cut.mp3','power cut (0:03)'],['9_shutdown.mp3','Shutdown (0:01)'],['10_sci-fi-power-down-blip.mp3','Sci-Fi Power Down Blip']]},
  {k:'antigravita',t:'Ronzio di base dell’antigravità (in loop sotto il motore, ogni volta che un’auto vola)',cur:[],
   c:[['1_hover-engine.mp3','Hover engine (0:49)'],['2_hovercar.mp3','hovercar (0:32)'],['3_hover-vehicle-rev-loop.mp3','Hover vehicle rev loop (0:03)'],['4_anti-gravity.mp3','anti-gravity (0:06)'],['5_gravity-coil.mp3','Gravity Coil Sound (0:03)'],
      ['6_force-field-hum.mp3','Force field hum (0:05)'],['7_forcefield-loop.mp3','Sci Fi Generator / Forcefield Loop (0:16)'],['8_hovercraft-loop.mp3','Hovercraft Loop (0:10)'],['9_spaceship-engine-idle.mp3','Sci-Fi Spaceship Engine Idle (0:10)'],['10_energy-hum.mp3','energy hum (0:16)']]},
  {k:'atterraggio',t:'Auto che ricade sulla strada (puoi spuntarne due da mixare: un colpo sordo e un urto metallico)',cur:[['attuale (mix 4+6+9)',()=>landSound()]],
   c:[['1_ground-impact.mp3','Ground Impact (0:01)'],['2_impact-thud.mp3','Impact Thud (0:01)'],['3_metallic-thud.mp3','Metallic thud (0:03)'],['4_car-crash-sound.mp3','Car Crash Sound (0:01)'],['5_car-crash-sound-effect.mp3','Car Crash Sound Effect (0:02)'],
      ['6_boulder-impact.mp3','Boulder Impact (0:02)'],['7_big-robot-footstep.mp3','Big robot footstep 015 (0:01)'],['8_land2.mp3','land2'],['9_thump.mp3','Thump (0:01)'],['10_body-hit-ground.mp3','Body Hit Ground (0:01)']]},
  {k:'portale',t:'Portale e teletrasporto',cur:[['apertura portale',at=>portalOpenSound(at)],['teletrasporto',()=>teleSound()],['uscita dal portale',()=>emergeSound()]],
   c:[['1_magic-teleport-whoosh.mp3','Magic Teleport Whoosh'],['2_teleport.mp3','teleport (1)'],['3_game-teleport.mp3','game teleport'],['4_teleport.mp3','teleport (2)']]}];
function cmpListen(f,secs){if(!G.audioCtx) E('initAudio()');const A=G.audioCtx;if(!A) return;if(A.state==='suspended') A.resume();
  if(!G.running){G.sfxBus.gain.cancelScheduledValues(A.currentTime);G.sfxBus.gain.setValueAtTime(1,A.currentTime);G.sfxBus.gain.setValueAtTime(0,A.currentTime+(secs||5));}
  f(G.camera.position.clone().add(_v.set(0,0,-18).applyQuaternion(G.camera.quaternion)));}
function cmpEngine(k,at){const s={k,g:{visible:true},pos:at.clone(),vel:new T.Vector3()};engineMake(s);if(!s.eng) return;const A=G.audioCtx,t=A.currentTime;
  s.eng.g.gain.setTargetAtTime(k==='mother'?0.9:0.75,t,0.15);s.eng.lp.frequency.setTargetAtTime(6000,t,0.1);s.eng.ng.gain.setTargetAtTime(0.3,t,0.2);setTimeout(()=>engineKill(s),4000);}
function soundCompare(){let el=document.getElementById('alCmp');if(el){el.remove();return;}el=document.createElement('div');el.id='alCmp';
  el.style.cssText='position:fixed;right:12px;top:12px;bottom:12px;width:min(640px,60vw);overflow:auto;z-index:2147483200;background:rgba(16,18,24,.96);color:#eee;font:13px/1.35 system-ui,sans-serif;border:1px solid #444;border-radius:10px;padding:12px 14px';
  // (spunte: quali suoni usare — più d’uno nella stessa categoria = da mixare — e una nota per categoria; si salvano da sole in
  //  localStorage 'dmSuoniScelte', che Claude legge)
  let SEL={};try{SEL=JSON.parse(localStorage.getItem('dmSuoniScelte')||'{}');}catch(e){}
  const ck=(id)=>`<input type="checkbox" data-sel="${id}" ${SEL[id]?'checked':''} style="transform:scale(1.25);margin:0 6px 0 0;cursor:pointer">`;
  let h='<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:16px">🎧 Confronto suoni</b><button id="alCmpX">chiudi ✕</button></div><div style="color:#aaa;margin:4px 0 10px">Per ogni suono: ▶ quello attuale del gioco, poi i candidati da Pixabay. <b style="color:#ddd">Spunta quelli da usare</b>: se ne spunti più d’uno nella stessa categoria li mixo insieme. Le scelte si salvano da sole: quando hai finito scrivimi «fatto».</div>';
  CMP.forEach((c,i)=>{h+=`<div style="border-top:1px solid #333;padding:8px 0"><div style="font-weight:600;color:#ffcf5c;margin-bottom:4px">${c.t}</div><div style="margin-bottom:6px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px">Attuale: `+c.cur.map((u,j)=>`<span style="white-space:nowrap">${ck(c.k+':attuale:'+u[0])}<button data-c="${i}" data-j="${j}">▶ ${u[0]}</button></span>`).join('')+'</div>'+
    c.c.map((f,j)=>`<div style="display:flex;align-items:center;gap:8px;margin:3px 0">${ck(c.k+':'+f[0])}<span style="width:16px;color:#8fd">${j+1}</span><span style="flex:1">${f[1]}</span><audio controls preload="none" style="height:28px;width:250px" src="${CMP_URL+c.k+'/'+f[0]}"></audio></div>`).join('')+
    `<input data-note="${c.k}" placeholder="nota (facoltativa): come mixarli, cosa non va…" value="${(SEL['nota:'+c.k]||'').replace(/"/g,'&quot;')}" style="width:100%;box-sizing:border-box;margin-top:5px;background:#1d2128;color:#eee;border:1px solid #3a414c;border-radius:5px;padding:4px 6px"></div>`;});
  h+='<div id="alCmpSum" style="border-top:1px solid #333;padding-top:8px;color:#bfe0a8"></div>';
  el.innerHTML=h;document.body.appendChild(el);
  el.querySelector('#alCmpX').onclick=()=>el.remove();
  el.querySelectorAll('button[data-c]').forEach(b=>b.onclick=()=>{const c=CMP[+b.dataset.c],u=c.cur[+b.dataset.j];cmpListen(u[1],c.k==='motore'||c.k==='raggio'?5.5:4);b.blur();});
  el.querySelectorAll('audio').forEach(a=>{a.volume=0.6;a.onplay=()=>el.querySelectorAll('audio').forEach(o=>{if(o!==a) o.pause();});});
  const save=()=>{el.querySelectorAll('input[data-sel]').forEach(x=>{if(x.checked) SEL[x.dataset.sel]=1;else delete SEL[x.dataset.sel];});
    el.querySelectorAll('input[data-note]').forEach(x=>{const v=x.value.trim();if(v) SEL['nota:'+x.dataset.note]=v;else delete SEL['nota:'+x.dataset.note];});
    try{localStorage.setItem('dmSuoniScelte',JSON.stringify(SEL));}catch(e){}
    const n=Object.keys(SEL).filter(k=>!k.startsWith('nota:')).length;el.querySelector('#alCmpSum').textContent=n?('✓ '+n+' suoni spuntati, salvati'):'Nessun suono spuntato';};
  el.querySelectorAll('input[data-sel]').forEach(x=>x.onchange=()=>{save();x.blur();});el.querySelectorAll('input[data-note]').forEach(x=>{x.oninput=save;x.onkeydown=e=>e.stopPropagation();});save();}
// finale di run saltato (Esc o Start tenuti premuti, vedi saltaFrame nel gioco): si chiude la scena degli alieni, se c'è, e si va al riepilogo
function salta(){if(RG.on){RG.menu=true;raggioEnd();}else if(SC.on){SC.menu=true;sceneEnd();}portalsClear();tunnelToMenu();}
// (replay salvati: la parte degli alieni da conservare, e rimessa al suo posto; pub = il pubblico all'arrivo c'era)
function repDati(){return RP.ref===G.rec&&RP.fr.length>1?{fr:RP.fr,ev:RP.ev}:null;}
function repCarica(d,pub){RP.ref=G.rec;RP.n=G.rec.length;RP.fr=d.fr;RP.ev=d.ev;for(const f of RP.fr) for(const a of f.s) if(a){for(const k of [7,8]) if(a[k]===null) a[k]=NaN;}if(!pub) crowdOff();}
window.__ALIENI={salta,repDati,repCarica,get rpOn(){return RP.play},get stats(){return ST},statsReset(){for(const k in ST) ST[k]=0;},careerStage,careerEnd,taStage,raggioStart,get raggio(){return RG},isLast:()=>!!((CH.career||CH.ta)&&CH.last),finScene,finAct:finActAlien,finFrame:finFrameAlien,get on(){return CH.on},get audioLog(){return AREC.ev},get audioWatchLog(){return AW.ev},get ALS(){return ALS},get dbg(){return CH},get SND(){return SND},P,crowdOff,portalFinish,camHook,startFly(){start(true);},chargeSound,shotSound,blastSound,carHitSound,setSNDX(v){SNDX=v;},
  bumpHit(s){if(!P.crash||CH.dead) return;const n=Math.round(Math.max(0,s-0.3)*DIFF.urti);if(n>0){ST.bump+=n;damage(n);}},
  frame(dt){
    if(CH.on||SC.on) alsLoad();
    // (auto in fuga nella scena: giri e gas al motore del gioco, subito prima che il gioco ne faccia il suono)
    if((SC.on&&SC.car||RG.on)&&SC.eng){G.rpm=SC.eng.rpm;G.throttleS=SC.eng.thr;}
    if(N&&rpFrame(dt)) return;
    if(!CH.on||!N) return;
    // (uscito dalla prova: titolo o menu del risultato)
    if(G.titleOpen()){stop();return;}
    const run=G.running&&!G.paused;
    const flE=document.getElementById('alFl');CH.hitFx=Math.max(0,CH.hitFx-dt*2.2);flE.style.opacity=(CH.hitFx*0.8).toFixed(2);
    // (negli stage con gli alieni niente elicottero della TV: né parcheggiato al via, né in volo, né nel piano dei passaggi)
    {const F=G.FAUNA,H=F&&F.heli;if(H&&(H.state!=='away'||H.t<1e8||H.g.visible)){H.state='away';H.t=1e9;H.g.visible=false;try{G.faunaHeliSound(false);}catch(e){}}
     if(F&&F.plan&&F.plan.some(e=>e.kind==='heli')) F.plan=F.plan.filter(e=>e.kind!=='heli');}
    if(G.paused) return;
    CH.t+=dt;
    if(RG.on){raggioFrame(dt);portalsFrame(dt);fxFrame(dt);
      {const cp=G.camera.position;if(!CH.camP) CH.camP=cp.clone(),CH.camV=new T.Vector3();CH.camV.subVectors(cp,CH.camP).divideScalar(Math.max(dt,1e-3));CH.camP.copy(cp);}return;}
    teleFrame(dt);portalsFrame(dt);fxFrame(dt);
    // (stage nuovo caricato: misura dell'auto, portali; partenza lanciata: l'auto aspetta nascosta nel portale e al VIA ne esce)
    // (pronto solo quando il percorso è davvero quello nuovo: prima il blocco del conto alla rovescia scattava sullo stage
    //  vecchio, che sembrava «pronto» di nuovo, e il portale d'arrivo nasceva al traguardo dello stage precedente)
    if(!CH.ready&&G.running&&G.countdownT>0&&G.wps!==CH.oldWps){CH.ready=true;CH.launched=false;carBox();portalsBuild();}
    // (il gioco rimostra i portali di partenza e arrivo: si tengono nascosti a ogni fotogramma)
    if(CH.ready){if(G.finishGate&&!CH.last) G.finishGate.visible=false;if(CH.flyStart&&G.startGate) G.startGate.visible=false;}
    // (finché c'è il tunnel il conto alla rovescia resta fermo; poi il tunnel si dissolve e gli effetti del gioco tornano)
    if(TUN.on&&CH.ready){G.countdownT=G.COUNT_TOTAL;if(!CH.warmed){CH.warmed=true;prewarm();}if(tunnelDone()) tunnelOff();}
    // (l'auto nel portale non si nasconde con visible=false: il gioco salta allora il lavoro legato all'auto e al VIA lo faceva tutto
    //  insieme — ~180 ms di scatto nelle città. Resta «visibile» ma rimpicciolita a nulla, e al VIA torna alla sua misura)
    if(CH.ready&&CH.flyStart&&!CH.launched){if(G.countdownT>0){G.carGroup.visible=true;G.carGroup.scale.setScalar(0.0001);}
      else{CH.launched=true;G.carGroup.scale.setScalar(1);G.carGroup.visible=true;G.car.speed=95/G.KMH;emergeSound();exitBurst(CH.startPortal);CH.hitFx=0;G.camShake=Math.max(G.camShake,0.5);CH.spT=1.0;CH.camHold=0.9;}}
    if(CH.camHold>0) CH.camHold-=dt;
    if(CH.spT>0){CH.spT-=dt;if(CH.spT<=0&&CH.startPortal){CH.startPortal.want=0;CH.startPortal=null;}}
    // fulmini attorno all'auto colpita (si spengono in 0,7 s)
    if(CH.carArcT>0){CH.carArcT-=dt;if(CH.carPts) arcsDrawPts(CH.carArc,dt,CH.carPts,0.034,Math.max(0,CH.carArcT/0.7));else arcsDraw(CH.carArc,dt,CH.carExt,0.028,Math.max(0,CH.carArcT/0.7),CH.carCtr);}else if(CH.carArc) CH.carArc.mesh.visible=false;
    // (auto distrutta: 2,8 s di esplosione, poi lo stesso tunnel e lo stage riparte da capo come era partito)
    if(CH.dead){CH.dead+=dt;if(CH.dead>2.8){tunnelOn();teleSound();start(CH.flyStart);}return;}
    const W=G.wps,Nw=W.length,ahead=m=>W[Math.max(0,Math.min(Nw-1,G.lastIdx+Math.round(m/(G.STEP*G.S3))))];
    if(!Nw) return;
    CH.tun=!!(ahead(0).tunnel||ahead(0).tunNear||ahead(25).tunnel);
    const open=(m)=>{const a=ahead(20),b=ahead(m||150),c=ahead(80);if(a.tunnel||a.tunNear||c.tunnel||b.tunnel) return false;
      return Math.abs(Math.atan2(Math.sin(b.heading-a.heading),Math.cos(b.heading-a.heading)))<0.35&&G.heliFloor(c.x*G.S3,c.y*G.S3)-c.elev<12;};
    const live=run&&G.countdownT<=0&&!G.finishing&&!G.stageDone;
    siegeFrame(live);
    // (arrivo: il tempo va nella classifica dell'inseguimento; con «invulnerabile» acceso no)
    if(G.stageDone&&!CH.rec&&!CH.dead){CH.rec=true;if(!P.god&&TEST) boardAdd();}   // (la classifica a parte della prova; nel gioco ci sono quelle vere)
    if(live){CH.grace-=dt;ST.t+=dt;}
    // salute: fumo e fuoco dal vano motore
    if(live&&CH.hp<50&&!G.ENGINE_FAIL.on){const [x,y,z]=G.engineBay(),r=CH.hp<25?40:16;CH.acc=(CH.acc||0)+dt*r;
      while(CH.acc>=1){CH.acc-=1;const ox=(Math.random()-0.5)*0.5,oz=(Math.random()-0.5)*0.5;
        if(CH.hp<25&&Math.random()<0.45) G.emitParticle(x+ox,y,z+oz,(Math.random()-0.5)*0.4,G.FIRE_FX.kick*(0.8+Math.random()*0.5),(Math.random()-0.5)*0.4,G.FIRE_FX,Math.random()<0.4?[255,222,128]:[255,122,32],1.4,1,1,true);
        else G.emitParticle(x+ox,y+0.1,z+oz,(Math.random()-0.5)*0.6,G.SMOKE_FX.kick*(0.5+Math.random()*0.5),(Math.random()-0.5)*0.6,G.SMOKE_FX,CH.hp<25?[28,26,25]:[90,88,86],1,0.9);}}
    // riparazione ai controlli
    if(P.repair&&live){const cps=G.cpIdx||[];while(CH.cp<cps.length&&G.lastIdx>=cps[CH.cp]){CH.cp++;if(CH.hp<100){const r=Math.round(DIFF.riparazione*Math.max(1,G.wps.length/DIFF.stageRif));ST.rep+=Math.min(r,100-CH.hp);CH.hp=Math.min(100,CH.hp+r);hpDraw();G.fsMsg('🔧 Riparazione +'+r,1400);}}}
    obFrame();
    if((CH.sg=(CH.sg||0)+dt)>0.5){CH.sg=0;sndGuard();}
    // (velocità della camera, per il Doppler)
    {const cp=G.camera.position;if(!CH.camP) CH.camP=cp.clone(),CH.camV=new T.Vector3();CH.camV.subVectors(cp,CH.camP).divideScalar(Math.max(dt,1e-3));CH.camP.copy(cp);}
    // navicelle
    const cpos=carC().clone(),[cvx,cvz]=G.carWorldVel();let backWarn=0;
    for(let i=0;i<CH.ships.length;i++){const s=CH.ships[i],g=s.g,sc=s.k==='scout';
      const want=live&&(sc||P.mother);
      if(!want&&!g.visible) continue;
      if(want&&!g.visible){g.visible=true;s.arr=false;for(const k of ['mF','lF','hF','yF']) s[k]=undefined;s.kh=0;s.mode='in';s.mt=0;s.fromBack=sc&&open();shipTarget(s,i,0);s.pos.copy(_b);s.tp.copy(_b);s.vel.set(cvx*G.S3,0,cvz*G.S3);s.yaw=0;
        s.arr=true;if(s.fromBack){s.mode='pass';s.mt=0;}}
      s.ph+=dt;
      // manovre secondo il tratto: sui rettilinei aperti le va incontro e si mette dietro per qualche secondo, poi la sorpassa
      // passandole sopra; nei tratti tortuosi o chiusi resta davanti, dove si vede. Dietro ce n'è al massimo una.
      // (niente più salto diretto davanti→dietro: era il balzo all'indietro più brusco)
      const mt0=s.mt;s.mt+=dt/(s.mode==='pass'?3.2:s.mode==='over'?2.8:s.mode==='rear'?s.rd:1);s.next=(s.next||10)-dt;
      if((s.mode==='over'&&mt0<0.35&&s.mt>=0.35)||(s.mode==='pass'&&mt0<0.55&&s.mt>=0.55)) barrel(s,0.6);
      if(s.mode==='pass'&&s.mt>=1){s.mode='in';s.mt=0;}
      if(s.mode==='over'&&s.mt>=1){s.mode='rear';s.mt=0;s.rd=4+Math.random()*3;}
      if(s.mode==='rear'&&(s.mt>=1||CH.tun||!open(60))&&s.ch<0){s.mode='pass';s.mt=0;}
      if(CH.siege&&s.mode!=='in'&&s.ch<0){s.mode='in';s.mt=0;}
      if(s.arr&&s.mode==='in'&&s.next<=0&&s.ch<0){s.next=(sc?8:12)+Math.random()*5;s.side=-s.side;
        const o=CH.ships[1-i],busy=o&&o.g.visible&&o.mode!=='in';
        if(!CH.tun&&!busy&&open()&&Math.random()<(sc?0.5:0.25)){s.mode='over';s.mt=0;}
        if(o&&o.mode==='in') o.side=-s.side;}
      // movimento: il punto voluto (già morbido) si insegue con un filtro breve, la velocità con accelerazione limitata
      const tg=shipTarget(s,i,dt);s.tp.lerp(tg,1-Math.exp(-dt/0.12));
      const gain=sc?3:2,vmax=sc?120:80,amax=sc?90:45;
      // (guarda avanti: il pavimento vero dove sarà fra 0,4 e 0,8 s alza per tempo il punto voluto, così sale con moto morbido
      //  invece di essere sollevata di colpo dal controllo di sicurezza qui sotto)
      {const kn=(s.knife||0)>0.5;let fa=ownFloor(s,s.pos.x,s.pos.z,kn);for(const k of [0.4,0.8]) fa=Math.max(fa,ownFloor(s,s.pos.x+s.vel.x*k,s.pos.z+s.vel.z*k,kn));
        if(s.tp.y<fa+0.6) s.tp.y=fa+0.6;}
      _v.set(cvx*G.S3,0,cvz*G.S3).addScaledVector(_a.subVectors(s.tp,s.pos),gain);if(_v.length()>vmax) _v.setLength(vmax);
      // (accelerazione limitata in pianta; in verticale un po' di più, per salire in tempo sopra gli ostacoli)
      _a.subVectors(_v,s.vel);{const ay=Math.max(-amax*1.6*dt,Math.min(amax*1.6*dt,_a.y));_a.y=0;const al=_a.length(),lim=amax*dt;if(al>lim) _a.multiplyScalar(lim/al);_a.y=ay;}s.vel.add(_a);
      s.pos.addScaledVector(s.vel,dt);
      // (sicurezza: mai dentro terreno, chiome o case SOTTO LA NAVE — prima si usava il pavimento del punto voluto, che poteva
      //  essere sopra una casa più avanti, e la nave veniva sollevata di colpo)
      // (dentro il margine sopra gli ostacoli — 1,2 esploratrice, 2,2 madre — la spinge su con moto morbido; il blocco netto solo
      //  a un decimo dal margine, cioè quasi a contatto: non succede quasi mai)
      {const mg=sc?1.2:2.2,f=ownFloor(s,s.pos.x,s.pos.z,(s.knife||0)>0.5),hard=f-mg*0.9;
        if(s.pos.y<hard){s.clN=(s.clN||0)+1;s.clM=Math.max(s.clM||0,hard-s.pos.y);s.pos.y=hard;if(s.vel.y<0) s.vel.y=0;}
        else if(s.pos.y<f){const want=(f-s.pos.y)*6;if(s.vel.y<want) s.vel.y=Math.min(want,s.vel.y+160*dt);}}
      g.position.copy(s.pos);g.position.y+=Math.sin(s.ph*1.3)*0.25;
      // (il muso, lungo +x, guarda l'auto; si inclina in virata; avvitamento di 1,1 s)
      const look=cpos;
      // (prua: gira verso l'auto al massimo di 1,8 rad/s; quando le passa sopra, a meno di 9, tiene la prua che ha: prima girava
      //  su se stessa di colpo)
      const dh0=Math.hypot(look.x-s.pos.x,look.z-s.pos.z),yT=dh0<9?s.yaw:-Math.atan2(look.z-s.pos.z,look.x-s.pos.x),dY=Math.atan2(Math.sin(yT-s.yaw),Math.cos(yT-s.yaw));
      s.yaw+=Math.max(-1.8*dt,Math.min(1.8*dt,dY*Math.min(1,dt*2.2)));
      // (accelerazione filtrata 0,25 s: quella di un fotogramma è disturbata e faceva tremare il rollio)
      const fx=Math.cos(s.yaw),fz=-Math.sin(s.yaw),k_=1-Math.exp(-dt/0.25);
      s.axf=(s.axf||0)+((s.vel.x-(s.pvx||s.vel.x))/Math.max(dt,1e-3)-(s.axf||0))*k_;s.azf=(s.azf||0)+((s.vel.z-(s.pvz||s.vel.z))/Math.max(dt,1e-3)-(s.azf||0))*k_;
      const ax=s.axf,az=s.azf;s.pvx=s.vel.x;s.pvz=s.vel.z;
      const side=-ax*fz+az*fx,rT=Math.max(-0.6,Math.min(0.6,side*0.025)),dh=Math.hypot(look.x-s.pos.x,look.z-s.pos.z),pT=Math.max(-0.35,Math.min(0.1,-Math.atan2(s.pos.y-look.y,dh)*0.5));
      s.rol=(s.rol||0)+(rT-(s.rol||0))*Math.min(1,dt*1.6);s.pit=(s.pit||0)+(pT-(s.pit||0))*Math.min(1,dt*1.6);
      s.knife=(s.knife||0)+((s.knifeT||0)-(s.knife||0))*Math.min(1,dt*3);
      let br=0;if(s.br>=0){s.br+=dt/1.1;if(s.br>=1) s.br=-1;else{const e=s.br*s.br*(3-2*s.br);br=e*6.2832*s.brd;}}
      g.rotation.set(s.rol+s.knife*1.45*(s.side||1)+br,s.yaw,s.pit,'YXZ');
      // fuoco: da qualunque posizione (davanti, di lato, dietro: l'ombra a terra si vede sempre), se arrivata, fuori dalle
      // gallerie, non durante un avvitamento. Di norma almeno 0,9 s fra una carica e l'altra; ogni tanto però la seconda nave
      // spara in coppia (0-0,5 s dopo, più spesso nei livelli alti) usando il suo turno, quindi la cadenza media non cambia
      const chT=P.charge;
      if(s.ch>=0){s.ch+=dt;const k=Math.min(1,s.ch/chT);g.userData.charge=k;
        // fulmini attorno alla nave che carica, sempre più fitti; l'ombra rossa segue il punto dove cadrà
        arcsDraw(s.arc,dt,s.ext,sc?0.03:0.06,0.25+0.75*k,s.ctr);
        if(!s.mk) s.mk=markNew(HIT_R[s.k]);const tr=chT-s.ch;
        // (l'ombra si stringe finché si ferma: ferma e della misura giusta = da lì si può scappare)
        const av=s.sg||s.lk?null:aimPoint(gunAt(s),P.vb*(sc?1:0.85),s.nb,tr,_b),tS=av?Math.max(0,Math.min(chT-0.1,P.scampo-av.tf)):0;
        if(av&&tr<=tS+dt/2) aimLock(s,Math.max(0,tr));
        const ap=s.sg||(s.lk?s.lk.to:av),kf=s.sg?k:s.lk?1:Math.max(0,Math.min(1,1-(tr-tS)/(chT-tS)));
        // (dall'ombra che segue a quella ferma — l'errore di mira — si passa in un decimo di secondo, senza scatto)
        if(!s.mo) s.mo=[0,0];if(s.lk&&!s.lk.o){s.lk.o=1;s.mo=[s.mkp?s.mkp[0]-ap.x:0,s.mkp?s.mkp[1]-ap.z:0];}else{const q=Math.exp(-dt/0.05);s.mo[0]*=q;s.mo[1]*=q;}
        s.mkp=[ap.x+s.mo[0],ap.z+s.mo[1],Math.min(1,0.3+kf),1+2.2*(1-kf)*(1-kf*0.3)];markPut(s.mk,...s.mkp);
        if(s.ch>=chT){s.ch=-1;s.arc.mesh.visible=false;
          if(live&&s.sg){s.snd=null;launchSiege(s);}else if(live&&!CH.tun){s.snd=null;launch(s);}else{chargeSoundStop(s);s.off=0;s.near=false;s.nb=s.lk=s.sg=null;if(s.mk){markDrop(s.mk);s.mk=null;}}}}
      else{g.userData.charge=Math.max(0,(g.userData.charge||0)-dt*2);s.arc.mesh.visible=false;
        const ok0=want&&s.arr&&live&&CH.grace<=0&&(!CH.tun||CH.siege)&&!G.CRASH.on&&s.br<0,ok=ok0&&CH.t-CH.lastCharge>0.9;
        const charge=()=>{s.sg=CH.siege?siegePoint():null;if(CH.siege&&!s.sg) return;s.ch=0;CH.lastCharge=CH.t;s.cd=P.every*(sc?1:P.mother_k)*(CH.siege?DIFF.assedio:1)*(0.75+Math.random()*0.5);s.vol=-1;
          // (una parte dei colpi cade apposta accanto all'auto: l'ombra si vede già di lato; il secondo di una coppia ha il suo spostamento)
          s.lk=null;s.mo=null;s.mkp=null;s.near=!s.sg&&!s.off&&Math.random()<P.near;s.nb=s.off?{side:1,gap:s.off}:{side:Math.random()<0.5?-1:1,gap:!s.near?0:HIT_R[s.k]+DIFF.accantoDist[0]+Math.random()*(DIFF.accantoDist[1]-DIFF.accantoDist[0])};s.off=0;
          chargeSound(s,P.charge,0.3*vol(s.pos)+0.05);rpEv({k:'c',i});};
        if(s.vol>=0){s.vol-=dt;if(s.vol<0) s.vol=0;if(s.vol===0&&ok0) charge();}
        else if(ok){s.cd-=dt;
          if(s.cd<=0){charge();const o=CH.ships[1-i];
            if(o&&o.g.visible&&o.arr&&o.ch<0&&(o.k==='scout'||P.mother)&&Math.random()<P.volley){o.vol=Math.random()*0.5;o.off=(Math.random()<0.5?-1:1)*(2.6+Math.random());}}}}
      if(_a.copy(s.pos).project(G.camera).z>1&&s.ch>=0&&!s.sg) backWarn=Math.max(backWarn,g.userData.charge);
      N.update(g,dt,CH.t);engineFrame(s,CH.camV);
      if(!want&&g.visible){engineKill(s);g.visible=false;if(s.ch>=0) chargeSoundStop(s);s.ch=-1;s.vol=-1;s.off=0;s.nb=s.lk=s.sg=null;s.arc.mesh.visible=false;if(s.mk){markDrop(s.mk);s.mk=null;}}}
    {const bw=document.getElementById('alBk');bw.style.opacity=backWarn>0?(0.5+0.5*Math.sin(CH.t*30)*backWarn).toFixed(2):'0';}
    if(G.running&&!G.replayMode) rpSample();
    boltsFrame(dt,false);
  }};
// proiettili: urto con l'auto (segmento contro sfera); a terra arrivano proprio sull'ombra. Nel replay (rp) niente danno: a
// segno solo i colpi che lo erano in gara, quando lo erano
function boltsFrame(dt,rp){
    for(const b of CH.bolts){const step=b.v*dt;_a.copy(b.grp.position);b.grp.position.addScaledVector(b.dir,step);b.d+=step;
      const p=b.grp.position,c=carC();
      if(b.mk&&!b.done) markPut(b.mk,b.to.x,b.to.z,0.85);
      if(rp){if(b.rp&&b.rp.h!=null){if(G.replayT>=b.rp.h||b.d>=b.len){hitFx(b,true);b.dead=true;}}
        else if(!b.done&&b.d>=b.len){b.done=true;if(!G.flying()){scorch(b.to,b.big);b.dead=true;}}
        else if(b.done&&p.y<G.groundAt(p.x/G.S3,p.z/G.S3)+0.1){scorch(p,b.big);b.dead=true;}
        else if(b.d>300) b.dead=true;}
      else{
        // (in volo il proiettile tocca la carrozzeria: a segno. Si guarda a metà e alla fine del passo. Non i colpi «accanto»: quelli
        //  passano vicino e toccano solo se all'arrivo l'auto è entrata nel loro cerchio)
        _b.copy(_a).lerp(p,0.5);
        if(!CH.dead&&!b.done&&!b.near&&!b.siege&&(carDist(_b)<0.3||carDist(p)<0.3)){hitCar(b);b.dead=true;}
        // (arrivato al punto mirato: a segno se l'auto è nel cerchio, se no mancato)
        else if(!b.done&&b.d>=b.len){b.done=true;const dd=carDist(b.to);
          if(!CH.dead&&!b.siege&&dd<=HIT_R[b.k]){hitCar(b);b.dead=true;}
          else{if(dd<HIT_R[b.k]+1.2&&!b.siege){const v=vol(b.to);G.camShake=Math.max(G.camShake,0.25*v);}   // (mancato di poco: solo lo scossone)
            if(!G.flying()){scorch(b.to,b.big);b.dead=true;}}}
        else if(b.done&&p.y<G.groundAt(p.x/G.S3,p.z/G.S3)+0.1){scorch(p,b.big);b.dead=true;}
        else if(b.d>300) b.dead=true;}
      b.grp.children[1].material.opacity=0.85+0.15*Math.sin(CH.t*50);boltSoundFrame(b,CH.camV);}
    for(let i=CH.bolts.length-1;i>=0;i--) if(CH.bolts[i].dead){const b=CH.bolts[i];boltSoundEnd(b);G.scene.remove(b.grp);b.core.geometry.dispose();if(b.mk) markDrop(b.mk);CH.bolts.splice(i,1);}
    for(const m of CH.marks){m.t+=dt;const k=m.t/0.5;m.fl.scale.setScalar((m.big?9:6)*Math.min(1,k*3));m.fl.material.opacity=Math.max(0,1-k);
      if(m.em) m.em.material.opacity=Math.max(0,1-m.t/4)*(0.75+0.25*Math.sin(m.t*9+m.big));
      if(!m.noMk&&m.t>10) m.mk.material.opacity=Math.max(0,1-(m.t-10)/4);
      if(m.t>(m.noMk?0.6:14)){G.scene.remove(m.fl,m.mk);if(m.em){G.scene.remove(m.em);m.em.material.dispose();}if(!m.noMk){if(!m.dec) m.mk.geometry.dispose();m.mk.material.dispose();}m.fl.material.dispose();m.dead=true;}}
    for(let i=CH.marks.length-1;i>=0;i--) if(CH.marks[i].dead) CH.marks.splice(i,1);
}
// ================= REPLAY CON GLI ALIENI =================
// (richiesta dell'utente 12-12-2026: «nei replay con gli alieni c'è di nuovo il pubblico e non ci sono gli alieni che ti sparano,
//  sembra una normale run».) Mentre il gioco registra la prova (rec, 30 volte al secondo) qui si registrano le due navi (posa,
//  carica, ombra rossa) e gli eventi: inizio carica, colpo partito (da dove, dove, velocità), colpo a segno (quando). Nel replay
//  di quella stessa prova le navi rifanno i loro movimenti, i colpi ripartono e cadono come in gara (a segno solo quelli che lo
//  erano, senza danno), e il pubblico resta spento come in gara.
const RP={ref:null,n:0,fr:[],ev:[],play:false,i:0,ei:0,lt:0};
function rpCheck(){if(G.rec!==RP.ref){RP.ref=G.rec;RP.n=0;RP.fr=[];RP.ev=[];}}
function rpEv(e){if(!G.running||G.replayMode) return null;rpCheck();e.t=G.recT;RP.ev.push(e);return e;}
function rpBolt(s,from,b,vb,sg){b.rp=rpEv({k:'b',i:CH.ships.indexOf(s),f:[from.x,from.y,from.z],to:[b.to.x,b.to.y,b.to.z],vb,big:b.big,near:!!b.near,sg,h:null});}
function rpSample(){rpCheck();const L=G.rec.length;if(L<=RP.n) return;RP.n=L;
  RP.fr.push({t:G.recT,s:CH.ships.map(s=>{const g=s.g;if(!g.visible) return 0;const m=s.ch>=0&&s.mk&&s.mkp?s.mkp:null;
    return [g.position.x,g.position.y,g.position.z,g.rotation.x,g.rotation.y,g.rotation.z,g.userData.charge||0,m?m[0]:NaN,m?m[1]:NaN,m?m[2]:0,m?m[3]:1];})});}
function rpShipOff(s){if(s.g.visible){engineKill(s);s.g.visible=false;}s.arc.mesh.visible=false;if(s.mk){markDrop(s.mk);s.mk=null;}}
function rpEnd(){RP.play=false;for(const s of CH.ships) rpShipOff(s);clearAll();crowdOn();}
const _la=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
// (true = il replay è in corso e il fotogramma è suo)
function rpFrame(dt){
  const ok=G.replayMode&&RP.ref===G.rec&&RP.fr.length>1;
  if(!ok){if(RP.play) rpEnd();return false;}
  const tR=G.replayT;
  if(!RP.play||tR<RP.lt-0.05){if(RP.play) rpEnd();RP.play=true;RP.i=0;RP.ei=0;clearAll();}   // (inizio, o il replay è ripartito)
  RP.lt=tR;CH.t+=dt;
  {const cp=G.camera.position;if(!CH.camP) CH.camP=cp.clone(),CH.camV=new T.Vector3();CH.camV.subVectors(cp,CH.camP).divideScalar(Math.max(dt,1e-3));CH.camP.copy(cp);}
  // eventi fino a questo momento
  for(;RP.ei<RP.ev.length&&RP.ev[RP.ei].t<=tR;RP.ei++){const e=RP.ev[RP.ei],s=CH.ships[e.i];if(!s) continue;
    if(e.k==='c') chargeSound(s,P.charge,0.3*vol(s.pos)+0.05);
    else if(e.k==='b'){const to=new T.Vector3(e.to[0],e.to[1],e.to[2]),b=boltNew(new T.Vector3(e.f[0],e.f[1],e.f[2]),to,e.vb,e.big);
      b.dmg=0;b.k=s.k;b.near=e.near;b.siege=e.sg;b.rp=e;if(s.mk){b.mk=s.mk;s.mk=null;markPut(b.mk,to.x,to.z,1);}}}
  // navi: posa interpolata fra i due campioni attorno a T; dopo l'ultimo campione (arrivo) spariscono come in gara
  const F=RP.fr;while(RP.i<F.length-2&&F[RP.i+1].t<=tR) RP.i++;
  const fa=F[RP.i],fb=F[RP.i+1],u=Math.max(0,Math.min(1,(tR-fa.t)/Math.max(1e-6,fb.t-fa.t))),end=tR>F[F.length-1].t+0.1;
  for(let i=0;i<CH.ships.length;i++){const s=CH.ships[i],g=s.g,A=end?0:fa.s[i];if(!A){rpShipOff(s);continue;}
    const B=fb.s[i]||A,L=k=>A[k]+(B[k]-A[k])*u;
    if(!g.visible){g.visible=true;s.pos.set(L(0),L(1),L(2));}
    g.position.set(L(0),L(1),L(2));g.rotation.set(_la(A[3],B[3],u),_la(A[4],B[4],u),_la(A[5],B[5],u),'YXZ');
    s.vel.subVectors(g.position,s.pos).divideScalar(Math.max(dt,1e-3));s.pos.copy(g.position);
    g.userData.charge=L(6);
    if(!isNaN(A[7])){arcsDraw(s.arc,dt,s.ext,s.k==='scout'?0.03:0.06,0.25+0.75*A[9],s.ctr);if(!s.mk) s.mk=markNew(HIT_R[s.k]);markPut(s.mk,A[7],A[8],A[9],A[10]);}
    else{s.arc.mesh.visible=false;if(s.mk){markDrop(s.mk);s.mk=null;}}
    N.update(g,dt,CH.t);engineFrame(s,CH.camV);}
  // fulmini attorno all'auto colpita
  if(CH.carArcT>0){CH.carArcT-=dt;if(CH.carPts) arcsDrawPts(CH.carArc,dt,CH.carPts,0.034,Math.max(0,CH.carArcT/0.7));else arcsDraw(CH.carArc,dt,CH.carExt,0.028,Math.max(0,CH.carArcT/0.7),CH.carCtr);}else if(CH.carArc) CH.carArc.mesh.visible=false;
  boltsFrame(dt,true);
  return true;}
})();
