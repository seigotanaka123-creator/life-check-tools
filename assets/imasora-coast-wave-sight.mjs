// Depth-tested offshore swell. Keep the actual peak fixed, even in the trough.
import {coastSeaState,coastWave} from './imasora-coast-waves.mjs?v=121rg';
import {COAST_WATER_Y} from './imasora-coast-layout.mjs?v=121rg';
import {UNCHARTED_ISLAND as island,smooth} from './imasora-coast-geography.mjs?v=120mx';

export function createWaveSight(){
 let previous=-Infinity,neutral=0,boat=null,lift=0;
 const horizon={range:0,crest:0};
 return function sample(raft,time){
  if(!raft||!Number.isFinite(time)){boat=null;previous=-Infinity;horizon.range=horizon.crest=0;return horizon;}
  const [x,y,z]=raft.p;
  const sea=coastSeaState(x,z,time),base=COAST_WATER_Y+sea.tide;
  const deck=y-base,water=coastWave(x,z,time).height-base;
  const dt=time-previous;
  // The mean draft depends on the player's load and on the hull they built.
  if(raft.id!==boat||dt<0||dt>.55){neutral=deck-water;lift=0;}
  else neutral+=(deck-neutral)*(1-Math.exp(-dt/3.2));
  const heave=(.78*(deck-neutral)+.22*water)/sea.amplitude;
  lift+=(heave-lift)*(1-Math.exp(-Math.max(0,dt)/.28));
  previous=time;boat=raft.id;
  const distance=Math.hypot(island.x-x,island.z-z);
  const offshore=smooth(715,900,z);
  horizon.range=offshore*(1-smooth(52400,61000,distance));
  horizon.crest=smooth(-.68,.68,lift);
  return horizon;
 };
}

// Keep the real bearing and elevation, even beyond the main camera's far
// plane. Only compress depth past 13k. Nearby terrain still occludes the peak.
export function summitShader(shader,swell){
 shader.uniforms.seaSummit=swell;
 shader.vertexShader='varying float ridgeY;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
  ridgeY=position.y;
  if(gl_Position.w>13000.0){
   float z=gl_Position.w;
   float depth=13000.0+4650.0*(z-13000.0)/(4650.0+z-13000.0);
   gl_Position.z=gl_Position.w*(-projectionMatrix[2].z+projectionMatrix[3].z/depth);
  }`);
 shader.fragmentShader='uniform vec4 seaSummit; varying float ridgeY;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
  float fraction=ridgeY/seaSummit.z;
  float sightPixel=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
  if(sightPixel >= seaSummit.w && (seaSummit.x<=0. || fraction < -.075)) discard;`);
 const fog=shader.fragmentShader.lastIndexOf('#include <premultiplied_alpha_fragment>');
 if(fog<0)throw new Error('missing island colour stage');
 shader.fragmentShader=shader.fragmentShader.slice(0,fog)+`
 #ifdef USE_FOG
  if(seaSummit.y>0.0){
   float hill=.53+.47*smoothstep(.02,.68,fraction);
   float air=seaSummit.x;
   vec3 farTint=fogColor*vec3(.42,.53,.66);
   gl_FragColor.rgb=mix(gl_FragColor.rgb,farTint,seaSummit.y*hill*air);
  }
 #endif
 `+shader.fragmentShader.slice(fog);
}

// The existing far-water tiles begin 2000 units from the boat. Join their
// inner rim to the simulated surface without touching any buoyancy height.
// A broad swell across the open sea hides distant scenery by depth, not by
// changing the opacity of the island. The wash moves across the line of sight.
export const horizonWaterVertex=`
 varying vec3 vWorld;varying vec3 vWaterNormal;
 uniform vec2 offshoreSwell;
 uniform vec4 oceanPhase;
 void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  vec2 rel=w.xz-cameraPosition.xz;
  float d=length(rel);
  float rim=smoothstep(3400.,11500.,d)*(1.-smoothstep(13200.,17900.,d));
  float phase=oceanPhase.x;
  float slope=sin(dot(w.xz,vec2(.0017,.0011))+phase);
  float curl=sin(dot(w.xz,vec2(.0035,-.0022))+oceanPhase.y);
  float openSea=smoothstep(1700.,5800.,w.z);
  // Leave the distant waterline steady. Parallax is strongest across the
  // incoming wave fronts, not directly along them. Stagger the crests so
  // the horizon never pitches up and down as a single sheet.
  float across=abs(dot(rel/max(d,1.),vec2(.9486833,-.3162278)));
  float exposure=smoothstep(.34,.76,across);
  float trough=1.-offshoreSwell.y;
  float wash=.5+.5*sin(dot(w.xz,vec2(.0009,.00055))+phase);
  float elevation=.0021+.00053*slope+.00025*curl
                  +exposure*trough*(.00365+.00195*wash);
  w.y+=openSea*rim*offshoreSwell.x*(max(0.,cameraPosition.y-w.y)+d*elevation);
  vWorld=w.xyz;vWaterNormal=vec3(0.,1.,0.);
  gl_Position=projectionMatrix*viewMatrix*w;
 }`;
