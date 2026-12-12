// The floors, furniture and cabinets are built in metres. Screen graphics are
// applied only to the small displays they belong to.
function roomBuilder(T) {
  const root=new T.Group(), surfaces=new Map(), geometry=new Map();
  const skin=(color,glow=false)=>{
    const key=color+':'+glow;
    if(!surfaces.has(key))surfaces.set(key, new T.MeshStandardMaterial({
      color,roughness:glow?.37:.72,metalness:glow?.08:.04,
      emissive:glow?color:0,emissiveIntensity:glow?.66:0}));
    return surfaces.get(key);
  };
  function shape(kind,create) {
    if(!geometry.has(kind))geometry.set(kind,create());
    return geometry.get(kind);
  }
  function mesh(g,c,x,y,z,parent=root) {
    const obj=new T.Mesh(g,typeof c==='string'?skin(c):c);
    obj.position.set(x,y,z);parent.add(obj);return obj;
  }
  function box(c,w,h,d,x,y,z,p=root,r=0) {
    if(!r){const o=mesh(shape('unit',()=>new T.BoxGeometry()),c,x,y,z,p);o.scale.set(w,h,d);return o;}
    const key=[w,h,d,r].join('/');
    return mesh(shape(key,()=>{
      const geo=new T.BoxGeometry(w,h,d,5,5,5), pos=geo.attributes.position,norm=geo.attributes.normal;
      const v=new T.Vector3(),q=new T.Vector3(),n=new T.Vector3();
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i);
        q.set(...[w,h,d].map((l,j)=>T.MathUtils.clamp(v.getComponent(j),-l/2+r,l/2-r)));
        n.subVectors(v,q).normalize();q.addScaledVector(n,r);
        pos.setXYZ(i,q.x,q.y,q.z);norm.setXYZ(i,n.x,n.y,n.z);
      }
      return geo;
    }),c,x,y,z,p);
  }
  function ball(c,x,y,z,rx,ry,rz,p=root) {
    const o=mesh(shape('ball',()=>new T.SphereGeometry(1,18,12)),c,x,y,z,p);
    o.scale.set(rx,ry,rz);return o;
  }
  function cylinder(c,x,y,z,rad,h,p=root,radTop=rad){
    return mesh(shape(['c',rad,h,radTop].join(),()=>new T.CylinderGeometry(radTop,rad,h,24)),c,x,y,z,p);
  }
  function rod(c,a,b,r,p=root){
    const start=new T.Vector3(...a),end=new T.Vector3(...b),v=end.clone().sub(start);
    const o=cylinder(c,0,0,0,r,v.length(),p);o.position.copy(start).lerp(end,.5);
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return o;
  }
  function ring(c,x,y,z,r,tube,p=root){
    return mesh(shape(['ring',r,tube].join(),()=>new T.TorusGeometry(r,tube,7,36)),c,x,y,z,p);
  }
  function group(x,y,z,angle=0){const p=new T.Group();p.position.set(x,y,z);p.rotation.y=angle;root.add(p);return p;}
  function panel(p,x,y,z,w,h,paint){
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=Math.round(512*h/w);
    const ctx=canvas.getContext('2d');paint(ctx,canvas.width,canvas.height);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    return mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true}),x,y,z,p);
  }
  // Batch fixed furniture by finish; moving actors and the three dimensional
  // contact surfaces retain their own local coordinates.
  function bake(){
    root.updateMatrixWorld(true);
    const sets=new Map();
    root.traverse(o=>{if(o.isMesh){if(!sets.has(o.material))sets.set(o.material,[]);sets.get(o.material).push(o);}});
    const batches=new T.Group();
    for(const [mat,objects] of sets){
      const positions=[],normals=[],uvs=[],indices=[],v=new T.Vector3(),n=new T.Matrix3();
      for(const o of objects){
        const g=o.geometry, pp=g.attributes.position,nn=g.attributes.normal,uv=g.attributes.uv;
        const offset=positions.length/3;n.getNormalMatrix(o.matrixWorld);
        for(let i=0;i<pp.count;i++){
          v.fromBufferAttribute(pp,i).applyMatrix4(o.matrixWorld);positions.push(v.x,v.y,v.z);
          v.fromBufferAttribute(nn,i).applyNormalMatrix(n);normals.push(v.x,v.y,v.z);
          uvs.push(uv.getX(i),uv.getY(i));
        }
        for(let i=0;i<(g.index?.count??pp.count);i++)indices.push(offset+(g.index?g.index.getX(i):i));
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));g.setIndex(indices);
      batches.add(new T.Mesh(g,mat));
    }
    for(const g of new Set([...sets.values()].flat().map(o=>o.geometry)))g.dispose();
    root.clear();return batches;
  }
  return {root,skin,box,ball,cylinder,rod,ring,group,panel,bake};
}
const seatX=[-2.42,-.9,.9,2.42];
const seatTop=.94;
const seatZ=index=>index===0||index===3?-.23:-.56;

function karaokeRoom(B,period){
  const {root,skin,box,ball,cylinder,rod,ring,panel,group}=B;
  const walnut='#69432f',wood='#a57953',ink='#252d36',brass='#bc914f',cloth='#28605e';
  const lamps=skin('#ffc67c',true),aqua=skin('#6ddfcb',true);
  const night=period==='night', evening=period==='evening';
  box('#483a34',9,.13,8,0,-.08,.5);
  for(let i=0;i<27;i++)box(i%4===0?'#8b6550':'#916e55',.318,.035,7.9,(i-13)*.329,.003,.53);
  box(walnut,8.9,4.5,.19,0,2.22,-2.55);
  for(const side of [-1,1]){
    box(walnut,.15,4.5,7.2,4.35*side,2.22,.99);
    for(let i=0;i<22;i++)box(i%3===0?wood:'#8a6044',.07,3.95,.16,4.24*side,2.13,-2.34+i*.30);
    box(cloth,1.04,3.42,.17,3.5*side,2.13,-2.37,root);
    rod(aqua,[3.45*side,.65,-2.24],[3.45*side,3.64,-2.24],.029);
    rod(aqua,[3.45*side,2.35,-2.24],[3.84*side,2.76,-2.24],.026);
    box('#322d30',.7,.74,.55,3.7*side,3.67,-2.04,root,.075);
    for(const [y,r] of [[3.52,.19],[3.87,.09]]){
      ring('#776e5e',3.7*side,y,-1.75,r,.023);
      ball('#242a2e',3.7*side,y,-1.76,r*.88,r*.88,.054);
    }
  }
  box('#d3a376',5.62,3.42,.14,0,2.14,-2.36);
  // A framed, back-lit record sits on the acoustic wall.
  const art=group(0,2.64,-2.23);
  box(brass,3.42,1.23,.07,0,0,0,art,.035);
  box('#1c4248',3.35,1.16,.085,0,0,.018,art,.035);
  panel(art,0,0,.069,3.25,1.04,(c,w,h)=>{
    const bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#142f39');bg.addColorStop(1,'#347372');c.fillStyle=bg;c.fillRect(0,0,w,h);
    c.strokeStyle='#d6bc81';c.lineWidth=2;
    for(let j=0;j<3;j++)for(let i=0;i<6;i++){c.beginPath();c.arc(w*.22,h*.5,h*(.19+i*.052),j*2.095+.13,(j+1)*2.095-.13);c.stroke();}
    c.fillStyle='#ffcc78';c.beginPath();c.arc(w*.22,h*.5,h*.135,0,Math.PI*2);c.fill();
    c.font='bold 24px sans-serif';c.fillStyle='#fff2c8';c.textAlign='center';c.fillText('音 楽 プ ラ ザ',w*.66,h*.56);
    c.fillRect(w*.44,h*.70,w*.42,2);
  });
  box('#3d3732',8.75,.16,7.25,0,4.39,.96);
  box(lamps,8.05,.065,.075,0,4.18,-2.12);
  for(const side of [-1,1])box(lamps,.07,.065,6.3,4.03*side,4.18,.93);
  // Glazed side window and handle, with a street beyond the glass.
  box('#354149',.10,2.20,2.30,-4.16,2.50,.05);
  const glass=night?'#34516f':evening?'#d99978':'#aed9e3';
  box(glass,.045,2.02,2.13,-4.095,2.50,.05);
  for(const z of [-.96,.05,1.06])box('#627273',.07,2.16,.055,-4.05,2.50,z);
  box('#b89568',.27,.10,2.48,-4.07,1.38,.05);
  // Seats share these heights with the hip placement. The ends turn forward.
  for(const [i,x] of seatX.entries()){
    const z=seatZ(i),w=i===0||i===3?1.54:1.77;
    box('#533b38',w,.48,1.47,x,.31,z-.06,root,.11);
    box('#a14c48',w,.26,1.48,x,.57,z-.045,root,.10);
    box('#c96a5f',w,seatTop-.61,1.45,x,(seatTop+.61)/2,z,root,.13);
    box('#c3655c',w,1.00,.36,x,1.20,z-.73,root,.14).rotation.x=-.10;
    box('#d88a71',w-.20,.026,.024,x,1.56,z-.51);
  }
  for(const x of [-3.24,3.24])box('#ab5c52',.25,.74,1.58,x,.91,-.25,root,.11);
  for(const [i,x] of seatX.entries()){
    const z=seatZ(i);
    for(const side of [-1,1])rod('#d28678',[x+side*.55,.99,z-.52],[x+side*.55,1.57,z-.49],.013);
    rod('#a75752',[x-.62,.84,z+.716],[x+.62,.84,z+.716],.011);
  }
  // The table is lower than the cushions, leaving the sight line to the singers clear.
  box('#333639',3.30,.12,1.03,0,.57,1.36,root,.05);
  box(walnut,3.36,.11,1.09,0,.655,1.36,root,.05);
  for(const x of [-1.2,1.2]){cylinder('#514746',x,.28,1.36,.075,.54);cylinder(ink,x,.056,1.36,.27,.07);}
  for(const [x,z] of [[-.53,1.30],[.52,1.43]]){
    rod(ink,[x-.19,.733,z+.065],[x+.10,.77,z-.045],.049);
    ball('#818383',x+.15,.78,z-.06,.086,.074,.074);
  }
  const tablet=box('#243139',.46,.32,.06,-1.15,.86,1.30,root,.025);tablet.rotation.x=-.47;
  box(aqua,.35,.17,.025,-1.15,.88,1.34).rotation.x=-.47;
  for(const x of [.99,1.22]){cylinder('#c98237',x,.83,1.38,.088,.24,root,.095);rod('#f0b568',[x,.92,1.38],[x+.045,1.1,1.35],.011);}
}

function arcadeRoom(B){
  const {root,skin,box,ball,cylinder,rod,ring,group,panel}=B;
  const metal='#53606e',dark='#1d2935',shell='#dbd4bf',gold='#c18a40';
  const ice=skin('#72e6f0',true), amber=skin('#ffbf58',true), rose=skin('#ff9abd',true);
  box('#26313c',10.6,.18,14.8,0,-.105,0);
  for(let j=0;j<14;j++)for(let i=0;i<10;i++){
    box((i+j)%2?'#59636b':'#5d676d',1.036,.024,1.035,(i-4.5)*1.05,.003,(j-6.5)*1.05);
  }
  for(const side of [-1,1]){
    box(dark,.17,3.15,14.2,side*5.25,1.56,0);
    box(metal,.21,.22,14.2,side*5.17,.24,0);
    box(ice,.065,.057,13.8,side*5.12,2.65,0);
    for(let i=0;i<8;i++)box(metal,.27,3.15,.13,side*5.08,1.55,-6.9+i*1.94);
    for(let j=0;j<5;j++)box(gold,.045,.03,1.56,side*1.48,.037,j*1.42-.15);
    for(const z of [-5.65,3.48]){
      const booth=group(4.40*side,0,z,-side*1.14);
      box('#344150',1.06,.86,.93,0,.45,0,booth,.07);
      box('#293340',1.06,1.07,.33,0,1.36,-.22,booth,.06);
      box(metal,1.10,.18,.46,0,1.98,-.22,booth,.04);
      box('#1d3946',.83,.66,.07,0,1.46,-.024,booth);
      for(let j=0;j<5;j++)box(j%2?ice:rose,.10,.16+j*.055,.025,(j-2)*.135,1.38, .028,booth);
      box('#61656a',1.06,.13,.38,0,.94,.31,booth,.035);
    }
  }
  box(dark,10.6,3.45,.22,0,1.68,-7.15);
  box(amber,10.1,.068,.07,0,3.02,-6.99);
  for(let i=0;i<11;i++)box('#3b444b',.70,2.64,.08,i-5,1.50,-6.96);
  for(const x of [-3.80,3.80]){
    box(dark,2.6,1.15,.52,x,.56,6.91,root,.08);
    box(ice,2.43,.045,.055,x,.92,7.19);
  }
  // Left: a real claw, rails and prize turntable inside four glass panes.
  const catcher=group(-3.34,0,-.55,.32);
  box('#70526c',2.36,.20,2.14,0,.13,0,catcher,.12);
  box('#bfa6a9',2.25,.89,2.01,0,.66,0,catcher,.11);
  box('#45374c',1.14,.43,.05,0,.49,1.015,catcher,.05);
  box('#202937',.86,.24,.07,0,.47,1.04,catcher);
  box(rose,2.24,.09,2.02,0,1.03,0,catcher,.032);
  cylinder('#8f7996',0,1.12,0,.91,.13,catcher);
  for(const x of [-1.04,1.04])for(const z of [-.90,.90]){
    box(shell,.105,1.67,.11,x,1.93,z,catcher);
    box(ice,.045,1.46,.04,x,1.92,z+.068,catcher);
  }
  const glass=skin('#b1eef2').clone();glass.transparent=true;glass.opacity=.075;glass.depthWrite=false;
  for(const x of [-1.045,1.045])box(glass,.016,1.51,1.76,x,1.91,0,catcher);
  box(glass,2.02,1.50,.016,0,1.91,.91,catcher);
  box('#67596a',2.36,.29,2.13,0,2.84,0,catcher,.105);
  box(rose,2.18,.075,.08,0,2.85,1.07,catcher);
  for(const x of [-.7,.7])rod(metal,[x,2.64,-.78],[x,2.64,.78],.04,catcher);
  rod(shell,[-.72,2.6,-.2],[.72,2.6,-.2],.045,catcher);
  rod(dark,[0,2.61,-.2],[0,2.28,-.2],.024,catcher);ball(shell,0,2.25,-.2,.14,.12,.14,catcher);
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3,x=Math.cos(a),z=Math.sin(a);
    rod(metal,[.06*x,2.22,-.2+.06*z],[.20*x,2.03,-.2+.2*z],.028,catcher);
    rod(metal,[.20*x,2.03,-.2+.2*z],[.13*x,1.97,-.2+.13*z],.026,catcher);
  }
  box(shell,1.36,.13,.40,0,1.10,1.12,catcher,.055);
  cylinder(rose,.36,1.20,1.13,.079,.065,catcher);
  rod(metal,[-.37,1.13,1.12],[-.37,1.29,1.12],.031,catcher);ball(rose,-.37,1.32,1.12,.08,.08,.08,catcher);
  // Centre: a three-goal play field, console and stools.
  const tri=group(0,0,-4.6);
  box(metal,2.74,1.04,1.52,0,.54,0,tri,.12);
  box(dark,2.72,1.87,.47,0,1.99,-.48,tri,.09);
  box(shell,2.82,.24,.52,0,2.99,-.48,tri,.07);
  box(ice,2.60,.052,.06,0,2.96,-.19,tri);
  panel(tri,0,2.01,-.227,2.40,1.56,(c,w,h)=>{
    const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#17233b');bg.addColorStop(1,'#2c465e');c.fillStyle=bg;c.fillRect(0,0,w,h);
    for(let j=0;j<7;j++){c.strokeStyle='#39727c';c.beginPath();c.moveTo(0,j*h/7);c.lineTo(w,j*h/7);c.stroke();}
    const pts=[[w*.5,h*.12],[w*.12,h*.81],[w*.88,h*.81]];
    for(let i=0;i<3;i++){const [x,y]=pts[i],[xx,yy]=pts[(i+1)%3];c.lineWidth=9;c.strokeStyle=['#72ebdf','#ffa0bd','#ffcd76'][i];c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke();}
    c.fillStyle='#ebfff4';c.beginPath();c.arc(w*.54,h*.55,8,0,2*Math.PI);c.fill();
  });
  box('#384858',2.72,.22,.93,0,1.14,.51,tri,.09);
  for(const [i,x] of [-.86,0,.86].entries()){
    const c=[rose,ice,amber][i];cylinder(c,x,1.285,.64,.11,.06,tri);
    cylinder(dark,x,.09,1.27,.25,.12,tri);cylinder(metal,x,.35,1.27,.07,.48,tri);
    cylinder(c,x,.63,1.27,.26,.12,tri);
  }
  // Right: a brass coin cabinet with a deep circular mechanism and payout tray.
  const coin=group(3.27,0,-.66,-.32);
  box(dark,2.08,.94,1.92,0,.50,0,coin,.11);
  box(gold,2.02,.17,1.92,0,.97,0,coin,.06);
  box('#594c42',1.96,1.96,.49,0,1.90,-.37,coin,.09);
  box(amber,1.98,.12,.56,0,2.92,-.37,coin,.045);
  for(const [r,c] of [[.79,gold],[.66,amber],[.49,metal],[.25,gold]])ring(c,0,1.96,-.08,r,.045,coin);
  for(let i=0;i<16;i++){const a=i*Math.PI/8;ball(i%2?rose:amber,Math.cos(a)*.60,1.96+Math.sin(a)*.60,-.045,.051,.051,.029,coin);}
  for(let j=0;j<3;j++)for(let i=0;i<8;i++)cylinder(gold,(i-3.5)*.17,1.085+j*.016,.05+j*.18,.089,.026,coin);
  box(shell,1.93,.17,.45,0,1.08,.87,coin,.055);cylinder(amber,.51,1.20,.90,.11,.08,coin);
  box('#192c31',.78,.30,.045,0,.48,.978,coin,.028);
  return [catcher,tri,coin].map(p=>p.position.clone().setY(1.65));
}

function seatedFeet(T,model){
  const body=model.userData.body;
  if(!body?.geometry)return;
  model.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(body,true);
  const h=bounds.max.y-bounds.min.y,probe=new T.Raycaster();
  for(const foot of model.userData.feet||[]){
    const box=new T.Box3().setFromObject(foot,true),center=box.getCenter(new T.Vector3());
    for(const f of [.12,.17,.22,.28]){
      probe.set(new T.Vector3(center.x,bounds.min.y+h*f,bounds.max.z+h),new T.Vector3(0,0,-1));
      const hit=probe.intersectObject(body,false)[0];
      if(!hit)continue;
      hit.point.z+=(box.max.z-box.min.z)*.1;
      foot.position.copy(foot.parent.worldToLocal(hit.point));foot.rotation.x-=.22;break;
    }
  }
  model.updateMatrixWorld(true);
}

export function showVenue(host,T,C,build,makeRenderer){
  const arcade=host.matches('[data-arcade-rpg-lobby]');
  const scene=new T.Scene(),B=roomBuilder(T);
  const night=host.classList.contains('karaoke-scene-night'),evening=host.classList.contains('karaoke-scene-evening');
  const anchors=arcade?arcadeRoom(B):[];
  if(!arcade)karaokeRoom(B,night?'night':evening?'evening':'day');
  const decor=B.bake();scene.add(decor);
  scene.background=new T.Color(arcade?'#232c38':night?'#39303e':'#66554c');
  const ambient=new T.HemisphereLight(arcade?0xe7f5ff:0xfff2df,0xc4a68f,1.6);
  const key=new T.DirectionalLight(0xffeccf,2.0);key.position.set(-3,8,6);
  const rim=new T.DirectionalLight(arcade?0x81cfd7:0xffbd85,.85);rim.position.set(4,5,-1.5);
  scene.add(ambient,key,rim);
  const camera=new T.PerspectiveCamera(arcade?48:39,1,.08,65);
  const target=new T.Vector3(0,arcade?.72:1.72,arcade?-.32:-.51);
  const projected=new T.Vector3();
  const faces=['front','front-right','right','back-right','back','back-left','left','front-left'];
  const buttons=[...host.querySelectorAll('[data-arcade-machine]')];
  const actors=[], figures=[];
  const shadowMat=new T.MeshBasicMaterial({color:arcade?'#30383e':'#994e48'});
  const shadowGeo=new T.CylinderGeometry(1,1,.008,24);
  const guideId='star-white-hero-young-seed-walk-sky-cool-b-forest';
  for(const slot of host.querySelectorAll(arcade?'[data-arcade-map-hero]':'.karaoke-seat-art[data-venue-model]')){
    const id=arcade?guideId:slot.dataset.venueModel;
    const entry=C.MonsterNames.get(id);if(!entry)continue;
    const model=build(T,C,id,{handColor:slot.dataset.venueHand||undefined,footColor:slot.dataset.venueFoot||undefined});
    if(!arcade)seatedFeet(T,model);
    const bounds=new T.Box3().setFromObject(model,true),size=bounds.getSize(new T.Vector3());
    const hips=!arcade&&model.userData.body?new T.Box3().setFromObject(model.userData.body,true).min.y:bounds.min.y;
    model.position.set(-(bounds.min.x+bounds.max.x)*.5,-hips,-(bounds.max.z+bounds.min.z)*.5);
    const seat=slot.parentElement;
    const index=seat.classList.contains('retired-left')?0:seat.classList.contains('guide')?2:seat.classList.contains('retired-right')?3:1;
    const height=arcade?1.24:entry.stage==='タネ期'?.67:index===2?1.22:1.02;
    const pivot=new T.Group(),scale=height/size.y;pivot.scale.setScalar(scale);pivot.add(model);scene.add(pivot);
    const shadow=new T.Mesh(shadowGeo,shadowMat);shadow.scale.set(size.x*scale*.38,1,size.z*scale*.35);scene.add(shadow);
    if(!arcade){
      pivot.position.set(seatX[index],seatTop-.012,seatZ(index)+.08);
      pivot.rotation.y=[.24,.12,-.11,-.25][index];
      shadow.position.copy(pivot.position);shadow.position.y=seatTop+.005;
    }
    const feet=(model.userData.feet||[]).map(part=>({part,rest:part.position.clone(),tip:part.rotation.x}));
    actors.push({model,pivot,slot,feet,shadow,index,steps:0,lastZ:null,label:arcade?null:seat.querySelector('.karaoke-seat-name')});
    figures.push(model);
  }
  // Use the game's own character models for the prizes behind the glass.
  if(arcade){
    for(const [i,id] of [guideId,'hero-young-seed-walk-sky-cute',guideId].entries()){
      if(!C.MonsterNames.get(id))continue;
      const plush=build(T,C,id,{}),b=new T.Box3().setFromObject(plush,true);
      const scale=.47/(b.max.y-b.min.y);plush.scale.setScalar(scale);
      plush.position.set(-3.34+(i-1)*.46,1.195-b.min.y*scale,-.29-(i%2)*.48);
      plush.rotation.y=(i-1)*.57;figures.push(plush);scene.add(plush);
    }
  }
  let renderer,canvas,frame=0,last=0,width=0,height=0,visible=true,closed=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let yaw=arcade?.06:.14,desired=yaw,drag=null;
  function install(software=false){
    renderer=makeRenderer(T,document,{alpha:false,antialias:true,powerPreference:'low-power'},software);
    canvas=renderer.domElement;canvas.className='venue-camera';canvas.setAttribute('aria-hidden','true');
    canvas.addEventListener('webglcontextlost',lost);host.prepend(canvas);
    if(!renderer.software)renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));
    renderer.toneMapping=T.ACESFilmicToneMapping;
    width=height=0;
  }
  function lost(e){
    e.preventDefault();if(closed)return;
    canvas.removeEventListener('webglcontextlost',lost);canvas.remove();renderer.dispose();install(true);schedule();
  }
  function schedule(){if(!frame&&!closed&&visible&&!document.hidden)frame=requestAnimationFrame(draw);}
  function draw(t){
    frame=0;if(!host.isConnected||closed||!visible||document.hidden)return;
    const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
    const moving=arcade&&host.classList.contains('is-moving');
    const playing=!arcade&&host.dataset.singing==='true';
    const animating=playing&&!reduced;
    if(last&&t-last<(renderer.software?100:32)){schedule();return;}
    if(w!==width||h!==height){width=w;height=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
    yaw+=(desired-yaw)*(reduced?1:.25);
    if(arcade){
      const d=Math.max(10.1,8.25/camera.aspect);
      camera.position.set(Math.sin(yaw)*d,12.15,Math.cos(yaw)*d-.3);
    }else{
      const d=Math.max(6.10,11.05/camera.aspect);
      camera.position.set(Math.sin(yaw)*d,2.50+Math.max(0,d-6.10)*.1,Math.cos(yaw)*d-.51);
    }
    camera.lookAt(target);camera.updateMatrixWorld(true);
    for(const [i,a] of actors.entries()){
      if(arcade){
        const style=getComputedStyle(a.slot);
        const xp=parseFloat(style.left)/w,yp=parseFloat(style.top)/h;
        const z=-2.62+(yp-.47)*15.4;
        a.pivot.position.set((xp-.5)*11.6,.024,z);
        const delta=a.lastZ==null?0:Math.abs(a.lastZ-z);a.steps+=delta/.74;a.lastZ=z;
        const face=Math.max(0,faces.indexOf(a.slot.dataset.heroFacing));a.pivot.rotation.y=face*Math.PI/4;
        a.feet.forEach(({part,rest,tip},i)=>{
          part.position.copy(rest);part.rotation.x=tip;if(!moving||reduced)return;
          const step=C.storyFootStep({dx:0,dz:.74/a.pivot.scale.x,progress:(a.steps+i*.5)%1},1/a.pivot.scale.x,0);
          part.position.y+=step.lift;part.position.z+=step.forward;part.rotation.x+=step.tip;
        });
        a.shadow.position.copy(a.pivot.position);a.shadow.position.y=.032;
      }else{
        a.pivot.rotation.z=animating?Math.sin(t*.0037+i*.9)*.032:0;
        projected.copy(a.pivot.position);projected.y-=.13;projected.z+=.27;projected.project(camera);
        if(a.label){a.label.style.left=((projected.x+1)*50).toFixed(2)+'%';a.label.style.top=((1-projected.y)*50).toFixed(2)+'%';}
      }
    }
    for(const [i,p] of anchors.entries()){
      projected.copy(p).project(camera);
      buttons[i]?.style.setProperty('--machine-x',((projected.x+1)*50).toFixed(2)+'%');
      buttons[i]?.style.setProperty('--machine-y',((1-projected.y)*50).toFixed(2)+'%');
    }
    if(!arcade){
      const phase=host.dataset.lightPhase||'off';
      const beat=playing?Number(host.style.getPropertyValue('--karaoke-light-beat-pulse'))||0:0;
      rim.color.set(playing&&phase!=='off'?phase==='chorus'?0xffb874:0x9ae1e2:0xffbd85);
      rim.intensity=.85+Math.min(1,beat)*.45;
    }
    renderer.render(scene,camera);canvas.dataset.venueRendered=arcade?'arcade':'karaoke';
    if(!host.hasAttribute('data-room-ready')){
      host.setAttribute('data-room-ready','');host.removeAttribute('data-venue-loading');
      for(const a of actors)a.slot.style.visibility='hidden';
    }
    last=t;
    if(moving||animating||Math.abs(desired-yaw)>.001)schedule();
  }
  function down(e){
    if(e.button!==0||e.target.closest('button'))return;
    drag={id:e.pointerId,x:e.clientX,yaw:desired};host.setPointerCapture?.(e.pointerId);
  }
  function move(e){if(drag?.id!==e.pointerId)return;
    const limit=arcade?.30:.46;
    desired=T.MathUtils.clamp(drag.yaw+(e.clientX-drag.x)/Math.max(host.clientWidth,1)*1.15,-limit,limit);schedule();
  }
  function up(e){if(drag?.id===e.pointerId)drag=null;}
  function keydown(e){if(e.target!==host||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();const limit=arcade?.30:.46;desired=T.MathUtils.clamp(desired+(e.key==='ArrowLeft'?-.10:.10),-limit,limit);schedule();
  }
  install();
  const sizes=new ResizeObserver(schedule);sizes.observe(host);
  const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)schedule();});view.observe(host);
  const motion=new MutationObserver(schedule);motion.observe(host,{attributes:true,attributeFilter:['class','data-singing','data-hero-facing','data-light-phase']});
  const events={pointerdown:down,pointermove:move,pointerup:up,pointercancel:up,lostpointercapture:up,keydown,transitionend:schedule};
  for(const [name,fn] of Object.entries(events))host.addEventListener(name,fn);
  document.addEventListener('visibilitychange',schedule);schedule();
  return ()=>{
    closed=true;cancelAnimationFrame(frame);view.disconnect();sizes.disconnect();motion.disconnect();
    for(const [name,fn] of Object.entries(events))host.removeEventListener(name,fn);
    document.removeEventListener('visibilitychange',schedule);canvas.removeEventListener('webglcontextlost',lost);
    for(const a of actors)a.slot.style.visibility='';
    figures.forEach(model=>C.disposeMatureCharacterModel(model));shadowGeo.dispose();shadowMat.dispose();
    decor.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}});
    renderer.dispose();renderer.forceContextLoss?.();canvas.remove();host.removeAttribute('data-room-ready');
  };
}



