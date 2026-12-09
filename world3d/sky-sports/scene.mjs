import * as T from '../assets/three.module.min.js';
import * as Characters from '../assets/imasora-character-360.js';
import { buildAnyMonsterCharacter360 } from '../assets/imasora-character-early-360.mjs';
import { buildSkyRacePlayer } from '../assets/imasora-sky-race-appearance.mjs?v=121wu';
import { skyMapLighting } from '../assets/imasora-sky-map-atmosphere.mjs';
import { eveningLight } from '../assets/imasora-evening-light.mjs?v=120mx';
import { createScenicSky } from '../assets/imasora-scenic-sky.mjs?v=120kw';
import { aimPreview, court, nearestBalls, throwZ, turnOwner } from './petanque.mjs?v=121v4';
import { matHeight } from './trampoline.mjs?v=121v4';
import { openWaveHeight, WAVE_HEIGHT_GLSL } from './surf-waves.mjs?v=121va';
import { halfpipeHeight, halfpipeSpinHeight, windHalfpipeHeight, windCloudSink, windCloudFlow, cloudPress, cloudPressDrift, STANDARD_CLOUD_PRESS, RIDGE_CLOUD_PRESS, reboundFront, reboundHalfpipeHeight, valleyForkHeight, HALFPIPE_GLSL } from './surf-halfpipe.mjs?v=121w1';
import { slopestyleHeight, slopestyleLinesHeight, slopestyleWindHeight, slopestyleRidgeHeight, pairRidgeHeight, PAIR_COURSE_WIDTH, PAIR_RIDGES, RIDGE_FINISH_HALF_WIDTH, ridgeDrift, ridgeFinish, pairRidgeFinish, slopestyleCrestX, slopestyleLongX, SLOPESTYLE_START, SLOPESTYLE_RIDGES, SLOPESTYLE_GLSL, SLOPESTYLE_LINES_GLSL, slopestyleRidgesGLSL } from './surf-slopestyle.mjs?v=121we';
import { mogulsHeight, MOGULS_GLSL } from './surf-moguls.mjs?v=121vh';
import { halfpipeLineHeight, HALFPIPE_LINE_GLSL } from './surf-halfpipe-challenges.mjs?v=121vl';
import { BOARD_DECK, deckClearanceForPitch, makeSurfBoard, spinPoseWeight, trickDeckPose, deckSupportPoint } from './surf-board.mjs?v=121xq';
import { isBoardDown, standUpProgress, brushAge, BRUSH_END, pairWideShotStart, PAIR_PULLBACK_SECONDS } from './surf.mjs?v=121xq';
import {makeRiderContact} from './surf-rider-contact.mjs?v=121x4';

const palette = [0x2999e6, 0x34d5c4, 0xf07756, 0xd76cab];
const ids = ['sprout-seed-sky', 'young-seed-sky-sky', 'sprout-seed-walk', 'young-seed-leaf-sky'];
const groundFunctions = {
  petanque: `
    float ground(vec2 p){
      vec2 hollow=p-vec2(13.,-10.);
      return .62*sin(p.x*.13+p.y*.056)*cos(p.y*.093)-.87*exp(-dot(hollow*hollow,vec2(.017,.013)))
        + .021*sq(max(0.,abs(p.x)-27.))+.05*sq(max(0.,max(-p.y-24.,p.y-33.)));
    }`,
  trampoline: `
    float ground(vec2 p) {
      vec2 l=p-vec2(-9.,-1.), r=p-vec2(9.,-1.);
      float tilt=.18*sin(time*2.4+p.x*.38);
      return .14*cos(p.y*.2+p.x*.12)-(depths.x+tilt*l.x)*exp(-dot(l,l)*.058)
        -(depths.y+tilt*r.x)*exp(-dot(r,r)*.058);
    }`,
  surf: `
    float ground(vec2 p){
      float q=-p.y-time*5.8;
      float side=sin(q*.041+time*.23+variant)*14.;
      float ridge=3.65+2.35*exp(-sq(p.x-side-13.)/260.);
      return 4.8+ridge*sin(q*.133+sin(p.x*.066+variant)*.86)
        +2.45*sin(q*.178-p.x*.106-time*.39+variant*1.57)
        +.61*sin(q*.067+p.x*.23)+11.*(1.-exp(-.0011*sq(max(0.,abs(p.x)-36.))));
    }`
};

const groundColors = {
  petanque: `
    float court=max(abs(p.x)-25.,abs(p.z-4.)-27.);
    float lining=1.-smoothstep(.08,.27,abs(court));
    float launch=1.-smoothstep(.06,.24,abs(length(p.xz-vec2(0.,23.))-2.35));
    base=mix(base,vec3(.21,.57,.66), (1.-smoothstep(-.25,.5,court))*.34);
    base=mix(base,vec3(.83,.55,.28),max(lining*.88,launch*.95));`,
  trampoline: `
    float d=length(vec2(abs(p.x)-9.,p.z+1.));
    float lining=1.-smoothstep(.10,.37,abs(d-5.8));
    float currentPad=p.x<0.?1.-activeSide:activeSide;
    vec3 trim=p.x<0.?vec3(.13,.61,.77):vec3(.81,.43,.17);
    base=mix(base,trim,(1.-smoothstep(3.6,6.3,d))*.23+lining*.55);
    base=mix(base,vec3(.7,.94,1.),lining*currentPad*.31);`,
  surf: `
    float ridge=pow(smoothstep(5.2,11.3,p.y),1.48);
    base=mix(base,vec3(.985,.86,.74),ridge*.39);
    vec2 curl=p.xz*vec2(.19,.41)+vec2(n.x*1.1,time*.35+n.z*.55);
    float foam=smoothstep(.43,.75,cloud(curl)*.72+cloud(curl*2.63+7.)*.28);
    base=mix(base,vec3(.88,.99,1.),ridge*foam*.46);`
};

function add(parent, geometry, material) {
  const mesh = new T.Mesh(geometry, material);
  parent.add(mesh);
  return mesh;
}

function surfaceMaterial(mode, state, variableWaves, freeSteer, layout, ridgeWidth, clockSky, paired) {
  const halfpipe = layout.startsWith('halfpipe');
  const lines = layout==='halfpipe-line';
  const wind = layout==='halfpipe-wind';
  const rebound = layout==='halfpipe-rebound';
  const fork = layout==='halfpipe-fork';
  const slopeWind = layout==='slopestyle-wind';
  const slopeLines = layout==='slopestyle-lines' || slopeWind;
  const slopeRidges = layout==='slopestyle-ridges';
  const riderShadow = layout==='slopestyle-lines' || slopeRidges;
  const cloudStyle = wind || rebound || fork || slopeLines || slopeRidges;
  const spins = layout==='halfpipe-spin' || wind || rebound || fork;
  const slopestyle = layout==='slopestyle';
  const moguls = layout==='moguls';
  const profile = halfpipe ? HALFPIPE_GLSL+(lines?HALFPIPE_LINE_GLSL:'') : slopeRidges ? SLOPESTYLE_GLSL+slopestyleRidgesGLSL(ridgeWidth,paired) : slopeLines ? SLOPESTYLE_GLSL+SLOPESTYLE_LINES_GLSL : slopestyle ? SLOPESTYLE_GLSL : moguls ? MOGULS_GLSL : '';
  const elevation = lines ? 'halfpipeLineHeight' : spins ? 'halfpipeSpinHeight' : halfpipe ? 'halfpipeHeight' : slopestyle ? 'slopestyleHeight'
    : moguls ? 'mogulsHeight' : freeSteer ? 'openHeight' : 'variableHeight';
  const preamble = `uniform float time,variant,activeSide;uniform vec2 depths;
    ${riderShadow ? 'uniform vec3 riderPosition;' : ''}
    ${clockSky ? 'uniform vec3 horizon,sunDir; uniform float night,dusk;' : ''}
    float sq(float a){return a*a;} varying vec3 p, surfaceNormal;
    ${variableWaves ? 'varying float localStrength;' : ''}
    ${freeSteer ? 'varying float crestShape;' : ''}
    ${lines ? 'varying float upperCloud;' : ''}
    ${cloudStyle ? 'uniform vec3 presses[4]; uniform sampler2D cloudGrain; varying vec2 windWaves;' : ''}
    ${rebound ? 'uniform vec4 reboundMarks[4]; uniform float returnHeading[4];' : ''}
    ${fork ? 'varying float narrowValley;' : ''}
    ${slopeLines || slopeRidges ? 'varying vec2 slopeLanding;' : ''}`;
  const ground = variableWaves ? WAVE_HEIGHT_GLSL + profile + `
    ${rebound ? `float returnWave(vec2 p){
      float wave=0.;
      for(int i=0;i<4;i++){wave+=reboundCloud(p,reboundMarks[i],returnHeading[i],time);}
      return wave;
    }` : ''}
    float ground(vec2 p){
      ${cloudStyle ? `
        float height=${wind ? 'windHalfpipeHeight(p,time,variant,windCloudWaves(p,time,variant))' : fork ? 'valleyForkHeight(p,time,variant)' : slopeRidges ? 'slopestyleRidgeHeight(p,time,variant)' : slopeLines ? 'slopestyleLinesHeight(p,time,variant,'+(slopeWind?'variant':'-1.')+')' : 'reboundBank(p,time,variant)+returnWave(p)'};
        float displacement=0.;
        for(int i=0;i<4;i++){
          vec2 offset=(p-presses[i].xy)/${(slopeRidges ? RIDGE_CLOUD_PRESS : STANDARD_CLOUD_PRESS).radius.toFixed(1)};
          float cushion=max(0.,1.-dot(offset,offset));
          displacement+=presses[i].z*cushion*cushion*cushion;
        }
        return height-max(displacement,-${slopeRidges ? RIDGE_CLOUD_PRESS.rebound.lift.toFixed(2) : "0."});` : 'return '+elevation+'(p,time,variant);'}
    }
  ` : groundFunctions[mode];
  return new T.ShaderMaterial({
    uniforms: state,
    vertexShader: preamble + ground + `
      void main(){
        vec4 w=modelMatrix*vec4(position,1.);
        ${halfpipe ? `vec2 bank=halfpipeSurface(w.xz,${spins});localStrength=bank.x;crestShape=bank.y;` :
          slopeRidges ? 'slopeLanding=slopestyleRidgeTints(w.xz,time,variant);localStrength=max(slopeLanding.x,slopeLanding.y);crestShape=localStrength;windWaves=vec2(localStrength,0.);' :
          slopeLines ? `vec4 lane=slopestyleLinesSurface(w.xz,time,${slopeWind?'variant':'-1.'});slopeLanding=lane.zw;localStrength=max(lane.x,lane.y);crestShape=localStrength;windWaves=vec2(lane.x,.74*lane.y);` :
          slopestyle ? 'vec3 lane=slopestyleSurface(w.xz);localStrength=max(lane.x*.93,lane.y*.76);crestShape=lane.z;' :
          moguls ? 'float bump=mogulBumps(w.x,mogulProgress(w.xz));localStrength=smoothstep(.08,2.5,bump);crestShape=smoothstep(1.25,2.78,bump);' :
          (variableWaves ? 'localStrength='+(freeSteer ? 'openStrength' : 'swellStrength')+'(w.xz,time,variant);' : '')
          + (freeSteer ? 'crestShape=openCrest(w.xz,time,variant,localStrength);' : '')}
        ${wind ? 'windWaves=windCloudWaves(w.xz,time,variant);' : ''}
        ${rebound ? 'float returned=returnWave(w.xz);windWaves=vec2(smoothstep(1.,7.4,returned),smoothstep(.25,4.,returned)*.64);' : ''}
        ${fork ? `float side=w.x-valleyForkCenter(w.z);
          narrowValley=valleyForkJoin(w.z)*(1.-smoothstep(10.,53.,abs(side)));
          windWaves=vec2(0.);` : ''}
        ${lines ? 'upperCloud=max(smoothstep(1.,5.,lineUpperSlope(w.xz,time,variant)),smoothstep(2.,14.,lineNextBank(w.xz)));' : ''}
        w.y=ground(w.xz);p=w.xyz;
        float dx=ground(w.xz+vec2(.35,0.))-w.y;
        float dz=ground(w.xz+vec2(0.,.35))-w.y;
        surfaceNormal=normalize(vec3(-dx,.35,-dz));
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: preamble + `
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float cloud(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
      void main(){
        vec3 n=normalize(surfaceNormal);
        vec3 keyLight=normalize(vec3(-.52,.66,-.48));
        ${clockSky ? 'keyLight=normalize(mix(keyLight,sunDir,.38+dusk*.18));' : ''}
        float light=max(0.,dot(n,keyLight));
        float puffs=cloud(p.xz*.11)*.63+cloud(p.xz*.28)*.26+cloud(p.xz*.8)*.11;
        vec3 base=mix(vec3(.11,.26,.51),vec3(.91,.933,.965),smoothstep(.06,.96,.13+puffs*.39+light*.55));
        ` + groundColors[mode] + `
        ${mode==='surf' && !freeSteer ? 'base=mix(base,vec3(.43,.51,.83),smoothstep(42.,57.,abs(p.x))*.32);' : ''}
        ${variableWaves ? `
          base=mix(base,vec3(.21,.41,.66),localStrength*max(0.,.58-light)*.30);
          base=mix(base,vec3(.96,.99,1.),localStrength*ridge*foam*.28);
        ` : ''}
        ${freeSteer && !cloudStyle ? `
          float steep=smoothstep(.48,.94,localStrength);
          vec3 shoulder=mix(vec3(.19,.39,.62),vec3(.71,.87,.99),light);
          base=mix(base,shoulder,steep*.32);
          float lip=smoothstep(.70,.98,crestShape)*steep;
          base=mix(base,vec3(1.,.96,.88),lip*(.43+foam*.46));
        ` : ''}
        ${slopestyle ? `
          vec3 tint=mix(vec3(.96,.77,.61),vec3(.56,.87,.96),smoothstep(-7.,7.,p.x));
          base=mix(base,tint,localStrength*.14);
          base=mix(base,mix(tint,vec3(1.),.66),crestShape*(.24+foam*.23));
        ` : ''}
        ${moguls ? `
          float trough=(1.-localStrength)*max(0.,.79-light);
          float shade=smoothstep(.035,.31,dot(n.xz,vec2(.36,.93)));
          base=mix(base,vec3(.38,.54,.72),trough*.17+shade*.35);
          base=mix(base,vec3(1.,.97,.86),crestShape*(.30+foam*.25));
        ` : ''}
        ${cloudStyle ? `
          vec2 drift=p.xz+vec2(-1.9,7.2)*time;
          float billow=texture2D(cloudGrain,drift*vec2(.009,.013)).r*.61+cloud(drift*.12)*.39;
          float downwind=smoothstep(-.32,.5,dot(n.xz,vec2(.43,-.90)));
          float domeBody=smoothstep(.12,.98,light*.48+billow*.56);
          vec3 underside=vec3(.28,.48,.76), lit=vec3(1.,.98,.94);
          base=mix(underside,lit,domeBody);
          base=mix(base,vec3(.43,.66,.91),(1.-domeBody)*(.22+downwind*.23));
          float strong=smoothstep(.10,.85,windWaves.x);
          float soft=smoothstep(.10,.75,windWaves.y);
          base=mix(base,vec3(.63,.81,.99),(strong*.43+soft*.28)*(1.-light));
          float crown=smoothstep(.48,.84,max(strong,soft*.81))*smoothstep(.53,1.,light);
          base=mix(base,vec3(1.,.96,.88),.65*crown);
          float wisps=smoothstep(.58,.81,cloud(drift*vec2(.086,.17)+19.7)+cloud(drift*.20)*.14);
          base=mix(base,vec3(.94,.98,1.),wisps*(.15+.18*strong));
          base=mix(base,vec3(.77,.88,.99), (1.-billow)*.12);
        ` : ''}
        ${slopeLines || slopeRidges ? `
          vec3 longTint=mix(vec3(.27,.55,.72),vec3(.65,.90,.96),light);
          vec3 shortTint=mix(vec3(.53,.48,.67),vec3(.94,.83,.98),light);
          base=mix(base,longTint,slopeLanding.x*.48);
          base=mix(base,shortTint,slopeLanding.y*.51);
        ` : ''}
        ${fork ? `
          vec3 depthTint=mix(vec3(.13,.36,.58),vec3(.61,.82,.96),light);
          base=mix(base,depthTint,narrowValley*(.46+.22*(1.-light)));
        ` : ''}
        ${lines ? 'base=mix(base,vec3(.96,.86,.71),upperCloud*(.21+light*.14));' : ''}
        ${slopeRidges ? `float finishDepth=${(SLOPESTYLE_START-(paired?pairRidgeFinish:ridgeFinish)).toFixed(1)}-p.z;
          if(abs(p.x)<=${(RIDGE_FINISH_HALF_WIDTH*ridgeWidth).toFixed(1)} && finishDepth>=0. && finishDepth<6.)
            base=mix(vec3(.10,.19,.32),vec3(1.,.88,.43),mod(floor(p.x/3.)+floor(finishDepth/3.),2.));` : ''}
        float dust=smoothstep(.26,.78,puffs);
        base=mix(base,vec3(.95,.96,1.),dust*.11);
        ${riderShadow ? `
          float drop=max(0.,riderPosition.y-p.y);
          float shadowWidth=1.5+.075*drop;
          vec2 toRider=(p.xz-riderPosition.xz)/shadowWidth;
          float shade=exp(-dot(toRider,toRider)*1.2)*.30/(1.+.034*drop);
          base=mix(base,vec3(.30,.44,.60),shade);
        ` : ''}
        float dist=length(p-cameraPosition);
        vec3 air=mix(vec3(.68,.80,.96),vec3(.79,.86,.95),smoothstep(.0,23.,p.y));
        ${clockSky ? `
          base=mix(base,base*vec3(1.04,.75,.61)+vec3(.024,.009,0.),dusk*.65);
          base=mix(base,base*vec3(.28,.40,.61)+vec3(.018,.024,.048),night);
          air=mix(air,horizon,mix(.36,.91,max(dusk*.71,night)));
        ` : ''}
        gl_FragColor=vec4(mix(base,air,1.-exp(-dist*dist*${cloudStyle ? '.000012' : freeSteer ? '.000033' : '.000016'})),1.);
        #include <colorspace_fragment>
      }`
  });
}

function sky(wind) {
  return new T.Mesh(new T.SphereGeometry(650, 40, 24), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    vertexShader: `varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec3 direction;
      void main(){
        vec3 n=normalize(direction);
        vec3 color=mix(${wind?'vec3(.38,.67,.92),vec3(.025,.22,.55)':'vec3(.77,.86,.98),vec3(.075,.26,.58)'},smoothstep(-.06,.54,n.y));
        vec3 east=normalize(vec3(-.51,.24,-.83));
        float sun=max(dot(n,east),0.);
        color=mix(color,vec3(1.,.76,.49),pow(sun,8.)*.64);
        color+=vec3(.26,.19,.10)*pow(sun,125.)+vec3(.5,.38,.19)*smoothstep(.9991,.99954,sun);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  }));
}

function billowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const lobes = [[.15,.57,.16],[.27,.52,.20],[.38,.43,.23],[.51,.39,.26],[.65,.48,.21],[.77,.48,.18],[.88,.59,.12],[.55,.68,.24]];
  for (const [x,y,r] of lobes) {
    const radial = ctx.createRadialGradient(x*256, y*128, 1, x*256, y*128, r*170);
    radial.addColorStop(0,'rgba(255,252,241,.93)');
    radial.addColorStop(.5,'rgba(246,245,255,.74)');
    radial.addColorStop(1,'rgba(201,222,255,0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0,0,256,128);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function cumulusTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=144;
  const ctx=canvas.getContext('2d');
  const image=ctx.createImageData(canvas.width,canvas.height);
  const lobes=[[-.70,.02,.24],[-.49,-.07,.34],[-.24,-.20,.40],[.12,-.13,.44],
    [.42,-.02,.36],[.69,.09,.25],[-.09,.20,.34],[.30,.18,.29]];
  for(let y=0;y<canvas.height;y++){
    const py=(y/canvas.height-.5)*1.39;
    for(let x=0;x<canvas.width;x++){
      const px=(x/canvas.width-.5)*2.16;
      let thickness=0, light=0, weight=0;
      for(const [cx,cy,radius] of lobes){
        const dx=(px-cx)/radius, dy=(py-cy)/radius;
        const sphere=Math.max(0,1-dx*dx-dy*dy);
        if(!sphere) continue;
        const nz=Math.sqrt(sphere);
        const density=sphere*sphere;
        const diffuse=Math.max(0,Math.min(1,(-dx*.46-dy*.64+nz*.56)*.5+.43));
        light+=diffuse*density;
        weight+=density;
        thickness=Math.max(thickness,sphere);
      }
      if(!weight) continue;
      const shade=(light/weight)*.65+(1-(py+.69)/1.39)*.35;
      const glow=Math.max(0,Math.min(1,shade));
      const fade=T.MathUtils.smoothstep(thickness,0,.31)*(1-T.MathUtils.smoothstep(py,.26,.55));
      const i=(y*canvas.width+x)*4;
      image.data[i]=149+105*glow;
      image.data[i+1]=172+79*glow;
      image.data[i+2]=221+34*glow;
      image.data[i+3]=242*fade;
    }
  }
  ctx.putImageData(image,0,0);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

function cloudGrainTexture() {
  const canvas=document.createElement('canvas');
  const side=256, cells=6, spacing=side/cells;
  canvas.width=canvas.height=side;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#000';
  ctx.fillRect(0,0,side,side);
  ctx.globalCompositeOperation='lighten';
  for(let j=-1;j<=cells;j++){
    for(let i=-1;i<=cells;i++){
      const id=(i+cells)%cells+cells*((j+cells)%cells);
      const x=(i+.5+.22*Math.sin(id*8.38))*spacing;
      const y=(j+.5+.22*Math.cos(id*6.21))*spacing;
      const radius=spacing*(.69+.12*Math.cos(id*2.9));
      const light=ctx.createRadialGradient(x,y,radius*.10,x,y,radius);
      light.addColorStop(0,'#fff');
      light.addColorStop(.37,'#dedede');
      light.addColorStop(.73,'#636363');
      light.addColorStop(1,'#000');
      ctx.fillStyle=light;
      ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
  }
  const texture=new T.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  return texture;
}

function keepRiderVisible(viewpoint,rider,floorHeight,targetY=rider.y+2.75) {
  for(const portion of [.30,.54,.77,1]){
    const x=T.MathUtils.lerp(rider.x,viewpoint.x,portion);
    const z=T.MathUtils.lerp(rider.z,viewpoint.z,portion);
    const floor=floorHeight(x,z);
    const clearance=(floor+2.15-targetY*(1-portion))/portion;
    viewpoint.y=Math.max(viewpoint.y,clearance);
  }
}

// A model looks along +Z. The deck's nose is -Z, and a regular rider's toes face +X.
const boardStanceYaw = Math.PI / 2;
const finishWidePitch = T.MathUtils.degToRad(38);

function readSlopeCompanion(companionSave){
  if(companionSave!==undefined){
    if(!Characters.MonsterNames.get(Characters.MonsterNames.currentId(companionSave?.monster)))throw new Error('slope-companion-missing');
    return buildSkyRacePlayer(companionSave);
  }
  try{
    const save=JSON.parse(localStorage.getItem('lifeQuestWalkV1'));
    if(Characters.MonsterNames.get(Characters.MonsterNames.currentId(save?.monster)))return buildSkyRacePlayer(save);
  }catch{}
  const demo=buildAnyMonsterCharacter360(T,Characters,'sprout-seed-sky');
  demo.userData.slopeDemo=true;
  return demo;
}

function footRestDrop(model,feet){
  if(!feet.length)return 0;
  const body=model.userData.body;
  const ray=new T.Raycaster(), center=new T.Vector3();
  ray.ray.direction.set(0,1,0);
  let drop=0;
  for(const [foot] of feet){
    foot.getWorldPosition(center);
    ray.ray.origin.set(center.x,0,center.z);
    const hit=ray.intersectObject(body,false)[0];
    if(hit)drop=Math.max(drop,hit.point.y-center.y-foot.scale.y*.57);
  }
  const bodyFloor=new T.Box3().setFromObject(body,true).min.y;
  return T.MathUtils.clamp(drop,0,Math.max(0,bodyFloor-BOARD_DECK-.035));
}

function boardBodySupport(body){
  const geometry=body.geometry;
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox, vertices=geometry.attributes.position;
  const count=14, cells=[];
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i), y=vertices.getY(i), z=vertices.getZ(i);
    if(y>(min.y+max.y)*.5)continue;
    const col=Math.min(count-1,Math.floor(count*(x-min.x)/Math.max(.001,max.x-min.x)));
    const row=Math.min(count-1,Math.floor(count*(z-min.z)/Math.max(.001,max.z-min.z)));
    const cell=col+count*row;
    if(!cells[cell] || y<cells[cell].y)cells[cell]=new T.Vector3(x,y,z);
  }
  return cells.filter(Boolean);
}

// All lip shapes follow the same skin and use the character's own mouth material.
function makeRiderFace(model,finishPortrait){
  const eyes=(model.userData.faceFeatures??[]).slice(0,2);
  if(eyes.length!==2)return null;
  const lids=eyes.map(eye=>({eye,height:eye.scale.y,tilt:eye.rotation.z,
    glint:eye.getObjectByName('base-expression-glint')}));
  for(const lid of lids)lid.glossVisible=lid.glint?.visible;
  const mouth=model.getObjectByName('base-expression-mouth')??model.getObjectByName('little-mouth');
  const gap=Math.abs(eyes[0].position.x-eyes[1].position.x);
  const center=new T.Vector3().lerpVectors(eyes[0].position,eyes[1].position,.5);
  center.y-=gap*.28;
  if(mouth){
    mouth.geometry.computeBoundingBox();
    mouth.geometry.boundingBox.getCenter(center).applyMatrix4(mouth.matrix);
  }
  model.updateWorldMatrix(true,true);
  const ray=new T.Raycaster(), direction=new T.Vector3(0,0,-1).transformDirection(model.matrixWorld);
  const radius=gap*.019;
  function lipLine(half,middle,corner){
    const points=[];
    for(let i=0;i<=8;i++){
      const u=i/4-1, x=center.x+gap*half*u, y=center.y+gap*(middle+(corner-middle)*u*u);
      ray.set(model.localToWorld(new T.Vector3(x,y,center.z+gap*2)),direction);
      const hit=ray.intersectObject(model.userData.body,false)[0];
      const z=hit?model.worldToLocal(hit.point).z+radius*1.2:center.z;
      points.push(new T.Vector3(x,y,z));
    }
    return new T.CatmullRomCurve3(points);
  }
  const shapes=[lipLine(.17,.023,0)];
  if(finishPortrait)shapes.push(lipLine(.18,.030,-.045),lipLine(.25,-.047,.10));
  const geo=mouth?.geometry,tube=geo?.parameters;
  let alternate=null;
  if(tube?.path && geo.type==='TubeGeometry'){
    const vertices=geo.attributes.position,box=geo.boundingBox,span=box.max.x-box.min.x;
    const dest=new T.Vector3(),vertex=new T.Vector3();
    geo.morphAttributes.position=shapes.map(line=>{
      const target=vertices.clone();
      for(let i=0;i<=tube.tubularSegments;i++){
        const src=tube.path.getPointAt(i/tube.tubularSegments);
        line.getPoint(T.MathUtils.clamp((src.x-box.min.x)/span,0,1),dest);
        for(let j=0;j<=tube.radialSegments;j++){
          const k=i*(tube.radialSegments+1)+j;
          vertex.fromBufferAttribute(vertices,k).sub(src).add(dest);
          target.setXYZ(k,vertex.x,vertex.y,vertex.z);
        }
      }
      return target;
    });
    mouth.updateMorphTargets();
  }else{
    alternate=shapes.map(line=>{
      const mesh=new T.Mesh(new T.TubeGeometry(line,18,radius,7,false),mouth?.material??eyes[0].material);
      mesh.renderOrder=4;mesh.visible=false;model.add(mesh);
      return mesh;
    });
  }
  return {lids,mouth,alternate,mouthVisible:mouth?.visible};
}

function finishExpression(contest,time){
  const crossed=contest.player.time;
  if(crossed==null || time<crossed)return 0;
  const ease=T.MathUtils.smoothstep,match=contest.lastMatch;
  let score=contest.totals.total;
  if(match && match.time>=crossed)score-=match.gain*(1-ease(time-match.time,0,.42));
  const mood=-1+1.45*ease(score,6,36)+.55*ease(score,36,70);
  return mood*ease(time-crossed,.05,.55);
}

function showRiderFace(face,fall,time,mood){
  if(!face)return;
  // Waking and brushing the cloud off take precedence over reacting to a score.
  const age=fall?time-fall.time:-1;
  const restAge=fall?.turns ? time-(fall.settledAt??time) : age;
  const shut=age>=0?1-T.MathUtils.smoothstep(restAge,fall.turns ? .38:.82,fall.turns ? .67:1.02):0;
  const press=age>=0?1-T.MathUtils.smoothstep(brushAge(fall,time),.86,1.08):0;
  if(age>=0)mood*=T.MathUtils.smoothstep(brushAge(fall,time),BRUSH_END,BRUSH_END+.32);
  if(shut===face.shut && press===face.press && mood===face.mood)return;
  face.shut=shut;face.press=press;face.mood=mood;
  const pleased=Math.max(0,mood),rueful=Math.max(0,-mood);
  for(const {eye,height,tilt,glint,glossVisible} of face.lids){
    eye.scale.y=height*(1-.87*shut-.29*pleased-.13*rueful);
    eye.rotation.z=tilt*(1-shut)+Math.sign(eye.position.x)*(.10*shut+.13*pleased-.18*rueful);
    if(glint)glint.visible=glossVisible && shut<.40;
  }
  if(face.alternate){
    const chosen=press>.5?0:rueful>.5?1:pleased>.3?2:-1;
    for(let i=0;i<face.alternate.length;i++)face.alternate[i].visible=i===chosen;
    if(face.mouth)face.mouth.visible=face.mouthVisible && chosen<0;
  }else{
    const weights=face.mouth.morphTargetInfluences;
    weights[0]=press;
    if(weights.length>1){weights[1]=rueful;weights[2]=pleased;}
  }
}

function makeRider(parent, index, board = false, height = 3.45, fittedBoard = false, actionRider = false, paired = false, companionSave) {
  const root = new T.Group(), facing = new T.Group(), hinge = new T.Group(), pivot = new T.Group();
  parent.add(root);
  root.add(facing);
  facing.add(hinge);
  hinge.add(pivot);
  const model = paired && index===1 ? readSlopeCompanion(companionSave)
    : buildAnyMonsterCharacter360(T,Characters,paired?'star-white-hero-young-seed-walk-sky-cool-b-forest'
      :actionRider?'hero-young-seed-sky-sky-cute':ids[index]);
  model.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(model);
  const scale = height / Math.max(.1, bounds.max.y - bounds.min.y);
  const center = bounds.getCenter(new T.Vector3());
  model.scale.multiplyScalar(scale);
  model.position.x -= center.x * scale;
  model.position.z -= center.z * scale;
  model.position.y -= bounds.min.y * scale + height * .5;
  hinge.position.y = height * .5 + (board ? .31 : 0);
  pivot.add(model);
  const skate = fittedBoard ? makeSurfBoard(T,index) : board ? new T.Group() : null;
  if (skate) facing.add(skate);
  if (skate && !fittedBoard) {
    const underside = add(skate, new T.SphereGeometry(1, 36, 16), new T.MeshStandardMaterial({
      color: index ? 0xeb75a3 : 0x1b85c0, metalness: .30, roughness: .23
    }));
    underside.scale.set(1.48,.24,3.8);
    underside.position.y = .15;
    const deck = add(skate, new T.SphereGeometry(1, 32, 12), new T.MeshStandardMaterial({color:0xffe5aa,roughness:.53}));
    deck.scale.set(1.17,.14,3.21);
    deck.position.y = .265;
    const stripe = add(skate, new T.SphereGeometry(1, 24, 12), new T.MeshStandardMaterial({color:0x123b59,roughness:.42}));
    stripe.position.y = .386;
    stripe.scale.set(.38,.033,2.79);
  }
  const feet = (model.userData.feet ?? []).map(foot => [foot, foot.rotation.x]);
  const art={root,facing,hinge,pivot,feet,skate,height};
  if(actionRider){
    pivot.rotation.set(0,boardStanceYaw,0,'ZYX');
    hinge.position.y=height*.5+BOARD_DECK;
    root.updateMatrixWorld(true);
    // Plant the soles on the deck before posing the upper body. Both contacts
    // follow the board through turns, touchdown and switch riding.
    const stance=feet.map(([foot])=>{
      skate.attach(foot);
      const rear=foot.position.z>0;
      foot.rotation.y+=rear ? -.10 : .22;
      return {rest:foot.position.clone(),yaw:foot.rotation.y,rear};
    });
    const hands=(model.userData.hands??[]).map(hand=>({hand,rest:hand.position.clone(),roll:hand.rotation.z}));
    const canStep=feet.length===2 && ['開花期','満開期'].includes(model.userData.growthStage);
    art.fallFace=makeRiderFace(model,paired && index===0);
    art.actionRig={model,stance,hands,canStep,restDrop:footRestDrop(model,feet),
      support:boardBodySupport(model.userData.body), supportMatrix:new T.Matrix4(),
      point:new T.Vector3(),offset:new T.Vector3(),pitchAxis:new T.Vector3(1,0,0)};
  }
  if(actionRider && index===1 && !paired){
    // The rival's run is compared on the same weather clock. Its ghost lets
    // both riders cross the same line without two solid bodies intersecting.
    root.traverse(node=>{
      if(!node.isMesh)return;
      const ghost=source=>{
        const material=source.clone();
        material.transparent=true;material.opacity=.42;material.depthWrite=false;
        material.color?.lerp(new T.Color(0x9bdfeb),.28);
        return material;
      };
      node.material=Array.isArray(node.material)?node.material.map(ghost):ghost(node.material);
    });
  }
  return art;
}

function makeBall(parent, radius, color, jack) {
  const root = new T.Group();
  parent.add(root);
  add(root, new T.SphereGeometry(radius,36,26), new T.MeshStandardMaterial({
    color, roughness: jack ? .23 : .36, metalness: jack ? .52 : .21, emissive: color, emissiveIntensity: jack ? .22 : .084
  }));
  const seam = new T.MeshStandardMaterial({ color: jack ? 0xfff1b5 : 0xf8f3e9, metalness:.29,roughness:.46 });
  for (const axis of [-.36,.36]) {
    const line = add(root,new T.TorusGeometry(radius*Math.sqrt(1-axis*axis),.022,8,36),seam);
    line.position.z = axis * radius;
  }
  return root;
}

function makeShadow(root, radius, tint) {
  const m=add(root,new T.CircleGeometry(radius,32),new T.MeshBasicMaterial({color:tint,transparent:true,opacity:.22,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  m.rotation.x=-Math.PI/2;
  return m;
}

const landingTufts = [
  // Across the board, behind its centre, opacity, and relative size.
  [-1.2,.00,.89,1.11],[1.2,.15,.88,1.08],
  [-.94,1.32,.73,.90],[.91,1.45,.76,.96],
  [-.62,-.86,.64,.79],[.67,-.96,.61,.77]
];

function makeLandingPuffs(scene, texture) {
  const group = new T.Group();
  scene.add(group);
  for (let i=0;i<landingTufts.length;i++) {
    group.add(new T.Sprite(new T.SpriteMaterial({
      map:texture, color:i<2 ? 0xfffbf4 : 0xdbeaff, transparent:true, depthWrite:false, toneMapped:false
    })));
  }
  group.visible=false;
  return group;
}

function showFallTrail(group,fall,time,floor,variant){
  const marks=fall?.trail;
  group.visible=Boolean(marks?.length && time-marks.at(-1).time<.55);
  if(!group.visible)return;
  for(let i=0;i<group.children.length;i++){
    const tuft=group.children[i], mark=marks[i];
    const age=mark ? time-mark.time : 1;
    tuft.visible=age>=0 && age<.55;
    if(!tuft.visible)continue;
    const life=age/.55, side=Math.round((mark.time-fall.time)*10)%2===0 ? 1 : -1;
    const spread=side*(.78+life*.72)*mark.strength;
    const x=mark.x+spread*mark.acrossX, z=mark.z+spread*mark.acrossZ;
    const size=(.75+.7*life)*mark.strength;
    tuft.position.set(x,floor(x,z,time,variant)+size*(.22+.32*life),z);
    tuft.scale.set(2.55*size,1.05*size,1);
    tuft.material.opacity=.69*mark.strength*T.MathUtils.smoothstep(life,0,.12)*(1-life)**1.4;
  }
}

function showLanding(puffs, art, rider, time, variant, floor, surfaceSink = null, softGround = false) {
  const mark = rider.touchdown;
  const age = mark ? time-mark.time : Infinity;
  const swell=softGround ? 1.6 : 1;
  const puffLife=softGround ? .67 : .51;
  const press = T.MathUtils.smoothstep(age,0,.063*swell) * (1-T.MathUtils.smoothstep(age,.063*swell,.31*swell));
  const cushion = mark ? press*mark.strength : 0;
  const flex = Math.min(1,rider.crouch+(mark?.flex??0)*cushion)*(.17+.38*T.MathUtils.clamp(-rider.grade,0,.25));
  const fold = .085*cushion+flex+.13*(rider.spin?.tuck??0);
  art.root.position.y -= surfaceSink ?? .44*cushion;
  art.pivot.scale.set(1+.028*cushion,1-fold,1+.028*cushion);
  art.pivot.position.y = -art.height*.5*fold;
  puffs.visible = age<puffLife;
  if (!puffs.visible) return;

  const life = age/puffLife;
  const bloom = 1-Math.exp(-life*6.4);
  const opacity = Math.min(1,.26+life*8.5)*(1-life)**1.3;
  const rightX = Math.cos(mark.heading), rightZ = Math.sin(mark.heading);
  const drift = softGround ? cloudPressDrift(time,mark,RIDGE_CLOUD_PRESS) : age*(.17-.08*life);
  for (let i=0;i<landingTufts.length;i++) {
    const [side, aft, alpha, size] = landingTufts[i];
    const tuft = puffs.children[i];
    const spread = side * (1+bloom*(.58+.43*mark.strength)*swell);
    const trail = aft + .68*bloom;
    const x = mark.x + rightX*spread - rightZ*trail + mark.vx*drift;
    const z = mark.z + rightZ*spread + rightX*trail + mark.vz*drift;
    const height = (.75+1.2*bloom)*size*(.75+.25*mark.strength);
    tuft.position.set(x,floor(x,z,time,variant)+height*.49,z);
    tuft.scale.set((2.1+2.3*bloom*swell)*size,height,1);
    tuft.material.opacity=alpha*opacity*(.64+.36*mark.strength);
  }
}

// Keep the contact edge on the actual slope while the rider tips over it.
const fallRotation=new T.Quaternion(), fallNormal=new T.Vector3(), fallCorner=new T.Vector3();
const fallEuler=new T.Euler(0,0,0,'ZXY'), standingDeck=new T.Quaternion(), downDeck=new T.Quaternion();
const localX=new T.Vector3(1,0,0),localY=new T.Vector3(0,1,0),localZ=new T.Vector3(0,0,1);
const tumbleAxis=new T.Vector3(), tumbleRotation=new T.Quaternion(), tumbleRest=new T.Quaternion();
const fallAxisRotation=new T.Quaternion(),bodyNormal=new T.Vector3(),bodyPoint=new T.Vector3();
function turnDeck(q,axis,angle){q.multiply(fallAxisRotation.setFromAxisAngle(axis,angle));}
function showFallingDeck(skate,rider,time){
  const fall=rider.boardActions.fall,age=time-fall.time,rise=standUpProgress(fall,time);
  standingDeck.copy(skate.quaternion);
  const yaw=fall.yaw??-rider.boardActions.spin.stance;
  const side=fall.edge || (Math.sin(yaw)<0 ? -1 : 1);
  const end=fall.end || Math.sign(fall.angle);
  const catchWeight=T.MathUtils.smoothstep(age,0,.24);
  const q=skate.quaternion;
  q.setFromEuler(fallEuler.set(fall.pitch??rider.pitch,0,fall.roll??rider.roll,'ZXY'));
  turnDeck(q,localY,yaw);
  turnDeck(q,localX,fall.angle+end*.43*catchWeight);
  turnDeck(q,localZ,-side*(fall.edge ? .64 : .22)*catchWeight);
  // The initial pitch over the caught end rolls onto a hip. Both feet
  // remain on the board as its edge and the body share the load.
  downDeck.setFromEuler(fallEuler.set(rider.pitch,0,rider.roll,'ZXY'));
  turnDeck(downDeck,localY,yaw);
  turnDeck(downDeck,localX,end*.20);
  turnDeck(downDeck,localZ,-side*1.95);
  q.slerp(downDeck,T.MathUtils.smoothstep(age,.15,.55));
  if(fall.rollAngle>0){
    tumbleAxis.set(fall.axisX,fall.axisY,fall.axisZ).applyAxisAngle(localY,rider.heading);
    tumbleRotation.setFromAxisAngle(tumbleAxis,fall.rollAngle);
    // If the uphill slope arrests a roll mid-turn, settle onto the hip.
    if(fall.settledAt!=null)tumbleRotation.slerp(tumbleRest,T.MathUtils.smoothstep(time-fall.settledAt,0,.38));
    q.premultiply(tumbleRotation);
  }
  q.slerp(standingDeck,T.MathUtils.smoothstep(rise,.18,.78));
}

const palmRay=new T.Raycaster(), palmCenter=new T.Vector3(), palmRest=new T.Vector3(), palmToward=new T.Vector3();
const palmHit=[],palmRadius=new T.Vector3(),palmTarget=new T.Vector3(),palmTurn=new T.Quaternion(),palmIdentity=new T.Quaternion();

// Turn the palm around the skin, keeping the same attachment on every pose.
function placePalmOnBody(art,joint,toward,weight){
  const body=art.actionRig.model.userData.body,hand=joint.hand;
  body.updateWorldMatrix(true,false);
  if(!body.geometry.boundingSphere)body.geometry.computeBoundingSphere();
  const bounds=body.geometry.boundingSphere;
  palmCenter.copy(bounds.center).applyMatrix4(body.matrixWorld);
  hand.getWorldPosition(palmRest).sub(palmCenter);
  const from=palmRest.normalize();
  palmTurn.setFromUnitVectors(from,toward);
  palmToward.copy(from).applyQuaternion(palmIdentity.identity().slerp(palmTurn,weight)).normalize();
  const radius=bounds.radius*body.getWorldScale(palmRadius).length()+1;
  palmRay.ray.origin.copy(palmCenter).addScaledVector(palmToward,radius);
  palmRay.ray.direction.copy(palmToward).negate();
  palmHit.length=0;palmRay.intersectObject(body,false,palmHit);
  if(!palmHit.length)return;
  hand.getWorldScale(palmRadius);
  palmTarget.copy(palmHit[0].point).addScaledVector(palmToward,Math.min(palmRadius.x,palmRadius.y,palmRadius.z)*.38);
  hand.position.lerp(hand.parent.worldToLocal(palmTarget),T.MathUtils.smoothstep(weight,0,.25));
}

// Raycast the same curved skin the brushing palm follows. Store the three
// pieces in body space so the cloud clings through the roll and the rise.
const shoulderTufts=[
  {height:.78,front:.37,size:.43,delay:0,travel:.91,lift:.64},
  {height:.69,front:.12,size:.29,delay:.055,travel:1.18,lift:.44},
  {height:.97,front:.59,size:.25,delay:.105,travel:.75,lift:.83}
];
function makeShoulderCloud(scene,art,texture,mist){
  const {model,hands}=art.actionRig, body=model.userData.body;
  if(!hands.length)return null;
  if(!body.geometry.boundingSphere)body.geometry.computeBoundingSphere();
  const cloud=new T.Group();
  scene.add(cloud);
  const anchors=hands.map(joint=>{
    const sign=Math.sign(joint.rest.x)||1;
    const center=body.localToWorld(body.geometry.boundingSphere.center.clone());
    return shoulderTufts.map(tuft=>{
      const n=new T.Vector3(sign,tuft.height,tuft.front).transformDirection(model.matrixWorld);
      palmRay.set(center.clone().addScaledVector(n,art.height*3),n.clone().negate());
      const hit=palmRay.intersectObject(body,false)[0];
      if(!hit)return null;
      const point=hit.point.clone().addScaledVector(n,art.height*.055);
      return {skin:body.worldToLocal(point.clone()),rest:art.root.worldToLocal(point.clone())};
    });
  });
  for(let i=0;i<shoulderTufts.length;i++){
    cloud.add(new T.Sprite(new T.SpriteMaterial({map:i===0?texture:mist,transparent:true,depthWrite:false,
      toneMapped:false,color:0xe0f4ff})));
  }
  cloud.visible=false;
  return {cloud,anchors};
}

const brushSlope=new T.Quaternion(), brushAngle=new T.Euler(0,0,0,'ZXY');
const brushOffset=new T.Vector3(), brushOut=new T.Vector3();
function brushingHand(art,fall){
  const index=art.actionRig.hands.findIndex(joint=>Math.sign(joint.rest.x)===fall.brushSide);
  return Math.max(0,index);
}
function showShoulderCloud(effect,art,rider,time){
  if(!effect)return;
  const {cloud,anchors}=effect, fall=rider.boardActions?.fall;
  const after=brushAge(fall,time), age=fall ? time-fall.time : -1;
  cloud.visible=age>.22 && after<BRUSH_END;
  if(!cloud.visible)return;
  const index=brushingHand(art,fall);
  const sign=Math.sign(art.actionRig.hands[index].rest.x)||1;
  const body=art.actionRig.model.userData.body, mark=fall.brushed;
  if(mark){
    brushSlope.setFromEuler(brushAngle.set(mark.pitch,0,mark.roll,'ZXY'));
    brushSlope.multiply(fallAxisRotation.setFromAxisAngle(localY,-mark.yaw));
    brushSlope.premultiply(fallAxisRotation.setFromAxisAngle(localY,-mark.heading));
    // Across the shoulder, towards its outside and back, in the direction
    // of the palm. Once airborne each tuft carries a little board velocity.
    brushOut.set(-.85,.18,-sign*.54).applyQuaternion(brushSlope);
  }
  const step=T.MathUtils.smoothstep, gathered=step(age,.22,.53);
  for(let i=0;i<shoulderTufts.length;i++){
    const tuft=shoulderTufts[i],sprite=cloud.children[i],anchor=anchors[index][i];
    const t=mark ? time-mark.time-tuft.delay : -1;
    const fade=1-step(t,.34,.81);
    sprite.visible=Boolean(anchor && fade>.001);
    if(!sprite.visible)continue;
    body.localToWorld(sprite.position.copy(anchor.skin));
    if(t>0){
      const drift=1-Math.exp(-3.4*t), span=art.height;
      brushOffset.copy(anchor.rest).applyQuaternion(brushSlope);
      sprite.position.sub(art.root.position).applyAxisAngle(localY,rider.heading-mark.heading);
      sprite.position.lerp(brushOffset,step(t,.13,.58));
      const carry=tuft.delay+drift*.27;
      sprite.position.x+=mark.x+mark.vx*carry;
      sprite.position.y+=mark.y+.06+mark.vy*carry;
      sprite.position.z+=mark.z+mark.vz*carry;
      sprite.position.addScaledVector(brushOut,span*tuft.travel*drift);
      sprite.position.y+=span*(tuft.lift*t-1.08*t*t);
    }
    const size=art.height*tuft.size*(.68+.32*gathered)*(1-.33*step(t,.12,.81));
    sprite.scale.set(size,size*.67,1);
    sprite.material.opacity=fade*gathered;
    sprite.material.rotation=sign*(i*.17-.16+.55*step(t,0,.81));
  }
}

const handDirection=new T.Vector3(), restingNormal=new T.Vector3(), faceForward=new T.Vector3();
function showFallActions(art,rider,game,floor,partner=false){
  const fall=rider.boardActions.fall, age=game.time-fall.time, rise=standUpProgress(fall,game.time);
  const after=brushAge(fall,game.time), step=T.MathUtils.smoothstep;
  const side=fall.edge || (Math.sin(fall.yaw??0)<0 ? -1 : 1);
  const restAge=fall.turns ? game.time-(fall.settledAt??game.time) : age;
  const tuck=fall.turns ? step(age,0,.18)*(1-step(restAge,0,.37)) : 0;
  const look=step(restAge,fall.turns ? .31 : .63,fall.turns ? .60 : .91)*(1-step(rise,.44,.83));
  const brace=step(restAge,fall.turns ? .53 : .87,fall.turns ? .83 : 1.24)*(1-step(rise,.27,.67));
  const crouch=step(rise,.02,.29)*(1-step(rise,.66,1));
  // The deck comes under the feet first. The upper body stays folded over the
  // planted hand, then extends once the board is supporting the weight.
  const glance=step(after,.01,.20)*(1-step(after,.39,.70));
  const shake=glance-.62*step(after,.32,.53)*(1-step(after,.57,.86));
  const pivot=art.pivot;
  if(partner && rise<.7){
    // Turn the cheek outward when the caught edge would leave the face pressed into the cloud.
    const {x,z}=rider,t=game.time,seed=game.variant,d=.4;
    restingNormal.set(floor(x-d,z,t,seed)-floor(x+d,z,t,seed),2*d,
      floor(x,z-d,t,seed)-floor(x,z+d,t,seed)).normalize();
    const model=art.actionRig.model;
    model.updateWorldMatrix(true,false);
    faceForward.set(0,0,1).transformDirection(model.matrixWorld);
    const intoCloud=-faceForward.dot(restingNormal);
    pivot.rotateY(side*1.50*step(intoCloud,.08,.72)*step(restAge,.08,.45)*(1-step(rise,.24,.70)));
  }
  pivot.rotateOnWorldAxis(localX,.22*look);
  pivot.rotateOnWorldAxis(localZ,-side*(.16*brace+.32*crouch)+.16*shake);
  pivot.rotateY(side*.25*look-(fall.brushSide??side)*.40*shake);
  pivot.rotateX(.19*glance);
  const lower=.13*tuck+.12*brace+.22*crouch+.06*Math.abs(shake);
  pivot.scale.y-=lower;
  pivot.position.y-=art.height*.5*lower;
  const hands=art.actionRig.hands;
  const joint=hands[side<0 && hands.length>1 ? 1 : 0];
  if(joint && brace>0){
    const d=.32,{x,z}=rider,t=game.time,seed=game.variant;
    handDirection.set((floor(x+d,z,t,seed)-floor(x-d,z,t,seed))/(2*d),-1,
      (floor(x,z+d,t,seed)-floor(x,z-d,t,seed))/(2*d)).normalize();
    placePalmOnBody(art,joint,handDirection,brace);
  }
  const brushing=hands[brushingHand(art,fall)];
  if(brushing && after>=0){
    const brush=step(after,.04,.25)*(1-step(after,.60,.86));
    if(brush>0){
      // Lift to the shoulder, then sweep down its outside in one stroke.
      const sweep=step(after,.29,.53);
      art.actionRig.model.updateWorldMatrix(true,false);
      handDirection.set(Math.sign(brushing.rest.x)||1,.99-1.18*sweep,.68-1.53*sweep)
        .transformDirection(art.actionRig.model.matrixWorld);
      placePalmOnBody(art,brushing,handDirection,brush);
      brushing.hand.rotation.z=brushing.roll+fall.brushSide*.42*shake;
    }
  }
  return brace>0 ? joint?.hand : null;
}

function supportFallenBoard(art,rider,game,floor,rise,hand){
  const {x,z}=rider, t=game.time, seed=game.variant, d=.35;
  const dx=(floor(x+d,z,t,seed)-floor(x-d,z,t,seed))/(2*d);
  const dz=(floor(x,z+d,t,seed)-floor(x,z-d,t,seed))/(2*d);
  fallRotation.multiplyQuaternions(art.facing.quaternion,art.skate.quaternion);
  fallNormal.set(-dx,1,-dz).applyQuaternion(fallRotation.invert());
  const support=deckSupportPoint(fallNormal.x,fallNormal.y,fallNormal.z);
  fallCorner.set(support.x,support.y,support.z).applyQuaternion(fallRotation.invert());
  const deckY=floor(x+fallCorner.x,z+fallCorner.z,t,seed)-fallCorner.y;
  // Measure the posed character itself. The surface under its shoulder can
  // be at a different height from the surface under the caught edge.
  const body=art.actionRig.model.userData.body;
  body.updateWorldMatrix(true,false);
  const m=body.matrixWorld.elements;
  bodyNormal.set(m[1]-dx*m[0]-dz*m[2],m[5]-dx*m[4]-dz*m[6],m[9]-dx*m[8]-dz*m[10]);
  const points=body.geometry.attributes.position;
  let low=Infinity,index=0;
  for(let i=0;i<points.count;i++){
    const height=bodyNormal.x*points.getX(i)+bodyNormal.y*points.getY(i)+bodyNormal.z*points.getZ(i);
    if(height<low){low=height;index=i;}
  }
  bodyPoint.fromBufferAttribute(points,index).applyMatrix4(body.matrixWorld);
  const bodyY=art.root.position.y+floor(bodyPoint.x,bodyPoint.z,t,seed)-bodyPoint.y;
  let contactY=Math.max(deckY,bodyY);
  if(hand){
    hand.getWorldPosition(bodyPoint);
    const m=hand.matrixWorld.elements;
    const radius=Math.hypot(m[1]-dx*m[0]-dz*m[2],m[5]-dx*m[4]-dz*m[6],m[9]-dx*m[8]-dz*m[10]);
    contactY=Math.max(contactY,art.root.position.y+floor(bodyPoint.x,bodyPoint.z,t,seed)+radius-bodyPoint.y);
  }
  art.root.position.y=T.MathUtils.lerp(contactY,art.root.position.y,T.MathUtils.smoothstep(rise,.90,1));
}

function landingHeadingOffset(rider,time) {
  const mark=rider.touchdown;
  return mark?.rolloutTurn ? mark.rolloutTurn*(1-T.MathUtils.smoothstep(time-mark.time,0,.22)) : 0;
}

function verticalFootRadius(foot){
  foot.updateWorldMatrix(true,false);
  const m=foot.matrixWorld.elements;
  return Math.hypot(m[1],m[5],m[9]);
}

function clearDeck(art){
  const {model,support,supportMatrix,point}=art.actionRig, body=model.userData.body;
  body.updateWorldMatrix(true,false);
  art.skate.updateWorldMatrix(true,false);
  supportMatrix.copy(art.skate.matrixWorld).invert().multiply(body.matrixWorld);
  let minimum=Infinity;
  for(const contour of support){
    point.copy(contour).applyMatrix4(supportMatrix);
    if(Math.abs(point.x)<=.99 && Math.abs(point.z)<=2.1)minimum=Math.min(minimum,point.y);
  }
  art.pivot.position.y+=Math.max(0,BOARD_DECK+.025-minimum);
}

function showBoardActions(art,rider,game,floor,turn,spinPose) {
  const {time,variant,paired}=game;
  const isPartner=paired && rider===game.partner;
  const pair=isPartner ? game.contest : null;
  const action=rider.boardActions;
  if(!action) return;
  const {model,stance,hands,point,offset}=art.actionRig;
  const sign=action.grabSide??1;
  for(const joint of hands){joint.hand.position.copy(joint.rest);joint.hand.rotation.z=joint.roll;}
  const grip=hands[sign<0?1:0];
  const {skate,pivot,feet}=art;
  const grab=grip?action.grab:0;
  const full=turn?.turns>=2;
  const lead=spinPose*(1-grab*.84);
  // The monster's face is part of its body. Open the shoulders slightly
  // toward the downhill end, including when the tail leads after a 180.
  const prepare=pair?.partnerPose??0;
  const step=T.MathUtils.smoothstep;
  const start=paired ? game.contest : null;
  const launchAge=time-(start?.launchAt??Infinity);
  const playerLed=start?.launchAt!=null && start.nodAt==null;
  const gaze=pair ? 1-step(launchAge,playerLed ? .28 : 0,playerLed ? .52 : .20) : 0;
  const cue=playerLed && !isPartner ? step(launchAge,.035,.30)*(1-step(launchAge,.43,.84)) : 0;
  let look=.25*Math.cos(action.spin.yaw)*(1-.8*grab);
  if(gaze>0){
    skate.worldToLocal(point.set(game.player.x,rider.y,game.player.z));
    const toward=T.MathUtils.clamp(Math.atan2(-point.z,point.x),-.35,.35);
    look=T.MathUtils.lerp(look,toward,gaze);
  }
  const nodAge=time-(pair?.nodAt??Infinity);
  const nod=.26*T.MathUtils.smoothstep(nodAge,0,.15)*(1-T.MathUtils.smoothstep(nodAge,.17,.37));
  pivot.rotation.set(.39*grab*sign + (full ? .20 : .09)*lead,
    boardStanceYaw + look - (paired ? action.twist*.96 : 0),
    -.16*grab + (turn?.direction??0)*.16*lead,'ZXY');
  const fold=Math.max(0,pivot.scale.y-.62)*grab+(full ? .14 : .055)*lead+.20*prepare;
  pivot.rotateOnWorldAxis(art.actionRig.pitchAxis,-.13*prepare);
  pivot.scale.y-=fold;
  pivot.position.y-=art.height*.5*fold;
  if(grip)grip.hand.rotation.z=grip.roll+grab*.28*sign;
  const kick=action.kickAge;
  const pushPose=rider.air ? 0
    : T.MathUtils.smoothstep(kick,.035,.20)*(1-T.MathUtils.smoothstep(kick,.45,.68));
  // Signal over the trailing shoulder. Keep the planted stance and let the
  // free foot make a short push while the hand is raised.
  const signalingPush=playerLed && !isPartner ? 1-step(launchAge,.48,.84) : 0;
  const extend=art.actionRig.canStep ? pushPose*(1-.45*signalingPush) : 0;
  const pump=art.actionRig.canStep ? 0 : pushPose;
  pivot.rotation.x+=.16*pump;
  pivot.position.y-=.085*pump;
  const plant=extend*T.MathUtils.smoothstep(kick,.18,.27)*(1-T.MathUtils.smoothstep(kick,.38,.47));
  const pushThrough=T.MathUtils.smoothstep(kick,.20,.45);
  const stepTilt=1.10*plant;
  pivot.position.y+=.11*grab-art.actionRig.restDrop*(1-grab*.7)-.20*plant;
  pivot.position.x=.56*extend+.25*grab;
  pivot.position.z=(-.12+.23*pushThrough)*extend+.11*plant-.19*prepare;
  pivot.rotation.x+=.25*plant;
  pivot.rotation.y+=.34*extend*(1-signalingPush);
  pivot.rotation.z-=.40*plant;
  if(nod>0){
    pivot.rotateX(nod);
    pivot.position.y-=.25*nod;
  }
  const mark=rider.touchdown, balance=!rider.air && mark?.balance;
  const age=balance ? time-mark.time : Infinity;
  const catching=age>=0 && age<.84;
  if(catching){
    const step=T.MathUtils.smoothstep;
    const sink=step(age,0,.12)*(1-step(age,.21,.72));
    const counter=sink-.28*step(age,.23,.42)*(1-step(age,.42,.84));
    // Lower the body over the planted soles, then counter the loaded edge.
    pivot.scale.y-=.13*sink;
    pivot.position.y-=art.height*.5*.13*sink;
    pivot.rotation.x-=balance.end*.23*counter;
    pivot.rotation.z+=balance.side*.25*counter;
    pivot.position.x-=balance.side*.12*counter;
    pivot.position.z-=balance.end*.12*counter;
    for(const joint of hands)joint.hand.rotation.z+=Math.sign(joint.rest.x)*.22*sink;
  }
  if(catching || pushPose>0 || nod>0 || art.actionRig.restDrop>0)clearDeck(art);
  for(let i=0;i<feet.length;i++){
    const [foot]=feet[i];
    const placement=stance[i];
    foot.position.copy(placement.rest);
    foot.rotation.set(0,placement.yaw,0,'YXZ');
    // As the shoulders dip to the rail, the unweighted foot rolls onto its
    // edge. Its sole keeps contact while its upper surface follows the body.
    const oppositeShoulder=placement.rear !== (sign>0);
    const ankleTilt=oppositeShoulder ? .53*grab : 0;
    if(ankleTilt){
      foot.rotateZ(-sign*ankleTilt);
      foot.position.y+=Math.hypot(foot.scale.y*Math.cos(ankleTilt),foot.scale.x*Math.sin(ankleTilt))-foot.scale.y;
    }
    if(!placement.rear && extend>0){
      const heelLift=.79*plant;
      foot.rotateX(heelLift);
      foot.position.y+=Math.hypot(foot.scale.y*Math.cos(heelLift),foot.scale.z*Math.sin(heelLift))-foot.scale.y;
    }
    if(placement.rear && extend>0){
      foot.position.x+=(1.38-foot.position.x)*extend;
      foot.position.z+=extend*T.MathUtils.lerp(-.30,-.02,pushThrough);
      foot.position.y+=.10*extend*(1-plant);
      foot.rotation.y+=.47*extend;
      foot.rotateX(stepTilt);
      if(plant>0){
        skate.localToWorld(point.copy(foot.position));
        const cloud=floor(point.x,point.z,time,variant);
        point.y=T.MathUtils.lerp(point.y,cloud+verticalFootRadius(foot),plant);
        foot.position.copy(skate.worldToLocal(point));
      }
    }
  }
  if(cue>0){
    const palm=hands.find(joint=>joint.rest.x<0);
    if(palm){
      model.updateWorldMatrix(true,false);
      handDirection.set(-.84,.86,-.86).transformDirection(model.matrixWorld);
      placePalmOnBody(art,palm,handDirection,cue*(1-grab));
    }
  }
  if(grab>.01){
    const {hand}=grip;
    skate.worldToLocal(hand.getWorldPosition(point));
    // Bring the grip along the rounded shoulder of the deck so the palm
    // can touch it while remaining against the body throughout the tuck.
    const alongEdge=sign*T.MathUtils.clamp(sign*point.z,.65,sign>0 ? .94 : 1.52);
    offset.set(sign>0 ? .81 : .89,.629,alongEdge).sub(point).clampLength(0,.34);
    point.addScaledVector(offset,T.MathUtils.smoothstep(grab,.36,.98));
    hand.position.copy(model.worldToLocal(skate.localToWorld(point)));
  }
}

// The isolated operation guide uses the same fitted feet, grip sockets and board as the course.
export function createLessonRider(parent,index,companionSave){
  const art=makeRider(parent,index,true,3.45,true,true,true,companionSave);
  const action={spin:{yaw:0},kickAge:10,twist:0,grab:0,grabSide:1};
  const rider={boardActions:action,air:false,heading:0};
  const stage={paired:true,contest:{},player:rider,time:0};
  return {
    root:art.root,
    pose(p,time,floor){
      stage.time=time;
      Object.assign(action,{kickAge:p.kick,twist:p.twist,grab:p.grip,grabSide:p.side});
      action.spin.yaw=-p.yaw;
      rider.air=p.height>.01;
      rider.heading=p.heading;
      art.root.position.set(p.x,floor(p.x,p.z)+.06+p.height,p.z);
      art.facing.rotation.y=-p.heading;
      art.skate.rotation.set(p.trim,p.yaw+.76*p.twist,.17*p.twist+.34*p.grip*p.side,'ZXY');
      art.skate.rotateX(p.flip);
      // Rotate the board and rider around their shared airborne centre.
      const centre=art.height*.45;
      art.skate.position.set(0,-centre,0).applyQuaternion(art.skate.quaternion);
      art.skate.position.y+=centre;
      art.hinge.position.set(0,art.height*.5+BOARD_DECK,0).applyQuaternion(art.skate.quaternion).add(art.skate.position);
      art.hinge.quaternion.copy(art.skate.quaternion);
      art.pivot.scale.set(1,1-.21*p.crouch,1);
      art.pivot.position.set(0,-art.height*.105*p.crouch,0);
      showBoardActions(art,rider,stage,floor,null,0);
    }
  };
}

function createRenderer(canvas) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.55));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.14;
  return renderer;
}

export function createView(canvas, mode, variableWaves = false, freeSteer = false, layout = '', renderer = createRenderer(canvas), actions = false, paired = false, companionSave) {
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xb2d5fc,.0036);
  const camera = new T.PerspectiveCamera(52,1,.3,880);
  const sunlight = new T.DirectionalLight(0xffdfab,2.55);
  sunlight.position.set(-46,75,-67);
  const fillLight=new T.HemisphereLight(0xe8faff,0x6c9ee2,1.91);
  scene.add(fillLight,sunlight);
  const wind = layout==='halfpipe-wind';
  const rebound = layout==='halfpipe-rebound';
  const fork = layout==='halfpipe-fork';
  const slopeWind = layout==='slopestyle-wind';
  const slopeLines = layout==='slopestyle-lines' || slopeWind;
  const slopeRidges = layout==='slopestyle-ridges';
  const cloudStyle = wind || rebound || fork || slopeLines || slopeRidges;
  const clockSky=mode==='surf' && layout.startsWith('slopestyle');
  const skyUniforms=clockSky ? {
    top:{value:new T.Color()}, horizon:{value:new T.Color()}, sun:{value:new T.Color()},
    sunDir:{value:new T.Vector3()}, dusk:{value:0}, night:{value:0}, time:{value:0}
  } : null;
  const backdrop=clockSky ? createScenicSky({uniforms:skyUniforms,radius:650,cloudSea:true}) : null;
  const dome=backdrop?.sky ?? sky(cloudStyle);
  dome.renderOrder = -10;
  if(backdrop)dome.material.toneMapped=false;
  scene.add(dome);
  const bankTexture = billowTexture();
  const bankMap=cloudStyle ? cumulusTexture() : bankTexture;
  const banks = new T.Group();
  scene.add(banks);
  for (let i=0;i<30;i++) {
    const cloud = new T.Sprite(new T.SpriteMaterial({map:bankMap,color:i%3 ? 0xe0e8fa : 0xffe5d7,transparent:true,opacity:.83,depthWrite:false}));
    const a = i * 2.39996;
    const distance = 130 + (i % 7) * 28;
    cloud.scale.set(88 + (i%5)*19,22 + (i%4)*10,1);
    cloud.position.set(Math.cos(a)*distance,-18 + (i%5)*3.7,Math.sin(a)*distance);
    banks.add(cloud);
  }
  if(cloudStyle){
    for(let i=0;i<banks.children.length;i++){
      const cloud=banks.children[i];
      const side=i%2 ? 1 : -1;
      const band=Math.floor(i/2);
      cloud.position.set(side*(139+(band%3)*48),9+(band%4)*4.8,213-band*63);
      cloud.scale.set(64+(band%5)*11,34+(band%4)*8,1);
      cloud.material.color.setHex(band%3===0 ? 0xf2e4ff : 0xe1efff);
      cloud.material.opacity=.82;
      cloud.material.toneMapped=false;
      cloud.userData.windStart=cloud.position.clone();
    }
  }
  const waveVapour=[];
  if(wind || rebound || slopeWind || slopeRidges){
    for(let i=0;i<(wind?18:slopeRidges?12:slopeWind?9:5);i++){
      const wisp=new T.Sprite(new T.SpriteMaterial({
        map:bankMap, color:i%2?0xe8f1ff:0xfff5f5, transparent:true, depthWrite:false, toneMapped:false
      }));
      wisp.visible=false;
      scene.add(wisp);
      waveVapour.push(wisp);
    }
  }
  const presses=Array.from({length:4},()=>new T.Vector3());
  const reboundMarks=Array.from({length:4},()=>new T.Vector4());
  const headings=[0,0,0,0];
  const values = {presses:{value:presses},reboundMarks:{value:reboundMarks},returnHeading:{value:headings},
    riderPosition:{value:new T.Vector3()},cloudGrain:{value:cloudStyle?cloudGrainTexture():null},time:{value:0},variant:{value:0},activeSide:{value:0},depths:{value:new T.Vector2()}};
  if(clockSky)Object.assign(values,{
    horizon:skyUniforms.horizon, sunDir:skyUniforms.sunDir, night:skyUniforms.night, dusk:skyUniforms.dusk
  });
  const ridgeWidth=paired ? PAIR_COURSE_WIDTH : 1;
  const fieldWidth=paired ? 528 : 414;
  const field = freeSteer ? new T.PlaneGeometry(fieldWidth,414,cloudStyle?216:184,cloudStyle?216:184)
    : new T.PlaneGeometry(176,mode==='surf' ? 315 : 152,mode==='surf' ? 128 : 96,mode==='surf' ? 196 : 100);
  field.rotateX(-Math.PI / 2);
  const surface = add(scene,field,surfaceMaterial(mode,values,variableWaves && mode==='surf',freeSteer,layout,ridgeWidth,clockSky,paired));
  const surfFloor = slopeRidges ? (paired ? pairRidgeHeight : slopestyleRidgeHeight) : slopeWind ? slopestyleWindHeight : slopeLines ? slopestyleLinesHeight : fork ? valleyForkHeight : wind ? windHalfpipeHeight : rebound ? reboundHalfpipeHeight : layout==='halfpipe-line' ? halfpipeLineHeight : layout==='halfpipe-spin' ? halfpipeSpinHeight
    : layout==='halfpipe' ? halfpipeHeight : layout==='slopestyle' ? slopestyleHeight
    : layout==='moguls' ? mogulsHeight : openWaveHeight;
  surface.frustumCulled=false;

  const actors = Array.from({length:mode==='petanque' ? 4 : 2},(_,i)=>makeRider(scene,i,mode==='surf',mode==='petanque' ? 3.7 : 3.25,freeSteer,actions,paired,companionSave));
  const ridersTouch=paired?makeRiderContact(actors):null;
  const shadows = actors.map(()=>makeShadow(scene,1.42,0x173b83));
  const landingPuffs = freeSteer ? actors.map(()=>makeLandingPuffs(scene,bankTexture)) : [];
  const fallTrails=actions ? actors.map(()=>makeLandingPuffs(scene,bankTexture)) : [];
  const shoulderClouds=actions ? actors.map(art=>makeShoulderCloud(scene,art,bankMap,bankTexture)) : [];
  const jack = mode==='petanque' ? makeBall(scene,.59,0xffbb42,true) : null;
  const balls = [];
  const dots = [];
  const focus = new T.Vector3(), where = new T.Vector3();
  let finishCameraGame=null, finishCameraSide=0;
  const marker = mode==='petanque' ? add(scene,new T.RingGeometry(1.11,1.34,48),new T.MeshBasicMaterial({
    color:0xffd56f,transparent:true,opacity:.9,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3
  })) : null;
  if (marker) marker.rotation.x=-Math.PI/2;
  const jackRing = mode==='petanque' ? add(scene,new T.RingGeometry(.90,1.05,40),new T.MeshBasicMaterial({
    color:0xd89119,transparent:true,opacity:.76,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3
  })) : null;
  if (jackRing) jackRing.rotation.x=-Math.PI/2;
  const skyClouds=clockSky ? [...banks.children,...waveVapour,...[...landingPuffs,...fallTrails].flatMap(group=>group.children)]
    .map(cloud=>({material:cloud.material,original:cloud.material.color.clone()})) : [];
  let previousClock=-Infinity;
  if(clockSky)updateClockSky();

  function updateClockSky(now=Date.now()){
    if(Math.abs(now-previousClock)<10000)return;
    previousClock=now;
    const date=new Date(now), lighting=skyMapLighting(date), {dusk}=eveningLight(date);
    const {night}=lighting;
    skyUniforms.top.value.copy(lighting.top);
    skyUniforms.horizon.value.copy(lighting.horizon);
    skyUniforms.sun.value.copy(lighting.sun);
    skyUniforms.sunDir.value.copy(lighting.direction);
    skyUniforms.night.value=night;
    skyUniforms.dusk.value=dusk;
    scene.fog.color.copy(lighting.horizon);
    fillLight.color.setHex(0xe8faff).lerp(lighting.horizon,night*.42);
    fillLight.intensity=T.MathUtils.lerp(1.91,1.42,night);
    sunlight.color.copy(lighting.sun);
    sunlight.intensity=T.MathUtils.lerp(2.55,.96,night);
    sunlight.position.copy(lighting.direction).multiplyScalar(106);
    const red=1-night*.63, green=1-night*.52-dusk*.16, blue=1-night*.31-dusk*.27;
    for(const {material,original} of skyClouds){
      material.color.setRGB(original.r*red,original.g*green,original.b*blue);
    }
  }

  const padSpot = [0,0,0,0];
  const ribbon = new T.Group();
  scene.add(ribbon);
  if (mode==='surf') {
    const texture = billowTexture();
    const wakeMat = new T.SpriteMaterial({map:texture, color:0xcafafe,transparent:true,opacity:.36,depthWrite:false});
    for(let i=0;i<12;i++){
      const puff=new T.Sprite(wakeMat.clone());
      puff.scale.set(2.7,.84,1);
      puff.visible=false;
      ribbon.add(puff);
    }
  }
  let first = true, lastPuff = -1, wakeIndex = 0;
  const wakeTimes = Array(12).fill(-12);
  let courseRound = 0;
  let aimed = null;
  let aimedTime = -1;

  function assembleCourt(game, frame) {
    const phase = game.phase;
    const throwing = phase==='aim' || phase==='cpu';
    for (let i=0;i<actors.length;i++) {
      const a=actors[i], center=throwing && turnOwner(game)===i;
      const sideline=(i%2?1:-1)*(i<2?6.8:12.3);
      padSpot[i]+=(Number(center)-padSpot[i])*(1-Math.exp(-frame*8.3));
      const x=sideline*(1-padSpot[i]), z=throwZ+4.1*(1-padSpot[i]);
      a.root.position.set(x,court(x,z)+(i===0 ? game.jump : 0),z);
      a.facing.rotation.y=Math.PI-(i===0 ? game.angle : game.move?.angle ?? 0);
      shadows[i].position.set(x,court(x,z)+.055,z);
    }
    for(let i=balls.length;i<game.balls.length;i++){
      const owner=game.balls[i].owner;
      balls.push(makeBall(scene,1.02,owner<2 ? palette[0] : palette[2],false));
    }
    for(let i=0;i<balls.length;i++){
      const b=game.balls[i], art=balls[i];
      art.visible=!!b;
      if(!b)continue;
      art.children[0].material.color.setHex(b.owner<2 ? palette[0] : palette[2]);
      art.children[0].material.emissive.copy(art.children[0].material.color);
      art.position.set(b.x,b.y,b.z);
      art.rotation.x+=b.vz*frame*.66;
      art.rotation.z-=b.vx*frame*.66;
    }
    jack.position.set(game.jack.x,game.jack.y,game.jack.z);
    jackRing.position.set(game.jack.x,court(game.jack.x,game.jack.z)+.088,game.jack.z);
    const leader=game.phase !== 'rolling' && game.balls.length ? nearestBalls(game)[0]?.b : null;
    marker.visible=!!leader;
    if(leader)marker.position.set(leader.x,court(leader.x,leader.z)+.08,leader.z);
    if (phase==='aim' && (game.time > aimedTime+.035 || game.time < aimedTime)) {
      aimed=aimPreview(game);
      aimedTime=game.time;
      while (dots.length<aimed.length) {
        dots.push(add(scene,new T.SphereGeometry(.164,7,5),new T.MeshBasicMaterial({color:0xffd36c})));
      }
    }
    dots.forEach((dot,i)=>{
      dot.visible=phase==='aim' && !!aimed?.[i];
      if (dot.visible) dot.position.set(...aimed[i]);
    });
    const live=phase==='rolling' ? game.balls.at(-1) : null;
    focus.set(game.jack.x*.3,1.2,3.8);
    if(live){focus.x+=live.x*.17;focus.z+=(live.z-5)*.22;}
    const narrow=camera.aspect<.82;
    where.set(focus.x+(narrow ? 1 : 12),narrow ? 48 : 45,focus.z+(narrow ? 57 : 45));
  }

  function assembleJump(game) {
    values.depths.value.set(...game.jumpers.map(p=>p.depth));
    values.activeSide.value=game.active;
    for(let i=0;i<actors.length;i++){
      const p=game.jumpers[i], art=actors[i];
      art.root.position.set(p.x,p.y,p.z);
      art.facing.rotation.y=i ? -.26 : .26;
      art.hinge.rotation.x=-p.angle;
      art.pivot.scale.set(1+p.tuck*.11,1-p.tuck*.19,1+p.tuck*.11);
      for (const [foot, tilt] of art.feet) foot.rotation.x=tilt + p.tuck*.66;
      shadows[i].position.set(p.x,matHeight(game,p.x,p.z)+.063,p.z);
      shadows[i].material.opacity=.23*Math.exp(-Math.max(0,p.y-shadows[i].position.y)*.09);
    }
    focus.set(game.jumpers[game.active].x*.34,3.75,-1);
    const narrow=camera.aspect<.82;
    where.set(focus.x+(narrow ? 4.5 : 7.8),narrow ? 20 : 17,narrow ? 44 : 33);
  }

  function poseSurfRider(i,rider,game,cloudDip,landingFloor,displayContact=false){
    const art=actors[i];
    let visualDip=0;
    art.root.position.set(rider.x,rider.y+.06,rider.z);
    const settling=landingHeadingOffset(rider,game.time);
    art.facing.rotation.y=freeSteer ? settling-rider.heading : Math.atan2(-rider.vx,-rider.vz);
    const turn=rider.boardActions?.spin.flight?.turn;
    const spinPose=spinPoseWeight(turn);
    art.skate.rotation.set(rider.pitch,0,rider.roll,'ZXY');
    if(freeSteer){
      if(rider.spin) art.skate.rotateY(-rider.spin.angle);
      const contact=paired && rider.air ? 0 : slopeRidges && !rider.air ? 1 : 1-T.MathUtils.smoothstep(rider.y-rider.face,0,.9);
      const sink=cloudStyle ? cloudDip(rider.x,rider.z,game.time)*contact : null;
      visualDip=sink;
      if(slopeRidges && !rider.air && Math.abs(sink)>.02){
        const x=rider.x, z=rider.z, t=game.time;
        const dx=2*Math.sin(rider.heading), dz=-2*Math.cos(rider.heading);
        const pitchDip=(cloudDip(x-dx,z-dz,t)-cloudDip(x+dx,z+dz,t))*.25;
        const rollDip=(cloudDip(x+dz,z-dx,t)-cloudDip(x-dz,z+dx,t))*.25;
        art.skate.rotation.x=Math.atan(Math.tan(rider.pitch)+pitchDip);
        art.skate.rotation.z=Math.atan(Math.tan(rider.roll)+rollDip);
      }
      const fall=rider.boardActions?.fall;
      const falling=isBoardDown(rider,game.time);
      if(rider.boardActions){
        const pose=trickDeckPose(rider.boardActions,paired);
        art.skate.rotation.x+=pose.pitch;
        art.skate.rotation.z+=pose.roll;
        art.skate.rotateY(pose.yaw-settling);
        const residualPitch=pose.flip;
        if(!falling && ((rider.air && turn?.pitchDirection) || (paired && !rider.air && Math.abs(residualPitch)>.001))){
          art.skate.rotateX(residualPitch);
          if(!rider.air)art.root.position.y+=Math.max(0,deckClearanceForPitch(residualPitch)-.065);
        }
        if(falling)showFallingDeck(art.skate,rider,game.time);
      }
      art.hinge.position.set(0,art.height*.5+BOARD_DECK,0).applyQuaternion(art.skate.quaternion);
      art.hinge.quaternion.copy(art.skate.quaternion);
      showLanding(landingPuffs[i],art,rider,game.time,game.variant,landingFloor,sink,slopeRidges);
      if(displayContact && game.contest?.contactBeat!=null && !falling){
        // A soft squeeze anchored at the soles. The deck stays on its trajectory.
        const age=game.time-game.contest.contactBeat;
        const ease=T.MathUtils.smoothstep;
        const squeeze=.076*ease(age,0,.085)*(1-ease(age,.085,.30))
          +.012*ease(age,.30,.36)*(1-ease(age,.36,.47));
        art.pivot.scale.y-=squeeze;
        art.pivot.position.y-=art.height*.5*squeeze;
      }
      showBoardActions(art,rider,game,landingFloor,turn,spinPose);
      if(fall && !rider.air && brushAge(fall,game.time)<.86){
        const hand=showFallActions(art,rider,game,landingFloor,paired && i===1);
        if(falling)supportFallenBoard(art,rider,game,landingFloor,standUpProgress(fall,game.time),hand);
      }
      if(fallTrails[i])showFallTrail(fallTrails[i],fall,game.time,landingFloor,game.variant);
      showShoulderCloud(shoulderClouds[i],art,rider,game.time);
      showRiderFace(art.fallFace,fall,game.time,paired && i===0 ? finishExpression(game.contest,game.time) : 0);
    } else {
      art.hinge.position.y=art.height*.5+.32-Math.min(.23,rider.recovery*.34);
      art.hinge.rotation.x=rider.pitch*.45;
      art.hinge.rotation.z=rider.roll*.76;
    }
    if(!rider.boardActions)art.pivot.rotation.y=boardStanceYaw+.32*Math.cos(rider.spin?.angle??0);
    return visualDip;
  }

  function assembleSurf(game, frame,followPartner) {
    const people=[game.player,game.partner];
    const p=people[0];
    if(courseRound!==game.ride || lastPuff>game.time) {
      wakeTimes.fill(-12);
      lastPuff=-1;
      courseRound=game.ride;
    }
    values.variant.value=game.variant;
    values.riderPosition.value.set(p.x,p.y,p.z);
    const marks=game.cloudLandings;
    if(wind){
      const flow=windCloudFlow(game.time,game.variant);
      const nearby=Math.round((p.z-flow.z)/flow.period);
      for(let i=0;i<waveVapour.length;i++){
        const tuft=waveVapour[i], index=i%6, cycle=nearby+Math.floor(i/6)-1;
        const soft=index>=4;
        const along=[-24,-11,4,19,-11,9][index];
        const offsetX=[-4,-8,1,10,0,5][index];
        const z=flow.z+cycle*flow.period+(soft?64:0)+along;
        const x=flow.x+(soft?21:0)+along*.20+offsetX;
        const distance=Math.hypot(x-p.x,z-p.z);
        const strength=1-T.MathUtils.smoothstep(z,-183,-107);
        tuft.visible=distance<245&&strength>.025;
        if(!tuft.visible) continue;
        const feather=T.MathUtils.smoothstep(distance,9,34);
        tuft.material.opacity=strength*feather*(soft?.45:.67);
        tuft.position.set(x,windHalfpipeHeight(x,z,game.time,game.variant)+(soft?1.35:2.4),z);
        tuft.scale.set((soft?12:18)+(index%3)*2.8,(soft?5.4:8.3)+(index%3)*.95,1);
      }
    }
    if(slopeRidges){
      const progress=SLOPESTYLE_START-p.z;
      const ridges=paired?PAIR_RIDGES:SLOPESTYLE_RIDGES;
      const next=ridges.findIndex(wave=>wave.crest+36>progress);
      for(let i=0;i<waveVapour.length;i++){
        const tuft=waveVapour[i];
        const wave=next<0 ? null : ridges[next+Math.floor(i/4)];
        if(!wave){tuft.visible=false;continue;}
        const side=i%2?1:-1;
        const across=side*(29+(i%4>1?6:0))*ridgeWidth;
        const z=SLOPESTYLE_START-wave.crest+(i%4>1?-3:4);
        const x=across+ridgeDrift(SLOPESTYLE_START-z,game.time+.35,game.variant);
        const distance=Math.hypot(x-p.x,z-p.z);
        tuft.visible=distance<285;
        if(!tuft.visible) continue;
        const fade=T.MathUtils.smoothstep(distance,7,24)*(1-T.MathUtils.smoothstep(distance,225,285));
        tuft.position.set(x,surfFloor(x,z,game.time,game.variant)+1.8,z);
        tuft.scale.set(17+(i%4>1?4:0),7.2,1);
        tuft.material.opacity=fade*.58;
      }
    }
    if(slopeWind){
      for(let i=0;i<waveVapour.length;i++){
        const tuft=waveVapour[i], onShoulder=i<4;
        const s=onShoulder ? 117+i*3 : 152+(i-4)*10;
        const time=game.time, windNumber=game.variant;
        const center=onShoulder ? slopestyleCrestX(time,windNumber) : slopestyleLongX(s,time,windNumber);
        const x=center+(onShoulder ? [-13,-5,4,13][i] : 13+(i%2)*2.5);
        const z=SLOPESTYLE_START-s;
        const away=T.MathUtils.smoothstep(Math.hypot(x-p.x,z-p.z),7,24);
        tuft.visible=away>.02;
        if(!tuft.visible) continue;
        tuft.position.set(x,surfFloor(x,z,time,windNumber)+1.65,z);
        tuft.scale.set(onShoulder?17:13,onShoulder?6.9:5.4,1);
        tuft.material.opacity=away*(onShoulder?.64:.49);
      }
    }
    if(rebound){
      const mark=marks.findLast(mark=>mark.returning && game.time-mark.time>.31);
      const age=mark?game.time-mark.time:0;
      const bloom=T.MathUtils.smoothstep(age,.34,.72)*(1-T.MathUtils.smoothstep(age,1.19,1.61));
      for(let i=0;i<waveVapour.length;i++){
        const tuft=waveVapour[i];
        tuft.visible=bloom>.025;
        if(!tuft.visible) continue;
        const forward=reboundFront(age)-(i%2)*3.3;
        const side=11*age+(i-2)*6.7;
        const sin=Math.sin(mark.heading), cos=Math.cos(mark.heading);
        const x=mark.x+forward*sin+side*cos, z=mark.z-forward*cos+side*sin;
        const near=T.MathUtils.smoothstep(Math.hypot(x-p.x,z-p.z),4,17);
        tuft.position.set(x,reboundHalfpipeHeight(x,z,game.time,game.variant,marks)+1.35,z);
        tuft.scale.set(13+(i%2)*4.2,5.0+(i%2)*1.3,1);
        tuft.material.opacity=bloom*near*(i===2?.81:.62);
      }
    }
    const pressure=slopeRidges ? RIDGE_CLOUD_PRESS : STANDARD_CLOUD_PRESS;
    let landingDip=0;
    const cloudDip=(x,z,time)=>windCloudSink(x,z,time,marks,pressure);
    const landingFloor=slopeRidges ? (x,z,time,seed)=>surfFloor(x,z,time,seed)-cloudDip(x,z,time) : surfFloor;
    if(cloudStyle){
      for(let i=0;i<presses.length;i++){
        const mark=marks[marks.length-1-i];
        if(rebound){
          if(mark?.returning){
            reboundMarks[i].set(mark.x,mark.z,mark.time,mark.strength);
            headings[i]=mark.heading;
          } else reboundMarks[i].set(0,0,0,0);
        }
        if(!mark) { presses[i].set(0,0,0); continue; }
        const drift=cloudPressDrift(game.time,mark,pressure);
        presses[i].set(mark.x+mark.vx*drift,mark.z+mark.vz*drift,cloudPress(game.time,mark,pressure));
      }
    }
    if(freeSteer) {
      const subject=followPartner?game.partner:p;
      surface.position.x=Math.floor((subject.x+Math.sin(subject.heading)*27)/36)*36;
      surface.position.z=Math.floor((subject.z-Math.cos(subject.heading)*27)/36)*36;
    } else surface.position.z=Math.floor(p.z/42)*42-83;
    for(let i=0;i<actors.length;i++){
      const dip=poseSurfRider(i,people[i],game,cloudDip,landingFloor,true);
      if(slopeRidges && i===0 && !p.air)landingDip=Math.max(0,dip);
      shadows[i].visible=false;
    }
    const speed=Math.hypot(p.vx,p.vz);
    const speedRun=layout==='halfpipe-spin' || cloudStyle;
    const fastWake = freeSteer && (p.boost > .32 || (speedRun && speed>(slopeRidges?46:54)));
    if(game.phase==='play' && !p.air && game.time-lastPuff>(fastWake ? .039 : .055) && (freeSteer ? speed : Math.abs(p.vz))>9){
      const dot=ribbon.children[wakeIndex];
      const trailX=freeSteer ? -2.3*p.vx/speed : -p.vx*.10;
      const trailZ=freeSteer ? -2.3*p.vz/speed : 2.3;
      dot.position.set(p.x+trailX,p.y+.55,p.z+trailZ);
      dot.material.color.setHex(fastWake ? 0xf2fdff : 0xcafafe);
      wakeTimes[wakeIndex]=game.time;
      wakeIndex=(wakeIndex+1)%wakeTimes.length;
      lastPuff=game.time;
    }
    ribbon.children.forEach((dot,i)=>{
      const age=game.time-wakeTimes[i];
      dot.visible=age<.52;
      if(!dot.visible)return;
      dot.position.y+=frame*(cloudStyle?2.35:.84);
      if(cloudStyle){dot.position.x+=frame*1.65;dot.position.z-=frame*4.3;}
      dot.scale.set(2.7+age*5.2,.84+age*(cloudStyle?3.5:1.86),1);
      dot.material.opacity=(1-age/.52)*.41;
    });
    const narrow=camera.aspect<.82;
    const lift=Math.max(0,p.y-p.face);
    const focusY=p.face+3.35+lift*(variableWaves ? .56 : .20)-landingDip*.63;
    const viewHeight=cloudStyle ? 5.5 : layout==='moguls' ? 4.9 : layout ? 2.3 : 0;
    const grab=p.boardActions?.grab??0;
    const trickFocus=Math.max(grab,spinPoseWeight(p.boardActions?.spin.flight?.turn)*.65);
    const whereY=p.face+(narrow?17:14.2)+viewHeight+lift*(variableWaves ? .86 : .48)-trickFocus*4.7;
    if(freeSteer){
      const lens=(fork?54:51)+Math.min(speedRun?13:8,speed*(slopeRidges ? .22 : .18));
      const fov=camera.fov+(lens-camera.fov)*(1-Math.exp(-frame*6));
      if(Math.abs(fov-camera.fov)>.035){
        camera.fov=fov;
        camera.updateProjectionMatrix();
      }
      const cameraHeading=p.heading-landingHeadingOffset(p,game.time);
      const forwardX=Math.sin(cameraHeading), forwardZ=-Math.cos(cameraHeading);
      const look=(layout==='moguls'?11:14)+speed*.28-Math.min(6,landingDip*1.35)-trickFocus*4.6;
      const back=(narrow?32:cloudStyle?21:25)+speed*(cloudStyle?.056:.08)-trickFocus*(narrow?1.5:3.6);
      const shoulder=(narrow?1.5:3.1)+trickFocus*(narrow?7:11);
      const pairOffset=paired ? T.MathUtils.clamp((game.partner.x-p.x)*.34,-8,8) : 0;
      const forkLook=fork ? 12*T.MathUtils.smoothstep(p.x,27,61)
        *T.MathUtils.smoothstep(-p.z,80,125)*(1-T.MathUtils.smoothstep(-p.z,300,390)) : 0;
      focus.set(p.x+forwardX*look-forkLook+pairOffset,focusY,p.z+forwardZ*look);
      where.set(p.x-forwardX*back-forwardZ*shoulder,whereY,p.z-forwardZ*back+forwardX*shoulder);
    } else {
      focus.set(p.x+p.vx*.32,focusY,p.z-20.0-Math.abs(p.vz)*.32);
      where.set(p.x-p.vx*.19+(narrow?1.5:3.3),whereY,p.z+(narrow?33:25)+Math.abs(p.vz)*.09);
    }
  }

  return {
    scene,
    companionName:actors[1].pivot.children[0].userData.characterName,
    demoCompanion:actors[1].pivot.children[0].userData.slopeDemo===true,
    pairBodiesTouch(game,normal){
      const dip=(x,z,t)=>windCloudSink(x,z,t,game.cloudLandings,RIDGE_CLOUD_PRESS);
      const floor=(x,z,t,seed)=>surfFloor(x,z,t,seed)-dip(x,z,t);
      poseSurfRider(0,game.player,game,dip,floor);
      poseSurfRider(1,game.partner,game,dip,floor);
      return ridersTouch(normal);
    },
    companionCanGrab:(actors[1].actionRig?.hands.length??0)>=2,
    renderer,
    dispose() {
      backdrop?.dispose();
      const geometry=new Set(), materials=new Set(), textures=new Set();
      scene.traverse(node=>{
        if(node.isMesh) geometry.add(node.geometry);
        if(node.material) for(const material of [].concat(node.material)) materials.add(material);
      });
      for(const material of materials){
        for(const value of Object.values(material)) if(value?.isTexture) textures.add(value);
        for(const uniform of Object.values(material.uniforms ?? {})) if(uniform.value?.isTexture) textures.add(uniform.value);
        material.dispose();
      }
      for(const meshGeometry of geometry) meshGeometry.dispose();
      for(const texture of textures) texture.dispose();
      scene.clear();
    },
    playerBoard: actors[0].skate,
    resize() {
      const {width,height}=canvas.getBoundingClientRect();
      renderer.setSize(width,height,false);
      camera.aspect=width/Math.max(1,height);
      camera.updateProjectionMatrix();
      first=true;
    },
    draw(game, elapsed, replay = null) {
      values.time.value=game.time;
      if(mode==='petanque')assembleCourt(game,elapsed);
      else if(mode==='trampoline')assembleJump(game);
      else assembleSurf(game,elapsed,replay?.angle==='partner');
      const cameraDip=(x,z)=>slopeRidges ? windCloudSink(x,z,game.time,game.cloudLandings,RIDGE_CLOUD_PRESS) : 0;
      const cameraFloor=cloudStyle ? (x,z)=>surfFloor(x,z,game.time,game.variant,game.cloudLandings)-cameraDip(x,z) : null;
      const followPartner=replay?.angle==='partner';
      const rider=followPartner?game.partner:game.player;
      const dip=slopeRidges && !rider.air ? cameraDip(rider.x,rider.z) : 0;
      const targetY=cameraFloor ? rider.y+2.75-(2+dip)*T.MathUtils.smoothstep(dip,.08,3.2) : 0;
      if(cameraFloor) keepRiderVisible(where,rider,cameraFloor,targetY);
      if(replay){
        const mate=game.partner, duo=replay.angle==='pair';
        const reach=duo?Math.hypot(rider.x-mate.x,rider.y-mate.y,rider.z-mate.z)*.5:0;
        const radius=reach+(duo?4.5:3.4);
        const tan=Math.tan(camera.fov*Math.PI/360);
        const framingDistance=Math.max(duo?14:9,radius/(tan*Math.min(1,camera.aspect)) * 1.30);
        const distance=duo && replay.fullRun ? framingDistance*.86 : framingDistance;
        focus.set(duo?(rider.x+mate.x)*.5:rider.x,2.2+(duo?(rider.y+mate.y)*.5:rider.y),duo?(rider.z+mate.z)*.5:rider.z);
        if(!duo && rider.touchdown?.balance){
          const age=game.time-rider.touchdown.time;
          if(age>=0 && age<1.05){
            const art=actors[followPartner?1:0];
            art.actionRig.model.userData.body.getWorldPosition(bodyPoint);
            const weight=T.MathUtils.smoothstep(age,0,.06)*(1-T.MathUtils.smoothstep(age,.70,1.05));
            focus.y=T.MathUtils.lerp(focus.y,bodyPoint.y,weight);
          }
        }
        // Keep the line between the two boards across the picture. A fixed
        // diagonal view lets the nearer board hide its partner during a spin.
        const dx=rider.x-mate.x,dz=rider.z-mate.z,across=Math.hypot(dx,dz);
        const side=duo && across>1;
        let cameraX=side?(-dz+.18*dx)/across:.46;
        let cameraZ=side?(dx+.18*dz)/across:.84;
        const partnerFall=followPartner && replay.fall && game.time>=replay.fall.time-.42 &&
          (!rider.boardActions?.fall?.brushed || game.time<=rider.boardActions.fall.brushed.time+1);
        if(partnerFall){
          // A fall can finish on either edge or facing switch. Use the actual
          // face to choose the filming side even while the rider is still down.
          const art=actors[1], model=art.actionRig.model;
          model.updateWorldMatrix(true,false);
          handDirection.set(.22*(rider.boardActions.fall?.brushSide??1),0,1).transformDirection(model.matrixWorld);
          const length=Math.hypot(handDirection.x,handDirection.z);
          if(length>.02){
            cameraX=handDirection.x/length;cameraZ=handDirection.z/length;
          }
          const fall=rider.boardActions.fall;
          // Hold a trackside view while the face itself is rotating.
          const portrait=fall?.turns ? T.MathUtils.smoothstep(game.time-(fall.settledAt??game.time),0,.58) : 1;
          if(portrait<1){
            const side=Math.atan2(.88,.47)-(fall.heading??0);
            const delta=Math.atan2(cameraX,cameraZ)-side;
            const bearing=side+portrait*Math.atan2(Math.sin(delta),Math.cos(delta));
            cameraX=Math.sin(bearing);cameraZ=Math.cos(bearing);
            handDirection.y=T.MathUtils.lerp(.31,handDirection.y,portrait);
          }
          const eyes=art.fallFace?.lids;
          if(eyes){
            eyes[0].eye.getWorldPosition(bodyPoint);
            eyes[1].eye.getWorldPosition(faceForward);
            focus.lerp(bodyPoint.lerp(faceForward,.5),portrait);
          }
        }else if(!duo && replay.fall && !followPartner){
          // Frame the planted palm during the slide and the shoulder as the rider rises.
          const fall=replay.fall, yaw=fall.yaw??0, h=yaw-(fall.heading??0);
          const hip=fall.edge || (Math.sin(yaw)<0 ? -1 : 1);
          cameraX=.85*hip*Math.cos(h)+.52*Math.sin(h);
          cameraZ=-.85*hip*Math.sin(h)+.52*Math.cos(h);
          const current=rider.boardActions?.fall;
          if(current?.time===fall.time && current.brushSide){
            const start=Math.atan2(cameraX,cameraZ);
            const rise=standUpProgress(current,game.time), side=current.brushSide;
            const shoulder=boardStanceYaw+(side>0?-Math.PI:0)+Math.atan2(side*.50,.86)-(fall.heading??0);
            const pan=Math.atan2(Math.sin(shoulder-start),Math.cos(shoulder-start));
            let angle=start+pan*T.MathUtils.smoothstep(rise,.33,.96);
            if(rise>.76){
              // Keep both eyes and the brushing hand in shot even when a switch
              // landing or the resumed carve turns the rider away from the lens.
              const model=actors[followPartner?1:0].actionRig.model;
              model.updateWorldMatrix(true,false);
              handDirection.set(side*.50,0,.86).transformDirection(model.matrixWorld);
              const delta=Math.atan2(handDirection.x,handDirection.z)-shoulder;
              angle+=Math.atan2(Math.sin(delta),Math.cos(delta))*T.MathUtils.smoothstep(rise,.76,1);
            }
            cameraX=Math.sin(angle);cameraZ=Math.cos(angle);
          }
        }
        const lift=partnerFall?T.MathUtils.clamp(handDirection.y,.16,.85):.31;
        where.set(focus.x+cameraX*distance,focus.y+lift*distance,focus.z+cameraZ*distance);
        if(cameraFloor){
          keepRiderVisible(where,rider,cameraFloor);
          if(duo)keepRiderVisible(where,mate,cameraFloor);
        }
      }
      // Move around the gliding rider instead of cutting through the board.
      // The eye anchors also follow switch landings and the resting board stance.
      const crossed=paired && (!replay || replay.angle==='rider') ? game.contest.player.time : null;
      const portrait=crossed==null ? 0 : T.MathUtils.smoothstep(game.time-crossed,0,.74);
      if(portrait && actors[0].fallFace){
        const art=actors[0],eyes=art.fallFace.lids;
        eyes[0].eye.getWorldPosition(bodyPoint);
        eyes[1].eye.getWorldPosition(faceForward);
        bodyPoint.lerp(faceForward,.5);
        bodyPoint.y-=art.height*.085;
        handDirection.set(.15,0,1).transformDirection(art.actionRig.model.matrixWorld);
        const dx=where.x-bodyPoint.x,dz=where.z-bodyPoint.z,start=Math.atan2(dx,dz);
        const delta=Math.atan2(handDirection.x,handDirection.z)-start;
        const bearing=start+portrait*Math.atan2(Math.sin(delta),Math.cos(delta));
        const distance=art.height*1.24/Math.min(1,camera.aspect);
        const range=T.MathUtils.lerp(Math.hypot(dx,dz),distance,portrait);
        where.set(bodyPoint.x+Math.sin(bearing)*range,
          T.MathUtils.lerp(where.y,bodyPoint.y+.12*distance,portrait),bodyPoint.z+Math.cos(bearing)*range);
        focus.lerp(bodyPoint,portrait);
      }
      const wide=paired && !replay
        ? T.MathUtils.smoothstep(game.time-pairWideShotStart(game.contest),0,PAIR_PULLBACK_SECONDS) : 0;
      if(wide){
        const mate=game.partner, dx=rider.x-mate.x, dz=rider.z-mate.z;
        const span=Math.hypot(dx,dz);
        const across=span>1 ? Math.atan2(dz,-dx) : -.55;
        const start=Math.atan2(where.x-focus.x,where.z-focus.z);
        // Stay on the chosen side even if the riders turn during the runout.
        if(finishCameraGame!==game){
          finishCameraGame=game;
          finishCameraSide=Math.cos(across-start)>=0 ? 0 : Math.PI;
        }
        const end=across+finishCameraSide;
        const turn=Math.atan2(Math.sin(end-start),Math.cos(end-start));
        const bearing=wide===1 ? end : start+wide*turn;
        const halfFov=Math.tan(T.MathUtils.degToRad(camera.fov/2));
        // Fit both boards and allow for height differences on the runout.
        const distance=Math.max(11,(span/2+4.3)/(halfFov*camera.aspect),
          (Math.abs(rider.y-mate.y)/2+3.6)/halfFov)*1.40;
        const range=T.MathUtils.lerp(Math.hypot(where.x-focus.x,where.z-focus.z),distance*Math.cos(finishWidePitch),wide);
        const elevation=T.MathUtils.lerp(where.y-focus.y,distance*Math.sin(finishWidePitch),wide);
        focus.lerp(bodyPoint.set((rider.x+mate.x)/2,(rider.y+mate.y)/2+2,(rider.z+mate.z)/2),wide);
        where.set(focus.x+Math.sin(bearing)*range,focus.y+elevation,focus.z+Math.cos(bearing)*range);
        if(cameraFloor && wide===1)keepRiderVisible(where,mate,cameraFloor);
      }
      const snap=replay || first || camera.position.distanceTo(where)>130;
      camera.position.lerp(where,snap?1:1-Math.exp(-elapsed*7)*(1-portrait));
      if(cameraFloor) keepRiderVisible(camera.position,rider,cameraFloor,targetY);
      camera.lookAt(focus);
      if(backdrop){
        updateClockSky(replay ? replay.clock+game.time*1000 : Date.now());
        backdrop.update(camera,replay ? replay.clockPhase+game.time*1000 : performance.now());
      }else dome.position.copy(camera.position);
      if(cloudStyle){
        for(let i=0;i<banks.children.length;i++){
          const cloud=banks.children[i];
          const start=cloud.userData.windStart;
          const z=start.z-(2.3+(i%3)*.63)*game.time;
          const band=Math.round((camera.position.z-z)/910);
          const worldZ=z+910*band;
          const drift=slopeRidges?ridgeDrift(SLOPESTYLE_START-worldZ,game.time,game.variant):8*Math.sin(.19*game.time+i*.8);
          cloud.position.set(start.x+drift,start.y,worldZ);
          if(rebound || fork || slopeLines || slopeRidges){
            const radius=cloud.scale.x*.5;
            const eyeDistance=cloud.position.distanceTo(camera.position);
            const riderDistance=Math.hypot(cloud.position.x-game.player.x,cloud.position.z-game.player.z);
            cloud.material.opacity=.82*T.MathUtils.smoothstep(Math.min(eyeDistance,riderDistance),radius+9,radius+48);
          }
        }
      } else {
        banks.position.x=freeSteer ? camera.position.x : 0;
        banks.position.z=mode==='surf' ? camera.position.z : 0;
      }
      renderer.render(scene,camera);
      first=false;
    }
  };
}
