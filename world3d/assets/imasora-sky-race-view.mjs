import * as T from './three.module.min.js';
import {buildSkyRacePlayer} from './imasora-sky-race-appearance.mjs?v=121u7-sky-companion';
import{buildMatureStarCharacter360}from'./imasora-character-360.js';
import{skyCourse,skyRunner,skyTick,skyPilot,skyContact,skyWind,skySupport,skySetup,SKY_STEP,SKY_PARTS}from'./imasora-sky-race-model.mjs';
import{bindRaceActions,SKY_RACE_BINDINGS,SKY_RACE_KEY_HINTS}from'./imasora-race-controls.mjs?v=121ub-sky-keys';
import{CONSTRUCTION_MISSION_INTRO_MS,constructionMissionIntroText,advanceConstructionMissionIntro,createGameCue}from'./imasora-construction-guide-data.mjs?v=121gx';
const cue=createGameCue(document.body,'sky');
const $=s=>document.querySelector(s),canvas=$('#race'),renderer=new T.WebGLRenderer({canvas,antialias:true}),scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.1,2500);
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;scene.background=new T.Color(0xaedcf4);scene.fog=new T.Fog(0xc3e7f7,450,1700);scene.add(new T.HemisphereLight(0xeefaff,0x8aaac1,2.8));const sun=new T.DirectionalLight(0xfff3ca,2.2);sun.position.set(-120,220,80);scene.add(sun);
let kind='terraces',parts=[0,0,0],course,actors=[],figures=[],field=new T.Group(),time=0,countdown=CONSTRUCTION_MISSION_INTRO_MS,acc=0,last=0,paused=true,started=false,seed=1;scene.add(field);
const KEY='imasora-sky-race-v2';try{const s=JSON.parse(localStorage.getItem(KEY));if(['terraces','windway'].includes(s?.course)){skySetup(s.parts);kind=s.course;parts=[...s.parts];}}catch{}
const controls=bindRaceActions({root:$('.race-controls'),canvas,paused:()=>paused,pause,bindings:SKY_RACE_BINDINGS,keyHints:SKY_RACE_KEY_HINTS});
const material=color=>new T.MeshStandardMaterial({color,roughness:.82});
function add(geometry,color,x,y,z,parent=field){const m=new T.Mesh(geometry,material(color));m.position.set(x,y,z);parent.add(m);return m;}
function character(m){m.updateMatrixWorld(true);const box=new T.Box3().setFromObject(m),scale=13/(box.max.y-box.min.y);m.scale.multiplyScalar(scale);m.position.y=-box.min.y*scale;const root=new T.Group();root.add(m);root.userData.actor=m;const shadow=new T.Mesh(new T.CircleGeometry(7,24),new T.MeshBasicMaterial({color:0x7096a9,transparent:true,opacity:.22,depthWrite:false}));shadow.rotation.x=-Math.PI/2;field.add(shadow);root.userData.shadow=shadow;field.add(root);return root;}
function flag(x,y,z,goal=false){add(new T.CylinderGeometry(.65,.8,18,8),0xded1a5,x,y+9,z);add(new T.BoxGeometry(goal?26:12,7,1),goal?0xffcf6e:0x65c8b7,x+(goal?0:6),y+15,z);}
function roundedCloud(c){const r=14,shape=new T.Shape();shape.moveTo(-c.rx+r,-c.rz);shape.lineTo(c.rx-r,-c.rz);shape.quadraticCurveTo(c.rx,-c.rz,c.rx,-c.rz+r);shape.lineTo(c.rx,c.rz-r);shape.quadraticCurveTo(c.rx,c.rz,c.rx-r,c.rz);shape.lineTo(-c.rx+r,c.rz);shape.quadraticCurveTo(-c.rx,c.rz,-c.rx,c.rz-r);shape.lineTo(-c.rx,-c.rz+r);shape.quadraticCurveTo(-c.rx,-c.rz,-c.rx+r,-c.rz);const g=new T.ExtrudeGeometry(shape,{depth:8,bevelEnabled:false,curveSegments:8});g.rotateX(Math.PI/2);add(g,0xf7fcff,c.x,c.y,c.z);for(let i=0;i<5;i++){const puff=add(new T.SphereGeometry(17+i%2*5,12,8),0xe9f5ff,c.x+(i-2)*c.rx*.34,c.y-11,c.z+Math.sin(i*2)*c.rz*.5);puff.scale.y=.65;}if(c.spring){const pad=add(new T.CylinderGeometry(20,20,.3,40),0x8bddd0,c.x,c.y+.2,c.z-15);add(new T.TorusGeometry(15,1,6,40),0xf9df8b,c.x,c.y+.45,c.z-15).rotation.x=-Math.PI/2;}if(c.id>0){flag(c.x-c.rx+13,c.y,c.z+33);flag(c.x+c.rx-13,c.y,c.z+33);}}
function disposeField(){field.traverse(o=>{o.geometry?.dispose();if(o.material)for(const m of[o.material].flat())m.dispose();});scene.remove(field);field=new T.Group();scene.add(field);}
function reset(){controls.clear();disposeField();course=skyCourse(kind);course.clouds.forEach(roundedCloud);for(let i=0;i<18;i++){const m=add(new T.SphereGeometry(30,12,8),0xeaf7ff,Math.sin(i*2.4)*400,-90-i%3*30,-i*70);m.scale.set(2,.5,1.4);}flag(-26,22,-932,true);flag(26,22,-932,true);add(new T.BoxGeometry(54,9,2),0xffd46b,0,41,-932);actors=[skyRunner(course,parts,-11),skyRunner(course,[0,1,1],11)];figures=[character(buildSkyRacePlayer()),character(buildMatureStarCharacter360('star-hero-young-seed-walk-walk-cool-a-comet'))];time=0;countdown=CONSTRUCTION_MISSION_INTRO_MS;cue.show();acc=0;started=false;paused=true;$('#resume').hidden=true;$('#result').textContent='';$('#status').textContent='雲の道をゴールまで';camera.position.set(0,65,105);render(0,0);}
function pause(){cue.show();controls.clear();paused=true;$('#setup').hidden=false;$('#resume').hidden=!started||actors[0]?.finish!==null;$('#go').textContent=started?'最初から走る':'雲の道へ出発';}
function resume(){if(!started||actors[0].finish!==null||document.hidden)return;controls.clear();paused=false;last=performance.now();$('#setup').hidden=true;canvas.focus();}
function settings(){const host=$('#parts');host.replaceChildren();SKY_PARTS.forEach(([title,...names],i)=>{const f=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=title;f.append(legend);names.forEach((name,j)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.setAttribute('aria-pressed',String(parts[i]===j));b.onclick=()=>{parts[i]=j;settings();reset();};f.append(b);});host.append(f);});for(const b of document.querySelectorAll('[data-course]'))b.setAttribute('aria-pressed',String(kind===b.dataset.course));}
for(const b of document.querySelectorAll('[data-course]'))b.onclick=()=>{kind=b.dataset.course;settings();reset();};$('#go').onclick=()=>{reset();seed=crypto.getRandomValues(new Uint32Array(1))[0];started=true;resume();try{localStorage.setItem(KEY,JSON.stringify({course:kind,parts}));}catch{}};$('#resume').onclick=resume;$('#pause').onclick=pause;
const windArrow=add(new T.ConeGeometry(2,7,3),0xffcd6e,0,0,0); // Replaced when the field resets; HUD remains authoritative.
function render(now,dt){actors.forEach((a,i)=>{const m=figures[i];m.position.set(a.x,a.y,a.z);m.rotation.y=a.yaw;const actor=m.userData.actor,ground=skySupport(course,a.x,a.z),shadow=m.userData.shadow;shadow.visible=!!ground;if(ground){shadow.position.set(a.x,ground.y+.12,a.z);shadow.material.opacity=Math.max(.07,.24-(a.y-ground.y)*.004);}for(const f of actor.userData.feet??[])f.rotation.x=a.grounded?Math.sin(now*.018+i)*Math.min(.3,Math.hypot(a.vx,a.vz)*.012):-.1;m.scale.y=a.grounded?1:1+Math.min(.07,Math.abs(a.vy)*.004);});const a=actors[0];const target=new T.Vector3(a.x*.6,a.y+62,a.z+112);camera.position.lerp(target,1-Math.exp(-5*Math.max(dt,.016)));camera.lookAt(a.x*.7,a.y+8,a.z-65);renderer.render(scene,camera);}
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000||0);last=now;if(document.hidden||paused)return;if(countdown>0)countdown=advanceConstructionMissionIntro(countdown,dt*1000);else{acc+=dt;while(acc>=SKY_STEP){time+=SKY_STEP;const pad=controls.vector();skyTick(course,actors[0],{x:pad.x+(controls.has('right')?1:0)-(controls.has('left')?1:0),z:pad.z+(controls.has('back')?1:0)-(controls.has('forward')?1:0),jump:controls.has('jump'),dash:controls.has('dash')},SKY_STEP,time,seed);skyTick(course,actors[1],skyPilot(course,actors[1],time),SKY_STEP,time,seed);skyContact(...actors);acc-=SKY_STEP;}if(actors[0].finish!==null){pause();$('#resume').hidden=true;const win=actors[1].finish===null||actors[0].finish<=actors[1].finish;$('#result').textContent=(win?'ゴール！ バルティアより先に到着！':'ゴール！ 次は風と分かれ道を味方に。')+'\n'+actors[0].finish.toFixed(1)+'秒 ／ 雲から落ちた回数 '+actors[0].falls+'回';showRaceFinish(actors[0].finish);}}
const a=actors[0],wind=skyWind(seed,time,a.z);if(!paused)cue.show(countdown>0?constructionMissionIntroText(countdown):'');$('#status').textContent=countdown>0?'スタート準備中':`旗 ${a.gate}/${course.gates.length} · ${time.toFixed(1)}秒 · 風 ${wind.x>0?'→':'←'} ${Math.abs(wind.x).toFixed(1)} · ${a.grounded?'雲の上':'ジャンプ中'}`;render(now,dt);}
function showRaceFinish(seconds){
 let label='ゴール！';
 try{
  const key=KEY+'-best-'+kind,previous=Number(localStorage.getItem(key));
  if(!(previous>0)||seconds<previous){
   localStorage.setItem(key,String(seconds));
   const record=previous>0?'自己ベスト更新！':'初記録！';
   $('#result').textContent+=' ／ '+record;
   if(previous>0)label=record;
  }else{
   $('#result').textContent+=' ／ 自己ベスト '+previous.toFixed(1)+'秒';
  }
 }catch{}
 cue.show(label,true);
}
function resize(){renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();if(actors.length)render(performance.now(),0);}addEventListener('resize',resize);settings();reset();resize();requestAnimationFrame(frame);
