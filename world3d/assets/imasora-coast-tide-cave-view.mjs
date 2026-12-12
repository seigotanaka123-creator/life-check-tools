import * as T from './three.module.min.js';
import {UNCHARTED_ISLAND as I} from './imasora-coast-geography.mjs?v=120li';
import {createTideCave,CAVE_TOP,onCaveStone} from './imasora-coast-tide-cave.mjs?v=121rg';
import {islandRelief} from './imasora-coast-sea-regions.mjs?v=120mu';
import {coastSurfaceTexture} from './imasora-coast-scenery-detail.mjs?v=120mt';
// The map, cargo label and inspection-path shot use one layout for the catchment.
export const WATER_SOURCE_SITE=Object.freeze({
  // Chart coordinates. The pier bends to seaward before the red light.
  mole:Object.freeze([Object.freeze([49,-244]),Object.freeze([122,-244]),Object.freeze([158,-260])]),
  moleWidth:2.5,
  basin:[111,-227,20,11],
  terrace:[105,-220.5,126,41],
  collector:[111,-219.8,43,4.2],
  channels:[0,1,2,3].map(i=>[93+i*12,-212,4,15]),
});
export const WATER_SOURCE_CHART_PIN=Object.freeze({x:192,y:249,width:84,height:49});

export function paintBreakwater(ctx,{dark=false}={}){
  const {mole,moleWidth}=WATER_SOURCE_SITE;
  ctx.save();
  ctx.lineWidth=moleWidth;ctx.lineJoin='round';ctx.lineCap='round';
  ctx.strokeStyle=dark?'#ebd39f':'#654e36';
  ctx.beginPath();ctx.moveTo(...mole[0]);
  for(const p of mole.slice(1))ctx.lineTo(...p);
  ctx.stroke();
  ctx.fillStyle=dark?'#ffab86':'#b15137';
  ctx.beginPath();ctx.arc(...mole[mole.length-1],2.29,0,2*Math.PI);ctx.fill();
  ctx.restore();
}

export function paintWaterSourceSite(ctx,x,y,width,height,{dark=false}={}){
  const {basin,terrace,collector,channels}=WATER_SOURCE_SITE;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(width/130,height/64);
  ctx.translate(-105,232);
  const draw=([cx,cz,w,d],color)=>{
    ctx.fillStyle=color;ctx.fillRect(cx-w/2,cz-d/2,w,d);
  };
  ctx.fillStyle=dark?'#1b3b46':'#c4d6cc';
  ctx.fillRect(40,-264,130,64);
  draw(terrace,dark?'#526963':'#d2c3a6');
  ctx.fillRect(42,-264,11,24);
  paintBreakwater(ctx,{dark});
  ctx.strokeStyle=dark?'#ebd39f':'#654e36';
  ctx.lineWidth=2.5;
  ctx.strokeRect(basin[0]-basin[2]/2-1.5,basin[1]-basin[3]/2-1.5,basin[2]+3,basin[3]+3);
  draw(basin,dark?'#9be6e3':'#376f7a');
  for(const gutter of [collector,...channels])draw(gutter,dark?'#a4d1c9':'#406c70');
  ctx.restore();
}

export function createRainWaterTagCanvas(doc=globalThis.document){
  const canvas=doc?.createElement('canvas'),ctx=canvas?.getContext('2d');
  if(!ctx)return null;
  canvas.width=540;canvas.height=164;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','水の荷札。地球、海沿いの集水所。一本の防波堤と四つの導水路。');
  const x=25,y=18,width=490,height=128;
  const paper=ctx.createLinearGradient(x,y,x+width,y+height);
  paper.addColorStop(0,'#fff2d1');paper.addColorStop(1,'#d7b37b');
  ctx.fillStyle=paper;
  ctx.beginPath();
  ctx.moveTo(x,y+height/2);ctx.lineTo(x+24,y);
  ctx.lineTo(x+width,y);ctx.lineTo(x+width,y+height);
  ctx.lineTo(x+24,y+height);ctx.closePath();ctx.fill();
  ctx.fillStyle='#54392b';
  ctx.beginPath();ctx.arc(x+21,y+height/2,4,0,Math.PI*2);ctx.fill();
  ctx.font='600 24px system-ui';
  ctx.fillText('地球',x+39,y+43);
  ctx.font='700 34px system-ui';
  ctx.fillText('海沿いの集水所',x+39,y+92);
  paintWaterSourceSite(ctx,415,81,158,82);
  return canvas;
}

const observation = Object.freeze({x:I.x+48, y:16, z:I.landingZ+598});
export const tideCaveObservationStand = Object.freeze({x:observation.x-39,y:observation.y,z:observation.z+7});
// The last line of chapter 3 is one complete Alloy take. These are playback
// seconds from its first sample, not the animation's 1.08x frame clock.
const voiceAt=4.18;
const revealTime=voiceAt+6.32;
const utterances=[
 [0,2.60,'ここ、さっき通ったところだ。'],
 [3.60,5.855,'……この四本は、何だろう。'],
];
const roofSite={x:-8,y:102-observation.y-.08,z:-48,width:26,height:15};
const filmShots=[
 {until:2.04,from:[-29,36,-63],to:[-24,31,-55],aim:[-12,15,-6]},
 {until:3.04,from:[5,25,-41],to:[7,23,-38],aim:[8,8,-6]},
 {until:3.86,from:[-5,52,-28],to:[-6,57,-32],aim:[-8,86,-48]}
];

// Only the shoreline and the four narrow lines catch the reflected light.
// The two marks belong to the board the player can examine afterwards.
function createCeilingChart(){
 const sheet=document.createElement('canvas');
 sheet.width=960;sheet.height=540;
 const g=sheet.getContext('2d');
 g.lineCap='round';
 g.lineJoin='round';
 g.shadowBlur=18;
 g.shadowColor='#53e1ea';
 g.lineWidth=8;
 g.strokeStyle='#a1f6ee';
 g.beginPath();
 g.moveTo(62,151);g.quadraticCurveTo(102,77,148,100);
 g.quadraticCurveTo(210,137,261,55);
 g.bezierCurveTo(303,-5,356,109,441,76);
 g.bezierCurveTo(539,56,589,201,739,75);
 g.quadraticCurveTo(811,19,891,97);
 g.stroke();
 for(const x of [130,530,643]){
  g.lineWidth=5;g.beginPath();g.moveTo(x,50);
  g.quadraticCurveTo(x+18,31,x+37,50);g.quadraticCurveTo(x+56,69,x+75,50);g.stroke();
 }
 // Trace only the grooves. The little chart on the board and the later
 // label keep their own backgrounds. All three use the same coordinates.
 const {basin,collector,channels}=WATER_SOURCE_SITE;
 g.translate(480,331);g.scale(711/130,350/64);g.translate(-105,232);
 function groove([x,z,w,d],colour){
  const dx=w>d?w/2:0,dz=d>w?d/2:0;
  g.strokeStyle=colour;
  g.lineWidth=Math.min(w,d)*.45;
  g.beginPath();g.moveTo(x-dx,z-dz);g.lineTo(x+dx,z+dz);g.stroke();
 }
 g.shadowColor='#fac36f';
 paintBreakwater(g,{dark:true});
 g.strokeStyle='#ffe5ac';
 g.lineWidth=1.125;
 g.strokeRect(basin[0]-basin[2]/2,basin[1]-basin[3]/2,basin[2],basin[3]);
 g.shadowColor='#53e1ea';
 groove(collector,'#a1e7e7');
 for(const channel of channels)groove(channel,'#bafffc');
 return sheet;
}

export function createCaveDiagramCanvas() {
 const canvas=globalThis.document?.createElement('canvas');
 const brush=canvas?.getContext?.('2d');
 if(!brush)return null;
 canvas.width=540;
 canvas.height=330;
 paintSkyDiagram(brush);
 return canvas;
}

// The same cut mark appears on the cave chart and in the Amane archive.
export function paintCaveObservationMark(brush,x,y,halfWidth,depth){
 brush.beginPath();
 brush.moveTo(x,y);brush.lineTo(x,y+depth);
 brush.moveTo(x-halfWidth,y+depth*.42);brush.lineTo(x,y+depth);brush.lineTo(x+halfWidth,y+depth*.42);
 brush.stroke();
}

function paintSkyDiagram(g) {
 const stone=g.createRadialGradient(255,122,25,270,165,328);
 stone.addColorStop(0,'#23414b');
 stone.addColorStop(1,'#0a1924');
 g.fillStyle=stone;
 g.fillRect(0,0,540,330);
 g.lineWidth=2;
 g.strokeStyle='#7b8f80';
 g.strokeRect(12,12,516,306);
 g.strokeRect(19,19,502,292);

 // Earth and the red star are separate charts. The matching etched mark identifies the observation sites.
 g.lineCap='round';
 g.lineJoin='round';
 g.setLineDash([2,10]);
 g.strokeStyle='#ecd389';
 g.lineWidth=4;
 g.beginPath();
 const site=WATER_SOURCE_CHART_PIN;
 g.moveTo(site.x,site.y-20);g.bezierCurveTo(212,206,203,166,247,146);g.stroke();
 g.setLineDash([]);
 g.strokeStyle='#77837c';g.lineWidth=1.8;
 g.strokeRect(365,35,136,248);
 g.setLineDash([2,8]);
 g.strokeStyle='#e1a888';
 g.lineWidth=2;
 g.beginPath();g.moveTo(446,144);g.bezierCurveTo(457,176,437,201,445,249);g.stroke();
 g.setLineDash([]);

 // Trace the same sea-level contour that shapes the island in the world.
 g.fillStyle='#284e54';
 g.strokeStyle='#86c8cb';
 g.lineWidth=2.6;
 g.beginPath();
 for(let index=0;index<72;index++){
  const angle=index*Math.PI/36, dx=Math.cos(angle), dz=Math.sin(angle);
  let land=0, sea=1.8;
  for(let step=0;step<10;step++){
   const radius=(land+sea)*.5;
   if(islandRelief(I,I.x+dx*I.rx*radius,I.z+dz*I.rz*radius)>0)land=radius;
   else sea=radius;
  }
  const x=102+dx*land*56,y=203-dz*land*47;
  if(index===0)g.moveTo(x,y);else g.lineTo(x,y);
 }
 g.closePath();g.fill();g.stroke();

 g.lineWidth=4;
 g.strokeStyle='#a6e6e4';
 for (const y of [196,212,228]) {
  g.beginPath();g.moveTo(58,y);
  for (const x of [58,83,108]) {
   g.quadraticCurveTo(x+6,y-9,x+12,y);
   g.quadraticCurveTo(x+18,y+9,x+25,y);
  }
  g.stroke();
 }
 g.strokeStyle='#f6e4ab';
 g.beginPath();g.moveTo(222,143);g.bezierCurveTo(200,143,202,114,225,114);
 g.bezierCurveTo(222,86,259,83,266,109);g.bezierCurveTo(291,98,307,117,294,136);
 g.quadraticCurveTo(285,146,270,143);g.closePath();g.stroke();
 paintWaterSourceSite(g,site.x,site.y,site.width,site.height,{dark:true});
 // The fork under the cloud is the mark that can recur in the sky chapter.
 paintCaveObservationMark(g,254,149,15,24);

 g.strokeStyle='#ffb191';
 g.beginPath();g.arc(446,87,33,0,2*Math.PI);g.stroke();
 g.beginPath();g.moveTo(417,93);g.bezierCurveTo(437,103,454,74,471,71);g.stroke();
 g.beginPath();g.ellipse(445,256,15,5,0,0,2*Math.PI);g.stroke();
 g.strokeStyle='#e2ceb0';paintCaveObservationMark(g,446,120,13,21);
}

function createObservationView(root,mat,geometries,materials,diagram) {
 const assembly=new T.Group();
 assembly.name='潮の洞窟の観測盤';
 assembly.position.set(observation.x-I.x,observation.y,observation.z-I.landingZ);
 root.add(assembly);
 const mesh=(parent,geometry,material,x,y,z)=>{
  geometries.add(geometry);
  const object=new T.Mesh(geometry,material);
  object.position.set(x,y,z);
  parent.add(object);
  return object;
 };
 const slab=mat(0x41565a),rim=mat(0x9b7b4a,{metalness:.4,roughness:.52});
 const glass=mat(0xa8d4cf,{metalness:.46,roughness:.23,emissive:0x255858,emissiveIntensity:.5});
 mesh(assembly,new T.BoxGeometry(43,7,24),slab,22,3.5,0);
 mesh(assembly,new T.BoxGeometry(43,33,5),rim,22,22,4);
 const texture=new T.CanvasTexture(diagram);
 texture.colorSpace=T.SRGBColorSpace;
 const glyphs=new T.MeshBasicMaterial({map:texture,color:0x53636b,toneMapped:false});
 materials.add(glyphs);
 const face=mesh(assembly,new T.PlaneGeometry(40,29),glyphs,22,22,1.4);
 face.rotation.y=Math.PI;

 mesh(assembly,new T.CylinderGeometry(7,11,5,8),slab,-18,2.5,-19);
 const hinge=new T.Group();
 hinge.name='洞窟の反射板';
 hinge.position.set(-18,5,-19);
 assembly.add(hinge);
 mesh(hinge,new T.CylinderGeometry(2,2,11,10),rim,0,5.5,0);
 const mirror=new T.Group();
 mirror.position.y=15;
 hinge.add(mirror);
 mesh(mirror,new T.CylinderGeometry(9.5,9.5,3,24),rim,0,0,0);
 mesh(mirror,new T.CylinderGeometry(8.1,8.1,3.3,24),glass,0,0,0);
 const ray=new T.MeshBasicMaterial({color:0xa1ffe5,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
 materials.add(ray);
 const beam=mesh(assembly,new T.CylinderGeometry(8,.78,1,24,1,true),ray,0,0,0);
 const poolGeometry=new T.CircleGeometry(1,32);
 poolGeometry.rotateX(-Math.PI/2);
 const points=poolGeometry.attributes.position;
 for(let index=1;index<points.count;index++){
  const x=points.getX(index),z=points.getZ(index),angle=Math.atan2(z,x);
  const edge=1+.07*Math.sin(3*angle)+.1*Math.sin(5*angle+.6);
  points.setXYZ(index,x*edge,0,z*edge);
 }
 const pool=mesh(assembly,poolGeometry,new T.MeshStandardMaterial({
  color:0x173d49,metalness:.15,roughness:.29
 }),10,7.045,-6);
 pool.material.name='石にたまった水';
 materials.add(pool.material);
 pool.scale.set(7.4,1,3.9);
 const shimmerInk=new T.MeshBasicMaterial({color:0xb2e8db,transparent:true,opacity:0,depthWrite:false,toneMapped:false});
 materials.add(shimmerInk);
 const shimmer=mesh(assembly,poolGeometry,shimmerInk,pool.position.x,7.065,pool.position.z);
 shimmer.name='水たまりに映る光';
 shimmer.visible=false;

 const beamOrigin=new T.Vector3(-18,20,-19),beamEnd=new T.Vector3(roofSite.x,roofSite.y,roofSite.z);
 const beamAxis=beamEnd.clone().sub(beamOrigin);
 // Aim the reflector between the incident ray from the pool and the real
 // underside of the last roof. The normal bisects the two directions.
 const normal=pool.position.clone().sub(beamOrigin).normalize().add(beamAxis.clone().normalize()).normalize();
 const flat=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(0,0,1));
 const raised=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),normal);
 const chartTexture=new T.CanvasTexture(createCeilingChart());
 chartTexture.colorSpace=T.SRGBColorSpace;
 const ink=new T.MeshBasicMaterial({map:chartTexture,transparent:true,depthWrite:false,toneMapped:false});
 materials.add(ink);
 const chart=mesh(assembly,new T.PlaneGeometry(roofSite.width,roofSite.height),ink,roofSite.x,roofSite.y,roofSite.z);
 chart.name='反射光に浮かぶ海岸線';
 chart.rotation.x=Math.PI/2;
 beam.position.copy(beamOrigin).lerp(beamEnd,.5);
 beam.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),beamAxis.clone().normalize());
 beam.scale.y=beamAxis.length();
 const faint=new T.Color(0x53636b),bright=new T.Color(0xffffff);
 function setReveal(progress,seconds=0) {
  // The folded rim must clear the top of the plinth, even before it rises.
  hinge.rotation.x=T.MathUtils.lerp(-1.24,0,T.MathUtils.smoothstep(progress,0,.52));
  mirror.quaternion.copy(flat).slerp(raised,T.MathUtils.smoothstep(progress,.29,.64));
  const light=T.MathUtils.smoothstep(progress,.43,1);
  const reflectedLight=T.MathUtils.smoothstep(seconds,2.43,3.83);
  chart.visible=reflectedLight>0;
  ink.opacity=reflectedLight;
  beam.visible=chart.visible&&seconds<3.86;
  ray.opacity=reflectedLight*.13;
  glyphs.color.copy(faint).lerp(bright,light);
  glass.emissiveIntensity=.5+light*1.7;
  const reflected=T.MathUtils.smoothstep(seconds,1.92,2.50);
  shimmer.visible=seconds>1.92&&seconds<3.12;
  if(shimmer.visible){
   shimmer.position.x=pool.position.x+T.MathUtils.lerp(-4.1,4.1,reflected);
   shimmer.scale.set(1.8-reflected*.85,1,.22+.34*reflected);
   shimmerInk.opacity=.78*Math.sin(Math.PI*T.MathUtils.clamp((seconds-1.92)/1.2,0,1));
  }
 }
 setReveal(0);
 return {assembly,diagram,setReveal,get showingCeiling(){return chart.visible;},
  dispose(){texture.dispose();chartTexture.dispose();}};
}

export function createTideCaveObservation({host,view,context,clearInput,onRead,known,nextHint=()=>'',speech}) {
 const action=document.createElement('button');
 action.type='button';
 action.className='coast-observation-action';
 action.hidden=true;
 const dialog=document.createElement('dialog');
 dialog.className='coast-observation-dialog';
 dialog.setAttribute('aria-labelledby','coast-observation-title');
 dialog.innerHTML=`
  <h2 id="coast-observation-title">潮の洞窟の観測盤</h2>
  <p data-observation-lead role="status"></p>
  <div data-observation-reading hidden>
   <div data-observation-image></div>
   <div class="coast-observation-marks" aria-label="図のしるし">
    <button type="button" data-mark="cloud" aria-pressed="false">雲のしるし</button>
    <button type="button" data-mark="mars" aria-pressed="false">赤い星のしるし</button>
   </div>
   <p data-observation-clue aria-live="polite" aria-atomic="true">光ったしるしを調べよう。</p>
   <p data-observation-found role="status" hidden>海岸の図にも、赤い星を描いた小さな図にも、同じ三本の刻みがある。</p>
   <p data-observation-next hidden></p>
  </div>
  <footer>
   <button type="button" data-observation-read hidden>空の図を読む</button>
   <button type="button" data-observation-close>探索に戻る</button>
  </footer>`;
 const lead=dialog.querySelector('[data-observation-lead]');
 const filmCaption=document.createElement('p');
 filmCaption.className='coast-observation-film-caption';
 filmCaption.hidden=true;
 filmCaption.setAttribute('aria-live','polite');
 dialog.append(filmCaption);
 const reading=dialog.querySelector('[data-observation-reading]');
 const read=dialog.querySelector('[data-observation-read]');
 const close=dialog.querySelector('[data-observation-close]');
 const marks=Array.from(dialog.querySelectorAll('[data-mark]'));
 const clue=dialog.querySelector('[data-observation-clue]');
 const found=dialog.querySelector('[data-observation-found]');
 const next=dialog.querySelector('[data-observation-next]');
 const examined=new Set();
 let reviewingArchive=false,still=false;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let elapsed=0,apparatus=null,cameraHome=null,restoredView=null,restoredKnown=false;
 let voice=null,voiceEpoch=0,voiceAttempted=false;
 function showCaption(text=''){
  if(filmCaption.textContent!==text)filmCaption.textContent=text;
  const hidden=text.length===0;
  if(filmCaption.hidden!==hidden)filmCaption.hidden=hidden;
 }
 function stopVoice(){
  if(voice)speech.stop(voice);
  voice=null;
 }
 function onVisibilityChange(){
  if(document.hidden){
   stopVoice();
   voiceAttempted=false;
  }else if(dialog.open&&elapsed<revealTime)speech?.unlock();
 }
 function nextTime(delta){
  if(document.hidden)return elapsed;
  if(!voiceAttempted&&elapsed+delta<voiceAt)return elapsed+delta;
  if(!voiceAttempted){
   voiceAttempted=true;
   const offset=Math.max(0,elapsed-voiceAt);
   voice=speech?.play(offset);
   if(voice)voiceEpoch=voice.source.context.currentTime-offset;
  }
  if(!voice)return elapsed+delta;
  const audio=voice.source.context;
  if(audio.state!=='running'){
   stopVoice();
   return elapsed+delta;
  }
  const stamp=audio.getOutputTimestamp?.();
  const age=(performance.now()-(stamp?.performanceTime||0))/1000;
  const out=stamp?.performanceTime>0&&age>=-.05&&age<.25
   ?Math.min(audio.currentTime,stamp.contextTime+age)
   :audio.currentTime-(audio.outputLatency||0)-(audio.baseLatency||0);
  return Math.max(elapsed,voiceAt+out-voiceEpoch);
 }
 const available=()=>{
  const c=context();
  return c.map==='coast'&&!c.blocked&&!c.airborne&&c.z>=I.landingZ+550&&
   Math.abs(c.y-observation.y)<12&&Math.hypot(c.x-observation.x,c.z-observation.z)<63&&
   view()?.assembly.parent?.visible&&!document.querySelector('dialog[open]');
 };
 function finishReveal() {
  stopVoice();
  document.removeEventListener('visibilitychange',onVisibilityChange);
  apparatus.setReveal(1);
  dialog.classList.remove('is-revealing','is-still');
  showCaption();
  lead.textContent='光を受けて、すり減った線が浮かび上がった。';
  read.hidden=false;
 }
 function show(replay=false){
  if(dialog.open||(replay?!view():!available()))return false;
  apparatus=view();
  reviewingArchive=replay;
  still=reduced.matches;
  // No moving camera for reduced motion. Keep the line on a still of the
  // ceiling while leaving the original immediate access to the marks.
  elapsed=!replay&&known()?revealTime:still?voiceAt-.30:0;
  examined.clear();
  for(const mark of marks)mark.setAttribute('aria-pressed','false');
  found.hidden=true;
  next.hidden=true;
  clue.textContent='光ったしるしを調べよう。';
  lead.textContent='反射板が起き、光が石の上を走る。';
  lead.hidden=false;
  read.hidden=!still;
  reading.hidden=true;
  dialog.classList.remove('is-reading');
  dialog.classList.toggle('is-revealing',elapsed<revealTime);
  dialog.classList.toggle('is-still',still&&elapsed<revealTime);
  clearInput();
  dialog.showModal();
  action.hidden=true;
  if(elapsed===revealTime)finishReveal();
  else {
   apparatus.setReveal(still?1:0,elapsed);
   voiceAttempted=false;
   speech?.prepare();
   speech?.unlock();
   document.addEventListener('visibilitychange',onVisibilityChange);
  }
  close.focus();
  return true;
 }
 action.addEventListener('click',()=>show());
 read.addEventListener('click',()=>{
  if(elapsed<revealTime){elapsed=revealTime;finishReveal();}
  const image=dialog.querySelector('[data-observation-image]');
  const copy=apparatus.diagram.cloneNode();
  copy.getContext('2d').drawImage(apparatus.diagram,0,0);
  copy.setAttribute('role','img');
  copy.setAttribute('aria-label','左は島の海岸と雲の図。右の小さな枠に赤い星の図。雲と星の下には同じ三本の刻みがある。');
  image.replaceChildren(copy);
  read.hidden=true;
  reading.hidden=false;
  lead.hidden=true;
  dialog.classList.add('is-reading');
  marks[0].focus();
 });
 for(const mark of marks)mark.addEventListener('click',()=>{
  const id=mark.dataset.mark;
  mark.setAttribute('aria-pressed','true');
  clue.textContent=id==='cloud'
   ? '海から伸びた線が、雲のしるしにつながっている。雲の下には三つに分かれた刻みがある。'
   : '右の枠には、赤い星が一つ。星のすぐ下に、三本の刻みが集まっている。';
  examined.add(id);
  if(examined.size===marks.length&&found.hidden) {
   found.hidden=false;
   next.textContent=reviewingArchive?'':nextHint();
   next.hidden=!next.textContent;
   if(!reviewingArchive&&!known())onRead();
  }
 });
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{
  clearInput();
  if(cameraHome) {
   cameraHome.camera.position.copy(cameraHome.position);
   cameraHome.camera.quaternion.copy(cameraHome.rotation);
   cameraHome=null;
  }
  dialog.classList.remove('is-revealing','is-still');
  stopVoice();
  document.removeEventListener('visibilitychange',onVisibilityChange);
  showCaption();
  apparatus?.setReveal(known()?1:0);
  apparatus=null;
  action.hidden=!available();
  if(!action.hidden)action.focus({preventScroll:true});
 });
 host.append(action,dialog);
 return {
  showReplay:()=>show(true),
  get open(){return dialog.open;},
  get revealing(){return dialog.open&&elapsed<revealTime;},
  update(delta) {
   if(!dialog.open){
    const current=view(),recorded=known();
    if(current&&(current!==restoredView||recorded!==restoredKnown)){
     current.setReveal(recorded?1:0);
     if(!recorded)speech?.prepare();
    }
    restoredView=current;
    restoredKnown=recorded;
    action.hidden=!available();
    if(!action.hidden){
     const label=recorded?'空の図をもう一度読む':'反射板を起こす';
     if(action.textContent!==label)action.textContent=label;
    }
    return;
   }
   if(context().map!=='coast'||apparatus!==view()){dialog.close();return;}
   if(elapsed<revealTime){
    elapsed=Math.min(revealTime,nextTime(delta));
    apparatus.setReveal(Math.min(1,elapsed/2.95),elapsed);
    const t=elapsed-voiceAt;
    showCaption(utterances.find(([a,b])=>t>=a&&t<b)?.[2]);
    if(elapsed===revealTime)finishReveal();
   }
  },
  cameraFrame(camera) {
   if(!dialog.open)return false;
   cameraHome??={camera,position:camera.position.clone(),rotation:camera.quaternion.clone()};
   if(elapsed<revealTime){
    if(elapsed>=filmShots.at(-1).until){
     // The closing view settles on the four lines during the breath, before
     // Seharune wonders aloud. Keep them all in frame on a portrait screen.
     const focus=still?0:T.MathUtils.smoothstep(elapsed-voiceAt,2.36,3.75);
     const x=observation.x+roofSite.x,y=observation.y+roofSite.y,z=observation.z+roofSite.z-4.5*focus;
     const span=Math.max(roofSite.height*(still?1.75:1.53),roofSite.width*1.14/camera.aspect);
     // Backing down any further on a very tall display would cross the floor.
     const distance=Math.min(72,span/(2*Math.tan(camera.fov*Math.PI/360)))*(1-.48*focus);
     camera.position.set(x,y-distance,z+distance*.16);
     camera.lookAt(x,y,z);
     return true;
    }
    let start=0;
    const shot=filmShots.find(candidate=>{
     if(elapsed<candidate.until)return true;
     start=candidate.until;
     return false;
    });
    const drift=T.MathUtils.smoothstep(elapsed,start,shot.until);
    const [x,y,z]=shot.from.map((value,index)=>T.MathUtils.lerp(value,shot.to[index],drift));
    const [aimX,aimY,aimZ]=shot.aim;
    const portrait=camera.aspect<1;
    camera.position.set(observation.x+x,observation.y+y,observation.z+z-(portrait&&elapsed<3.04?17:0));
    camera.lookAt(observation.x+aimX,observation.y+aimY,observation.z+aimZ);
    return true;
   }
   // Center the chart above the controls, also on narrow portrait screens.
   const depth=Math.max(72,55/(2*Math.tan(camera.fov*Math.PI/360)*camera.aspect));
   camera.position.set(observation.x+22,observation.y+35,observation.z-depth);
   camera.lookAt(observation.x+22,observation.y+12,observation.z);
   return true;
  }
 };
}

export function createTideCaveView({surface=()=>{},collider=()=>{},ceiling=()=>{}}={}){
 const root=new T.Group();root.name='潮の洞窟';root.position.set(I.x,0,I.landingZ);const model=createTideCave(),geometries=new Set(),materials=new Set(),texture=coastSurfaceTexture('foliage');
 const mat=(color,extra={})=>{const m=new T.MeshStandardMaterial({color,map:texture,bumpMap:texture,bumpScale:.8,roughness:.94,...extra});materials.add(m);return m;},stone=mat(0x8b9fa4),pumice=mat(0xc8cbc0),crystal=mat(0x8ee6de,{emissive:0x67cfc8,emissiveIntensity:.5}),gold=mat(0xf5cd89,{emissive:0xe9a84d,emissiveIntensity:.32});
 const add=(g,m,x,y,z)=>{geometries.add(g);const o=new T.Mesh(g,m);o.position.set(x,y,z);o.receiveShadow=true;root.add(o);return o;};
 // Broad side galleries stay dry; the center is a real tidal channel. The roof
 // has openings, so the current camera can see the jumping route from above.
 const rockGeo=new T.SphereGeometry(1,12,8);const pos=rockGeo.attributes.position;for(let n=0;n<pos.count;n++){const x=pos.getX(n),y=pos.getY(n),z=pos.getZ(n),r=1+.09*Math.sin(x*11+y*7)*Math.cos(z*13);pos.setXYZ(n,x*r,y*r,z*r);}rockGeo.computeVertexNormals();
 for(let n=0;n<7;n++)for(const sign of[-1,1]){const z=184+n*58+sign*Math.sin(n*2.1)*10,x=sign*(136+Math.cos(n*3.1+sign)*5),h=56+(n%3)*8,o=add(rockGeo,stone,x,h,z);o.scale.set(36,h+4,42);collider(I.x+x,I.landingZ+z,[60,70],0,'tide-cave-wall-'+n+'-'+sign,0,{minY:5,maxY:h*2,obstacleHeight:h*2});}
 const roofs=[],outline=[[-137,-18],[-112,-40],[101,-34],[137,-14],[129,23],[88,38],[-105,31],[-137,17]],shape=new T.Shape();outline.forEach(([x,z],n)=>n?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();const roofGeo=new T.ExtrudeGeometry(shape,{depth:56,bevelEnabled:false,steps:1});roofGeo.rotateX(-Math.PI/2);for(const [n,z]of[208,380,550].entries()){const roof=add(roofGeo,stone,0,102,z);roof.name='洞窟の天井 '+n;roofs.push(roof);const polygon=outline.map(([x,dz])=>({x:I.x+x,z:I.landingZ+z+dz}));ceiling(I.x,I.landingZ+z,[274,80],0,102,'tide-cave-roof-'+n,{polygon});for(const [dx,w,d]of[[0,206,60],[-121,30,30],[121,30,28]])collider(I.x+dx,I.landingZ+z,[w,d],0,'tide-cave-roof-'+n+'-'+dx,0,{minY:102,maxY:158,obstacleHeight:158});surface({id:'tide-cave-roof-'+n,x:I.x,z:I.landingZ+z,halfX:137,halfZ:40,height:158,supportFromAbove:102,polygon});}
 function cutaway(actor,thirdPerson){
  const inside=thirdPerson&&root.visible&&actor&&Math.abs(actor.x-I.x)<110&&actor.z>I.landingZ+125&&actor.z<I.landingZ+700&&actor.y<102;
  // The open section includes the route ahead, not only a pinhole to the actor.
  // No ray casts, transparent overdraw, camera shift or physical roof removal.
  for(const roof of roofs)roof.visible=!inside;
  if(skyDiagram?.showingCeiling)roofs[roofs.length-1].visible=true;
 }
 // Beveled, flat-topped stones: the walkable octagon is the actual mesh top.
 const vertices=[],indices=[];for(const y of[0,-30])for(const [x,z]of CAVE_TOP)vertices.push(x,y,z);vertices.push(0,0,0,0,-30,0);for(let n=0;n<8;n++){const j=(n+1)%8;indices.push(16,j,n,17,n+8,j+8,n,j,j+8,n,j+8,n+8);}const floatingGeo=new T.BufferGeometry();floatingGeo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));floatingGeo.setIndex(indices);floatingGeo.setAttribute('uv',new T.Float32BufferAttribute(vertices.flatMap((v,n)=>n%3===0?[v/48+.5,vertices[n+2]/46+.5]:[]),2));floatingGeo.computeVertexNormals();
 const floats=model.stones.map(s=>{const mesh=add(floatingGeo,pumice,s.x-I.x,s.y,s.z-I.landingZ),floor={id:s.id,buildingId:'tide-cave',x:s.x,z:s.z,halfX:24,halfZ:23,height:s.y,polygon:CAVE_TOP.map(([x,z])=>({x:s.x+x,z:s.z+z}))};surface(floor);return{mesh,floor,s};});
 // A thin mineral seam is part of each stone, rather than a floating HUD pin.
 // Six instances share one draw call and follow the actual supporting surface.
 const seamVertices=[],seamIndices=[];for(const [x,z]of CAVE_TOP){seamVertices.push(x*.76,.12,z*.76,x*.86,.12,z*.86);}for(let n=0;n<8;n++){const a=n*2,b=((n+1)%8)*2;seamIndices.push(a,b,a+1,a+1,b,b+1);}
 const seamGeo=new T.BufferGeometry();seamGeo.setAttribute('position',new T.Float32BufferAttribute(seamVertices,3));seamGeo.setIndex(seamIndices);seamGeo.computeVertexNormals();geometries.add(seamGeo);
 const seamMat=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false});materials.add(seamMat);const seams=new T.InstancedMesh(seamGeo,seamMat,floats.length);seams.name='浮き石の鉱脈';seams.instanceMatrix.setUsage(T.DynamicDrawUsage);seams.frustumCulled=false;root.add(seams);
 const seamMatrix=new T.Matrix4(),seamColor=new T.Color();let cue={visited:0,running:false,armed:false,complete:false},lastCue='',cueTime=-Infinity;
 const crossing=value=>{const visited=Math.max(0,Math.min(floats.length,Math.trunc(value?.visited)||0));cue={visited,running:!!value?.running,armed:!!value?.armed,complete:!!value?.complete};};
 function updateSeams(time){
  const key=[cue.visited,cue.running,cue.armed,cue.complete].join(':');
  for(let n=0;n<floats.length;n++){const s=floats[n].s;seamMatrix.makeTranslation(s.x-I.x,s.y,s.z-I.landingZ);seams.setMatrixAt(n,seamMatrix);}seams.instanceMatrix.needsUpdate=true;
  // Colour updates are bounded to 10 Hz; only the next stone breathes gently.
  if(key===lastCue&&time>=cueTime&&time-cueTime<.1)return;lastCue=key;cueTime=time;
  for(let n=0;n<floats.length;n++){
   const reached=cue.complete||cue.running&&n<cue.visited,next=!cue.complete&&(cue.running?n===cue.visited:cue.armed&&n===0);
   seamColor.setHex(reached?0xffd48c:0x82d8ce).multiplyScalar(reached?.96:next?.7+.15*Math.sin(time*2.4):.24);seams.setColorAt(n,seamColor);
  }seams.instanceColor.needsUpdate=true;
  crystal.emissiveIntensity=cue.complete?.95:cue.running&&cue.visited===floats.length?.7:.5;gold.emissiveIntensity=cue.complete?.7:.32;
 }
 const crystalGeo=new T.CylinderGeometry(0,5,25,5);for(let n=0;n<18;n++){const a=n*2.399,r=22+n%4*6,x=Math.cos(a)*r,z=612+Math.sin(a)*r;const o=add(crystalGeo,n%3===0?gold:crystal,x,26+n%3*4,z);o.rotation.z=Math.sin(a)*.35;o.scale.setScalar(.7+(n%5)*.14);}
 // Keep the observation stop on the aisle side of the real supports.
 collider(observation.x+22,observation.z,[43,24],0,'tide-cave-observation-base',0,
  {minY:observation.y,maxY:observation.y+7,obstacleHeight:observation.y+7});
 collider(observation.x+22,observation.z+4,[43,5],0,'tide-cave-observation-rim',0,
  {minY:observation.y+5.5,maxY:observation.y+38.5,obstacleHeight:observation.y+38.5});
 collider(observation.x-18,observation.z-19,[20,20],0,'tide-cave-reflector-foot',0,
  {minY:observation.y,maxY:observation.y+5,obstacleHeight:observation.y+5});
 const title=new T.Group();title.position.set(0,30,132);title.userData.nearbyName={id:'coast:tide-cave',name:'潮の洞窟',hx:90,hz:55,height:38};root.add(title);
 let disposed=false,skyDiagram=null,diagramPrepared=false;
 root.visible=false;
 return {
  root,model,crossing,cutaway,
  get skyDiagram(){return skyDiagram;},
  surfaceAt:(x,z)=>model.surfaceAt(x,z),
  update(time,actor) {
   if(disposed)return 0;
   const standing=actor&&actor.grounded!==false?model.stones.find(s=>onCaveStone(s,actor.x,actor.z)&&Math.abs(actor.groundY-s.y)<3):null;
   const before=standing?.y;
   model.update(time,actor?[actor]:[]);
   root.visible=!!actor&&Math.hypot(actor.x-I.x,actor.z-(I.landingZ+340))<2600;
   for(const f of floats){f.mesh.position.y=f.s.y;f.floor.height=f.s.y;}
   if(root.visible) {
    updateSeams(time);
    // Only prepare the diagram once the far bank enters the player's view.
    if(!diagramPrepared&&Math.hypot(actor.x-observation.x,actor.z-observation.z)<210) {
     diagramPrepared=true;
     const diagram=createCaveDiagramCanvas();
     if(diagram)skyDiagram=createObservationView(root,mat,geometries,materials,diagram);
    }
   }
   return standing?standing.y-before:0;
  },
  dispose() {
   if(disposed)return;
   disposed=true;
   skyDiagram?.dispose();
   seams.dispose();
   geometries.forEach(g=>g.dispose());
   materials.forEach(m=>m.dispose());
   texture.dispose();
   root.removeFromParent();
  }
 };
}
